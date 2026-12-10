import type { EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { clienteAuth, destinoSeguro, emailPermitido } from "@/lib/sessao";

export const dynamic = "force-dynamic";

/** Volta do link mágico / confirmação de e-mail do Supabase. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const jar = await cookies();
  const sb = clienteAuth({
    getAll: () => jar.getAll(),
    setAll: (lista) => lista.forEach(({ name, value, options }) => jar.set(name, value, options)),
  });

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;

  const { data, error } = code
    ? await sb.auth.exchangeCodeForSession(code)
    : tokenHash && tipo
      ? await sb.auth.verifyOtp({ token_hash: tokenHash, type: tipo })
      : { data: { user: null }, error: new Error("sem código") };

  const erro = (msg: string) => NextResponse.redirect(new URL(`/login?erro=${encodeURIComponent(msg)}`, url.origin));
  if (error || !data.user) return erro("Link inválido ou expirado. Peça outro.");
  if (!emailPermitido(data.user.email)) {
    await sb.auth.signOut();
    return erro("Este e-mail não tem acesso.");
  }
  return NextResponse.redirect(new URL(destinoSeguro(url.searchParams.get("volta")), url.origin));
}
