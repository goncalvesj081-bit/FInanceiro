-- Caixinha: dinheiro guardado, com saldo próprio e fora do disponível na conta.
alter table public.contas drop constraint contas_tipo_check;
alter table public.contas add constraint contas_tipo_check check (tipo in ('conta', 'cartao', 'caixinha'));
