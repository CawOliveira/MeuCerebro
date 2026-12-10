import { NextResponse, type NextRequest } from "next/server";
import { usuarioAtual } from "@/lib/sessao";

/** Protege o app web (Supabase Auth, ou a senha antiga na transição). O MCP (/api/mcp) tem a própria chave/OAuth. */
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const usuario = await usuarioAtual({
    getAll: () => req.cookies.getAll(),
    setAll: (lista) => {
      // sessão renovada: repassa para a página e para o navegador
      lista.forEach(({ name, value }) => req.cookies.set(name, value));
      res = NextResponse.next({ request: req });
      lista.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
    },
  });
  if (usuario) return res;

  const url = req.nextUrl.clone();
  const volta = req.nextUrl.pathname + req.nextUrl.search;
  url.pathname = "/login";
  url.search = volta && volta !== "/" ? `?volta=${encodeURIComponent(volta)}` : "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|auth/|api/mcp|oauth|\\.well-known|_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)"],
};
