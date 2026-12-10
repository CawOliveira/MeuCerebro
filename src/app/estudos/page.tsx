import Link from "next/link";
import { quando } from "@/components/ItemCard";
import { listarProjetos } from "@/lib/cerebro";

export const dynamic = "force-dynamic";

const COR_STATUS: Record<string, string> = {
  ativo: "border-emerald-400/50 text-emerald-300",
  pausado: "border-amber-400/50 text-amber-300",
  concluido: "border-borda text-suave",
};

export default async function Estudos() {
  const projetos = await listarProjetos();
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="mr-auto">
          <h1 className="text-lg font-semibold">Projetos e estudos</h1>
          <p className="text-sm text-suave">Cursos, livros e projetos. Cada um junta as anotações ligadas a ele.</p>
        </div>
        <Link href="/novo?tipo=projeto" className="botao-sec">
          + Novo
        </Link>
      </div>

      {projetos.length === 0 && (
        <p className="rounded-xl border border-borda p-4 text-sm text-suave">
          Nenhum ainda. Crie um (ex.: “Curso de Python — Alura”) ou diga para uma IA: <i>“cria o curso de Python da Alura no meu cérebro”</i>.
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {projetos.map((p) => (
          <Link key={p.id} href={`/estudos/${p.id}`} className="rounded-xl border border-borda bg-painel/60 p-4 transition hover:border-destaque/50">
            <div className="flex items-start gap-2">
              <span className="text-xl">🚀</span>
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-medium">{p.titulo ?? "(sem título)"}</h2>
                <p className="line-clamp-2 text-sm text-texto/70">{p.conteudo}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs text-suave">
              <span className={`chip ${COR_STATUS[p.status ?? "ativo"] ?? ""}`}>{p.status ?? "ativo"}</span>
              <span>{p.total} anotações</span>
              <span className="ml-auto">{quando(p.atualizado_em)}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
