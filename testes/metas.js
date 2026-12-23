import { abrir } from "./apoio.js";

const t = await abrir(), { p, banco, conferir: ok, ir } = t;
await t.entrar();
const texto = (sel) => p.locator(sel).first().textContent();
const salvar = async () => { await p.click("dialog .acoes .principal"); await p.waitForSelector("dialog", { state: "hidden" }); await p.waitForTimeout(80); };
const pote = () => banco.contas.find((c) => c.nome === "Praia");
const recusa = async (nome) => { await p.click("dialog .acoes .principal"); ok(nome, await p.locator("dialog[open]").count() === 1); };

await ir("contas"); await p.click("[data-tipo=conta][data-acao=nova-conta]"); await p.fill("dialog [name=nome]", "Corrente"); await p.fill("dialog [name=saldo]", "2000"); ok("meta não aparece em conta", !(await p.locator("dialog [name=meta]").isVisible())); await salvar();
await p.click("[data-tipo=caixinha][data-acao=nova-conta]"); await p.fill("dialog [name=nome]", "Praia"); await p.fill("dialog [name=guardado]", "817,15"); await salvar();
ok("caixinha sem meta continua valendo", pote().meta_valor === null);
await p.click(".item-caixinha"); await p.click("#meta [data-acao=editar-conta]");
ok("definir leva ao campo da meta", await p.evaluate(() => document.activeElement.name) === "meta");
await p.fill("dialog [name=prazo]", "2027-06-30"); await recusa("prazo pede um valor");
await p.fill("dialog [name=meta]", "3.000"); await p.fill("dialog [name=prazo]", "2026-12-01"); await recusa("recusa prazo no passado");
await p.fill("dialog [name=prazo]", "2027-06-30"); await t.foto("q-form", false); await salvar();
ok("definir a meta não mexe no saldo", pote().meta_valor === 3000 && pote().meta_prazo === "2027-06-30" && pote().saldo_inicial === 817.15);
ok("mostra quanto falta e quanto por mês", /27% concluído/.test(await texto("#meta")) && /Faltam R\$\s2\.182,85/.test(await texto("#meta")) && /363,81 por mês/.test(await texto("#meta")));
await p.click("[data-modo=guardar]"); await p.fill("dialog [name=valor]", "182,85"); await salvar();
ok("guardar avança a meta e sai da conta", /33% concluído/.test(await texto("#meta"))); await ir("contas");
ok("a lista mostra o andamento", /33% de R\$\s3\.000, até jun\/2027/.test(await texto(".item-caixinha")) && (await t.numero(".saldo .valor")) === 1817.15);
await t.foto("q-lista");

pote().acompanhar_desde = "2026-08-22"; banco.transferencias[0].data = "2026-09-10"; banco.rendimentos.push({ id: "r", conta_id: pote().id, data: "2026-11-30", valor: 17.15 }); await p.reload(); await p.waitForSelector(".quadro");
await ir(`caixinha/${pote().id}`);
ok("compara o ritmo com o prazo", /No seu ritmo, de R\$\s\d+,\d\d por mês/.test(await texto("#meta")) && /depois do prazo/.test(await texto("#meta")));
ok("evolução com a linha da meta", await p.locator("#g-caixinha .ponto").count() === 5 && /Meta R\$\s3\.000/.test(await texto("#g-caixinha .legenda"))); await t.foto("q-caixinha");
await p.click("#meta [data-acao=editar-conta]"); await p.fill("dialog [name=meta]", "1000"); await salvar(); ok("meta alcançada", /100% concluído/.test(await texto("#meta")) && /Meta alcançada/.test(await texto("#meta")));
pote().meta_valor = 5000; pote().meta_prazo = "2026-12-01"; await p.reload(); await p.waitForSelector("#meta");
ok("avisa prazo vencido", /O prazo era 01\/12/.test(await texto("#meta")));
await p.click("#meta [data-acao=editar-conta]"); await salvar(); ok("salvar com prazo antigo sem mexer nele", pote().meta_prazo === "2026-12-01");
await p.click("#meta [data-acao=editar-conta]"); await p.fill("dialog [name=meta]", ""); await p.fill("dialog [name=prazo]", ""); await salvar(); ok("dá para tirar a meta", pote().meta_valor === null && /Definir/.test(await texto("#meta")));
pote().meta_valor = 3000; pote().meta_prazo = "2027-06-30"; await p.reload(); await p.waitForSelector("#meta");
await t.larguras([`caixinha/${pote().id}`, "contas"]);
await p.setViewportSize({ width: 1280, height: 900 }); await p.emulateMedia({ colorScheme: "dark" }); await ir(`caixinha/${pote().id}`); await t.foto("q-escuro", false);
await t.fim();
