-- Rode inteiro no editor SQL do Supabase. Termina em erro de propósito, com "RESULTADO ...",
-- para desfazer tudo. Qualquer FALHA na mensagem é um problema.
begin;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@t.t'), ('00000000-0000-0000-0000-00000000000b', 'b@t.t');
create temp table r (n serial, t text, v text);
grant all on r to authenticated;
grant usage on sequence r_n_seq to authenticated;
create function pg_temp.tentar(nome text, comando text, esperado boolean) returns void language plpgsql as $f$
begin
  execute comando;
  insert into r (t, v) values (nome, case when esperado then 'ok' else 'FALHA: aceitou' end);
exception when others then
  insert into r (t, v) values (nome, case when esperado then 'FALHA: ' || sqlerrm else 'ok' end);
end $f$;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
insert into categorias (id, tipo, nome) values ('00000000-0000-0000-0000-0000000000c1', 'despesa', 'X');
insert into contas (id, nome) values ('00000000-0000-0000-0000-0000000000d1', 'Corrente');
insert into contas (id, nome, tipo, dia_fechamento, dia_vencimento, acompanhar_desde) values ('00000000-0000-0000-0000-0000000000d2', 'Cartão', 'cartao', 25, 5, '2026-01-01');
select pg_temp.tentar(t, c, e) from (values
  ('despesa', $$insert into lancamentos(tipo,data,valor,categoria_id,conta_id,fatura_mes) values('despesa','2026-01-01',10,'00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000d2','2026-02-01')$$, true),
  ('estorno', $$insert into lancamentos(tipo,data,valor) values('despesa','2026-01-01',-10)$$, true),
  ('receita negativa', $$insert into lancamentos(tipo,data,valor) values('receita','2026-01-01',-10)$$, false),
  ('valor zero', $$insert into lancamentos(tipo,data,valor) values('despesa','2026-01-01',0)$$, false),
  ('ano 0202', $$insert into lancamentos(tipo,data,valor) values('despesa','0202-01-01',1)$$, false),
  ('receita em categoria de despesa', $$insert into lancamentos(tipo,data,valor,categoria_id) values('receita','2026-01-01',1,'00000000-0000-0000-0000-0000000000c1')$$, false),
  ('serie valida', $$insert into lancamentos(tipo,data,valor,grupo_id,serie_tipo,parcela,parcelas) values('despesa','2026-01-01',1,gen_random_uuid(),'parcela',1,3)$$, true),
  ('parcela 5 de 3', $$insert into lancamentos(tipo,data,valor,grupo_id,serie_tipo,parcela,parcelas) values('despesa','2026-01-01',1,gen_random_uuid(),'parcela',5,3)$$, false),
  ('serie incompleta', $$insert into lancamentos(tipo,data,valor,parcela,parcelas) values('despesa','2026-01-01',1,1,3)$$, false),
  ('conta com nome repetido', $$insert into contas(nome) values('corrente ')$$, false),
  ('cartao sem vencimento', $$insert into contas(nome,tipo,dia_fechamento,acompanhar_desde) values('C2','cartao',5,'2026-01-01')$$, false),
  ('caixinha', $$insert into contas(nome,tipo,saldo_inicial,acompanhar_desde) values('Praia','caixinha',10,'2026-01-01')$$, true),
  ('caixinha com limite', $$insert into contas(nome,tipo,limite) values('P2','caixinha',10)$$, false),
  ('caixinha com meta', $$insert into contas(nome,tipo,meta_valor,meta_prazo) values('M1','caixinha',500,'2027-06-30')$$, true),
  ('meta zero', $$insert into contas(nome,tipo,meta_valor) values('M2','caixinha',0)$$, false),
  ('prazo sem meta', $$insert into contas(nome,tipo,meta_prazo) values('M3','caixinha','2027-06-30')$$, false),
  ('meta em conta', $$insert into contas(nome,meta_valor) values('M4',10)$$, false),
  ('conta com faturas antigas', $$insert into contas(nome,faturas_iniciais) values('P3','{"2026-01":1}')$$, false),
  ('fatura fora do dia 1', $$insert into lancamentos(tipo,data,valor,fatura_mes) values('despesa','2026-01-01',1,'2026-02-02')$$, false),
  ('pagamento de fatura', $$insert into transferencias(data,valor,de_conta_id,para_conta_id,fatura_mes) values('2026-02-05',10,'00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000d2','2026-02-01')$$, true),
  ('transferencia para a mesma conta', $$insert into transferencias(data,valor,de_conta_id,para_conta_id) values('2026-02-05',10,'00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-0000000000d1')$$, false),
  ('rendimento', $$insert into rendimentos(conta_id,data,valor) values('00000000-0000-0000-0000-0000000000d1','2026-02-05',1.5)$$, true),
  ('rendimento zero', $$insert into rendimentos(conta_id,data,valor) values('00000000-0000-0000-0000-0000000000d1','2026-02-05',0)$$, false),
  ('orcamento total', $$insert into orcamentos(mes,valor) values('2026-02-01',100)$$, true),
  ('orcamento total repetido', $$insert into orcamentos(mes,valor) values('2026-02-01',200)$$, false),
  ('orcamento regravado', $$insert into orcamentos(mes,valor,categoria_id) values('2026-02-01',300,null),('2026-02-01',50,'00000000-0000-0000-0000-0000000000c1') on conflict (user_id,mes,categoria_id) do update set valor=excluded.valor$$, true),
  ('orcamento atualizou', $$do $x$ begin assert (select sum(valor)=350 and count(*)=2 from orcamentos); end $x$ $$, true),
  ('orcamento fora do dia 1', $$insert into orcamentos(mes,valor) values('2026-02-02',1)$$, false),
  ('orcamento negativo', $$insert into orcamentos(mes,valor) values('2026-03-01',-1)$$, false),
  ('excluir conta com transferencia', $$delete from contas where nome='Corrente'$$, false),
  ('excluir categoria em uso', $$delete from categorias$$, true),
  ('lancamento sobrevive', $$do $x$ begin assert (select count(*)=1 from lancamentos where conta_id is not null and categoria_id is null); end $x$ $$, true),
  ('orcamento da categoria some com ela', $$do $x$ begin assert (select count(*)=1 from orcamentos); end $x$ $$, true),
  ('truncate', $$truncate transferencias$$, false)
) x (t, c, e);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select pg_temp.tentar(t, c, e) from (values
  ('B nao ve nada de A', $$do $x$ begin assert (select count(*) from lancamentos)+(select count(*) from contas)+(select count(*) from transferencias)=0; end $x$ $$, true),
  ('B transfere para conta de A', $$insert into transferencias(data,valor,para_conta_id) values('2026-02-05',10,'00000000-0000-0000-0000-0000000000d2')$$, false),
  ('B nao ve rendimentos de A', $$do $x$ begin assert (select count(*) from rendimentos)=0; end $x$ $$, true),
  ('B lanca rendimento em conta de A', $$insert into rendimentos(conta_id,data,valor) values('00000000-0000-0000-0000-0000000000d1','2026-02-05',1)$$, false),
  ('B nao ve orcamento de A', $$do $x$ begin assert (select count(*) from orcamentos)=0; end $x$ $$, true),
  ('B planeja como A', $$insert into orcamentos(user_id,mes,valor) values('00000000-0000-0000-0000-00000000000a','2026-05-01',1)$$, false),
  ('B grava como A', $$insert into transferencias(user_id,data,valor,para_conta_id) values('00000000-0000-0000-0000-00000000000a','2026-02-05',10,'00000000-0000-0000-0000-0000000000d2')$$, false)
) x (t, c, e);
reset role;
select pg_temp.tentar('excluir usuario apaga os dados dele', $$delete from auth.users where id='00000000-0000-0000-0000-00000000000a'$$, true);
do $$ begin raise exception 'RESULTADO % ok, falhas: %', (select count(*) from r where v = 'ok'), (select coalesce(string_agg(t || ' (' || v || ')', '; '), 'nenhuma') from r where v <> 'ok'); end $$;
rollback;
