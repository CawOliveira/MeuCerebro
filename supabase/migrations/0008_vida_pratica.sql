-- =============================================================
-- Cérebro — vida prática: modelos, conteúdo, lições, informações úteis, hábitos
-- =============================================================

alter table itens drop constraint if exists itens_tipo_check;
alter table itens add constraint itens_tipo_check check (tipo in (
  'inbox','memoria','conhecimento','nota','ideia','projeto','pessoa','escrita','diario',
  'tarefa','evento','memorizar','meta','checkin',
  'modelo','conteudo','licao','info'
));

-- Hábitos (bons para cultivar, ruins para observar/reduzir)
create table if not exists habitos (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  tipo        text not null default 'bom' check (tipo in ('bom','ruim')),
  area        text,                         -- saude, estudo, financas, trabalho, relacoes, mente…
  por_semana  smallint not null default 7 check (por_semana between 1 and 7), -- alvo (hábitos bons)
  meta_id     uuid references itens(id) on delete set null,
  motivo      text not null default '',     -- por que importa / o que ganha ou perde
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);
create unique index if not exists habitos_nome_idx on habitos (lower(nome)) where ativo;

create table if not exists habito_registros (
  id         bigint generated always as identity primary key,
  habito_id  uuid not null references habitos(id) on delete cascade,
  dia        date not null,
  vezes      smallint not null default 1,   -- quantas vezes (útil para hábitos ruins)
  nota       text,                          -- gatilho, contexto, como se sentiu
  origem     text not null default 'voce',
  criado_em  timestamptz not null default now(),
  unique (habito_id, dia)
);
create index if not exists habito_registros_dia_idx on habito_registros (dia desc);

alter table habitos enable row level security;
alter table habito_registros enable row level security;
