import { autenticarCliente, CORS, erroOAuth, json, obterCliente, renovar, trocarCodigo } from "@/lib/oauth";

export const runtime = "nodejs";

async function lerForm(req: Request): Promise<URLSearchParams> {
  const tipo = req.headers.get("content-type") ?? "";
  if (tipo.includes("application/json")) {
    const j = (await req.json()) as Record<string, string>;
    return new URLSearchParams(Object.entries(j).map(([k, v]) => [k, String(v)]));
  }
  return new URLSearchParams(await req.text());
}

function clientIdDe(req: Request, form: URLSearchParams): string | null {
  const id = form.get("client_id");
  if (id) return id;
  const auth = req.headers.get("authorization");
  if (auth?.toLowerCase().startsWith("basic ")) {
    const [u] = Buffer.from(auth.slice(6), "base64").toString().split(":");
    return u ? decodeURIComponent(u) : null;
  }
  return null;
}

export async function POST(req: Request) {
  const form = await lerForm(req);
  const clientId = clientIdDe(req, form);
  if (!clientId) return erroOAuth("invalid_client", "client_id ausente", 401);
  const cliente = await obterCliente(clientId);
  if (!cliente || !autenticarCliente(cliente, req, form)) return erroOAuth("invalid_client", undefined, 401);

  const grant = form.get("grant_type");
  let r: { tokens?: object; erro?: string; descricao?: string };
  if (grant === "authorization_code") {
    r = await trocarCodigo({
      codigo: form.get("code") ?? "",
      client_id: clientId,
      redirect_uri: form.get("redirect_uri"),
      code_verifier: form.get("code_verifier"),
    });
  } else if (grant === "refresh_token") {
    r = await renovar(form.get("refresh_token") ?? "", clientId);
  } else {
    return erroOAuth("unsupported_grant_type");
  }
  if (r.erro) return erroOAuth(r.erro, r.descricao);
  return json(r.tokens);
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
