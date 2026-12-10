import "server-only";
import { z } from "zod";
import {
  agenda,
  arquivarItem,
  atualizarItem,
  buscarItens,
  concluirTarefa,
  contagens,
  criarItem,
  listarItens,
  listarPerfil,
  listarProjetos,
  materialDe,
  obterItem,
  obterPerfil,
  pendencias,
  resolverProjeto,
  revisarItem,
  salvarPerfil,
  versoesDoItem,
} from "../cerebro";
import { hojeBR } from "../datas";
import { ondeFicaDinheiro } from "../config";
import { gerarInsights } from "../insights";
import { lerLink } from "../leitor";
import {
  aniversarios,
  criarHabito,
  fichaPessoa,
  guardei,
  listarHabitos,
  ondeEsta,
  registrarHabito,
  resolverHabito,
  resumoDoDia,
} from "../vida";
import { AREAS_RODA, ROTULO_AREA, ROTULO_CATEGORIA, TECNICAS, obterTecnica, type AreaRoda } from "../tecnicas";
import {
  DECISOES_IDEIA,
  dadosDaSemana,
  decidirIdeia,
  historicoCheckins,
  historicoRoda,
  salvarRodaDaVida,
  ideiasParaDecidir,
  listarMetas,
  registrarCheckin,
  resolverMeta,
  resumoCheckins,
} from "../coach";
import { RESPOSTAS, cardsParaPraticar, responderCard, resumoMemorizacao } from "../memorizacao";
import { PRIORIDADES, TIPOS, type Item } from "../tipos";

// Tipo mínimo do servidor que usamos (evita acoplar à versão do SDK).
type Resultado = { content: { type: "text"; text: string }[]; isError?: boolean };
type Servidor = {
  registerTool: (
    nome: string,
    def: { title?: string; description: string; inputSchema: z.ZodType; annotations?: Record<string, boolean> },
    fn: (args: never) => Promise<Resultado>,
  ) => unknown;
};

const tipoSchema = z.enum(TIPOS);
const agenteSchema = z
  .string()
  .min(1)
  .describe('Seu nome/app, ex.: "claude-desktop", "claude-code", "chatgpt". Fica registrado como origem.');

const texto = (t: string): Resultado => ({ content: [{ type: "text", text: t }] });
const erro = (e: unknown): Resultado => ({
  content: [{ type: "text", text: `Erro: ${e instanceof Error ? e.message : String(e)}` }],
  isError: true,
});

const data = (iso: string) => iso.slice(0, 10);
const hojeExtenso = () =>
  new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long", year: "numeric" }) +
  ` (${hojeBR()})`;
const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

const dataSchema = z
  .string()
  .describe('Data "AAAA-MM-DD" ou data e hora "AAAA-MM-DDTHH:MM" (horário de Brasília). Calcule datas relativas ("sexta", "amanhã") a partir de hoje.');
const pessoasSchema = z.array(z.string()).describe('Pessoas envolvidas, pelo primeiro nome. Ex.: ["Ana"], ["mãe"].');
const metaSchema = z.string().describe('Meta à qual isto serve: nome (ex.: "Terminar o curso de inglês") ou id. Use `metas` para ver as existentes.');
const projetoSchema = z.string().describe('Projeto ou curso ao qual vincular: nome (ex.: "Curso de Python") ou id. Use `projetos` para ver os existentes.');

/** Formato compacto de um item para o agente ler. */
function fmt(i: Item, completo = false): string {
  const cab = [
    `[${i.tipo}]`,
    i.titulo ? `**${i.titulo}**` : null,
    i.status ? `(${i.status})` : null,
    i.data ? `📅 ${dataHora(i.data)}` : null,
    i.prioridade ? `prioridade ${i.prioridade}` : null,
    i.pessoas?.length ? `👤 ${i.pessoas.join(", ")}` : null,
    i.tags.length ? i.tags.map((t) => `#${t}`).join(" ") : null,
  ]
    .filter(Boolean)
    .join(" ");
  const meta = `id=${i.id} · ${data(i.atualizado_em)} · por ${i.origem}${i.confianca === "deduzido" ? " · DEDUZIDO" : ""}${
    i.revisao === "pendente" ? " · aguardando revisão" : ""
  }`;
  const corpo = completo || i.conteudo.length <= 600 ? i.conteudo : `${i.conteudo.slice(0, 600)}… (use \`ler\` para o resto)`;
  return `${cab}\n${meta}\n${corpo}`;
}

const lista = (itens: Item[], vazio: string) =>
  itens.length ? itens.map((i) => fmt(i)).join("\n\n---\n\n") : vazio;

function seguro<A>(fn: (a: A) => Promise<Resultado>) {
  return async (a: A) => {
    try {
      return await fn(a);
    } catch (e) {
      return erro(e);
    }
  };
}

export function registrarFerramentas(server: Servidor) {
  const reg = <S extends z.ZodType>(
    nome: string,
    def: { title: string; description: string; inputSchema: S; somenteLeitura?: boolean },
    fn: (a: z.infer<S>) => Promise<Resultado>,
  ) =>
    server.registerTool(
      nome,
      {
        title: def.title,
        description: def.description,
        inputSchema: def.inputSchema,
        annotations: def.somenteLeitura ? { readOnlyHint: true } : { readOnlyHint: false, destructiveHint: false },
      },
      seguro(fn) as (a: never) => Promise<Resultado>,
    );

  // ---------------------------------------------------------------- contexto
  reg(
    "quem_sou_eu",
    {
      title: "Quem sou eu",
      description:
        "Devolve o perfil do dono do cérebro (quem é, como pensa, preferências) + memórias fixadas. Chame no início de conversas onde conhecê-lo ajuda.",
      inputSchema: z.object({}),
      somenteLeitura: true,
    },
    async () => {
      const [perfil, fixados, cont, mem] = await Promise.all([
        listarPerfil(),
        listarItens({ limite: 30 }).then((l) => l.filter((i) => i.fixado)),
        contagens(),
        resumoMemorizacao(),
      ]);
      const docs = perfil
        .filter((p) => p.slug !== "estilo-de-escrita")
        .map((p) => `## ${p.titulo}\n${p.conteudo.trim() || "_(ainda vazio)_"}`)
        .join("\n\n");
      const fix = fixados.length ? `\n\n## Memórias fixadas\n${fixados.map((i) => `- ${i.titulo ? `${i.titulo}: ` : ""}${i.conteudo}`).join("\n")}` : "";
      const resumo =
        `\n\n_Hoje é ${hojeExtenso()}. ${cont.total} itens no cérebro · ${cont.pendentes} aguardando revisão` +
        `${cont.pendentes ? " (ofereça revisar)" : ""}` +
        `${mem.vencidos ? ` · ${mem.vencidos} flashcard(s) vencendo hoje (ofereça praticar)` : ""}. Use \`buscar\` para detalhes._`;
      return texto(docs + fix + resumo);
    },
  );

  reg(
    "meu_estilo",
    {
      title: "Meu estilo de escrita",
      description:
        "Devolve o guia de estilo de escrita do dono + exemplos reais de textos dele. Use SEMPRE antes de escrever algo em nome dele.",
      inputSchema: z.object({
        exemplos: z.number().int().min(0).max(20).default(6).describe("Quantos textos reais incluir como exemplo."),
      }),
      somenteLeitura: true,
    },
    async ({ exemplos }) => {
      const [guia, amostras] = await Promise.all([
        obterPerfil("estilo-de-escrita"),
        exemplos ? listarItens({ tipo: "escrita", limite: exemplos }) : Promise.resolve([]),
      ]);
      const partes = [`## Guia de estilo\n${guia?.conteudo.trim() || "_(ainda vazio — gere com material_para_perfil)_"}`];
      if (amostras.length)
        partes.push(
          `## Exemplos reais\n${amostras.map((a, n) => `### Exemplo ${n + 1}${a.titulo ? ` — ${a.titulo}` : ""}\n${a.conteudo}`).join("\n\n")}`,
        );
      return texto(partes.join("\n\n"));
    },
  );

  // ---------------------------------------------------------------- escrever
  reg(
    "lembrar",
    {
      title: "Lembrar / salvar",
      description:
        "Salva algo no cérebro: memória, conhecimento (aula, livro, vídeo), nota, ideia, projeto/curso, pessoa, texto do dono, diário, tarefa, evento ou algo para memorizar. Checa duplicatas: se já existir algo quase igual, NÃO cria e devolve o existente.",
      inputSchema: z.object({
        conteudo: z.string().min(1).describe("O conteúdo, autocontido, em português."),
        tipo: tipoSchema.describe(
          "memoria=fato sobre ele · conhecimento=algo aprendido (aula, livro, vídeo) · nota · ideia · projeto=projeto OU curso/livro (agrupa anotações) · pessoa=ficha de alguém · escrita=texto escrito por ele · diario · tarefa=algo a fazer · evento=algo que aconteceu/vai acontecer · memorizar=coisa rápida para decorar · meta · checkin · modelo=proposta/resposta/mensagem reutilizável · conteudo=post/vídeo na pauta · licao=aprendizado de negócio/vida (o que funcionou ou não) · info=informação útil (garantia, medida, contato, configuração; NUNCA senha) · inbox=não sei",
        ),
        titulo: z.string().optional().describe("Título curto (recomendado). Em tarefas, o que fazer."),
        tags: z.array(z.string()).optional().describe("Tags em minúsculas, sem #."),
        confianca: z
          .enum(["dito", "deduzido"])
          .describe('"dito" se ele afirmou/pediu; "deduzido" se você concluiu sozinho (vai para revisão).'),
        status: z
          .string()
          .optional()
          .describe(
            "ideia: crua/desenvolvendo/pausada/feita/descartada · projeto: ativo/pausado/concluido · tarefa: aberta/feita · evento: agendado/realizado/cancelado · meta: ativa/concluida/pausada/abandonada · modelo: funcionou/testando/nao-funcionou · conteudo: ideia/roteiro/gravado/publicado",
          ),
        data: dataSchema
          .optional()
          .describe(
            "Tarefa: prazo · Evento: quando · Meta: prazo · Conteúdo: data de publicação · Pessoa: ANIVERSÁRIO (se não souber o ano, use 1900-MM-DD). Formato AAAA-MM-DD ou AAAA-MM-DDTHH:MM.",
          ),
        pessoas: pessoasSchema.optional(),
        prioridade: z.enum(PRIORIDADES).optional().describe("Só para tarefas."),
        projeto: projetoSchema.optional(),
        meta: metaSchema.optional(),
        progresso: z.number().int().min(0).max(100).optional().describe("Só para metas: 0–100."),
        privado: z.boolean().optional().describe("Assunto íntimo (emoções, saúde, relações): esconde do Mapa em modo apresentação. Check-in e diário já são privados."),
        fonte: z.string().optional().describe("Link, livro, aula, vídeo, conversa de origem."),
        fixar: z.boolean().optional().describe("Fixar como memória central (aparece em quem_sou_eu)."),
        forcar: z.boolean().optional().describe("Criar mesmo se houver algo parecido."),
        agente: agenteSchema,
      }),
    },
    async (a) => {
      const projeto = a.projeto ? await resolverProjeto(a.projeto) : null;
      if (a.projeto && !projeto) {
        return texto(
          `Não achei o projeto/curso "${a.projeto}". Crie antes com lembrar(tipo="projeto", titulo="${a.projeto}") ou veja os existentes com \`projetos\`.`,
        );
      }
      const meta = a.meta ? await resolverMeta(a.meta) : null;
      if (a.meta && !meta) return texto(`Não achei a meta "${a.meta}". Veja as existentes com \`metas\`.`);
      const r = await criarItem(
        {
          conteudo: a.conteudo,
          tipo: a.tipo,
          titulo: a.titulo,
          tags: a.tags,
          confianca: a.confianca,
          status: a.status,
          data: a.data,
          pessoas: a.pessoas,
          prioridade: a.prioridade,
          fonte: a.fonte,
          projeto_id: projeto?.id,
          meta_id: meta?.id,
          progresso: a.progresso,
          privado: a.privado,
          fixado: a.fixar,
          origem: a.agente,
        },
        { checarDuplicado: !a.forcar && !["tarefa", "evento", "checkin"].includes(a.tipo) },
      );
      if (!r.criado) {
        return texto(
          `Já existe algo muito parecido (${Math.round(r.similaridade * 100)}%), não criei duplicata:\n\n` +
            `id=${r.duplicadoDe.id} [${r.duplicadoDe.tipo}] ${r.duplicadoDe.titulo ?? ""}\n${r.duplicadoDe.conteudo}\n\n` +
            `Se for informação nova, use \`atualizar\` nesse id (modo "acrescentar"). Se for mesmo outra coisa, chame \`lembrar\` com forcar=true.`,
        );
      }
      const pend = r.item.revisao === "pendente" ? " (ficou aguardando revisão do dono)" : "";
      const em = projeto ? ` em "${projeto.titulo}"` : "";
      return texto(`Salvo${em}${pend}. id=${r.item.id}`);
    },
  );

  reg(
    "atualizar",
    {
      title: "Atualizar item",
      description:
        'Edita um item existente: conteúdo (substituir ou acrescentar), título, tipo, tags, status, data/prazo, pessoas, prioridade, projeto. A versão anterior fica no histórico. Use também para organizar a inbox.',
      inputSchema: z.object({
        id: z.string().uuid(),
        conteudo: z.string().optional(),
        modo: z.enum(["substituir", "acrescentar"]).default("acrescentar"),
        titulo: z.string().optional(),
        tipo: tipoSchema.optional(),
        tags: z.array(z.string()).optional().describe("Substitui a lista de tags inteira."),
        status: z.string().optional(),
        data: dataSchema.optional(),
        pessoas: pessoasSchema.optional().describe("Substitui a lista inteira."),
        prioridade: z.enum(PRIORIDADES).optional(),
        projeto: projetoSchema.optional(),
        meta: metaSchema.optional(),
        progresso: z.number().int().min(0).max(100).optional().describe("Metas: novo progresso 0–100."),
        privado: z.boolean().optional(),
        fixar: z.boolean().optional(),
        agente: agenteSchema,
      }),
    },
    async (a) => {
      const projeto = a.projeto ? await resolverProjeto(a.projeto) : null;
      if (a.projeto && !projeto) return texto(`Não achei o projeto/curso "${a.projeto}".`);
      const meta = a.meta ? await resolverMeta(a.meta) : null;
      if (a.meta && !meta) return texto(`Não achei a meta "${a.meta}".`);
      const i = await atualizarItem(a.id, {
        conteudo: a.conteudo,
        modo: a.modo,
        titulo: a.titulo,
        tipo: a.tipo,
        tags: a.tags,
        status: a.status,
        data: a.data,
        pessoas: a.pessoas,
        prioridade: a.prioridade,
        projeto_id: projeto?.id,
        meta_id: meta?.id,
        progresso: a.progresso,
        privado: a.privado,
        fixado: a.fixar,
        origem: a.agente,
      });
      return texto(`Atualizado.\n\n${fmt(i)}`);
    },
  );

  reg(
    "esquecer",
    {
      title: "Esquecer (arquivar)",
      description: "Arquiva um item (some das buscas, mas não é apagado — o dono pode restaurar no app). Use quando algo ficou errado ou obsoleto.",
      inputSchema: z.object({ id: z.string().uuid(), motivo: z.string().optional(), agente: agenteSchema }),
    },
    async ({ id }) => {
      await arquivarItem(id);
      return texto("Arquivado.");
    },
  );

  // ---------------------------------------------------------------- ler
  reg(
    "buscar",
    {
      title: "Buscar",
      description: "Busca no cérebro por palavras ou assunto. Devolve os itens mais relevantes.",
      inputSchema: z.object({
        consulta: z.string().min(1),
        tipos: z.array(tipoSchema).optional().describe("Filtrar por tipos."),
        limite: z.number().int().min(1).max(50).default(10),
      }),
      somenteLeitura: true,
    },
    async ({ consulta, tipos, limite }) =>
      texto(lista(await buscarItens(consulta, { tipos, limite }), `Nada encontrado para "${consulta}".`)),
  );

  reg(
    "listar",
    {
      title: "Listar",
      description: "Lista itens recentes, filtrando por tipo, tag, status ou revisão.",
      inputSchema: z.object({
        tipo: tipoSchema.optional(),
        tag: z.string().optional(),
        status: z.string().optional(),
        pendentes: z.boolean().optional().describe("Só os que aguardam revisão."),
        dias: z.number().int().min(1).optional().describe("Só os alterados nos últimos N dias."),
        limite: z.number().int().min(1).max(100).default(20),
      }),
      somenteLeitura: true,
    },
    async (a) => {
      const desde = a.dias ? new Date(Date.now() - a.dias * 864e5).toISOString() : undefined;
      const itens = await listarItens({
        tipo: a.tipo,
        tag: a.tag,
        status: a.status,
        revisao: a.pendentes ? "pendente" : undefined,
        desde,
        limite: a.limite,
      });
      return texto(lista(itens, "Nenhum item."));
    },
  );

  reg(
    "ler",
    {
      title: "Ler item completo",
      description: "Lê um item inteiro pelo id, com o histórico de edições.",
      inputSchema: z.object({ id: z.string().uuid() }),
      somenteLeitura: true,
    },
    async ({ id }) => {
      const i = await obterItem(id);
      if (!i) return texto("Item não encontrado.");
      const vs = await versoesDoItem(id);
      const hist = vs.length
        ? `\n\nHistórico: ${vs.length} versão(ões) anterior(es), última em ${data(vs[0].criado_em)} por ${vs[0].editado_por}.`
        : "";
      return texto(fmt(i, true) + (i.fonte ? `\nFonte: ${i.fonte}` : "") + hist);
    },
  );

  // ---------------------------------------------------------------- revisão
  reg(
    "revisar",
    {
      title: "Aplicar revisão do dono",
      description:
        "Aplica a decisão DO DONO sobre um item que aguarda revisão (algo que uma IA deduziu): aprovar, rejeitar ou corrigir. Só chame depois que ele respondeu — nunca decida por ele. Para ver os pendentes use listar(pendentes=true).",
      inputSchema: z.object({
        id: z.string().uuid(),
        decisao: z.enum(["aprovar", "rejeitar", "corrigir"]),
        correcao: z.string().optional().describe('Obrigatório se decisao="corrigir": o texto corrigido completo, como ele disse.'),
        agente: agenteSchema,
      }),
    },
    async ({ id, decisao, correcao, agente }) => {
      if (decisao === "corrigir") {
        if (!correcao?.trim()) return texto('Para corrigir, mande o texto corrigido em "correcao".');
        await atualizarItem(id, { conteudo: correcao, modo: "substituir", origem: agente });
        await revisarItem(id, "aprovar");
        return texto("Corrigido e aprovado ✅");
      }
      await revisarItem(id, decisao);
      return texto(decisao === "aprovar" ? "Aprovado ✅" : "Rejeitado — não aparece mais nas buscas.");
    },
  );

  // ---------------------------------------------------------------- estudos e projetos
  reg(
    "projetos",
    {
      title: "Projetos e cursos",
      description: "Lista projetos e cursos/livros (itens tipo projeto), com quantas anotações cada um tem. Use para achar onde vincular algo.",
      inputSchema: z.object({ incluir_concluidos: z.boolean().default(true) }),
      somenteLeitura: true,
    },
    async ({ incluir_concluidos }) => {
      const ps = await listarProjetos(incluir_concluidos);
      if (!ps.length) return texto('Nenhum projeto/curso ainda. Crie com lembrar(tipo="projeto").');
      return texto(
        ps.map((p) => `- **${p.titulo ?? "(sem título)"}** (${p.status ?? "ativo"}) · ${p.total} anotações · id=${p.id}`).join("\n"),
      );
    },
  );

  reg(
    "material_de",
    {
      title: "Material completo de um curso/projeto",
      description:
        "Devolve TUDO que está vinculado a um curso, livro ou projeto — completo e em ordem cronológica. Use como matéria-prima quando ele pedir resumo, slides, PDF, roteiro de vídeo, flashcards, revisão ou prova sobre o assunto.",
      inputSchema: z.object({
        projeto: projetoSchema,
        tipos: z.array(tipoSchema).optional().describe('Filtrar, ex.: ["conhecimento","memorizar"].'),
      }),
      somenteLeitura: true,
    },
    async ({ projeto, tipos }) => {
      const p = await resolverProjeto(projeto);
      if (!p) return texto(`Não achei o projeto/curso "${projeto}". Use \`projetos\` para ver os existentes.`);
      const itens = await materialDe(p.id, { tipos });
      const cab = `# ${p.titulo}\n${p.conteudo}\n\n_${itens.length} anotações, da mais antiga para a mais nova._`;
      return texto(
        `${cab}\n\n${itens.map((i) => `## ${i.titulo ?? `[${i.tipo}]`} (${data(i.criado_em)})\n${i.fonte ? `Fonte: ${i.fonte}\n` : ""}${i.conteudo}`).join("\n\n")}`,
      );
    },
  );

  // ---------------------------------------------------------------- coach
  const barra = (p: number) => `${"█".repeat(Math.round(p / 10))}${"░".repeat(10 - Math.round(p / 10))} ${p}%`;
  const fmtMeta = (m: Awaited<ReturnType<typeof listarMetas>>[number]) => {
    const v = m.vinculados;
    const lig = [
      v.projetos && `${v.projetos} projeto(s)`,
      v.tarefas && `${v.tarefasFeitas}/${v.tarefas} tarefas feitas`,
      v.outros && `${v.outros} outros`,
      v.habitos.length && `hábitos: ${v.habitos.join(", ")}`,
    ]
      .filter(Boolean)
      .join(" · ");
    return `### 🎯 ${m.titulo ?? "(sem título)"} (${m.status})${m.data ? ` · prazo ${data(m.data)}` : ""}\n${barra(m.progresso ?? 0)}${lig ? ` · ${lig}` : ""}\nid=${m.id}\n${m.conteudo}`;
  };

  reg(
    "checkin",
    {
      title: "Check-in do dia",
      description:
        "Registra como ele está hoje: humor e energia de 1 a 5 e uma frase opcional. Um por dia (se já existir, atualiza). Pergunte de forma leve; não force.",
      inputSchema: z.object({
        humor: z.number().int().min(1).max(5).describe("1 = muito mal · 3 = ok · 5 = ótimo"),
        energia: z.number().int().min(1).max(5).describe("1 = esgotado · 3 = normal · 5 = a mil"),
        nota: z.string().optional().describe("Uma frase dele sobre o dia, nas palavras dele."),
        agente: agenteSchema,
      }),
    },
    async ({ humor, energia, nota, agente }) => {
      const { novo } = await registrarCheckin({ humor, energia, nota, origem: agente });
      const r = resumoCheckins(await historicoCheckins(7));
      return texto(
        `${novo ? "Check-in salvo" : "Check-in de hoje atualizado"} (humor ${humor}/5 · energia ${energia}/5).` +
          (r.dias > 1 ? ` Média dos últimos 7 dias: humor ${r.humor} · energia ${r.energia} (${r.dias} check-ins).` : ""),
      );
    },
  );

  reg(
    "metas",
    {
      title: "Metas e progresso",
      description: "Lista as metas ativas com o porquê, progresso e o que está vinculado (projetos, tarefas).",
      inputSchema: z.object({ incluir_fechadas: z.boolean().default(false) }),
      somenteLeitura: true,
    },
    async ({ incluir_fechadas }) => {
      const ms = await listarMetas(incluir_fechadas);
      if (!ms.length) return texto('Nenhuma meta ainda. Ajude-o a definir 1–3 metas (lembrar tipo="meta") com o porquê e um resultado concreto.');
      return texto(ms.map(fmtMeta).join("\n\n"));
    },
  );

  reg(
    "revisao_semanal",
    {
      title: "Revisão semanal (dados)",
      description:
        "Junta a semana para você conduzir a revisão: tarefas feitas e atrasadas, metas e progresso, check-ins (humor/energia), o que ele aprendeu, ideias esperando decisão, inbox e a revisão anterior. Conduza a conversa e no fim salve o resumo com lembrar(tipo=diario, tags=[revisao-semanal]).",
      inputSchema: z.object({}),
      somenteLeitura: true,
    },
    async () => {
      const s = await dadosDaSemana();
      const nome = (i: { titulo: string | null; conteudo: string }) => i.titulo ?? i.conteudo.slice(0, 70);
      const partes = [
        `# Semana até ${hojeExtenso()}`,
        s.ultimaRevisao
          ? `## Revisão anterior (${data(s.ultimaRevisao.criado_em)}) — compare com as prioridades que ele definiu\n${s.ultimaRevisao.conteudo.slice(0, 1500)}`
          : "_Primeira revisão semanal — explique rapidamente como vai funcionar._",
        `## ✅ Feito (${s.feitas.length})\n${s.feitas.map((t) => `- ${nome(t)}`).join("\n") || "- nada marcado como feito"}`,
        `## ⏰ Atrasadas (${s.atrasadas.length})\n${s.atrasadas.map((t) => `- ${nome(t)} (prazo ${data(t.data!)}) id=${t.id}`).join("\n") || "- nenhuma"}`,
        `## 📆 Próximos 7 dias\n${[...s.proximas.map((t) => `- tarefa: ${nome(t)} (${data(t.data!)})`), ...s.eventos.map((e) => `- evento: ${nome(e)} (${data(e.data!)})`)].join("\n") || "- nada agendado"}${s.semPrazo ? `\n- + ${s.semPrazo} tarefa(s) sem prazo` : ""}`,
        `## 🎯 Metas\n${s.metas.map(fmtMeta).join("\n\n") || "Nenhuma meta definida — ofereça definir."}`,
        `## 🌡️ Como ele esteve\n${
          s.humor.dias
            ? `${s.humor.dias} check-in(s) · humor médio ${s.humor.humor}/5 · energia média ${s.humor.energia}/5\n${s.checkins
                .map((c) => `- ${data(c.criado_em)}: humor ${c.humor} · energia ${c.energia}${c.conteudo && c.conteudo !== "—" ? ` — "${c.conteudo.slice(0, 120)}"` : ""}`)
                .join("\n")}`
            : "Sem check-ins nesta semana."
        }`,
        `## 📚 Aprendizado\n- Criado na semana: ${Object.entries(s.criadosPorTipo).map(([t, n]) => `${n} ${t}`).join(", ") || "nada"}\n- Flashcards: ${s.cards.praticados} revisões na semana · ${s.cards.vencidos} vencidos agora · ${s.cards.dominados} dominados`,
        `## 💡 Ideias esperando decisão (${s.ideias.length})\n${s.ideias.map((i) => `- ${nome(i)} (${i.status}) id=${i.id}`).join("\n") || "- nenhuma"}`,
        `## 📥 Inbox: ${s.inbox} item(ns) para organizar`,
      ];
      return texto(partes.join("\n\n"));
    },
  );

  reg(
    "ideias_para_decidir",
    {
      title: "Incubadora de ideias",
      description:
        "Ideias que chegaram a hora de ele decidir (voltam 14 dias depois de criadas). Apresente UMA por vez: relembre a ideia, pergunte se ainda faz sentido e registre com `decidir_ideia`.",
      inputSchema: z.object({ limite: z.number().int().min(1).max(30).default(5) }),
      somenteLeitura: true,
    },
    async ({ limite }) => {
      const is = await ideiasParaDecidir(limite);
      return texto(is.length ? `${is.length} ideia(s) para decidir:\n\n${lista(is, "")}` : "Nenhuma ideia esperando decisão agora.");
    },
  );

  reg(
    "decidir_ideia",
    {
      title: "Decidir ideia",
      description:
        "Registra a decisão DELE sobre uma ideia: desenvolver (volta em 30 dias) · pausar (volta em 60) · manter (ainda pensando, volta em 14) · descartar · virar_projeto (vira projeto ativo). Nunca decida por ele.",
      inputSchema: z.object({
        id: z.string().uuid(),
        decisao: z.enum(DECISOES_IDEIA),
        motivo: z.string().optional().describe("Por que ele decidiu, nas palavras dele — fica registrado na ideia."),
        agente: agenteSchema,
      }),
    },
    async ({ id, decisao, motivo, agente }) => {
      const { item, proxima } = await decidirIdeia(id, decisao, agente, motivo);
      return texto(`Ok: "${item.titulo ?? item.conteudo.slice(0, 60)}" → ${decisao.replace("_", " ")}.${proxima ? ` Volta em ${data(proxima)}.` : ""}`);
    },
  );

  reg(
    "tecnica",
    {
      title: "Técnicas de coach, psicologia e PNL",
      description:
        "Sem `id`: lista as técnicas disponíveis (roda da vida, questionamento socrático, registro de pensamentos/TCC, vieses cognitivos, decisões, WOOP, valores, PNL…) e quando usar. Com `id`: devolve o roteiro passo a passo para você conduzir. Use o roteiro, não improvise.",
      inputSchema: z.object({ id: z.string().optional().describe('Ex.: "questionamento_socratico", "registro_pensamentos", "roda_da_vida".') }),
      somenteLeitura: true,
    },
    async ({ id }) => {
      if (!id) {
        const grupos = Object.entries(ROTULO_CATEGORIA).map(([cat, rot]) => {
          const ts = TECNICAS.filter((t) => t.categoria === cat);
          return ts.length ? `## ${rot}\n${ts.map((t) => `- \`${t.id}\` — **${t.nome}**: ${t.quando}`).join("\n")}` : "";
        });
        return texto(grupos.filter(Boolean).join("\n\n"));
      }
      const t = obterTecnica(id);
      if (!t) return texto(`Técnica "${id}" não existe. Chame \`tecnica\` sem id para ver a lista.`);
      return texto(`# ${t.nome}\n**Quando usar:** ${t.quando}\n\n## Roteiro\n${t.roteiro}\n\n## Ao terminar\n${t.salvar}\n\n_Lembre: uma pergunta por vez; ele chega às conclusões dele. Não substitui terapia._`);
    },
  );

  reg(
    "roda_da_vida_salvar",
    {
      title: "Salvar roda da vida",
      description: `Salva uma avaliação da roda da vida (notas 0–10 por área). Áreas: ${AREAS_RODA.map((a) => `${a} (${ROTULO_AREA[a]})`).join(", ")}.`,
      inputSchema: z.object({
        notas: z.object(Object.fromEntries(AREAS_RODA.map((a) => [a, z.number().min(0).max(10).optional()])) as Record<AreaRoda, z.ZodOptional<z.ZodNumber>>),
        foco: z.enum(AREAS_RODA).optional().describe("Área que ele escolheu melhorar."),
        reflexao: z.string().optional().describe("O que ele percebeu e o próximo passo, nas palavras dele."),
        agente: agenteSchema,
      }),
    },
    async ({ notas, foco, reflexao, agente }) => {
      const [anterior] = await historicoRoda(1);
      await salvarRodaDaVida({ notas, foco, reflexao, origem: agente });
      if (!anterior) return texto("Roda da vida salva — é a primeira, vira a linha de base. Ela aparece em gráfico na tela Coach.");
      const dif = AREAS_RODA.filter((a) => notas[a] != null && anterior.notas[a] != null)
        .map((a) => ({ a, d: notas[a]! - anterior.notas[a]! }))
        .filter((x) => x.d !== 0)
        .map((x) => `${ROTULO_AREA[x.a]} ${x.d > 0 ? "+" : ""}${x.d}`);
      return texto(`Roda da vida salva. Comparado a ${data(anterior.criado_em)}: ${dif.join(" · ") || "sem mudanças"}.`);
    },
  );

  reg(
    "roda_da_vida_historico",
    {
      title: "Histórico da roda da vida",
      description: "Avaliações anteriores da roda da vida, da mais recente para a mais antiga.",
      inputSchema: z.object({ limite: z.number().int().min(1).max(24).default(4) }),
      somenteLeitura: true,
    },
    async ({ limite }) => {
      const h = await historicoRoda(limite);
      if (!h.length) return texto("Nenhuma roda da vida ainda.");
      return texto(
        h
          .map(
            (r) =>
              `## ${data(r.criado_em)}${r.foco ? ` · foco: ${ROTULO_AREA[r.foco as AreaRoda] ?? r.foco}` : ""}\n` +
              AREAS_RODA.filter((a) => r.notas[a] != null)
                .map((a) => `- ${ROTULO_AREA[a]}: ${r.notas[a]}`)
                .join("\n") +
              (r.reflexao ? `\n\n${r.reflexao}` : ""),
          )
          .join("\n\n"),
      );
    },
  );

  // ---------------------------------------------------------------- resumo do dia
  reg(
    "resumo_do_dia",
    {
      title: "Resumo do dia (bom dia)",
      description:
        "Tudo que importa hoje: eventos, tarefas de hoje e atrasadas, aniversários da semana, hábitos a fazer, conteúdo para publicar, cards para revisar, metas e as prioridades da semana. Use no 'bom dia' (ex.: mensagem diária no WhatsApp) e quando ele perguntar 'o que tenho hoje?'. Termine perguntando quais são as 3 coisas mais importantes do dia.",
      inputSchema: z.object({}),
      somenteLeitura: true,
    },
    async () => {
      const r = await resumoDoDia();
      const nome = (i: { titulo: string | null; conteudo?: string }) => i.titulo ?? i.conteudo?.slice(0, 70) ?? "";
      const bloco = (t: string, linhas: string[]) => (linhas.length ? `## ${t}\n${linhas.join("\n")}` : "");
      const partes = [
        `# ${hojeExtenso()}`,
        bloco("📅 Hoje na agenda", r.eventosHoje.map((e) => `- ${dataHora(e.data!).split(" ")[1] ?? ""} ${nome(e)}`)),
        bloco("⏰ Atrasadas", r.atrasadas.map((t) => `- ${nome(t)} (era ${data(t.data!)}) id=${t.id}`)),
        bloco("✅ Para hoje", [...r.tarefasHoje, ...r.importantesSemPrazo].map((t) => `- ${nome(t)}${t.prioridade === "alta" ? " ❗" : ""} id=${t.id}`)),
        bloco("🎂 Aniversários (7 dias)", r.aniversarios.map((a) => `- ${a.nome}: ${a.em === 0 ? "HOJE" : a.em === 1 ? "amanhã" : `em ${a.em} dias`}${a.idade ? ` (${a.idade} anos)` : ""}`)),
        bloco("🔁 Hábitos de hoje", r.habitosPendentes.map((h) => `- ${h.nome}${h.sequencia ? ` (🔥 ${h.sequencia} dias seguidos — não quebre!)` : ""}`)),
        bloco("🎬 Conteúdo", r.conteudos.map((c) => `- ${c.titulo} — ${c.status}, publicar ${data(c.data)}`)),
        bloco(
          "🧠 Lembretes",
          [
            r.cardsVencidos ? `- ${r.cardsVencidos} flashcard(s) para revisar (5 min)` : "",
            r.ideiasParaDecidir ? `- ${r.ideiasParaDecidir} ideia(s) esperando decisão` : "",
            r.checkinFeito ? "" : "- Check-in de hoje não feito (humor e energia, 10 segundos)",
          ].filter(Boolean),
        ),
        bloco("🎯 Metas ativas", r.metas.slice(0, 5).map((m) => `- ${m.titulo} (${m.progresso ?? 0}%)`)),
        r.ultimaRevisao ? `## 📌 Da última revisão semanal (${data(r.ultimaRevisao.criado_em)})\n${r.ultimaRevisao.conteudo.slice(0, 600)}` : "",
      ];
      return texto(
        partes.filter(Boolean).join("\n\n") +
          "\n\n_Feche perguntando: “quais são as 3 coisas mais importantes de hoje?” — e, se ele disser, marque-as com prioridade alta e prazo hoje._",
      );
    },
  );

  // ---------------------------------------------------------------- inferências
  reg(
    "insights",
    {
      title: "O que o cérebro percebeu",
      description:
        "Inferências calculadas a partir dos dados dele: padrões (hábitos × humor/energia × dia da semana, gatilhos, hábitos caindo), tarefas que ele vive adiando, metas em risco ou sem próximo passo, fatos novos sobre pessoas que ainda não estão na ficha, e possíveis contradições/duplicatas. Use quando ele perguntar 'o que você percebeu?', na revisão semanal e de vez em quando no bom dia (1 observação só).",
      inputSchema: z.object({
        categorias: z
          .array(z.enum(["padrao", "adiada", "meta", "pessoa", "conflito"]))
          .optional()
          .describe("Filtrar. Padrão: todas."),
        limite: z.number().int().min(1).max(20).default(8),
      }),
      somenteLeitura: true,
    },
    async ({ categorias, limite }) => {
      const { observacoes, total } = await gerarInsights({ categorias, limite });
      if (!observacoes.length) {
        return texto(
          "Nada relevante por enquanto. Os padrões aparecem com dados: check-ins diários, hábitos registrados (com gatilho) e tarefas com prazo. Incentive esses três.",
        );
      }
      const ROT = { padrao: "🔍 padrão", adiada: "⏳ adiada", meta: "🎯 meta", pessoa: "👤 pessoa", conflito: "⚖️ conflito" };
      return texto(
        observacoes.map((o, i) => `${i + 1}. ${ROT[o.categoria]} — ${o.texto}${o.ids.length ? ` (ids: ${o.ids.slice(0, 4).join(", ")})` : ""}`).join("\n\n") +
          `\n\n_${observacoes.length} de ${total} observações. Como usar: escolha as 3–5 mais úteis agora; fale como observação + pergunta curiosa, nunca como julgamento; correlação não é causa; não altere nada (fichas, tarefas, itens antigos) sem ele confirmar._`,
      );
    },
  );

  // ---------------------------------------------------------------- hábitos
  reg(
    "habitos",
    {
      title: "Hábitos e sequências",
      description:
        "Lista os hábitos (bons a cultivar e ruins a reduzir) com sequência de dias, frequência na semana/mês e as notas de gatilho. Use para acompanhar, comemorar sequências e achar padrões (cruze com check-ins de humor/energia).",
      inputSchema: z.object({}),
      somenteLeitura: true,
    },
    async () => {
      const hs = await listarHabitos();
      if (!hs.length) return texto("Nenhum hábito ainda. Ajude-o a escolher 1–3 para começar (`criar_habito`) — começar pequeno funciona melhor.");
      const linha = (h: (typeof hs)[number]) => {
        const mapa = Object.values(h.dias)
          .slice(-14)
          .map((v) => (v ? (h.tipo === "bom" ? "■" : "✕") : "·"))
          .join("");
        const status =
          h.tipo === "bom"
            ? `${h.hoje ? "✅ feito hoje" : "⬜ não feito hoje"} · 🔥 ${h.sequencia} dia(s) seguidos · ${h.semana}/${h.por_semana} na semana · ${h.mes} no mês`
            : `${h.hoje ? "⚠️ aconteceu hoje" : "limpo hoje"} · ${h.sequencia} dia(s) sem · ${h.semana}x na semana · ${h.mes}x no mês`;
        const notas = h.notas.length ? `\n  Notas/gatilhos: ${h.notas.slice(0, 6).map((n) => `${n.dia.slice(5)} ${n.nota}`).join(" | ")}` : "";
        return `- **${h.nome}** (${h.tipo}${h.area ? `, ${h.area}` : ""}) id=${h.id}\n  ${status}\n  últimos 14 dias: ${mapa}${notas}`;
      };
      const bons = hs.filter((h) => h.tipo === "bom");
      const ruins = hs.filter((h) => h.tipo === "ruim");
      return texto(
        [bons.length && `## Cultivar\n${bons.map(linha).join("\n")}`, ruins.length && `## Reduzir\n${ruins.map(linha).join("\n")}`].filter(Boolean).join("\n\n"),
      );
    },
  );

  reg(
    "criar_habito",
    {
      title: "Criar hábito",
      description:
        'Cria um hábito para acompanhar. "bom" = quer fazer (exercício, estudo, água). "ruim" = quer reduzir (procrastinar, celular na cama, gastar por impulso, fast food). Confirme com ele antes.',
      inputSchema: z.object({
        nome: z.string().min(2).describe('Curto e concreto: "Exercício 30 min", "Estudar inglês", "Procrastinei", "Celular depois da meia-noite".'),
        tipo: z.enum(["bom", "ruim"]),
        area: z.string().optional().describe("saude, estudo, financas, trabalho, relacoes, mente, casa…"),
        por_semana: z.number().int().min(1).max(7).optional().describe("Alvo de vezes por semana (hábitos bons). Padrão 7."),
        meta: metaSchema.optional(),
        motivo: z.string().optional().describe("Por que importa para ele, nas palavras dele."),
      }),
    },
    async (a) => {
      const meta = a.meta ? await resolverMeta(a.meta) : null;
      const h = await criarHabito({ ...a, meta_id: meta?.id });
      return texto(`Hábito criado: ${h.nome} (${h.tipo}). Marque com \`registrar_habito\`.`);
    },
  );

  reg(
    "registrar_habito",
    {
      title: "Registrar hábito",
      description:
        'Marca que ele fez um hábito bom ("fui na academia") ou que um hábito ruim aconteceu ("procrastinei de novo") — hoje ou num dia passado. Peça o gatilho/contexto dos ruins de forma leve ("o que tava rolando na hora?"): é isso que revela os padrões.',
      inputSchema: z.object({
        habito: z.string().describe("Nome (parcial) ou id do hábito."),
        dia: dataSchema.optional().describe("Padrão: hoje."),
        vezes: z.number().int().min(1).max(50).optional(),
        nota: z.string().optional().describe("Gatilho, contexto ou como se sentiu."),
        desfazer: z.boolean().optional().describe("true para apagar a marcação daquele dia."),
        agente: agenteSchema,
      }),
    },
    async (a) => {
      const h = await resolverHabito(a.habito);
      if (!h) return texto(`Não achei o hábito "${a.habito}". Veja com \`habitos\` ou crie com \`criar_habito\`.`);
      await registrarHabito(h, { dia: a.dia?.slice(0, 10), vezes: a.vezes, nota: a.nota, desfazer: a.desfazer, origem: a.agente });
      const atual = (await listarHabitos()).find((x) => x.id === h.id);
      if (a.desfazer) return texto(`Desmarcado: ${h.nome}.`);
      return texto(
        h.tipo === "bom"
          ? `✅ ${h.nome} registrado. 🔥 Sequência: ${atual?.sequencia ?? 1} dia(s) · ${atual?.semana ?? 1}/${h.por_semana} na semana.`
          : `Registrado: ${h.nome} (${atual?.semana ?? 1}x nesta semana). Sem julgamento — o objetivo é enxergar o padrão.`,
      );
    },
  );

  // ---------------------------------------------------------------- pessoas
  reg(
    "pessoa",
    {
      title: "Ficha de uma pessoa",
      description:
        "Tudo sobre alguém: a ficha (gostos, presentes, combinados), aniversário, tarefas abertas com/para a pessoa, eventos e anotações que a citam. Use antes de presentes, encontros, mensagens importantes.",
      inputSchema: z.object({ nome: z.string().describe("Ex.: Ana, mãe.") }),
      somenteLeitura: true,
    },
    async ({ nome }) => {
      const f = await fichaPessoa(nome);
      if (!f.ficha && !f.tarefasAbertas.length && !f.eventos.length && !f.outros.length) {
        return texto(`Nada sobre "${nome}" ainda. Crie a ficha com lembrar(tipo="pessoa", titulo="${nome}", data=aniversário se souber).`);
      }
      const partes = [
        f.ficha ? `# 👤 ${f.ficha.titulo}\nid=${f.ficha.id}\n${f.ficha.conteudo}` : `# ${nome}\n_(sem ficha própria — ofereça criar)_`,
        f.aniversario
          ? `🎂 Aniversário: ${f.aniversario.em === 0 ? "HOJE" : `em ${f.aniversario.em} dias (${f.aniversario.dia.slice(8)}/${f.aniversario.dia.slice(5, 7)})`}${f.aniversario.idade ? ` · faz ${f.aniversario.idade}` : ""}`
          : f.ficha
            ? "🎂 Aniversário: não cadastrado (pergunte se ele sabe)"
            : "",
        f.tarefasAbertas.length ? `## Combinados / tarefas abertas\n${lista(f.tarefasAbertas, "")}` : "",
        f.eventos.length ? `## Eventos\n${lista(f.eventos.slice(0, 8), "")}` : "",
        f.outros.length ? `## Anotações que citam\n${lista(f.outros.slice(0, 10), "")}` : "",
      ];
      return texto(partes.filter(Boolean).join("\n\n"));
    },
  );

  reg(
    "aniversarios",
    {
      title: "Próximos aniversários",
      description: "Aniversários nos próximos N dias (das fichas de pessoas). Bom para lembrar com antecedência e pensar em presente.",
      inputSchema: z.object({ dias: z.number().int().min(1).max(366).default(30) }),
      somenteLeitura: true,
    },
    async ({ dias }) => {
      const as = await aniversarios(dias);
      return texto(
        as.length
          ? as.map((a) => `- ${a.nome}: ${a.em === 0 ? "HOJE 🎉" : `em ${a.em} dias (${a.dia.slice(8)}/${a.dia.slice(5, 7)})`}${a.idade ? ` · ${a.idade} anos` : ""}`).join("\n")
          : `Nenhum aniversário cadastrado nos próximos ${dias} dias.`,
      );
    },
  );

  // ---------------------------------------------------------------- onde está
  reg(
    "guardei",
    {
      title: "Guardei (onde deixei)",
      description: 'Registra onde ele deixou/guardou algo: "deixei a chave reserva na gaveta da cozinha". Substitui o lugar anterior (que fica no histórico).',
      inputSchema: z.object({
        objeto: z.string().describe('O quê, curto: "chave reserva", "passaporte", "carregador do notebook".'),
        lugar: z.string().describe("Onde, com detalhe suficiente para achar."),
        agente: agenteSchema,
      }),
    },
    async ({ objeto, lugar, agente }) => {
      await guardei(objeto, lugar, agente);
      return texto(`📍 Anotado: ${objeto} → ${lugar}.`);
    },
  );

  reg(
    "onde_esta",
    {
      title: "Onde está?",
      description: 'Procura onde ele disse que deixou algo ("cadê minha carteira?"). Mostra o último lugar e os anteriores.',
      inputSchema: z.object({ objeto: z.string() }),
      somenteLeitura: true,
    },
    async ({ objeto }) => {
      const { itens, anteriores } = await ondeEsta(objeto);
      if (!itens.length) {
        return texto(
          `Não tenho registro de onde está "${objeto}". Ajude-o a refazer o caminho: onde usou por último? que roupa/bolsa estava usando? Quando achar, ofereça registrar com \`guardei\` (e criar o hábito de um lugar fixo para isso).`,
        );
      }
      const [i, ...outros] = itens;
      return texto(
        `**${i.titulo}**: ${i.conteudo}` +
          (anteriores.length ? `\n\nLugares anteriores: ${anteriores.map((a) => `${a.conteudo.split("\n")[0]} (${data(a.criado_em)})`).join(" · ")}` : "") +
          (outros.length ? `\n\nTambém achei: ${outros.map((o) => `${o.titulo}: ${o.conteudo.split("\n")[0]}`).join(" · ")}` : ""),
      );
    },
  );

  // ---------------------------------------------------------------- conteúdo
  reg(
    "pauta_conteudo",
    {
      title: "Pauta de conteúdo",
      description: "A esteira de conteúdo: ideias → roteiros → gravados → publicados, com datas. Use para planejar a semana de posts e mover itens de etapa (com `atualizar` status).",
      inputSchema: z.object({ incluir_publicados: z.boolean().default(false) }),
      somenteLeitura: true,
    },
    async ({ incluir_publicados }) => {
      const etapas = ["ideia", "roteiro", "gravado", ...(incluir_publicados ? ["publicado"] : [])];
      const todos = await listarItens({ tipo: "conteudo", limite: 200 });
      const blocos = etapas.map((e) => {
        const l = todos.filter((c) => (c.status ?? "ideia") === e).sort((a, b) => (a.data ?? "9").localeCompare(b.data ?? "9"));
        return `## ${e} (${l.length})\n${l.map((c) => `- ${c.titulo ?? c.conteudo.slice(0, 60)}${c.data ? ` · ${data(c.data)}` : ""}${c.tags.length ? ` ${c.tags.map((t) => `#${t}`).join(" ")}` : ""} id=${c.id}`).join("\n") || "-"}`;
      });
      return texto(todos.length ? blocos.join("\n\n") : 'Pauta vazia. Gere ideias a partir do que ele aprende e vive (buscar conhecimento, lições, projetos) e salve com lembrar(tipo="conteudo").');
    },
  );

  // ---------------------------------------------------------------- fontes externas
  reg(
    "ler_link",
    {
      title: "Ler link, vídeo ou PDF",
      description:
        "Lê o conteúdo de um link para você resumir: página/artigo, vídeo do YouTube (título, descrição e transcrição quando disponível) ou PDF. NÃO salva nada — depois de ler, resuma e guarde com `lembrar` (tipo conhecimento, fonte = o link, projeto = o curso se fizer sentido).",
      inputSchema: z.object({ url: z.string().describe("O link completo (https://…).") }),
      somenteLeitura: true,
    },
    async ({ url }) => {
      const l = await lerLink(url);
      const tipo = { pagina: "Página", youtube: "Vídeo do YouTube", pdf: "PDF" }[l.tipo];
      return texto(
        `${tipo}: ${l.titulo ?? "(sem título)"}\nFonte: ${url}\n${l.avisos.length ? `Avisos: ${l.avisos.join(" ")}\n` : ""}\n---\n\n${l.texto || "(sem texto)"}`,
      );
    },
  );

  // ---------------------------------------------------------------- memorização (repetição espaçada)
  reg(
    "praticar",
    {
      title: "Praticar (flashcards)",
      description:
        "Pega os cards de memorização que vencem agora (repetição espaçada) + alguns novos. Faça UMA pergunta por vez, SEM mostrar a resposta; espere ele responder, avalie e registre com `responder_card`.",
      inputSchema: z.object({
        projeto: projetoSchema.optional().describe("Só cards deste curso/projeto."),
        limite: z.number().int().min(1).max(50).default(10),
      }),
      somenteLeitura: true,
    },
    async ({ projeto, limite }) => {
      const p = projeto ? await resolverProjeto(projeto) : null;
      if (projeto && !p) return texto(`Não achei o projeto/curso "${projeto}".`);
      const [{ vencidos, novos, cards }, r] = await Promise.all([
        cardsParaPraticar({ projeto_id: p?.id, limite }),
        resumoMemorizacao(p?.id),
      ]);
      const cab =
        `${r.total} cards${p ? ` em "${p.titulo}"` : ""} · ${r.vencidos} para revisar · ${r.novos} novos · ${r.dominados} dominados` +
        `${r.taxaAcerto !== null ? ` · ${r.taxaAcerto}% de acerto` : ""}.`;
      if (!cards.length) {
        return texto(
          `${cab}\n\nNada vencido agora. ${r.amanha ? `${r.amanha} card(s) voltam nas próximas 24h.` : ""}` +
            `\nSe ele quiser estudar mais, gere cards novos a partir de \`material_de\` (com a aprovação dele) e salve com lembrar(tipo="memorizar").`,
        );
      }
      const linha = (c: (typeof cards)[number], novo: boolean) =>
        `- id=${c.id}${novo ? " · NOVO" : ` · nível ${c.nivel}`}\n  PERGUNTA: ${c.titulo ?? "(sem título — use o início da resposta como pista)"}\n  RESPOSTA (não mostre antes dele tentar): ${c.conteudo}`;
      return texto(
        `${cab}\n\n` +
          (vencidos.length ? `## Para revisar (${vencidos.length})\n${vencidos.map((c) => linha(c, false)).join("\n")}\n\n` : "") +
          (novos.length ? `## Novos (${novos.length})\n${novos.map((c) => linha(c, true)).join("\n")}` : ""),
      );
    },
  );

  reg(
    "responder_card",
    {
      title: "Registrar resposta de um card",
      description:
        'Registra como ele foi num card e agenda a próxima revisão. "errei" = não lembrou ou errou (volta logo) · "dificil" = lembrou com esforço/parcial · "acertei" = lembrou certo · "facil" = respondeu na hora, sem esforço.',
      inputSchema: z.object({
        id: z.string().uuid(),
        resposta: z.enum(RESPOSTAS),
      }),
    },
    async ({ id, resposta }) => {
      const { dias } = await responderCard(id, resposta);
      const quando = dias === 0 ? "daqui a pouco (ainda nesta sessão)" : dias === 1 ? "amanhã" : `em ${dias} dias`;
      return texto(`Registrado (${resposta}). Volta ${quando}.`);
    },
  );

  // ---------------------------------------------------------------- tarefas e eventos
  reg(
    "pendencias",
    {
      title: "Tarefas pendentes",
      description:
        "Lista tarefas abertas, das mais urgentes (prazo mais próximo/atrasadas) para as sem prazo. Filtre por pessoa (ex.: tudo que tenho que fazer pra Ana), por prazo ou por projeto.",
      inputSchema: z.object({
        pessoa: z.string().optional().describe("Primeiro nome, ex.: Ana."),
        ate: dataSchema.optional().describe("Só tarefas com prazo até esta data."),
        projeto: projetoSchema.optional(),
        limite: z.number().int().min(1).max(200).default(50),
      }),
      somenteLeitura: true,
    },
    async (a) => {
      const p = a.projeto ? await resolverProjeto(a.projeto) : null;
      const ts = await pendencias({ pessoa: a.pessoa, ate: a.ate, projeto_id: p?.id, limite: a.limite });
      const agora = Date.now();
      const atrasadas = ts.filter((t) => t.data && new Date(t.data).getTime() < agora).length;
      const resumo = `Hoje é ${hojeExtenso()}. ${ts.length} pendente(s)${atrasadas ? ` · ${atrasadas} ATRASADA(S)` : ""}`;
      return texto(ts.length ? `${resumo}\n\n${lista(ts, "")}` : "Nenhuma tarefa pendente. 🎉");
    },
  );

  reg(
    "concluir",
    {
      title: "Concluir tarefa",
      description: "Marca uma tarefa como feita (ou reabre). Use quando ele disser que fez algo.",
      inputSchema: z.object({
        id: z.string().uuid(),
        reabrir: z.boolean().optional().describe("true para voltar a ficar aberta."),
        agente: agenteSchema,
      }),
    },
    async ({ id, reabrir, agente }) => {
      const t = await concluirTarefa(id, agente, !reabrir);
      return texto(`${reabrir ? "Reaberta" : "Concluída ✅"}: ${t.titulo ?? t.conteudo.slice(0, 80)}`);
    },
  );

  reg(
    "agenda",
    {
      title: "Agenda de eventos",
      description:
        `Eventos num período (padrão: últimos 30 dias até os próximos 90). Valores e pagamentos NÃO ficam aqui — ficam ${ondeFicaDinheiro()}.`,
      inputSchema: z.object({
        de: dataSchema.optional(),
        ate: dataSchema.optional(),
        pessoa: z.string().optional(),
      }),
      somenteLeitura: true,
    },
    async (a) => {
      const evs = await agenda(a);
      if (!evs.length) return texto("Nenhum evento no período.");
      const agora = Date.now();
      const passados = evs.filter((e) => new Date(e.data!).getTime() < agora);
      const futuros = evs.filter((e) => new Date(e.data!).getTime() >= agora);
      const bloco = (t: string, l: Item[]) => (l.length ? `## ${t} (${l.length})\n\n${lista(l, "")}` : "");
      return texto(
        [`Hoje é ${hojeExtenso()}.`, bloco("Próximos", futuros), bloco("Já aconteceram", passados.reverse())].filter(Boolean).join("\n\n"),
      );
    },
  );

  // ---------------------------------------------------------------- perfil
  reg(
    "material_para_perfil",
    {
      title: "Material para atualizar o perfil",
      description:
        "Junta o documento de perfil atual + tudo o que entrou desde a última atualização dele, para você reescrevê-lo e salvar com salvar_perfil.",
      inputSchema: z.object({
        slug: z
          .string()
          .describe('Qual documento: "quem-sou-eu", "estilo-de-escrita", "como-eu-penso", "preferencias" (ou um novo).'),
        limite: z.number().int().min(5).max(200).default(80),
      }),
      somenteLeitura: true,
    },
    async ({ slug, limite }) => {
      const p = await obterPerfil(slug);
      const desde = p?.conteudo.trim() ? p.atualizado_em : undefined;
      const tipos = slug === "estilo-de-escrita" ? (["escrita"] as const) : (["memoria", "diario", "nota", "ideia", "pessoa", "projeto"] as const);
      const novos = (await Promise.all(tipos.map((t) => listarItens({ tipo: t, desde, limite }))))
        .flat()
        .filter((i) => i.revisao === "ok")
        .slice(0, limite);
      return texto(
        `# Documento atual: ${p?.titulo ?? slug}\n${p?.descricao ? `_${p.descricao}_\n` : ""}\n${p?.conteudo || "_(vazio)_"}\n\n` +
          `# Material novo (${novos.length} itens${desde ? ` desde ${data(desde)}` : ""})\n\n${lista(novos, "Nada novo.")}\n\n` +
          `# Tarefa\nReescreva o documento integrando o material novo. Mantenha o que continua verdadeiro, corrija o que mudou, ` +
          `seja específico e use exemplos reais. Para estilo de escrita: descreva tom, vocabulário, gírias, pontuação, emojis, ` +
          `tamanho de frase, estruturas recorrentes e o que ele NUNCA faz. Depois chame \`salvar_perfil\`.`,
      );
    },
  );

  reg(
    "salvar_perfil",
    {
      title: "Salvar documento de perfil",
      description: "Grava a nova versão de um documento de perfil (substitui o conteúdo inteiro).",
      inputSchema: z.object({
        slug: z.string().regex(/^[a-z0-9-]+$/),
        conteudo: z.string().min(1).describe("Documento completo em markdown."),
        titulo: z.string().optional().describe("Só para documentos novos."),
        agente: agenteSchema,
      }),
    },
    async ({ slug, conteudo, titulo, agente }) => {
      const p = await salvarPerfil(slug, { conteudo, titulo, origem: agente });
      return texto(`Perfil "${p.titulo}" atualizado.`);
    },
  );
}
