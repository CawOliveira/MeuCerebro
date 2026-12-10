import Link from "next/link";
import { revisar } from "@/app/acoes";
import { Origem, quando } from "@/components/ItemCard";
import { listarItens } from "@/lib/cerebro";
import { TIPO_INFO } from "@/lib/tipos";

export const dynamic = "force-dynamic";

export default async function Revisao() {
  const pendentes = await listarItens({ revisao: "pendente", limite: 100 });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">Revisão</h1>
        <p className="text-sm text-suave">
          Coisas que as IAs <b>deduziram</b> sobre você. Aprove o que está certo, rejeite o que não está, ou abra para corrigir.
        </p>
      </div>

      {pendentes.length === 0 && <p className="text-suave">Nada para revisar. ✨</p>}

      {pendentes.map((i) => (
        <div key={i.id} className="rounded-xl border border-borda bg-painel/60 p-4">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-suave">
            {TIPO_INFO[i.tipo].emoji} {TIPO_INFO[i.tipo].rotulo}
            <Origem item={i} />
            <span className="ml-auto">{quando(i.criado_em)}</span>
          </div>
          {i.titulo && <h3 className="font-medium">{i.titulo}</h3>}
          <p className="whitespace-pre-line text-sm">{i.conteudo}</p>
          <form action={revisar} className="mt-3 flex gap-2">
            <input type="hidden" name="id" value={i.id} />
            <button name="decisao" value="aprovar" className="botao py-1">
              ✓ Certo
            </button>
            <button name="decisao" value="rejeitar" className="botao-sec py-1">
              ✕ Errado
            </button>
            <Link href={`/itens/${i.id}`} className="botao-sec ml-auto py-1">
              Corrigir
            </Link>
          </form>
        </div>
      ))}
    </div>
  );
}
