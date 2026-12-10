import "server-only";
import { db } from "./db";
import { embed, vetorParaPg } from "./embeddings";
import { TIPOS_PRIVADOS, TIPO_INFO, type Item, type Perfil, type Prioridade, type Tipo, type Versao } from "./tipos";

const COLUNAS =
  "id,tipo,titulo,conteudo,tags,status,origem,confianca,revisao,fonte,projeto_id,fixado,arquivado,data,pessoas,prioridade,concluido_em,meta_id,progresso,humor,energia,privado,proxima_revisao,criado_em,atualizado_em";

/** Ideias voltam para decisão depois deste prazo (incubadora). */
export const DIAS_INCUBADORA = 14;
/**
 * Senhas, tokens e números de cartão não entram no cérebro: tudo aqui é lido pelas IAs conectadas.
 * Guarde só a dica de ONDE está ("no Bitwarden, pasta Casa").
 */
export function barrarSegredos(texto: string) {
  const padroes = [
    /\b(senha|password|passwd|pin)\s*(d[oaei]\s+[\w\s]{1,30})?\s*[:=é]\s*\S{4,}/i,
    /\b(sk|pk|rk)[-_](live|test|proj)?[-_]?[A-Za-z0-9]{16,}/,
    /\b(ghp|gho|github_pat|xox[bap]|AKIA|sb_secret|nvapi)[-_A-Za-z0-9]{12,}/,
    /\b(?:\d[ -]?){13,19}\b.*\b(cvv|cvc|validade)\b/i,
  ];
  if (padroes.some((p) => p.test(texto))) {
    throw new Error(
      "Isso parece uma senha, chave ou dado de cartão — não guardo isso no cérebro (todas as IAs conectadas leem o que está aqui). Use um gerenciador de senhas (ex.: Bitwarden) e salve aqui só a dica de onde está.",
    );
  }
}

/** Traduz status entre tipos (ex.: projeto "ativo" → meta "ativa"); senão usa o primeiro da lista. */
function equivalenteStatus(st: string | null | undefined, validos: string[]): string {
  const raiz = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[ao]$/, "");
  const sinonimos: Record<string, string> = { feit: "conclu", realizad: "conclu", abert: "ativ", agendad: "ativ", cru: "ativ", desenvolvend: "ativ" };
  if (st) {
    const r = raiz(st);
    const alvo = sinonimos[r] ?? r;
    const achado = validos.find((v) => raiz(v).startsWith(alvo) || alvo.startsWith(raiz(v)));
    if (achado) return achado;
  }
  return validos[0];
}
const nota15 =(v?: number | null) => (v == null ? null : Math.min(5, Math.max(1, Math.round(v))));

/** Nomes de pessoas normalizados (minúsculas) para filtrar sem se preocupar com maiúsculas. */
export const limparPessoas = (p?: string[]) =>
  Array.from(new Set((p ?? []).map((n) => n.trim().toLowerCase()).filter(Boolean)));

/**
 * Aceita "2026-12-20", "2026-12-20T15:00" ou ISO completo.
 * Sem fuso, assume horário de Brasília (-03:00). Só data → meio-dia.
 */
export function normalizarData(v?: string | null): string | null {
  if (!v) return null;
  const s = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `${s}T12:00:00-03:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) return `${s.length === 16 ? `${s}:00` : s}-03:00`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Similaridade a partir da qual consideramos "é a mesma coisa". */
const LIMIAR_DUPLICADO = 0.85;

const limparTags = (tags?: string[]) =>
  Array.from(new Set((tags ?? []).map((t) => t.trim().toLowerCase().replace(/^#/, "")).filter(Boolean)));

const textoParaEmbedding = (titulo: string | null | undefined, conteudo: string) =>
  [titulo, conteudo].filter(Boolean).join("\n\n");

function falhou(error: { message: string } | null, contexto: string): asserts error is null {
  if (error) throw new Error(`${contexto}: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Criar
// ---------------------------------------------------------------------------

export type NovoItem = {
  conteudo: string;
  tipo?: Tipo;
  titulo?: string | null;
  tags?: string[];
  status?: string | null;
  origem?: string;
  confianca?: "dito" | "deduzido";
  fonte?: string | null;
  projeto_id?: string | null;
  fixado?: boolean;
  data?: string | null;
  pessoas?: string[];
  prioridade?: Prioridade | null;
  meta_id?: string | null;
  progresso?: number | null;
  humor?: number | null;
  energia?: number | null;
  privado?: boolean;
};

export type ResultadoCriar =
  | { criado: true; item: Item }
  | { criado: false; duplicadoDe: Pick<Item, "id" | "tipo" | "titulo" | "conteudo">; similaridade: number };

/**
 * Cria um item. Se `checarDuplicado`, procura algo quase igual antes e,
 * se achar, NÃO cria — devolve o existente para quem chamou decidir atualizar.
 * O que a IA deduziu entra como revisão pendente.
 */
export async function criarItem(novo: NovoItem, opts: { checarDuplicado?: boolean } = {}): Promise<ResultadoCriar> {
  const conteudo = novo.conteudo.trim();
  if (!conteudo) throw new Error("Conteúdo vazio.");
  barrarSegredos(`${novo.titulo ?? ""}\n${conteudo}`);
  const vetor = await embed(textoParaEmbedding(novo.titulo, conteudo));

  if (opts.checarDuplicado) {
    const { data, error } = await db().rpc("itens_parecidos", {
      texto: conteudo,
      q_emb: vetorParaPg(vetor),
      limite: 1,
    });
    falhou(error, "Erro ao checar duplicados");
    const top = (data as { id: string; tipo: Tipo; titulo: string | null; conteudo: string; similaridade: number }[])[0];
    if (top && top.similaridade >= LIMIAR_DUPLICADO) {
      return { criado: false, duplicadoDe: top, similaridade: top.similaridade };
    }
  }

  const confianca = novo.confianca ?? "dito";
  const tipo = novo.tipo ?? "inbox";
  const statusPadrao = { tarefa: "aberta", evento: "agendado", meta: "ativa", ideia: "crua", conteudo: "ideia", modelo: "testando" }[tipo as string] ?? null;
  const { data, error } = await db()
    .from("itens")
    .insert({
      conteudo,
      tipo,
      titulo: novo.titulo?.trim() || null,
      tags: limparTags(novo.tags),
      status: novo.status ?? statusPadrao,
      data: normalizarData(novo.data),
      pessoas: limparPessoas(novo.pessoas),
      prioridade: novo.prioridade ?? null,
      origem: novo.origem ?? "voce",
      confianca,
      revisao: confianca === "deduzido" ? "pendente" : "ok",
      fonte: novo.fonte ?? null,
      projeto_id: novo.projeto_id ?? null,
      fixado: novo.fixado ?? false,
      meta_id: novo.meta_id ?? null,
      progresso: tipo === "meta" ? Math.min(100, Math.max(0, Math.round(novo.progresso ?? 0))) : null,
      humor: nota15(novo.humor),
      energia: nota15(novo.energia),
      privado: novo.privado ?? TIPOS_PRIVADOS.includes(tipo),
      proxima_revisao: tipo === "ideia" ? new Date(Date.now() + DIAS_INCUBADORA * 864e5).toISOString() : null,
      embedding: vetorParaPg(vetor),
    })
    .select(COLUNAS)
    .single();
  falhou(error, "Erro ao salvar");
  return { criado: true, item: data as Item };
}

// ---------------------------------------------------------------------------
// Ler / listar / buscar
// ---------------------------------------------------------------------------

export async function obterItem(id: string): Promise<Item | null> {
  const { data, error } = await db().from("itens").select(COLUNAS).eq("id", id).maybeSingle();
  falhou(error, "Erro ao ler item");
  return data as Item | null;
}

export type FiltroLista = {
  tipo?: Tipo;
  tag?: string;
  status?: string;
  revisao?: "ok" | "pendente" | "rejeitado";
  origem?: string;
  arquivados?: boolean;
  limite?: number;
  desde?: string;
};

export async function listarItens(f: FiltroLista = {}): Promise<Item[]> {
  let q = db()
    .from("itens")
    .select(COLUNAS)
    .eq("arquivado", f.arquivados ?? false)
    .order("fixado", { ascending: false })
    .order("atualizado_em", { ascending: false })
    .limit(Math.min(f.limite ?? 50, 200));
  if (f.tipo) q = q.eq("tipo", f.tipo);
  if (f.tag) q = q.contains("tags", [f.tag.toLowerCase()]);
  if (f.status) q = q.eq("status", f.status);
  if (f.revisao) q = q.eq("revisao", f.revisao);
  else q = q.neq("revisao", "rejeitado");
  if (f.origem) q = q.eq("origem", f.origem);
  if (f.desde) q = q.gte("atualizado_em", f.desde);
  const { data, error } = await q;
  falhou(error, "Erro ao listar");
  return data as Item[];
}

export async function buscarItens(consulta: string, opts: { tipos?: Tipo[]; limite?: number } = {}): Promise<Item[]> {
  const vetor = await embed(consulta);
  const { data, error } = await db().rpc("buscar_itens", {
    q: consulta,
    q_emb: vetorParaPg(vetor),
    filtro_tipos: opts.tipos?.length ? opts.tipos : null,
    limite: Math.min(opts.limite ?? 20, 100),
  });
  falhou(error, "Erro na busca");
  return data as Item[];
}

export async function contagens(): Promise<{ porTipo: Record<string, number>; pendentes: number; total: number }> {
  const { data, error } = await db().from("itens").select("tipo,revisao").eq("arquivado", false);
  falhou(error, "Erro ao contar");
  const porTipo: Record<string, number> = {};
  let pendentes = 0;
  let total = 0;
  for (const r of data as { tipo: string; revisao: string }[]) {
    if (r.revisao === "rejeitado") continue;
    porTipo[r.tipo] = (porTipo[r.tipo] ?? 0) + 1;
    if (r.revisao === "pendente") pendentes++;
    total++;
  }
  return { porTipo, pendentes, total };
}

export async function todasTags(): Promise<{ tag: string; n: number }[]> {
  const { data, error } = await db().from("itens").select("tags").eq("arquivado", false);
  falhou(error, "Erro ao ler tags");
  const mapa = new Map<string, number>();
  for (const r of data as { tags: string[] }[]) for (const t of r.tags) mapa.set(t, (mapa.get(t) ?? 0) + 1);
  return [...mapa.entries()].map(([tag, n]) => ({ tag, n })).sort((a, b) => b.n - a.n);
}

// ---------------------------------------------------------------------------
// Atualizar / arquivar / revisar
// ---------------------------------------------------------------------------

export type Mudancas = {
  conteudo?: string;
  modo?: "substituir" | "acrescentar";
  titulo?: string | null;
  tipo?: Tipo;
  tags?: string[];
  status?: string | null;
  fonte?: string | null;
  projeto_id?: string | null;
  fixado?: boolean;
  data?: string | null;
  pessoas?: string[];
  prioridade?: Prioridade | null;
  meta_id?: string | null;
  progresso?: number | null;
  humor?: number | null;
  energia?: number | null;
  privado?: boolean;
  origem: string; // quem está editando
};

export async function atualizarItem(id: string, m: Mudancas): Promise<Item> {
  const atual = await obterItem(id);
  if (!atual) throw new Error(`Item ${id} não encontrado.`);

  const patch: Record<string, unknown> = { origem: m.origem };
  if (m.conteudo !== undefined || m.titulo) barrarSegredos(`${m.titulo ?? ""}\n${m.conteudo ?? ""}`);
  if (m.conteudo !== undefined) {
    patch.conteudo =
      m.modo === "acrescentar" ? `${atual.conteudo.trimEnd()}\n\n${m.conteudo.trim()}` : m.conteudo.trim();
  }
  if (m.titulo !== undefined) patch.titulo = m.titulo?.trim() || null;
  if (m.tipo !== undefined) patch.tipo = m.tipo;
  if (m.tags !== undefined) patch.tags = limparTags(m.tags);
  if (m.status !== undefined) patch.status = m.status;
  // Mudou de tipo (ou status fora da lista do tipo): traduz para um status válido do tipo novo.
  {
    const tipoFinal = (m.tipo ?? atual.tipo) as Tipo;
    const validos = TIPO_INFO[tipoFinal]?.status;
    const st = (patch.status as string | null | undefined) ?? atual.status;
    if (validos && (m.tipo !== undefined || m.status !== undefined) && !validos.includes(st ?? "")) {
      patch.status = equivalenteStatus(st, validos);
    }
    if (tipoFinal === "meta" && atual.progresso == null && m.progresso === undefined) patch.progresso = 0;
    if (tipoFinal === "ideia" && atual.tipo !== "ideia" && !atual.proxima_revisao) {
      patch.proxima_revisao = new Date(Date.now() + DIAS_INCUBADORA * 864e5).toISOString();
    }
  }
  if (m.fonte !== undefined) patch.fonte = m.fonte;
  if (m.projeto_id !== undefined) patch.projeto_id = m.projeto_id;
  if (m.fixado !== undefined) patch.fixado = m.fixado;
  if (m.data !== undefined) patch.data = normalizarData(m.data);
  if (m.pessoas !== undefined) patch.pessoas = limparPessoas(m.pessoas);
  if (m.prioridade !== undefined) patch.prioridade = m.prioridade || null;
  if (m.meta_id !== undefined) patch.meta_id = m.meta_id || null;
  if (m.progresso !== undefined) patch.progresso = m.progresso == null ? null : Math.min(100, Math.max(0, Math.round(m.progresso)));
  if (m.humor !== undefined) patch.humor = nota15(m.humor);
  if (m.energia !== undefined) patch.energia = nota15(m.energia);
  if (m.privado !== undefined) patch.privado = m.privado;
  if (m.status !== undefined && (m.tipo ?? atual.tipo) === "meta" && m.status === "concluida" && m.progresso === undefined) patch.progresso = 100;
  if (m.status !== undefined && (m.tipo ?? atual.tipo) === "tarefa") {
    patch.concluido_em = m.status === "feita" ? (atual.concluido_em ?? new Date().toISOString()) : null;
  }
  // Você editou à mão: vira fato confirmado.
  if (m.origem === "voce" && atual.confianca === "deduzido") {
    patch.confianca = "dito";
    patch.revisao = "ok";
  }

  if (patch.conteudo !== undefined || patch.titulo !== undefined) {
    const vetor = await embed(
      textoParaEmbedding((patch.titulo as string | null | undefined) ?? atual.titulo, (patch.conteudo as string) ?? atual.conteudo),
    );
    if (vetor) patch.embedding = vetorParaPg(vetor);
  }

  const { data, error } = await db().from("itens").update(patch).eq("id", id).select(COLUNAS).single();
  falhou(error, "Erro ao atualizar");
  return data as Item;
}

export async function arquivarItem(id: string, arquivado = true): Promise<void> {
  const { error } = await db().from("itens").update({ arquivado }).eq("id", id);
  falhou(error, "Erro ao arquivar");
}

export async function revisarItem(id: string, decisao: "aprovar" | "rejeitar"): Promise<void> {
  const patch =
    decisao === "aprovar" ? { revisao: "ok", confianca: "dito" } : { revisao: "rejeitado" };
  const { error } = await db().from("itens").update(patch).eq("id", id);
  falhou(error, "Erro na revisão");
}

export async function versoesDoItem(id: string): Promise<Versao[]> {
  const { data, error } = await db()
    .from("versoes")
    .select("*")
    .eq("item_id", id)
    .order("criado_em", { ascending: false })
    .limit(50);
  falhou(error, "Erro ao ler histórico");
  return data as Versao[];
}

export async function restaurarVersao(versaoId: number): Promise<Item> {
  const { data, error } = await db().from("versoes").select("*").eq("id", versaoId).single();
  falhou(error, "Versão não encontrada");
  const v = data as Versao;
  return atualizarItem(v.item_id, {
    conteudo: v.conteudo ?? "",
    titulo: v.titulo,
    tags: v.tags ?? [],
    status: v.status,
    origem: "voce",
  });
}

// ---------------------------------------------------------------------------
// Projetos/cursos, tarefas, eventos
// ---------------------------------------------------------------------------

/** Acha um projeto/curso pelo id ou pelo nome (parcial, sem diferenciar maiúsculas). */
export async function resolverProjeto(ref: string): Promise<Item | null> {
  const r = ref.trim();
  if (!r) return null;
  if (/^[0-9a-f-]{36}$/i.test(r)) {
    const i = await obterItem(r);
    return i?.tipo === "projeto" ? i : null;
  }
  const { data, error } = await db()
    .from("itens")
    .select(COLUNAS)
    .eq("tipo", "projeto")
    .eq("arquivado", false)
    .ilike("titulo", `%${r.replace(/[%_]/g, "")}%`)
    .order("atualizado_em", { ascending: false })
    .limit(1);
  falhou(error, "Erro ao achar projeto");
  return (data as Item[])[0] ?? null;
}

export async function listarProjetos(incluirConcluidos = true): Promise<(Item & { total: number })[]> {
  let q = db().from("itens").select(COLUNAS).eq("tipo", "projeto").eq("arquivado", false).order("atualizado_em", { ascending: false });
  if (!incluirConcluidos) q = q.neq("status", "concluido");
  const { data, error } = await q;
  falhou(error, "Erro ao listar projetos");
  const projetos = data as Item[];
  if (!projetos.length) return [];
  const { data: filhos } = await db()
    .from("itens")
    .select("projeto_id")
    .in("projeto_id", projetos.map((p) => p.id))
    .eq("arquivado", false);
  const cont = new Map<string, number>();
  for (const f of (filhos ?? []) as { projeto_id: string }[]) cont.set(f.projeto_id, (cont.get(f.projeto_id) ?? 0) + 1);
  return projetos.map((p) => ({ ...p, total: cont.get(p.id) ?? 0 }));
}

/** Tudo de um projeto/curso, completo e em ordem — matéria-prima para resumos, slides, flashcards. */
export async function materialDe(projetoId: string, opts: { tipos?: Tipo[] } = {}): Promise<Item[]> {
  let q = db()
    .from("itens")
    .select(COLUNAS)
    .eq("projeto_id", projetoId)
    .eq("arquivado", false)
    .neq("revisao", "rejeitado")
    .order("criado_em", { ascending: true })
    .limit(500);
  if (opts.tipos?.length) q = q.in("tipo", opts.tipos);
  const { data, error } = await q;
  falhou(error, "Erro ao juntar material");
  return data as Item[];
}

/** Tarefas abertas, das mais urgentes para as sem prazo. */
export async function pendencias(f: { pessoa?: string; ate?: string; projeto_id?: string; limite?: number } = {}): Promise<Item[]> {
  let q = db()
    .from("itens")
    .select(COLUNAS)
    .eq("tipo", "tarefa")
    .eq("arquivado", false)
    .neq("revisao", "rejeitado")
    .or("status.is.null,status.neq.feita")
    .order("data", { ascending: true, nullsFirst: false })
    .order("criado_em", { ascending: true })
    .limit(Math.min(f.limite ?? 100, 300));
  if (f.pessoa) q = q.contains("pessoas", [f.pessoa.trim().toLowerCase()]);
  if (f.ate) q = q.lte("data", normalizarData(f.ate)!);
  if (f.projeto_id) q = q.eq("projeto_id", f.projeto_id);
  const { data, error } = await q;
  falhou(error, "Erro ao listar pendências");
  return data as Item[];
}

export async function concluirTarefa(id: string, origem: string, feita = true): Promise<Item> {
  return atualizarItem(id, { status: feita ? "feita" : "aberta", origem });
}

export async function tarefasConcluidas(limite = 20): Promise<Item[]> {
  const { data, error } = await db()
    .from("itens")
    .select(COLUNAS)
    .eq("tipo", "tarefa")
    .eq("status", "feita")
    .eq("arquivado", false)
    .order("concluido_em", { ascending: false, nullsFirst: false })
    .limit(limite);
  falhou(error, "Erro ao listar concluídas");
  return data as Item[];
}

/** Eventos num intervalo (padrão: 30 dias atrás até 90 dias à frente). */
export async function agenda(f: { de?: string; ate?: string; pessoa?: string } = {}): Promise<Item[]> {
  const de = normalizarData(f.de) ?? new Date(Date.now() - 30 * 864e5).toISOString();
  const ate = normalizarData(f.ate) ?? new Date(Date.now() + 90 * 864e5).toISOString();
  let q = db()
    .from("itens")
    .select(COLUNAS)
    .eq("tipo", "evento")
    .eq("arquivado", false)
    .neq("revisao", "rejeitado")
    .gte("data", de)
    .lte("data", ate)
    .order("data", { ascending: true });
  if (f.pessoa) q = q.contains("pessoas", [f.pessoa.trim().toLowerCase()]);
  const { data, error } = await q;
  falhou(error, "Erro ao ler agenda");
  return data as Item[];
}

export type NoMapa = {
  id: string;
  tipo: Tipo;
  titulo: string;
  tags: string[];
  pessoas: string[];
  projeto_id: string | null;
  meta_id: string | null;
  privado: boolean;
  criado_em: string;
};

/** Dados enxutos para o mapa neural (até 700 itens mais recentes; check-ins ficam de fora). */
export async function dadosMapa(): Promise<NoMapa[]> {
  const { data, error } = await db()
    .from("itens")
    .select("id,tipo,titulo,conteudo,tags,pessoas,projeto_id,meta_id,privado,criado_em")
    .eq("arquivado", false)
    .neq("tipo", "checkin")
    .neq("revisao", "rejeitado")
    .order("criado_em", { ascending: false })
    .limit(700);
  falhou(error, "Erro ao montar mapa");
  return (data as (NoMapa & { conteudo: string })[]).map(({ conteudo, ...n }) => ({
    ...n,
    titulo: n.titulo || conteudo.slice(0, 70),
  }));
}

export type LigacaoSemantica = { a: string; b: string; similaridade: number };

/** Pares de itens parecidos em significado (precisa de embeddings). */
export async function ligacoesSemanticas(): Promise<LigacaoSemantica[]> {
  const { data, error } = await db().rpc("ligacoes_semanticas", { k: 3, limiar: 0.5 });
  if (error) return [];
  return (data ?? []) as LigacaoSemantica[];
}

// ---------------------------------------------------------------------------
// Busca por significado: status e preenchimento dos vetores
// ---------------------------------------------------------------------------
export async function statusVetores() {
  const [total, com] = await Promise.all([
    db().from("itens").select("id", { count: "exact", head: true }),
    db().from("itens").select("id", { count: "exact", head: true }).not("embedding", "is", null),
  ]);
  return { total: total.count ?? 0, comVetor: com.count ?? 0, chave: Boolean(process.env.OPENAI_API_KEY) };
}

/** Gera vetores para itens que ainda não têm (em lotes, para caber no tempo da Vercel). */
export async function preencherVetores(lote = 40): Promise<{ feitos: number; faltam: number }> {
  if (!process.env.OPENAI_API_KEY) throw new Error("Configure OPENAI_API_KEY na Vercel primeiro.");
  const { data, error } = await db().from("itens").select("id,titulo,conteudo").is("embedding", null).limit(lote);
  falhou(error, "Erro ao ler itens");
  let feitos = 0;
  await Promise.all(
    ((data ?? []) as { id: string; titulo: string | null; conteudo: string }[]).map(async (i) => {
      const v = await embed(textoParaEmbedding(i.titulo, i.conteudo));
      if (!v) return;
      const { error: e } = await db().from("itens").update({ embedding: vetorParaPg(v) }).eq("id", i.id);
      if (!e) feitos++;
    }),
  );
  const { count } = await db().from("itens").select("id", { count: "exact", head: true }).is("embedding", null);
  return { feitos, faltam: count ?? 0 };
}

export async function todasPessoas(): Promise<string[]> {
  const { data } = await db().from("itens").select("pessoas").eq("arquivado", false).neq("pessoas", "{}");
  return [...new Set(((data ?? []) as { pessoas: string[] }[]).flatMap((r) => r.pessoas))].sort();
}

// ---------------------------------------------------------------------------
// Perfil
// ---------------------------------------------------------------------------

export async function listarPerfil(): Promise<Perfil[]> {
  const { data, error } = await db().from("perfil").select("*").order("ordem");
  falhou(error, "Erro ao ler perfil");
  return data as Perfil[];
}

export async function obterPerfil(slug: string): Promise<Perfil | null> {
  const { data, error } = await db().from("perfil").select("*").eq("slug", slug).maybeSingle();
  falhou(error, "Erro ao ler perfil");
  return data as Perfil | null;
}

export async function salvarPerfil(
  slug: string,
  dados: { conteudo: string; titulo?: string; descricao?: string; origem: string },
): Promise<Perfil> {
  const existente = await obterPerfil(slug);
  const linha = {
    slug,
    titulo: dados.titulo ?? existente?.titulo ?? slug,
    descricao: dados.descricao ?? existente?.descricao ?? null,
    conteudo: dados.conteudo,
    ordem: existente?.ordem ?? 99,
    atualizado_por: dados.origem,
    atualizado_em: new Date().toISOString(),
  };
  const { data, error } = await db().from("perfil").upsert(linha).select("*").single();
  falhou(error, "Erro ao salvar perfil");
  return data as Perfil;
}
