import "server-only";

/**
 * Lê o conteúdo de um link para a IA resumir: página web, vídeo do YouTube (título + legenda, quando houver) ou PDF.
 */

const LIMITE = 60_000;
const UA = "Mozilla/5.0 (compatible; CerebroBot/1.0; leitura pessoal)";

export type Leitura = { tipo: "pagina" | "youtube" | "pdf"; titulo: string | null; texto: string; avisos: string[] };

function validarUrl(bruta: string): URL {
  let u: URL;
  try {
    u = new URL(bruta.trim());
  } catch {
    throw new Error("Link inválido.");
  }
  if (!["http:", "https:"].includes(u.protocol)) throw new Error("Só links http/https.");
  const h = u.hostname.toLowerCase();
  if (
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) ||
    h === "[::1]" ||
    h.startsWith("[fc") ||
    h.startsWith("[fd")
  ) {
    throw new Error("Endereço não permitido.");
  }
  return u;
}

async function buscar(url: string, init?: RequestInit) {
  const res = await fetch(url, { ...init, headers: { "User-Agent": UA, "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8", ...init?.headers }, redirect: "follow", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`O site respondeu ${res.status}.`);
  return res;
}

const decodificar = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

function htmlParaTexto(html: string): { titulo: string | null; texto: string } {
  const titulo = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? null;
  let corpo = html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html;
  corpo = corpo
    .replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(h[1-6])[^>]*>/gi, "\n\n## ")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const texto = decodificar(corpo)
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
  return { titulo: titulo ? decodificar(titulo) : null, texto };
}

function idYoutube(u: URL): string | null {
  const h = u.hostname.replace(/^www\.|^m\./, "");
  if (h === "youtu.be") return u.pathname.slice(1) || null;
  if (h === "youtube.com" || h === "music.youtube.com") {
    if (u.pathname === "/watch") return u.searchParams.get("v");
    const m = u.pathname.match(/^\/(shorts|embed|live)\/([\w-]+)/);
    if (m) return m[2];
  }
  return null;
}

async function lerYoutube(id: string): Promise<Leitura> {
  const avisos: string[] = [];
  const url = `https://www.youtube.com/watch?v=${id}`;
  let titulo: string | null = null;
  let autor = "";
  try {
    const o = (await (await buscar(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`)).json()) as { title: string; author_name: string };
    titulo = o.title;
    autor = o.author_name;
  } catch {
    avisos.push("Não consegui o título do vídeo.");
  }

  let descricao = "";
  let legenda = "";
  try {
    const html = await (await buscar(url)).text();
    const m = html.match(/ytInitialPlayerResponse\s*=\s*(\{[\s\S]+?\});\s*(?:var|<\/script>)/);
    if (m) {
      const player = JSON.parse(m[1]) as {
        videoDetails?: { shortDescription?: string; lengthSeconds?: string };
        captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: { baseUrl: string; languageCode: string; kind?: string }[] } };
      };
      descricao = player.videoDetails?.shortDescription ?? "";
      const faixas = player.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
      const faixa =
        faixas.find((f) => f.languageCode.startsWith("pt") && f.kind !== "asr") ??
        faixas.find((f) => f.languageCode.startsWith("pt")) ??
        faixas.find((f) => f.kind !== "asr") ??
        faixas[0];
      if (faixa) {
        const xml = await (await buscar(faixa.baseUrl)).text();
        legenda = decodificar(
          [...xml.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)].map((x) => x[1].replace(/<[^>]+>/g, "")).join(" "),
        )
          .replace(/\s+/g, " ")
          .trim();
        if (faixa.kind === "asr") avisos.push("Legenda automática: pode ter erros de transcrição.");
      }
    }
  } catch {
    /* segue sem legenda */
  }
  if (!legenda) {
    avisos.push(
      "Não consegui a transcrição (o YouTube às vezes bloqueia servidores). Se você consegue assistir/ler o vídeo por outro meio, use-o; senão, peça ao dono os pontos principais.",
    );
  }
  const texto = [autor && `Canal: ${autor}`, descricao && `## Descrição\n${descricao}`, legenda && `## Transcrição\n${legenda}`].filter(Boolean).join("\n\n");
  return { tipo: "youtube", titulo, texto: texto.slice(0, LIMITE), avisos };
}

async function lerPdf(res: Response): Promise<Leitura> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength > 25 * 1024 * 1024) throw new Error("PDF grande demais (máx. 25 MB).");
  const pdf = await getDocumentProxy(buf);
  const { text, totalPages } = await extractText(pdf, { mergePages: true });
  const avisos = [`${totalPages} páginas.`];
  const t = (Array.isArray(text) ? text.join("\n\n") : text).trim();
  if (!t) avisos.push("O PDF parece ser imagem escaneada (sem texto extraível).");
  if (t.length > LIMITE) avisos.push(`Texto cortado nos primeiros ${LIMITE.toLocaleString("pt-BR")} caracteres.`);
  return { tipo: "pdf", titulo: null, texto: t.slice(0, LIMITE), avisos };
}

export async function lerLink(bruta: string): Promise<Leitura> {
  const u = validarUrl(bruta);
  const yt = idYoutube(u);
  if (yt) return lerYoutube(yt);

  const res = await buscar(u.toString());
  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("pdf") || u.pathname.toLowerCase().endsWith(".pdf")) return lerPdf(res);
  if (!ct.includes("html") && !ct.includes("text")) throw new Error(`Tipo de arquivo não suportado (${ct || "desconhecido"}).`);

  const { titulo, texto } = htmlParaTexto(await res.text());
  const avisos: string[] = [];
  if (texto.length < 300) avisos.push("Veio pouco texto — o site pode exigir login ou carregar o conteúdo via JavaScript.");
  if (texto.length > LIMITE) avisos.push(`Texto cortado nos primeiros ${LIMITE.toLocaleString("pt-BR")} caracteres.`);
  return { tipo: "pagina", titulo, texto: texto.slice(0, LIMITE), avisos };
}
