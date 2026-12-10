import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "./db";

/**
 * Servidor OAuth 2.1 mínimo, de um usuário só, para apps de IA se conectarem ao MCP.
 * - Registro dinâmico de clientes (RFC 7591) e client_id por URL (CIMD)
 * - Authorization Code + PKCE (S256) obrigatório
 * - Tokens opacos; no banco guardamos apenas o hash
 */

export const SCOPE = "cerebro";
export const VIDA_ACCESS_S = 60 * 60; // 1 hora
export const VIDA_REFRESH_S = 60 * 60 * 24 * 90; // 90 dias
const VIDA_CODIGO_S = 60 * 10; // 10 minutos

export const hash = (v: string) => createHash("sha256").update(v).digest("hex");
export const aleatorio = (bytes = 32) => randomBytes(bytes).toString("base64url");
const s256 = (v: string) => createHash("sha256").update(v).digest("base64url");

/** Origem pública do app (respeita o proxy da Vercel). */
export function origemPublica(req: Request): string {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto.split(",")[0]}://${host.split(",")[0]}` : new URL(req.url).origin;
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, mcp-protocol-version",
};

export const json = (dados: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS, ...extra },
  });

export const erroOAuth = (error: string, descricao?: string, status = 400) =>
  json({ error, ...(descricao ? { error_description: descricao } : {}) }, status);

// ---------------------------------------------------------------------------
// Metadados
// ---------------------------------------------------------------------------

export function metadadosServidor(origem: string) {
  return {
    issuer: origem,
    authorization_endpoint: `${origem}/oauth/authorize`,
    token_endpoint: `${origem}/oauth/token`,
    registration_endpoint: `${origem}/oauth/register`,
    revocation_endpoint: `${origem}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    revocation_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    scopes_supported: [SCOPE],
    client_id_metadata_document_supported: true,
    service_documentation: `${origem}/conectar`,
  };
}

export function metadadosRecurso(origem: string) {
  return {
    resource: `${origem}/api/mcp`,
    authorization_servers: [origem],
    scopes_supported: [SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "Cérebro",
  };
}

// ---------------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------------

export type Cliente = { client_id: string; nome: string | null; redirect_uris: string[]; secret_hash: string | null };

const ehUrl = (v: string) => /^https:\/\//i.test(v);

function redirectValido(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    if (u.protocol === "https:") return true;
    // http só para loopback (apps desktop/CLI)
    if (u.protocol === "http:") return ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    // esquemas próprios de apps (ex.: cursor://, vscode://)
    return /^[a-z][a-z0-9+.-]*:$/i.test(u.protocol) && !["javascript:", "data:", "file:"].includes(u.protocol);
  } catch {
    return false;
  }
}

export async function registrarCliente(body: Record<string, unknown>) {
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter((u): u is string => typeof u === "string") : [];
  if (!uris.length || !uris.every(redirectValido)) {
    return { erro: "invalid_redirect_uri" as const };
  }
  const metodo = typeof body.token_endpoint_auth_method === "string" ? body.token_endpoint_auth_method : "none";
  const client_id = `cer_${aleatorio(16)}`;
  const secret = metodo === "none" ? null : aleatorio(32);
  const nome = typeof body.client_name === "string" ? body.client_name.slice(0, 120) : null;

  const { error } = await db()
    .from("oauth_clientes")
    .insert({ client_id, nome, redirect_uris: uris, secret_hash: secret ? hash(secret) : null });
  if (error) throw new Error(error.message);

  return {
    resposta: {
      client_id,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
      client_name: nome ?? undefined,
      redirect_uris: uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: secret ? metodo : "none",
      scope: SCOPE,
    },
  };
}

/** Busca o cliente; se o client_id for uma URL (CIMD), baixa o documento e guarda. */
export async function obterCliente(clientId: string): Promise<Cliente | null> {
  const { data } = await db().from("oauth_clientes").select("*").eq("client_id", clientId).maybeSingle();
  if (data) return data as Cliente;
  if (!ehUrl(clientId)) return null;

  try {
    const res = await fetch(clientId, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const doc = (await res.json()) as { client_id?: string; client_name?: string; redirect_uris?: unknown };
    if (doc.client_id !== clientId) return null;
    const uris = Array.isArray(doc.redirect_uris) ? doc.redirect_uris.filter((u): u is string => typeof u === "string" && redirectValido(u)) : [];
    if (!uris.length) return null;
    const cliente: Cliente = { client_id: clientId, nome: doc.client_name ?? new URL(clientId).hostname, redirect_uris: uris, secret_hash: null };
    await db().from("oauth_clientes").upsert(cliente);
    return cliente;
  } catch {
    return null;
  }
}

/** Valida client_secret quando o cliente tem um (basic ou post). */
export function autenticarCliente(cliente: Cliente, req: Request, form: URLSearchParams): boolean {
  if (!cliente.secret_hash) return true;
  let secret = form.get("client_secret");
  const auth = req.headers.get("authorization");
  if (!secret && auth?.toLowerCase().startsWith("basic ")) {
    const [, s] = Buffer.from(auth.slice(6), "base64").toString().split(":");
    secret = s ? decodeURIComponent(s) : null;
  }
  return !!secret && hash(secret) === cliente.secret_hash;
}

// ---------------------------------------------------------------------------
// Códigos e tokens
// ---------------------------------------------------------------------------

export async function emitirCodigo(p: {
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  scope?: string | null;
  resource?: string | null;
}): Promise<string> {
  const codigo = aleatorio(32);
  const { error } = await db()
    .from("oauth_codigos")
    .insert({
      codigo_hash: hash(codigo),
      client_id: p.client_id,
      redirect_uri: p.redirect_uri,
      code_challenge: p.code_challenge,
      scope: p.scope ?? SCOPE,
      resource: p.resource ?? null,
      expira_em: new Date(Date.now() + VIDA_CODIGO_S * 1000).toISOString(),
    });
  if (error) throw new Error(error.message);
  return codigo;
}

async function emitirTokens(client_id: string, scope: string) {
  const access = aleatorio(32);
  const refresh = aleatorio(32);
  const agora = Date.now();
  const { error } = await db()
    .from("oauth_tokens")
    .insert([
      { token_hash: hash(access), tipo: "access", client_id, scope, expira_em: new Date(agora + VIDA_ACCESS_S * 1000).toISOString() },
      { token_hash: hash(refresh), tipo: "refresh", client_id, scope, expira_em: new Date(agora + VIDA_REFRESH_S * 1000).toISOString() },
    ]);
  if (error) throw new Error(error.message);
  return { access_token: access, token_type: "Bearer", expires_in: VIDA_ACCESS_S, refresh_token: refresh, scope };
}

export async function trocarCodigo(p: {
  codigo: string;
  client_id: string;
  redirect_uri: string | null;
  code_verifier: string | null;
}) {
  if (!p.code_verifier) return { erro: "invalid_request", descricao: "code_verifier obrigatório" };
  // Marca como usado atomicamente: só um pedido consegue.
  const { data } = await db()
    .from("oauth_codigos")
    .update({ usado: true })
    .eq("codigo_hash", hash(p.codigo))
    .eq("usado", false)
    .select("*")
    .maybeSingle();
  const c = data as
    | { client_id: string; redirect_uri: string; code_challenge: string; scope: string | null; expira_em: string }
    | null;
  if (!c) return { erro: "invalid_grant", descricao: "código inválido ou já usado" };
  if (new Date(c.expira_em).getTime() < Date.now()) return { erro: "invalid_grant", descricao: "código expirado" };
  if (c.client_id !== p.client_id) return { erro: "invalid_grant", descricao: "client_id não confere" };
  if (p.redirect_uri && p.redirect_uri !== c.redirect_uri) return { erro: "invalid_grant", descricao: "redirect_uri não confere" };
  if (s256(p.code_verifier) !== c.code_challenge) return { erro: "invalid_grant", descricao: "PKCE inválido" };
  return { tokens: await emitirTokens(c.client_id, c.scope ?? SCOPE) };
}

export async function renovar(refresh: string, client_id: string) {
  // Rotação: o refresh antigo é revogado e um par novo é emitido.
  const { data } = await db()
    .from("oauth_tokens")
    .update({ revogado: true, ultimo_uso: new Date().toISOString() })
    .eq("token_hash", hash(refresh))
    .eq("tipo", "refresh")
    .eq("revogado", false)
    .select("*")
    .maybeSingle();
  const t = data as { client_id: string; scope: string | null; expira_em: string } | null;
  if (!t || new Date(t.expira_em).getTime() < Date.now()) return { erro: "invalid_grant", descricao: "refresh_token inválido" };
  if (t.client_id !== client_id) return { erro: "invalid_grant", descricao: "client_id não confere" };
  return { tokens: await emitirTokens(t.client_id, t.scope ?? SCOPE) };
}

/** Verifica um access token. Devolve o client_id se válido. */
export async function verificarAccessToken(token: string): Promise<string | null> {
  const h = hash(token);
  const { data } = await db()
    .from("oauth_tokens")
    .select("client_id,expira_em,revogado,ultimo_uso")
    .eq("token_hash", h)
    .eq("tipo", "access")
    .maybeSingle();
  const t = data as { client_id: string; expira_em: string; revogado: boolean; ultimo_uso: string | null } | null;
  if (!t || t.revogado || new Date(t.expira_em).getTime() < Date.now()) return null;
  // Marca uso (no máximo 1x por minuto, sem esperar)
  if (!t.ultimo_uso || Date.now() - new Date(t.ultimo_uso).getTime() > 60_000) {
    void db().from("oauth_tokens").update({ ultimo_uso: new Date().toISOString() }).eq("token_hash", h);
  }
  return t.client_id;
}

export async function revogarToken(token: string) {
  await db().from("oauth_tokens").update({ revogado: true }).eq("token_hash", hash(token));
}

// ---------------------------------------------------------------------------
// Painel: apps conectados
// ---------------------------------------------------------------------------

export type AppConectado = { client_id: string; nome: string; conectado_em: string; ultimo_uso: string | null };

export async function appsConectados(): Promise<AppConectado[]> {
  const { data: tokens } = await db()
    .from("oauth_tokens")
    .select("client_id,criado_em,ultimo_uso")
    .eq("revogado", false)
    .eq("tipo", "refresh")
    .gt("expira_em", new Date().toISOString());
  const { data: usos } = await db()
    .from("oauth_tokens")
    .select("client_id,ultimo_uso")
    .eq("tipo", "access")
    .not("ultimo_uso", "is", null)
    .order("ultimo_uso", { ascending: false })
    .limit(500);
  const ids = [...new Set((tokens ?? []).map((t) => t.client_id as string))];
  if (!ids.length) return [];
  const { data: clientes } = await db().from("oauth_clientes").select("client_id,nome").in("client_id", ids);
  const nomes = new Map((clientes ?? []).map((c) => [c.client_id as string, (c.nome as string | null) ?? c.client_id]));
  return ids
    .map((id) => {
      const ts = (tokens ?? []).filter((t) => t.client_id === id);
      const uso = (usos ?? []).find((u) => u.client_id === id)?.ultimo_uso ?? null;
      return {
        client_id: id,
        nome: nomes.get(id) ?? id,
        conectado_em: ts.map((t) => t.criado_em as string).sort()[0],
        ultimo_uso: (uso as string | null) ?? null,
      };
    })
    .sort((a, b) => (b.ultimo_uso ?? b.conectado_em).localeCompare(a.ultimo_uso ?? a.conectado_em));
}

export async function desconectarApp(client_id: string) {
  await db().from("oauth_tokens").update({ revogado: true }).eq("client_id", client_id).eq("revogado", false);
}
