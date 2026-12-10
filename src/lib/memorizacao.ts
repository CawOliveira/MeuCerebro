import "server-only";
import { db } from "./db";

/**
 * Repetição espaçada (estilo Leitner/Anki simplificado) para itens tipo "memorizar".
 * título = pergunta/termo · conteúdo = resposta.
 */

/** Dias até a próxima revisão para cada nível (0 = novo/errou). */
export const INTERVALOS = [0, 1, 3, 7, 14, 30, 60, 120, 240] as const;
export const RESPOSTAS = ["errei", "dificil", "acertei", "facil"] as const;
export type Resposta = (typeof RESPOSTAS)[number];

export type Card = {
  id: string;
  titulo: string | null;
  conteudo: string;
  tags: string[];
  projeto_id: string | null;
  fonte: string | null;
  nivel: number;
  acertos: number;
  erros: number;
  revisado_em: string | null;
  proxima_revisao: string | null;
};

const COLS = "id,titulo,conteudo,tags,projeto_id,fonte,nivel,acertos,erros,revisado_em,proxima_revisao";
const base = () =>
  db().from("itens").select(COLS).eq("tipo", "memorizar").eq("arquivado", false).neq("revisao", "rejeitado");

/** Cards para praticar agora: primeiro os vencidos (mais atrasados antes), depois novos. */
export async function cardsParaPraticar(f: { projeto_id?: string; limite?: number; novos?: number } = {}) {
  const limite = Math.min(f.limite ?? 20, 100);
  const agora = new Date().toISOString();
  let qVenc = base().not("proxima_revisao", "is", null).lte("proxima_revisao", agora).order("proxima_revisao").limit(limite);
  let qNovos = base().is("proxima_revisao", null).order("criado_em").limit(f.novos ?? 10);
  if (f.projeto_id) {
    qVenc = qVenc.eq("projeto_id", f.projeto_id);
    qNovos = qNovos.eq("projeto_id", f.projeto_id);
  }
  const [venc, novos] = await Promise.all([qVenc, qNovos]);
  if (venc.error) throw new Error(venc.error.message);
  if (novos.error) throw new Error(novos.error.message);
  const vencidos = venc.data as Card[];
  const lNovos = (novos.data as Card[]).slice(0, Math.max(0, limite - vencidos.length));
  return { vencidos, novos: lNovos, cards: [...vencidos, ...lNovos] };
}

export async function resumoMemorizacao(projeto_id?: string) {
  let q = db().from("itens").select("nivel,proxima_revisao,acertos,erros").eq("tipo", "memorizar").eq("arquivado", false).neq("revisao", "rejeitado");
  if (projeto_id) q = q.eq("projeto_id", projeto_id);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const agora = Date.now();
  const amanha = agora + 864e5;
  const linhas = (data ?? []) as Pick<Card, "nivel" | "proxima_revisao" | "acertos" | "erros">[];
  const acertos = linhas.reduce((s, c) => s + c.acertos, 0);
  const erros = linhas.reduce((s, c) => s + c.erros, 0);
  return {
    total: linhas.length,
    novos: linhas.filter((c) => !c.proxima_revisao).length,
    vencidos: linhas.filter((c) => c.proxima_revisao && new Date(c.proxima_revisao).getTime() <= agora).length,
    amanha: linhas.filter((c) => c.proxima_revisao && new Date(c.proxima_revisao).getTime() > agora && new Date(c.proxima_revisao).getTime() <= amanha).length,
    dominados: linhas.filter((c) => c.nivel >= 5).length,
    taxaAcerto: acertos + erros ? Math.round((acertos / (acertos + erros)) * 100) : null,
  };
}

/** Registra a resposta e agenda a próxima revisão. */
export async function responderCard(id: string, resposta: Resposta): Promise<{ card: Card; proxima: Date; dias: number }> {
  const { data, error } = await db().from("itens").select(COLS).eq("id", id).eq("tipo", "memorizar").single();
  if (error || !data) throw new Error("Card não encontrado (precisa ser um item tipo memorizar).");
  const c = data as Card;
  const max = INTERVALOS.length - 1;
  let nivel = c.nivel;
  let ms: number;
  switch (resposta) {
    case "errei":
      nivel = 0;
      ms = 10 * 60 * 1000; // volta na mesma sessão / mesmo dia
      break;
    case "dificil":
      nivel = Math.max(1, nivel);
      ms = Math.max(1, Math.round(INTERVALOS[nivel] / 2)) * 864e5;
      break;
    case "acertei":
      nivel = Math.min(max, nivel + 1);
      ms = INTERVALOS[nivel] * 864e5;
      break;
    case "facil":
      nivel = Math.min(max, nivel + 2);
      ms = INTERVALOS[nivel] * 864e5;
      break;
  }
  const agora = new Date();
  const proxima = new Date(agora.getTime() + ms);
  const certo = resposta !== "errei";
  const { data: novo, error: e2 } = await db()
    .from("itens")
    .update({
      nivel,
      proxima_revisao: proxima.toISOString(),
      revisado_em: agora.toISOString(),
      acertos: c.acertos + (certo ? 1 : 0),
      erros: c.erros + (certo ? 0 : 1),
    })
    .eq("id", id)
    .select(COLS)
    .single();
  if (e2) throw new Error(e2.message);
  return { card: novo as Card, proxima, dias: Math.round(ms / 864e5) };
}
