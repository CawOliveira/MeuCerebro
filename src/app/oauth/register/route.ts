import { CORS, erroOAuth, json, registrarCliente } from "@/lib/oauth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return erroOAuth("invalid_client_metadata", "JSON inválido");
  }
  const r = await registrarCliente(body);
  if ("erro" in r) return erroOAuth(r.erro!, "redirect_uris ausentes ou inválidas");
  return json(r.resposta, 201);
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
