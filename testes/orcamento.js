import { abrir } from "./apoio.js";

const t = await abrir(), { p, banco, conferir: ok, ir } = t;
await t.entrar();
const cat = (nome) => banco.categorias.find((c) => c.nome === nome).id;
const lancar = (tipo, data, valor, nome, descricao = "") => banco.lancamentos.push({ id: crypto.randomUUID(), tipo, data, valor, descricao, categoria_id: nome && cat(nome), conta_id: null, fatura_mes: null });
const salvar = async () => { await p.click("dialog .principal"); await p.waitForSelector("dialog", { state: "hidden" }); await p.waitForTimeout(80); };
const plano = (nome) => p.locator(`dialog [data-plano="${nome ? cat(nome) : ""}"]`);
const mudar = async (n) => { await p.click(`[data-acao=periodo][data-n="${n}"]`); await p.waitForTimeout(40); };
const texto = (sel) => p.locator(sel).textContent();
const atualizar = async () => { await p.reload(); await p.waitForSelector(".quadro"); await p.waitForTimeout(100); };

await ir("mes"); ok("convida a planejar mesmo sem lançamentos", (await texto(".resumo-orcamento")).includes("Definir"));
for (const m of ["09", "10", "11"]) { lancar("despesa", `2026-${m}-05`, 401, "Alimentação"); lancar("despesa", `2026-${m}-06`, 1200, "Moradia"); }
lancar("receita", "2026-12-05", 3000, "Salário"); lancar("despesa", "2026-12-10", 450, "Alimentação", "Mercado"); lancar("despesa", "2026-12-12", 80, "Lazer", "Cinema");
lancar("despesa", "2026-12-15", -30, "Alimentação", "Devolução"); lancar("despesa", "2026-12-28", 1200, "Moradia", "Aluguel"); lancar("despesa", "2027-01-28", 1200, "Moradia", "Aluguel");
await ir("orcamento"); await atualizar();
ok("sem plano, explica o que fazer", (await texto(".vazio")).includes("dezembro"));

await p.click("[data-acao=editar-orcamento]"); await p.click("[data-sugerir]");
ok("sugere a média arredondada", (await plano("Alimentação").inputValue()) === "410,00" && (await plano("Moradia").inputValue()) === "1200,00" && (await plano("Lazer").inputValue()) === "");
await plano("Alimentação").fill("400"); await plano("Moradia").fill("abc"); await p.click("dialog .principal"); ok("recusa valor inválido", await p.locator("dialog[open]").count() === 1);
await plano("Moradia").fill("1.200"); await t.foto("o-form", false); await salvar();
ok("só com categorias, o plano é a soma delas", (await t.numero(".saldo .separado dd")) === 1600 && /Acima/.test(await texto(".saldo")) && (await t.numero(".saldo .valor")) === 20);
ok("gasto fora do plano aparece à parte", /80,00 foram para categorias sem orçamento/.test(await texto(".saldo")));
await p.click("[data-acao=editar-orcamento]"); await plano().fill("2.500"); ok("mostra quanto sobra do total", /Sobram R\$\s900,00/.test(await texto("[data-soma]"))); await salvar();
ok("com total, todos os gastos contam", (await t.numero(".saldo .valor")) === 800 && (await t.numero("#orc-gasto")) === 500 && (await t.numero("#orc-previsto")) === 1200);
ok("divide o que resta pelos dias", /R\$\s80,00 por dia/.test(await texto(".saldo .frase")));
await t.foto("o-tela");

await mudar(1); ok("vale para os meses seguintes", (await t.numero(".saldo .valor")) === 1300);
await p.click("[data-acao=editar-orcamento]"); await plano().fill("4000"); await p.check("dialog [name=vale][value=so]"); await salvar();
ok("ajuste só deste mês", (await t.numero(".saldo .separado dd")) === 4000);
await mudar(1); ok("o mês seguinte volta ao plano anterior", (await t.numero(".saldo .separado dd")) === 2500);
await mudar(-1); await mudar(-1); ok("o mês anterior não muda", (await t.numero(".saldo .separado dd")) === 2500);
await mudar(-1); ok("não inventa plano para o passado", await p.locator(".vazio").count() === 1); await mudar(1);
await p.click("[data-acao=editar-orcamento]"); ok("avisa que iguala os meses à frente", (await texto("[data-vale]")).includes("já ajustou")); await plano().fill(""); await plano("Lazer").fill("100"); await salvar();
await mudar(1); await mudar(1); ok("em diante vale para todos, e dá para tirar o total", (await t.numero(".saldo .separado dd")) === 1700); await mudar(-1); await mudar(-1);
ok("não cria linhas repetidas", new Set(banco.orcamentos.map((o) => o.mes + o.categoria_id)).size === banco.orcamentos.length);

await p.click("[data-acao=prever]"); ok("prever sugere uma data futura", (await p.inputValue("dialog [name=data]")) === "2026-12-23");
await p.fill("dialog [name=valor]", "50"); await p.selectOption("dialog [name=categoria]", { label: "Lazer" }); await p.click("dialog button[value=fechar]"); await p.waitForTimeout(150);
ok("gasto previsto já reserva o valor", (await t.numero("#orc-previsto")) === 1250 && /Passou R\$\s30,00/.test(await texto(".categorias")));
banco.contas.push({ id: "k", tipo: "cartao", nome: "Inter", saldo_inicial: 0, limite: null, dia_fechamento: 19, dia_vencimento: 25, acompanhar_desde: "2026-11-19", faturas_iniciais: { "2026-12": 300 } }); await atualizar();
ok("avisa das parcelas anteriores ao app", /300,00 de compras feitas antes/.test(await texto(".nota")));
await ir("mes"); ok("resumo na tela do mês", /2 categorias passaram/.test(await texto(".resumo-orcamento"))); await t.foto("o-mes");
await t.larguras(["orcamento", "mes"]);
await p.setViewportSize({ width: 1280, height: 900 }); await p.emulateMedia({ colorScheme: "dark" }); await ir("orcamento"); await t.foto("o-escuro", false);
await t.fim();
