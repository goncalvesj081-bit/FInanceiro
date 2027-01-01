import { abrir } from "./apoio.js";

const t = await abrir(), { p, banco, conferir: ok, ir } = t;
const conta = (x) => ({ limite: null, dia_fechamento: null, dia_vencimento: null, acompanhar_desde: null, saldo_inicial: 0, faturas_iniciais: {}, ...x });
banco.contas.push(conta({ id: "a", tipo: "conta", nome: "Corrente", saldo_inicial: 1000, acompanhar_desde: "2026-12-20" }), conta({ id: "p", tipo: "caixinha", nome: "Reserva", acompanhar_desde: "2026-12-01" }),
  conta({ id: "k", tipo: "cartao", nome: "Inter", dia_fechamento: 19, dia_vencimento: 25, acompanhar_desde: "2026-12-19" }));
const salvar = async () => { await p.click("dialog .acoes .principal"); await p.waitForTimeout(150); };
const lancar = async (valor, descricao, data, tipo = "despesa") => {
  await p.click(".menu .novo"); await p.check(`dialog [name=tipo][value=${tipo}]`, { force: true }); await p.fill("dialog [name=valor]", valor); await p.fill("dialog [name=descricao]", descricao); await p.fill("dialog [name=data]", data);
  await p.selectOption("dialog [name=conta]", ""); await p.selectOption("[name=repete]", "repetir"); await p.fill("[name=vezes]", "3");
};
const internet = (n) => banco.lancamentos.find((l) => l.descricao === "<i>Internet" && l.parcela === n);
const dia = async (d) => { await p.clock.setFixedTime(new Date(`${d}T12:00:00-03:00`)); await p.reload(); await p.waitForSelector(".quadro"); await ir("alertas"); await ir("mes"); };
await t.entrar();
await p.click(".menu .novo"); ok("gasto avulso continua com Não informar", (await p.locator("dialog [name=conta] option").first().textContent()) === "Não informar"); await p.click("dialog [data-fechar]");
await lancar("145,90", "<i>Internet", "2026-12-23");
ok("repetir sem conta vira Confirmar no dia", (await p.locator("dialog [name=conta] option").first().textContent()) === "Confirmar no dia" && /pergunta de qual conta ou cartão saiu/.test(await p.locator("#resumo-vezes").textContent())); await t.foto("k-lancar", false);
await p.selectOption("dialog [name=conta]", "a"); ok("com conta escolhida, não promete perguntar", !/pergunta/.test(await p.locator("#resumo-vezes").textContent())); await p.selectOption("dialog [name=conta]", ""); await salvar();
await ir("mes"); ok("antes do dia, não pergunta", await p.locator(".confirmar").count() === 0);
await dia("2026-12-23"); ok("no dia, pergunta só o que venceu", await p.locator(".confirmar li").count() === 1 && /<i>Internet.*De onde saiu/s.test(await p.locator(".confirmar").textContent())); await t.foto("k-mes");
await p.click("[data-acao=confirmar-conta]");
ok("oferece contas e cartões, sem caixinha", (await p.locator("dialog option").allTextContents()).slice(1).join() === "Corrente,Inter" && (await p.inputValue("dialog [name=valor]")) === "145,90"); await t.foto("k-confirmar", false);
await salvar(); ok("não confirma sem escolher", await p.locator("dialog[open]").count() === 1 && internet(1).conta_id === null);
await p.selectOption("dialog [name=conta]", "a"); await p.fill("dialog [name=valor]", "150"); await salvar();
ok("grava conta e valor só neste mês", internet(1).conta_id === "a" && internet(1).valor === 150 && internet(1).fatura_mes === null && internet(2).conta_id === null && internet(2).valor === 145.9);
ok("a pergunta some", await p.locator(".confirmar").count() === 0);
await ir("contas"); ok("o saldo da conta desconta", (await t.numero(".saldo .valor")) === 850);
await dia("2027-01-24"); await p.click("[data-acao=confirmar-conta]"); ok("sugere a conta da última vez", (await p.inputValue("dialog [name=conta]")) === "a");
await p.selectOption("dialog [name=conta]", "k"); await salvar(); ok("no cartão, entra na fatura certa", internet(2).conta_id === "k" && internet(2).fatura_mes === "2027-02-01" && internet(2).valor === 145.9);
await lancar("2000", "Salário", "2027-01-24", "receita"); ok("receita também pergunta", /pergunta onde entrou/.test(await p.locator("#resumo-vezes").textContent())); await salvar(); await ir("mes");
await p.click("[data-acao=confirmar-conta]"); ok("receita não oferece cartão", (await p.locator("dialog option").allTextContents()).join() === "Escolha a conta,Corrente");
await p.click("#sem-conta"); await p.waitForTimeout(80); ok("dá para deixar sem conta", await p.locator(".confirmar").count() === 0 && await p.locator("dialog[open]").count() === 0 && banco.lancamentos.find((l) => l.descricao === "Salário").conta_id === null);
await dia("2027-02-24"); await ir("alertas"); ok("aparece também em Alertas", await p.locator(".confirmar li").count() === 2);
await t.larguras(["mes", "alertas"]);
await t.fim();
