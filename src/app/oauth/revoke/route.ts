import { CORS, revogarToken } from "@/lib/oauth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const form = new URLSearchParams(await req.text());
  const token = form.get("token");
  if (token) await revogarToken(token);
  // RFC 7009: responde 200 mesmo se o token não existir
  return new Response(null, { status: 200, headers: CORS });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
