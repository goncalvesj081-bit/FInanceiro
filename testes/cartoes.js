import { abrir } from "./apoio.js";

const t = await abrir(), { p, banco, conferir: ok, ir } = t;
const total = (k) => banco.lancamentos.filter((l) => l.tipo === k).reduce((s, l) => s + l.valor, 0);
const salvar = async () => { await p.click("dialog .acoes .principal"); await p.waitForTimeout(150); };
const lancar = async ({ tipo, valor, descricao = "", data, conta, repete, vezes, fatura, estorno }) => {
  await p.click(".menu .novo");
  if (tipo) await p.check(`dialog [name=tipo][value=${tipo}]`, { force: true });
  await p.fill("dialog [name=valor]", valor); await p.fill("dialog [name=descricao]", descricao);
  if (data) await p.fill("dialog [name=data]", data);
  await p.selectOption("dialog [name=conta]", conta ? { label: conta } : "");
  if (repete) { await p.selectOption("[name=repete]", repete); await p.fill("[name=vezes]", vezes); }
  if (fatura) await p.selectOption("[name=fatura]", fatura);
  if (estorno) await p.check("[name=estorno]");
};
await t.entrar();
await ir("contas"); await t.foto("c-vazio");
await p.click('[data-tipo=conta][data-acao=nova-conta]'); await p.fill("dialog [name=nome]", "Corrente"); ok("conta não pede data", !(await p.isVisible("dialog [name=desde]"))); await p.fill("dialog [name=saldo]", "1.000"); await salvar();
ok("saldo informado vale a partir de hoje", banco.contas[0].acompanhar_desde === "2026-12-22" && (await t.numero(".saldo .valor")) === 1000);
banco.contas[0].acompanhar_desde = "2026-12-01";
await p.click('[data-tipo=conta][data-acao=nova-conta]'); await p.fill("dialog [name=nome]", "Reserva"); await p.fill("dialog [name=saldo]", "0"); await salvar();
await p.click('[data-tipo=conta][data-acao=nova-conta]'); await p.fill("dialog [name=nome]", "Nubank"); await salvar();
ok("conta sem saldo informado fica sem saldo", banco.contas.find((c) => c.nome === "Nubank").acompanhar_desde === null);
await lancar({ tipo: "receita", valor: "4000", data: "2026-12-05", conta: "Corrente", descricao: "Salário" }); await salvar();
await lancar({ valor: "100", data: "2026-12-10", conta: "Corrente", descricao: "Luz" }); await salvar();
await lancar({ valor: "77", data: "2026-11-10", conta: "Nubank", descricao: "Antiga" }); await salvar();
await lancar({ valor: "50", data: "2026-12-03", conta: "Nubank", descricao: "Farmácia" }); await salvar();
await ir("contas");
ok("saldo soma receita e desconta despesa", (await t.numero(".saldo .valor")) === 4900);

// Conta com início no futuro: o saldo ficava em zero e nada que já entrou aparecia
const corrente = banco.contas.find((c) => c.nome === "Corrente");
corrente.acompanhar_desde = "2027-01-01"; corrente.saldo_inicial = 0; await p.reload(); await ir("contas");
ok("início no futuro pede o saldo em vez de mostrar zero", (await p.locator('.item:has-text("Corrente")').textContent()).includes("Toque para informar"));
await p.click('.item:has-text("Corrente")'); ok("e o campo vem vazio", (await p.inputValue("dialog [name=saldo]")) === ""); await p.fill("dialog [name=saldo]", "4.800"); await t.foto("c-saldo", false); await salvar();
ok("informar o saldo de hoje resolve", (await t.numero(".saldo .valor")) === 4800 && corrente.acompanhar_desde <= "2026-12-22");
await lancar({ valor: "30", data: "2026-12-22", conta: "Corrente", descricao: "Pão" }); await salvar(); await ir("contas");
ok("lançamento novo mexe no saldo", (await t.numero(".saldo .valor")) === 4770);
await p.click('.item:has-text("Corrente")'); await p.fill("dialog [name=saldo]", "-5"); await salvar();
ok("corrigir com valor negativo bate com o informado", (await p.locator(".saldo .valor").textContent()).match(/[-−]/) && corrente.saldo_inicial === 25);
await p.click('.item:has-text("Corrente")'); ok("reabrir mostra o saldo de hoje", (await p.inputValue("dialog [name=saldo]")) === "-5,00"); await salvar();
ok("salvar sem mudar mantém o saldo", corrente.saldo_inicial === 25);
corrente.acompanhar_desde = "2026-12-01"; corrente.saldo_inicial = 1000; banco.lancamentos.splice(banco.lancamentos.findIndex((l) => l.descricao === "Pão"), 1); await p.reload(); await ir("contas");

// Conta importada vira cartão
await p.click('.item:has-text("Nubank")'); await p.check("dialog [name=tipo][value=cartao]", { force: true });
await p.selectOption("dialog [name=fecha]", "25");
ok("sugere acompanhar desde o início do ciclo", (await p.inputValue("dialog [name=desde]")) === "2026-11-25");
await p.selectOption("dialog [name=vence]", "5"); await p.fill("dialog [name=limite]", "2000"); await p.fill(`dialog [data-mes="2027-01"]`, "250"); await t.foto("c-form", false); await salvar();
const fat = (d) => banco.lancamentos.find((l) => l.descricao === d).fatura_mes;
ok("compra do ciclo entrou na fatura e a antiga ficou no histórico", fat("Farmácia") === "2027-01-01" && fat("Antiga") === null);

await lancar({ valor: "300", data: "2026-12-20", conta: "Nubank", descricao: "TV", repete: "parcelar", vezes: "3" }); await t.foto("c-lancar", false); await salvar();
ok("parcelas em faturas seguidas", banco.lancamentos.filter((l) => l.descricao === "TV").map((l) => l.fatura_mes.slice(0, 7)).join() === "2027-01,2027-02,2027-03");
await lancar({ valor: "10", data: "2026-12-24", conta: "Nubank", descricao: "antes" }); await salvar();
await lancar({ valor: "10", data: "2026-12-25", conta: "Nubank", descricao: "no dia" }); await salvar();
await lancar({ valor: "10", data: "2026-12-25", conta: "Nubank", descricao: "movida", fatura: "2027-01" }); await salvar();
ok("dia do fechamento vai para a próxima, e dá para mover", [fat("antes"), fat("no dia"), fat("movida")].join() === "2027-01-01,2027-02-01,2027-01-01");
await lancar({ valor: "20", data: "2026-12-21", conta: "Nubank", descricao: "devolução", estorno: true }); await salvar();
await lancar({ valor: "30", data: "2026-12-21", conta: "Nubank", descricao: "Streaming", repete: "repetir", vezes: "2" }); await salvar();
ok("repetição não é parcela", banco.lancamentos.filter((l) => l.descricao === "Streaming").every((l) => l.serie_tipo === "repeticao" && l.valor === 30));

const k = banco.contas.find((c) => c.nome === "Nubank").id;
await ir(`fatura/${k}/2027-01`);
ok("total da fatura: 200 + 50 + 100 + 10 + 10 − 20 + 30", (await t.numero(".saldo .valor")) === 380);
await p.click('.item:has-text("movida")'); await p.fill("dialog [name=descricao]", "movida2"); await p.click("dialog button[value=fechar]"); await p.waitForTimeout(150);
ok("editar mantém a fatura escolhida", fat("movida2") === "2027-01-01");

const gastoAntes = total("despesa");
await ir(`fatura/${k}/2027-01`); await p.click("[data-acao=pagar]"); await p.fill("dialog [name=valor]", "80"); await p.selectOption("dialog [name=de]", { label: "Corrente" }); await salvar();
ok("pagamento parcial mostra quanto falta", (await p.locator(".frase").textContent()).replace(/\s/g, " ").includes("faltam R$ 300,00"));
await t.foto("c-fatura");
await ir("contas"); await t.foto("c-contas");
ok("pagamento sai da conta", (await t.numero(".saldo .valor")) === 4820);
ok("limite disponível conta parcelas futuras: 2000 − (300 + 140 + 100)", (await p.locator(".limite").textContent()).includes("1.460,00 de"));
ok("pagamento não vira despesa", total("despesa") === gastoAntes && banco.transferencias.length === 1);
await ir(`fatura/${k}/2027-01`); await p.click("[data-acao=pagar]"); ok("sugere o que falta", (await p.inputValue("dialog [name=valor]")) === "300,00"); await salvar();
ok("fatura paga", (await p.locator(".frase").textContent()).includes("Paga") && !(await p.locator("[data-acao=pagar]").count()));
await p.click("[data-acao=apagar-transferencia]"); await p.click("[data-r=sim]"); await p.waitForTimeout(150);
ok("excluir pagamento reabre a fatura", (await p.locator("[data-acao=pagar]").count()) === 1);

await ir("contas"); await p.click("[data-acao=transferir]"); await p.fill("dialog [name=valor]", "500"); await p.selectOption("dialog [name=de]", { label: "Corrente" }); await p.selectOption("dialog [name=para]", { label: "Corrente" }); await p.click("dialog .principal");
ok("não transfere para a mesma conta", await p.locator("dialog[open]").count() === 1);
const saldoAntes = await t.numero(".saldo .valor");
await p.selectOption("dialog [name=para]", { label: "Reserva" }); await salvar();
ok("transferência não muda o total", (await t.numero(".saldo .valor")) === saldoAntes);
await p.click('.item:has-text("Reserva") >> nth=0'); await p.click("#excluir-conta"); await p.click("[data-r=sim]"); await p.waitForTimeout(150);
ok("conta com transferência não é excluída", (await t.aviso()).includes("tem transferências") && banco.contas.length === 3);

// Caixinhas ficam separadas da conta
const naConta = await t.numero(".saldo .valor");
await p.click("[data-tipo=caixinha][data-acao=nova-conta]"); await p.fill("dialog [name=nome]", "Praia"); await p.fill("dialog [name=guardado]", "1.200"); await t.foto("p-form", false); await salvar();
ok("caixinha não entra no saldo da conta", (await t.numero(".saldo .valor")) === naConta && (await t.numero("#guardado")) === 1200);
const despesasAntes = total("despesa");
await p.click("[data-modo=guardar]"); await p.fill("dialog [name=valor]", "300"); await p.selectOption("dialog [name=de]", { label: "Corrente" }); await salvar();
ok("guardar sai da conta e entra na caixinha, sem virar despesa", (await t.numero(".saldo .valor")) === naConta - 300 && (await t.numero("#guardado")) === 1500 && total("despesa") === despesasAntes);
await p.click("[data-modo=resgatar]"); await p.fill("dialog [name=valor]", "100"); await p.selectOption("dialog [name=para]", { label: "Corrente" }); await salvar();
ok("resgatar volta para a conta", (await t.numero(".saldo .valor")) === naConta - 200 && (await t.numero("#guardado")) === 1400);
await p.click('.item:has-text("Praia") >> nth=0'); await p.click("[data-acao=editar-conta]"); ok("edição mostra o saldo atual", (await p.inputValue("dialog [name=guardado]")) === "1400,00");
await p.fill("dialog [name=guardado]", "1412,50"); await salvar(); await ir("contas");
ok("corrigir o valor muda só a caixinha", (await t.numero("#guardado")) === 1412.5 && (await t.numero(".saldo .valor")) === naConta - 200);
await p.clock.setFixedTime(new Date("2027-01-10T15:00:00-03:00"));
await p.click("[data-acao=atualizar-saldo]"); await p.fill("dialog [name=valor]", "1.426,63");
ok("mostra o rendimento antes de salvar", /Rendeu R\$\s14,13 \(1%\)/.test(await p.locator("[data-previa]").textContent())); await t.foto("r-form", false); await salvar();
ok("atualizar saldo guarda o rendimento", banco.rendimentos.length === 1 && banco.rendimentos[0].valor === 14.13 && (await t.numero("#guardado")) === 1426.63);
ok("rendimento não vira receita nem mexe na conta", total("receita") === 4000 && (await t.numero(".saldo .valor")) === naConta - 200);
await t.foto("p-contas"); await p.clock.setFixedTime(new Date("2027-02-10T15:00:00-03:00"));
await p.click('.item:has-text("Praia") >> nth=0'); await p.click("[data-acao=atualizar-saldo]"); await p.fill("dialog [name=valor]", "1440"); await salvar();
ok("rendimentos vão se acumulando", (await t.numero("#rendeu-total")) === 27.5 && (await p.locator(".lista li").count()) === 4); await t.foto("r-caixinha");
await p.click("[data-acao=atualizar-saldo]"); await p.fill("dialog [name=valor]", "1440"); await p.click("dialog .principal"); ok("saldo igual não cria registro", banco.rendimentos.length === 2); await p.click("dialog [data-fechar]");
await t.larguras([`caixinha/${banco.contas.find((c) => c.nome === "Praia").id}`]);
await p.click("[data-acao=apagar-rendimento]"); await p.click("[data-r=sim]"); await p.waitForTimeout(150); ok("excluir rendimento refaz o saldo", (await t.numero(".saldo .valor")) === 1426.63);
await p.clock.setFixedTime(new Date("2026-12-22T15:00:00-03:00")); await ir("contas");
await p.click(".menu .novo"); ok("caixinha não aparece como forma de pagamento", !(await p.locator("dialog [name=conta]").textContent()).includes("Praia")); await p.click("dialog [data-fechar]");

// Mudar o fechamento não mexe nas faturas gravadas
const fotoFaturas = () => banco.lancamentos.map((l) => l.fatura_mes).join(), antes = fotoFaturas();
await ir("contas"); await p.click(`[data-acao=editar-conta][data-id="${k}"]`); await p.selectOption("dialog [name=fecha]", "10"); await salvar();
ok("mudar o fechamento preserva as faturas", fotoFaturas() === antes);
await p.click(`[data-acao=editar-conta][data-id="${k}"]`); await p.selectOption("dialog [name=fecha]", "25"); await salvar();
const inter = () => banco.contas.find((c) => c.nome === "Inter");
await p.click("[data-tipo=cartao][data-acao=nova-conta]"); await p.fill("dialog [name=nome]", "Inter"); await p.selectOption("dialog [name=fecha]", "19"); await p.selectOption("dialog [name=vence]", "25"); await p.fill("dialog [name=limite]", "2850");
await p.fill('dialog [data-mes="2026-12"]', "300"); await p.fill('dialog [data-mes="2027-01"]', "400");
ok("limite usado acompanha as faturas", (await p.inputValue("dialog [name=usado]")) === "700,00");
await p.fill("dialog [name=usado]", "600"); await p.click("dialog .principal"); ok("recusa limite usado menor que as faturas", await p.locator("dialog[open]").count() === 1);
await p.fill("dialog [name=usado]", "1500"); await p.click("dialog summary"); await p.fill('dialog [data-mes="2027-02"]', "350");
ok("mostra o que falta distribuir", (await p.locator("[data-resumo]").textContent()).includes("450,00")); await t.foto("i-form"); await salvar();
ok("guarda as parcelas antigas", JSON.stringify(inter().faturas_iniciais) === '{"2026-12":300,"2027-01":400,"2027-02":350}' && inter().saldo_inicial === -450);
const cartaoInter = p.locator('.folha:has(h2:text-is("Inter"))'); await t.foto("i-contas");
ok("cartão mostra usado e disponível", /Limite usado\s*R\$\s1\.500,00/.test(await cartaoInter.textContent()) && /1\.350,00 de/.test(await cartaoInter.textContent()));
await p.click(`[data-acao=editar-conta][data-id="${inter().id}"]`); await salvar();
ok("salvar de novo não muda nada", inter().saldo_inicial === -450 && inter().faturas_iniciais["2027-01"] === 400);
await lancar({ valor: "90", data: "2026-12-22", conta: "Inter", descricao: "Nova" }); await salvar();
await ir(`fatura/${inter().id}/2027-01`); ok("compra nova soma às parcelas antigas", (await t.numero(".saldo .valor")) === 490);

await p.clock.setFixedTime(new Date("2027-01-03T15:00:00-03:00")); await ir("mes"); await p.click('.menu .ir-mes'); await p.evaluate(() => document.querySelector("[data-acao=hoje]")?.click()); await p.waitForTimeout(80);
ok("avisa a fatura que vai vencer", (await p.locator(".avisos").textContent()).includes("Vence em 05/01")); await t.foto("c-aviso", false);
await p.clock.setFixedTime(new Date("2027-01-06T15:00:00-03:00")); await ir("contas"); await ir("mes");
ok("avisa a fatura vencida", (await p.locator(".avisos").textContent()).includes("Venceu"));
await t.larguras(["contas", `fatura/${k}/2027-01`]);
await p.setViewportSize({ width: 1280, height: 900 }); await ir("contas"); await t.foto("d-contas", false);
await t.fim();
