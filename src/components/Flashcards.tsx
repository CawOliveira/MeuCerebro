"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { responderCardAcao } from "@/app/acoes";
import { Markdown } from "./Markdown";

type Card = { id: string; titulo: string | null; conteudo: string; nivel: number; proxima_revisao: string | null; fonte: string | null };
type Resposta = "errei" | "dificil" | "acertei" | "facil";

const BOTOES: { r: Resposta; rotulo: string; dica: string; cls: string }[] = [
  { r: "errei", rotulo: "Errei", dica: "volta já", cls: "border-red-400/50 text-red-300 hover:bg-red-400/10" },
  { r: "dificil", rotulo: "Difícil", dica: "lembrei com esforço", cls: "border-amber-400/50 text-amber-300 hover:bg-amber-400/10" },
  { r: "acertei", rotulo: "Acertei", dica: "lembrei", cls: "border-emerald-400/50 text-emerald-300 hover:bg-emerald-400/10" },
  { r: "facil", rotulo: "Fácil", dica: "na hora", cls: "border-sky-400/50 text-sky-300 hover:bg-sky-400/10" },
];

export function Flashcards({ cards: iniciais }: { cards: Card[] }) {
  const [fila, setFila] = useState(iniciais);
  const [virado, setVirado] = useState(false);
  const [feitos, setFeitos] = useState({ total: 0, certos: 0 });
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const card = fila[0];

  const responder = useCallback(
    (r: Resposta) => {
      if (!card || !virado || pendente) return;
      iniciar(async () => {
        const { dias } = await responderCardAcao(card.id, r);
        setFeitos((f) => ({ total: f.total + 1, certos: f.certos + (r === "errei" ? 0 : 1) }));
        // errou → volta ao fim da fila nesta mesma sessão
        setFila((q) => (r === "errei" ? [...q.slice(1), { ...q[0], nivel: 0 }] : q.slice(1)));
        setAviso(r === "errei" ? "Volta daqui a pouco" : dias === 1 ? "Volta amanhã" : `Volta em ${dias} dias`);
        setVirado(false);
      });
    },
    [card, virado, pendente],
  );

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setVirado(true);
      }
      const i = ["1", "2", "3", "4"].indexOf(e.key);
      if (i >= 0) responder(BOTOES[i].r);
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [responder]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 1400);
    return () => clearTimeout(t);
  }, [aviso]);

  if (!card) {
    return (
      <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/5 p-8 text-center">
        <div className="text-4xl">🎉</div>
        <h2 className="mt-2 text-lg font-semibold">Tudo em dia!</h2>
        {feitos.total > 0 && (
          <p className="mt-1 text-sm text-suave">
            {feitos.total} respostas · {Math.round((feitos.certos / feitos.total) * 100)}% de acerto
          </p>
        )}
        <p className="mt-3 text-sm text-suave">Os próximos cards aparecem aqui quando for a hora de revisar.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-suave">
        <span>
          {fila.length} restante(s) · {card.proxima_revisao ? `nível ${card.nivel}` : "novo"}
        </span>
        {aviso && <span className="text-destaque">{aviso}</span>}
        <Link href={`/itens/${card.id}`} className="hover:text-texto">
          editar card
        </Link>
      </div>

      <button
        type="button"
        onClick={() => setVirado(true)}
        className="block min-h-64 w-full rounded-2xl border border-borda bg-painel p-6 text-left transition hover:border-destaque/40"
      >
        <div className="text-xs uppercase tracking-wide text-suave">Pergunta</div>
        <div className="mt-2 text-xl font-medium">{card.titulo ?? "(sem pergunta — edite este card)"}</div>
        {virado ? (
          <div className="mt-6 border-t border-borda pt-4">
            <div className="text-xs uppercase tracking-wide text-suave">Resposta</div>
            <div className="mt-2 text-base">
              <Markdown>{card.conteudo}</Markdown>
            </div>
            {card.fonte && <div className="mt-3 text-xs text-suave">Fonte: {card.fonte}</div>}
          </div>
        ) : (
          <div className="mt-10 text-center text-sm text-suave">Tente lembrar… depois toque para ver a resposta (ou espaço)</div>
        )}
      </button>

      {virado && (
        <div className="grid grid-cols-4 gap-2">
          {BOTOES.map((b, i) => (
            <button key={b.r} disabled={pendente} onClick={() => responder(b.r)} className={`rounded-xl border px-2 py-3 text-sm ${b.cls} disabled:opacity-50`}>
              <div className="font-medium">{b.rotulo}</div>
              <div className="text-[11px] opacity-70">
                {b.dica} · {i + 1}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
