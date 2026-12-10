import "server-only";
import { historicoCheckins, listarMetas } from "./coach";
import { hojeBR, paraInput } from "./datas";
import { db } from "./db";

/**
 * Inferências: o servidor só calcula e cruza dados; quem interpreta e conversa é a IA conectada.
 * Cada observação tem um peso (0–100) para ordenar o que é mais relevante.
 */
export type Categoria = "padrao" | "adiada" | "meta" | "pessoa" | "conflito";
export type Observacao = { categoria: Categoria; peso: number; texto: string; ids: string[] };

const DIAS_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const diaDe = (iso: string) => paraInput(iso, false);
const semanaDe = (dia: string) => new Date(`${dia}T12:00:00-03:00`).getUTCDay();
const media = (v: number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);
const um = (n: number) => n.toFixed(1).replace(".", ",");
const diasEntre = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 864e5);
const corta = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s).replace(/\s+/g, " ");

// ---------------------------------------------------------------------------
// 1. Padrões: hábitos × humor/energia × dia da semana
// ---------------------------------------------------------------------------
async function padroes(): Promise<Observacao[]> {
  const obs: Observacao[] = [];
  const [checkins, { data: hs }, { data: rs }] = await Promise.all([
    historicoCheckins(60),
    db().from("habitos").select("id,nome,tipo,por_semana,criado_em").eq("ativo", true),
    db()
      .from("habito_registros")
      .select("habito_id,dia,vezes,nota")
      .gte("dia", diaDe(new Date(Date.now() - 60 * 864e5).toISOString())),
  ]);
  const humorDia = new Map<string, { humor: number | null; energia: number | null }>();
  for (const c of checkins) humorDia.set(diaDe(c.criado_em), { humor: c.humor, energia: c.energia });
  const habitos = (hs ?? []) as { id: string; nome: string; tipo: "bom" | "ruim"; por_semana: number; criado_em: string }[];
  const regs = (rs ?? []) as { habito_id: string; dia: string; vezes: number; nota: string | null }[];

  for (const h of habitos) {
    const meus = regs.filter((r) => r.habito_id === h.id);
    const comHabito = new Set(meus.map((r) => r.dia));
    const desde = diaDe(h.criado_em);

    // humor/energia nos dias com × sem o hábito
    const dias = [...humorDia.entries()].filter(([d]) => d >= desde);
    for (const k of ["energia", "humor"] as const) {
      const com = dias.filter(([d, v]) => comHabito.has(d) && v[k] != null).map(([, v]) => v[k]!);
      const sem = dias.filter(([d, v]) => !comHabito.has(d) && v[k] != null).map(([, v]) => v[k]!);
      if (com.length < 3 || sem.length < 3) continue;
      const dif = media(com) - media(sem);
      if (Math.abs(dif) < 0.6) continue;
      obs.push({
        categoria: "padrao",
        peso: Math.min(90, 50 + Math.abs(dif) * 15 + Math.min(com.length, 10)),
        texto: `Nos dias em que **${h.nome}** ${h.tipo === "ruim" ? "acontece" : "é feito"}, seu ${k} médio é ${um(media(com))}; nos outros, ${um(media(sem))} (${com.length} vs ${sem.length} dias com check-in). Correlação, não prova de causa — vale perguntar o que vem primeiro.`,
        ids: [h.id],
      });
      break; // um cruzamento por hábito basta
    }

    // hábito ruim: concentração em dia da semana
    if (h.tipo === "ruim") {
      const total = meus.reduce((s, r) => s + r.vezes, 0);
      if (total >= 5) {
        const porDia = Array(7).fill(0) as number[];
        meus.forEach((r) => (porDia[semanaDe(r.dia)] += r.vezes));
        const max = Math.max(...porDia);
        const qual = porDia.indexOf(max);
        if (max >= 3 && max / total >= 0.35) {
          obs.push({
            categoria: "padrao",
            peso: 60 + Math.round((max / total) * 20),
            texto: `**${h.nome}** se concentra na ${DIAS_SEMANA[qual]}: ${max} de ${total} vezes nos últimos 60 dias. O que costuma acontecer nesse dia?`,
            ids: [h.id],
          });
        }
      }
      const notas = meus.filter((r) => r.nota).map((r) => `${r.dia.slice(5)}: ${r.nota}`);
      if (notas.length >= 3) {
        obs.push({
          categoria: "padrao",
          peso: 55,
          texto: `Gatilhos anotados de **${h.nome}** (procure o que se repete): ${notas.slice(0, 8).join(" · ")}`,
          ids: [h.id],
        });
      }
    }

    // hábito bom caindo: semana atual bem abaixo das 3 anteriores
    if (h.tipo === "bom" && diasEntre(h.criado_em, new Date().toISOString()) >= 21) {
      const semana = (n: number) => {
        const ini = diaDe(new Date(Date.now() - (n + 1) * 7 * 864e5).toISOString());
        const fim = diaDe(new Date(Date.now() - n * 7 * 864e5).toISOString());
        return meus.filter((r) => r.dia > ini && r.dia <= fim).length;
      };
      const atual = semana(0);
      const antes = media([semana(1), semana(2), semana(3)]);
      if (antes >= 2 && atual <= antes / 2) {
        obs.push({
          categoria: "padrao",
          peso: 70,
          texto: `**${h.nome}** caiu: ${atual}x nos últimos 7 dias, contra ~${um(antes)}x por semana antes. O que mudou? (versão de 2 minutos ajuda a não zerar)`,
          ids: [h.id],
        });
      }
    }
  }

  // humor por dia da semana
  if (checkins.length >= 14) {
    const porDia = Array.from({ length: 7 }, () => [] as number[]);
    checkins.forEach((c) => c.humor != null && porDia[semanaDe(diaDe(c.criado_em))].push(c.humor));
    const geral = media(checkins.map((c) => c.humor).filter((v): v is number => v != null));
    const medias = porDia.map((l) => (l.length >= 2 ? media(l) : null));
    const piores = medias.map((m, i) => ({ m, i })).filter((x) => x.m != null && geral - x.m! >= 0.7);
    for (const p of piores.slice(0, 1)) {
      obs.push({
        categoria: "padrao",
        peso: 58,
        texto: `Seu humor costuma cair na ${DIAS_SEMANA[p.i]} (${um(p.m!)} contra ${um(geral)} na média).`,
        ids: [],
      });
    }
  }

  // energia baixa recorrente
  const ult7 = checkins.filter((c) => diaDe(c.criado_em) > diaDe(new Date(Date.now() - 7 * 864e5).toISOString()));
  const baixa = ult7.filter((c) => (c.energia ?? 5) <= 2).length;
  if (ult7.length >= 3 && baixa / ult7.length >= 0.5) {
    obs.push({
      categoria: "padrao",
      peso: 75,
      texto: `Energia baixa (≤2) em ${baixa} dos últimos ${ult7.length} check-ins. Sono, alimentação, excesso de tela ou carga demais? Planos ambiciosos rendem pouco com energia assim.`,
      ids: [],
    });
  }
  return obs;
}

// ---------------------------------------------------------------------------
// 2. Tarefas que você empurra
// ---------------------------------------------------------------------------
async function adiadas(): Promise<Observacao[]> {
  const { data } = await db()
    .from("itens")
    .select("id,titulo,conteudo,data,adiamentos,criado_em,atualizado_em,prioridade")
    .eq("tipo", "tarefa")
    .eq("arquivado", false)
    .or("status.is.null,status.neq.feita");
  const tarefas = (data ?? []) as {
    id: string;
    titulo: string | null;
    conteudo: string;
    data: string | null;
    adiamentos: number;
    criado_em: string;
    atualizado_em: string;
    prioridade: string | null;
  }[];
  const hoje = hojeBR();
  const agora = new Date().toISOString();
  const nome = (t: (typeof tarefas)[number]) => `**${t.titulo ?? corta(t.conteudo, 60)}**`;
  const obs: Observacao[] = [];

  for (const t of tarefas) {
    if (t.adiamentos >= 2) {
      obs.push({
        categoria: "adiada",
        peso: Math.min(95, 60 + t.adiamentos * 8),
        texto: `${nome(t)} já foi adiada ${t.adiamentos} vezes. Está grande demais, não está clara, depende de alguém — ou não é prioridade de verdade?`,
        ids: [t.id],
      });
    } else if (t.data && diaDe(t.data) < hoje && diasEntre(t.data, agora) >= 7) {
      obs.push({
        categoria: "adiada",
        peso: Math.min(85, 55 + diasEntre(t.data, agora)),
        texto: `${nome(t)} está atrasada há ${diasEntre(t.data, agora)} dias. Fazer, reagendar com data realista ou soltar?`,
        ids: [t.id],
      });
    } else if (!t.data && diasEntre(t.criado_em, agora) >= 30 && diasEntre(t.atualizado_em, agora) >= 21) {
      obs.push({
        categoria: "adiada",
        peso: 45 + (t.prioridade === "alta" ? 15 : 0),
        texto: `${nome(t)} está parada há ${diasEntre(t.atualizado_em, agora)} dias sem prazo. Ainda faz sentido?`,
        ids: [t.id],
      });
    }
  }
  return obs;
}

// ---------------------------------------------------------------------------
// 3. Metas em risco
// ---------------------------------------------------------------------------
async function metasEmRisco(): Promise<Observacao[]> {
  const metas = await listarMetas();
  const agora = new Date().toISOString();
  const obs: Observacao[] = [];
  for (const m of metas) {
    if (m.status === "pausada") continue;
    const p = m.progresso ?? 0;
    const nome = `**${m.titulo ?? "meta sem título"}**`;
    const v = m.vinculados;
    if (m.data) {
      const total = Math.max(1, diasEntre(m.criado_em, m.data));
      const passou = diasEntre(m.criado_em, agora);
      const faltam = diasEntre(agora, m.data);
      const esperado = Math.min(100, Math.round((passou / total) * 100));
      if (faltam < 0) {
        obs.push({ categoria: "meta", peso: 85, texto: `${nome} passou do prazo há ${-faltam} dias, em ${p}%. Renegociar o prazo, ajustar o tamanho ou encerrar?`, ids: [m.id] });
        continue;
      }
      if (p < esperado - 25) {
        obs.push({
          categoria: "meta",
          peso: 80,
          texto: `${nome} está em ${p}%, mas pelo tempo que passou deveria estar perto de ${esperado}% (faltam ${faltam} dias). Qual o próximo passo concreto desta semana?`,
          ids: [m.id],
        });
        continue;
      }
    }
    if (v.projetos + v.tarefas + v.outros + v.habitos.length === 0) {
      obs.push({
        categoria: "meta",
        peso: 65,
        texto: `${nome} não tem nenhuma tarefa, projeto ou hábito ligado — meta sem próximo passo tende a ficar só no desejo.${m.data ? "" : " Também não tem prazo."}`,
        ids: [m.id],
      });
    } else if (diasEntre(m.atualizado_em, agora) >= 30 && v.tarefasFeitas === 0) {
      obs.push({ categoria: "meta", peso: 55, texto: `${nome} não anda há ${diasEntre(m.atualizado_em, agora)} dias (${p}%).`, ids: [m.id] });
    }
  }
  return obs;
}

// ---------------------------------------------------------------------------
// 4. Pessoas: fatos novos que ainda não estão na ficha
// ---------------------------------------------------------------------------
async function pessoas(): Promise<Observacao[]> {
  const desde = new Date(Date.now() - 21 * 864e5).toISOString();
  const [{ data: recentes }, { data: fichas }] = await Promise.all([
    db()
      .from("itens")
      .select("id,tipo,titulo,conteudo,pessoas,atualizado_em")
      .eq("arquivado", false)
      .neq("tipo", "pessoa")
      .neq("tipo", "checkin")
      .eq("privado", false)
      .gte("atualizado_em", desde)
      .not("pessoas", "eq", "{}"),
    db().from("itens").select("id,titulo,data,atualizado_em").eq("tipo", "pessoa").eq("arquivado", false),
  ]);
  type R = { id: string; tipo: string; titulo: string | null; conteudo: string; pessoas: string[]; atualizado_em: string };
  const fs = (fichas ?? []) as { id: string; titulo: string | null; data: string | null; atualizado_em: string }[];
  const porPessoa = new Map<string, R[]>();
  for (const r of (recentes ?? []) as R[]) for (const p of r.pessoas ?? []) porPessoa.set(p, [...(porPessoa.get(p) ?? []), r]);

  const obs: Observacao[] = [];
  for (const [p, itens] of porPessoa) {
    const ficha = fs.find((f) => (f.titulo ?? "").toLowerCase().split(/\s+/)[0] === p.toLowerCase().split(/\s+/)[0]);
    const trechos = itens.slice(0, 4).map((i) => `[${i.tipo}] ${corta(i.titulo ? `${i.titulo}: ${i.conteudo}` : i.conteudo, 110)}`);
    if (!ficha) {
      if (itens.length >= 2) {
        obs.push({
          categoria: "pessoa",
          peso: 50 + Math.min(itens.length, 8) * 3,
          texto: `**${p}** apareceu ${itens.length}x nas últimas 3 semanas e não tem ficha. Vale criar? Trechos: ${trechos.join(" · ")}`,
          ids: itens.map((i) => i.id),
        });
      }
      continue;
    }
    const novos = itens.filter((i) => i.atualizado_em > ficha.atualizado_em);
    if (novos.length) {
      obs.push({
        categoria: "pessoa",
        peso: 45 + Math.min(novos.length, 6) * 4,
        texto: `Coisas novas citando **${ficha.titulo}** depois da última atualização da ficha — extraia fatos duradouros (gostos, datas, combinados) e ofereça acrescentar: ${novos
          .slice(0, 4)
          .map((i) => `[${i.tipo}] ${corta(i.titulo ? `${i.titulo}: ${i.conteudo}` : i.conteudo, 110)}`)
          .join(" · ")}`,
        ids: [ficha.id, ...novos.map((i) => i.id)],
      });
    }
    if (!ficha.data && itens.length >= 2) {
      obs.push({ categoria: "pessoa", peso: 35, texto: `A ficha de **${ficha.titulo}** não tem aniversário. Você sabe?`, ids: [ficha.id] });
    }
  }
  return obs;
}

// ---------------------------------------------------------------------------
// 5. Possíveis contradições / duplicatas
// ---------------------------------------------------------------------------
async function conflitos(): Promise<Observacao[]> {
  const { data, error } = await db().rpc("possiveis_conflitos", { dias: 21, limiar: 0.35, limite: 8 });
  if (error || !data?.length) return [];
  const pares = data as { novo: string; antigo: string; similaridade: number }[];
  const ids = [...new Set(pares.flatMap((p) => [p.novo, p.antigo]))];
  const { data: itens } = await db().from("itens").select("id,tipo,titulo,conteudo,atualizado_em").in("id", ids);
  const mapa = new Map(((itens ?? []) as { id: string; tipo: string; titulo: string | null; conteudo: string; atualizado_em: string }[]).map((i) => [i.id, i]));
  const vistos = new Set<string>();
  const obs: Observacao[] = [];
  for (const p of pares) {
    const chave = [p.novo, p.antigo].sort().join();
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const n = mapa.get(p.novo);
    const a = mapa.get(p.antigo);
    if (!n || !a) continue;
    const t = (i: typeof n) => corta(i.titulo ? `${i.titulo}: ${i.conteudo}` : i.conteudo, 140);
    obs.push({
      categoria: "conflito",
      peso: 40 + Math.round(p.similaridade * 40),
      texto: `Parecidos (${n.tipo}): NOVO (${diaDe(n.atualizado_em)}) “${t(n)}” × ANTIGO (${diaDe(a.atualizado_em)}) “${t(a)}”. Se for a mesma coisa, junte; se um contradiz o outro, pergunte qual vale e atualize/arquive o antigo.`,
      ids: [n.id, a.id],
    });
  }
  return obs;
}

// ---------------------------------------------------------------------------
export async function gerarInsights(opts: { categorias?: Categoria[]; limite?: number } = {}) {
  const quer = (c: Categoria) => !opts.categorias?.length || opts.categorias.includes(c);
  const partes = await Promise.all([
    quer("padrao") ? padroes() : [],
    quer("adiada") ? adiadas() : [],
    quer("meta") ? metasEmRisco() : [],
    quer("pessoa") ? pessoas() : [],
    quer("conflito") ? conflitos() : [],
  ]);
  const todas = partes.flat().sort((a, b) => b.peso - a.peso);
  // diversidade: no máximo 3 de cada categoria no topo
  const conta: Partial<Record<Categoria, number>> = {};
  const escolhidas: Observacao[] = [];
  for (const o of todas) {
    if ((conta[o.categoria] ?? 0) >= 3) continue;
    conta[o.categoria] = (conta[o.categoria] ?? 0) + 1;
    escolhidas.push(o);
    if (escolhidas.length >= (opts.limite ?? 8)) break;
  }
  return { observacoes: escolhidas, total: todas.length };
}
