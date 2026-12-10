-- =============================================================
-- Cérebro — busca devolve os campos novos + ligações por significado
-- =============================================================

drop function if exists buscar_itens(text, vector, text[], boolean, int);

create or replace function buscar_itens(
  q text,
  q_emb vector(1536) default null,
  filtro_tipos text[] default null,
  incluir_arquivados boolean default false,
  limite int default 20
) returns table (
  id uuid, tipo text, titulo text, conteudo text, tags text[], status text,
  origem text, confianca text, revisao text, fonte text, projeto_id uuid, fixado boolean, arquivado boolean,
  data timestamptz, pessoas text[], prioridade text, concluido_em timestamptz,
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
  select b.id, b.tipo, b.titulo, b.conteudo, b.tags, b.status, b.origem, b.confianca, b.revisao,
         b.fonte, b.projeto_id, b.fixado, b.arquivado, b.data, b.pessoas, b.prioridade, b.concluido_em,
         b.criado_em, b.atualizado_em,
         (b.s_texto + b.s_trgm + b.s_vetor * 1.5 + case when lower(q) = any(b.tags) then 1 else 0 end)::real as score
  from base b
  where b.s_texto > 0 or b.s_trgm > 0.3 or b.s_vetor > 0.4 or lower(q) = any(b.tags)
  order by score desc
  limit limite;
$$;

-- atualizado_em só muda em edição de verdade (não ao gerar vetor nem ao praticar)
create or replace function itens_antes_update() returns trigger
language plpgsql as $$
declare
  ignorar text[] := array['embedding','busca','atualizado_em','revisado_em','acertos','erros','nivel','proxima_revisao'];
begin
  if (old.conteudo, old.titulo, old.tags, old.tipo, old.status)
     is distinct from (new.conteudo, new.titulo, new.tags, new.tipo, new.status) then
    insert into versoes (item_id, tipo, titulo, conteudo, tags, status, editado_por)
    values (old.id, old.tipo, old.titulo, old.conteudo, old.tags, old.status, old.origem);
  end if;
  if (to_jsonb(old) - ignorar) is distinct from (to_jsonb(new) - ignorar) then
    new.atualizado_em := now();
  end if;
  return new;
end $$;

-- Para o mapa: cada item ligado aos K mais parecidos em significado (acima do limiar)
create or replace function ligacoes_semanticas(k int default 3, limiar real default 0.5)
returns table (a uuid, b uuid, similaridade real)
language sql stable as $$
  select i.id, v.id, v.sim
  from itens i
  cross join lateral (
    select j.id, (1 - (j.embedding <=> i.embedding))::real as sim
    from itens j
    where j.id <> i.id and j.embedding is not null and not j.arquivado and j.revisao <> 'rejeitado'
    order by j.embedding <=> i.embedding
    limit k
  ) v
  where i.embedding is not null and not i.arquivado and i.revisao <> 'rejeitado'
    and v.sim >= limiar
    and i.id < v.id;
$$;
