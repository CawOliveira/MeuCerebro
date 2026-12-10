import Link from "next/link";
import { Flashcards } from "@/components/Flashcards";
import { listarProjetos } from "@/lib/cerebro";
import { cardsParaPraticar, resumoMemorizacao } from "@/lib/memorizacao";

export const dynamic = "force-dynamic";

export default async function Praticar({ searchParams }: { searchParams: Promise<{ projeto?: string }> }) {
  const { projeto } = await searchParams;
  const [{ cards }, r, projetos] = await Promise.all([
    cardsParaPraticar({ projeto_id: projeto, limite: 30, novos: 10 }),
    resumoMemorizacao(projeto),
    listarProjetos(),
  ]);
  const atual = projetos.find((p) => p.id === projeto);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h1 className="text-lg font-semibold">🃏 Praticar{atual && <span className="text-suave"> · {atual.titulo}</span>}</h1>
          <p className="text-sm text-suave">Repetição espaçada: o que você erra volta logo, o que acerta volta cada vez mais tarde.</p>
        </div>
        <Link href={`/novo?tipo=memorizar${projeto ? `&projeto=${projeto}` : ""}`} className="botao-sec">
          + Card
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          { n: r.vencidos, l: "para revisar", c: "text-destaque" },
          { n: r.novos, l: "novos", c: "text-sky-300" },
          { n: r.amanha, l: "voltam em 24h", c: "text-suave" },
          { n: r.dominados, l: "dominados", c: "text-emerald-300" },
          { n: r.taxaAcerto !== null ? `${r.taxaAcerto}%` : "—", l: "de acerto", c: "text-texto" },
        ].map((s) => (
          <div key={s.l} className="rounded-xl border border-borda bg-painel/50 p-3">
            <div className={`text-2xl font-semibold ${s.c}`}>{s.n}</div>
            <div className="text-xs text-suave">{s.l}</div>
          </div>
        ))}
      </div>

      {projetos.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-sm">
          <Link href="/praticar" className={`chip ${!projeto ? "border-destaque text-destaque" : ""}`}>
            Tudo
          </Link>
          {projetos.map((p) => (
            <Link key={p.id} href={`/praticar?projeto=${p.id}`} className={`chip ${projeto === p.id ? "border-destaque text-destaque" : ""}`}>
              {p.titulo}
            </Link>
          ))}
        </div>
      )}

      {r.total === 0 ? (
        <div className="rounded-xl border border-borda p-5 text-sm text-suave">
          <p className="mb-2 text-texto">Nenhum card ainda.</p>
          <p>
            Crie em <b>+ Card</b> (título = pergunta, texto = resposta) ou peça a uma IA:{" "}
            <i>“faz 15 flashcards do curso de Python com o que eu anotei”</i>. Depois é só voltar aqui ou dizer <i>“me testa”</i>.
          </p>
        </div>
      ) : (
        <Flashcards cards={cards} />
      )}
    </div>
  );
}
