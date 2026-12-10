import Link from "next/link";
import { alternarTarefa } from "@/app/acoes";
import { agenda, pendencias, tarefasConcluidas, todasPessoas } from "@/lib/cerebro";
import { dataAmigavel, hojeBR, paraInput } from "@/lib/datas";
import type { Item } from "@/lib/tipos";
import { aniversarios } from "@/lib/vida";
import { ondeFicaDinheiro } from "@/lib/config";

export const dynamic = "force-dynamic";

const COR_PRIORIDADE: Record<string, string> = {
  alta: "border-red-400/50 text-red-300",
  media: "border-amber-400/50 text-amber-300",
  baixa: "border-borda text-suave",
};

function LinhaTarefa({ t, atrasada }: { t: Item; atrasada?: boolean }) {
  const feita = t.status === "feita";
  return (
    <li className="flex items-start gap-3 rounded-lg px-2 py-2 hover:bg-painel">
      <form action={alternarTarefa} className="pt-0.5">
        <input type="hidden" name="id" value={t.id} />
        <input type="hidden" name="feita" value={feita ? "0" : "1"} />
        <button
          title={feita ? "Reabrir" : "Concluir"}
          className={`flex h-5 w-5 items-center justify-center rounded-md border text-xs ${
            feita ? "border-emerald-400 bg-emerald-400/20 text-emerald-300" : "border-suave/60 hover:border-destaque"
          }`}
        >
          {feita ? "✓" : ""}
        </button>
      </form>
      <Link href={`/itens/${t.id}`} className="min-w-0 flex-1">
        <div className={`text-sm ${feita ? "text-suave line-through" : ""}`}>{t.titulo ?? t.conteudo.slice(0, 100)}</div>
        <div className="mt-0.5 flex flex-wrap gap-1.5 text-xs">
          {t.data && <span className={atrasada ? "text-red-400" : "text-sky-300"}>📅 {dataAmigavel(t.data, false)}</span>}
          {t.prioridade && <span className={`chip ${COR_PRIORIDADE[t.prioridade]}`}>{t.prioridade}</span>}
          {t.pessoas.map((p) => (
            <span key={p} className="chip capitalize">
              👤 {p}
            </span>
          ))}
          {t.origem !== "voce" && <span className="text-suave">🤖 {t.origem}</span>}
        </div>
      </Link>
    </li>
  );
}

function Grupo({ titulo, itens, atrasada, cor }: { titulo: string; itens: Item[]; atrasada?: boolean; cor?: string }) {
  if (!itens.length) return null;
  return (
    <div>
      <h3 className={`mb-1 px-2 text-xs font-medium uppercase tracking-wide ${cor ?? "text-suave"}`}>
        {titulo} · {itens.length}
      </h3>
      <ul>
        {itens.map((t) => (
          <LinhaTarefa key={t.id} t={t} atrasada={atrasada} />
        ))}
      </ul>
    </div>
  );
}

export default async function Agenda({ searchParams }: { searchParams: Promise<{ pessoa?: string }> }) {
  const { pessoa } = await searchParams;
  const [tarefas, eventos, feitas, pessoas, anivs] = await Promise.all([
    pendencias({ pessoa, limite: 300 }),
    agenda({ pessoa }),
    tarefasConcluidas(10),
    todasPessoas(),
    aniversarios(45),
  ]);

  const hoje = hojeBR();
  const em7 = paraInput(new Date(Date.now() + 7 * 864e5).toISOString(), false);
  const dia = (t: Item) => (t.data ? paraInput(t.data, false) : null);
  const atrasadas = tarefas.filter((t) => dia(t) && dia(t)! < hoje);
  const deHoje = tarefas.filter((t) => dia(t) === hoje);
  const semana = tarefas.filter((t) => dia(t) && dia(t)! > hoje && dia(t)! <= em7);
  const depois = tarefas.filter((t) => dia(t) && dia(t)! > em7);
  const semPrazo = tarefas.filter((t) => !t.data);

  const agora = Date.now();
  const proximos = eventos.filter((e) => new Date(e.data!).getTime() >= agora);
  const passados = eventos.filter((e) => new Date(e.data!).getTime() < agora).reverse();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-lg font-semibold">Agenda</h1>
        <Link href="/novo?tipo=tarefa" className="botao-sec">
          + Tarefa
        </Link>
        <Link href="/novo?tipo=evento" className="botao-sec">
          + Evento
        </Link>
      </div>

      {pessoas.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-sm">
          <Link href="/agenda" className={`chip ${!pessoa ? "border-destaque text-destaque" : ""}`}>
            Todos
          </Link>
          {pessoas.map((p) => (
            <Link key={p} href={`/agenda?pessoa=${encodeURIComponent(p)}`} className={`chip capitalize ${pessoa === p ? "border-destaque text-destaque" : ""}`}>
              👤 {p}
            </Link>
          ))}
        </div>
      )}

      <section className="rounded-xl border border-borda bg-painel/40 p-3">
        <h2 className="mb-3 px-2 font-medium">✅ Tarefas {pessoa && <span className="capitalize text-suave">· {pessoa}</span>}</h2>
        {tarefas.length === 0 ? (
          <p className="px-2 text-sm text-suave">Nada pendente. 🎉</p>
        ) : (
          <div className="space-y-4">
            <Grupo titulo="Atrasadas" itens={atrasadas} atrasada cor="text-red-400" />
            <Grupo titulo="Hoje" itens={deHoje} cor="text-destaque" />
            <Grupo titulo="Próximos 7 dias" itens={semana} />
            <Grupo titulo="Mais pra frente" itens={depois} />
            <Grupo titulo="Sem prazo" itens={semPrazo} />
          </div>
        )}
        {feitas.length > 0 && !pessoa && (
          <details className="mt-4 px-2">
            <summary className="cursor-pointer text-xs text-suave">Concluídas recentemente</summary>
            <ul className="mt-2">
              {feitas.map((t) => (
                <LinhaTarefa key={t.id} t={t} />
              ))}
            </ul>
          </details>
        )}
      </section>

      {anivs.length > 0 && !pessoa && (
        <section className="rounded-xl border border-pink-400/30 bg-pink-400/5 p-3">
          <h2 className="mb-2 px-2 font-medium">🎂 Aniversários (45 dias)</h2>
          <ul>
            {anivs.map((a) => (
              <li key={a.id}>
                <Link href={`/itens/${a.id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-painel">
                  <span className="w-24 shrink-0 text-xs text-pink-300">
                    {a.em === 0 ? "HOJE 🎉" : a.em === 1 ? "amanhã" : `${a.dia.slice(8)}/${a.dia.slice(5, 7)} · ${a.em}d`}
                  </span>
                  <span className="text-sm">{a.nome}</span>
                  {a.idade && <span className="text-xs text-suave">{a.idade} anos</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-borda bg-painel/40 p-3">
        <h2 className="mb-1 px-2 font-medium">📅 Eventos</h2>
        <p className="mb-3 px-2 text-xs text-suave">Valores e pagamentos ficam {ondeFicaDinheiro()}.</p>
        {eventos.length === 0 && <p className="px-2 text-sm text-suave">Nenhum evento nos últimos 30 dias nem nos próximos 90.</p>}
        {[
          { titulo: "Próximos", lista: proximos },
          { titulo: "Já aconteceram", lista: passados },
        ].map(
          (g) =>
            g.lista.length > 0 && (
              <div key={g.titulo} className="mb-3">
                <h3 className="mb-1 px-2 text-xs font-medium uppercase tracking-wide text-suave">{g.titulo}</h3>
                <ul>
                  {g.lista.map((e) => (
                    <li key={e.id}>
                      <Link href={`/itens/${e.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-painel">
                        <span className="w-28 shrink-0 text-xs text-sky-300">{dataAmigavel(e.data!)}</span>
                        <span className="min-w-0 flex-1 truncate text-sm">{e.titulo ?? e.conteudo.slice(0, 80)}</span>
                        {e.status && e.status !== "agendado" && <span className="chip">{e.status}</span>}
                        {e.pessoas.map((p) => (
                          <span key={p} className="chip capitalize">
                            {p}
                          </span>
                        ))}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ),
        )}
      </section>
    </div>
  );
}
