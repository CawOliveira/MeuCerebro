import Link from "next/link";
import { Captura } from "@/components/Captura";
import { ItemCard } from "@/components/ItemCard";
import { contagens, listarItens } from "@/lib/cerebro";
import { TIPOS, TIPO_INFO } from "@/lib/tipos";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const [recentes, cont] = await Promise.all([listarItens({ limite: 15 }), contagens()]);

  return (
    <div className="space-y-8">
      <Captura />

      {cont.pendentes > 0 && (
        <Link
          href="/revisao"
          className="flex items-center gap-3 rounded-xl border border-destaque/40 bg-destaque/10 p-3 text-sm hover:bg-destaque/15"
        >
          <span className="text-lg">🔎</span>
          <span>
            <b>{cont.pendentes}</b> coisa(s) que as IAs deduziram sobre você aguardam revisão.
          </span>
        </Link>
      )}

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {TIPOS.map((t) => (
          <Link
            key={t}
            href={`/itens?tipo=${t}`}
            className="rounded-xl border border-borda bg-painel/60 p-3 hover:border-destaque/50"
            title={TIPO_INFO[t].descricao}
          >
            <div className="text-lg">{TIPO_INFO[t].emoji}</div>
            <div className="text-sm">{TIPO_INFO[t].rotulo}</div>
            <div className="text-xs text-suave">{cont.porTipo[t] ?? 0}</div>
          </Link>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium uppercase tracking-wide text-suave">Linha do tempo</h2>
        {recentes.length ? (
          recentes.map((i) => <ItemCard key={i.id} item={i} />)
        ) : (
          <p className="text-suave">Vazio por enquanto. Escreva algo acima ou conecte uma IA em “Conectar IA”.</p>
        )}
      </section>
    </div>
  );
}
