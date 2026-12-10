-- =============================================================
-- Cérebro — inferências: contar adiamentos de tarefas e achar possíveis contradições
-- =============================================================

alter table itens add column if not exists adiamentos smallint not null default 0;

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
  -- tarefa empurrada para frente (prazo mudou para depois) conta como adiamento
  if new.tipo = 'tarefa' and old.data is not null and new.data is not null
     and (new.data at time zone 'America/Sao_Paulo')::date > (old.data at time zone 'America/Sao_Paulo')::date then
    new.adiamentos := coalesce(old.adiamentos, 0) + 1;
  end if;
  if (to_jsonb(old) - ignorar) is distinct from (to_jsonb(new) - ignorar) then
    new.atualizado_em := now();
  end if;
  return new;
end $$;

-- Pares parecidos (texto) entre algo recente e algo mais antigo: candidatos a contradição/duplicata
create or replace function possiveis_conflitos(dias int default 14, limiar real default 0.35, limite int default 10)
returns table (novo uuid, antigo uuid, similaridade real)
language sql stable as $$
  select n.id, a.id, similarity(lower(coalesce(n.titulo,'') || ' ' || n.conteudo), lower(coalesce(a.titulo,'') || ' ' || a.conteudo))::real as s
  from itens n
  join itens a
    on a.id <> n.id
   and a.tipo = n.tipo
   and a.atualizado_em < n.atualizado_em - interval '1 day'
   and not a.arquivado
  where n.tipo in ('memoria','info','conhecimento','nota')
    and not n.arquivado
    and n.atualizado_em > now() - make_interval(days => dias)
    and not ('onde-esta' = any(n.tags))
    and similarity(lower(coalesce(n.titulo,'') || ' ' || n.conteudo), lower(coalesce(a.titulo,'') || ' ' || a.conteudo)) > limiar
  order by s desc
  limit limite
$$;
