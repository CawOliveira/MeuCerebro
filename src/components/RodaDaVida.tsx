import { AREAS_RODA, ROTULO_AREA, type AreaRoda } from "@/lib/tecnicas";

type Notas = Partial<Record<AreaRoda, number>>;

/** Gráfico radar da roda da vida (SVG puro, renderiza no servidor). */
export function RodaDaVida({ atual, anterior }: { atual: Notas; anterior?: Notas }) {
  const n = AREAS_RODA.length;
  const c = 160;
  const R = 110;
  const pt = (i: number, v: number) => {
    const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [c + Math.cos(ang) * (R * v) / 10, c + Math.sin(ang) * (R * v) / 10] as const;
  };
  const poligono = (notas: Notas) => AREAS_RODA.map((a, i) => pt(i, notas[a] ?? 0).join(",")).join(" ");

  return (
    <svg viewBox="0 0 320 320" className="mx-auto w-full max-w-sm" role="img" aria-label="Roda da vida">
      {[2, 4, 6, 8, 10].map((v) => (
        <polygon key={v} points={AREAS_RODA.map((_, i) => pt(i, v).join(",")).join(" ")} fill="none" stroke="currentColor" strokeOpacity={v === 10 ? 0.25 : 0.1} />
      ))}
      {AREAS_RODA.map((_, i) => {
        const [x, y] = pt(i, 10);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="currentColor" strokeOpacity={0.08} />;
      })}
      {anterior && <polygon points={poligono(anterior)} fill="#94a3b8" fillOpacity={0.08} stroke="#94a3b8" strokeOpacity={0.6} strokeDasharray="4 3" />}
      <polygon points={poligono(atual)} fill="#f2b84b" fillOpacity={0.22} stroke="#f2b84b" strokeWidth={2} />
      {AREAS_RODA.map((a, i) => {
        const v = atual[a];
        if (v == null) return null;
        const [x, y] = pt(i, v);
        return <circle key={a} cx={x} cy={y} r={3} fill="#f2b84b" />;
      })}
      {AREAS_RODA.map((a, i) => {
        const [x, y] = pt(i, 12.3);
        const rot = ROTULO_AREA[a].split(" ")[0];
        return (
          <text key={a} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="currentColor" fillOpacity={0.7}>
            {rot} {atual[a] ?? "–"}
          </text>
        );
      })}
    </svg>
  );
}
