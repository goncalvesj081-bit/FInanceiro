import { abrir } from "./apoio.js";

const t = await abrir(), { p, banco, conferir: ok, ir } = t;
await t.entrar();
const texto = (sel) => p.locator(sel).first().textContent();
const atualizar = async () => { await p.reload(); await p.waitForSelector(".quadro"); await p.waitForTimeout(100); };
const conta = (x) => ({ limite: null, dia_fechamento: null, dia_vencimento: null, acompanhar_desde: null, saldo_inicial: 0, faturas_iniciais: {}, ...x });
const cat = (n) => banco.categorias.find((c) => c.nome === n)?.id ?? null;
const lancar = (tipo, data, valor, nome, x = {}) => banco.lancamentos.push({ id: crypto.randomUUID(), tipo, data, valor, descricao: "", categoria_id: cat(nome), conta_id: "a", fatura_mes: null, ...x });

await ir("ano"); ok("sem dados, explica", (await texto(".vazio")).includes("2026") && await p.locator(".hoje-relatorio").count() === 0);
// Como está hoje o app do usuário: saldo e faturas informados, nenhum lançamento.
banco.contas.push(conta({ id: "a", tipo: "conta", nome: "Corrente", saldo_inicial: 1000, acompanhar_desde: "2026-12-22" }), conta({ id: "k", tipo: "cartao", nome: "Inter", dia_fechamento: 19, dia_vencimento: 25, acompanhar_desde: "2026-11-19", faturas_iniciais: { "2026-12": 300, "2027-01": 400, "2027-02": 350 } }));
await atualizar();
ok("só com saldo e faturas já mostra a situação", await p.locator("#g-saldo .ponto").count() === 7 && (await t.numero("#g-compromissos header .num")) === 1050);
await t.foto("l-inicio");

banco.contas[0].acompanhar_desde = "2026-08-01"; banco.contas[0].saldo_inicial = 500;
for (const [i, m] of ["08", "09", "10", "11"].entries()) { lancar("receita", `2026-${m}-05`, 3000, "Salário"); lancar("despesa", `2026-${m}-10`, 1200, "Moradia"); lancar("despesa", `2026-${m}-12`, 700 + i * 150, "Alimentação"); lancar("despesa", `2026-${m}-15`, 900, "Lazer"); }
lancar("receita", "2026-12-05", 3000, "Salário"); lancar("despesa", "2026-12-10", 1200, "Moradia"); lancar("despesa", "2026-12-28", 200, "Saúde"); lancar("despesa", "2025-10-10", 1000, "Moradia"); lancar("despesa", "2025-12-30", 5000, "Moradia");
banco.orcamentos.push({ id: "o", mes: "2026-12-01", categoria_id: null, valor: 2800 });
await atualizar();
ok("indicadores", (await t.numero(".indicador b")) === 2200 && /700,00/.test(await texto(".indicador:nth-child(2)")) && /350,00/.test(await texto(".indicador:nth-child(3)")) && /50%/.test(await texto(".indicador:nth-child(4)")));
ok("o último ponto real é o saldo de hoje", /Hoje: R\$\s2\.200,00/.test(await texto("#g-saldo .leitura")));
ok("média só dos meses completos", /entraram R\$\s3\.000 e saíram R\$\s3\.025 por mês/.test(await texto(".saldo .frase")));
ok("compara com o ano anterior até a mesma data", /R\$\s12\.300 a mais que em 2025 até esta data/.test(await texto(".saldo .frase")));
await p.hover("#g-saldo .alvos button:first-child"); ok("ler um ponto do saldo", /Fim de agosto: R\$\s700,00/.test(await texto("#g-saldo .leitura")));
await p.hover("#g-evolucao .alvos button:nth-child(9)"); ok("ler uma coluna", /Setembro: R\$\s2\.950,00/.test(await texto("#g-evolucao .leitura")));
await p.mouse.move(0, 0); await p.selectOption("#rel-categoria", { label: "Alimentação" });
ok("filtra por categoria", /Maior mês, novembro: R\$\s1\.150,00/.test(await texto("#g-evolucao .leitura")) && (await texto("#g-evolucao .legenda")).includes("925"));
await p.click('[data-acao=ver-evolucao]:has-text("Lazer")'); ok("tocar na categoria mostra a evolução dela", (await p.locator("#rel-categoria option:checked").textContent()) === "Lazer");
await p.click("#g-saldo summary"); ok("tabela com os mesmos números", (await p.locator("#g-saldo tbody tr").count()) === await p.locator("#g-saldo .ponto").count());
await p.mouse.move(0, 0); await atualizar(); await t.foto("l-celular");
await p.click("[data-acao=periodo][data-n='-1']"); ok("ano passado não mostra a situação de hoje", await p.locator(".hoje-relatorio").count() === 0 && (await t.numero(".saldo .valor")) === -6000);
await p.click("[data-acao=periodo][data-n='1']");
await t.larguras(["ano"]);
await p.setViewportSize({ width: 1280, height: 900 }); await p.emulateMedia({ colorScheme: "dark" }); await ir("ano"); await t.foto("l-escuro");
await t.fim();
