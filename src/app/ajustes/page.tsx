import { cookies } from "next/headers";
import { sair } from "@/app/acoes";
import { BotaoVetores } from "@/components/BotaoVetores";
import { loginSupabase, usuarioAtual } from "@/lib/sessao";
import { statusVetores } from "@/lib/cerebro";

export const dynamic = "force-dynamic";

export default async function Ajustes() {
  const v = await statusVetores();
  const pct = v.total ? Math.round((v.comVetor / v.total) * 100) : 0;
  const jar = await cookies();
  const usuario = await usuarioAtual({ getAll: () => jar.getAll() });
  const porEmail = loginSupabase();

  return (
    <div className="space-y-6">
      <h1 className="text-lg font-semibold">Ajustes</h1>

      <section className="flex flex-wrap items-center gap-3 rounded-xl border border-borda bg-painel/40 p-4">
        <div className="mr-auto">
          <h2 className="font-medium">👤 Conta</h2>
          <p className="text-sm text-suave">
            {porEmail ? (
              <>
                Entrou como <span className="text-texto">{usuario?.email}</span> (Supabase Auth)
              </>
            ) : (
              "Login pela senha única (APP_PASSWORD). Para entrar com e-mail, configure o Supabase Auth — veja o README."
            )}
          </p>
        </div>
        <form action={sair}>
          <button className="botao-sec">Sair</button>
        </form>
      </section>

      <section className="space-y-3 rounded-xl border border-borda bg-painel/40 p-4">
        <div>
          <h2 className="font-medium">🔎 Busca por significado</h2>
          <p className="text-sm text-suave">
            Acha pelo sentido, não só pela palavra (“dinheiro” encontra “cachê”), evita duplicatas melhor e liga coisas parecidas no Mapa.
          </p>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className={`chip ${v.chave ? "border-emerald-400/50 text-emerald-300" : "border-amber-400/50 text-amber-300"}`}>
            {v.chave ? "chave configurada" : "sem chave"}
          </span>
          <span className="text-suave">
            {v.comVetor} de {v.total} itens ({pct}%)
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-borda">
          <div className="h-full bg-destaque" style={{ width: `${pct}%` }} />
        </div>
        {v.chave ? (
          v.comVetor < v.total ? (
            <>
              <p className="text-sm text-suave">Itens novos já ganham vetor sozinhos. Gere para os antigos:</p>
              <BotaoVetores desativado={false} />
            </>
          ) : (
            <p className="text-sm text-emerald-300">Tudo pronto ✓</p>
          )
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm text-suave">
            <li>
              Crie uma chave em <b>platform.openai.com → API keys</b> (custa centavos por mês com este uso).
            </li>
            <li>
              Na Vercel: projeto → Settings → Environment Variables → <code>OPENAI_API_KEY</code>.
            </li>
            <li>Faça um Redeploy e volte aqui para gerar os vetores.</li>
          </ol>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-borda bg-painel/40 p-4">
        <div>
          <h2 className="font-medium">💾 Backup</h2>
          <p className="text-sm text-suave">
            Baixa tudo em arquivos Markdown (.md), separados por pasta de tipo — abre no Obsidian, VS Code ou qualquer editor. Seus dados nunca
            ficam presos aqui.
          </p>
        </div>
        <a href="/api/backup" className="botao inline-block">
          Baixar backup (.zip)
        </a>
      </section>
    </div>
  );
}
