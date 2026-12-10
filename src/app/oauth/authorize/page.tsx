import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { loginSupabase, usuarioAtual } from "@/lib/sessao";
import { validarPedido } from "@/lib/oauth-pedido";

export const dynamic = "force-dynamic";

const PERMISSOES = [
  { icone: "👀", texto: "Ler suas memórias, notas, ideias e perfil" },
  { icone: "✍️", texto: "Salvar e organizar coisas novas por você" },
  { icone: "🗂️", texto: "Editar e arquivar itens (tudo fica no histórico)" },
];

function Cartao({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto mt-10 max-w-md">
      <div className="rounded-2xl border border-borda bg-painel p-6 shadow-2xl shadow-black/40">{children}</div>
      <p className="mt-4 text-center text-xs text-suave">Você pode desconectar este app a qualquer momento em “Conectar IA”.</p>
    </div>
  );
}

export default async function Autorizar({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const v = await validarPedido(sp);

  if (!v.ok && "redirecionar" in v) redirect(v.redirecionar);
  if (!v.ok) {
    return (
      <Cartao>
        <div className="text-center">
          <div className="text-4xl">⚠️</div>
          <h1 className="mt-2 text-lg font-semibold">Não foi possível conectar</h1>
          <p className="mt-1 text-sm text-suave">{v.fatal}</p>
        </div>
      </Cartao>
    );
  }

  const jar = await cookies();
  const logado = Boolean(await usuarioAtual({ getAll: () => jar.getAll() }));
  const porEmail = loginSupabase();
  const nome = v.cliente.nome ?? "Um app";
  const destino = new URL(v.pedido.redirect_uri);
  const erro = sp.erro;

  return (
    <Cartao>
      <div className="flex items-center justify-center gap-3 text-3xl">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-fundo">🤖</span>
        <span className="text-suave">⇄</span>
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destaque/15">🧠</span>
      </div>

      <h1 className="mt-4 text-center text-lg font-semibold">
        <span className="text-destaque">{nome}</span> quer acessar seu Cérebro
      </h1>
      <p className="mt-1 text-center text-xs text-suave">vai voltar para {destino.host || destino.protocol}</p>

      <ul className="mt-5 space-y-2.5">
        {PERMISSOES.map((p) => (
          <li key={p.texto} className="flex items-start gap-3 text-sm">
            <span>{p.icone}</span>
            <span className="text-texto/90">{p.texto}</span>
          </li>
        ))}
      </ul>

      <form method="post" action="/oauth/autorizar" className="mt-6 space-y-3">
        {Object.entries({ ...v.pedido, response_type: "code", code_challenge_method: "S256" }).map(([k, val]) =>
          val ? <input key={k} type="hidden" name={k} value={val} /> : null,
        )}
        {!logado && (
          <div className="space-y-2">
            {porEmail && (
              <div>
                <label className="mb-1 block text-xs text-suave">E-mail</label>
                <input type="email" name="email" required autoFocus autoComplete="email" className="campo" />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs text-suave">{porEmail ? "Senha" : "Sua senha do Cérebro"}</label>
              <input type="password" name="senha" required autoFocus={!porEmail} autoComplete="current-password" className="campo" />
            </div>
          </div>
        )}
        {erro && <p className="text-sm text-red-400">{erro}</p>}
        <div className="flex gap-2 pt-1">
          <button name="decisao" value="negar" formNoValidate className="botao-sec flex-1 py-2.5">
            Cancelar
          </button>
          <button name="decisao" value="permitir" className="botao flex-1 py-2.5">
            Permitir acesso
          </button>
        </div>
      </form>
    </Cartao>
  );
}
