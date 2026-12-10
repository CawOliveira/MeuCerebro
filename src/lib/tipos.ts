export const TIPOS = [
  "inbox",
  "memoria",
  "conhecimento",
  "nota",
  "ideia",
  "projeto",
  "pessoa",
  "escrita",
  "diario",
  "tarefa",
  "evento",
  "memorizar",
  "meta",
  "checkin",
  "modelo",
  "conteudo",
  "licao",
  "info",
] as const;
export type Tipo = (typeof TIPOS)[number];

export const TIPO_INFO: Record<Tipo, { rotulo: string; emoji: string; descricao: string; status?: string[] }> = {
  inbox: { rotulo: "Inbox", emoji: "📥", descricao: "Entrou e ainda não foi organizado" },
  memoria: { rotulo: "Memórias", emoji: "🧠", descricao: "Fatos sobre você: história, gostos, decisões, rotina" },
  conhecimento: { rotulo: "Conhecimento", emoji: "📚", descricao: "O que você aprendeu (aulas, livros, vídeos), com fonte" },
  nota: { rotulo: "Notas", emoji: "📝", descricao: "Anotações livres" },
  ideia: {
    rotulo: "Ideias",
    emoji: "💡",
    descricao: "Ideias de negócio, conteúdo, projetos — voltam para você decidir",
    status: ["crua", "desenvolvendo", "pausada", "feita", "descartada"],
  },
  projeto: { rotulo: "Projetos e cursos", emoji: "🚀", descricao: "Projetos, cursos, livros — agrupam as anotações", status: ["ativo", "pausado", "concluido"] },
  pessoa: { rotulo: "Pessoas", emoji: "👤", descricao: "Quem é quem na sua vida" },
  escrita: { rotulo: "Escrita", emoji: "✍️", descricao: "Textos seus — base para aprender seu estilo" },
  diario: { rotulo: "Diário", emoji: "📔", descricao: "Brain dump do dia" },
  tarefa: { rotulo: "Tarefas", emoji: "✅", descricao: "Coisas a fazer, com prazo e pessoas", status: ["aberta", "feita"] },
  evento: { rotulo: "Eventos", emoji: "📅", descricao: "O que aconteceu ou vai acontecer (valores ficam no app de finanças)", status: ["agendado", "realizado", "cancelado"] },
  memorizar: { rotulo: "Memorizar", emoji: "🃏", descricao: "Coisas rápidas para decorar" },
  meta: { rotulo: "Metas", emoji: "🎯", descricao: "Objetivos de vida e do trimestre, com o porquê", status: ["ativa", "concluida", "pausada", "abandonada"] },
  checkin: { rotulo: "Check-ins", emoji: "🌡️", descricao: "Como você está: humor, energia e uma frase" },
  modelo: {
    rotulo: "Modelos e respostas",
    emoji: "📨",
    descricao: "Propostas, respostas de orçamento e mensagens que funcionam",
    status: ["funcionou", "testando", "nao-funcionou"],
  },
  conteudo: {
    rotulo: "Conteúdo",
    emoji: "🎬",
    descricao: "Pauta de posts e vídeos: da ideia ao publicado",
    status: ["ideia", "roteiro", "gravado", "publicado"],
  },
  licao: { rotulo: "Lições", emoji: "🧭", descricao: "O que funcionou, o que não, e o que fazer diferente" },
  info: { rotulo: "Informações úteis", emoji: "🗂️", descricao: "Garantias, medidas, contatos, configurações e onde as coisas estão (nunca senhas)" },
};

/** Tipos que nascem privados (não aparecem no Mapa em modo apresentação). */
export const TIPOS_PRIVADOS: Tipo[] = ["checkin", "diario"];

export const PRIORIDADES = ["alta", "media", "baixa"] as const;
export type Prioridade = (typeof PRIORIDADES)[number];

export type Item = {
  id: string;
  tipo: Tipo;
  titulo: string | null;
  conteudo: string;
  tags: string[];
  status: string | null;
  origem: string;
  confianca: "dito" | "deduzido";
  revisao: "ok" | "pendente" | "rejeitado";
  fonte: string | null;
  projeto_id: string | null;
  fixado: boolean;
  arquivado: boolean;
  data: string | null;
  pessoas: string[];
  prioridade: Prioridade | null;
  concluido_em: string | null;
  meta_id: string | null;
  progresso: number | null;
  humor: number | null;
  energia: number | null;
  privado: boolean;
  proxima_revisao: string | null;
  criado_em: string;
  atualizado_em: string;
  score?: number;
};

export type Perfil = {
  slug: string;
  titulo: string;
  descricao: string | null;
  conteudo: string;
  ordem: number;
  atualizado_por: string | null;
  atualizado_em: string;
};

export type Versao = {
  id: number;
  item_id: string;
  tipo: string | null;
  titulo: string | null;
  conteudo: string | null;
  tags: string[] | null;
  status: string | null;
  editado_por: string | null;
  criado_em: string;
};
