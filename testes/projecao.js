import { abrir } from "./apoio.js";

const t = await abrir(), { p, banco, conferir: ok, ir } = t;
await t.entrar();
const texto = (sel) => p.locator(sel).first().textContent();
const atualizar = async () => { await p.reload(); await p.waitForSelector(".quadro"); await p.waitForTimeout(100); };
const conta = (x) => ({ limite: null, dia_fechamento: null, dia_vencimento: null, acompanhar_desde: null, saldo_inicial: 0, faturas_iniciais: {}, ...x });
const lancar = (tipo, data, valor, descricao, conta_id, x = {}) => banco.lancamentos.push({ id: crypto.randomUUID(), tipo, data, valor, descricao, categoria_id: null, conta_id, fatura_mes: null, ...x });

await ir("projecao"); ok("sem saldo, explica o que falta", (await texto(".vazio")).includes("informe o saldo"));
await ir("contas"); ok("sem saldo, não mostra o resumo", await p.locator(".resumo-projecao").count() === 0);
banco.contas.push(conta({ id: "a", tipo: "conta", nome: "Corrente", saldo_inicial: 1000, acompanhar_desde: "2026-12-20" }), conta({ id: "s", tipo: "conta", nome: "Antiga" }), conta({ id: "p", tipo: "caixinha", nome: "Praia", saldo_inicial: 500, acompanhar_desde: "2026-12-20" }),
  conta({ id: "k", tipo: "cartao", nome: "<b>Inter", dia_fechamento: 19, dia_vencimento: 25, acompanhar_desde: "2026-11-19", faturas_iniciais: { "2026-12": 300, "2027-01": 400, "2027-02": 350 } }));
await ir("projecao"); await atualizar();
ok("só com faturas, desconta no vencimento", (await t.numero(".saldo .valor")) === 700);
ok("lembra de lançar o salário", (await texto(".notas")).includes("Nenhuma receita prevista") && (await texto(".notas")).includes("1 conta está sem saldo"));
lancar("receita", "2027-01-05", 2000, "Salário", "a", { serie_tipo: "repeticao" }); lancar("despesa", "2026-12-28", 900, "Aluguel", "a"); lancar("despesa", "2026-12-22", 50, "Mercado", "k", { fatura_mes: "2027-01-01" });
banco.orcamentos.push({ id: "o", mes: "2026-12-01", categoria_id: null, valor: 1000 });
await atualizar();
ok("avisa em que dia falta dinheiro", (await t.numero(".saldo .valor")) === -200 && /em 28\/12 o saldo chega a −R\$\s200,00/.test(await texto(".saldo .frase")));
ok("mostra o efeito do orçamento", /fica em −R\$\s250,00/.test(await texto(".saldo .frase")));
await t.foto("j-dez");
await p.click('a[href="#projecao/2027-01"]'); await p.waitForTimeout(80);
ok("janeiro soma o salário e a fatura com a compra nova", (await t.numero(".saldo .valor")) === 1350 && (await t.numero("#proj-total")) === 1350);
ok("separa o definido do estimado", /Faturas com valor definido− R\$\s300,00/.test(await texto(".contas-projecao")) && /Faturas ainda abertas− R\$\s450,00/.test(await texto(".contas-projecao")));
await t.foto("j-jan");
await p.click("[data-acao=prever-mes]"); ok("prever abre no mês escolhido", (await p.inputValue("dialog [name=data]")) === "2027-01-01");
await p.fill("dialog [name=valor]", "150"); await p.selectOption("dialog [name=conta]", { label: "Corrente" }); await p.click("dialog button[value=fechar]"); await p.waitForTimeout(150);
ok("o previsto entra na conta", (await t.numero(".saldo .valor")) === 1200);
await p.goBack(); await p.waitForTimeout(80); ok("voltar funciona entre os meses", (await t.numero(".saldo .valor")) === -200);
await ir("contas"); ok("resumo em Contas", (await texto(".resumo-projecao")).includes("Pode faltar dinheiro em 28/12"));
await ir("mes"); await p.evaluate(() => document.querySelector("[data-acao=hoje]")?.click()); ok("resumo no mês atual", await p.locator(".resumo-projecao").count() === 1);
await p.click("[data-acao=periodo][data-n='1']"); ok("sem resumo em outros meses", await p.locator(".resumo-projecao").count() === 0);
await t.larguras(["projecao", "projecao/2027-02", "contas"]);
await p.setViewportSize({ width: 1280, height: 900 }); await p.emulateMedia({ colorScheme: "dark" }); await ir("projecao/2027-01"); await t.foto("j-escuro", false);
await t.fim();
