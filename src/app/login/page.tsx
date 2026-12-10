import { loginSupabase } from "@/lib/sessao";
import { FormLogin } from "./FormLogin";

export const dynamic = "force-dynamic";

/** Constelação de "neurônios" ao fundo (decorativa, determinística). */
function Neuronios() {
  const pts = Array.from({ length: 34 }, (_, i) => {
    const a = Math.sin(i * 12.9898) * 43758.5453;
    const b = Math.sin(i * 78.233) * 12543.123;
    return { x: (a - Math.floor(a)) * 100, y: (b - Math.floor(b)) * 100, r: 0.25 + ((i * 7) % 5) * 0.12 };
  });
  const linhas: [number, number][] = [];
  pts.forEach((p, i) =>
    pts.forEach((q, j) => {
      if (j > i && Math.hypot(p.x - q.x, p.y - q.y) < 17) linhas.push([i, j]);
    }),
  );
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full opacity-60" aria-hidden>
      {linhas.map(([i, j]) => (
        <line key={`${i}-${j}`} x1={pts[i].x} y1={pts[i].y} x2={pts[j].x} y2={pts[j].y} stroke="currentColor" strokeWidth={0.08} className="text-destaque/30" />
      ))}
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={p.r} className="animate-pulse fill-destaque/70" style={{ animationDelay: `${(i % 7) * 0.4}s`, animationDuration: `${2.5 + (i % 4)}s` }} />
      ))}
    </svg>
  );
}

export default async function Login({ searchParams }: { searchParams: Promise<{ volta?: string; erro?: string }> }) {
  const { volta, erro } = await searchParams;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-fundo px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(242,184,75,0.10),transparent_60%)]" />
      <Neuronios />

      <div className="relative w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-destaque/30 bg-destaque/10 text-4xl shadow-[0_0_40px_-8px_rgba(242,184,75,0.5)]">
            🧠
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">Cérebro</h1>
          <p className="mt-1 text-sm text-suave">Seu segundo cérebro, conectado às suas IAs.</p>
        </div>

        <div className="rounded-2xl border border-borda bg-painel/80 p-6 shadow-2xl shadow-black/50 backdrop-blur">
          <FormLogin porEmail={loginSupabase()} volta={volta ?? ""} erroInicial={erro} />
        </div>

        <p className="mt-6 text-center text-xs text-suave/70">Acesso privado · seus dados ficam no seu banco</p>
      </div>
    </div>
  );
}
