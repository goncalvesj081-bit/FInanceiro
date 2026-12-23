// Funções puras: datas, dinheiro e conversão da planilha. Datas são sempre "AAAA-MM-DD".

const dois = (n) => String(n).padStart(2, "0");
export const iso = (ano, mes, dia) => `${ano}-${dois(mes)}-${dois(dia)}`;
export const isoLocal = (d) => iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
export const diasNoMes = (ano, mes) => new Date(ano, mes, 0).getDate();

export function somarMeses(data, n) {
  const [a, m, d] = data.split("-").map(Number);
  const total = a * 12 + (m - 1) + n;
  const ano = Math.floor(total / 12), mes = (total % 12) + 1;
  return iso(ano, mes, Math.min(d, diasNoMes(ano, mes)));
}
export const somarMesAno = (anoMes, n) => somarMeses(`${anoMes}-01`, n).slice(0, 7);

// Soma em centavos para não acumular erro de ponto flutuante.
export const soma = (itens) => itens.reduce((t, l) => t + Math.round(l.valor * 100), 0) / 100;

// Aceita "1.234,56", "1234,5", "1234.56" e "1.234".
export function lerValor(texto) {
  let t = String(texto ?? "").replace(/R\$|\s/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(t)) return null;
  const v = Math.round(Number(t) * 100) / 100;
  return v > 0 && v < 1e10 ? v : null;
}

function lerValorComSinal(bruto) {
  if (typeof bruto === "number") return Math.round(bruto * 100) / 100;
  const t = String(bruto ?? "").replace(/R\$|\s/g, ""), negativo = /^[-−]/.test(t);
  const v = lerValor(t.replace(/^[-−]/, ""));
  return v && negativo ? -v : v;
}

// Divide sem perder centavos: 100 em 3 vira 33,34 + 33,33 + 33,33.
export function dividir(valor, n) {
  const centavos = Math.round(valor * 100), base = Math.floor(centavos / n), resto = centavos % n;
  return Array.from({ length: n }, (_, i) => (base + (i < resto ? 1 : 0)) / 100);
}

export function lerDataPlanilha(bruto) {
  if (typeof bruto === "number") {
    const d = new Date(Math.round((bruto - 25569) * 864e5));
    return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const t = String(bruto ?? "").trim();
  const br = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (br) {
    const ano = br[3] ? (br[3].length === 2 ? 2000 + +br[3] : +br[3]) : 2026;
    if (+br[2] < 1 || +br[2] > 12 || +br[1] < 1 || +br[1] > diasNoMes(ano, +br[2])) return null;
    return iso(ano, +br[2], +br[1]);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  // O Apps Script devolve a meia-noite local convertida para UTC.
  const d = t.includes("T") ? new Date(t) : null;
  return d && !isNaN(d) ? isoLocal(d) : null;
}

// Converte as linhas da planilha. A chave usa o conteúdo mais um contador, então
// reimportar não duplica e duas compras idênticas continuam sendo duas.
export function converterPlanilha(linhas, tipo) {
  const vistos = {}, itens = [];
  const ignoradas = []; // número da linha na planilha, contando o cabeçalho
  for (const [i, l] of linhas.entries()) {
    const data = lerDataPlanilha(l.DATA);
    const valor = lerValorComSinal(l.VALOR);
    // Despesa negativa é estorno. Receita negativa não tem significado definido.
    if (!/^20\d\d-/.test(data) || !valor || (valor < 0 && tipo === "receita")) {
      if (String(l.DATA ?? "").trim() || String(l.VALOR ?? "").trim()) ignoradas.push(i + 2);
      continue;
    }
    const txt = (v, max) => String(v ?? "").trim().slice(0, max);
    const categoria = txt(l.CATEGORIA, 60) || (tipo === "despesa" ? "Outros" : "Outras receitas");
    const conta = tipo === "despesa" ? txt(l.CONTA, 60) : "";
    const descricao = txt(tipo === "despesa" ? l.ESTABELECIMENTO : l.PAGADOR, 200);
    const base = [tipo, data, valor.toFixed(2), categoria, conta, descricao].join("|");
    vistos[base] = (vistos[base] || 0) + 1;
    itens.push({ tipo, data, valor, categoria, conta, descricao, chave: `${base}|${vistos[base]}` });
  }
  return { itens, ignoradas };
}

/* ---------- Resumos ---------- */
const doTipo = (ls, tipo) => ls.filter((l) => l.tipo === tipo);
const arredondar = (v) => Math.round(v * 100) / 100;

// `prefixo` é "AAAA-MM" ou "AAAA".
export function resumo(lancamentos, prefixo) {
  const ls = lancamentos.filter((l) => l.data.startsWith(prefixo));
  const entrou = soma(doTipo(ls, "receita")), saiu = soma(doTipo(ls, "despesa"));
  return { quantidade: ls.length, entrou, saiu, saldo: arredondar(entrou - saiu) };
}
// Quanto dá para gastar por dia até o fim do mês, contando hoje.
export function porDia(saldo, hoje) {
  const [a, m, d] = hoje.split("-").map(Number);
  return saldo / (diasNoMes(a, m) - d + 1);
}
// Diferença de gasto para o mês anterior, até o mesmo dia. Nulo se não houve gasto lá.
export function comparar(lancamentos, anoMes, ateDia) {
  const gastos = (am) => lancamentos.filter((l) => l.tipo === "despesa" && l.data.startsWith(am) && +l.data.slice(8) <= ateDia);
  const antes = gastos(somarMesAno(anoMes, -1));
  return antes.length ? arredondar(soma(gastos(anoMes)) - soma(antes)) : null;
}

/* ---------- Orçamento ---------- */
// Vale a linha mais recente até o mês. Nulo quando não há plano, ou quando ele foi encerrado com zero.
export function planejado(orcamentos, mes, categoria_id = null) {
  const linha = orcamentos.filter((o) => (o.categoria_id ?? null) === categoria_id && o.mes.slice(0, 7) <= mes)
    .reduce((a, b) => (!a || b.mes > a.mes ? b : a), null);
  return linha?.valor || null;
}
// Compara o plano com os gastos do mês. O que tem data depois de hoje já está comprometido.
// Sem total definido, a conta considera só as categorias planejadas; o resto aparece em `fora`.
export function orcamentoDoMes(orcamentos, categorias, lancamentos, mes, hoje) {
  const gastos = lancamentos.filter((l) => l.tipo === "despesa" && l.data.startsWith(mes));
  const somar = (ls) => ({ gasto: soma(ls.filter((l) => l.data <= hoje)), comprometido: soma(ls.filter((l) => l.data > hoje)) });
  const cats = categorias.filter((c) => c.tipo === "despesa"), ids = new Set(cats.map((c) => c.id));
  const itens = [...cats.map((c) => ({ id: c.id, nome: c.nome, plano: planejado(orcamentos, mes, c.id), ...somar(gastos.filter((l) => l.categoria_id === c.id)) })),
    { id: "nenhuma", nome: "Sem categoria", plano: null, ...somar(gastos.filter((l) => !ids.has(l.categoria_id))) }]
    .map((i) => ({ ...i, usado: arredondar(i.gasto + i.comprometido) }));
  const comPlano = itens.filter((i) => i.plano), distribuido = arredondar(comPlano.reduce((t, i) => t + i.plano, 0));
  const total = planejado(orcamentos, mes), base = total ? itens : comPlano;
  const juntar = (k, xs) => arredondar(xs.reduce((t, i) => t + i[k], 0));
  const plano = total ?? (distribuido || null), usado = juntar("usado", base);
  return { total, distribuido, plano, itens, usado, gasto: juntar("gasto", base), comprometido: juntar("comprometido", base),
    livre: plano == null ? null : arredondar(plano - usado), fora: total ? 0 : juntar("usado", itens.filter((i) => !i.plano)) };
}
// Linhas a gravar. `valores` é um Map de categoria (nulo para o total) para valor ou nulo.
// Só neste mês: o mês seguinte guarda o plano que já valia. Em diante: iguala os meses à frente.
export function gravarOrcamento(orcamentos, mes, valores, soEsteMes) {
  const linhas = [], seguinte = somarMesAno(mes, 1);
  for (const [categoria_id, novo] of valores) {
    const minhas = orcamentos.filter((o) => (o.categoria_id ?? null) === categoria_id), atual = planejado(orcamentos, mes, categoria_id);
    const por = (m, valor) => linhas.push({ mes: `${m}-01`, categoria_id, valor: valor ?? 0 });
    if (novo !== atual) por(mes, novo);
    if (soEsteMes) { if (novo !== atual && !minhas.some((o) => o.mes.slice(0, 7) === seguinte)) por(seguinte, atual); }
    else minhas.filter((o) => o.mes.slice(0, 7) > mes && (o.valor || null) !== novo).forEach((o) => por(o.mes.slice(0, 7), novo));
  }
  return linhas;
}
// Média mensal por categoria nos 3 meses anteriores que tiveram gastos, arredondada para cima de 10 em 10.
export function mediaPorCategoria(lancamentos, mes) {
  const gastos = lancamentos.filter((l) => l.tipo === "despesa");
  const meses = [1, 2, 3].map((n) => somarMesAno(mes, -n)).filter((m) => gastos.some((l) => l.data.startsWith(m)));
  const total = new Map();
  for (const l of gastos) if (l.categoria_id && meses.includes(l.data.slice(0, 7))) total.set(l.categoria_id, arredondar((total.get(l.categoria_id) ?? 0) + l.valor));
  return new Map([...total].filter(([, v]) => v > 0).map(([id, v]) => [id, Math.ceil(v / meses.length / 10) * 10]));
}

/* ---------- Contas ---------- */
// Saldo no fim do dia `ate`. Nulo enquanto a conta não tem ponto de partida.
export function saldoConta(conta, lancamentos, transferencias, ate, rendimentos = []) {
  if (!conta.acompanhar_desde) return null;
  const vale = (x) => x.data >= conta.acompanhar_desde && x.data <= ate;
  const ls = lancamentos.filter((l) => l.conta_id === conta.id && vale(l)), ts = transferencias.filter(vale);
  return arredondar(conta.saldo_inicial + soma(doTipo(ls, "receita")) - soma(doTipo(ls, "despesa"))
    + soma(ts.filter((t) => t.para_conta_id === conta.id)) - soma(ts.filter((t) => t.de_conta_id === conta.id))
    + soma(rendimentos.filter((r) => r.conta_id === conta.id && vale(r))));
}
// Entradas, saídas e rendimentos de uma caixinha, do mais novo ao mais antigo. Cada
// rendimento leva o saldo que ficou e a porcentagem sobre o que havia antes dele.
export function extratoCaixinha(conta, transferencias, rendimentos) {
  const itens = [
    ...transferencias.filter((t) => t.para_conta_id === conta.id).map((t) => ({ ...t, especie: "guardou", efeito: t.valor })),
    ...transferencias.filter((t) => t.de_conta_id === conta.id).map((t) => ({ ...t, especie: "resgatou", efeito: -t.valor })),
    ...rendimentos.filter((r) => r.conta_id === conta.id).map((r) => ({ ...r, especie: "rendeu", efeito: r.valor })),
  ].filter((x) => x.data >= conta.acompanhar_desde)
    .sort((a, b) => a.data.localeCompare(b.data) || (a.especie === "rendeu") - (b.especie === "rendeu") || String(a.criado_em).localeCompare(String(b.criado_em)));
  let saldo = conta.saldo_inicial, desde = conta.acompanhar_desde;
  return itens.map((x) => {
    const antes = saldo;
    saldo = arredondar(saldo + x.efeito);
    if (x.especie !== "rendeu") return { ...x, saldo };
    const item = { ...x, saldo, desde, porcentagem: antes > 0 ? (x.efeito / antes) * 100 : null };
    desde = x.data;
    return item;
  }).reverse();
}

// Quanto falta para a meta, quanto guardar por mês para chegar no prazo e quando ela é
// alcançada no ritmo atual. O ritmo só existe depois de 30 dias de histórico.
export function progressoMeta(caixinha, extrato, saldo, hoje) {
  const meta = caixinha.meta_valor;
  if (!meta || saldo == null) return null;
  const falta = Math.max(arredondar(meta - saldo), 0), prazo = caixinha.meta_prazo ?? null, numero = (d) => +d.slice(0, 4) * 12 + +d.slice(5, 7);
  const r = { meta, prazo, falta, porcento: Math.min(Math.max(Math.floor((saldo / meta) * 100), 0), 100), concluida: falta === 0, vencida: falta > 0 && prazo != null && prazo < hoje, porMes: null, ritmo: null, previsao: null };
  if (r.concluida) return r;
  if (prazo && !r.vencida) r.porMes = Math.ceil(arredondar(falta / Math.max(numero(prazo) - numero(hoje), 1)) * 100) / 100;
  const dias = (Date.parse(hoje) - Date.parse(caixinha.acompanhar_desde)) / 864e5;
  if (dias >= 30) {
    r.ritmo = arredondar(extrato.filter((x) => x.data <= hoje).reduce((t, x) => t + x.efeito, 0) / (dias / 30.4375));
    const meses = r.ritmo > 0 ? Math.ceil(falta / r.ritmo) : Infinity;
    if (meses <= 600) r.previsao = somarMesAno(hoje.slice(0, 7), meses);
  }
  return r;
}

/* ---------- Cartões e faturas ----------
   A fatura é identificada pelo mês em que vence ("AAAA-MM"). Ela não é gravada:
   é a soma das compras marcadas com aquele mês. Pagamento é transferência, nunca despesa. */
const diaNoMes = (anoMes, dia) => {
  const [a, m] = anoMes.split("-").map(Number);
  return iso(a, m, Math.min(dia, diasNoMes(a, m)));
};
export function datasDaFatura(cartao, mes) {
  const venceDepois = cartao.dia_vencimento > cartao.dia_fechamento;
  return {
    fechamento: diaNoMes(venceDepois ? mes : somarMesAno(mes, -1), cartao.dia_fechamento),
    vencimento: diaNoMes(mes, cartao.dia_vencimento),
  };
}
// Compra no dia do fechamento já vai para a fatura seguinte.
export function faturaDe(cartao, data) {
  const mes = data.slice(0, 7);
  const fecha = data < diaNoMes(mes, cartao.dia_fechamento) ? mes : somarMesAno(mes, 1);
  return cartao.dia_vencimento > cartao.dia_fechamento ? fecha : somarMesAno(fecha, 1);
}
// Primeiro dia do ciclo que está aberto em `hoje`.
export function inicioDoCiclo(cartao, hoje) {
  const mes = hoje.slice(0, 7), fecha = diaNoMes(mes, cartao.dia_fechamento);
  return hoje >= fecha ? fecha : diaNoMes(somarMesAno(mes, -1), cartao.dia_fechamento);
}
// Parcelas avançam uma fatura por vez a partir da primeira. Calcular cada uma pela
// própria data pularia faturas em meses curtos.
export function marcarFaturas(cartao, linhas, primeira = null) {
  const inicio = new Map();
  for (const l of linhas) if (l.grupo_id && !(inicio.get(l.grupo_id)?.parcela <= l.parcela)) inicio.set(l.grupo_id, l);
  return linhas.map((l) => {
    if (l.data < cartao.acompanhar_desde) return { ...l, fatura_mes: null };
    if (l.fatura_mes) return l;
    const base = inicio.get(l.grupo_id) ?? l;
    const mes = somarMesAno(primeira ?? base.fatura_mes?.slice(0, 7) ?? faturaDe(cartao, base.data), (l.parcela ?? 0) - (base.parcela ?? 0));
    return { ...l, fatura_mes: `${mes}-01` };
  });
}
export function fatura(cartao, mes, lancamentos, transferencias, hoje) {
  const compras = lancamentos.filter((l) => l.conta_id === cartao.id && l.fatura_mes?.slice(0, 7) === mes);
  const pagamentos = transferencias.filter((t) => t.para_conta_id === cartao.id && t.fatura_mes?.slice(0, 7) === mes);
  // Parcelas de compras feitas antes do app, informadas no cadastro do cartão.
  const anterior = cartao.faturas_iniciais?.[mes] ?? 0;
  const total = arredondar(soma(compras) + anterior), pago = soma(pagamentos), falta = arredondar(total - pago);
  const datas = datasDaFatura(cartao, mes), aberta = faturaDe(cartao, hoje);
  let situacao = mes > aberta ? "futura" : mes === aberta ? "aberta" : "fechada";
  if (total > 0 && falta <= 0) situacao = "paga";
  else if (falta > 0 && hoje > datas.vencimento) situacao = "vencida";
  return { mes, compras, pagamentos, anterior, total, pago, falta, situacao, ...datas };
}
export function faturasDoCartao(cartao, lancamentos, transferencias, hoje) {
  const meses = new Set([faturaDe(cartao, hoje), ...Object.keys(cartao.faturas_iniciais ?? {})]);
  for (const l of lancamentos) if (l.conta_id === cartao.id && l.fatura_mes) meses.add(l.fatura_mes.slice(0, 7));
  for (const t of transferencias) if (t.para_conta_id === cartao.id && t.fatura_mes) meses.add(t.fatura_mes.slice(0, 7));
  return [...meses].sort().map((m) => fatura(cartao, m, lancamentos, transferencias, hoje));
}
// Tudo que se deve no cartão. `saldo_inicial` é negativo: dívida antiga ainda sem fatura definida.
export const limiteUsado = (cartao, faturas) => arredondar(faturas.reduce((t, f) => t + f.falta, 0) - cartao.saldo_inicial);
export function limiteDisponivel(cartao, faturas) {
  return cartao.limite == null ? null : arredondar(cartao.limite - limiteUsado(cartao, faturas));
}
// Faturas que ainda podem ser ajustadas: a fechada que não venceu, se houver, a aberta e as próximas.
export function faturasAjustaveis(cartao, hoje, quantas = 12) {
  const aberta = faturaDe(cartao, hoje), anterior = somarMesAno(aberta, -1);
  const inicio = datasDaFatura(cartao, anterior).vencimento >= hoje ? anterior : aberta;
  return { aberta, meses: Array.from({ length: quantas }, (_, i) => somarMesAno(inicio, i)) };
}
// Recebe os totais que o banco mostra e guarda só a diferença para o que já está lançado,
// para não contar duas vezes. `faltando` avisa quando o limite usado é menor que as faturas.
export function ajustarComBanco(cartao, lancamentos, transferencias, hoje, totais, usado = null) {
  const iniciais = { ...cartao.faturas_iniciais }, excesso = [];
  for (const [mes, total] of Object.entries(totais)) {
    const lancado = soma(fatura({ ...cartao, faturas_iniciais: {} }, mes, lancamentos, transferencias, hoje).compras);
    const resto = total === 0 && lancado > 0 && !iniciais[mes] ? 0 : arredondar(total - lancado);
    if (resto < 0) excesso.push({ mes, lancado });
    if (resto > 0) iniciais[mes] = resto; else delete iniciais[mes];
  }
  const novo = { ...cartao, faturas_iniciais: iniciais, saldo_inicial: 0 };
  const somaFaturas = limiteUsado(novo, faturasDoCartao(novo, lancamentos, transferencias, hoje));
  const semFatura = usado == null ? 0 : arredondar(usado - somaFaturas);
  return { faturas_iniciais: iniciais, saldo_inicial: semFatura > 0 ? -semFatura : 0, somaFaturas, semFatura, excesso };
}

/* ---------- Projeção ---------- */
// Parte do saldo de hoje e aplica, dia a dia, só o que já está registrado para a frente.
// Compra no cartão não mexe na conta: quem sai é o que falta da fatura, no vencimento.
// `certo` marca valores que não devem mudar: fatura já fechada e parcela.
export function projetar({ contas, lancamentos, transferencias, rendimentos = [] }, hoje, quantos = 6) {
  const minhas = new Map(contas.filter((c) => c.tipo === "conta" && c.acompanhar_desde).map((c) => [c.id, c]));
  if (!minhas.size) return null;
  const inicial = arredondar([...minhas.values()].reduce((t, c) => t + saldoConta(c, lancamentos, transferencias, hoje, rendimentos), 0));
  const inicio = hoje.slice(0, 7), meses = Array.from({ length: quantos }, (_, i) => somarMesAno(inicio, i)), fim = `${meses.at(-1)}-31`;
  const eventos = [], fora = [], porId = new Map(contas.map((c) => [c.id, c]));
  for (const l of lancamentos) {
    if (l.data <= hoje || l.data > fim) continue;
    const c = porId.get(l.conta_id);
    if (c?.tipo === "caixinha" || (c?.tipo === "cartao" && l.fatura_mes)) continue;
    if (c && !minhas.has(c.id)) { fora.push(l); continue; }
    eventos.push({ especie: l.tipo, data: l.data, efeito: l.tipo === "receita" ? l.valor : -l.valor, certo: l.serie_tipo === "parcela", semConta: !c, item: l });
  }
  for (const t of transferencias) {
    if (t.data <= hoje || t.data > fim) continue;
    const efeito = (minhas.has(t.para_conta_id) ? t.valor : 0) - (minhas.has(t.de_conta_id) || (!t.de_conta_id && t.fatura_mes) ? t.valor : 0);
    if (efeito) eventos.push({ especie: t.fatura_mes ? "fatura" : "transferencia", data: t.data, efeito, certo: true, item: t });
  }
  for (const c of contas) if (c.tipo === "cartao") for (const f of faturasDoCartao(c, lancamentos, transferencias, hoje)) {
    const data = f.vencimento < hoje ? hoje : f.vencimento;
    if (f.falta > 0 && data <= fim) eventos.push({ especie: "fatura", data, efeito: -f.falta, certo: ["fechada", "vencida"].includes(f.situacao), cartao: c, fatura: f });
  }
  eventos.sort((a, b) => a.data.localeCompare(b.data) || b.efeito - a.efeito);
  let saldo = inicial;
  for (const e of eventos) e.saldo = saldo = arredondar(saldo + e.efeito);
  let anterior = inicial, menor = { data: hoje, saldo: inicial };
  return { inicial, eventos, fora, meses: meses.map((mes) => {
    const deste = eventos.filter((e) => e.data.startsWith(mes));
    // O menor saldo olha o fim de cada dia, porque a ordem dentro do dia não é conhecida.
    deste.forEach((e, i) => { if (deste[i + 1]?.data !== e.data && (e.saldo < menor.saldo || (menor.data === hoje && e.data === hoje))) menor = { data: e.data, saldo: e.saldo }; });
    const total = (bom) => arredondar(deste.filter(bom).reduce((t, e) => t + e.efeito, 0));
    anterior = deste.at(-1)?.saldo ?? anterior;
    return { mes, eventos: deste, entra: total((e) => e.efeito > 0), sai: -total((e) => e.efeito < 0) || 0, final: anterior, menor };
  }) };
}

/* ---------- Relatórios ---------- */
// Saldo somado das contas no fim de cada mês e hoje. Começa só quando todas as contas já
// têm saldo: antes disso, uma conta entrando pareceria dinheiro ganho.
export function historicoSaldo({ contas, lancamentos, transferencias, rendimentos = [] }, hoje, quantos = 6, tipo = "conta") {
  const minhas = contas.filter((c) => c.tipo === tipo && c.acompanhar_desde);
  if (!minhas.length) return [];
  const inicio = minhas.map((c) => c.acompanhar_desde).sort().at(-1), atual = hoje.slice(0, 7);
  const datas = Array.from({ length: quantos }, (_, i) => diaNoMes(somarMesAno(atual, i - quantos), 31)).filter((d) => d >= inicio);
  return [...datas, hoje].map((data) => ({ data, saldo: arredondar(minhas.reduce((t, c) => t + saldoConta(c, lancamentos, transferencias, data, rendimentos), 0)) }));
}
// Tudo que já está assumido de amanhã em diante: faturas pelo vencimento e despesas fora do cartão.
export function compromissos({ contas, lancamentos, transferencias }, hoje) {
  const porMes = new Map(), cartoes = contas.filter((c) => c.tipo === "cartao"), ids = new Set(cartoes.map((c) => c.id));
  const por = (mes, tipo, valor) => { const m = porMes.get(mes) ?? { mes, faturas: 0, contas: 0 }; m[tipo] = arredondar(m[tipo] + valor); porMes.set(mes, m); };
  let emAberto = 0, parcelas = 0;
  const semMes = arredondar(cartoes.reduce((t, c) => t - c.saldo_inicial, 0));
  for (const c of cartoes) for (const f of faturasDoCartao(c, lancamentos, transferencias, hoje)) {
    if (f.falta <= 0) continue;
    por((f.vencimento < hoje ? hoje : f.vencimento).slice(0, 7), "faturas", f.falta);
    if (f.situacao === "futura") parcelas += Math.min(f.falta, soma(f.compras.filter((l) => l.serie_tipo === "parcela")) + f.anterior);
    else emAberto += f.falta;
  }
  for (const l of lancamentos) if (l.tipo === "despesa" && l.data > hoje && !(ids.has(l.conta_id) && l.fatura_mes)) {
    por(l.data.slice(0, 7), "contas", l.valor);
    if (l.serie_tipo === "parcela") parcelas += l.valor;
  }
  const meses = [...porMes.values()].map((m) => ({ ...m, total: arredondar(m.faturas + m.contas) })).sort((a, b) => a.mes.localeCompare(b.mes));
  return { meses, semMes, emAberto: arredondar(emAberto), parcelas: arredondar(parcelas + semMes), total: arredondar(meses.reduce((t, m) => t + m.total, 0) + semMes) };
}
// Gastos de cada mês do ano. Categoria nula soma todas; "nenhuma" é o que está sem categoria.
export function gastosPorMes(lancamentos, ano, categoria = null) {
  const ls = lancamentos.filter((l) => l.tipo === "despesa" && l.data.startsWith(ano) && (!categoria || (l.categoria_id ?? "nenhuma") === categoria));
  return Array.from({ length: 12 }, (_, i) => soma(ls.filter((l) => +l.data.slice(5, 7) === i + 1)));
}

/* ---------- Alertas ----------
   Tudo aqui é sugestão a partir do histórico. Sem meses suficientes, não há resposta. */
// "NETFLIX.COM 12/11" e "Netflix" são o mesmo gasto: ignora números, acentos e endereço de site.
export const chaveGasto = (descricao) => {
  const palavras = letras(descricao).split(" "), nome = palavras.filter((p) => !["www", "com", "br"].includes(p));
  return (nome.length ? nome : palavras).join(" ");
};
const letras = (descricao) => (descricao ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}]+/gu, " ").trim();
const mediana = (vs) => [...vs].sort((a, b) => a - b)[Math.floor(vs.length / 2)];

// Gastos que aparecem uma vez por mês, há 3 meses seguidos ou mais, com valor parecido.
export function recorrentes(lancamentos, hoje) {
  const atual = hoje.slice(0, 7), grupos = new Map();
  for (const l of lancamentos) {
    const chave = chaveGasto(l.descricao);
    if (l.tipo === "despesa" && l.valor > 0 && l.serie_tipo !== "parcela" && chave) grupos.set(chave, [...(grupos.get(chave) ?? []), l]);
  }
  const achados = [];
  for (const [chave, todos] of grupos) {
    const ls = todos.filter((l) => l.data <= hoje).sort((a, b) => b.data.localeCompare(a.data)), ultimo = ls[0];
    if (!ultimo || ultimo.data.slice(0, 7) < somarMesAno(atual, -1)) continue;
    const seguidos = [];
    for (let mes = ultimo.data.slice(0, 7); ; mes = somarMesAno(mes, -1)) {
      const doMes = ls.filter((l) => l.data.startsWith(mes));
      if (doMes.length !== 1) { if (doMes.length) seguidos.length = 0; break; }
      seguidos.push(doMes[0]);
    }
    const meio = seguidos.length >= 3 ? mediana(seguidos.map((l) => l.valor)) : 0;
    if (!meio || seguidos.some((l) => l.valor < meio * .6 || l.valor > meio * 1.6)) continue;
    const dia = +ultimo.data.slice(8), temEm = (mes) => todos.some((l) => l.data.startsWith(mes)), falta = !temEm(atual), mes = falta ? atual : somarMesAno(atual, 1);
    const proxima = diaNoMes(mes, dia), anterior = seguidos[1].valor, dif = arredondar(ultimo.valor - anterior);
    achados.push({ chave, nome: ultimo.descricao.trim(), ultimo, valor: ultimo.valor, anterior, meses: seguidos.length, proxima, prevista: temEm(somarMesAno(atual, 1)),
      subiu: dif >= 1 && dif > anterior * .03, atrasada: falta && Date.parse(hoje) - Date.parse(proxima) > 3 * 864e5 });
  }
  return achados.sort((a, b) => b.valor - a.valor);
}
// Gasto de cada categoria no mês contra a média dos 3 meses anteriores completos. No mês em
// andamento, a média vai até 5 dias depois de hoje, para uma conta paga antes não virar alerta.
export function mudancas(lancamentos, mes, hoje) {
  const gastos = lancamentos.filter((l) => l.tipo === "despesa"), inicio = lancamentos.map((l) => l.data).sort()[0], andando = mes === hoje.slice(0, 7);
  if (!inicio || mes > hoje.slice(0, 7)) return [];
  const primeiro = +inicio.slice(8) <= 5 ? inicio.slice(0, 7) : somarMesAno(inicio.slice(0, 7), 1);
  const meses = [1, 2, 3].map((n) => somarMesAno(mes, -n)).filter((m) => m >= primeiro);
  if (meses.length < 2) return [];
  const ate = andando ? +hoje.slice(8) + 5 : 31;
  return [...new Set(gastos.map((l) => l.categoria_id).filter(Boolean))].map((id) => {
    const minhas = gastos.filter((l) => l.categoria_id === id);
    const valor = soma(minhas.filter((l) => l.data.startsWith(mes) && l.data <= hoje));
    const media = arredondar(soma(minhas.filter((l) => meses.includes(l.data.slice(0, 7)) && +l.data.slice(8) <= ate)) / meses.length);
    const dif = arredondar(valor - media);
    return { id, valor, media, dif, subiu: media > 0 && dif >= 50 && valor > media * 1.3, caiu: !andando && media > 0 && dif <= -50 && valor < media * .7 };
  }).sort((a, b) => b.dif - a.dif);
}
// O que mais pesou num mês: maior gasto, maior categoria e o lugar que mais se repetiu.
export function destaques(lancamentos, mes) {
  const gastos = lancamentos.filter((l) => l.tipo === "despesa" && l.data.startsWith(mes)), somas = new Map(), lugares = new Map();
  for (const l of gastos) {
    somas.set(l.categoria_id ?? null, arredondar((somas.get(l.categoria_id ?? null) ?? 0) + l.valor));
    const chave = chaveGasto(l.descricao), x = lugares.get(chave) ?? { nome: l.descricao, vezes: 0, total: 0 };
    if (chave && l.valor > 0) lugares.set(chave, { ...x, vezes: x.vezes + 1, total: arredondar(x.total + l.valor) });
  }
  const primeiro = (xs, f) => [...xs].sort((a, b) => f(b) - f(a))[0] ?? null, categoria = primeiro(somas, (x) => x[1]), lugar = primeiro(lugares.values(), (x) => x.vezes * 1e6 + x.total);
  return { maior: primeiro(gastos, (l) => l.valor), categoria: categoria && { id: categoria[0], total: categoria[1] }, frequente: lugar?.vezes >= 3 ? lugar : null };
}

/* ---------- Backup ---------- */
const chaveNome = (x) => `${x.tipo ?? ""}|${x.nome.trim().toLowerCase()}`;
export const mesmoNome = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Decide o que inserir sem repetir o que já existe. `novoId` precisa ser sempre igual para
// o mesmo id: assim restaurar duas vezes não duplica, e o arquivo serve em outra conta.
export function planejarRestauracao(copia, atual, novoId) {
  if (copia?.formato !== "financeiro" || copia.versao !== 1) throw new Error("este arquivo não é um backup do Financeiro.");
  const TABELAS = ["categorias", "contas", "lancamentos", "transferencias"];
  if (TABELAS.some((t) => !Array.isArray(copia[t]))) throw new Error("o backup está incompleto.");
  const ids = new Map(), inserir = {}, atualizar = { categorias: [], contas: [] };
  const limpar = ({ user_id, criado_em, ...resto }) => resto;
  for (const t of ["categorias", "contas"]) {
    const porId = new Set(atual[t].map((x) => x.id));
    const nome = t === "contas" ? (x) => x.nome.trim().toLowerCase() : chaveNome;
    const porNome = new Map(atual[t].map((x) => [nome(x), x.id]));
    inserir[t] = [];
    for (const x of copia[t]) {
      const destino = porId.has(x.id) ? x.id : porId.has(novoId(x.id)) ? novoId(x.id) : null;
      const igual = destino ?? porNome.get(nome(x));
      ids.set(x.id, igual ?? novoId(x.id));
      if (!igual) inserir[t].push({ ...limpar(x), id: novoId(x.id) });
      else if (!destino) atualizar[t].push({ ...limpar(x), id: igual });
    }
  }
  const ref = (id) => (id ? ids.get(id) ?? null : null);
  const chaves = new Set(atual.lancamentos.map((l) => l.chave_importacao).filter(Boolean));
  const falta = (t) => {
    if (!copia[t]) return []; // backup de antes desta tabela existir
    const tem = new Set(atual[t].map((x) => x.id));
    return copia[t].filter((x) => !tem.has(x.id) && !tem.has(novoId(x.id)));
  };
  inserir.lancamentos = falta("lancamentos").filter((l) => !chaves.has(l.chave_importacao))
    .map((l) => ({ ...limpar(l), id: novoId(l.id), categoria_id: ref(l.categoria_id), conta_id: ref(l.conta_id) }));
  inserir.transferencias = falta("transferencias")
    .map((x) => ({ ...limpar(x), id: novoId(x.id), de_conta_id: ref(x.de_conta_id), para_conta_id: ref(x.para_conta_id) }));
  inserir.rendimentos = falta("rendimentos").map((x) => ({ ...limpar(x), id: novoId(x.id), conta_id: ref(x.conta_id) }));
  const chave = (o) => `${o.mes.slice(0, 7)} ${o.categoria_id ?? ""}`, planos = new Set((atual.orcamentos ?? []).map(chave));
  inserir.orcamentos = falta("orcamentos").map((o) => ({ ...limpar(o), id: novoId(o.id), categoria_id: ref(o.categoria_id) })).filter((o) => !planos.has(chave(o)));
  return { inserir, atualizar };
}
