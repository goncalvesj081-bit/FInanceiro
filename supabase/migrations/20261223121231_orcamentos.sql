-- Quanto se planeja gastar. Cada linha vale do mês dela em diante, até a próxima linha da
-- mesma categoria. Sem categoria, é o total do mês. Zero encerra o planejamento.
create table public.orcamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mes date not null check (extract(day from mes) = 1 and mes between date '2000-01-01' and date '2100-12-31'),
  categoria_id uuid,
  valor numeric(12, 2) not null check (valor >= 0),
  criado_em timestamptz not null default now(),
  unique nulls not distinct (user_id, mes, categoria_id),
  foreign key (categoria_id, user_id) references public.categorias (id, user_id) on delete cascade
);
create index orcamentos_categoria on public.orcamentos (categoria_id, user_id);

alter table public.orcamentos enable row level security;
create policy "dono" on public.orcamentos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.orcamentos from anon, authenticated;
grant select, insert, update, delete on public.orcamentos to authenticated;

-- O limite por categoria vira orçamento. A coluna antiga fica, mas o app não a usa mais.
insert into public.orcamentos (user_id, mes, categoria_id, valor)
select user_id, date '2000-01-01', id, limite_mensal from public.categorias
where limite_mensal is not null and tipo = 'despesa';
