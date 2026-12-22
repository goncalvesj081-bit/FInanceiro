import fs from "node:fs";
import { abrir } from "./apoio.js";

const DESPESAS = [], RECEITAS = [];
const LOJAS = [["Alimentação", "Supermercado BH", "Nubank", 86.4], ["Stream/Jogo", "Steam", "nubank ", 39.9], ["Alimentação", "Padaria", "Pix", 14.5], ["Internet", "Provedor", "Pix", 99.9], ["Outros", "<img src=x onerror=alert(1)>", "Nubank", 25]];
for (let m = 4; m <= 11; m++) {
  for (let d = 1; d <= (m === 11 ? 22 : 28); d += 2) {
    const e = LOJAS[(d + m) % 5];
    DESPESAS.push({ DATA: new Date(Date.UTC(2026, m, d, 3)).toISOString(), VALOR: +(e[3] * (1 + ((d * 7) % 5))).toFixed(2), CATEGORIA: e[0], CONTA: e[2], ESTABELECIMENTO: e[1] });
  }
  RECEITAS.push({ DATA: `05/${m + 1}/2026`, VALOR: m > 6 ? 4000 : 3200, CATEGORIA: "Salário", PAGADOR: "Empresa" });
}
const boas = DESPESAS.length + 3;
DESPESAS.push({ DATA: "21/12/2026", VALOR: "10,00", CATEGORIA: "Outros" }, { DATA: "21/12/2026", VALOR: "10,00", CATEGORIA: "outros" }, { DATA: "20/12/2026", VALOR: -50, CATEGORIA: "Outros" }, { DATA: "x", VALOR: 5 });

const t = await abrir({ planilha: { DESPESAS, RECEITAS } }), { p, banco, conferir: ok, ir } = t;
await p.goto(t.url);
await t.foto("login");
await p.fill("[name=email]", "teste@exemplo.com"); await p.fill("[name=senha]", "errada12"); await p.click("form button"); await p.waitForTimeout(200);
ok("senha errada explica o erro", (await t.aviso()).includes("incorretos"));
await t.entrar();
ok("cria as categorias iniciais", banco.categorias.length === 9);

await p.click(".menu .novo");
await p.fill("[name=valor]", "100"); await p.fill("[name=descricao]", "Tênis"); await p.selectOption("[name=categoria]", "nova"); await p.fill("[name=nova]", "Roupas");
await p.selectOption("[name=repete]", "parcelar"); await p.fill("[name=vezes]", "3");
await t.foto("form", false);
await p.click("dialog button[value=fechar]"); await p.waitForSelector(".saldo");
ok("parcelas somam o total", banco.lancamentos.length === 3 && Math.round(banco.lancamentos.reduce((s, l) => s + l.valor * 100, 0)) === 10000);
ok("parcelas viram o ano", banco.lancamentos.map((l) => l.data.slice(0, 7)).join() === "2026-12,2027-01,2027-02");
ok("série marcada como parcela", banco.lancamentos.every((l) => l.serie_tipo === "parcela"));

await ir("ajustes");
await p.fill("[name=token]", "nao"); await p.click("#importar button"); await p.waitForTimeout(200);
ok("código errado explica o erro", (await t.aviso()).includes("recusou"));
for (const vez of [1, 2]) {
  await p.fill("[name=token]", "tk"); await p.click("#importar button"); await p.waitForSelector("dialog[open] table");
  const texto = await p.locator("dialog").textContent();
  ok(`importação ${vez}: ${vez === 1 ? "mostra o que entrou e a linha que ficou de fora" : "não duplica"}`, vez === 1 ? texto.includes(`${boas + RECEITAS.length} lançamentos novos`) && texto.includes(`linha ${DESPESAS.length + 1}`) : texto.includes("0 lançamentos novos"));
  if (vez === 1) await t.foto("conferencia", false);
  await p.click("dialog .botao[data-fechar]");
}
ok("todas as linhas válidas entraram", banco.lancamentos.length === 3 + boas + RECEITAS.length);
ok("estorno entrou negativo", banco.lancamentos.some((l) => l.valor === -50));
ok("nomes iguais não duplicam", banco.contas.length === 2 && banco.categorias.filter((c) => /^outros$/i.test(c.nome)).length === 1);
ok("total do ano confere com a planilha", await (async () => {
  await ir("ano");
  const esperado = RECEITAS.reduce((s, l) => s + l.VALOR, 0) - DESPESAS.slice(0, -1).reduce((s, l) => s + (typeof l.VALOR === "number" ? l.VALOR : 10), 0) - 33.34;
  return Math.abs((await t.numero(".saldo .valor")) - esperado) < 0.005;
})());

await ir("ajustes");
const ali = banco.categorias.find((c) => c.nome === "Alimentação");
await p.fill(`[data-muda=categoria][data-id="${ali.id}"]`, "Comida"); await p.keyboard.press("Tab"); await p.waitForTimeout(100);
ok("renomeia a categoria", ali.nome === "Comida");
banco.orcamentos.push({ id: "o1", mes: "2026-12-01", categoria_id: ali.id, valor: 1500 }, { id: "o2", mes: "2026-12-01", categoria_id: null, valor: 3000 });

await ir("lancamentos");
await p.fill("#f-busca", "tenis"); ok("busca ignora acento", (await p.locator(".item").count()) === 1);
await p.click(".item"); await p.fill("[name=valor]", "50,25"); await p.click("dialog button[value=fechar]"); await p.waitForTimeout(150);
ok("editar", banco.lancamentos.some((l) => l.valor === 50.25 && l.parcela === 1));
await p.click(".item"); await p.click("#excluir"); await p.click("[data-r=futuras]"); await p.waitForTimeout(150);
ok("excluir esta parcela e as próximas", !banco.lancamentos.some((l) => l.grupo_id));

await ir("ajustes");
const baixar = async (acao) => { const [d] = await Promise.all([p.waitForEvent("download"), p.click(`[data-acao=${acao}]`)]); return fs.readFileSync(await d.path(), "utf8"); };
const csv = await baixar("exportar");
ok("CSV com todas as linhas e estorno numérico", csv.split("\r\n").length === banco.lancamentos.length + 1 && csv.includes('"-50,00"'));
const copia = await baixar("backup"), antes = banco.lancamentos.length, total = () => Math.round(banco.lancamentos.reduce((s, l) => s + l.valor * 100, 0)), soma = total();
const restaurar = async () => { await ir("ajustes"); await p.setInputFiles("#arquivo-backup", { name: "b.json", mimeType: "application/json", buffer: Buffer.from(copia) }); await p.click("[data-r=sim]"); await p.waitForTimeout(400); };
await restaurar(); ok("restaurar sem perda não duplica", banco.lancamentos.length === antes);
banco.lancamentos.splice(0, 40); await restaurar(); await restaurar(); ok("restaura o que faltava, uma vez só", banco.lancamentos.length === antes && total() === soma);
for (const k in banco) banco[k] = []; await restaurar(); ok("restaura tudo num banco vazio", banco.lancamentos.length === antes && total() === soma && banco.lancamentos.every((l) => !l.categoria_id || banco.categorias.some((c) => c.id === l.categoria_id)) && banco.orcamentos.length === 2 && banco.orcamentos.some((o) => o.categoria_id === banco.categorias.find((c) => c.nome === "Comida").id && o.valor === 1500));
await p.setInputFiles("#arquivo-backup", { name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") }); await p.waitForTimeout(150);
ok("arquivo errado é recusado", (await t.aviso()).includes("não é um backup"));

await t.larguras(["mes", "lancamentos", "ano", "ajustes"]);
for (const r of ["mes", "ano", "ajustes"]) { await ir(r); await t.foto(`m-${r}`); }
await ir("ajustes"); await p.click("[data-acao=sair]"); await p.waitForSelector(".entrada"); ok("sair", true);
await t.fim();
