import { cookies } from "next/headers";
import { COOKIE_SESSAO, iguais, tokenSessao } from "@/lib/auth";
import { clienteAuth, emailPermitido, loginSupabase, usuarioAtual, type Cookie } from "@/lib/sessao";
import { emitirCodigo, origemPublica } from "@/lib/oauth";
import { validarPedido } from "@/lib/oauth-pedido";

export const runtime = "nodejs";

const ir = (url: string, cookie?: string) =>
  new Response(null, { status: 303, headers: { Location: url, ...(cookie ? { "Set-Cookie": cookie } : {}) } });

export async function POST(req: Request) {
  const form = await req.formData();
  const campos: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (typeof v === "string") campos[k] = v;

  const v = await validarPedido(campos);
  if (!v.ok) {
    if ("redirecionar" in v) return ir(v.redirecionar);
    return new Response(v.fatal, { status: 400 });
  }
  const { pedido } = v;
  const voltar = (params: Record<string, string>) => {
    const u = new URL(pedido.redirect_uri);
    for (const [k, val] of Object.entries(params)) u.searchParams.set(k, val);
    if (pedido.state) u.searchParams.set("state", pedido.state);
    u.searchParams.set("iss", origemPublica(req));
    return u.toString();
  };

  if (campos.decisao !== "permitir") return ir(voltar({ error: "access_denied", error_description: "o usuário negou" }));

  // Precisa estar logado no app ou entrar agora.
  const jar = await cookies();
  const pote = {
    getAll: () => jar.getAll(),
    setAll: (lista: Cookie[]) => lista.forEach(({ name, value, options }) => jar.set(name, value, options)),
  };
  const deNovo = (msg: string) => {
    const tela = new URL("/oauth/authorize", origemPublica(req));
    for (const [k, val] of Object.entries(pedido)) if (val) tela.searchParams.set(k, val);
    tela.searchParams.set("response_type", "code");
    tela.searchParams.set("code_challenge_method", "S256");
    tela.searchParams.set("erro", msg);
    return ir(tela.toString());
  };
  let novoCookie: string | undefined;
  if (!(await usuarioAtual(pote))) {
    if (loginSupabase()) {
      const email = (campos.email ?? "").trim().toLowerCase();
      if (!emailPermitido(email)) return deNovo("E-mail ou senha errados.");
      const { error } = await clienteAuth(pote).auth.signInWithPassword({ email, password: campos.senha ?? "" });
      if (error) return deNovo("E-mail ou senha errados.");
    } else {
      const senha = process.env.APP_PASSWORD ?? "";
      if (!senha || !iguais(campos.senha ?? "", senha)) return deNovo("Senha errada.");
      novoCookie = `${COOKIE_SESSAO}=${await tokenSessao()}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${60 * 60 * 24 * 180}`;
    }
  }

  const codigo = await emitirCodigo(pedido);
  return ir(voltar({ code: codigo }), novoCookie);
}
