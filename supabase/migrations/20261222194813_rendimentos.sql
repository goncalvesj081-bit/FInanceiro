-- Quanto uma caixinha rendeu entre uma atualização de saldo e outra. Negativo quando perdeu valor.
create table public.rendimentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  conta_id uuid not null,
  data date not null check (data between date '2000-01-01' and date '2100-12-31'),
  valor numeric(12, 2) not null check (valor <> 0),
  criado_em timestamptz not null default now(),
  foreign key (conta_id, user_id) references public.contas (id, user_id) on delete cascade
);
create index rendimentos_user_data on public.rendimentos (user_id, data desc);
create index rendimentos_conta on public.rendimentos (conta_id, user_id);

alter table public.rendimentos enable row level security;
create policy "dono" on public.rendimentos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.rendimentos from anon, authenticated;
grant select, insert, update, delete on public.rendimentos to authenticated;
