import { abrir } from "./apoio.js";

const t = await abrir(), { p, banco, conferir: ok, ir } = t;
await t.entrar();
const texto = (sel) => p.locator(sel).first().textContent();
const atualizar = async () => { await p.reload(); await p.waitForSelector(".quadro"); await p.waitForTimeout(100); };
const cat = (n) => banco.categorias.find((c) => c.nome === n).id;
const lancar = (tipo, data, valor, descricao, nome) => banco.lancamentos.push({ id: crypto.randomUUID(), tipo, data, valor, descricao, categoria_id: cat(nome), conta_id: null, fatura_mes: null });

// Como está hoje o app do usuário: um lançamento só.
lancar("despesa", "2026-12-20", 30, "Padaria", "Alimentação"); await ir("mes"); await atualizar();
ok("sem histórico, não inventa alerta", /Nada fora do normal/.test(await texto(".resumo-alertas")));
await ir("alertas"); ok("explica o que falta", /Ainda não há gastos de meses anteriores/.test(await texto(".nota-historico"))); await t.foto("r-vazio");

for (const m of ["09", "10", "11"]) { lancar("receita", `2026-${m}-05`, 3000, "Salário", "Salário"); lancar("despesa", `2026-${m}-03`, 900, "Aluguel", "Moradia"); lancar("despesa", `2026-${m}-10`, 39.9, "Netflix", "Assinaturas"); lancar("despesa", `2026-${m}-08`, 100, "<i>Internet", "Moradia"); for (const d of ["12", "15", "18"]) lancar("despesa", `2026-${m}-${d}`, m === "11" ? 90 : 40, "Lanche", "Lazer"); }
lancar("despesa", "2026-12-03", 900, "Aluguel", "Moradia"); lancar("despesa", "2026-12-10", 44.9, "NETFLIX.COM", "Assinaturas"); lancar("despesa", "2026-12-15", 400, "Show", "Lazer");
banco.orcamentos.push({ id: "o", mes: "2026-12-01", categoria_id: cat("Moradia"), valor: 1000 });
await atualizar();
const agora = await texto("#alertas-agora");
ok("categoria acima do normal", /Lazer acima do normal/.test(agora) && /R\$\s400,00 este mês/.test(agora) && /R\$\s170,00/.test(agora));
ok("perto do limite do orçamento", /Moradia perto do limite/.test(agora) && /90%/.test(agora));
ok("assinatura mais cara", /NETFLIX.COM ficou mais caro/.test(agora) && /39,90 para R\$\s44,90/.test(agora));
ok("conta que não apareceu", /<i>Internet ainda não apareceu/.test(agora));
ok("lista os gastos que se repetem", await p.locator("#repetidos li").count() === 3 && (await t.numero("#repetidos header .num")) === 1044.9);
ok("resumo do mês passado", /Lanche apareceu 3 vezes, somando R\$\s270,00/.test(await texto(".resumo-mes")) && /Lazer subiu: R\$\s150,00/.test(await texto(".resumo-mes")));
await t.foto("r-alertas");
const antes = banco.lancamentos.length;
await p.click('[data-acao=lancar-repetido]'); ok("lançar vem preenchido", (await p.inputValue("dialog [name=valor]")) === "100,00" && (await p.inputValue("dialog [name=data]")) === "2026-12-08" && (await p.locator("dialog [name=categoria] option:checked").textContent()) === "Moradia" && banco.lancamentos.length === antes);
await p.click("dialog button[value=fechar]"); await p.waitForTimeout(150); ok("depois de lançar, o alerta some", !/ainda não apareceu/.test(await texto("#alertas-agora")));
ok("orçamento usado por inteiro", /Moradia no limiteJá usou todo o orçamento/.test(await texto("#alertas-agora")));
await p.click('[aria-label="Prever Aluguel"]'); await p.waitForSelector("dialog[open]"); ok("prever repete por 6 meses", /900,00 por mês durante 6 meses/.test(await texto("#resumo-vezes")) && (await p.inputValue("dialog [name=data]")) === "2027-01-03"); await t.foto("r-prever", false);
await p.click("dialog button[value=fechar]"); await p.waitForTimeout(150); ok("previsto não é oferecido de novo", await p.locator('[aria-label="Prever Aluguel"]').count() === 0 && banco.lancamentos.length === antes + 7);
await p.click('[aria-label^="Dispensar: Lazer"]'); ok("dispensar tira o alerta", !/Lazer acima/.test(await texto("#alertas-agora")));
await p.click('[aria-label="NETFLIX.COM não se repete"]'); ok("corrigir uma sugestão tira os alertas dela", !/NETFLIX/.test(await texto("#alertas-agora")) && await p.locator("#repetidos li").count() === 2); await atualizar(); ok("continua dispensado depois de recarregar", !/Lazer acima/.test(await texto("#alertas-agora")));
await p.click("[data-acao=redefinir-alertas]"); ok("dá para voltar atrás", /Lazer acima/.test(await texto("#alertas-agora")));
await p.click("[data-acao=ver-gastos]"); await p.waitForSelector("#f-busca"); ok("tocar mostra os gastos da categoria", /Show/.test(await texto(".quadro")) && !/Aluguel/.test(await texto(".quadro .lista")));
await ir("mes"); ok("a tela Mês mostra os primeiros", await p.locator(".resumo-alertas li").count() <= 3 && await p.locator(".resumo-alertas li").count() > 0); await t.foto("r-mes");
await p.click("[data-acao=periodo][data-n='-1']"); ok("mês fechado mostra o resumo", await p.locator(".resumo-mes").count() === 1 && await p.locator(".resumo-alertas").count() === 0); await p.click("[data-acao=hoje]");
await p.clock.setFixedTime(new Date("2027-01-02T12:00:00-03:00")); await ir("alertas"); await atualizar(); await p.click("[data-acao=ver-resumo]"); await p.waitForTimeout(80); ok("no começo do mês, avisa do resumo", /Resumo de dezembro/.test(await texto(".resumo-mes")));
await p.clock.setFixedTime(new Date("2026-12-22T15:00:00-03:00"));
await t.larguras(["alertas", "mes"]);
await p.setViewportSize({ width: 1280, height: 900 }); await p.emulateMedia({ colorScheme: "dark" }); await ir("alertas"); await t.foto("r-escuro", false);
await t.fim();
