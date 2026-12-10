import "server-only";
import { agenda, atualizarItem, criarItem, normalizarData, pendencias } from "./cerebro";
import { checkinDeHoje, ideiasParaDecidir, listarMetas } from "./coach";
import { hojeBR, paraInput } from "./datas";
import { db } from "./db";
import { resumoMemorizacao } from "./memorizacao";
import type { Item } from "./tipos";

const COLS =
  "id,tipo,titulo,conteudo,tags,status,origem,confianca,revisao,fonte,projeto_id,fixado,arquivado,data,pessoas,prioridade,concluido_em,meta_id,progresso,humor,energia,privado,proxima_revisao,criado_em,atualizado_em";
const somaDias = (dia: string, n: number) => {
  const d = new Date(`${dia}T12:00:00-03:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return paraInput(d.toISOString(), false);
};
const limpar = (s: string) => s.trim().replace(/[%_,(){}"]/g, "");

// ===========================================================================
// Hábitos
// ===========================================================================
export type Habito = {
  id: string;
  nome: string;
  tipo: "bom" | "ruim";
  area: string | null;
  por_semana: number;
  meta_id: string | null;
  motivo: string;
  ativo: boolean;
  criado_em: string;
};
export type Registro = { habito_id: string; dia: string; vezes: number; nota: string | null };
export type HabitoResumo = Habito & {
  hoje: boolean;
  sequencia: number; // bom: dias seguidos feitos · ruim: dias seguidos SEM
  semana: number; // vezes nos últimos 7 dias
  mes: number; // vezes nos últimos 30 dias
  dias: Record<string, number>; // últimos 30 dias: dia → vezes
  notas: { dia: string; nota: string }[];
};

export async function criarHabito(h: { nome: string; tipo?: "bom" | "ruim"; area?: string; por_semana?: number; meta_id?: string | null; motivo?: string }) {
  const { data, error } = await db()
    .from("habitos")
    .insert({
      nome: h.nome.trim(),
      tipo: h.tipo ?? "bom",
      area: h.area?.trim().toLowerCase() || null,
      por_semana: Math.min(7, Math.max(1, h.por_semana ?? 7)),
      meta_id: h.meta_id ?? null,
      motivo: h.motivo ?? "",
    })
    .select("*")
    .single();
  if (error) throw new Error(error.code === "23505" ? `Já existe um hábito "${h.nome}".` : error.message);
  return data as Habito;
}

export async function resolverHabito(ref: string): Promise<Habito | null> {
  const r = ref.trim();
  if (/^[0-9a-f-]{36}$/i.test(r)) {
    const { data } = await db().from("habitos").select("*").eq("id", r).maybeSingle();
    return data as Habito | null;
  }
  const { data } = await db().from("habitos").select("*").eq("ativo", true).ilike("nome", `%${limpar(r)}%`).order("criado_em").limit(1);
  return ((data ?? []) as Habito[])[0] ?? null;
}

/** Marca (ou desmarca) um hábito num dia. Hábitos ruins podem somar várias vezes. */
export async function registrarHabito(habito: Habito, o: { dia?: string; vezes?: number; nota?: string; desfazer?: boolean; origem: string }) {
  const dia = o.dia ?? hojeBR();
  if (o.desfazer) {
    await db().from("habito_registros").delete().eq("habito_id", habito.id).eq("dia", dia);
    return { dia, vezes: 0 };
  }
  const { data: atual } = await db().from("habito_registros").select("vezes,nota").eq("habito_id", habito.id).eq("dia", dia).maybeSingle();
  const vezes = habito.tipo === "ruim" && atual ? (atual.vezes as number) + (o.vezes ?? 1) : (o.vezes ?? 1);
  const nota = [atual?.nota, o.nota?.trim()].filter(Boolean).join(" · ") || null;
  const { error } = await db().from("habito_registros").upsert({ habito_id: habito.id, dia, vezes, nota, origem: o.origem }, { onConflict: "habito_id,dia" });
  if (error) throw new Error(error.message);
  return { dia, vezes };
}

export async function listarHabitos(): Promise<HabitoResumo[]> {
  const hoje = hojeBR();
  const desde = somaDias(hoje, -59);
  const [{ data: hs, error }, { data: rs }] = await Promise.all([
    db().from("habitos").select("*").eq("ativo", true).order("tipo").order("criado_em"),
    db().from("habito_registros").select("habito_id,dia,vezes,nota").gte("dia", desde),
  ]);
  if (error) throw new Error(error.message);
  const regs = (rs ?? []) as Registro[];
  return ((hs ?? []) as Habito[]).map((h) => {
    const meus = regs.filter((r) => r.habito_id === h.id);
    const porDia = new Map(meus.map((r) => [r.dia, r.vezes]));
    const inicio = paraInput(h.criado_em, false);
    // sequência
    let seq = 0;
    if (h.tipo === "bom") {
      let d = porDia.has(hoje) ? hoje : somaDias(hoje, -1); // hoje ainda não feito não quebra a sequência
      while (porDia.has(d)) {
        seq++;
        d = somaDias(d, -1);
      }
    } else {
      let d = hoje;
      while (!porDia.has(d) && d >= inicio && seq < 365) {
        seq++;
        d = somaDias(d, -1);
      }
    }
    const conta = (n: number) => meus.filter((r) => r.dia > somaDias(hoje, -n)).reduce((s, r) => s + r.vezes, 0);
    const dias: Record<string, number> = {};
    for (let i = 29; i >= 0; i--) {
      const d = somaDias(hoje, -i);
      dias[d] = porDia.get(d) ?? 0;
    }
    return {
      ...h,
      hoje: porDia.has(hoje),
      sequencia: seq,
      semana: conta(7),
      mes: conta(30),
      dias,
      notas: meus.filter((r) => r.nota).map((r) => ({ dia: r.dia, nota: r.nota! })).sort((a, b) => b.dia.localeCompare(a.dia)).slice(0, 15),
    };
  });
}

// ===========================================================================
// Pessoas
// ===========================================================================
/** Próxima ocorrência (aniversário) de uma data, a partir de hoje. */
function proximoAniversario(iso: string): { dia: string; em: number; idade: number | null } {
  const [ano, mes, d] = paraInput(iso, false).split("-").map(Number);
  const hoje = hojeBR();
  const anoAtual = Number(hoje.slice(0, 4));
  const fmt = (a: number) => `${a}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  let alvo = fmt(anoAtual);
  if (alvo < hoje) alvo = fmt(anoAtual + 1);
  const em = Math.round((new Date(`${alvo}T12:00:00-03:00`).getTime() - new Date(`${hoje}T12:00:00-03:00`).getTime()) / 864e5);
  // ano 1900 (ou anterior) = ano desconhecido
  return { dia: alvo, em, idade: ano > 1900 ? Number(alvo.slice(0, 4)) - ano : null };
}

export async function aniversarios(dias = 30) {
  const { data } = await db().from("itens").select("id,titulo,data").eq("tipo", "pessoa").eq("arquivado", false).not("data", "is", null);
  return ((data ?? []) as { id: string; titulo: string | null; data: string }[])
    .map((p) => ({ id: p.id, nome: p.titulo ?? "(sem nome)", ...proximoAniversario(p.data) }))
    .filter((p) => p.em <= dias)
    .sort((a, b) => a.em - b.em);
}

export async function fichaPessoa(nome: string) {
  const n = limpar(nome);
  const { data: fichas } = await db().from("itens").select(COLS).eq("tipo", "pessoa").eq("arquivado", false).ilike("titulo", `%${n}%`).limit(3);
  const ficha = ((fichas ?? []) as Item[])[0] ?? null;
  const chave = (ficha?.titulo ?? nome).trim().toLowerCase().split(/\s+/)[0];
  const { data: rel } = await db()
    .from("itens")
    .select(COLS)
    .eq("arquivado", false)
    .neq("tipo", "pessoa")
    .or(`pessoas.cs.{${chave}},titulo.ilike.%${n}%`)
    .order("atualizado_em", { ascending: false })
    .limit(40);
  const relacionados = (rel ?? []) as Item[];
  return {
    ficha,
    aniversario: ficha?.data ? proximoAniversario(ficha.data) : null,
    tarefasAbertas: relacionados.filter((i) => i.tipo === "tarefa" && i.status !== "feita"),
    eventos: relacionados.filter((i) => i.tipo === "evento"),
    outros: relacionados.filter((i) => i.tipo !== "tarefa" && i.tipo !== "evento"),
  };
}

// ===========================================================================
// Onde está (objetos)
// ===========================================================================
const TAG_ONDE = "onde-esta";

export async function guardei(objeto: string, lugar: string, origem: string) {
  const o = objeto.trim();
  const { data } = await db().from("itens").select(COLS).eq("tipo", "info").contains("tags", [TAG_ONDE]).eq("arquivado", false).ilike("titulo", limpar(o)).limit(1);
  const existente = ((data ?? []) as Item[])[0];
  const conteudo = `📍 ${lugar.trim()}\n\n_desde ${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" })}_`;
  if (existente) return atualizarItem(existente.id, { conteudo, modo: "substituir", origem });
  const r = await criarItem({ tipo: "info", titulo: o, conteudo, tags: [TAG_ONDE], origem });
  if (!r.criado) throw new Error("Não consegui salvar.");
  return r.item;
}

export async function ondeEsta(objeto: string) {
  const n = limpar(objeto);
  const { data } = await db()
    .from("itens")
    .select(COLS)
    .eq("tipo", "info")
    .contains("tags", [TAG_ONDE])
    .eq("arquivado", false)
    .or(`titulo.ilike.%${n}%,conteudo.ilike.%${n}%`)
    .order("atualizado_em", { ascending: false })
    .limit(5);
  const itens = (data ?? []) as Item[];
  // lugares anteriores (histórico de versões) ajudam a lembrar
  const anteriores = itens[0]
    ? (((await db().from("versoes").select("conteudo,criado_em").eq("item_id", itens[0].id).order("criado_em", { ascending: false }).limit(3)).data ?? []) as {
        conteudo: string;
        criado_em: string;
      }[])
    : [];
  return { itens, anteriores };
}

// ===========================================================================
// Resumo do dia (para o "bom dia" no WhatsApp ou em qualquer IA)
// ===========================================================================
export async function resumoDoDia() {
  const hoje = hojeBR();
  const fimHoje = normalizarData(`${hoje}T23:59`)!;
  const [tarefas, eventosHoje, anivs, habitos, mem, ideias, metas, checkin, conteudos, revisao] = await Promise.all([
    pendencias({ limite: 100 }),
    agenda({ de: normalizarData(`${hoje}T00:00`)!, ate: fimHoje }),
    aniversarios(7),
    listarHabitos(),
    resumoMemorizacao(),
    ideiasParaDecidir(10),
    listarMetas(),
    checkinDeHoje(),
    db()
      .from("itens")
      .select("id,titulo,status,data")
      .eq("tipo", "conteudo")
      .eq("arquivado", false)
      .neq("status", "publicado")
      .not("data", "is", null)
      .lte("data", normalizarData(somaDias(hoje, 3))!)
      .order("data"),
    db().from("itens").select("conteudo,criado_em").eq("tipo", "diario").contains("tags", ["revisao-semanal"]).order("criado_em", { ascending: false }).limit(1),
  ]);
  const dia = (t: Item) => (t.data ? paraInput(t.data, false) : null);
  return {
    hoje,
    tarefasHoje: tarefas.filter((t) => dia(t) === hoje),
    atrasadas: tarefas.filter((t) => dia(t) && dia(t)! < hoje),
    importantesSemPrazo: tarefas.filter((t) => !t.data && t.prioridade === "alta"),
    eventosHoje,
    aniversarios: anivs,
    habitosPendentes: habitos.filter((h) => h.tipo === "bom" && !h.hoje),
    habitosRuins: habitos.filter((h) => h.tipo === "ruim"),
    cardsVencidos: mem.vencidos,
    ideiasParaDecidir: ideias.length,
    metas,
    checkinFeito: Boolean(checkin),
    conteudos: (conteudos.data ?? []) as { id: string; titulo: string | null; status: string | null; data: string }[],
    ultimaRevisao: ((revisao.data ?? []) as { conteudo: string; criado_em: string }[])[0] ?? null,
  };
}
