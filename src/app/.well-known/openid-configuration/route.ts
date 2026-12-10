import { CORS, json, metadadosServidor, origemPublica } from "@/lib/oauth";

export const dynamic = "force-dynamic";

// Alguns clientes procuram aqui em vez de /oauth-authorization-server.
export function GET(req: Request) {
  return json(metadadosServidor(origemPublica(req)));
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
