import { strToU8, zipSync } from "fflate";
import { cookies } from "next/headers";
import { usuarioAtual } from "@/lib/sessao";
import { db } from "@/lib/db";
import { TIPO_INFO, type Tipo } from "@/lib/tipos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Linha = {
  id: string;
  tipo: Tipo;
  titulo: string | null;
  conteudo: string;
  tags: string[];
  status: string | null;
  origem: string;
  confianca: string;
  revisao: string;
  fonte: string | null;
  projeto_id: string | null;
  fixado: boolean;
  arquivado: boolean;
  data: string | null;
  pessoas: string[];
  prioridade: string | null;
  criado_em: string;
  atualizado_em: string;
};

const nomeArquivo = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60)
    .toLowerCase() || "sem-titulo";

const yaml = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map((x) => JSON.stringify(x)).join(", ")}]`;
  if (typeof v === "string") return JSON.stringify(v);
  return String(v);
};

export async function GET() {
  // O proxy já exige login; checamos de novo por segurança.
  const jar = await cookies();
  if (!(await usuarioAtual({ getAll: () => jar.getAll() }))) return new Response("Não autorizado", { status: 401 });

  const itens: Linha[] = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await db()
      .from("itens")
      .select("id,tipo,titulo,conteudo,tags,status,origem,confianca,revisao,fonte,projeto_id,fixado,arquivado,data,pessoas,prioridade,criado_em,atualizado_em")
      .order("criado_em")
      .range(de, de + 999);
    if (error) return new Response(`Erro: ${error.message}`, { status: 500 });
    itens.push(...((data ?? []) as Linha[]));
    if (!data || data.length < 1000) break;
  }
  const { data: perfil } = await db().from("perfil").select("slug,titulo,conteudo,atualizado_em").order("ordem");

  // nomes únicos (para [[links]] do Obsidian)
  const nomes = new Map<string, string>();
  const usados = new Set<string>();
  for (const i of itens) {
    let n = nomeArquivo(i.titulo ?? i.conteudo.slice(0, 50));
    if (usados.has(`${i.tipo}/${n}`)) n = `${n}-${i.id.slice(0, 6)}`;
    usados.add(`${i.tipo}/${n}`);
    nomes.set(i.id, n);
  }

  const arquivos: Record<string, Uint8Array> = {};
  for (const i of itens) {
    const projeto = i.projeto_id ? nomes.get(i.projeto_id) : null;
    const meta: Record<string, unknown> = {
      id: i.id,
      tipo: i.tipo,
      ...(i.titulo && { titulo: i.titulo }),
      ...(i.tags.length && { tags: i.tags }),
      ...(i.status && { status: i.status }),
      ...(i.data && { data: i.data }),
      ...(i.pessoas?.length && { pessoas: i.pessoas }),
      ...(i.prioridade && { prioridade: i.prioridade }),
      ...(projeto && { projeto: `[[${projeto}]]` }),
      ...(i.fonte && { fonte: i.fonte }),
      origem: i.origem,
      confianca: i.confianca,
      ...(i.revisao !== "ok" && { revisao: i.revisao }),
      ...(i.fixado && { fixado: true }),
      criado: i.criado_em,
      atualizado: i.atualizado_em,
    };
    const corpo = `---\n${Object.entries(meta)
      .map(([k, v]) => `${k}: ${yaml(v)}`)
      .join("\n")}\n---\n\n${i.titulo ? `# ${i.titulo}\n\n` : ""}${i.conteudo}\n`;
    const pasta = `${i.arquivado ? "_arquivados/" : ""}${TIPO_INFO[i.tipo]?.rotulo ?? i.tipo}`;
    arquivos[`cerebro/${pasta}/${nomes.get(i.id)}.md`] = strToU8(corpo);
  }
  for (const p of (perfil ?? []) as { slug: string; titulo: string; conteudo: string; atualizado_em: string }[]) {
    arquivos[`cerebro/Perfil/${p.slug}.md`] = strToU8(`---\natualizado: ${p.atualizado_em}\n---\n\n# ${p.titulo}\n\n${p.conteudo}\n`);
  }
  arquivos["cerebro/LEIA-ME.md"] = strToU8(
    `# Backup do Cérebro\n\nGerado em ${new Date().toISOString()} · ${itens.length} itens.\n\nCada item é um arquivo Markdown com metadados no topo (frontmatter). Abre no Obsidian: os vínculos com projetos/cursos viram [[links]].\n`,
  );

  const zip = zipSync(arquivos, { level: 6 });
  const dia = new Date().toISOString().slice(0, 10);
  return new Response(zip as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="cerebro-backup-${dia}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
