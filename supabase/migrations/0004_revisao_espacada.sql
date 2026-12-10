-- =============================================================
-- Cérebro — repetição espaçada (itens tipo "memorizar")
-- nivel: 0 = novo/errou · sobe a cada acerto (intervalos crescentes)
-- proxima_revisao: quando o card volta (null = nunca praticado)
-- =============================================================

alter table itens add column if not exists nivel           int not null default 0;
alter table itens add column if not exists proxima_revisao timestamptz;

create index if not exists itens_proxima_revisao_idx
  on itens (proxima_revisao nulls first)
  where tipo = 'memorizar' and not arquivado;

-- Praticar não conta como "editar": não mexe em atualizado_em nem no histórico.
create or replace function itens_antes_update() returns trigger
language plpgsql as $$
begin
  if (old.conteudo, old.titulo, old.tags, old.tipo, old.status)
     is distinct from (new.conteudo, new.titulo, new.tags, new.tipo, new.status) then
    insert into versoes (item_id, tipo, titulo, conteudo, tags, status, editado_por)
    values (old.id, old.tipo, old.titulo, old.conteudo, old.tags, old.status, old.origem);
    new.atualizado_em := now();
  elsif (old.revisado_em, old.acertos, old.erros, old.nivel, old.proxima_revisao)
        is not distinct from (new.revisado_em, new.acertos, new.erros, new.nivel, new.proxima_revisao) then
    new.atualizado_em := now();
  end if;
  return new;
end $$;
