import { criarHabitoAcao, marcarHabitoAcao } from "@/app/acoes";
import type { HabitoResumo } from "@/lib/vida";

/** Seção de hábitos (server component): marcar hoje, sequência e últimos 14 dias. */
export function Habitos({ habitos }: { habitos: HabitoResumo[] }) {
  const bons = habitos.filter((h) => h.tipo === "bom");
  const ruins = habitos.filter((h) => h.tipo === "ruim");

  const Linha = ({ h }: { h: HabitoResumo }) => {
    const ultimos = Object.entries(h.dias).slice(-14);
    const ruim = h.tipo === "ruim";
    return (
      <li className="flex items-center gap-3 py-2">
        <form action={marcarHabitoAcao}>
          <input type="hidden" name="id" value={h.id} />
          {h.hoje && !ruim && <input type="hidden" name="desfazer" value="1" />}
          <button
            title={ruim ? "Aconteceu hoje (+1)" : h.hoje ? "Desmarcar" : "Feito hoje"}
            className={`flex h-9 w-9 items-center justify-center rounded-xl border text-sm transition ${
              ruim
                ? "border-red-400/40 text-red-300 hover:bg-red-400/10"
                : h.hoje
                  ? "border-emerald-400 bg-emerald-400/20 text-emerald-300"
                  : "border-borda hover:border-emerald-400/60"
            }`}
          >
            {ruim ? "+1" : h.hoje ? "✓" : ""}
          </button>
        </form>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate text-sm">{h.nome}</span>
            {ruim ? (
              <span className="text-xs text-suave">
                {h.sequencia} dia(s) sem · {h.semana}x na semana
              </span>
            ) : (
              <span className="text-xs text-suave">
                {h.sequencia > 0 && <span className="text-orange-300">🔥 {h.sequencia} </span>}
                {h.semana}/{h.por_semana} na semana
              </span>
            )}
          </div>
          <div className="mt-1 flex gap-[3px]">
            {ultimos.map(([dia, v]) => (
              <span
                key={dia}
                title={`${dia.slice(8)}/${dia.slice(5, 7)}${v ? ` · ${v}x` : ""}`}
                className={`h-2.5 w-2.5 rounded-sm ${v ? (ruim ? "bg-red-400/70" : "bg-emerald-400/80") : "bg-borda"}`}
              />
            ))}
          </div>
        </div>
      </li>
    );
  };

  return (
    <section className="rounded-xl border border-borda bg-painel/40 p-4">
      <h2 className="font-medium">🔁 Hábitos</h2>
      <p className="mb-2 text-xs text-suave">
        Marque os bons quando fizer. Os ruins, registre quando acontecer (de preferência pela IA, com o gatilho) — é assim que os padrões aparecem.
      </p>
      {habitos.length === 0 && (
        <p className="mb-3 text-sm text-suave">Comece com 1 a 3 pequenos. Ex.: “Exercício 30 min”, “Estudar 25 min”, e um pra observar: “Procrastinei”.</p>
      )}
      {bons.length > 0 && <ul className="divide-y divide-borda/60">{bons.map((h) => <Linha key={h.id} h={h} />)}</ul>}
      {ruins.length > 0 && (
        <>
          <h3 className="mt-3 text-xs font-medium uppercase tracking-wide text-suave">Pra reduzir</h3>
          <ul className="divide-y divide-borda/60">{ruins.map((h) => <Linha key={h.id} h={h} />)}</ul>
        </>
      )}
      <details className="mt-3">
        <summary className="cursor-pointer text-sm text-suave">+ Novo hábito</summary>
        <form action={criarHabitoAcao} className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
          <input name="nome" required placeholder="Ex.: Exercício 30 min" className="campo" />
          <select name="tipo" className="campo">
            <option value="bom">cultivar</option>
            <option value="ruim">reduzir</option>
          </select>
          <select name="por_semana" defaultValue="7" className="campo" title="Vezes por semana">
            {[7, 6, 5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n}x/sem
              </option>
            ))}
          </select>
          <button className="botao">Criar</button>
        </form>
      </details>
    </section>
  );
}
