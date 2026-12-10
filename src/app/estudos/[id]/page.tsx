import Link from "next/link";
import { notFound } from "next/navigation";
import { ItemCard } from "@/components/ItemCard";
import { Markdown } from "@/components/Markdown";
import { materialDe, obterItem } from "@/lib/cerebro";
import { TIPO_INFO } from "@/lib/tipos";

export const dynamic = "force-dynamic";

const PEDIDOS = [
  "Resume tudo do curso em tópicos",
  "Faz slides com o que aprendi até agora",
  "Gera 20 flashcards pra eu revisar",
  "Monta uma prova com 10 questões",
  "Escreve um roteiro de vídeo curto explicando",
];

export default async function Projeto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const projeto = await obterItem(id);
  if (!projeto || projeto.tipo !== "projeto") notFound();
  const itens = await materialDe(id);

  const porTipo = itens.reduce<Record<string, number>>((acc, i) => ((acc[i.tipo] = (acc[i.tipo] ?? 0) + 1), acc), {});

  return (
    <div className="space-y-6">
      <div>
        <Link href="/estudos" className="text-xs text-suave hover:text-texto">
          ← Projetos e estudos
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="mr-auto text-xl font-semibold">🚀 {projeto.titulo}</h1>
          <Link href={`/itens/${projeto.id}`} className="botao-sec py-1">
            Editar
          </Link>
        </div>
        {projeto.conteudo && (
          <div className="mt-2 text-sm">
            <Markdown>{projeto.conteudo}</Markdown>
          </div>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {Object.entries(porTipo).map(([t, n]) => (
            <span key={t} className="chip">
              {TIPO_INFO[t as keyof typeof TIPO_INFO]?.emoji} {n} {TIPO_INFO[t as keyof typeof TIPO_INFO]?.rotulo.toLowerCase()}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={`/novo?tipo=conhecimento&projeto=${projeto.id}`} className="botao py-1.5">
          + Anotação
        </Link>
        <Link href={`/novo?tipo=memorizar&projeto=${projeto.id}`} className="botao-sec">
          🃏 Novo card
        </Link>
        <Link href={`/praticar?projeto=${projeto.id}`} className="botao-sec">
          🧠 Praticar este curso
        </Link>
        <Link href={`/novo?tipo=tarefa&projeto=${projeto.id}`} className="botao-sec">
          ✅ Tarefa
        </Link>
      </div>

      <section className="rounded-xl border border-destaque/30 bg-destaque/5 p-4 text-sm">
        <h2 className="mb-1 font-medium">✨ Transforme em outra coisa</h2>
        <p className="mb-2 text-suave">Peça a qualquer IA conectada (ela usa a ferramenta <code>material_de</code>):</p>
        <ul className="space-y-1">
          {PEDIDOS.map((p) => (
            <li key={p} className="text-texto/85">
              “{p} de <b>{projeto.titulo}</b>”
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-suave">Linha do tempo · {itens.length}</h2>
        {itens.length ? itens.map((i) => <ItemCard key={i.id} item={i} />) : <p className="text-sm text-suave">Nenhuma anotação ainda.</p>}
      </section>
    </div>
  );
}
