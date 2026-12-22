-- Antes da importação: distingue parcela de repetição, aceita estorno e fecha brechas.

revoke all on public.categorias, public.contas, public.lancamentos from authenticated;
grant select, insert, update, delete on public.categorias, public.contas, public.lancamentos to authenticated;

-- "parcela": uma compra dividida. "repeticao": o mesmo valor todo mês.
alter table public.lancamentos add column serie_tipo text;
update public.lancamentos set serie_tipo = 'parcela' where grupo_id is not null;
alter table public.lancamentos add constraint lancamentos_serie_check check (
  num_nulls(grupo_id, serie_tipo, parcela, parcelas) = 4
  or (num_nulls(grupo_id, serie_tipo, parcela, parcelas) = 0
      and serie_tipo in ('parcela', 'repeticao') and parcela between 1 and parcelas)
);

-- Estorno é despesa negativa: todas as somas continuam valendo.
alter table public.lancamentos drop constraint lancamentos_valor_check;
alter table public.lancamentos add constraint lancamentos_valor_check
  check (valor > 0 or (valor < 0 and tipo = 'despesa'));
alter table public.lancamentos add constraint lancamentos_data_check
  check (data between date '2000-01-01' and date '2100-12-31');

-- A categoria precisa ser do mesmo usuário e do mesmo tipo.
alter table public.categorias add constraint categorias_id_user_tipo_key unique (id, user_id, tipo);
alter table public.lancamentos drop constraint lancamentos_categoria_id_user_id_fkey;
alter table public.lancamentos add constraint lancamentos_categoria_fkey
  foreign key (categoria_id, user_id, tipo) references public.categorias (id, user_id, tipo) on delete set null (categoria_id);
drop index public.lancamentos_categoria;
create index lancamentos_categoria on public.lancamentos (categoria_id, user_id, tipo);

-- "Nubank" e "nubank " são o mesmo nome.
create unique index categorias_nome_unico on public.categorias (user_id, tipo, lower(btrim(nome)));
create unique index contas_nome_unico on public.contas (user_id, lower(btrim(nome)));
