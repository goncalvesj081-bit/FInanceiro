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
  let ignoradas = 0;
  for (const l of linhas) {
    const data = lerDataPlanilha(l.DATA);
    const valor = typeof l.VALOR === "number" ? Math.round(l.VALOR * 100) / 100 : lerValor(l.VALOR);
    if (!data || !(valor > 0)) {
      if (String(l.DATA ?? "").trim() || String(l.VALOR ?? "").trim()) ignoradas++;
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
