-- Parcelas de compras anteriores ao app, por fatura: {"2027-01": 350.00, "2027-02": 120.00}.
-- No cartão, saldo_inicial passa a ser só a parte da dívida que ainda não tem fatura definida.
alter table public.contas
  add column faturas_iniciais jsonb not null default '{}'
    check (jsonb_typeof(faturas_iniciais) = 'object'),
  add constraint contas_faturas_so_cartao check (tipo = 'cartao' or faturas_iniciais = '{}');
