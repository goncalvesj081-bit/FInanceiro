-- Categorias, contas e lançamentos. Cada linha pertence a um usuário e só ele a enxerga.

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('despesa', 'receita')),
  nome text not null check (length(btrim(nome)) between 1 and 60),
  limite_mensal numeric(12, 2) check (limite_mensal > 0),
  criado_em timestamptz not null default now(),
  unique (user_id, tipo, nome),
  unique (id, user_id)
);

create table public.contas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome text not null check (length(btrim(nome)) between 1 and 60),
  criado_em timestamptz not null default now(),
  unique (user_id, nome),
  unique (id, user_id)
);

create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('despesa', 'receita')),
  data date not null,
  valor numeric(12, 2) not null check (valor > 0),
  descricao text not null default '' check (length(descricao) <= 200),
  categoria_id uuid,
  conta_id uuid,
  -- Parcelas e repetições de um mesmo lançamento compartilham o grupo.
  grupo_id uuid,
  parcela smallint,
  parcelas smallint,
  -- Identifica a linha vinda da planilha, para importar de novo sem duplicar.
  chave_importacao text,
  criado_em timestamptz not null default now(),
  -- A chave composta impede usar categoria ou conta de outro usuário.
  foreign key (categoria_id, user_id) references public.categorias (id, user_id) on delete set null (categoria_id),
  foreign key (conta_id, user_id) references public.contas (id, user_id) on delete set null (conta_id),
  unique (user_id, chave_importacao)
);

create index lancamentos_user_data on public.lancamentos (user_id, data desc);
create index lancamentos_categoria on public.lancamentos (categoria_id, user_id);
create index lancamentos_conta on public.lancamentos (conta_id, user_id);

alter table public.categorias enable row level security;
alter table public.contas enable row level security;
alter table public.lancamentos enable row level security;

create policy "dono" on public.categorias for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dono" on public.contas for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dono" on public.lancamentos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.categorias, public.contas, public.lancamentos from anon;
grant select, insert, update, delete on public.categorias, public.contas, public.lancamentos to authenticated;
