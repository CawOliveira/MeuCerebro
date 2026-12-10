import Link from "next/link";
import { ItemCard } from "@/components/ItemCard";
import { buscarItens, listarItens, todasTags } from "@/lib/cerebro";
import { TIPOS, TIPO_INFO, type Tipo } from "@/lib/tipos";

export const dynamic = "force-dynamic";

type Busca = { q?: string; tipo?: string; tag?: string; arquivados?: string };

export default async function Itens({ searchParams }: { searchParams: Promise<Busca> }) {
  const sp = await searchParams;
  const tipo = (TIPOS as readonly string[]).includes(sp.tipo ?? "") ? (sp.tipo as Tipo) : undefined;
  const arquivados = sp.arquivados === "1";

  const [itens, tags] = await Promise.all([
    sp.q
      ? buscarItens(sp.q, { tipos: tipo ? [tipo] : undefined, limite: 50 })
      : listarItens({ tipo, tag: sp.tag, arquivados, limite: 100 }),
    todasTags(),
  ]);

  const link = (p: Partial<Busca>) => {
    const u = new URLSearchParams();
    const m = { ...sp, ...p };
    for (const [k, v] of Object.entries(m)) if (v) u.set(k, v);
    return `/itens?${u}`;
  };

  return (
    <div className="space-y-4">
      <form className="flex gap-2">
        {tipo && <input type="hidden" name="tipo" value={tipo} />}
        <input name="q" defaultValue={sp.q} placeholder="Buscar em tudo…" className="campo" />
        <button className="botao-sec">Buscar</button>
      </form>

      <div className="flex flex-wrap gap-1.5 text-sm">
        <Link href={link({ tipo: undefined })} className={`chip ${!tipo ? "border-destaque text-destaque" : ""}`}>
          Tudo
        </Link>
        {TIPOS.map((t) => (
          <Link key={t} href={link({ tipo: t })} className={`chip ${tipo === t ? "border-destaque text-destaque" : ""}`}>
            {TIPO_INFO[t].emoji} {TIPO_INFO[t].rotulo}
          </Link>
        ))}
      </div>

      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {sp.tag && (
            <Link href={link({ tag: undefined })} className="chip border-destaque text-destaque">
              #{sp.tag} ✕
            </Link>
          )}
          {tags
            .filter((t) => t.tag !== sp.tag)
            .slice(0, 30)
            .map((t) => (
              <Link key={t.tag} href={link({ tag: t.tag, q: undefined })} className="chip">
                #{t.tag} <span className="ml-1 opacity-60">{t.n}</span>
              </Link>
            ))}
        </div>
      )}

      <div className="space-y-3">
        {itens.length ? itens.map((i) => <ItemCard key={i.id} item={i} />) : <p className="text-suave">Nada por aqui.</p>}
      </div>

      <Link href={link({ arquivados: arquivados ? undefined : "1", q: undefined })} className="block text-center text-xs text-suave hover:text-texto">
        {arquivados ? "← voltar aos ativos" : "ver arquivados"}
      </Link>
    </div>
  );
}
