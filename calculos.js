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

/* ---------- Contas ---------- */
// Saldo no fim do dia `ate`. Nulo enquanto a conta não tem ponto de partida.
export function saldoConta(conta, lancamentos, transferencias, ate) {
  if (!conta.acompanhar_desde) return null;
  const vale = (x) => x.data >= conta.acompanhar_desde && x.data <= ate;
  const ls = lancamentos.filter((l) => l.conta_id === conta.id && vale(l)), ts = transferencias.filter(vale);
  return arredondar(conta.saldo_inicial + soma(doTipo(ls, "receita")) - soma(doTipo(ls, "despesa"))
    + soma(ts.filter((t) => t.para_conta_id === conta.id)) - soma(ts.filter((t) => t.de_conta_id === conta.id)));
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
  // No cartão o saldo inicial é negativo: o que já se devia entra na primeira fatura.
  const anterior = mes === faturaDe(cartao, cartao.acompanhar_desde) ? arredondar(-cartao.saldo_inicial) : 0;
  const total = arredondar(soma(compras) + anterior), pago = soma(pagamentos), falta = arredondar(total - pago);
  const datas = datasDaFatura(cartao, mes), aberta = faturaDe(cartao, hoje);
  let situacao = mes > aberta ? "futura" : mes === aberta ? "aberta" : "fechada";
  if (total > 0 && falta <= 0) situacao = "paga";
  else if (falta > 0 && hoje > datas.vencimento) situacao = "vencida";
  return { mes, compras, pagamentos, anterior, total, pago, falta, situacao, ...datas };
}
export function faturasDoCartao(cartao, lancamentos, transferencias, hoje) {
  const meses = new Set([faturaDe(cartao, hoje), faturaDe(cartao, cartao.acompanhar_desde)]);
  for (const l of lancamentos) if (l.conta_id === cartao.id && l.fatura_mes) meses.add(l.fatura_mes.slice(0, 7));
  for (const t of transferencias) if (t.para_conta_id === cartao.id && t.fatura_mes) meses.add(t.fatura_mes.slice(0, 7));
  return [...meses].sort().map((m) => fatura(cartao, m, lancamentos, transferencias, hoje));
}
export function limiteDisponivel(cartao, faturas) {
  return cartao.limite == null ? null : arredondar(cartao.limite - faturas.reduce((t, f) => t + f.falta, 0));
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
    const tem = new Set(atual[t].map((x) => x.id));
    return copia[t].filter((x) => !tem.has(x.id) && !tem.has(novoId(x.id)));
  };
  inserir.lancamentos = falta("lancamentos").filter((l) => !chaves.has(l.chave_importacao))
    .map((l) => ({ ...limpar(l), id: novoId(l.id), categoria_id: ref(l.categoria_id), conta_id: ref(l.conta_id) }));
  inserir.transferencias = falta("transferencias")
    .map((x) => ({ ...limpar(x), id: novoId(x.id), de_conta_id: ref(x.de_conta_id), para_conta_id: ref(x.para_conta_id) }));
  return { inserir, atualizar };
}
