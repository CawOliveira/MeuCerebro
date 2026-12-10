"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { TIPO_INFO, type Tipo } from "@/lib/tipos";

type NoEntrada = {
  id: string;
  tipo: Tipo;
  titulo: string;
  tags: string[];
  pessoas: string[];
  projeto_id: string | null;
  meta_id?: string | null;
  privado?: boolean;
  criado_em: string;
};

type Categoria = Tipo | "hub-pessoa" | "hub-tag";

const CORES: Record<Categoria, string> = {
  inbox: "#9a9aa3",
  memoria: "#f2b84b",
  conhecimento: "#60a5fa",
  nota: "#a3e635",
  ideia: "#facc15",
  projeto: "#f472b6",
  pessoa: "#fb923c",
  escrita: "#c084fc",
  diario: "#2dd4bf",
  tarefa: "#34d399",
  evento: "#38bdf8",
  memorizar: "#e879f9",
  meta: "#f87171",
  checkin: "#94a3b8",
  modelo: "#a78bfa",
  conteudo: "#fb7185",
  licao: "#fbbf24",
  info: "#cbd5e1",
  "hub-pessoa": "#fb923c",
  "hub-tag": "#64748b",
};

type No = {
  id: string;
  cat: Categoria;
  label: string;
  href: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  grau: number;
  flash: number;
  recente: boolean;
  privado: boolean;
  fase: number;
  vizinhos: number[];
};
type Aresta = { a: number; b: number; forca: number; comp: number; sem?: boolean };
type Ligacao = { a: string; b: string; similaridade: number };
type Pulso = { e: number; t: number; v: number; ida: boolean; geracao: number };

// ----------------------------------------------------------------------------
// Monta o grafo: itens + "hubs" de pessoas e tags (evita ligações N×N)
// ----------------------------------------------------------------------------
function montarGrafo(entrada: NoEntrada[], ligacoes: Ligacao[] = []) {
  const nos: No[] = [];
  const indice = new Map<string, number>();
  const arestas: Aresta[] = [];
  const raio0 = 60 + Math.sqrt(entrada.length) * 28;
  const agora = Date.now();

  const add = (n: Omit<No, "x" | "y" | "vx" | "vy" | "grau" | "flash" | "fase" | "vizinhos">, perto = 1) => {
    const ang = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * raio0 * perto;
    indice.set(n.id, nos.length);
    nos.push({ ...n, x: Math.cos(ang) * d, y: Math.sin(ang) * d, vx: 0, vy: 0, grau: 0, flash: 0, fase: Math.random() * 6.28, vizinhos: [] });
    return nos.length - 1;
  };
  const ligar = (a: number, b: number, forca: number, comp: number, sem = false) => {
    arestas.push({ a, b, forca, comp, sem });
    nos[a].grau++;
    nos[b].grau++;
    nos[a].vizinhos.push(arestas.length - 1);
    nos[b].vizinhos.push(arestas.length - 1);
  };

  for (const n of entrada) {
    add(
      {
        id: n.id,
        cat: n.tipo,
        label: n.titulo,
        href: `/itens/${n.id}`,
        r: n.tipo === "projeto" || n.tipo === "meta" ? 7 : 3.2,
        recente: agora - new Date(n.criado_em).getTime() < 3 * 864e5,
        privado: Boolean(n.privado),
      },
      n.tipo === "projeto" || n.tipo === "meta" ? 0.5 : 1,
    );
  }

  // item → projeto, item → meta
  for (const n of entrada) {
    if (n.projeto_id && indice.has(n.projeto_id)) ligar(indice.get(n.id)!, indice.get(n.projeto_id)!, 0.05, 38);
    if (n.meta_id && indice.has(n.meta_id)) ligar(indice.get(n.id)!, indice.get(n.meta_id)!, 0.04, 50);
  }

  // pessoas (sempre viram hub)
  const porPessoa = new Map<string, number[]>();
  for (const n of entrada) for (const p of n.pessoas ?? []) porPessoa.set(p, [...(porPessoa.get(p) ?? []), indice.get(n.id)!]);
  for (const [p, ids] of porPessoa) {
    const privado = ids.every((i) => nos[i].privado);
    const h = add({ id: `p:${p}`, cat: "hub-pessoa", label: p, href: `/agenda?pessoa=${encodeURIComponent(p)}`, r: 5.5, recente: false, privado }, 0.6);
    for (const i of ids) ligar(i, h, 0.035, 55);
  }

  // tags usadas 2+ vezes viram hub
  const porTag = new Map<string, number[]>();
  for (const n of entrada) for (const t of n.tags) porTag.set(t, [...(porTag.get(t) ?? []), indice.get(n.id)!]);
  for (const [t, ids] of porTag) {
    if (ids.length < 2) continue;
    const privado = ids.every((i) => nos[i].privado);
    const h = add({ id: `t:${t}`, cat: "hub-tag", label: `#${t}`, href: `/itens?tag=${encodeURIComponent(t)}`, r: 3.5, recente: false, privado }, 0.8);
    for (const i of ids) ligar(i, h, 0.02, 70);
  }

  // ligações por significado (embeddings): mais parecido = mais perto
  for (const l of ligacoes) {
    const a = indice.get(l.a);
    const b = indice.get(l.b);
    if (a === undefined || b === undefined) continue;
    ligar(a, b, 0.01 + (l.similaridade - 0.5) * 0.08, 90 - (l.similaridade - 0.5) * 80, true);
  }

  for (const n of nos) n.r += Math.min(6, Math.sqrt(n.grau) * 0.9);
  return { nos, arestas };
}

// ----------------------------------------------------------------------------
// Demonstração (só quando o cérebro ainda está quase vazio)
// ----------------------------------------------------------------------------
function demo(): NoEntrada[] {
  const tipos: Tipo[] = ["conhecimento", "nota", "ideia", "memoria", "tarefa", "evento", "memorizar", "diario"];
  const pessoas = ["ana", "mãe", "cliente", "equipe"];
  const tags = ["python", "ia", "saude", "marketing", "leitura", "finanças", "ingles", "viagem"];
  const projetos = Array.from({ length: 5 }, (_, i) => ({
    id: `demo-p${i}`,
    tipo: "projeto" as Tipo,
    titulo: ["Curso de Python", "Meu negócio", "Saúde", "Inglês", "Finanças"][i],
    tags: [],
    pessoas: [],
    projeto_id: null,
    criado_em: new Date().toISOString(),
  }));
  const itens = Array.from({ length: 160 }, (_, i) => ({
    id: `demo-${i}`,
    tipo: tipos[i % tipos.length],
    titulo: `Exemplo ${i + 1}`,
    tags: Math.random() < 0.6 ? [tags[Math.floor(Math.random() * tags.length)]] : [],
    pessoas: Math.random() < 0.18 ? [pessoas[Math.floor(Math.random() * pessoas.length)]] : [],
    projeto_id: Math.random() < 0.7 ? projetos[Math.floor(Math.random() * projetos.length)].id : null,
    criado_em: new Date(Date.now() - Math.random() * 30 * 864e5).toISOString(),
  }));
  return [...projetos, ...itens];
}

// Sprite de brilho pré-renderizado por cor (muito mais rápido que shadowBlur)
function criarBrilhos() {
  const mapa = new Map<string, HTMLCanvasElement>();
  for (const cor of new Set(Object.values(CORES).concat("#ffffff"))) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, cor);
    grad.addColorStop(0.25, `${cor}aa`);
    grad.addColorStop(1, `${cor}00`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    mapa.set(cor, c);
  }
  return mapa;
}

export function MapaNeural({ nos: entrada, ligacoes = [] }: { nos: NoEntrada[]; ligacoes?: Ligacao[] }) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [modoDemo, setModoDemo] = useState(entrada.length < 5);
  const [apresentacao, setApresentacao] = useState(false);
  const [hover, setHover] = useState<{ x: number; y: number; label: string; cat: Categoria } | null>(null);
  const [ocultos, setOcultos] = useState<Set<Categoria>>(new Set());
  const apresentacaoRef = useRef(apresentacao);
  const ocultosRef = useRef(ocultos);
  apresentacaoRef.current = apresentacao;
  ocultosRef.current = ocultos;

  const grafo = useMemo(() => montarGrafo(modoDemo ? demo() : entrada, modoDemo ? [] : ligacoes), [entrada, ligacoes, modoDemo]);
  const presentes = useMemo(() => [...new Set(grafo.nos.map((n) => n.cat))], [grafo]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const brilhos = criarBrilhos();
    const { nos, arestas } = grafo;
    const pulsos: Pulso[] = [];
    const cam = { x: 0, y: 0, z: 1, ang: 0 };
    let alpha = 1;
    let w = 0;
    let h = 0;
    let raf = 0;
    let ultimo = performance.now();
    let hoverIdx = -1;
    let arrastando: { tipo: "pan" | "no"; idx: number; sx: number; sy: number; cx: number; cy: number; moveu: boolean } | null = null;

    const redimensionar = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    redimensionar();
    // zoom inicial para caber
    const extensao = Math.max(200, ...nos.map((n) => Math.hypot(n.x, n.y)));
    cam.z = Math.min(1.6, (Math.min(w, h) * 0.42) / extensao);
    window.addEventListener("resize", redimensionar);

    const visivel = (n: No) => !ocultosRef.current.has(n.cat) && !(n.privado && apresentacaoRef.current);
    const paraTela = (x: number, y: number) => {
      const c = Math.cos(cam.ang);
      const s = Math.sin(cam.ang);
      const rx = x * c - y * s;
      const ry = x * s + y * c;
      return [(rx - cam.x) * cam.z + w / 2, (ry - cam.y) * cam.z + h / 2];
    };
    const paraMundo = (sx: number, sy: number) => {
      const rx = (sx - w / 2) / cam.z + cam.x;
      const ry = (sy - h / 2) / cam.z + cam.y;
      const c = Math.cos(-cam.ang);
      const s = Math.sin(-cam.ang);
      return [rx * c - ry * s, rx * s + ry * c];
    };

    const disparar = (e: number, ida: boolean, geracao: number) => {
      if (pulsos.length > 260) return;
      pulsos.push({ e, t: 0, v: 0.6 + Math.random() * 0.9, ida, geracao });
    };

    // ------------------------------------------------------------ física
    const passo = () => {
      const n = nos.length;
      const rep = 900 * alpha + 120;
      for (let i = 0; i < n; i++) {
        const a = nos[i];
        for (let j = i + 1; j < n; j++) {
          const b = nos[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let d2 = dx * dx + dy * dy;
          if (d2 > 90000) continue;
          if (d2 < 1) {
            dx = Math.random() - 0.5;
            dy = Math.random() - 0.5;
            d2 = 1;
          }
          const f = rep / d2;
          a.vx += dx * f * 0.01;
          a.vy += dy * f * 0.01;
          b.vx -= dx * f * 0.01;
          b.vy -= dy * f * 0.01;
        }
      }
      for (const e of arestas) {
        const a = nos[e.a];
        const b = nos[e.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const f = ((d - e.comp) / d) * e.forca * (0.4 + alpha);
        a.vx += dx * f;
        a.vy += dy * f;
        b.vx -= dx * f;
        b.vy -= dy * f;
      }
      for (const a of nos) {
        a.vx -= a.x * 0.0009;
        a.vy -= a.y * 0.0009;
        if (arrastando?.tipo === "no" && nos[arrastando.idx] === a) continue;
        a.vx *= 0.82;
        a.vy *= 0.82;
        a.x += a.vx;
        a.y += a.vy;
      }
      alpha = Math.max(0.04, alpha * 0.992);
    };

    // ------------------------------------------------------------ desenho
    const desenhar = (agora: number, dt: number) => {
      const t = agora / 1000;
      if (apresentacaoRef.current) cam.ang += dt * 0.00004;

      ctx.globalCompositeOperation = "source-over";
      const fundo = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
      fundo.addColorStop(0, "#14121c");
      fundo.addColorStop(1, "#07070a");
      ctx.fillStyle = fundo;
      ctx.fillRect(0, 0, w, h);

      ctx.globalCompositeOperation = "lighter";

      // sinapses
      const destaque = hoverIdx >= 0 ? new Set(nos[hoverIdx].vizinhos) : null;
      ctx.lineWidth = Math.max(0.5, 0.8 * cam.z);
      ctx.strokeStyle = destaque ? "rgba(255,255,255,0.025)" : "rgba(170,160,255,0.07)";
      for (const semantica of [false, true]) {
        if (semantica) ctx.strokeStyle = destaque ? "rgba(120,220,255,0.03)" : "rgba(120,220,255,0.10)";
        ctx.beginPath();
        for (let i = 0; i < arestas.length; i++) {
          const e = arestas[i];
          if (destaque?.has(i) || Boolean(e.sem) !== semantica) continue;
          const a = nos[e.a];
          const b = nos[e.b];
          if (!visivel(a) || !visivel(b)) continue;
          const [x1, y1] = paraTela(a.x, a.y);
          const [x2, y2] = paraTela(b.x, b.y);
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
        }
        ctx.stroke();
      }
      if (destaque) {
        ctx.strokeStyle = "rgba(255,220,150,0.5)";
        ctx.lineWidth = Math.max(1, 1.4 * cam.z);
        ctx.beginPath();
        for (const i of destaque) {
          const [x1, y1] = paraTela(nos[arestas[i].a].x, nos[arestas[i].a].y);
          const [x2, y2] = paraTela(nos[arestas[i].b].x, nos[arestas[i].b].y);
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
        }
        ctx.stroke();
      }

      // pulsos (impulsos elétricos)
      for (let i = pulsos.length - 1; i >= 0; i--) {
        const p = pulsos[i];
        const e = arestas[p.e];
        const de = nos[p.ida ? e.a : e.b];
        const para = nos[p.ida ? e.b : e.a];
        const comp = Math.hypot(para.x - de.x, para.y - de.y) || 1;
        p.t += (p.v * dt * 0.12) / comp;
        if (p.t >= 1) {
          para.flash = 1;
          pulsos.splice(i, 1);
          // cascata: o neurônio que recebeu dispara para vizinhos
          if (p.geracao < 4 && Math.random() < 0.55) {
            const viz = para.vizinhos.filter((v) => v !== p.e);
            const k = Math.random() < 0.3 ? 2 : 1;
            for (let j = 0; j < k && viz.length; j++) {
              const ne = viz[Math.floor(Math.random() * viz.length)];
              disparar(ne, arestas[ne].a === nos.indexOf(para), p.geracao + 1);
            }
          }
          continue;
        }
        if (!visivel(de) || !visivel(para)) continue;
        const x = de.x + (para.x - de.x) * p.t;
        const y = de.y + (para.y - de.y) * p.t;
        const tr = Math.max(0, p.t - 0.18);
        const [sx, sy] = paraTela(x, y);
        const [tx, ty] = paraTela(de.x + (para.x - de.x) * tr, de.y + (para.y - de.y) * tr);
        const g = ctx.createLinearGradient(tx, ty, sx, sy);
        g.addColorStop(0, "rgba(255,230,170,0)");
        g.addColorStop(1, "rgba(255,230,170,0.9)");
        ctx.strokeStyle = g;
        ctx.lineWidth = Math.max(1, 1.6 * cam.z);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        const s = Math.max(6, 10 * cam.z);
        ctx.drawImage(brilhos.get("#ffffff")!, sx - s / 2, sy - s / 2, s, s);
      }

      // neurônios
      for (let i = 0; i < nos.length; i++) {
        const n = nos[i];
        if (!visivel(n)) continue;
        const [sx, sy] = paraTela(n.x, n.y);
        if (sx < -50 || sy < -50 || sx > w + 50 || sy > h + 50) continue;
        const cor = CORES[n.cat];
        const resp = 1 + Math.sin(t * 1.6 + n.fase) * 0.12 + (n.recente ? Math.sin(t * 4 + n.fase) * 0.15 : 0);
        const r = n.r * cam.z * resp * (i === hoverIdx ? 1.5 : 1);
        const halo = r * (4.5 + n.flash * 5);
        ctx.globalAlpha = 0.55 + n.flash * 0.45;
        ctx.drawImage(brilhos.get(cor)!, sx - halo / 2, sy - halo / 2, halo, halo);
        ctx.globalAlpha = 1;
        ctx.fillStyle = n.flash > 0.3 ? "#fff" : cor;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.2, r * 0.55), 0, Math.PI * 2);
        ctx.fill();
        n.flash = Math.max(0, n.flash - dt * 0.0022);
      }

      // rótulos de projetos e pessoas
      ctx.globalCompositeOperation = "source-over";
      ctx.textAlign = "center";
      for (let i = 0; i < nos.length; i++) {
        const n = nos[i];
        if (!visivel(n) || !(n.cat === "projeto" || n.cat === "meta" || n.cat === "hub-pessoa" || (n.cat === "hub-tag" && cam.z > 1.3))) continue;
        const [sx, sy] = paraTela(n.x, n.y);
        ctx.font = `${n.cat === "projeto" || n.cat === "meta" ? 600 : 500} ${n.cat === "hub-tag" ? 10 : 12}px ui-sans-serif, system-ui`;
        ctx.fillStyle = n.cat === "hub-tag" ? "rgba(160,170,190,0.7)" : "rgba(240,236,255,0.85)";
        const txt = n.label.length > 28 ? `${n.label.slice(0, 27)}…` : n.label;
        ctx.fillText(n.cat === "hub-pessoa" ? txt.replace(/^./, (c) => c.toUpperCase()) : txt, sx, sy - n.r * cam.z - 8);
      }
    };

    // ------------------------------------------------------------ laço
    let acumuladoDisparo = 0;
    const laco = (agora: number) => {
      const dt = Math.min(50, agora - ultimo);
      ultimo = agora;
      passo();
      // disparos espontâneos — mais intensos no modo apresentação
      acumuladoDisparo += dt * (apresentacaoRef.current ? 0.012 : 0.005) * Math.min(3, 0.5 + arestas.length / 120);
      while (acumuladoDisparo > 1 && arestas.length) {
        acumuladoDisparo--;
        const e = Math.floor(Math.random() * arestas.length);
        disparar(e, Math.random() < 0.5, 0);
      }
      desenhar(agora, dt);
      raf = requestAnimationFrame(laco);
    };
    raf = requestAnimationFrame(laco);

    // ------------------------------------------------------------ interação
    const noEm = (sx: number, sy: number) => {
      const [mx, my] = paraMundo(sx, sy);
      let melhor = -1;
      let md = Infinity;
      for (let i = 0; i < nos.length; i++) {
        const n = nos[i];
        if (!visivel(n)) continue;
        const d = Math.hypot(n.x - mx, n.y - my);
        if (d < Math.max(n.r + 4, 9 / cam.z) && d < md) {
          md = d;
          melhor = i;
        }
      }
      return melhor;
    };
    const pos = (ev: PointerEvent | WheelEvent) => {
      const r = canvas.getBoundingClientRect();
      return [ev.clientX - r.left, ev.clientY - r.top];
    };
    const onDown = (ev: PointerEvent) => {
      const [sx, sy] = pos(ev);
      const idx = noEm(sx, sy);
      arrastando = { tipo: idx >= 0 ? "no" : "pan", idx, sx, sy, cx: cam.x, cy: cam.y, moveu: false };
      canvas.setPointerCapture(ev.pointerId);
    };
    const onMove = (ev: PointerEvent) => {
      const [sx, sy] = pos(ev);
      if (arrastando) {
        if (Math.hypot(sx - arrastando.sx, sy - arrastando.sy) > 4) arrastando.moveu = true;
        if (arrastando.tipo === "pan") {
          const c = Math.cos(-cam.ang);
          const s = Math.sin(-cam.ang);
          const dx = (sx - arrastando.sx) / cam.z;
          const dy = (sy - arrastando.sy) / cam.z;
          cam.x = arrastando.cx - (dx * Math.cos(0) - dy * 0);
          cam.y = arrastando.cy - dy;
          void c;
          void s;
        } else {
          const [mx, my] = paraMundo(sx, sy);
          const n = nos[arrastando.idx];
          n.x = mx;
          n.y = my;
          n.vx = n.vy = 0;
          alpha = Math.max(alpha, 0.3);
        }
        return;
      }
      const idx = noEm(sx, sy);
      hoverIdx = idx;
      canvas.style.cursor = idx >= 0 ? "pointer" : "grab";
      setHover(idx >= 0 ? { x: sx, y: sy, label: nos[idx].label, cat: nos[idx].cat } : null);
    };
    const onUp = (ev: PointerEvent) => {
      const a = arrastando;
      arrastando = null;
      canvas.releasePointerCapture(ev.pointerId);
      if (a && !a.moveu && a.idx >= 0) {
        const n = nos[a.idx];
        n.flash = 1;
        for (const e of n.vizinhos) disparar(e, arestas[e].a === a.idx, 0);
        if (!n.id.startsWith("demo")) setTimeout(() => router.push(n.href), 350);
      }
    };
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const [sx, sy] = pos(ev);
      const [mx, my] = paraMundo(sx, sy);
      cam.z = Math.min(6, Math.max(0.15, cam.z * Math.exp(-ev.deltaY * 0.0015)));
      const [nx, ny] = paraMundo(sx, sy);
      cam.x += mx - nx;
      cam.y += my - ny;
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", redimensionar);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [grafo, router]);

  const totalItens = grafo.nos.filter((n) => !n.cat.startsWith("hub")).length;
  const totalSinapses = grafo.arestas.length;

  return (
    <div className={`fixed inset-x-0 bottom-0 ${apresentacao ? "top-0 z-30" : "top-[57px] z-0"} bg-black`}>
      <canvas ref={canvasRef} className="h-full w-full touch-none" style={{ cursor: "grab" }} />

      {hover && !apresentacao && (
        <div
          className="pointer-events-none absolute max-w-xs rounded-lg border border-white/10 bg-black/80 px-3 py-2 text-sm backdrop-blur"
          style={{ left: hover.x + 14, top: hover.y + 14 }}
        >
          <div className="text-xs" style={{ color: CORES[hover.cat] }}>
            {hover.cat === "hub-pessoa" ? "👤 pessoa" : hover.cat === "hub-tag" ? "🏷️ tag" : `${TIPO_INFO[hover.cat].emoji} ${TIPO_INFO[hover.cat].rotulo}`}
          </div>
          <div className="capitalize-first">{hover.label}</div>
        </div>
      )}

      {/* título */}
      <div className={`pointer-events-none absolute left-5 top-4 transition-opacity ${apresentacao ? "opacity-100" : "opacity-90"}`}>
        <div className="text-xs uppercase tracking-[0.3em] text-white/40">{modoDemo ? "demonstração" : "meu cérebro"}</div>
        <div className="text-2xl font-semibold text-white/90">
          {totalItens} <span className="text-white/40">memórias</span> · {totalSinapses} <span className="text-white/40">sinapses</span>
        </div>
      </div>

      {/* controles */}
      {!apresentacao && (
        <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end gap-2">
          <div className="flex max-w-2xl flex-wrap gap-1.5 rounded-xl border border-white/10 bg-black/60 p-2 backdrop-blur">
            {presentes.map((c) => {
              const off = ocultos.has(c);
              const nome = c === "hub-pessoa" ? "Pessoas" : c === "hub-tag" ? "Tags" : TIPO_INFO[c].rotulo;
              return (
                <button
                  key={c}
                  onClick={() => {
                    const s = new Set(ocultos);
                    if (off) s.delete(c);
                    else s.add(c);
                    setOcultos(s);
                  }}
                  className={`flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs ${off ? "text-white/30" : "text-white/80"}`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: off ? "transparent" : CORES[c], boxShadow: off ? `inset 0 0 0 1px ${CORES[c]}` : `0 0 8px ${CORES[c]}` }} />
                  {nome}
                </button>
              );
            })}
          </div>
          <div className="ml-auto flex gap-2">
            {entrada.length >= 5 && (
              <button onClick={() => setModoDemo(!modoDemo)} className="botao-sec bg-black/60 backdrop-blur">
                {modoDemo ? "Ver o real" : "Demonstração"}
              </button>
            )}
            <button onClick={() => setApresentacao(true)} className="botao">
              🎬 Modo apresentação
            </button>
          </div>
        </div>
      )}

      {apresentacao && (
        <button onClick={() => setApresentacao(false)} className="absolute right-4 top-4 rounded-full bg-white/5 px-3 py-1 text-xs text-white/40 hover:text-white">
          sair (esc)
        </button>
      )}
      <TeclaEsc ativo={apresentacao} sair={() => setApresentacao(false)} />

      {modoDemo && entrada.length < 5 && (
        <div className="pointer-events-none absolute inset-x-0 top-20 text-center text-sm text-white/50">
          Seu cérebro ainda tem poucas memórias — isto é uma demonstração. Alimente e veja o seu crescer.
        </div>
      )}
    </div>
  );
}

function TeclaEsc({ ativo, sair }: { ativo: boolean; sair: () => void }) {
  useEffect(() => {
    if (!ativo) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && sair();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [ativo, sair]);
  return null;
}
