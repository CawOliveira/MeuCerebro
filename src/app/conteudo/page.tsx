import Link from "next/link";
import { avancarConteudoAcao } from "@/app/acoes";
import { listarItens } from "@/lib/cerebro";
import { dataAmigavel } from "@/lib/datas";

export const dynamic = "force-dynamic";

const ETAPAS = [
  { id: "ideia", rotulo: "💡 Ideias", proximo: "→ roteiro" },
  { id: "roteiro", rotulo: "📝 Roteiro", proximo: "→ gravado" },
  { id: "gravado", rotulo: "🎥 Gravado", proximo: "→ publicado" },
  { id: "publicado", rotulo: "✅ Publicado", proximo: null },
];

export default async function Conteudo() {
  const itens = await listarItens({ tipo: "conteudo", limite: 200 });
  const ordenar = (a: (typeof itens)[number], b: (typeof itens)[number]) => (a.data ?? "9").localeCompare(b.data ?? "9");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h1 className="text-lg font-semibold">🎬 Conteúdo</h1>
          <p className="text-sm text-suave">Da ideia ao publicado. O que você estuda e vive vira pauta.</p>
        </div>
        <Link href="/novo?tipo=conteudo" className="botao-sec">
          + Ideia
        </Link>
      </div>

      <section className="rounded-xl border border-destaque/30 bg-destaque/5 p-4 text-sm">
        <p className="mb-1 font-medium">✨ Peça para a IA:</p>
        <ul className="space-y-0.5 text-texto/85">
          <li>“Me dá 10 ideias de post a partir do que eu aprendi essa semana”</li>
          <li>“Transforma essa lição de negócio num carrossel pro Instagram, no meu estilo”</li>
          <li>“Escreve o roteiro de um reels de 30s sobre [ideia] e move pra roteiro”</li>
          <li>“Planeja a semana de posts do meu negócio”</li>
        </ul>
      </section>

      <div className="grid gap-3 md:grid-cols-4">
        {ETAPAS.map((e) => {
          const lista = itens.filter((i) => (i.status ?? "ideia") === e.id).sort(ordenar);
          const mostrar = e.id === "publicado" ? lista.slice(-8).reverse() : lista;
          return (
            <div key={e.id} className="rounded-xl border border-borda bg-painel/40 p-2">
              <h2 className="mb-2 px-1 text-sm font-medium">
                {e.rotulo} <span className="text-suave">· {lista.length}</span>
              </h2>
              <ul className="space-y-2">
                {mostrar.map((c) => (
                  <li key={c.id} className="rounded-lg border border-borda bg-fundo/60 p-2">
                    <Link href={`/itens/${c.id}`} className="block text-sm hover:text-destaque">
                      {c.titulo ?? c.conteudo.slice(0, 70)}
                    </Link>
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-suave">
                      {c.data && <span className="text-sky-300">📅 {dataAmigavel(c.data, false)}</span>}
                      {c.tags.slice(0, 3).map((t) => (
                        <span key={t}>#{t}</span>
                      ))}
                      {e.proximo && (
                        <form action={avancarConteudoAcao} className="ml-auto">
                          <input type="hidden" name="id" value={c.id} />
                          <input type="hidden" name="status" value={e.id} />
                          <button className="rounded px-1.5 py-0.5 hover:bg-painel hover:text-texto">{e.proximo}</button>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
                {mostrar.length === 0 && <li className="px-1 text-xs text-suave">—</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
