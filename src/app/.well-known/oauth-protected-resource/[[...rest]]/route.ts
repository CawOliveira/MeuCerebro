import { CORS, json, metadadosRecurso, origemPublica } from "@/lib/oauth";

export const dynamic = "force-dynamic";

// Responde em /.well-known/oauth-protected-resource e /.well-known/oauth-protected-resource/api/mcp
export function GET(req: Request) {
  return json(metadadosRecurso(origemPublica(req)));
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
