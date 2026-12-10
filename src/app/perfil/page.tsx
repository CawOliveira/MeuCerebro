import Link from "next/link";
import { quando } from "@/components/ItemCard";
import { Markdown } from "@/components/Markdown";
import { listarPerfil } from "@/lib/cerebro";

export const dynamic = "force-dynamic";

export default async function PerfilPage() {
  const docs = await listarPerfil();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Perfil</h1>
        <p className="text-sm text-suave">
          A síntese de quem você é. As IAs leem isto antes de falar com você ou escrever por você. Corrija sempre que algo estiver errado.
          Para uma IA atualizar, peça: <i>“atualiza meu perfil de estilo de escrita”</i>.
        </p>
      </div>
      {docs.map((d) => (
        <section key={d.slug} className="rounded-xl border border-borda bg-painel/60 p-4">
          <div className="mb-2 flex items-baseline gap-2">
            <h2 className="font-medium">{d.titulo}</h2>
            <span className="text-xs text-suave">
              {d.atualizado_por ? `atualizado ${quando(d.atualizado_em)} por ${d.atualizado_por}` : ""}
            </span>
            <Link href={`/perfil/${d.slug}`} className="botao-sec ml-auto py-1">
              Editar
            </Link>
          </div>
          {d.conteudo.trim() ? <Markdown>{d.conteudo}</Markdown> : <p className="text-sm text-suave">{d.descricao} — ainda vazio.</p>}
        </section>
      ))}
    </div>
  );
}
