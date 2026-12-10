import { headers } from "next/headers";
import { desconectar, sair } from "@/app/acoes";
import { quando } from "@/components/ItemCard";
import { appsConectados } from "@/lib/oauth";

export const dynamic = "force-dynamic";

function Bloco({ titulo, children, destaque }: { titulo: string; children: React.ReactNode; destaque?: boolean }) {
  return (
    <section className={`space-y-2 rounded-xl border p-4 ${destaque ? "border-destaque/40 bg-destaque/5" : "border-borda bg-painel/60"}`}>
      <h2 className="font-medium">{titulo}</h2>
      <div className="space-y-2 text-sm text-texto/85">{children}</div>
    </section>
  );
}

const Codigo = ({ children }: { children: string }) => (
  <pre className="overflow-x-auto rounded-lg bg-fundo p-3 text-xs text-destaque/90">{children}</pre>
);

export default async function Conectar() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const url = `${proto}://${host}/api/mcp`;
  const chaveOk = Boolean(process.env.MCP_SECRET && process.env.MCP_SECRET.length >= 16);
  const apps = await appsConectados().catch(() => []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Conectar IA</h1>
        <p className="text-sm text-suave">Qualquer app que aceite MCP pode ler e escrever no seu cérebro.</p>
      </div>

      <Bloco titulo="✨ Jeito recomendado (login)" destaque>
        <p>
          Cole só esta URL no app. Ele vai abrir uma tela pedindo sua senha do Cérebro e você clica em <b>Permitir acesso</b>. Sem chave na
          URL, e dá para desconectar cada app separadamente.
        </p>
        <Codigo>{url}</Codigo>
        <p className="text-xs text-suave">
          Claude (web, desktop, celular): Configurações → Conectores → Adicionar conector personalizado → cole a URL → Conectar.
        </p>
      </Bloco>

      <Bloco titulo={`Apps conectados por login (${apps.length})`}>
        {apps.length === 0 ? (
          <p className="text-suave">Nenhum ainda.</p>
        ) : (
          <ul className="divide-y divide-borda">
            {apps.map((a) => (
              <li key={a.client_id} className="flex items-center gap-3 py-2">
                <span className="text-lg">🤖</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{a.nome}</div>
                  <div className="text-xs text-suave">
                    conectado {quando(a.conectado_em)}
                    {a.ultimo_uso ? ` · usado ${quando(a.ultimo_uso)}` : ""}
                  </div>
                </div>
                <form action={desconectar}>
                  <input type="hidden" name="client_id" value={a.client_id} />
                  <button className="botao-sec py-1 text-red-300">Desconectar</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </Bloco>

      <details className="rounded-xl border border-borda p-4">
        <summary className="cursor-pointer font-medium">Jeito com chave (MCP_SECRET) — para apps sem login</summary>
        <div className="mt-3 space-y-3 text-sm">
          {!chaveOk && <p className="text-red-400">⚠️ MCP_SECRET não configurada (mínimo 16 caracteres).</p>}
          <p className="text-suave">
            Continua funcionando para quem já conectou assim. A chave é o valor de <code>MCP_SECRET</code> na Vercel — quem tiver ela tem acesso
            total. Se vazar, troque lá e reconecte.
          </p>
          <div>
            <p className="mb-1">URL com a chave (apps que só aceitam URL):</p>
            <Codigo>{`${url}?key=SUA_MCP_SECRET`}</Codigo>
          </div>
          <div>
            <p className="mb-1">Claude Code:</p>
            <Codigo>{`claude mcp add --transport http --scope user cerebro ${url} --header "Authorization: Bearer SUA_MCP_SECRET"`}</Codigo>
          </div>
          <div>
            <p className="mb-1">Apps com JSON (Cursor, Windsurf…):</p>
            <Codigo>{JSON.stringify({ mcpServers: { cerebro: { url, headers: { Authorization: "Bearer SUA_MCP_SECRET" } } } }, null, 2)}</Codigo>
          </div>
          <div>
            <p className="mb-1">Apps que só falam stdio:</p>
            <Codigo>{JSON.stringify(
              { mcpServers: { cerebro: { command: "npx", args: ["-y", "mcp-remote", url, "--header", "Authorization: Bearer SUA_MCP_SECRET"] } } },
              null,
              2,
            )}</Codigo>
          </div>
        </div>
      </details>

      <form action={sair}>
        <button className="botao-sec">Sair do app</button>
      </form>
    </div>
  );
}
