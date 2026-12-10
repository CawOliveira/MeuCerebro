import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { COOKIE_SESSAO, iguais, tokenSessao } from "./auth";

/**
 * Login do app web.
 * - Com SUPABASE_ANON_KEY (ou SUPABASE_PUBLISHABLE_KEY) configurada: Supabase Auth (e-mail + senha ou link por e-mail).
 *   ALLOWED_EMAILS (separados por vírgula) limita quem pode entrar — recomendado.
 * - Sem ela: a senha única antiga (APP_PASSWORD), para a transição não trancar ninguém do lado de fora.
 */
export type Cookie = { name: string; value: string; options?: CookieOptions };
export type PoteCookies = { getAll(): { name: string; value: string }[]; setAll?(lista: Cookie[]): void };

export const chaveAnon = () => process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";
export const loginSupabase = () => Boolean(process.env.SUPABASE_URL && chaveAnon());

export function clienteAuth(pote: PoteCookies) {
  return createServerClient(process.env.SUPABASE_URL!, chaveAnon(), {
    cookies: {
      getAll: () => pote.getAll(),
      setAll: (lista) => {
        try {
          pote.setAll?.(lista);
        } catch {
          // Server Component não pode gravar cookie; o proxy renova a sessão.
        }
      },
    },
  });
}

export function emailPermitido(email?: string | null) {
  if (!email) return false;
  const lista = (process.env.ALLOWED_EMAILS ?? "")
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return lista.length === 0 || lista.includes(email.trim().toLowerCase());
}

/** Quem está logado agora, ou null. */
export async function usuarioAtual(pote: PoteCookies): Promise<{ email: string | null } | null> {
  if (loginSupabase()) {
    const { data } = await clienteAuth(pote).auth.getUser();
    return data.user && emailPermitido(data.user.email) ? { email: data.user.email ?? null } : null;
  }
  const esperado = await tokenSessao();
  const atual = pote.getAll().find((c) => c.name === COOKIE_SESSAO)?.value ?? "";
  return esperado && iguais(atual, esperado) ? { email: null } : null;
}

/** Só caminhos internos (evita redirecionar para fora depois do login). */
export const destinoSeguro = (v: unknown) => (typeof v === "string" && /^\/(?!\/)[^\s\\]*$/.test(v) && !v.startsWith("/login") ? v : "/");
