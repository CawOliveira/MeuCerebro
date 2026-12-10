import "server-only";
import { obterCliente, type Cliente } from "./oauth";

export type Pedido = {
  client_id: string;
  redirect_uri: string;
  state: string | null;
  code_challenge: string;
  scope: string | null;
  resource: string | null;
};

/**
 * Valida um pedido de autorização.
 * - `fatal`: não dá para voltar ao app com segurança (cliente/redirect inválidos) → mostrar erro na tela.
 * - `redirecionar`: erro que deve voltar ao app como ?error=...
 */
export async function validarPedido(p: Record<string, string | undefined>): Promise<
  | { ok: true; pedido: Pedido; cliente: Cliente }
  | { ok: false; fatal: string }
  | { ok: false; redirecionar: string }
> {
  const clientId = p.client_id ?? "";
  if (!clientId) return { ok: false, fatal: "Pedido sem client_id." };
  const cliente = await obterCliente(clientId);
  if (!cliente) return { ok: false, fatal: "App desconhecido. Tente conectar de novo a partir do app." };

  const redirect = p.redirect_uri ?? (cliente.redirect_uris.length === 1 ? cliente.redirect_uris[0] : "");
  if (!redirect || !cliente.redirect_uris.includes(redirect)) {
    return { ok: false, fatal: "Endereço de retorno não autorizado para este app." };
  }

  const voltar = (error: string, desc: string) => {
    const u = new URL(redirect);
    u.searchParams.set("error", error);
    u.searchParams.set("error_description", desc);
    if (p.state) u.searchParams.set("state", p.state);
    return { ok: false as const, redirecionar: u.toString() };
  };

  if (p.response_type !== "code") return voltar("unsupported_response_type", "use response_type=code");
  if (!p.code_challenge || (p.code_challenge_method ?? "plain") !== "S256") {
    return voltar("invalid_request", "PKCE com S256 é obrigatório");
  }

  return {
    ok: true,
    cliente,
    pedido: {
      client_id: clientId,
      redirect_uri: redirect,
      state: p.state ?? null,
      code_challenge: p.code_challenge,
      scope: p.scope ?? null,
      resource: p.resource ?? null,
    },
  };
}
