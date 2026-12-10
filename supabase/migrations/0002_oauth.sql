-- =============================================================
-- Cérebro — OAuth 2.1 para conectar apps de IA
-- =============================================================

-- Apps registrados (registro dinâmico ou client_id por URL)
create table if not exists oauth_clientes (
  client_id      text primary key,
  nome           text,
  redirect_uris  text[] not null default '{}',
  secret_hash    text,
  criado_em      timestamptz not null default now()
);

-- Códigos de autorização (vida curta, uso único)
create table if not exists oauth_codigos (
  codigo_hash     text primary key,
  client_id       text not null,
  redirect_uri    text not null,
  code_challenge  text not null,
  scope           text,
  resource        text,
  expira_em       timestamptz not null,
  usado           boolean not null default false
);

-- Tokens de acesso e de renovação (guardamos só o hash)
create table if not exists oauth_tokens (
  token_hash  text primary key,
  tipo        text not null check (tipo in ('access','refresh')),
  client_id   text not null,
  scope       text,
  expira_em   timestamptz not null,
  revogado    boolean not null default false,
  criado_em   timestamptz not null default now(),
  ultimo_uso  timestamptz
);
create index if not exists oauth_tokens_client_idx on oauth_tokens (client_id) where not revogado;

alter table oauth_clientes enable row level security;
alter table oauth_codigos  enable row level security;
alter table oauth_tokens   enable row level security;
