import { notFound } from "next/navigation";
import { arquivar, restaurar, revisar } from "@/app/acoes";
import { Editor } from "@/components/Editor";
import { Origem, quando } from "@/components/ItemCard";
import { listarProjetos, obterItem, versoesDoItem } from "@/lib/cerebro";
import { listarMetas } from "@/lib/coach";

export const dynamic = "force-dynamic";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [item, versoes, projetos, metas] = await Promise.all([obterItem(id), versoesDoItem(id), listarProjetos(), listarMetas(true)]);
  if (!item) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-suave">
        <Origem item={item} />
        <span>criado {quando(item.criado_em)}</span>
        <span>· editado {quando(item.atualizado_em)}</span>
        {item.arquivado && <span className="chip border-red-400/50 text-red-400">arquivado</span>}
      </div>

      {item.revisao === "pendente" && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-destaque/40 bg-destaque/10 p-3 text-sm">
          <span>🔎 Uma IA deduziu isto. Está certo?</span>
          <form action={revisar} className="ml-auto flex gap-2">
            <input type="hidden" name="id" value={item.id} />
            <button name="decisao" value="aprovar" className="botao py-1">
              Sim
            </button>
            <button name="decisao" value="rejeitar" className="botao-sec py-1">
              Não
            </button>
          </form>
        </div>
      )}

      <Editor
        item={item}
        projetos={projetos.filter((p) => p.id !== item.id).map((p) => ({ id: p.id, titulo: p.titulo }))}
        metas={metas.filter((m) => m.id !== item.id).map((m) => ({ id: m.id, titulo: m.titulo }))}
      />

      <form action={arquivar} className="border-t border-borda pt-4">
        <input type="hidden" name="id" value={item.id} />
        {item.arquivado ? (
          <button name="desfazer" value="1" className="botao-sec">
            ↩ Restaurar dos arquivados
          </button>
        ) : (
          <button className="botao-sec text-red-300">Arquivar</button>
        )}
      </form>

      {versoes.length > 0 && (
        <details className="rounded-xl border border-borda p-4">
          <summary className="cursor-pointer text-sm text-suave">Histórico ({versoes.length} versões anteriores)</summary>
          <ul className="mt-3 space-y-3">
            {versoes.map((v) => (
              <li key={v.id} className="rounded-lg bg-painel p-3 text-sm">
                <div className="mb-1 flex items-center gap-2 text-xs text-suave">
                  {quando(v.criado_em)} · por {v.editado_por}
                  <form action={restaurar} className="ml-auto">
                    <input type="hidden" name="versao" value={v.id} />
                    <button className="hover:text-destaque">restaurar esta</button>
                  </form>
                </div>
                {v.titulo && <b>{v.titulo}</b>}
                <p className="line-clamp-4 whitespace-pre-line text-texto/70">{v.conteudo}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
