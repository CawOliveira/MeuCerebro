"use client";

import { useActionState, useEffect, useRef } from "react";
import { capturar } from "@/app/acoes";
import { TIPOS, TIPO_INFO } from "@/lib/tipos";

/** Caixa de captura rápida: escreve e pronto. Ctrl/Cmd+Enter salva. */
export function Captura() {
  const [estado, acao, pendente] = useActionState(capturar, {});
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado.ok) form.current?.reset();
  }, [estado]);

  return (
    <form ref={form} action={acao} className="rounded-xl border border-borda bg-painel p-3">
      <textarea
        name="conteudo"
        rows={3}
        autoFocus
        placeholder="O que está na sua cabeça? Uma ideia, algo que aprendeu, um fato sobre você…"
        className="w-full resize-y bg-transparent p-1 outline-none placeholder:text-suave/70"
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) form.current?.requestSubmit();
        }}
      />
      <div className="mt-2 flex items-center gap-2">
        <select name="tipo" defaultValue="inbox" className="campo w-auto py-1.5 text-sm">
          {TIPOS.map((t) => (
            <option key={t} value={t}>
              {TIPO_INFO[t].emoji} {TIPO_INFO[t].rotulo}
            </option>
          ))}
        </select>
        <span className="text-xs text-suave">
          {estado.erro ? <span className="text-red-400">{estado.erro}</span> : estado.ok ? "Guardado ✓" : "Ctrl+Enter salva"}
        </span>
        <button className="botao ml-auto py-1.5" disabled={pendente}>
          {pendente ? "Salvando…" : "Guardar"}
        </button>
      </div>
    </form>
  );
}
