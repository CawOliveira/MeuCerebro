-- =============================================================
-- Cérebro — coach: metas, check-in diário, privacidade
-- Divisão: app de finanças = dinheiro · Cérebro = a pessoa (metas de vida,
-- aprendizado, hábitos, emoções, relações, reflexões).
-- =============================================================

alter table itens drop constraint if exists itens_tipo_check;
alter table itens add constraint itens_tipo_check check (tipo in (
  'inbox','memoria','conhecimento','nota','ideia','projeto','pessoa','escrita','diario',
  'tarefa','evento','memorizar','meta','checkin'
));

-- Check-in: humor e energia de 1 a 5
alter table itens add column if not exists humor   smallint check (humor between 1 and 5);
alter table itens add column if not exists energia smallint check (energia between 1 and 5);
-- Metas: progresso manual (0–100) e vínculo de projetos/tarefas a uma meta
alter table itens add column if not exists progresso smallint check (progresso between 0 and 100);
alter table itens add column if not exists meta_id   uuid references itens(id) on delete set null;
-- Privado: não aparece no Mapa em modo apresentação (para gravar conteúdo)
alter table itens add column if not exists privado boolean not null default false;

create index if not exists itens_meta_idx on itens (meta_id) where meta_id is not null;
create index if not exists itens_checkin_idx on itens (criado_em desc) where tipo = 'checkin';

-- Ideias: proxima_revisao (já existe) passa a ser usada pela incubadora.
-- Ideias antigas entram na fila 14 dias depois de criadas.
update itens set proxima_revisao = criado_em + interval '14 days'
where tipo = 'ideia' and proxima_revisao is null and coalesce(status, 'crua') in ('crua', 'desenvolvendo');
