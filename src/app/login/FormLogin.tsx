"use client";

import { useActionState, useState } from "react";
import { entrar, entrarPorLink, type EstadoLogin } from "../acoes";

export function FormLogin({ porEmail, volta, erroInicial }: { porEmail: boolean; volta: string; erroInicial?: string }) {
  const [modo, setModo] = useState<"senha" | "link">("senha");
  const [estSenha, acaoSenha, carregandoSenha] = useActionState<EstadoLogin, FormData>(entrar, erroInicial ? { erro: erroInicial } : {});
  const [estLink, acaoLink, carregandoLink] = useActionState<EstadoLogin, FormData>(entrarPorLink, {});

  // Transição: ainda sem Supabase Auth — só a senha única.
  if (!porEmail) {
    return (
      <form action={acaoSenha} className="space-y-3">
        <input type="hidden" name="volta" value={volta} />
        <label className="block text-xs text-suave">
          Senha
          <input type="password" name="senha" autoFocus required autoComplete="current-password" className="campo mt-1" />
        </label>
        {estSenha.erro && <p className="text-sm text-red-400">{estSenha.erro}</p>}
        <button className="botao w-full py-2.5" disabled={carregandoSenha}>
          {carregandoSenha ? "Entrando…" : "Entrar"}
        </button>
      </form>
    );
  }

  const aba = (m: "senha" | "link", rotulo: string) => (
    <button
      type="button"
      onClick={() => setModo(m)}
      className={`flex-1 rounded-lg py-1.5 text-sm transition ${modo === m ? "bg-fundo text-texto shadow" : "text-suave hover:text-texto"}`}
    >
      {rotulo}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex gap-1 rounded-xl border border-borda bg-fundo/40 p-1">
        {aba("senha", "🔑 Senha")}
        {aba("link", "✉️ Link por e-mail")}
      </div>

      {modo === "senha" ? (
        <form action={acaoSenha} className="space-y-3">
          <input type="hidden" name="volta" value={volta} />
          <label className="block text-xs text-suave">
            E-mail
            <input type="email" name="email" autoFocus required autoComplete="email" className="campo mt-1" />
          </label>
          <label className="block text-xs text-suave">
            Senha
            <input type="password" name="senha" required autoComplete="current-password" className="campo mt-1" />
          </label>
          {estSenha.erro && <p className="text-sm text-red-400">{estSenha.erro}</p>}
          <button className="botao w-full py-2.5" disabled={carregandoSenha}>
            {carregandoSenha ? "Entrando…" : "Entrar"}
          </button>
          <button type="button" onClick={() => setModo("link")} className="w-full text-center text-xs text-suave hover:text-destaque">
            Esqueci a senha — me manda um link
          </button>
        </form>
      ) : (
        <form action={acaoLink} className="space-y-3">
          <input type="hidden" name="volta" value={volta} />
          <label className="block text-xs text-suave">
            E-mail
            <input type="email" name="email" autoFocus required autoComplete="email" className="campo mt-1" />
          </label>
          {estLink.erro && <p className="text-sm text-red-400">{estLink.erro}</p>}
          {estLink.aviso ? (
            <p className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm text-emerald-200">📬 {estLink.aviso}</p>
          ) : (
            <p className="text-xs text-suave">Você recebe um link para entrar sem senha.</p>
          )}
          <button className="botao w-full py-2.5" disabled={carregandoLink}>
            {carregandoLink ? "Enviando…" : estLink.aviso ? "Mandar de novo" : "Mandar link"}
          </button>
        </form>
      )}
    </div>
  );
}
