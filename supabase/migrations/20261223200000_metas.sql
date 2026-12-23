-- Meta de uma caixinha: quanto se quer juntar e, se houver, até quando.
alter table public.contas
  add column meta_valor numeric(12, 2) check (meta_valor > 0),
  add column meta_prazo date check (meta_prazo between date '2000-01-01' and date '2100-12-31'),
  add constraint contas_meta_so_caixinha check (tipo = 'caixinha' or num_nonnulls(meta_valor, meta_prazo) = 0),
  add constraint contas_prazo_pede_meta check (meta_prazo is null or meta_valor is not null);
