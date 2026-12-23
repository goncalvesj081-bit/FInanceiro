import test from "node:test";
import { deepEqual, equal, ok, throws } from "node:assert/strict";
import * as c from "../calculos.js";

const cartao = (o) => ({ id: "k", dia_fechamento: 25, dia_vencimento: 5, limite: 1000, saldo_inicial: 0, acompanhar_desde: "2026-01-01", ...o });
const desp = (data, valor, o) => ({ tipo: "despesa", data, valor, conta_id: "k", ...o });

test("valores digitados", () => {
  for (const [t, v] of [["1.234,56", 1234.56], ["1234,5", 1234.5], ["1234.56", 1234.56], ["1.234", 1234], ["R$ 10", 10], ["0", null], ["-5", null], ["abc", null], ["", null]]) equal(c.lerValor(t), v, t);
});
test("dividir não perde centavos", () => {
  deepEqual(c.dividir(100, 3), [33.34, 33.33, 33.33]);
  for (const [v, n] of [[0.05, 3], [999.99, 7], [1234.56, 60]]) equal(c.soma(c.dividir(v, n).map((valor) => ({ valor }))), v);
});
test("somar meses respeita meses curtos e a virada do ano", () => {
  equal(c.somarMeses("2026-01-31", 1), "2026-02-28");
  equal(c.somarMeses("2026-01-31", 2), "2026-03-31");
  equal(c.somarMeses("2026-12-10", 1), "2027-01-10");
  equal(c.somarMesAno("2026-01", -1), "2025-12");
});
test("datas da planilha", () => {
  equal(c.lerDataPlanilha("5/3/2026"), "2026-03-05");
  equal(c.lerDataPlanilha("05/03"), "2026-03-05");
  equal(c.lerDataPlanilha(46022), "2025-12-31");
  equal(c.lerDataPlanilha("31/02/2026"), null);
});
test("importação: estornos entram, repetidas contam, inválidas são apontadas", () => {
  const L = (o) => ({ DATA: "05/12/2026", CATEGORIA: "Outros", CONTA: "Nubank", ESTABELECIMENTO: "x", ...o });
  const r = c.converterPlanilha([L({ VALOR: 100 }), L({ VALOR: -30 }), L({ VALOR: "-R$ 1.030,50" }), L({ VALOR: 0 }), L({ VALOR: 100 }), {}, L({ VALOR: 5, DATA: "x" }), L({ VALOR: 5, DATA: "01/01/0202" })], "despesa");
  deepEqual(r.itens.map((i) => i.valor), [100, -30, -1030.5, 100]);
  deepEqual(r.ignoradas, [5, 8, 9]);
  equal(new Set(r.itens.map((i) => i.chave)).size, 4);
  deepEqual(c.converterPlanilha([L({ VALOR: -5 })], "receita").ignoradas, [2]);
});
test("resumo, valor por dia e comparação", () => {
  const ls = [{ tipo: "receita", data: "2026-12-05", valor: 1000 }, desp("2026-12-10", 300), desp("2026-12-11", -100), desp("2026-11-10", 50), desp("2026-11-25", 500)];
  deepEqual(c.resumo(ls, "2026-12"), { quantidade: 3, entrou: 1000, saiu: 200, saldo: 800 });
  equal(c.porDia(800, "2026-12-22"), 80);
  equal(c.comparar(ls, "2026-12", 22), 150);
  equal(c.comparar(ls, "2026-11", 31), null);
});
test("saldo da conta", () => {
  const conta = { id: "a", saldo_inicial: 100, acompanhar_desde: "2026-12-10" };
  const ls = [desp("2026-12-09", 50, { conta_id: "a" }), desp("2026-12-10", 30, { conta_id: "a" }), desp("2026-12-31", 99, { conta_id: "a" }), { tipo: "receita", data: "2026-12-12", valor: 500, conta_id: "a" }, desp("2026-12-12", 7)];
  const ts = [{ data: "2026-12-15", valor: 200, de_conta_id: "a", para_conta_id: "k" }, { data: "2026-12-15", valor: 20, de_conta_id: "b", para_conta_id: "a" }];
  equal(c.saldoConta(conta, ls, ts, "2026-12-22"), 390);
  equal(c.saldoConta({ ...conta, acompanhar_desde: null }, ls, ts, "2026-12-22"), null);
});
test("rendimentos entram no saldo e no extrato, por período", () => {
  const k = { id: "p", saldo_inicial: 800, acompanhar_desde: "2026-12-01" };
  const ts = [{ id: 1, data: "2026-12-10", valor: 200, de_conta_id: "a", para_conta_id: "p" }], rs = [{ conta_id: "p", data: "2026-12-10", valor: 10 }, { conta_id: "p", data: "2026-12-20", valor: -5 }, { conta_id: "x", data: "2026-12-20", valor: 99 }];
  equal(c.saldoConta(k, [], ts, "2026-12-22", rs), 1005);
  equal(c.saldoConta(k, [], ts, "2026-12-15", rs), 1010);
  deepEqual(c.extratoCaixinha(k, ts, rs).map((x) => [x.especie, x.saldo, x.desde, x.porcentagem && +x.porcentagem.toFixed(2)]), [["rendeu", 1005, "2026-12-10", -0.5], ["rendeu", 1010, "2026-12-01", 1], ["guardou", 1000, undefined, undefined]]);
});
test("orçamento: a linha mais recente vale, e zero encerra", () => {
  const os = [{ mes: "2026-10-01", categoria_id: null, valor: 100 }, { mes: "2026-12-01", categoria_id: null, valor: 0 }, { mes: "2026-10-01", categoria_id: "a", valor: 40 }];
  deepEqual(["2026-09", "2026-10", "2026-11", "2026-12"].map((m) => c.planejado(os, m)), [null, 100, 100, null]);
  equal(c.planejado(os, "2027-05", "a"), 40);
});
test("orçamento: gravar só um mês preserva os outros; em diante iguala os seguintes", () => {
  const os = [{ mes: "2026-10-01", categoria_id: null, valor: 100 }];
  deepEqual(c.gravarOrcamento(os, "2026-12", new Map([[null, 150], ["a", null]]), true), [{ mes: "2026-12-01", categoria_id: null, valor: 150 }, { mes: "2027-01-01", categoria_id: null, valor: 100 }]);
  const exc = [...os, { mes: "2026-12-01", categoria_id: null, valor: 150 }, { mes: "2027-01-01", categoria_id: null, valor: 100 }];
  deepEqual(c.gravarOrcamento(exc, "2026-12", new Map([[null, 200]]), true), [{ mes: "2026-12-01", categoria_id: null, valor: 200 }]);
  deepEqual(c.gravarOrcamento(exc, "2026-12", new Map([[null, 150]]), false), [{ mes: "2027-01-01", categoria_id: null, valor: 150 }]);
  deepEqual(c.gravarOrcamento(os, "2026-11", new Map([[null, 100]]), false), []);
});
test("restaurar não duplica o orçamento do mesmo mês e categoria", () => {
  const base = { contas: [], lancamentos: [], transferencias: [] }, cat = { id: "c1", tipo: "despesa", nome: "Lazer" };
  const copia = { formato: "financeiro", versao: 1, ...base, categorias: [cat], orcamentos: [{ id: "o1", mes: "2026-12-01", categoria_id: "c1", valor: 5 }, { id: "o2", mes: "2026-12-01", categoria_id: null, valor: 9 }] };
  const atual = { ...base, categorias: [{ ...cat, id: "z" }], orcamentos: [{ id: "q", mes: "2026-12-01", categoria_id: "z", valor: 7 }] };
  deepEqual(c.planejarRestauracao(copia, atual, (x) => `novo-${x}`).inserir.orcamentos, [{ id: "novo-o2", mes: "2026-12-01", categoria_id: null, valor: 9 }]);
});
test("projeção: cartão sai no vencimento, sem contar a compra duas vezes", () => {
  const contas = [{ id: "a", tipo: "conta", saldo_inicial: 1000, acompanhar_desde: "2026-12-01" }, { id: "s", tipo: "conta", acompanhar_desde: null }, { id: "p", tipo: "caixinha", saldo_inicial: 50, acompanhar_desde: "2026-12-01" },
    { id: "k", tipo: "cartao", saldo_inicial: 0, dia_fechamento: 19, dia_vencimento: 25, acompanhar_desde: "2026-11-19", faturas_iniciais: { "2026-12": 300, "2027-01": 200 } }];
  const L = (tipo, data, valor, conta_id = "a", x = {}) => ({ tipo, data, valor, conta_id, ...x });
  const lancamentos = [L("despesa", "2026-12-20", 100), L("receita", "2027-01-05", 2000), L("despesa", "2026-12-28", 900, null), L("despesa", "2026-12-30", 80, "k", { fatura_mes: "2027-01-01" }), L("despesa", "2026-12-29", 7, "s")];
  const transferencias = [{ data: "2026-12-22", valor: 100, de_conta_id: "a", para_conta_id: "k", fatura_mes: "2026-12-01" }, { data: "2027-01-10", valor: 40, de_conta_id: "a", para_conta_id: "p" }];
  const p = c.projetar({ contas, lancamentos, transferencias }, "2026-12-22", 2), [d, j] = p.meses;
  equal(p.inicial, 800);
  deepEqual(p.eventos.map((e) => [e.data, e.efeito, e.saldo, e.certo]), [["2026-12-25", -200, 600, true], ["2026-12-28", -900, -300, false], ["2027-01-05", 2000, 1700, false], ["2027-01-10", -40, 1660, true], ["2027-01-25", -280, 1380, false]]);
  deepEqual([d.entra, d.sai, d.final, d.menor], [0, 1100, -300, { data: "2026-12-28", saldo: -300 }]);
  deepEqual([j.entra, j.sai, j.final, j.menor.saldo, p.fora.length], [2000, 320, 1380, -300, 1]);
});
test("projeção: fatura vencida sai hoje, pagamento agendado não desconta em dobro, e sem saldo não há projeção", () => {
  const k = { id: "k", tipo: "cartao", saldo_inicial: 0, dia_fechamento: 19, dia_vencimento: 25, acompanhar_desde: "2026-11-19", faturas_iniciais: { "2026-12": 300 } }, a = { id: "a", tipo: "conta", saldo_inicial: 500, acompanhar_desde: "2026-12-01" };
  const base = { contas: [a, k], lancamentos: [], transferencias: [] };
  deepEqual(c.projetar(base, "2026-12-28", 1).meses[0].menor, { data: "2026-12-28", saldo: 200 });
  const agendado = { ...base, transferencias: [{ data: "2026-12-24", valor: 300, de_conta_id: "a", para_conta_id: "k", fatura_mes: "2026-12-01" }] };
  deepEqual(c.projetar(agendado, "2026-12-22", 1).eventos.map((e) => [e.data, e.efeito]), [["2026-12-24", -300]]);
  equal(c.projetar({ ...base, contas: [k] }, "2026-12-22"), null);
});
test("histórico do saldo começa quando todas as contas têm saldo", () => {
  const contas = [{ id: "a", tipo: "conta", saldo_inicial: 100, acompanhar_desde: "2026-08-10" }, { id: "b", tipo: "conta", saldo_inicial: 50, acompanhar_desde: "2026-10-15" }];
  const lancamentos = [{ tipo: "despesa", data: "2026-11-02", valor: 30, conta_id: "a" }];
  deepEqual(c.historicoSaldo({ contas, lancamentos, transferencias: [] }, "2026-12-22"), [{ data: "2026-10-31", saldo: 150 }, { data: "2026-11-30", saldo: 120 }, { data: "2026-12-22", saldo: 120 }]);
  deepEqual(c.historicoSaldo({ contas: [], lancamentos, transferencias: [] }, "2026-12-22"), []);
});
test("compromissos: fatura no vencimento, conta na data, parcelas sem repetir a fatura atual", () => {
  const k = { id: "k", tipo: "cartao", saldo_inicial: -90, dia_fechamento: 19, dia_vencimento: 25, acompanhar_desde: "2026-11-19", faturas_iniciais: { "2026-12": 300, "2027-01": 200, "2027-02": 100 } };
  const L = (data, valor, conta_id, x = {}) => ({ tipo: "despesa", data, valor, conta_id, ...x });
  const lancamentos = [L("2026-12-21", 40, "k", { fatura_mes: "2027-01-01", serie_tipo: "parcela" }), L("2027-01-21", 40, "k", { fatura_mes: "2027-02-01", serie_tipo: "parcela" }), L("2027-01-22", 15, "k", { fatura_mes: "2027-02-01", serie_tipo: "repeticao" }), L("2026-12-28", 900, null), L("2026-12-20", 5, null), L("2027-01-03", 60, null, { serie_tipo: "parcela" })];
  const r = c.compromissos({ contas: [k], lancamentos, transferencias: [] }, "2026-12-22");
  deepEqual(r.meses, [{ mes: "2026-12", faturas: 300, contas: 900, total: 1200 }, { mes: "2027-01", faturas: 240, contas: 60, total: 300 }, { mes: "2027-02", faturas: 155, contas: 0, total: 155 }]);
  deepEqual([r.emAberto, r.parcelas, r.semMes, r.total], [540, 290, 90, 1745]);
});
test("gastos por mês filtram a categoria e descontam estorno", () => {
  const ls = [{ tipo: "despesa", data: "2026-01-02", valor: 10, categoria_id: "a" }, { tipo: "despesa", data: "2026-01-09", valor: -4, categoria_id: "a" }, { tipo: "despesa", data: "2026-03-09", valor: 7, categoria_id: null }, { tipo: "receita", data: "2026-01-02", valor: 99, categoria_id: null }];
  deepEqual([c.gastosPorMes(ls, "2026")[0], c.gastosPorMes(ls, "2026", "a")[2], c.gastosPorMes(ls, "2026", "nenhuma")[2]], [6, 0, 7]);
});
test("meta: quanto falta, quanto por mês e quando chega no ritmo", () => {
  const k = { id: "p", saldo_inicial: 100, acompanhar_desde: "2026-09-22", meta_valor: 1000, meta_prazo: "2027-06-30" }, hoje = "2026-12-22";
  const r = c.progressoMeta(k, [{ data: "2026-10-01", efeito: 290 }, { data: "2026-11-01", efeito: 9 }, { data: "2027-02-01", efeito: 500 }], 399, hoje);
  deepEqual([r.falta, r.porcento, r.porMes, r.ritmo, r.previsao, r.vencida], [601, 39, 100.17, 100.01, "2027-07", false]);
  deepEqual([c.progressoMeta({ ...k, meta_prazo: "2026-12-30" }, [], 400, hoje).porMes, c.progressoMeta({ ...k, meta_prazo: "2026-12-01" }, [], 400, hoje).vencida], [600, true]);
  deepEqual((({ concluida, porcento, porMes, previsao }) => [concluida, porcento, porMes, previsao])(c.progressoMeta(k, [], 1200, hoje)), [true, 100, null, null]);
  equal(c.progressoMeta({ ...k, acompanhar_desde: "2026-12-10" }, [], 100, hoje).ritmo, null);
  equal(c.progressoMeta(k, [{ data: "2026-10-01", efeito: -50 }], 50, hoje).previsao, null);
  equal(c.progressoMeta(k, [], 999.99, hoje).porcento, 99);
  equal(c.progressoMeta({ ...k, meta_valor: null }, [], 5, hoje), null);
});
const gasto = (data, valor, descricao, x = {}) => ({ tipo: "despesa", data, valor, descricao, categoria_id: null, ...x });
test("recorrentes: mesmo nome, uma vez por mês, valor parecido", () => {
  const hoje = "2026-12-22", rep = (nome, meses, vs, dia = "10") => meses.map((m, i) => gasto(`2026-${m}-${dia}`, vs[i] ?? vs[0], nome));
  const ls = [...rep("NETFLIX.COM 0912", ["09", "10", "11"], [40]), gasto("2026-12-10", 45, "Netflix"), ...rep("Internet", ["09", "10", "11"], [100]), ...rep("Mercado", ["10", "11", "12"], [100, 300, 50]),
    ...rep("Padaria", ["10", "11", "12"], [10]), gasto("2026-12-20", 10, "Padaria"), ...rep("Academia", ["08", "09", "10"], [80]), ...rep("TV", ["10", "11", "12"], [50]).map((l) => ({ ...l, serie_tipo: "parcela" })), ...rep("", ["10", "11", "12"], [5]), ...rep("Água", ["11", "12"], [60])];
  const r = c.recorrentes(ls, hoje);
  deepEqual(r.map((x) => [x.chave, x.valor, x.meses, x.subiu, x.atrasada, x.proxima]), [["internet", 100, 3, false, true, "2026-12-10"], ["netflix", 45, 4, true, false, "2027-01-10"]]);
  deepEqual([c.recorrentes(ls, "2026-12-12").find((x) => x.chave === "internet").atrasada, c.recorrentes([...ls, gasto("2027-01-10", 45, "Netflix com")], hoje)[1].prevista], [false, true]);
});
test("mudanças: precisa de 2 meses completos e tolera conta paga antes", () => {
  const cat = (data, valor, id) => gasto(data, valor, "", { categoria_id: id }), hoje = "2026-12-10";
  const ls = [cat("2026-09-20", 1, "x"), ...["10", "11"].flatMap((m) => [cat(`2026-${m}-05`, 100, "a"), cat(`2026-${m}-14`, 900, "aluguel"), cat(`2026-${m}-25`, 500, "a")]), cat("2026-12-05", 180, "a"), cat("2026-12-09", 900, "aluguel"), cat("2026-12-20", 999, "a")];
  deepEqual(c.mudancas(ls, "2026-12", hoje).filter((x) => x.subiu), [{ id: "a", valor: 180, media: 100, dif: 80, subiu: true, caiu: false }]);
  deepEqual(c.mudancas(ls, "2026-11", hoje), []);
  deepEqual(c.mudancas([], "2026-12", hoje), []);
});
test("destaques do mês", () => {
  const ls = [gasto("2026-11-01", 20, "iFood"), gasto("2026-11-02", 25, "ifood"), gasto("2026-11-03", 30, "IFOOD 22"), gasto("2026-11-09", 900, "Aluguel", { categoria_id: "m" })], d = c.destaques(ls, "2026-11");
  deepEqual([d.maior.valor, d.categoria, d.frequente.vezes, d.frequente.total], [900, { id: "m", total: 900 }, 3, 75]);
  deepEqual(c.destaques([], "2026-11"), { maior: null, categoria: null, frequente: null });
});
test("em que fatura a compra entra", () => {
  const casos = [
    [25, 5, "2026-12-24", "2027-01"], [25, 5, "2026-12-25", "2027-02"], [25, 5, "2026-12-26", "2027-02"],
    [3, 10, "2026-12-02", "2026-12"], [3, 10, "2026-12-03", "2027-01"],
    [31, 10, "2026-02-27", "2026-03"], [31, 10, "2026-02-28", "2026-04"], [31, 10, "2026-01-30", "2026-02"],
    [10, 10, "2026-06-09", "2026-07"],
  ];
  for (const [f, v, data, mes] of casos) equal(c.faturaDe(cartao({ dia_fechamento: f, dia_vencimento: v }), data), mes, `${f}/${v} ${data}`);
});
test("a compra sempre cai antes do fechamento da própria fatura e depois do anterior", () => {
  for (let f = 1; f <= 31; f++) for (const v of [1, 5, 10, 20, 28, 31]) for (let d = 0; d < 400; d += 1) {
    const k = cartao({ dia_fechamento: f, dia_vencimento: v }), data = c.isoLocal(new Date(2027, 11, 1 + d)), mes = c.faturaDe(k, data);
    ok(data < c.datasDaFatura(k, mes).fechamento && data >= c.datasDaFatura(k, c.somarMesAno(mes, -1)).fechamento, `${f}/${v} ${data} ${mes}`);
    ok(c.inicioDoCiclo(k, data) <= data && c.faturaDe(k, c.inicioDoCiclo(k, data)) === mes, `ciclo ${f}/${v} ${data}`);
  }
});
test("parcelas avançam uma fatura por vez, mesmo em fevereiro e na virada do ano", () => {
  const serie = (data, n) => Array.from({ length: n }, (_, i) => desp(c.somarMeses(data, i), 10, { grupo_id: "g", parcela: i + 1 }));
  const meses = (k, ls) => c.marcarFaturas(k, ls).map((l) => l.fatura_mes?.slice(0, 7) ?? null);
  deepEqual(meses(cartao({ dia_fechamento: 29 }), serie("2026-01-28", 3)), ["2026-02", "2026-03", "2026-04"]);
  deepEqual(meses(cartao(), serie("2026-11-20", 3)), ["2026-12", "2027-01", "2027-02"]);
  deepEqual(meses(cartao({ acompanhar_desde: "2026-12-01" }), serie("2026-11-20", 3)), [null, "2027-01", "2027-02"]);
  deepEqual(c.marcarFaturas(cartao(), serie("2026-11-20", 2), "2027-01").map((l) => l.fatura_mes), ["2027-01-01", "2027-02-01"]);
});
test("compra movida de fatura não volta sozinha", () => {
  equal(c.marcarFaturas(cartao(), [desp("2026-11-20", 10, { fatura_mes: "2027-03-01" })])[0].fatura_mes, "2027-03-01");
});
test("situação da fatura, pagamento parcial, a mais e estorno", () => {
  const k = cartao(), l = (v) => desp("2026-12-10", v, { fatura_mes: "2027-01-01" }), pg = (valor) => ({ data: "2027-01-05", valor, para_conta_id: "k", fatura_mes: "2027-01-01" });
  const f = (ls, ts, hoje) => c.fatura(k, "2027-01", ls, ts, hoje);
  equal(f([l(100)], [], "2026-12-24").situacao, "aberta");
  equal(f([l(100)], [], "2026-12-25").situacao, "fechada");
  equal(f([l(100)], [], "2027-01-05").situacao, "fechada");
  equal(f([l(100)], [], "2027-01-06").situacao, "vencida");
  equal(f([l(100)], [], "2026-11-01").situacao, "futura");
  deepEqual([f([l(100)], [pg(40)], "2026-12-26")].map((x) => [x.falta, x.situacao])[0], [60, "fechada"]);
  equal(f([l(100)], [pg(40), pg(60)], "2027-02-01").situacao, "paga");
  equal(f([l(100), l(-20)], [pg(100)], "2027-02-01").falta, -20);
  equal(f([], [], "2027-02-01").situacao, "fechada");
});
test("parcelas antigas entram na fatura informada e o limite considera as futuras", () => {
  const k = cartao({ faturas_iniciais: { "2027-01": 200 } });
  const ls = [1, 2, 3].map((n) => desp("2026-12-10", 100, { fatura_mes: `2027-0${n}-01` })), ts = [{ valor: 300, data: "2027-01-05", para_conta_id: "k", fatura_mes: "2027-01-01" }];
  const fs = c.faturasDoCartao(k, ls, ts, "2026-12-22");
  deepEqual(fs.map((f) => f.total), [300, 100, 100]);
  equal(c.limiteDisponivel(k, fs), 800);
});
test("ajustar com o banco desconta o que já foi lançado e pode ser repetido", () => {
  const k = cartao({ faturas_iniciais: {} }), ls = [desp("2026-12-10", 120, { fatura_mes: "2027-01-01" })], hoje = "2026-12-22";
  const a = c.ajustarComBanco(k, ls, [], hoje, { "2027-01": 500, "2027-02": 100, "2027-03": 0 }, 900);
  deepEqual([a.faturas_iniciais, a.saldo_inicial], [{ "2027-01": 380, "2027-02": 100 }, -300]);
  const novo = { ...k, ...a }, fs = c.faturasDoCartao(novo, ls, [], hoje);
  deepEqual([fs[0].total, c.limiteUsado(novo, fs), c.limiteDisponivel(novo, fs)], [500, 900, 100]);
  const b = c.ajustarComBanco(novo, ls, [], hoje, { "2027-01": 500, "2027-02": 100 }, 900);
  deepEqual([b.faturas_iniciais, b.saldo_inicial], [a.faturas_iniciais, -300]);
  equal(c.ajustarComBanco(k, ls, [], hoje, { "2027-01": 50 }).excesso[0].lancado, 120);
  ok(c.ajustarComBanco(k, ls, [], hoje, { "2027-01": 500 }, 400).semFatura < 0);
  const pg = [{ data: hoje, valor: 200, para_conta_id: "k", fatura_mes: "2027-01-01" }];
  equal(c.ajustarComBanco(novo, ls, pg, hoje, { "2027-01": 500, "2027-02": 100 }, 700).saldo_inicial, -300);
});
test("fatura fechada que ainda não venceu também pode ser informada", () => {
  const r = c.faturasAjustaveis(cartao({ dia_fechamento: 19, dia_vencimento: 25 }), "2026-12-22", 3);
  deepEqual(r, { aberta: "2027-01", meses: ["2026-12", "2027-01", "2027-02"] });
  deepEqual(c.faturasAjustaveis(cartao({ dia_fechamento: 19, dia_vencimento: 25 }), "2026-12-26", 2).meses, ["2027-01", "2027-02"]);
});
test("exemplo da auditoria: orçamento, faturas e caixa somam o mesmo", () => {
  const k = cartao(), ls = c.marcarFaturas(k, c.dividir(300, 3).map((v, i) => desp(c.somarMeses("2026-12-20", i), v, { grupo_id: "g", parcela: i + 1 })));
  deepEqual(["2026-12", "2027-01", "2027-02", "2027-03"].map((m) => [c.resumo(ls, m).saiu, c.fatura(k, m, ls, [], "2026-12-20").total]), [[100, 0], [100, 100], [100, 100], [0, 100]]);
});
test("restaurar backup: não duplica, liga por nome e serve em outra conta", () => {
  const id = (x) => `novo-${x}`;
  const copia = {
    formato: "financeiro", versao: 1, categorias: [{ id: "c1", tipo: "despesa", nome: "Lazer", limite_mensal: 50, user_id: "u" }],
    contas: [{ id: "a1", tipo: "conta", nome: "Pix" }], transferencias: [{ id: "t1", valor: 5, de_conta_id: "a1", para_conta_id: null }],
    lancamentos: [{ id: "l1", valor: 1, categoria_id: "c1", conta_id: "a1", user_id: "u" }, { id: "l2", valor: 2, categoria_id: null, chave_importacao: "x" }],
  };
  const vazio = { categorias: [{ id: "z", tipo: "despesa", nome: "lazer " }], contas: [], lancamentos: [], transferencias: [] };
  const p = c.planejarRestauracao(copia, vazio, id);
  deepEqual(p.inserir.categorias, []);
  deepEqual(p.atualizar.categorias, [{ id: "z", tipo: "despesa", nome: "Lazer", limite_mensal: 50 }]);
  deepEqual(p.inserir.lancamentos[0], { id: "novo-l1", valor: 1, categoria_id: "z", conta_id: "novo-a1" });
  equal(p.inserir.transferencias[0].de_conta_id, "novo-a1");
  const depois = { categorias: vazio.categorias, contas: p.inserir.contas, lancamentos: p.inserir.lancamentos, transferencias: p.inserir.transferencias };
  const nada = (atual) => deepEqual(Object.values(c.planejarRestauracao(copia, atual, id).inserir).map((x) => x.length), [0, 0, 0, 0, 0, 0]);
  nada(depois); nada(copia);
  const comRend = { ...copia, rendimentos: [{ id: "r1", conta_id: "a1", valor: 3 }] };
  deepEqual(c.planejarRestauracao(comRend, { ...vazio, rendimentos: [] }, id).inserir.rendimentos, [{ id: "novo-r1", conta_id: "novo-a1", valor: 3 }]);
  throws(() => c.planejarRestauracao({}, vazio, id), /não é um backup/);
});
