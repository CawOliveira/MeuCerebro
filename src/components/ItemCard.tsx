import Link from "next/link";
import { dataAmigavel } from "@/lib/datas";
import { TIPO_INFO, type Item } from "@/lib/tipos";

export function quando(iso: string) {
  const d = new Date(iso);
  const dias = Math.floor((Date.now() - d.getTime()) / 864e5);
  if (dias < 1) return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  if (dias < 7) return `${dias}d atrás`;
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}

export function Origem({ item }: { item: Pick<Item, "origem" | "confianca"> }) {
  const ia = item.origem !== "voce";
  return (
    <span className="chip" title={ia ? `Salvo por ${item.origem}` : "Escrito por você"}>
      {ia ? `🤖 ${item.origem}` : "✍️ você"}
      {item.confianca === "deduzido" && " · deduzido"}
    </span>
  );
}

export function ItemCard({ item }: { item: Item }) {
  const info = TIPO_INFO[item.tipo];
  return (
    <Link
      href={`/itens/${item.id}`}
      className="block rounded-xl border border-borda bg-painel/60 p-4 transition hover:border-destaque/50 hover:bg-painel"
    >
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-suave">
        <span>
          {info.emoji} {info.rotulo}
        </span>
        {item.fixado && <span title="Fixado">📌</span>}
        {item.status && <span className="chip">{item.status}</span>}
        {item.data && <span className="chip border-sky-400/40 text-sky-300">📅 {dataAmigavel(item.data, item.tipo === "evento")}</span>}
        {item.pessoas?.map((p) => (
          <span key={p} className="chip capitalize">
            👤 {p}
          </span>
        ))}
        {item.revisao === "pendente" && <span className="chip border-destaque/50 text-destaque">revisar</span>}
        <span className="ml-auto">{quando(item.atualizado_em)}</span>
      </div>
      {item.titulo && <h3 className="font-medium">{item.titulo}</h3>}
      <p className="line-clamp-3 whitespace-pre-line text-sm text-texto/80">{item.conteudo}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Origem item={item} />
        {item.tags.map((t) => (
          <span key={t} className="chip">
            #{t}
          </span>
        ))}
      </div>
    </Link>
  );
}
