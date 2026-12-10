-- =============================================================
-- Cérebro — avaliações periódicas (roda da vida), para comparar no tempo
-- =============================================================
create table if not exists avaliacoes (
  id         uuid primary key default gen_random_uuid(),
  tipo       text not null default 'roda_da_vida',
  notas      jsonb not null,           -- { "saude": 7, "carreira": 5, ... } (0–10)
  foco       text,                     -- área escolhida para melhorar
  reflexao   text not null default '',
  origem     text not null default 'voce',
  criado_em  timestamptz not null default now()
);
create index if not exists avaliacoes_tipo_idx on avaliacoes (tipo, criado_em desc);
alter table avaliacoes enable row level security;
