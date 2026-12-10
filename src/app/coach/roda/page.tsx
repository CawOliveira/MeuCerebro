import Link from "next/link";
import { salvarRodaAcao } from "@/app/acoes";
import { historicoRoda } from "@/lib/coach";
import { AREAS_RODA, ROTULO_AREA } from "@/lib/tecnicas";

export const dynamic = "force-dynamic";

export default async function NovaRoda() {
  const [anterior] = await historicoRoda(1);
  return (
    <div className="space-y-5">
      <div>
        <Link href="/coach" className="text-xs text-suave hover:text-texto">
          ← Coach
        </Link>
        <h1 className="mt-1 text-lg font-semibold">☸️ Roda da vida</h1>
        <p className="text-sm text-suave">De 0 a 10, quão satisfeito você está hoje com cada área? Sem julgar — é só uma foto do momento.</p>
      </div>

      <form action={salvarRodaAcao} className="space-y-4">
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {AREAS_RODA.map((a) => (
            <label key={a} className="block">
              <div className="flex items-baseline justify-between text-sm">
                <span>{ROTULO_AREA[a]}</span>
                {anterior?.notas[a] != null && <span className="text-xs text-suave">antes: {anterior.notas[a]}</span>}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <input type="range" name={a} min={0} max={10} step={1} defaultValue={anterior?.notas[a] ?? 5} className="w-full accent-[#f2b84b]" />
              </div>
              <div className="flex justify-between text-[10px] text-suave">
                <span>0</span>
                <span>5</span>
                <span>10</span>
              </div>
            </label>
          ))}
        </div>

        <label className="block text-sm">
          Qual área, se melhorasse, puxaria as outras junto?
          <select name="foco" className="campo mt-1">
            <option value="">— escolher depois —</option>
            {AREAS_RODA.map((a) => (
              <option key={a} value={a}>
                {ROTULO_AREA[a]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          O que você percebe olhando pra isso? Qual o menor passo nesta semana?
          <textarea name="reflexao" rows={4} className="campo mt-1" />
        </label>
        <button className="botao">Salvar avaliação</button>
        <p className="text-xs text-suave">Dica: fazer com a IA rende mais — ela conduz as perguntas e transforma o foco em meta.</p>
      </form>
    </div>
  );
}
