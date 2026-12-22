-- Saldo de contas, cartões, faturas e transferências.

alter table public.contas
  add column tipo text not null default 'conta' check (tipo in ('conta', 'cartao')),
  add column limite numeric(12, 2) check (limite > 0),
  add column dia_fechamento smallint check (dia_fechamento between 1 and 31),
  add column dia_vencimento smallint check (dia_vencimento between 1 and 31),
  -- No cartão é negativo: o que já se devia ao começar a acompanhar.
  add column saldo_inicial numeric(12, 2) not null default 0,
  add column acompanhar_desde date check (acompanhar_desde between date '2000-01-01' and date '2100-12-31'),
  add constraint contas_campos_do_tipo check (
    case tipo
      when 'cartao' then num_nulls(dia_fechamento, dia_vencimento, acompanhar_desde) = 0 and saldo_inicial <= 0
      else num_nonnulls(limite, dia_fechamento, dia_vencimento) = 0
    end
  );

-- Mês em que a fatura vence, sempre no dia 1. Fica gravado na compra para que mudar
-- o dia de fechamento não altere faturas antigas. A fatura em si é calculada.
alter table public.lancamentos
  add column fatura_mes date check (extract(day from fatura_mes) = 1),
  add constraint lancamentos_fatura_so_despesa check (fatura_mes is null or tipo = 'despesa');

-- Fora de lancamentos de propósito: pagar a fatura nunca conta como despesa.
create table public.transferencias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data date not null check (data between date '2000-01-01' and date '2100-12-31'),
  valor numeric(12, 2) not null check (valor > 0),
  de_conta_id uuid, -- nulo quando a conta de origem não é acompanhada
  para_conta_id uuid not null,
  fatura_mes date check (extract(day from fatura_mes) = 1),
  criado_em timestamptz not null default now(),
  check (de_conta_id is null or de_conta_id <> para_conta_id),
  -- Excluir uma conta com transferências mudaria o saldo da outra, então é impedido.
  foreign key (de_conta_id, user_id) references public.contas (id, user_id),
  foreign key (para_conta_id, user_id) references public.contas (id, user_id)
);
create index transferencias_user_data on public.transferencias (user_id, data desc);
create index transferencias_de on public.transferencias (de_conta_id, user_id);
create index transferencias_para on public.transferencias (para_conta_id, user_id);

alter table public.transferencias enable row level security;
create policy "dono" on public.transferencias for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.transferencias from anon, authenticated;
grant select, insert, update, delete on public.transferencias to authenticated;
