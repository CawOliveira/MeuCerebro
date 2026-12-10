-- =============================================================
-- Cérebro — tarefas, eventos e estudos (flashcards)
-- Dinheiro (valores, pagamentos) fica no app de finanças, não aqui.
-- =============================================================

-- Novos tipos
alter table itens drop constraint if exists itens_tipo_check;
alter table itens add constraint itens_tipo_check check (tipo in (
  'inbox','memoria','conhecimento','nota','ideia','projeto','pessoa','escrita','diario','tarefa','evento','memorizar'
));

-- Campos novos
alter table itens add column if not exists data        timestamptz;   -- prazo (tarefa) ou data (evento)
alter table itens add column if not exists pessoas     text[] not null default '{}';
alter table itens add column if not exists prioridade  text check (prioridade in ('alta','media','baixa'));
alter table itens add column if not exists concluido_em timestamptz;
-- Flashcards (tipo memorizar): título = pergunta, conteúdo = resposta
alter table itens add column if not exists revisado_em timestamptz;
alter table itens add column if not exists acertos     int not null default 0;
alter table itens add column if not exists erros       int not null default 0;

create index if not exists itens_data_idx    on itens (data) where data is not null and not arquivado;
create index if not exists itens_pessoas_idx on itens using gin (pessoas);
create index if not exists itens_projeto_idx on itens (projeto_id) where projeto_id is not null;
