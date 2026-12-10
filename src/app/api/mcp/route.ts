import { createMcpHandler } from "mcp-handler";
import { chaveMcpValida } from "@/lib/auth";
import { nomeDono } from "@/lib/config";
import { instrucoes } from "@/lib/mcp/instrucoes";
import { registrarFerramentas } from "@/lib/mcp/ferramentas";
import { CORS, origemPublica, SCOPE, verificarAccessToken } from "@/lib/oauth";

export const runtime = "nodejs";
export const maxDuration = 60;

const handler = createMcpHandler(
  (server) => {
    registrarFerramentas(server as unknown as Parameters<typeof registrarFerramentas>[0]);
  },
  {
    serverInfo: { name: "cerebro", version: "0.2.0" },
    instructions: instrucoes(nomeDono()),
  },
);

/**
 * Dois jeitos de entrar:
 * 1. Chave fixa (MCP_SECRET) via "Authorization: Bearer" ou "?key=" — apps já conectados assim continuam funcionando.
 * 2. OAuth: token de acesso emitido pelo /oauth/token.
 */
async function autorizado(req: Request): Promise<boolean> {
  if (chaveMcpValida(req)) return true;
  const header = req.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) return false;
  return (await verificarAccessToken(header.slice(7).trim())) !== null;
}

async function protegido(req: Request): Promise<Response> {
  if (!(await autorizado(req))) {
    const origem = origemPublica(req);
    const temToken = (req.headers.get("authorization") ?? "").toLowerCase().startsWith("bearer ");
    const desafio =
      `Bearer resource_metadata="${origem}/.well-known/oauth-protected-resource/api/mcp", scope="${SCOPE}"` +
      (temToken ? `, error="invalid_token"` : "");
    return new Response(JSON.stringify({ error: temToken ? "invalid_token" : "unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json", "WWW-Authenticate": desafio, ...CORS, "Access-Control-Expose-Headers": "WWW-Authenticate" },
    });
  }
  return handler(req);
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: { ...CORS, "Access-Control-Expose-Headers": "WWW-Authenticate" } });
}

export { protegido as GET, protegido as POST, protegido as DELETE };
