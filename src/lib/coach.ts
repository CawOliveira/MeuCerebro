import "server-only";
import { atualizarItem, criarItem, obterItem, pendencias, agenda } from "./cerebro";
import { db } from "./db";
import { hojeBR } from "./datas";
import { resumoMemorizacao } from "./memorizacao";
import { AREAS_RODA, type AreaRoda } from "./tecnicas";
import type { Item } from "./tipos";

/**
 * Coach pessoal: metas, check-in diário, revisão semanal e incubadora de ideias.
 * Dinheiro fica no app de finanças; aqui é a pessoa.
 */

const COLS =
  "id,tipo,titulo,conteudo,tags,status,origem,confianca,revisao,fonte,projeto_id,fixado,arquivado,data,pessoas,prioridade,concluido_em,meta_id,progresso,humor,energia,privado,proxima_revisao,criado_em,atualizado_em";
const inicioDoDia = (dia = hojeBR()) => new Date(`${dia}T00:00:00-03:00`).toISOString();
const diasAtras = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
const media = (v: number[]) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null);

// ---------------------------------------------------------------------------
// Check-in
// ---------------------------------------------------------------------------
export async function checkinDeHoje(): Promise<Item | null> {
  const { data } = await db()
    .from("itens")
    .select(COLS)
    .eq("tipo", "checkin")
    .eq("arquivado", false)
    .gte("criado_em", inicioDoDia())
    .order("criado_em", { ascending: false })
    .limit(1);
  return ((data ?? []) as Item[])[0] ?? null;
}

/** Um check-in por dia: se já existe hoje, atualiza. */
export async function registrarCheckin(c: { humor: number; energia: number; nota?: string; origem: string }) {
  const nota = c.nota?.trim() ?? "";
  const existente = await checkinDeHoje();
  if (existente) {
    const conteudo = nota ? (existente.conteudo && existente.conteudo !== "—" ? `${existente.conteudo}\n\n${nota}` : nota) : existente.conteudo;
    return { item: await atualizarItem(existente.id, { humor: c.humor, energia: c.energia, conteudo, modo: "substituir", origem: c.origem }), novo: false };
  }
  const [, m, d] = hojeBR().split("-");
  const r = await criarItem({ tipo: "checkin", titulo: `Check-in ${d}/${m}`, conteudo: nota || "—", humor: c.humor, energia: c.energia, origem: c.origem });
  if (!r.criado) throw new Error("Não consegui salvar o check-in.");
  return { item: r.item, novo: true };
}

export async function historicoCheckins(dias = 30): Promise<Item[]> {
  const { data, error } = await db()
    .from("itens")
    .select(COLS)
    .eq("tipo", "checkin")
    .eq("arquivado", false)
    .gte("criado_em", diasAtras(dias))
    .order("criado_em", { ascending: true });
  if (error) throw new Error(error.message);
  return data as Item[];
}

export function resumoCheckins(lista: Item[]) {
  const h = lista.map((c) => c.humor).filter((v): v is number => v != null);
  const e = lista.map((c) => c.energia).filter((v): v is number => v != null);
  return { dias: lista.length, humor: media(h), energia: media(e) };
}

// ---------------------------------------------------------------------------
// Metas
// ---------------------------------------------------------------------------
export type MetaComProgresso = Item & {
  vinculados: { projetos: number; tarefas: number; tarefasFeitas: number; outros: number; habitos: string[] };
};

export async function listarMetas(incluirFechadas = false): Promise<MetaComProgresso[]> {
  let q = db().from("itens").select(COLS).eq("tipo", "meta").eq("arquivado", false).order("criado_em");
  // Tolerante: qualquer status que não seja "fechado" conta como meta em andamento.
  if (!incluirFechadas) q = q.or("status.is.null,status.not.in.(concluida,concluido,abandonada,abandonado)");
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const metas = data as Item[];
  if (!metas.length) return [];
  const ids = metas.map((m) => m.id);
  const [{ data: filhos }, { data: habs }] = await Promise.all([
    db().from("itens").select("meta_id,tipo,status").in("meta_id", ids).eq("arquivado", false),
    db().from("habitos").select("meta_id,nome").in("meta_id", ids).eq("ativo", true),
  ]);
  return metas.map((m) => {
    const f = ((filhos ?? []) as { meta_id: string; tipo: string; status: string | null }[]).filter((x) => x.meta_id === m.id);
    return {
      ...m,
      vinculados: {
        projetos: f.filter((x) => x.tipo === "projeto").length,
        tarefas: f.filter((x) => x.tipo === "tarefa").length,
        tarefasFeitas: f.filter((x) => x.tipo === "tarefa" && x.status === "feita").length,
        outros: f.filter((x) => x.tipo !== "projeto" && x.tipo !== "tarefa").length,
        habitos: ((habs ?? []) as { meta_id: string; nome: string }[]).filter((h) => h.meta_id === m.id).map((h) => h.nome),
      },
    };
  });
}

export async function resolverMeta(ref: string): Promise<Item | null> {
  const r = ref.trim();
  if (!r) return null;
  if (/^[0-9a-f-]{36}$/i.test(r)) {
    const i = await obterItem(r);
    return i?.tipo === "meta" ? i : null;
  }
  const { data } = await db()
    .from("itens")
    .select(COLS)
    .eq("tipo", "meta")
    .eq("arquivado", false)
    .ilike("titulo", `%${r.replace(/[%_]/g, "")}%`)
    .order("criado_em", { ascending: false })
    .limit(1);
  return ((data ?? []) as Item[])[0] ?? null;
}

// ---------------------------------------------------------------------------
// Incubadora de ideias
// ---------------------------------------------------------------------------
export const DECISOES_IDEIA = ["desenvolver", "pausar", "descartar", "virar_projeto", "manter"] as const;
export type DecisaoIdeia = (typeof DECISOES_IDEIA)[number];

export async function ideiasParaDecidir(limite = 10): Promise<Item[]> {
  const { data, error } = await db()
    .from("itens")
    .select(COLS)
    .eq("tipo", "ideia")
    .eq("arquivado", false)
    .neq("revisao", "rejeitado")
    .in("status", ["crua", "desenvolvendo", "pausada"])
    .lte("proxima_revisao", new Date().toISOString())
    .order("proxima_revisao")
    .limit(limite);
  if (error) throw new Error(error.message);
  return data as Item[];
}

export async function decidirIdeia(id: string, decisao: DecisaoIdeia, origem: string, nota?: string) {
  const ideia = await obterItem(id);
  if (!ideia || ideia.tipo !== "ideia") throw new Error("Ideia não encontrada.");
  const em = (dias: number) => new Date(Date.now() + dias * 864e5).toISOString();
  const conteudo = nota?.trim() ? `\n\n**Decisão (${hojeBR()}): ${decisao.replace("_", " ")}** — ${nota.trim()}` : undefined;
  const base = { origem, conteudo, modo: "acrescentar" as const };
  let item: Item;
  switch (decisao) {
    case "desenvolver":
      item = await atualizarItem(id, { ...base, status: "desenvolvendo" });
      break;
    case "pausar":
      item = await atualizarItem(id, { ...base, status: "pausada" });
      break;
    case "descartar":
      item = await atualizarItem(id, { ...base, status: "descartada" });
      break;
    case "virar_projeto":
      item = await atualizarItem(id, { ...base, tipo: "projeto", status: "ativo" });
      break;
    case "manter":
      item = await atualizarItem(id, { ...base, status: ideia.status ?? "crua" });
      break;
  }
  const proxima = { desenvolver: em(30), pausar: em(60), manter: em(14), descartar: null, virar_projeto: null }[decisao];
  await db().from("itens").update({ proxima_revisao: proxima }).eq("id", id);
  return { item, proxima };
}

// ---------------------------------------------------------------------------
// Roda da vida
// ---------------------------------------------------------------------------
export type Avaliacao = {
  id: string;
  notas: Partial<Record<AreaRoda, number>>;
  foco: string | null;
  reflexao: string;
  origem: string;
  criado_em: string;
};

export async function salvarRodaDaVida(a: { notas: Partial<Record<AreaRoda, number>>; foco?: string; reflexao?: string; origem: string }) {
  const notas = Object.fromEntries(
    Object.entries(a.notas)
      .filter(([k, v]) => (AREAS_RODA as readonly string[]).includes(k) && typeof v === "number")
      .map(([k, v]) => [k, Math.min(10, Math.max(0, Math.round(v as number)))]),
  );
  if (!Object.keys(notas).length) throw new Error("Nenhuma nota válida.");
  const { data, error } = await db()
    .from("avaliacoes")
    .insert({ tipo: "roda_da_vida", notas, foco: a.foco ?? null, reflexao: a.reflexao ?? "", origem: a.origem })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as Avaliacao;
}

export async function historicoRoda(limite = 12): Promise<Avaliacao[]> {
  const { data, error } = await db()
    .from("avaliacoes")
    .select("*")
    .eq("tipo", "roda_da_vida")
    .order("criado_em", { ascending: false })
    .limit(limite);
  if (error) throw new Error(error.message);
  return data as Avaliacao[];
}

// ---------------------------------------------------------------------------
// Revisão semanal: junta tudo para o coach conduzir
// ---------------------------------------------------------------------------
export async function dadosDaSemana() {
  const desde = diasAtras(7);
  const [feitas, abertas, criados, checkins, metas, ideias, inbox, eventos, mem, praticados, ultimaRevisao] = await Promise.all([
    db().from("itens").select("id,titulo,conteudo,concluido_em,meta_id").eq("tipo", "tarefa").eq("status", "feita").gte("concluido_em", desde),
    pendencias({ limite: 100 }),
    db().from("itens").select("tipo").gte("criado_em", desde).eq("arquivado", false),
    historicoCheckins(7),
    listarMetas(),
    ideiasParaDecidir(20),
    db().from("itens").select("id", { count: "exact", head: true }).eq("tipo", "inbox").eq("arquivado", false),
    agenda({ de: new Date().toISOString(), ate: new Date(Date.now() + 7 * 864e5).toISOString() }),
    resumoMemorizacao(),
    db().from("itens").select("id", { count: "exact", head: true }).eq("tipo", "memorizar").gte("revisado_em", desde),
    db()
      .from("itens")
      .select("titulo,conteudo,criado_em")
      .eq("tipo", "diario")
      .contains("tags", ["revisao-semanal"])
      .order("criado_em", { ascending: false })
      .limit(1),
  ]);

  const porTipo: Record<string, number> = {};
  for (const r of (criados.data ?? []) as { tipo: string }[]) porTipo[r.tipo] = (porTipo[r.tipo] ?? 0) + 1;
  const agora = Date.now();
  const em7 = agora + 7 * 864e5;

  return {
    feitas: (feitas.data ?? []) as { id: string; titulo: string | null; conteudo: string; concluido_em: string; meta_id: string | null }[],
    atrasadas: abertas.filter((t) => t.data && new Date(t.data).getTime() < agora),
    proximas: abertas.filter((t) => t.data && new Date(t.data).getTime() >= agora && new Date(t.data).getTime() <= em7),
    semPrazo: abertas.filter((t) => !t.data).length,
    criadosPorTipo: porTipo,
    checkins,
    humor: resumoCheckins(checkins),
    metas,
    ideias,
    inbox: inbox.count ?? 0,
    eventos,
    cards: { praticados: praticados.count ?? 0, vencidos: mem.vencidos, dominados: mem.dominados },
    ultimaRevisao: ((ultimaRevisao.data ?? []) as { titulo: string | null; conteudo: string; criado_em: string }[])[0] ?? null,
  };
}
