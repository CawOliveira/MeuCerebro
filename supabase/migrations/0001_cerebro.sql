-- =============================================================
-- Cérebro — schema inicial
-- Rode no Supabase: SQL Editor > cole tudo > Run
-- =============================================================

create extension if not exists pg_trgm;
create extension if not exists vector;

-- -------------------------------------------------------------
-- ITENS: tudo que entra no cérebro (memórias, notas, ideias...)
-- -------------------------------------------------------------
create table if not exists itens (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null default 'inbox'
                check (tipo in ('inbox','memoria','conhecimento','nota','ideia','projeto','pessoa','escrita','diario','tarefa')),
  titulo        text,
  conteudo      text not null,
  tags          text[] not null default '{}',
  status        text,                          -- ideia: crua/desenvolvendo/feita · projeto: ativo/pausado/concluido · tarefa: aberta/feita
  origem        text not null default 'voce',  -- 'voce' ou o nome do agente/app que salvou
  confianca     text not null default 'dito'
                check (confianca in ('dito','deduzido')),   -- dito = você afirmou · deduzido = a IA concluiu
  revisao       text not null default 'ok'
                check (revisao in ('ok','pendente','rejeitado')),
  fonte         text,                          -- link, conversa, livro...
  projeto_id    uuid references itens(id) on delete set null,
  fixado        boolean not null default false,
  arquivado     boolean not null default false,
  embedding     vector(1536),
  busca         tsvector generated always as (
                  setweight(to_tsvector('portuguese', coalesce(titulo, '')), 'A') ||
                  setweight(to_tsvector('portuguese', conteudo), 'B')
                ) stored,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists itens_busca_idx      on itens using gin (busca);
create index if not exists itens_tags_idx       on itens using gin (tags);
create index if not exists itens_tipo_idx       on itens (tipo, atualizado_em desc);
create index if not exists itens_revisao_idx    on itens (revisao) where revisao = 'pendente';
create index if not exists itens_conteudo_trgm  on itens using gin (conteudo gin_trgm_ops);

-- -------------------------------------------------------------
-- VERSÕES: histórico de toda edição (nada se perde)
-- -------------------------------------------------------------
create table if not exists versoes (
  id          bigint generated always as identity primary key,
  item_id     uuid not null references itens(id) on delete cascade,
  tipo        text,
  titulo      text,
  conteudo    text,
  tags        text[],
  status      text,
  editado_por text,
  criado_em   timestamptz not null default now()
);
create index if not exists versoes_item_idx on versoes (item_id, criado_em desc);

-- -------------------------------------------------------------
-- PERFIL: documentos vivos sobre você, lidos pelos agentes
-- -------------------------------------------------------------
create table if not exists perfil (
  slug            text primary key,
  titulo          text not null,
  descricao       text,
  conteudo        text not null default '',
  ordem           int not null default 0,
  atualizado_por  text,
  atualizado_em   timestamptz not null default now()
);

insert into perfil (slug, titulo, descricao, ordem) values
  ('quem-sou-eu',        'Quem sou eu',          'Fatos centrais: quem você é, o que faz, objetivos, valores.', 1),
  ('estilo-de-escrita',  'Meu estilo de escrita','Tom, vocabulário, gírias, tamanho de frase, o que nunca usar. Com exemplos.', 2),
  ('como-eu-penso',      'Como eu penso',        'Jeito de decidir, prioridades, manias, como gosto de receber informação.', 3),
  ('preferencias',       'Preferências',         'Gostos, ferramentas, formatos preferidos, o que evitar.', 4)
on conflict (slug) do nothing;

-- -------------------------------------------------------------
-- Triggers: atualizado_em + histórico automático
-- -------------------------------------------------------------
create or replace function itens_antes_update() returns trigger
language plpgsql as $$
begin
  if (old.conteudo, old.titulo, old.tags, old.tipo, old.status)
     is distinct from (new.conteudo, new.titulo, new.tags, new.tipo, new.status) then
    insert into versoes (item_id, tipo, titulo, conteudo, tags, status, editado_por)
    values (old.id, old.tipo, old.titulo, old.conteudo, old.tags, old.status, old.origem);
  end if;
  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists itens_antes_update on itens;
create trigger itens_antes_update before update on itens
  for each row execute function itens_antes_update();

-- -------------------------------------------------------------
-- BUSCA híbrida: texto (português) + parecido (trigram) + significado (vetor)
-- -------------------------------------------------------------
create or replace function buscar_itens(
  q text,
  q_emb vector(1536) default null,
  filtro_tipos text[] default null,
  incluir_arquivados boolean default false,
  limite int default 20
) returns table (
  id uuid, tipo text, titulo text, conteudo text, tags text[], status text,
  origem text, confianca text, revisao text, fixado boolean,
  criado_em timestamptz, atualizado_em timestamptz, score real
)
language sql stable as $$
  with base as (
    select i.*,
      coalesce(ts_rank(i.busca, websearch_to_tsquery('portuguese', q)), 0) * 2 as s_texto,
      word_similarity(lower(q), lower(coalesce(i.titulo, '') || ' ' || left(i.conteudo, 2000))) as s_trgm,
      case when q_emb is not null and i.embedding is not null
           then 1 - (i.embedding <=> q_emb) else 0 end as s_vetor
    from itens i
    where (incluir_arquivados or not i.arquivado)
      and i.revisao <> 'rejeitado'
      and (filtro_tipos is null or i.tipo = any(filtro_tipos))
  )
  select b.id, b.tipo, b.titulo, b.conteudo, b.tags, b.status, b.origem, b.confianca,
         b.revisao, b.fixado, b.criado_em, b.atualizado_em,
         (b.s_texto + b.s_trgm + b.s_vetor + case when lower(q) = any(b.tags) then 1 else 0 end)::real as score
  from base b
  where b.s_texto > 0 or b.s_trgm > 0.3 or b.s_vetor > 0.35 or lower(q) = any(b.tags)
  order by score desc
  limit limite;
$$;

-- -------------------------------------------------------------
-- PARECIDOS: usado para não duplicar quando agentes salvam
-- -------------------------------------------------------------
create or replace function itens_parecidos(
  texto text,
  q_emb vector(1536) default null,
  limite int default 3
) returns table (id uuid, tipo text, titulo text, conteudo text, similaridade real)
language sql stable as $$
  select i.id, i.tipo, i.titulo, i.conteudo,
    greatest(
      similarity(lower(i.conteudo), lower(texto)),
      case when q_emb is not null and i.embedding is not null then 1 - (i.embedding <=> q_emb) else 0 end
    )::real as similaridade
  from itens i
  where not i.arquivado and i.revisao <> 'rejeitado'
  order by similaridade desc
  limit limite;
$$;

-- -------------------------------------------------------------
-- Segurança: só o servidor (service role) acessa.
-- RLS ligado e sem políticas = ninguém com a chave pública lê nada.
-- -------------------------------------------------------------
alter table itens   enable row level security;
alter table versoes enable row level security;
alter table perfil  enable row level security;
