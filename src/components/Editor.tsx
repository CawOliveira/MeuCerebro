"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { salvarItem } from "@/app/acoes";
import { paraInput } from "@/lib/datas";
import { PRIORIDADES, TIPOS, TIPOS_PRIVADOS, TIPO_INFO, type Item, type Tipo } from "@/lib/tipos";

export type ProjetoOpcao = { id: string; titulo: string | null };

const ROTULO_TITULO: Partial<Record<Tipo, string>> = {
  tarefa: "O que fazer?",
  evento: "Nome do evento",
  memorizar: "O que decorar (pergunta ou termo)",
  projeto: "Nome do projeto ou curso",
  meta: "O que você quer conquistar?",
  checkin: "Check-in de hoje",
  pessoa: "Nome",
  modelo: "Para quê (ex.: resposta de orçamento para cliente novo)",
  conteudo: "Ideia / título do post ou vídeo",
  licao: "A regra prática (ex.: sempre pedir sinal de 30%)",
  info: "O quê (ex.: garantia da geladeira)",
};
const ROTULO_CONTEUDO: Partial<Record<Tipo, string>> = {
  memorizar: "Resposta / explicação…",
  tarefa: "Detalhes (opcional)…",
  evento: "Como foi / o que vai ter…",
  projeto: "Sobre o projeto/curso: objetivo, link, carga horária…",
  meta: "Por que isso importa pra você? Como vai saber que conseguiu?",
  checkin: "Uma frase sobre o dia…",
  pessoa: "Quem é, do que gosta, ideias de presente, assuntos importantes, combinados…",
  modelo: "O texto da mensagem/proposta…",
  conteudo: "Roteiro, gancho, pontos principais…",
  licao: "O que funcionou, o que não funcionou, o que fazer diferente…",
  info: "Detalhes (nunca senhas — use um gerenciador de senhas)",
};

export function Editor({
  item,
  projetos = [],
  metas = [],
  inicial,
}: {
  item?: Item;
  projetos?: ProjetoOpcao[];
  metas?: ProjetoOpcao[];
  inicial?: { tipo?: Tipo; projeto_id?: string; meta_id?: string };
}) {
  const [tipo, setTipo] = useState<Tipo>(item?.tipo ?? inicial?.tipo ?? "nota");
  const [conteudo, setConteudo] = useState(item?.conteudo ?? "");
  const [preview, setPreview] = useState(false);
  const statusOpcoes = TIPO_INFO[tipo].status;
  const temData = ["tarefa", "evento", "meta", "pessoa", "conteudo"].includes(tipo);
  const rotuloData = { evento: "Data e hora", pessoa: "Aniversário (ano desconhecido: use 1900)", conteudo: "Publicar em" }[tipo as string] ?? "Prazo";

  return (
    <form action={salvarItem} className="space-y-3">
      {item && <input type="hidden" name="id" value={item.id} />}
      <input
        name="titulo"
        defaultValue={item?.titulo ?? ""}
        placeholder={ROTULO_TITULO[tipo] ?? "Título"}
        required={["tarefa", "evento", "projeto", "meta"].includes(tipo)}
        className="campo text-lg font-medium"
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)} className="campo">
          {TIPOS.map((t) => (
            <option key={t} value={t}>
              {TIPO_INFO[t].emoji} {TIPO_INFO[t].rotulo}
            </option>
          ))}
        </select>
        {statusOpcoes ? (
          <select key={tipo} name="status" defaultValue={item?.tipo === tipo ? (item?.status ?? statusOpcoes[0]) : statusOpcoes[0]} className="campo">
            {statusOpcoes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : (
          <input type="hidden" name="status" value="" />
        )}
        <input name="tags" defaultValue={item?.tags.join(", ") ?? ""} placeholder="tags, separadas, por vírgula" className="campo" />
      </div>

      {temData && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-suave">
            {rotuloData}
            <input
              key={tipo}
              type={tipo === "evento" ? "datetime-local" : "date"}
              name="data"
              defaultValue={paraInput(item?.data ?? null, tipo === "evento")}
              className="campo mt-1"
            />
          </label>
          {tipo === "meta" && (
            <label className="text-xs text-suave">
              Progresso (%)
              <input type="number" name="progresso" min={0} max={100} step={5} defaultValue={item?.progresso ?? 0} className="campo mt-1" />
            </label>
          )}
          {tipo === "tarefa" && (
            <label className="text-xs text-suave">
              Prioridade
              <select name="prioridade" defaultValue={item?.prioridade ?? ""} className="campo mt-1">
                <option value="">—</option>
                {PRIORIDADES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {tipo === "checkin" && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["humor", "energia"] as const).map((k) => (
            <label key={k} className="text-xs capitalize text-suave">
              {k} (1–5)
              <input type="number" name={k} min={1} max={5} defaultValue={item?.[k] ?? 3} className="campo mt-1" />
            </label>
          ))}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {tipo !== "meta" && (
          <label className="text-xs text-suave">
            Serve à meta
            <select name="meta_id" defaultValue={item?.meta_id ?? inicial?.meta_id ?? ""} className="campo mt-1">
              <option value="">— nenhuma —</option>
              {metas.map((m) => (
                <option key={m.id} value={m.id}>
                  🎯 {m.titulo ?? "(sem título)"}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs text-suave">
          Pessoas envolvidas
          <input name="pessoas" defaultValue={item?.pessoas?.join(", ") ?? ""} placeholder="Ana, mãe…" className="campo mt-1 capitalize" />
        </label>
        {tipo !== "projeto" && tipo !== "meta" && (
          <label className="text-xs text-suave">
            Projeto / curso
            <select name="projeto_id" defaultValue={item?.projeto_id ?? inicial?.projeto_id ?? ""} className="campo mt-1">
              <option value="">— nenhum —</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.titulo ?? "(sem título)"}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="rounded-xl border border-borda bg-painel">
        <div className="flex gap-1 border-b border-borda p-1.5 text-sm">
          <button type="button" onClick={() => setPreview(false)} className={`rounded-md px-3 py-1 ${!preview ? "bg-fundo" : "text-suave"}`}>
            Escrever
          </button>
          <button type="button" onClick={() => setPreview(true)} className={`rounded-md px-3 py-1 ${preview ? "bg-fundo" : "text-suave"}`}>
            Visualizar
          </button>
          <span className="ml-auto self-center pr-2 text-xs text-suave">Markdown</span>
        </div>
        <textarea
          name="conteudo"
          value={conteudo}
          onChange={(e) => setConteudo(e.target.value)}
          required={!["tarefa", "evento", "meta", "checkin"].includes(tipo)}
          rows={temData ? 6 : 16}
          placeholder={ROTULO_CONTEUDO[tipo] ?? "Escreva à vontade…"}
          className={`w-full resize-y bg-transparent p-4 font-mono text-sm leading-relaxed outline-none ${preview ? "hidden" : ""}`}
        />
        {preview && (
          <div className="prose prose-invert min-h-64 max-w-none p-4 prose-a:text-destaque">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{conteudo || "_nada ainda_"}</ReactMarkdown>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <input name="fonte" defaultValue={item?.fonte ?? ""} placeholder="Fonte (link, aula, livro, vídeo…) — opcional" className="campo" />
        <div className="flex flex-col gap-1">
          <label className="flex items-center gap-2 text-sm text-suave">
            <input type="checkbox" name="fixado" defaultChecked={item?.fixado} className="accent-destaque" />
            📌 Fixar (memória central)
          </label>
          <label className="flex items-center gap-2 text-sm text-suave" title="Não aparece no Mapa em modo apresentação">
            <input
              key={tipo}
              type="checkbox"
              name="privado"
              defaultChecked={item?.privado ?? TIPOS_PRIVADOS.includes(tipo)}
              className="accent-destaque"
            />
            🔒 Privado
          </label>
        </div>
      </div>

      <button className="botao">Salvar</button>
    </form>
  );
}
