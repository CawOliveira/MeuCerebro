"use client";

import { useState, useTransition } from "react";
import { gerarVetores } from "@/app/acoes";

export function BotaoVetores({ desativado }: { desativado: boolean }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        disabled={desativado || pendente}
        onClick={() => iniciar(async () => setMsg((await gerarVetores()).msg))}
        className="botao disabled:opacity-50"
      >
        {pendente ? "Gerando…" : "Gerar vetores agora"}
      </button>
      {msg && <span className="text-sm text-suave">{msg}</span>}
    </div>
  );
}
