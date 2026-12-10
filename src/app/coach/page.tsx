import Link from "next/link";
import { checkinAcao, decidirIdeiaAcao } from "@/app/acoes";
import { Habitos } from "@/components/Habitos";
import { RodaDaVida } from "@/components/RodaDaVida";
import { gerarInsights } from "@/lib/insights";
import { listarHabitos } from "@/lib/vida";
import { checkinDeHoje, historicoCheckins, historicoRoda, ideiasParaDecidir, listarMetas, resumoCheckins } from "@/lib/coach";
import { ROTULO_AREA, ROTULO_CATEGORIA, TECNICAS, type AreaRoda } from "@/lib/tecnicas";

export const dynamic = "force-dynamic";

const ROSTOS = ["😞", "😕", "😐", "🙂", "😄"];
const PILHAS = ["🪫", "😮‍💨", "🔋", "⚡", "🚀"];

function Escala({ nome, icones, valor }: { nome: string; icones: string[]; valor?: number | null }) {
  return (
    <div className="flex gap-1.5">
      {icones.map((ic, i) => (
        <label key={i} className="cursor-pointer">
          <input type="radio" name={nome} value={i + 1} defaultChecked={valor === i + 1} required className="peer sr-only" />
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-borda text-xl transition peer-checked:border-destaque peer-checked:bg-destaque/15 hover:border-suave">
            {ic}
          </span>
        </label>
      ))}
    </div>
  );
}

/** Linha do humor/energia nos últimos 30 dias. */
function Tendencia({ pontos }: { pontos: { dia: number; humor: number | null; energia: number | null }[] }) {
  if (pontos.length < 2) return null;
  const w = 300;
  const h = 70;
  const x = (d: number) => (d / 29) * (w - 10) + 5;
  const y = (v: number) => h - 8 - ((v - 1) / 4) * (h - 16);
  const linha = (k: "humor" | "energia") =>
    pontos
      .filter((p) => p[k] != null)
      .map((p) => `${x(p.dia)},${y(p[k]!)}`)
      .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" aria-label="Humor e energia nos últimos 30 dias">
      <polyline points={linha("humor")} fill="none" stroke="#f2b84b" strokeWidth={2} strokeLinejoin="round" />
      <polyline points={linha("energia")} fill="none" stroke="#38bdf8" strokeWidth={2} strokeLinejoin="round" strokeDasharray="4 3" />
    </svg>
  );
}

export default async function Coach() {
  const [hoje, hist, metas, ideias, rodas, habitos] = await Promise.all([
    checkinDeHoje(),
    historicoCheckins(30),
    listarMetas(),
    ideiasParaDecidir(5),
    historicoRoda(2),
    listarHabitos(),
  ]);
  const percebi = await gerarInsights({ limite: 5 }).catch(() => ({ observacoes: [], total: 0 }));
  const r = resumoCheckins(hist.slice(-7));
  const agora = Date.now();
  const pontos = hist.map((c) => ({ dia: 29 - Math.floor((agora - new Date(c.criado_em).getTime()) / 864e5), humor: c.humor, energia: c.energia }));
  const [rodaAtual, rodaAnterior] = rodas;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold">🧭 Coach</h1>
        <p className="text-sm text-suave">Metas, hábitos, como você está e as técnicas pra pensar melhor.</p>
      </div>

      {/* Check-in */}
      <section className="rounded-xl border border-borda bg-painel/40 p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="font-medium">🌡️ Como você está hoje?</h2>
          {r.dias > 0 && (
            <span className="text-xs text-suave">
              7 dias: humor {r.humor} · energia {r.energia}
            </span>
          )}
        </div>
        <form action={checkinAcao} className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div>
              <div className="mb-1 text-xs text-suave">Humor</div>
              <Escala nome="humor" icones={ROSTOS} valor={hoje?.humor} />
            </div>
            <div>
              <div className="mb-1 text-xs text-suave">Energia</div>
              <Escala nome="energia" icones={PILHAS} valor={hoje?.energia} />
            </div>
          </div>
          <div className="flex gap-2">
            <input name="nota" placeholder={hoje ? "Acrescentar algo sobre o dia…" : "Uma frase sobre o dia (opcional)"} className="campo flex-1" />
            <button className="botao">{hoje ? "Atualizar" : "Salvar"}</button>
          </div>
          {hoje && <p className="text-xs text-emerald-300">✓ Check-in de hoje feito</p>}
        </form>
        {pontos.length > 1 && (
          <div className="mt-4">
            <Tendencia pontos={pontos} />
            <div className="flex gap-4 text-[11px] text-suave">
              <span className="text-[#f2b84b]">— humor</span>
              <span className="text-sky-400">- - energia</span>
              <span className="ml-auto">últimos 30 dias</span>
            </div>
          </div>
        )}
      </section>

      {percebi.observacoes.length > 0 && (
        <section className="rounded-xl border border-sky-400/30 bg-sky-400/5 p-4">
          <h2 className="mb-1 font-medium">🔍 O cérebro percebeu</h2>
          <p className="mb-2 text-xs text-suave">Calculado dos seus dados. Pergunte à IA “o que você percebeu sobre mim?” para conversar sobre isso.</p>
          <ul className="space-y-2 text-sm">
            {percebi.observacoes.map((o, i) => (
              <li key={i} className="leading-relaxed text-texto/85">
                • {o.texto.replace(/\*\*/g, "").replace(/ — extraia fatos[^:]*:/, ":").replace(/ Se for a mesma coisa.*$/, "")}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Habitos habitos={habitos} />

      {/* Metas */}
      <section className="rounded-xl border border-borda bg-painel/40 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">🎯 Metas</h2>
          <Link href="/novo?tipo=meta" className="botao-sec py-1 text-sm">
            + Meta
          </Link>
        </div>
        {metas.length === 0 ? (
          <p className="text-sm text-suave">
            Nenhuma meta ainda. Crie aqui ou diga para a IA: <i>“me ajuda a definir minhas metas do trimestre”</i>.
          </p>
        ) : (
          <ul className="space-y-3">
            {metas.map((m) => (
              <li key={m.id}>
                <Link href={`/itens/${m.id}`} className="block rounded-lg p-2 hover:bg-painel">
                  <div className="flex items-baseline gap-2">
                    <span className="font-medium">{m.titulo}</span>
                    {m.status === "pausada" && <span className="chip">pausada</span>}
                    <span className="ml-auto text-xs text-suave">{m.progresso ?? 0}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-borda">
                    <div className="h-full rounded-full bg-destaque" style={{ width: `${m.progresso ?? 0}%` }} />
                  </div>
                  <div className="mt-1 text-xs text-suave">
                    {[
                      m.vinculados.projetos && `${m.vinculados.projetos} projeto(s)`,
                      m.vinculados.tarefas && `${m.vinculados.tarefasFeitas}/${m.vinculados.tarefas} tarefas`,
                      m.vinculados.habitos.length && `🔁 ${m.vinculados.habitos.join(", ")}`,
                      m.data && `prazo ${new Date(m.data).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "nada vinculado ainda"}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Roda da vida */}
      <section className="rounded-xl border border-borda bg-painel/40 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">☸️ Roda da vida</h2>
          <Link href="/coach/roda" className="botao-sec py-1 text-sm">
            {rodaAtual ? "Nova avaliação" : "Fazer a primeira"}
          </Link>
        </div>
        {rodaAtual ? (
          <>
            <RodaDaVida atual={rodaAtual.notas} anterior={rodaAnterior?.notas} />
            <p className="mt-2 text-center text-xs text-suave">
              {new Date(rodaAtual.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
              {rodaAnterior && ` · tracejado: ${new Date(rodaAnterior.criado_em).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}`}
              {rodaAtual.foco && ` · foco: ${ROTULO_AREA[rodaAtual.foco as AreaRoda] ?? rodaAtual.foco}`}
            </p>
            {rodaAtual.reflexao && <p className="mt-2 text-sm text-texto/80">{rodaAtual.reflexao}</p>}
          </>
        ) : (
          <p className="text-sm text-suave">
            Dê nota de 0 a 10 para 12 áreas da vida e veja onde focar. Faça aqui ou com a IA: <i>“bora fazer a roda da vida”</i> — ela conduz e
            te ajuda a escolher o foco. Refaça todo mês para ver a evolução.
          </p>
        )}
      </section>

      {/* Incubadora */}
      <section className="rounded-xl border border-borda bg-painel/40 p-4">
        <h2 className="mb-1 font-medium">💡 Ideias esperando sua decisão</h2>
        <p className="mb-3 text-xs text-suave">Ideias novas voltam aqui depois de 14 dias, pra você decidir com a cabeça fria.</p>
        {ideias.length === 0 ? (
          <p className="text-sm text-suave">Nenhuma por enquanto.</p>
        ) : (
          <ul className="space-y-3">
            {ideias.map((i) => (
              <li key={i.id} className="rounded-lg border border-borda p-3">
                <Link href={`/itens/${i.id}`} className="font-medium hover:text-destaque">
                  {i.titulo ?? i.conteudo.slice(0, 80)}
                </Link>
                <p className="mt-1 line-clamp-2 text-sm text-texto/70">{i.conteudo}</p>
                <form action={decidirIdeiaAcao} className="mt-2 flex flex-wrap gap-1.5">
                  <input type="hidden" name="id" value={i.id} />
                  {[
                    ["desenvolver", "🔨 Desenvolver"],
                    ["virar_projeto", "🚀 Virar projeto"],
                    ["manter", "🤔 Ainda pensando"],
                    ["pausar", "⏸️ Pausar"],
                    ["descartar", "🗑️ Descartar"],
                  ].map(([v, r]) => (
                    <button key={v} name="decisao" value={v} className="chip hover:border-destaque">
                      {r}
                    </button>
                  ))}
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Revisão semanal + técnicas */}
      <section className="rounded-xl border border-destaque/30 bg-destaque/5 p-4 text-sm">
        <h2 className="mb-2 font-medium">🗓️ Revisão semanal</h2>
        <p className="text-texto/85">
          No domingo, diga para a IA: <b>“bora revisar a semana”</b>. Ela junta o que você fez, o que travou, suas metas, como você esteve e as
          ideias pendentes — e fecha com as 3 prioridades da próxima semana.
        </p>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-medium">🧠 Técnicas</h2>
          <p className="text-sm text-suave">Peça para a IA conduzir, ex.: “vamos fazer um registro de pensamentos sobre…”. Não substitui sua terapia.</p>
        </div>
        {Object.entries(ROTULO_CATEGORIA).map(([cat, rot]) => {
          const ts = TECNICAS.filter((t) => t.categoria === cat);
          if (!ts.length) return null;
          return (
            <div key={cat}>
              <h3 className="mb-1 text-xs font-medium uppercase tracking-wide text-suave">{rot}</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {ts.map((t) => (
                  <details key={t.id} className="rounded-lg border border-borda bg-painel/40 p-3">
                    <summary className="cursor-pointer text-sm font-medium">{t.nome}</summary>
                    <p className="mt-2 text-xs text-suave">{t.quando}</p>
                    <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-texto/80">{t.roteiro}</pre>
                  </details>
                ))}
              </div>
            </div>
          );
        })}
        <p className="text-xs text-suave">
          Se em algum momento estiver muito pesado, fale com alguém de confiança ou com o CVV — ligue 188 (24h, gratuito) ou cvv.org.br.
        </p>
      </section>
    </div>
  );
}
