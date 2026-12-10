/** Utilitários de autenticação — compatíveis com Edge (middleware) e Node. */

export const COOKIE_SESSAO = "cerebro_sessao";

async function sha256(texto: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Valor do cookie de sessão: derivado da senha, muda se a senha mudar. */
export async function tokenSessao(): Promise<string | null> {
  const senha = process.env.APP_PASSWORD;
  if (!senha) return null;
  return sha256(`cerebro-sessao:${senha}`);
}

/** Comparação em tempo constante. */
export function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Aceita "Authorization: Bearer <MCP_SECRET>" ou "?key=<MCP_SECRET>" (para apps que só aceitam URL). */
export function chaveMcpValida(req: Request): boolean {
  const segredo = process.env.MCP_SECRET;
  if (!segredo || segredo.length < 16) return false;
  const header = req.headers.get("authorization") ?? "";
  const bearer = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  const query = new URL(req.url).searchParams.get("key") ?? "";
  return iguais(bearer, segredo) || iguais(query, segredo);
}
