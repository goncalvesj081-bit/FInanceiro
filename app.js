import {
  isoLocal, iso, diasNoMes, somarMeses, somarMesAno, soma, lerValor, dividir, converterPlanilha, mesmoNome,
  resumo, porDia as gastoPorDia, comparar, saldoConta, extratoCaixinha, datasDaFatura, faturaDe, inicioDoCiclo, marcarFaturas,
  fatura, faturasDoCartao, limiteDisponivel, limiteUsado, faturasAjustaveis, ajustarComBanco, planejarRestauracao,
  planejado, orcamentoDoMes, gravarOrcamento, mediaPorCategoria, projetar,
  recorrentes, mudancas, destaques, historicoSaldo, progressoMeta, compromissos, gastosPorMes,
} from "./calculos.js?v=13";

// Chave pública: quem protege os dados são as regras por usuário no banco (RLS).
const SUPABASE_URL = "https://vsbwjxleruixyfsrbjmq.supabase.co";
const SUPABASE_CHAVE = "sb_publishable_LH0TztXOyybDhaf05q5b4w_aSSSj3Lw";
const PLANILHA_URL = "https://script.google.com/macros/s/AKfycby4ryqxYQ5Xy1x1CTipOrxk1CSBD1SU7VaZhIfbJmqNYl7a_e9fA79eci-1UfjZroLJ/exec";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE);

const CATEGORIAS_INICIAIS = {
  despesa: ["Alimentação", "Moradia", "Transporte", "Saúde", "Lazer", "Assinaturas", "Outros"],
  receita: ["Salário", "Outras receitas"],
};
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const app = document.getElementById("app");
const dialogo = document.getElementById("dialogo");
const E = {
  usuario: null, lancamentos: [], categorias: [], contas: [], transferencias: [], rendimentos: [], orcamentos: [],
  mes: isoLocal(new Date()).slice(0, 7), dia: null,
  filtro: { busca: "", tipo: "", categoria: "" }, relatorio: "",
};

/* ---------- Utilidades ---------- */
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const inteiro = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const R = (v) => moeda.format(v).replace("-", "−");
const R0 = (v) => inteiro.format(v).replace("-", "−");
const editavel = (v) => (v == null ? "" : Number(v).toFixed(2).replace(".", ","));
const hoje = () => isoLocal(new Date());
const nomeMes = (am) => `${MESES[+am.slice(5) - 1]} ${am.slice(0, 4)}`;
const semAcento = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const porNome = (a, b) => a.nome.localeCompare(b.nome, "pt-BR");
const nomeCategoria = (id) => E.categorias.find((c) => c.id === id)?.nome ?? "Sem categoria";
const nomeConta = (id) => E.contas.find((c) => c.id === id)?.nome ?? "";
const doMes = (am) => E.lancamentos.filter((l) => l.data.startsWith(am));
const despesas = (ls) => ls.filter((l) => l.tipo === "despesa");
const receitas = (ls) => ls.filter((l) => l.tipo === "receita");
const conta = (id) => E.contas.find((c) => c.id === id);
const cartoes = () => E.contas.filter((c) => c.tipo === "cartao");
const correntes = () => E.contas.filter((c) => c.tipo === "conta");
const caixinhas = () => E.contas.filter((c) => c.tipo === "caixinha");
// Início no futuro é o mesmo que saldo não informado: somaria zero e esconderia o que já entrou.
const saldoDe = (c, ate = hoje()) => c.acompanhar_desde > hoje() ? null : saldoConta(c, E.lancamentos, E.transferencias, ate, E.rendimentos);
const fimDoMes = (am) => `${am}-${diasNoMes(...am.split("-").map(Number))}`;
const orcamentoDe = (am) => orcamentoDoMes(E.orcamentos, E.categorias, E.lancamentos, am, hoje());
const dataCurta = (d) => `${d.slice(8)}/${d.slice(5, 7)}${d.slice(0, 4) === hoje().slice(0, 4) ? "" : `/${d.slice(0, 4)}`}`;
const faturasDe = (c) => faturasDoCartao(c, E.lancamentos, E.transferencias, hoje());
// "#fatura/<cartão>/<mês>" mantém o botão voltar funcionando dentro das faturas.
const partes = () => location.hash.slice(1).split("/");
function rota() {
  const [r, id] = partes();
  if (r === "fatura") return conta(id)?.tipo === "cartao" ? r : "contas";
  if (r === "caixinha") return conta(id)?.tipo === "caixinha" && conta(id).acompanhar_desde ? r : "contas";
  return ["mes", "alertas", "orcamento", "projecao", "lancamentos", "contas", "ano", "ajustes"].includes(r) ? r : "mes";
}

const TRACOS = {
  mes: '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>',
  lancamentos: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  ano: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  ajustes: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  contas: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10.5h18M7 15.5h4"/>',
  mais: '<path d="M12 5v14M5 12h14"/>', fechar: '<path d="M6 6l12 12M18 6L6 18"/>',
  antes: '<path d="M15 5l-7 7 7 7"/>', depois: '<path d="M9 5l7 7-7 7"/>',
  lixo: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
};
const svg = (n) => `<svg class="traco" viewBox="0 0 24 24" aria-hidden="true">${TRACOS[n]}</svg>`;

let relogioAviso;
function avisar(texto) {
  const el = document.getElementById("aviso");
  // Dentro do diálogo modal o aviso ficaria atrás do fundo, então ele acompanha.
  (dialogo.open ? dialogo : document.body).append(el);
  el.textContent = texto;
  clearTimeout(relogioAviso);
  relogioAviso = setTimeout(() => { el.textContent = ""; }, 4500);
}
function explicar(erro) {
  const m = erro?.message || String(erro);
  if (/failed to fetch|networkerror|load failed/i.test(m)) return "Não consegui falar com o servidor. Recarregue a página e confira a internet.";
  if (/invalid login/i.test(m)) return "E-mail ou senha incorretos.";
  if (/not confirmed/i.test(m)) return "Confirme seu e-mail pelo link que enviamos e depois entre.";
  if (/already registered/i.test(m)) return "Já existe uma conta com esse e-mail. Entre com sua senha.";
  if (/password should|weak/i.test(m)) return "Senha fraca. Use pelo menos 8 caracteres.";
  if (/rate limit|security purposes/i.test(m)) return "Muitas tentativas. Espere alguns minutos.";
  if (erro?.code === "23505") return "Já existe um item com esse nome.";
  if (erro?.code === "23503" && /transferencias/.test(m)) return "Esta conta tem transferências ou pagamentos. Exclua-os antes.";
  if (erro?.code === "23514" && /data_check|desde/.test(m)) return "Confira a data: o ano precisa estar entre 2000 e 2100.";
  return `Não deu certo: ${m}`;
}
async function ok(consulta) {
  const { data, error } = await consulta;
  if (error) throw error;
  return data;
}
// Desativa o botão enquanto salva e mostra o erro, se houver.
async function executar(botao, acao) {
  if (botao) botao.disabled = true;
  try { await acao(); return true; }
  catch (e) { console.error(e); avisar(explicar(e)); return false; }
  finally { if (botao) botao.disabled = false; }
}

/* ---------- Dados ---------- */
async function buscarTudo(tabela, ordem = "data") {
  const tudo = [], pagina = 1000;
  for (let i = 0; ; i += pagina) {
    const parte = await ok(sb.from(tabela).select("*").order(ordem, { ascending: false })
      .order("criado_em", { ascending: false }).order("id").range(i, i + pagina - 1));
    tudo.push(...parte);
    if (parte.length < pagina) return tudo.map((l) => ({ ...l, valor: Number(l.valor) }));
  }
}
async function emLotes(linhas, gravar, tamanho = 500) {
  for (let i = 0; i < linhas.length; i += tamanho) await gravar(linhas.slice(i, i + tamanho));
}
async function carregar() {
  let [ls, ts, rs, orcs, cats, contas] = await Promise.all([
    buscarTudo("lancamentos"), buscarTudo("transferencias"), buscarTudo("rendimentos"), buscarTudo("orcamentos", "mes"), ok(sb.from("categorias").select("*")), ok(sb.from("contas").select("*")),
  ]);
  if (!cats.length && !ls.length) {
    const novas = Object.entries(CATEGORIAS_INICIAIS).flatMap(([tipo, nomes]) => nomes.map((nome) => ({ tipo, nome })));
    await ok(sb.from("categorias").upsert(novas, { onConflict: "user_id,tipo,nome", ignoreDuplicates: true }));
    cats = await ok(sb.from("categorias").select("*"));
  }
  E.lancamentos = ls;
  E.categorias = cats.sort(porNome);
  E.transferencias = ts;
  E.rendimentos = rs;
  E.orcamentos = orcs;
  E.contas = contas.map((c) => ({ ...c, saldo_inicial: Number(c.saldo_inicial), limite: c.limite == null ? null : Number(c.limite), meta_valor: c.meta_valor == null ? null : Number(c.meta_valor) })).sort(porNome);
}
async function recarregar() { await carregar(); desenhar(); }

/* ---------- Entrada ---------- */
function telaEntrada(modo = "entrar", recado = "") {
  const t = {
    entrar: ["Entre na sua conta", "Entrar"], criar: ["Crie sua conta", "Criar conta"],
    esqueci: ["Recupere sua senha", "Enviar link"], nova: ["Escolha uma nova senha", "Salvar senha"],
  }[modo];
  app.innerHTML = `<main class="entrada"><div>
    <h1>${t[0]}</h1>
    <p>${recado ? esc(recado) : "Seus gastos e receitas, sincronizados em todos os seus aparelhos."}</p>
    <form>
      ${modo !== "nova" ? `<label class="campo"><span>E-mail</span><input name="email" type="email" autocomplete="email" required></label>` : ""}
      ${modo !== "esqueci" ? `<label class="campo"><span>Senha</span><input name="senha" type="password" ${modo === "entrar" ? 'autocomplete="current-password"' : 'autocomplete="new-password" minlength="8" placeholder="Pelo menos 8 caracteres"'} required></label>` : ""}
      <button class="botao principal">${t[1]}</button>
    </form>
    ${modo === "nova" ? "" : `<div class="trocas">
      ${modo !== "entrar" ? '<button class="link" data-modo="entrar">Já tenho conta</button>' : ""}
      ${modo !== "criar" ? '<button class="link" data-modo="criar">Criar conta</button>' : ""}
      ${modo === "entrar" ? '<button class="link" data-modo="esqueci">Esqueci a senha</button>' : ""}
    </div>`}
  </div></main>`;
  app.querySelectorAll("[data-modo]").forEach((b) => { b.onclick = () => telaEntrada(b.dataset.modo); });
  app.querySelector("form").onsubmit = (ev) => {
    ev.preventDefault();
    const email = ev.target.email?.value.trim(), password = ev.target.senha?.value;
    const volta = location.origin + location.pathname;
    executar(ev.submitter, async () => {
      if (modo === "entrar") await ok(sb.auth.signInWithPassword({ email, password }));
      if (modo === "criar") {
        const d = await ok(sb.auth.signUp({ email, password, options: { emailRedirectTo: volta } }));
        if (!d.session) telaEntrada("entrar", `Enviamos um link para ${email}. Abra o e-mail, confirme e depois entre aqui.`);
      }
      if (modo === "esqueci") {
        await ok(sb.auth.resetPasswordForEmail(email, { redirectTo: volta }));
        telaEntrada("entrar", `Se houver uma conta com ${email}, o link para trocar a senha chega em instantes.`);
      }
      if (modo === "nova") { await ok(sb.auth.updateUser({ password })); recuperando = false; await iniciar(); }
    });
  };
}

/* ---------- Telas ---------- */
const PAGINAS = { mes: "Mês", lancamentos: "Lançamentos", contas: "Contas", ano: "Relatórios", ajustes: "Ajustes" };

function desenhar() {
  if (!E.usuario) return;
  const r = rota();
  const ativa = ["fatura", "caixinha", "projecao"].includes(r) ? "contas" : ["orcamento", "alertas"].includes(r) ? "mes" : r;
  const link = (p) => `<a href="#${p}" class="ir-${p}" ${p === ativa ? 'aria-current="page"' : ""}>${svg(p)}${PAGINAS[p]}</a>`;
  app.innerHTML = `
    <nav class="menu" aria-label="Principal">${link("mes")}${link("lancamentos")}
      <button class="novo" data-acao="novo" aria-label="Novo lançamento">${svg("mais")}<span>Lançar</span></button>
      ${link("contas")}${link("ano")}${link("ajustes")}</nav>
    <main class="quadro">${{ mes: telaMes, orcamento: telaOrcamento, alertas: telaAlertas, projecao: telaProjecao, lancamentos: telaLancamentos, contas: telaContas, fatura: telaFatura, caixinha: telaCaixinha, ano: telaAno, ajustes: telaAjustes }[r]()}</main>`;
  if (r === "lancamentos") ligarFiltros();
}
const ATALHO_AJUSTES = `<a class="icone atalho-ajustes" href="#ajustes" aria-label="Ajustes">${svg("ajustes")}</a>`;
function topoPeriodo() {
  const ano = rota() === "ano";
  return `<header class="topo"><div class="periodo ${ano ? "ano" : ""}">
    <button class="icone" data-acao="periodo" data-n="-1" aria-label="${ano ? "Ano" : "Mês"} anterior">${svg("antes")}</button>
    <h1>${ano ? E.mes.slice(0, 4) : nomeMes(E.mes)}</h1>
    <button class="icone" data-acao="periodo" data-n="1" aria-label="Próximo ${ano ? "ano" : "mês"}">${svg("depois")}</button>
  </div>${E.mes !== hoje().slice(0, 7) ? '<button class="link" data-acao="hoje">Hoje</button>' : ""}${ATALHO_AJUSTES}</header>`;
}
function itemLista(l, comData = false) {
  const extra = [comData ? dataCurta(l.data) : "", l.descricao ? nomeCategoria(l.categoria_id) : "", comData ? "" : nomeConta(l.conta_id), l.serie_tipo === "parcela" ? `${l.parcela} de ${l.parcelas}` : l.serie_tipo ? "todo mês" : "", l.valor < 0 ? "estorno" : ""].filter(Boolean).join(", ");
  return `<li><button class="item" data-acao="editar" data-id="${l.id}">
    <span><b>${esc(l.descricao || nomeCategoria(l.categoria_id))}</b>${extra ? `<span class="fraco">${esc(extra)}</span>` : ""}</span>
    <span class="num">${l.tipo === "receita" || l.valor < 0 ? `<span class="bom">+ ${R(Math.abs(l.valor))}</span>` : R(l.valor)}</span></button></li>`;
}

function telaMes() {
  const ls = doMes(E.mes), gastos = despesas(ls), { entrou, saiu, saldo } = resumo(E.lancamentos, E.mes);
  if (!ls.length) {
    return `${topoPeriodo()}${avisosFatura()}<div class="vazio"><p>Nenhum lançamento em ${nomeMes(E.mes).toLowerCase()}. ${E.lancamentos.length ? "" : "Comece lançando seu salário e os gastos de hoje, ou traga o histórico da planilha em Ajustes."}</p>
      <button class="botao" data-acao="novo">Lançar agora</button></div>${E.mes === hoje().slice(0, 7) ? blocoConfirmar() : ""}${blocoOrcamento()}${E.mes === hoje().slice(0, 7) ? `${blocoProjecao()}${blocoAlertas()}` : ""}`;
  }
  const maior = Math.max(entrou, saiu);
  const [a, m] = E.mes.split("-").map(Number), total = diasNoMes(a, m);
  const atual = E.mes === hoje().slice(0, 7), diaHoje = +hoje().slice(8);

  let frase;
  if (atual && !entrou) frase = "Lance suas receitas do mês para saber quanto ainda pode gastar.";
  else if (atual && saldo > 0) frase = `Dá para gastar <strong>${R(gastoPorDia(saldo, hoje()))} por dia</strong> até ${total}/${String(m).padStart(2, "0")}, contando hoje.`;
  else if (saldo < 0) frase = `Saiu ${R(-saldo)} a mais do que entrou.`;
  else frase = saldo > 0 && entrou ? `Sobraram ${Math.round((saldo / entrou) * 100)}% do que entrou.` : "Entrou exatamente o que saiu.";

  const dif = comparar(E.lancamentos, E.mes, atual ? diaHoje : 31);
  if (dif != null) {
    const nome = MESES[(m + 10) % 12].toLowerCase();
    if (Math.abs(dif) >= 1) frase += ` Você gastou ${R0(Math.abs(dif))} ${dif > 0 ? "a mais" : "a menos"} que em ${nome}${atual ? " até este dia" : ""}.`;
  }
  const fluxo = (rot, v, c) => `<div><dt>${rot}</dt><dd class="barra ${c}" style="width:${maior > 0 ? Math.max(v / maior, 0) * 100 : 0}%"></dd><dd class="num">${R(v)}</dd></div>`;

  return `${topoPeriodo()}${atual ? `${avisosFatura()}${blocoConfirmar()}` : ""}
    <section class="saldo"><p>${atual ? "Sobra do mês" : "Resultado do mês"}</p>
      <p class="valor ${saldo < 0 ? "alerta" : ""}">${R(saldo)}</p><p class="frase">${frase}</p>
      <dl class="fluxo">${fluxo("Entrou", entrou, "receita")}${fluxo("Saiu", saiu, "despesa")}</dl></section>
    ${atual ? blocoAlertas() : E.mes < hoje().slice(0, 7) ? blocoResumo(E.mes) : ""}${blocoOrcamento()}${atual ? blocoProjecao() : ""}
    <div class="grade duas">${blocoDias(gastos, total, atual ? diaHoje : null)}${blocoCategorias(gastos, saiu)}</div>`;
}
/* Alertas dispensados ficam só neste aparelho. */
const lerDispensados = () => { try { return JSON.parse(localStorage.getItem("financeiro.dispensados")) ?? []; } catch { return []; } };
function dispensar(chave) {
  localStorage.setItem("financeiro.dispensados", JSON.stringify([...lerDispensados(), chave].slice(-300)));
  const y = scrollY; desenhar(); scrollTo(0, y); avisar("Dispensado neste aparelho.");
}
function repetidos() {
  const fora = new Set(lerDispensados());
  return recorrentes(E.lancamentos, hoje()).filter((x) => !fora.has(`repete:${x.chave}`));
}
function alertas() {
  const mes = hoje().slice(0, 7), fora = new Set(lerDispensados()), lista = [], anterior = somarMesAno(mes, -1);
  for (const x of mudancas(E.lancamentos, mes, hoje()).filter((m) => m.subiu)) lista.push({ chave: `subiu:${x.id}:${mes}`, titulo: `${nomeCategoria(x.id)} acima do normal`, texto: `${R(x.valor)} este mês. Nos meses anteriores, a média até esta altura era ${R(x.media)}.`, acao: "ver-gastos", id: x.id });
  for (const i of orcamentoDe(mes).itens) if (i.plano && i.usado >= i.plano * .8 && i.usado <= i.plano) lista.push({ chave: `limite:${i.id}:${mes}`, titulo: `${i.nome} ${i.usado === i.plano ? "no limite" : "perto do limite"}`, texto: i.usado === i.plano ? `Já usou todo o orçamento, de ${R(i.plano)}.` : `Já usou ${Math.floor((i.usado / i.plano) * 100)}% do orçamento. Restam ${R(i.plano - i.usado)}.`, acao: "ver-gastos", id: i.id });
  for (const x of repetidos()) {
    if (x.subiu) lista.push({ chave: `preco:${x.chave}:${x.ultimo.data}`, titulo: `${x.nome} ficou mais caro`, texto: `Passou de ${R(x.anterior)} para ${R(x.valor)} em ${dataCurta(x.ultimo.data)}.`, acao: "editar", id: x.ultimo.id });
    if (x.atrasada) lista.push({ chave: `falta:${x.chave}:${mes}`, titulo: `${x.nome} ainda não apareceu`, texto: `Costuma vir perto do dia ${+x.proxima.slice(8)}. Se já pagou, toque para lançar.`, acao: "lancar-repetido", id: x.chave });
  }
  if (+hoje().slice(8) <= 7 && doMes(anterior).length) lista.push({ chave: `resumo:${anterior}`, titulo: `O resumo de ${MESES[+anterior.slice(5) - 1].toLowerCase()} está pronto`, texto: "Veja o que mudou no mês que fechou.", acao: "ver-resumo", id: anterior });
  return lista.filter((a) => !fora.has(a.chave));
}
const itemAlerta = (a) => `<li class="alerta-item"><button class="item" data-acao="${a.acao}" data-id="${esc(a.id)}"><span><b>${esc(a.titulo)}</b><span class="fraco">${esc(a.texto)}</span></span></button><button class="icone" data-acao="dispensar" data-chave="${esc(a.chave)}" aria-label="Dispensar: ${esc(a.titulo)}">${svg("fechar")}</button></li>`;
function blocoAlertas() {
  const lista = alertas();
  return `<section class="folha avulsa resumo-alertas"><header><h2>Alertas</h2><a class="link" href="#alertas">${lista.length > 3 ? `Ver os ${lista.length}` : "Ver mais"}</a></header>
    ${lista.length ? `<ul class="lista">${lista.slice(0, 3).map(itemAlerta).join("")}</ul>` : '<p class="fraco">Nada fora do normal agora.</p>'}</section>`;
}
function blocoResumo(mes) {
  const { entrou, saiu, saldo } = resumo(E.lancamentos, mes), d = destaques(E.lancamentos, mes), mud = mudancas(E.lancamentos, mes, hoje()), subiu = mud.find((m) => m.subiu), caiu = mud.findLast((m) => m.caiu);
  if (!entrou && !saiu) return "";
  const pontos = [
    entrou ? `Entraram ${R(entrou)} e saíram ${R(saiu)}. ${saldo >= 0 ? `Sobraram ${R(saldo)}` : `Faltaram ${R(-saldo)}`}.` : `Saíram ${R(saiu)}. Não há receita lançada.`,
    d.categoria?.total > 0 && saiu > 0 ? `${esc(nomeCategoria(d.categoria.id))} pesou mais: ${R(d.categoria.total)}, ${Math.round((d.categoria.total / saiu) * 100)}% dos gastos.` : "",
    d.maior?.valor > 0 ? `O maior gasto foi ${esc(d.maior.descricao || nomeCategoria(d.maior.categoria_id))}, de ${R(d.maior.valor)}, em ${dataCurta(d.maior.data)}.` : "",
    d.frequente ? `${esc(d.frequente.nome)} apareceu ${d.frequente.vezes} vezes, somando ${R(d.frequente.total)}.` : "",
    subiu ? `${esc(nomeCategoria(subiu.id))} subiu: ${R(subiu.dif)} acima da média dos meses anteriores.` : "",
    caiu ? `${esc(nomeCategoria(caiu.id))} caiu: ${R(-caiu.dif)} abaixo da média dos meses anteriores.` : "",
  ].filter(Boolean);
  return `<section class="folha avulsa resumo-mes"><header><h2>Resumo de ${MESES[+mes.slice(5) - 1].toLowerCase()}</h2></header><ul class="pontos">${pontos.map((x) => `<li>${x}</li>`).join("")}</ul></section>`;
}
function telaAlertas() {
  const lista = alertas(), reps = repetidos(), mes = hoje().slice(0, 7), anterior = somarMesAno(mes, -1), dispensados = lerDispensados().length;
  const meses = new Set(E.lancamentos.filter((l) => l.tipo === "despesa" && l.data.slice(0, 7) < mes).map((l) => l.data.slice(0, 7))).size;
  const total = soma(reps);
  return `<header class="topo"><h1>Alertas</h1><a class="link" href="#mes">Mês</a></header>
    <div class="grade duas"><div class="grade">${blocoConfirmar()}
      <section class="folha" id="alertas-agora"><header><h2>Agora</h2></header>${lista.length ? `<ul class="lista">${lista.map(itemAlerta).join("")}</ul>` : `<p class="fraco">Nada fora do normal agora.</p>`}
        ${meses < 3 ? `<p class="fraco nota-historico">${meses ? `Há gastos de ${meses} ${meses === 1 ? "mês anterior" : "meses anteriores"}` : "Ainda não há gastos de meses anteriores"}. Para comparar categorias, o app precisa de 2 meses completos. Para achar gastos que se repetem, de 3. Importar a planilha em Ajustes traz esse histórico de uma vez.</p>` : ""}
        ${dispensados ? '<button class="link" data-acao="redefinir-alertas">Mostrar de novo o que dispensei</button>' : ""}</section>
      ${blocoResumo(anterior)}</div>
      <section class="folha" id="repetidos"><header><h2>Gastos que se repetem</h2>${reps.length ? `<span class="num">${R(total)} por mês</span>` : ""}</header>
        ${reps.length ? `<p class="fraco">O app achou estes pelo nome e pelo valor. Se algum não for mensal, dispense.</p><ul class="lista">${reps.map((x) => `<li class="alerta-item"><div class="item"><span><b>${esc(x.nome)}</b><span class="fraco">${R(x.valor)}, há ${x.meses} meses seguidos. ${x.prevista ? "Próximo mês já previsto." : `Próximo perto de ${dataCurta(x.proxima)}.`}</span></span>${x.prevista ? "" : `<button class="link" data-acao="prever-repetido" data-id="${esc(x.chave)}" aria-label="Prever ${esc(x.nome)}">Prever</button>`}</div><button class="icone" data-acao="dispensar" data-chave="repete:${esc(x.chave)}" aria-label="${esc(x.nome)} não se repete">${svg("fechar")}</button></li>`).join("")}</ul>` : '<p class="fraco">Assinaturas e contas fixas aparecem aqui quando o mesmo nome surge uma vez por mês, há pelo menos 3 meses, com valor parecido.</p>'}</section></div>`;
}
// Contas que se repetem e chegaram no dia sem dizer de onde saiu o dinheiro.
function porConfirmar() {
  const fora = new Set(lerDispensados());
  return E.lancamentos.filter((l) => l.serie_tipo === "repeticao" && !l.conta_id && l.data <= hoje() && !fora.has(`conta:${l.id}`)).sort((a, b) => a.data.localeCompare(b.data));
}
function blocoConfirmar() {
  const ls = porConfirmar();
  if (!ls.length || !E.contas.some((c) => c.tipo !== "caixinha")) return "";
  return `<section class="folha avulsa confirmar"><header><h2>Confirmar conta</h2></header><ul class="lista">${ls.map((l) => `<li><button class="item" data-acao="confirmar-conta" data-id="${l.id}"><span><b>${esc(l.descricao || nomeCategoria(l.categoria_id))}</b><span class="fraco">${dataCurta(l.data)}. ${l.tipo === "receita" ? "Onde entrou?" : "De onde saiu?"}</span></span><span class="num">${R(l.valor)}</span></button></li>`).join("")}</ul></section>`;
}
// Faturas fechadas sem pagamento, ou abertas que vencem em até 7 dias.
function avisosFatura() {
  const limite = isoLocal(new Date(Date.now() + 7 * 864e5));
  const pendentes = cartoes().flatMap((c) => faturasDe(c).filter((f) => f.falta > 0 && (["fechada", "vencida"].includes(f.situacao) || f.vencimento <= limite)).map((f) => ({ c, f })));
  if (!pendentes.length) return "";
  return `<ul class="lista avisos">${pendentes.map(({ c, f }) => `<li><a class="item" href="#fatura/${c.id}/${f.mes}"><span><b>Fatura ${esc(c.nome)}</b>
    <span class="${f.situacao === "vencida" ? "alerta" : "fraco"}">${f.situacao === "vencida" ? "Venceu" : "Vence"} em ${dataCurta(f.vencimento)}</span></span><span class="num">${R(f.falta)}</span></a></li>`).join("")}</ul>`;
}
function blocoDias(gastos, total, diaHoje) {
  const porDia = Array.from({ length: total }, (_, i) => soma(gastos.filter((l) => +l.data.slice(8) === i + 1)));
  const max = Math.max(...porDia, 1), ate = diaHoje ?? total;
  const media = porDia.slice(0, ate).reduce((s, v) => s + v, 0) / ate;
  const sel = E.dia && E.dia <= total ? E.dia : porDia.indexOf(Math.max(...porDia)) + 1;
  const doDia = gastos.filter((l) => +l.data.slice(8) === sel);
  const semana = SEMANA[new Date(iso(...E.mes.split("-").map(Number), sel) + "T12:00").getDay()];
  return `<section class="folha"><header><h2>Gasto por dia</h2><span class="fraco">${E.dia ? "" : "Toque num dia para ver"}</span></header>
    <div class="dias">${porDia.map((v, i) => `<button data-acao="dia" data-dia="${i + 1}" aria-pressed="${i + 1 === sel}" aria-label="Dia ${i + 1}: ${R(v)}" title="Dia ${i + 1}: ${R(v)}"><i style="height:${v > 0 ? Math.max((v / max) * 100, 2) : 0}%"></i></button>`).join("")}
      ${media > 0 ? `<div class="media" style="bottom:${(media / max) * 100}%"><span>média ${R0(media)}</span></div>` : ""}</div>
    <div class="eixo" aria-hidden="true">${porDia.map((_, i) => `<span class="${i + 1 === diaHoje ? "hoje" : ""}">${i === 0 || (i + 1) % 5 === 0 ? i + 1 : ""}</span>`).join("")}</div>
    <div class="detalhe-dia"><div class="linha"><h3>${semana}, dia ${sel}${E.dia || !gastos.length ? "" : ", o maior do mês"}</h3><span class="num">${R(porDia[sel - 1])}</span></div>
      ${doDia.length ? `<ul class="lista">${doDia.map((l) => itemLista(l)).join("")}</ul>` : '<p class="fraco">Nenhum gasto neste dia.</p>'}</div></section>`;
}
function trilhoOrcamento(plano, gasto, comprometido) {
  const parte = (v) => Math.min(Math.max(v / plano, 0) * 100, 100), g = parte(gasto);
  return `<div class="trilho ${gasto + comprometido > plano ? "passou" : ""}"><i style="width:${g}%"></i><i class="previsto" style="width:${Math.min(parte(comprometido), 100 - g)}%"></i></div>`;
}
function blocoOrcamento() {
  const o = orcamentoDe(E.mes);
  if (!o.plano) {
    return `<section class="folha resumo-orcamento"><header><h2>Orçamento</h2><button class="link" data-acao="editar-orcamento">Definir</button></header>
      <p class="fraco">Planeje quanto quer gastar em ${nomeMes(E.mes).toLowerCase()} e veja quanto ainda pode usar.</p></section>`;
  }
  const passaram = o.itens.filter((i) => i.plano && i.usado > i.plano);
  return `<section class="folha resumo-orcamento"><header><h2>Orçamento</h2><a class="link" href="#orcamento">Ver detalhes</a></header>
    <div class="linha"><span>${o.livre < 0 ? "Passou do planejado" : "Ainda livre"}</span><span class="num ${o.livre < 0 ? "alerta" : ""}">${R(Math.abs(o.livre))}</span></div>
    ${trilhoOrcamento(o.plano, o.gasto, o.comprometido)}
    <span class="fraco">${R(o.usado)} de ${R(o.plano)}${o.comprometido > 0 && o.gasto ? `, com ${R(o.comprometido)} ainda por vir` : ""}</span>
    ${passaram.length ? `<p class="alerta">${passaram.length === 1 ? `${esc(passaram[0].nome)} passou` : `${passaram.length} categorias passaram`} do planejado.</p>` : ""}</section>`;
}
function telaOrcamento() {
  const o = orcamentoDe(E.mes), atual = hoje().slice(0, 7), nome = nomeMes(E.mes).toLowerCase();
  if (!o.plano) {
    return `${topoPeriodo()}<div class="vazio"><p>Você ainda não planejou ${nome}. Defina quanto quer gastar no total, por categoria, ou os dois.</p>
      <button class="botao principal" data-acao="editar-orcamento">Definir orçamento</button></div>`;
  }
  const passou = o.livre < 0, fim = `${diasNoMes(...E.mes.split("-").map(Number))}/${E.mes.slice(5)}`;
  const frases = [];
  if (passou) frases.push("Os gastos passaram do que você planejou.");
  else if (E.mes === atual && o.livre > 0) frases.push(`Dá <strong>${R(gastoPorDia(o.livre, hoje()))} por dia</strong> até ${fim}, já separando o que está por vir.`);
  if (o.fora > 0) frases.push(`Mais ${R(o.fora)} foram para categorias sem orçamento.`);
  if (o.total && o.distribuido > o.total) frases.push(`As categorias somam ${R(o.distribuido)}, mais que o total planejado.`);
  else if (o.total && o.distribuido && o.total > o.distribuido) frases.push(`${R(o.total - o.distribuido)} do total não estão em nenhuma categoria.`);
  const antigas = soma(cartoes().map((c) => ({ valor: c.faturas_iniciais?.[E.mes] ?? 0 })));
  const linha = (i) => `<li><a href="#lancamentos" data-acao="ver-categoria" data-id="${i.id}"><div class="linha"><span>${esc(i.nome)}</span><span class="num">${R(i.usado)}</span></div>
    ${i.plano ? `${trilhoOrcamento(i.plano, i.gasto, i.comprometido)}<span class="${i.usado > i.plano ? "alerta" : "fraco"}">${i.usado > i.plano ? `Passou ${R(i.usado - i.plano)} de` : `Restam ${R(i.plano - i.usado)} de`} ${R(i.plano)}${i.comprometido > 0 ? `, com ${R(i.comprometido)} por vir` : ""}</span>` : ""}</a></li>`;
  const com = o.itens.filter((i) => i.plano).sort((a, b) => b.usado / b.plano - a.usado / a.plano), sem = o.itens.filter((i) => !i.plano && i.usado).sort((a, b) => b.usado - a.usado);
  const previstos = despesas(doMes(E.mes)).filter((l) => l.data > hoje()).reverse();
  return `${topoPeriodo()}<section class="saldo"><p>${passou ? "Acima do orçamento" : E.mes < atual ? "Sobrou do orçamento" : "Ainda dá para gastar"}</p>
      <p class="valor ${passou ? "alerta" : ""}">${R(Math.abs(o.livre))}</p>${frases.length ? `<p class="frase">${frases.join(" ")}</p>` : ""}
      ${trilhoOrcamento(o.plano, o.gasto, o.comprometido)}
      <dl class="separado"><div><dt>Planejado</dt><dd class="num">${R(o.plano)}</dd></div><div><dt>Já gasto</dt><dd class="num" id="orc-gasto">${R(o.gasto)}</dd></div>${E.mes >= atual ? `<div><dt>Por vir</dt><dd class="num" id="orc-previsto">${R(o.comprometido)}</dd></div>` : ""}</dl>
      <div class="acoes"><button class="botao" data-acao="editar-orcamento">Editar orçamento</button><a class="botao" href="#mes">Voltar ao mês</a></div>
      ${antigas > 0 ? `<p class="fraco nota">A fatura deste mês também traz ${R(antigas)} de compras feitas antes do app. Esse valor não entra no orçamento, mas vai sair da sua conta.</p>` : ""}</section>
    <div class="grade duas"><section class="folha"><header><h2>Por categoria</h2></header>
        ${com.length ? `<ul class="categorias">${com.map(linha).join("")}</ul>` : '<p class="fraco">Você planejou só o total. Em Editar, dá para dividir por categoria.</p>'}
        ${sem.length ? `<h3 class="sub">Sem orçamento</h3><ul class="categorias">${sem.map(linha).join("")}</ul>` : ""}</section>
      ${E.mes >= atual ? `<section class="folha"><header><h2>Gastos por vir</h2><button class="link" data-acao="prever">Prever gasto</button></header>
        ${previstos.length ? `<ul class="lista">${previstos.map((l) => itemLista(l, true)).join("")}</ul>` : '<p class="fraco">Nada previsto. Lance contas e parcelas com a data em que vão acontecer, e elas já ficam reservadas aqui.</p>'}</section>` : ""}</div>`;
}
function blocoCategorias(gastos, saiu) {
  const grupos = orcamentoDe(E.mes).itens.map((i) => ({ id: i.id, nome: i.nome, limite: i.plano ?? 0, total: i.usado }));
  const visiveis = grupos.filter((g) => g.total || g.limite).sort((x, y) => y.total - x.total);
  const max = Math.max(...visiveis.map((g) => g.total), 1);
  const linhas = visiveis.map((g) => {
    const passou = g.limite && g.total > g.limite;
    const nota = g.limite ? (passou ? `<span class="alerta">Passou ${R(g.total - g.limite)} dos ${R0(g.limite)} planejados</span>` : `Restam ${R(g.limite - g.total)} de ${R0(g.limite)}`) : g.total > 0 && saiu > 0 ? `${Math.round((g.total / saiu) * 100)}% dos gastos` : "Mais estornos do que gastos";
    return `<li><a href="#lancamentos" data-acao="ver-categoria" data-id="${g.id}"><div class="linha"><span>${esc(g.nome)}</span><span class="num">${R(g.total)}</span></div>
      <div class="trilho ${passou ? "passou" : ""}"><i style="width:${Math.min(Math.max(g.total / (g.limite || max), 0) * 100, 100)}%"></i></div><span class="fraco">${nota}</span></a></li>`;
  });
  return `<section class="folha"><header><h2>Por categoria</h2></header>${linhas.length ? `<ul class="categorias">${linhas.join("")}</ul>` : '<p class="fraco">Nenhum gasto neste mês.</p>'}</section>`;
}

function telaLancamentos() {
  const f = E.filtro, op = (v, t, s) => `<option value="${esc(v)}" ${v === s ? "selected" : ""}>${esc(t)}</option>`;
  return `${topoPeriodo()}<div class="filtros">
    <label class="campo"><span class="so-leitor">Buscar</span><input type="search" id="f-busca" placeholder="Buscar neste mês" value="${esc(f.busca)}"></label>
    <label class="campo"><span class="so-leitor">Tipo</span><select id="f-tipo">${op("", "Tudo", f.tipo)}${op("despesa", "Despesas", f.tipo)}${op("receita", "Receitas", f.tipo)}</select></label>
    <label class="campo"><span class="so-leitor">Categoria</span><select id="f-categoria">${op("", "Todas as categorias", f.categoria)}${E.categorias.map((c) => op(c.id, c.nome, f.categoria)).join("")}${op("nenhuma", "Sem categoria", f.categoria)}</select></label>
    </div><div id="resultado">${listaFiltrada()}</div>`;
}
function listaFiltrada() {
  const f = E.filtro, termo = semAcento(f.busca.trim()), base = doMes(E.mes);
  const ls = base.filter((l) => (!f.tipo || l.tipo === f.tipo)
    && (!f.categoria || (f.categoria === "nenhuma" ? !l.categoria_id : l.categoria_id === f.categoria))
    && (!termo || semAcento(`${l.descricao} ${nomeCategoria(l.categoria_id)} ${nomeConta(l.conta_id)}`).includes(termo)));
  if (!ls.length) return `<div class="vazio"><p>${base.length ? "Nada encontrado com esses filtros." : `Nenhum lançamento em ${nomeMes(E.mes).toLowerCase()}.`}</p>
    ${base.length ? '<button class="botao" data-acao="limpar">Limpar filtros</button>' : ""}</div>`;
  const saiu = soma(despesas(ls)), entrou = soma(receitas(ls));
  return `<p class="fraco">${ls.length} ${ls.length === 1 ? "lançamento" : "lançamentos"}${saiu ? `, ${R(saiu)} em despesas` : ""}${entrou ? `, ${R(entrou)} em receitas` : ""}</p>
    ${[...new Set(ls.map((l) => l.data))].map((data) => [data, ls.filter((l) => l.data === data)]).map(([data, itens]) => {
      const g = soma(despesas(itens));
      return `<section class="dia"><header><h3>${SEMANA[new Date(data + "T12:00").getDay()]}, ${+data.slice(8)}</h3>${g ? `<span class="num">${R(g)}</span>` : ""}</header><ul class="lista">${itens.map((l) => itemLista(l)).join("")}</ul></section>`;
    }).join("")}`;
}
function ligarFiltros() {
  for (const k of ["busca", "tipo", "categoria"]) {
    document.getElementById(`f-${k}`).addEventListener("input", (ev) => {
      E.filtro[k] = ev.target.value;
      document.getElementById("resultado").innerHTML = listaFiltrada();
    });
  }
}

const mesCurto = (am) => MESES[+am.slice(5, 7) - 1].slice(0, 3);
const tabelaDe = (titulos, linhas) => `<details class="em-tabela"><summary>Ver em tabela</summary><div class="rolagem"><table><thead><tr>${titulos.map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${linhas.map(([a, ...b]) => `<tr><th scope="row">${a}</th>${b.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
// Passar o mouse, focar ou tocar num ponto troca o texto da leitura do gráfico.
const alvo = (texto) => `<button type="button" data-leitura="${esc(texto)}" aria-label="${esc(texto)}"></button>`;
function situacaoAtual() {
  const c = compromissos(E, hoje()), saldos = correntes().map((x) => saldoDe(x)).filter((v) => v != null), o = orcamentoDe(hoje().slice(0, 7));
  const bloco = (nome, valor, nota, link) => `<a class="indicador" href="#${link}"><span>${nome}</span><b class="num">${valor}</b><span class="fraco">${nota}</span></a>`;
  const indicadores = [
    ...(saldos.length ? [bloco("Na conta", R(soma(saldos.map((valor) => ({ valor })))), "agora", "contas")] : []),
    ...(cartoes().length ? [bloco("Faturas em aberto", R(c.emAberto), "fechadas e a atual", "contas")] : []),
    ...(c.parcelas > 0 ? [bloco("Parcelas a vencer", R(c.parcelas), "depois das faturas atuais", "contas")] : []),
    ...(o.plano ? [bloco("Orçamento usado", `${Math.round((o.usado / o.plano) * 100)}%`, `de ${R0(o.plano)} no mês`, "orcamento")] : []),
  ];
  if (!indicadores.length && !c.meses.length) return "";
  return `<section class="hoje-relatorio"><h2>Hoje</h2>${indicadores.length ? `<div class="indicadores">${indicadores.join("")}</div>` : ""}<div class="grade duas">${blocoSaldo()}${blocoCompromissos(c)}</div></section>`;
}
function blocoSaldo() {
  const passado = historicoSaldo(E, hoje()), futuro = projetar(E, hoje())?.meses ?? [];
  const pontos = [...passado.map((x) => ({ ...x, real: true })), ...futuro.map((m) => ({ data: fimDoMes(m.mes), saldo: m.final })).filter((x) => x.data > hoje())];
  return graficoSaldo("g-saldo", "Saldo na conta", '<a class="link" href="#projecao">Projeção</a>', pontos);
}
// Linha do saldo: cheia até hoje, tracejada no que é previsto. `meta` desenha uma referência.
function graficoSaldo(id, titulo, link, pontos, meta = null) {
  if (pontos.length < 2) return "";
  const vs = pontos.map((x) => x.saldo), topo = Math.max(...vs, meta ?? 0, 0), base = Math.min(...vs, 0), faixa = (topo - base) || 1;
  const x = (i) => ((i + .5) / pontos.length) * 100, y = (v) => ((topo - v) / faixa) * 100, n = pontos.filter((p) => p.real).length, previsto = n < pontos.length;
  const linha = (de, ate) => pontos.map((p, i) => [i, p]).slice(de, ate).map(([i, p]) => `${x(i)},${y(p.saldo)}`).join(" ");
  const nome = (p) => p.data === hoje() ? "Hoje" : mesCurto(p.data), texto = (p) => `${p.data === hoje() ? "Hoje" : `Fim de ${MESES[+p.data.slice(5, 7) - 1].toLowerCase()}`}: ${R(p.saldo)}${p.real ? "" : ", previsto"}`;
  return `<section class="folha grafico" id="${id}"><header><h2>${titulo}</h2>${link}</header>
    <p class="leitura" aria-live="polite">${esc(texto(pontos[n - 1]))}</p>
    <div class="legenda">${previsto ? `${n > 1 ? '<span><i class="traco-real"></i>Até hoje</span>' : ""}<span><i class="traco-previsto"></i>Previsto</span>` : ""}${meta ? `<span><i class="traco-media"></i>Meta ${R0(meta)}</span>` : ""}<span><i class="traco-zero"></i>R$ 0</span></div>
    <div class="curva"><div class="area">${meta ? `<div class="media" style="top:${y(meta)}%"></div>` : ""}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="100" y1="${y(0)}" y2="${y(0)}"/>${n > 1 ? `<polyline points="${linha(0, n)}"/>` : ""}${previsto ? `<polyline class="previsto" points="${linha(n - 1, pontos.length)}"/>` : ""}</svg>
      ${pontos.map((p, i) => `<i class="ponto ${p.real ? "" : "previsto"}" style="left:${x(i)}%;top:${y(p.saldo)}%"></i>`).join("")}
      <div class="alvos">${pontos.map((p) => alvo(texto(p))).join("")}</div></div>
      <div class="eixo" aria-hidden="true">${pontos.map((p) => `<span class="${p.data === hoje() ? "hoje" : ""}">${nome(p)}</span>`).join("")}</div></div>
    ${tabelaDe(["Quando", "Saldo", ...(previsto ? [""] : [])], pontos.map((p) => [p.data === hoje() ? "Hoje" : dataCurta(p.data), R(p.saldo), ...(previsto ? [p.real ? "" : "previsto"] : [])]))}</section>`;
}
function blocoCompromissos(c) {
  const vista = c.meses.slice(0, 8), resto = c.meses.slice(8), max = Math.max(...vista.map((m) => m.total), 1);
  return `<section class="folha" id="g-compromissos"><header><h2>Já comprometido</h2><span class="num">${R(c.total)}</span></header>
    ${vista.length ? `<ul class="categorias">${vista.map((m) => `<li><div class="linha"><span>${nomeMes(m.mes)}</span><span class="num">${R(m.total)}</span></div><div class="trilho"><i style="width:${Math.max(m.total / max, 0) * 100}%"></i></div>
      <span class="fraco">${[m.faturas ? `Faturas ${R(m.faturas)}` : "", m.contas ? `fora do cartão ${R(m.contas)}` : ""].filter(Boolean).join(", ")}</span></li>`).join("")}</ul>` : '<p class="fraco">Nenhuma fatura, parcela ou conta prevista.</p>'}
    ${resto.length ? `<p class="fraco">Mais ${R(resto.reduce((t, m) => t + m.total, 0))} depois, até ${nomeMes(resto.at(-1).mes).toLowerCase()}.</p>` : ""}
    ${c.semMes > 0 ? `<p class="fraco">Inclui ${R(c.semMes)} de cartão sem mês definido.</p>` : ""}</section>`;
}
function blocoEvolucao(ano) {
  const opcoes = [...E.categorias.filter((c) => c.tipo === "despesa").map((c) => [c.id, c.nome]), ["nenhuma", "Sem categoria"]];
  const cat = opcoes.some(([id]) => id === E.relatorio) ? E.relatorio : "", vs = gastosPorMes(E.lancamentos, ano, cat || null), max = Math.max(...vs, 1);
  const cheios = vs.filter((v, i) => v > 0 && `${ano}-${String(i + 1).padStart(2, "0")}` < hoje().slice(0, 7)), media = cheios.length > 1 ? cheios.reduce((t, v) => t + v, 0) / cheios.length : 0;
  const texto = (i) => `${MESES[i]}: ${R(vs[i])}${`${ano}-${String(i + 1).padStart(2, "0")}` > hoje().slice(0, 7) && vs[i] ? ", previsto" : ""}`, maior = vs.indexOf(Math.max(...vs));
  return `<section class="folha grafico" id="g-evolucao"><header><h2>Gastos ao longo do ano</h2></header>
    <label class="campo"><span>Categoria</span><select id="rel-categoria"><option value="">Todas</option>${opcoes.map(([id, n]) => `<option value="${id}" ${id === cat ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
    <p class="leitura" aria-live="polite">${vs[maior] > 0 ? `Maior mês, ${texto(maior).toLowerCase().replace("r$", "R$")}` : "Nenhum gasto nesta categoria."}</p>
    ${media ? `<div class="legenda"><span><i class="traco-media"></i>Média ${R0(media)}</span></div>` : ""}
    <div class="colunas"><div class="barras" aria-hidden="true">${vs.map((v) => `<span><i style="height:${v > 0 ? Math.max((v / max) * 100, 1) : 0}%"></i></span>`).join("")}</div>
      ${media ? `<div class="media" style="bottom:${(media / max) * 100}%"></div>` : ""}<div class="alvos">${vs.map((_, i) => alvo(texto(i))).join("")}</div></div>
    <div class="eixo" aria-hidden="true">${MESES.map((m) => `<span>${m.slice(0, 3)}</span>`).join("")}</div>
    ${tabelaDe(["Mês", "Gasto"], vs.map((v, i) => [MESES[i], R(v)]).filter((_, i) => vs[i]))}</section>`;
}
function telaAno() {
  const ano = E.mes.slice(0, 4), ls = doMes(ano);
  const meses = MESES.map((nome, i) => {
    const am = `${ano}-${String(i + 1).padStart(2, "0")}`, x = ls.filter((l) => l.data.startsWith(am));
    const { quantidade: n, entrou, saiu } = resumo(x, am);
    return { nome, am, n, entrou, saiu };
  });
  const agora = ano === hoje().slice(0, 4) ? situacaoAtual() : "";
  if (!ls.length) return `${topoPeriodo()}${agora}<p class="vazio">Nenhum lançamento em ${ano}.</p>`;
  const max = Math.max(...meses.flatMap((m) => [m.entrou, m.saiu]), 1), { entrou, saiu, saldo } = resumo(ls, ano);
  const cats = [...new Set(despesas(ls).map((l) => l.categoria_id))].map((id) => ({ id: id ?? "nenhuma", nome: nomeCategoria(id), total: soma(despesas(ls).filter((l) => l.categoria_id === id)) })).sort((a, b) => b.total - a.total);
  // Médias só com meses completos, para o mês atual não puxar o valor para baixo.
  const frases = [], cheios = meses.filter((m) => m.am < hoje().slice(0, 7) && m.n), ate = `${+ano - 1}${hoje().slice(4)}`;
  if (cheios.length > 1) frases.push(`Em média, entraram ${R0(cheios.reduce((t, m) => t + m.entrou, 0) / cheios.length)} e saíram ${R0(cheios.reduce((t, m) => t + m.saiu, 0) / cheios.length)} por mês.`);
  const atual = ano === hoje().slice(0, 4), antes = soma(despesas(doMes(String(+ano - 1))).filter((l) => !atual || l.data <= ate)), agora2 = soma(despesas(ls).filter((l) => !atual || l.data <= hoje()));
  if (antes > 0 && ano <= hoje().slice(0, 4) && Math.abs(agora2 - antes) >= 1) frases.push(`Você gastou ${R0(Math.abs(agora2 - antes))} ${agora2 > antes ? "a mais" : "a menos"} que em ${+ano - 1}${atual ? " até esta data" : ""}.`);
  if (ls.some((l) => l.data > hoje())) frases.push("Inclui o que já está lançado com data futura.");
  const linha = (rot, e, s, t = "td") => `<tr><th scope="row">${rot}</th><${t}>${R0(e)}</${t}><${t}>${R0(s)}</${t}><${t} class="${e < s ? "alerta" : ""}">${R0(e - s)}</${t}></tr>`;
  return `${topoPeriodo()}${agora}
    <section class="saldo"><p>Resultado do ano</p><p class="valor ${saldo < 0 ? "alerta" : ""}">${R(saldo)}</p>${frases.length ? `<p class="frase">${frases.join(" ")}</p>` : ""}</section>
    <div class="grade"><section class="folha"><header><h2>Mês a mês</h2><div class="legenda"><span><i style="background:var(--receita)"></i>Entrou</span><span><i style="background:var(--despesa)"></i>Saiu</span></div></header>
      <div class="meses">${meses.map((m) => `<a href="#mes" data-acao="ir-mes" data-mes="${m.am}" title="${m.nome}: entrou ${R(m.entrou)}, saiu ${R(m.saiu)}" aria-label="${m.nome}: entrou ${R(m.entrou)}, saiu ${R(m.saiu)}"><span class="par"><i style="height:${Math.max(m.entrou / max, 0) * 100}%;background:var(--receita)"></i><i style="height:${Math.max(m.saiu / max, 0) * 100}%;background:var(--despesa)"></i></span><span class="rotulo">${m.nome.slice(0, 3)}</span></a>`).join("")}</div></section>
    <div class="grade duas"><section class="folha"><div class="rolagem"><table><thead><tr><th>Mês</th><th>Entrou</th><th>Saiu</th><th>Resultado</th></tr></thead>
      <tbody>${meses.filter((m) => m.n).map((m) => linha(`<a href="#mes" data-acao="ir-mes" data-mes="${m.am}">${m.nome}</a>`, m.entrou, m.saiu)).join("")}</tbody>
      <tfoot>${linha("Total", entrou, saiu)}</tfoot></table></div></section>
    <section class="folha"><header><h2>Gastos por categoria</h2></header>${cats.length ? `<ul class="categorias">${cats.map((c) => `<li><button data-acao="ver-evolucao" data-id="${c.id}"><div class="linha"><span>${esc(c.nome)}</span><span class="num">${R(c.total)}</span></div><div class="trilho"><i style="width:${cats[0].total > 0 ? Math.max(c.total / cats[0].total, 0) * 100 : 0}%"></i></div><span class="fraco">${saiu > 0 && c.total > 0 ? `${Math.round((c.total / saiu) * 100)}% dos gastos` : ""}</span></button></li>`).join("")}</ul>` : '<p class="fraco">Nenhum gasto neste ano.</p>'}</section></div>${blocoEvolucao(ano)}</div>`;
}

function telaAjustes() {
  const tema = document.documentElement.dataset.tema || "";
  const cat = (c) => `<li class="ajuste"><input data-muda="categoria" data-id="${c.id}" value="${esc(c.nome)}" maxlength="60" aria-label="Nome da categoria">
    <button class="icone" data-acao="apagar-categoria" data-id="${c.id}" aria-label="Excluir ${esc(c.nome)}">${svg("lixo")}</button></li>`;
  const adicionar = (alvo, texto) => `<form class="adicionar" data-novo="${alvo}"><input name="nome" maxlength="60" placeholder="${texto}" aria-label="${texto}" required><button class="botao">Adicionar</button></form>`;
  const lista = (t) => E.categorias.filter((c) => c.tipo === t).map(cat).join("");
  return `<header class="topo"><h1>Ajustes</h1></header><div class="grade duas">
    <div class="grade">
      <section class="folha"><header><h2>Categorias de despesa</h2><a class="link" href="#orcamento">Orçamento</a></header><ul>${lista("despesa")}</ul>${adicionar("despesa", "Nova despesa")}</section>
      <section class="folha"><header><h2>Categorias de receita</h2></header><ul>${lista("receita")}</ul>${adicionar("receita", "Nova receita")}</section>
    </div><div class="grade">
      <section class="folha pilha"><h2>Trazer dados da planilha</h2><p class="fraco">Copia despesas e receitas da planilha do Google para cá. A planilha não muda, e repetir a importação não duplica nada. No fim, aparece o total de cada mês para você conferir.</p>
        <form class="pilha" id="importar"><label class="campo"><span>Endereço do script</span><input name="url" type="url" value="${PLANILHA_URL}" required></label>
        <label class="campo"><span>Código de acesso (token)</span><input name="token" type="password" autocomplete="off" required></label><button class="botao">Importar</button></form></section>
      <section class="folha pilha"><h2>Aparência</h2><div class="segmentos" role="radiogroup" aria-label="Tema">${[["", "Automático"], ["claro", "Claro"], ["escuro", "Escuro"]].map(([v, n]) => `<label><input type="radio" name="tema" value="${v}" ${v === tema ? "checked" : ""}><span>${n}</span></label>`).join("")}</div></section>
      <section class="folha pilha"><h2>Backup</h2><p class="fraco">O Supabase gratuito não guarda cópias diárias. Baixe um backup de vez em quando e antes de mudanças grandes. Restaurar só acrescenta o que falta; nada é apagado.</p>
        <div class="acoes"><button class="botao" data-acao="backup">Baixar backup</button><button class="botao" data-acao="restaurar">Restaurar</button><button class="botao" data-acao="exportar">Baixar planilha CSV</button></div>
        <input type="file" id="arquivo-backup" accept=".json,application/json" hidden></section>
      <section class="folha pilha"><h2>Acesso</h2><p class="fraco">Você entrou como ${esc(E.usuario.email)}.</p><div class="acoes"><button class="botao" data-acao="sair">Sair</button></div></section>
    </div></div>`;
}

function telaContas() {
  const saldos = (cs) => cs.map((c) => ({ c, saldo: saldoDe(c) }));
  const somar = (xs) => soma(xs.map((x) => ({ valor: x.saldo ?? 0 })));
  const contas = saldos(correntes()), potes = saldos(caixinhas());
  const comSaldo = contas.filter((x) => x.saldo != null), total = somar(contas), guardado = somar(potes);
  const lista = (xs) => `<ul class="lista">${xs.map(({ c, saldo }) => `<li><button class="item" data-acao="editar-conta" data-id="${c.id}"><span><b>${esc(c.nome)}</b>${saldo == null ? '<span class="fraco">Toque para informar o saldo</span>' : ""}</span><span class="num ${saldo < 0 ? "alerta" : ""}">${saldo == null ? "" : R(saldo)}</span></button></li>`).join("")}</ul>`;
  const cartao = (c) => {
    const fs = faturasDe(c), usado = limiteUsado(c, fs), livre = limiteDisponivel(c, fs), aberta = faturaDe(c, hoje());
    const mostrar = fs.filter((f) => f.mes === aberta || (f.falta > 0 && f.mes < aberta));
    const proximas = fs.filter((f) => f.mes > aberta && f.falta > 0), futuro = soma(proximas.map((f) => ({ valor: f.falta }))) - c.saldo_inicial;
    const uso = c.limite ? Math.min(Math.max((c.limite - livre) / c.limite, 0), 1) * 100 : 0;
    return `<section class="folha"><header><h2>${esc(c.nome)}</h2><button class="link" data-acao="editar-conta" data-id="${c.id}">Editar</button></header>
      <ul class="lista">${mostrar.map((f) => `<li><a class="item" href="#fatura/${c.id}/${f.mes}"><span><b>Fatura de ${MESES[+f.mes.slice(5) - 1].toLowerCase()}</b>
        <span class="${f.situacao === "vencida" ? "alerta" : "fraco"}">${f.situacao === "aberta" ? `Aberta, fecha em ${dataCurta(f.fechamento)}` : f.situacao === "vencida" ? `Venceu em ${dataCurta(f.vencimento)}` : f.situacao === "paga" ? "Paga" : `Fechada, vence em ${dataCurta(f.vencimento)}`}</span></span><span class="num">${R(f.situacao === "paga" ? f.total : f.falta)}</span></a></li>`).join("")}</ul>
      <div class="limite">${futuro > 0 ? `<div class="linha"><span>Próximas faturas</span><span class="num">${R(futuro)}</span></div>
        <p class="fraco">${[...proximas.slice(0, 6).map((f) => `${MESES[+f.mes.slice(5) - 1].slice(0, 3)} ${R(f.falta)}`), ...(proximas.length > 6 ? [`mais ${proximas.length - 6} meses`] : []), ...(c.saldo_inicial < 0 ? [`${R(-c.saldo_inicial)} sem mês definido`] : [])].join(", ")}</p>` : ""}
        <div class="linha"><span>Limite usado</span><span class="num">${R(usado)}</span></div>
        ${c.limite ? `<div class="trilho ${livre < 0 ? "passou" : ""}"><i style="width:${uso}%"></i></div>
        <div class="linha"><span>Disponível</span><span class="num ${livre < 0 ? "alerta" : ""}">${R(livre)} de ${R0(c.limite)}</span></div>` : ""}</div>
      ${usado ? "" : `<button class="botao" data-acao="editar-conta" data-id="${c.id}">Informar fatura e limite usado</button>`}</section>`;
  };
  const ts = E.transferencias.slice(0, 15);
  return `<header class="topo"><h1>Contas</h1>${ATALHO_AJUSTES}</header>
    ${comSaldo.length || potes.length ? `<section class="saldo"><p>Na conta</p><p class="valor ${total < 0 ? "alerta" : ""}">${R(total)}</p>
      ${potes.length ? `<dl class="separado"><div><dt>Em caixinhas</dt><dd class="num" id="guardado">${R(guardado)}</dd></div><div><dt>Tudo junto</dt><dd class="num">${R(total + guardado)}</dd></div></dl>` : ""}
      ${comSaldo.length < contas.length ? '<p class="frase">Só entram as contas com saldo informado.</p>' : ""}</section>` : ""}
    ${blocoProjecao()}
    <div class="grade duas"><div class="grade">
      <section class="folha"><header><h2>Contas</h2><button class="link" data-acao="nova-conta" data-tipo="conta">Nova conta</button></header>
        ${contas.length ? lista(contas) : '<p class="fraco">Cadastre a conta onde seu dinheiro fica e informe o saldo de hoje.</p>'}</section>
      <section class="folha"><header><h2>Caixinhas</h2><button class="link" data-acao="nova-conta" data-tipo="caixinha">Nova caixinha</button></header>
        ${potes.length ? `<ul class="lista">${potes.map(itemCaixinha).join("")}</ul>` : '<p class="fraco">Dinheiro guardado para um objetivo. Fica separado do que está na conta, e dá para definir uma meta com valor e prazo.</p>'}
        ${potes.length ? `<div class="acoes"><button class="botao principal" data-acao="atualizar-saldo">Atualizar saldo</button>${contas.length ? '<button class="botao" data-acao="transferir" data-modo="guardar">Guardar</button><button class="botao" data-acao="transferir" data-modo="resgatar">Resgatar</button>' : ""}</div>` : ""}</section>
      <section class="folha"><header><h2>Transferências e pagamentos</h2>${correntes().length > 1 ? '<button class="link" data-acao="transferir">Transferir</button>' : ""}</header>
        ${ts.length ? `<ul class="lista">${ts.map(itemTransferencia).join("")}</ul>` : '<p class="fraco">Mover dinheiro entre contas ou pagar uma fatura não conta como despesa.</p>'}</section>
    </div><div class="grade">${cartoes().map(cartao).join("")}
      <section class="folha"><header><h2>${cartoes().length ? "Outro cartão" : "Cartões"}</h2><button class="link" data-acao="nova-conta" data-tipo="cartao">Novo cartão</button></header><p class="fraco">Se o cartão já aparece em Contas, toque nele e mude o tipo para cartão.</p></section></div></div>`;
}
function blocoProjecao() {
  const p = projetar(E, hoje());
  if (!p) return "";
  const { mes, final, menor } = p.meses[0];
  return `<section class="folha resumo-orcamento resumo-projecao"><header><h2>Projeção</h2><a class="link" href="#projecao">Ver detalhes</a></header>
    <div class="linha"><span>Previsto na conta em ${dataCurta(fimDoMes(mes))}</span><span class="num ${final < 0 ? "alerta" : ""}">${R(final)}</span></div>
    ${menor.saldo < 0 ? `<p class="alerta">Pode faltar dinheiro em ${dataCurta(menor.data)}.</p>` : '<span class="fraco">Estimativa com o que já está registrado.</span>'}</section>`;
}
function telaProjecao() {
  const topo = '<header class="topo"><h1>Projeção</h1><a class="link" href="#contas">Contas</a></header>', p = projetar(E, hoje());
  if (!p) return `${topo}<div class="vazio"><p>Para projetar, o app precisa saber quanto você tem hoje. Em Contas, toque na sua conta e informe o saldo.</p><a class="botao" href="#contas">Ir para Contas</a></div>`;
  const i = Math.max(p.meses.findIndex((m) => m.mes === partes()[1]), 0), m = p.meses[i], dia = dataCurta(fimDoMes(m.mes)), curto = (am) => MESES[+am.slice(5) - 1];
  const ate = p.meses.slice(0, i + 1).flatMap((x) => x.eventos), somar = (bom) => Math.round(ate.filter(bom).reduce((t, e) => t + e.efeito * 100, 0)) / 100;
  // O que sobra do orçamento de cada mês é gasto que ainda não foi lançado.
  const planos = p.meses.slice(0, i + 1).map((x) => orcamentoDe(x.mes)).filter((o) => o.plano);
  const aGastar = Math.round(planos.reduce((t, o) => t + Math.max(o.livre, 0) * 100, 0)) / 100;
  const frases = [];
  if (m.menor.saldo < 0) frases.push(`<span class="alerta">Pode faltar dinheiro: em ${dataCurta(m.menor.data)} o saldo chega a ${R(m.menor.saldo)}.</span>`);
  else if (ate.length && m.menor.saldo < m.final) frases.push(`O ponto mais baixo é ${R(m.menor.saldo)}, em ${dataCurta(m.menor.data)}.`);
  if (aGastar > 0) frases.push(`Se você gastar também o que resta do orçamento, fica em <strong>${R(m.final - aGastar)}</strong>.`);
  const conta1 = (rot, v) => (v ? `<div class="linha"><span>${rot}</span><span class="num">${comSinal(v)}</span></div>` : "");
  const semMes = cartoes().filter((c) => c.saldo_inicial < 0), semConta = ate.filter((e) => e.semConta).length, semSaldo = correntes().filter((c) => saldoDe(c) == null).length;
  const fora = p.fora.filter((l) => l.data <= fimDoMes(m.mes)).length;
  const notas = [
    ...(ate.some((e) => e.especie === "receita") ? [] : ["Nenhuma receita prevista até lá. Lance seu salário com a data em que ele cai, usando Repetir todo mês."]),
    ...(ate.some((e) => e.fatura && !e.certo) ? ["Faturas que ainda não fecharam vão crescer com novas compras."] : []),
    ...semMes.map((c) => `${R(-c.saldo_inicial)} do cartão ${esc(c.nome)} não entram, porque estão sem mês definido.`),
    ...(semSaldo ? [`${semSaldo === 1 ? "1 conta está" : `${semSaldo} contas estão`} sem saldo informado e não ${semSaldo === 1 ? "entra" : "entram"}.`] : []),
    ...(fora ? [`${fora === 1 ? "1 lançamento futuro ficou" : `${fora} lançamentos futuros ficaram`} de fora, por usar uma conta sem saldo ou um cartão que ainda não era acompanhado na data.`] : []),
    ...(semConta ? [`${semConta === 1 ? "1 lançamento previsto está" : `${semConta} lançamentos previstos estão`} sem conta. Informe a conta para o saldo mudar quando o dia chegar.`] : []),
    "O dinheiro das caixinhas não entra.",
  ];
  const evento = (e) => {
    const nome = e.cartao ? `Fatura ${e.cartao.nome}` : e.especie === "fatura" ? `Pagamento da fatura ${nomeConta(e.item.para_conta_id)}` : e.especie === "transferencia" ? (e.efeito < 0 ? `Guardar em ${nomeConta(e.item.para_conta_id)}` : `Resgate de ${nomeConta(e.item.de_conta_id) || "outra conta"}`) : e.item.descricao || nomeCategoria(e.item.categoria_id);
    const dentro = `<span><b>${esc(nome)}</b><span class="fraco">${e.fatura?.situacao === "vencida" ? `<span class="alerta">Venceu em ${dataCurta(e.fatura.vencimento)}</span>` : dataCurta(e.data)}, ${e.certo ? "valor definido" : "estimado"}, fica ${R(e.saldo)}</span></span><span class="num ${e.efeito > 0 ? "bom" : ""}">${comSinal(e.efeito)}</span>`;
    return `<li>${e.cartao ? `<a class="item" href="#fatura/${e.cartao.id}/${e.fatura.mes}">${dentro}</a>` : ["receita", "despesa"].includes(e.especie) ? `<button class="item" data-acao="editar" data-id="${e.item.id}">${dentro}</button>` : `<div class="item">${dentro}</div>`}</li>`;
  };
  return `${topo}<section class="saldo"><p>Previsto na conta em ${dia}</p><p class="valor ${m.final < 0 ? "alerta" : ""}">${R(m.final)}</p>
      <p class="frase">${frases.join(" ")} É uma estimativa, não um saldo garantido.</p></section>
    <div class="grade duas"><div class="grade">
      <section class="folha"><header><h2>Próximos meses</h2><span class="fraco">Saldo no fim do mês</span></header><ul class="lista meses-projecao">${p.meses.map((x) => `<li><a class="item" href="#projecao/${x.mes}" ${x === m ? 'aria-current="true"' : ""}><span><b>${curto(x.mes)} ${x.mes.slice(0, 4)}</b><span class="fraco">Entra ${R(x.entra)}, sai ${R(x.sai)}</span></span><span class="num ${x.final < 0 ? "alerta" : ""}">${R(x.final)}</span></a></li>`).join("")}</ul></section>
      <section class="folha contas-projecao"><header><h2>De onde vem o valor de ${dia}</h2></header>
        <div class="linha"><span>Na conta hoje</span><span class="num">${R(p.inicial)}</span></div>
        ${conta1("Receitas previstas", somar((e) => e.especie === "receita"))}${conta1("Despesas previstas", somar((e) => e.especie === "despesa"))}${conta1("Faturas com valor definido", somar((e) => e.especie === "fatura" && e.certo))}${conta1("Faturas ainda abertas", somar((e) => e.especie === "fatura" && !e.certo))}${conta1("Caixinhas e transferências", somar((e) => e.especie === "transferencia"))}
        <div class="linha total"><span>Previsto</span><span class="num" id="proj-total">${R(m.final)}</span></div>
        <ul class="notas fraco">${notas.map((n) => `<li>${n}</li>`).join("")}</ul></section></div>
      <section class="folha"><header><h2>${i ? `Previsto em ${curto(m.mes).toLowerCase()}` : `De hoje a ${dia}`}</h2><button class="link" data-acao="prever-mes" data-mes="${m.mes}">Prever</button></header>
        ${m.eventos.length ? `<ul class="lista">${m.eventos.map(evento).join("")}</ul>` : '<p class="fraco">Nada previsto. Lance salário, contas e parcelas com a data em que vão acontecer.</p>'}</section></div>`;
}
const comSinal = (v) => `${v < 0 ? "−" : "+"} ${R(Math.abs(v))}`;
const metaDe = (c) => progressoMeta(c, extratoCaixinha(c, E.transferencias, E.rendimentos), saldoDe(c), hoje());
const prazoCurto = (d) => `${mesCurto(d).toLowerCase()}/${d.slice(0, 4)}`;
function blocoMeta(c) {
  const m = c.meta_valor ? metaDe(c) : null;
  if (!m) return `<section class="folha" id="meta"><header><h2>Meta</h2><button class="link" data-acao="editar-conta" data-id="${c.id}" data-foco="meta">Definir</button></header><p class="fraco">Escolha quanto quer juntar e, se quiser, até quando. O app calcula quanto guardar por mês.</p></section>`;
  const frases = [];
  if (m.concluida) frases.push("<strong>Meta alcançada.</strong> Dá para definir uma nova em Editar.");
  else {
    if (m.vencida) frases.push(`<span class="alerta">O prazo era ${dataCurta(m.prazo)}.</span> Escolha uma nova data em Editar.`);
    if (m.porMes) frases.push(`Guarde <strong>${R(m.porMes)} por mês</strong> para chegar lá até ${dataCurta(m.prazo)}.`);
    if (m.previsao) frases.push(`No seu ritmo, de ${R(m.ritmo)} por mês, a meta chega em ${nomeMes(m.previsao).toLowerCase()}${m.prazo && !m.vencida ? (m.previsao > m.prazo.slice(0, 7) ? ", depois do prazo" : ", dentro do prazo") : ""}.`);
    else if (m.ritmo != null) frases.push("Esta caixinha não está crescendo, então não dá para prever quando a meta chega.");
    else frases.push("Depois de 30 dias de histórico, o app também mostra quando a meta chega no seu ritmo.");
  }
  return `<section class="folha" id="meta"><header><h2>Meta de ${R(m.meta)}</h2><button class="link" data-acao="editar-conta" data-id="${c.id}" data-foco="meta">Editar</button></header>
    <div class="linha"><span>${m.porcento}% concluído</span><span class="num">${m.concluida ? "" : `Faltam ${R(m.falta)}`}</span></div>
    <div class="trilho"><i style="width:${m.porcento}%"></i></div><p>${frases.join(" ")}</p></section>`;
}
function itemCaixinha({ c, saldo }) {
  if (saldo == null) return `<li><button class="item" data-acao="editar-conta" data-id="${c.id}"><span><b>${esc(c.nome)}</b><span class="fraco">Toque para informar o saldo</span></span></button></li>`;
  const mes = soma(E.rendimentos.filter((r) => r.conta_id === c.id && r.data.startsWith(hoje().slice(0, 7))));
  const m = c.meta_valor ? metaDe(c) : null;
  const meta = m ? `<span class="trilho"><i style="width:${m.porcento}%"></i></span><span class="fraco">${m.concluida ? "Meta alcançada" : `${m.porcento}% de ${R0(m.meta)}${m.vencida ? ", prazo vencido" : m.prazo ? `, até ${prazoCurto(m.prazo)}` : ""}`}</span>` : "";
  return `<li><a class="item item-caixinha" href="#caixinha/${c.id}"><span><b>${esc(c.nome)}</b><span class="fraco">${mes ? `${comSinal(mes)} de rendimento este mês` : "Ver histórico"}</span>${meta}</span><span class="num">${R(saldo)}</span></a></li>`;
}
function telaCaixinha() {
  const c = conta(partes()[1]), extrato = extratoCaixinha(c, E.transferencias, E.rendimentos);
  const rendeu = (prefixo) => soma(extrato.filter((x) => x.especie === "rendeu" && x.data.startsWith(prefixo)));
  const nome = { guardou: "Guardou", resgatou: "Resgatou" };
  const item = (x) => `<li class="item"><span><b>${nome[x.especie] ?? (x.valor > 0 ? "Rendeu" : "Perdeu valor")}${x.porcentagem != null ? ` ${Math.abs(x.porcentagem).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%` : ""}</b>
    <span class="fraco">${x.especie === "rendeu" ? `${x.desde === x.data ? dataCurta(x.data) : `De ${dataCurta(x.desde)} a ${dataCurta(x.data)}`}` : dataCurta(x.data)}, ficou ${R(x.saldo)}</span></span>
    <span class="fim"><span class="num ${x.especie === "rendeu" ? (x.valor > 0 ? "bom" : "alerta") : ""}">${comSinal(x.efeito)}</span><button class="icone" data-acao="${x.especie === "rendeu" ? "apagar-rendimento" : "apagar-transferencia"}" data-id="${x.id}" aria-label="Excluir">${svg("lixo")}</button></span></li>`;
  return `<header class="topo"><h1>${esc(c.nome)}</h1><a class="link" href="#contas">Contas</a></header>
    <section class="saldo"><p>Guardado</p><p class="valor">${R(saldoDe(c))}</p>
      <dl class="separado"><div><dt>Rendeu este mês</dt><dd class="num">${R(rendeu(hoje().slice(0, 7)))}</dd></div><div><dt>Este ano</dt><dd class="num">${R(rendeu(hoje().slice(0, 4)))}</dd></div><div><dt>Desde ${dataCurta(c.acompanhar_desde)}</dt><dd class="num" id="rendeu-total">${R(rendeu(""))}</dd></div></dl>
      <div class="acoes"><button class="botao principal" data-acao="atualizar-saldo" data-id="${c.id}">Atualizar saldo</button>${correntes().length ? `<button class="botao" data-acao="transferir" data-modo="guardar" data-id="${c.id}">Guardar</button><button class="botao" data-acao="transferir" data-modo="resgatar" data-id="${c.id}">Resgatar</button>` : ""}<button class="botao" data-acao="editar-conta" data-id="${c.id}">Editar</button></div></section>
    <div class="grade duas"><div class="grade">${blocoMeta(c)}${graficoSaldo("g-caixinha", "Evolução", "", historicoSaldo({ ...E, contas: [c] }, hoje(), 11, "caixinha").map((x) => ({ ...x, real: true })), c.meta_valor)}</div>
    <section class="folha"><header><h2>Histórico</h2></header>${extrato.length ? `<ul class="lista">${extrato.map(item).join("")}</ul>` : `<p class="fraco">Quando render, toque em Atualizar saldo e digite o valor que o banco mostra. O app calcula quanto rendeu desde ${dataCurta(c.acompanhar_desde)}.</p>`}</section></div>`;
}
function itemTransferencia(t) {
  const de = t.de_conta_id ? nomeConta(t.de_conta_id) : "conta não informada";
  const nome = t.fatura_mes ? `Fatura ${nomeConta(t.para_conta_id)}, ${MESES[+t.fatura_mes.slice(5, 7) - 1].toLowerCase()}` : conta(t.para_conta_id)?.tipo === "caixinha" ? `Guardado em ${nomeConta(t.para_conta_id)}` : conta(t.de_conta_id)?.tipo === "caixinha" ? `Resgatado para ${nomeConta(t.para_conta_id)}` : `Para ${nomeConta(t.para_conta_id)}`;
  return `<li class="item"><span><b>${esc(nome)}</b><span class="fraco">${dataCurta(t.data)}, de ${esc(de)}</span></span><span class="fim"><span class="num">${R(t.valor)}</span><button class="icone" data-acao="apagar-transferencia" data-id="${t.id}" aria-label="Excluir">${svg("lixo")}</button></span></li>`;
}
function telaFatura() {
  const [, id, mesUrl] = partes(), c = conta(id), mes = /^20\d\d-(0[1-9]|1[0-2])$/.test(mesUrl) ? mesUrl : faturaDe(c, hoje());
  const f = fatura(c, mes, E.lancamentos, E.transferencias, hoje());
  const texto = {
    futura: `Abre em ${dataCurta(datasDaFatura(c, somarMesAno(mes, -1)).fechamento)} e vence em ${dataCurta(f.vencimento)}.`,
    aberta: `Aberta. Fecha em ${dataCurta(f.fechamento)} e vence em ${dataCurta(f.vencimento)}.`,
    fechada: `Fechada. ${f.total > 0 ? `Vence em ${dataCurta(f.vencimento)}.` : "Não há nada a pagar."}`,
    vencida: `<span class="alerta">Venceu em ${dataCurta(f.vencimento)}.</span>`, paga: "Paga.",
  }[f.situacao] + (f.pago && f.falta > 0 ? ` Você já pagou ${R(f.pago)}; faltam <strong>${R(f.falta)}</strong>.` : f.falta < 0 && f.pago ? ` Você pagou ${R(-f.falta)} a mais.` : "");
  const seta = (n, nome) => `<a class="icone" href="#fatura/${id}/${somarMesAno(mes, n)}" aria-label="${nome}">${svg(n < 0 ? "antes" : "depois")}</a>`;
  return `<header class="topo"><div class="periodo">${seta(-1, "Fatura anterior")}<h1>${nomeMes(mes)}</h1>${seta(1, "Próxima fatura")}</div><a class="link" href="#contas">Contas</a></header>
    <section class="saldo"><p>Fatura ${esc(c.nome)}</p><p class="valor">${R(f.total)}</p><p class="frase">${texto}</p>
      ${f.falta > 0 ? '<button class="botao principal" data-acao="pagar">Registrar pagamento</button>' : ""}</section>
    <div class="grade duas"><section class="folha"><header><h2>Compras</h2></header>
      ${f.compras.length || f.anterior ? `<ul class="lista">${f.compras.map((l) => itemLista(l, true)).join("")}${f.anterior ? `<li class="item"><span><b>Compras anteriores ao app</b><span class="fraco">Informado no cadastro do cartão</span></span><span class="num">${R(f.anterior)}</span></li>` : ""}</ul>` : '<p class="fraco">Nenhuma compra nesta fatura.</p>'}</section>
    <section class="folha"><header><h2>Pagamentos</h2></header>${f.pagamentos.length ? `<ul class="lista">${f.pagamentos.map(itemTransferencia).join("")}</ul>` : '<p class="fraco">Nenhum pagamento registrado.</p>'}</section></div>`;
}

/* ---------- Diálogos ---------- */
function abrirDialogo(html) { document.body.append(document.getElementById("aviso")); dialogo.innerHTML = html; if (!dialogo.open) dialogo.showModal(); }
dialogo.addEventListener("click", (ev) => { if (ev.target.closest("[data-fechar]")) dialogo.close(); });
dialogo.addEventListener("close", () => document.body.append(document.getElementById("aviso")));

function confirmar(titulo, texto, opcoes) {
  return new Promise((resolve) => {
    abrirDialogo(`<div class="corpo"><header><h2 id="dialogo-titulo">${esc(titulo)}</h2></header><p>${esc(texto)}</p>
      <div class="acoes"><button class="botao" data-r="">Cancelar</button>${opcoes.map(([v, n]) => `<button class="botao perigo" data-r="${v}">${esc(n)}</button>`).join("")}</div></div>`);
    let resposta = "";
    dialogo.querySelectorAll("[data-r]").forEach((b) => { b.onclick = () => { resposta = b.dataset.r; dialogo.close(); }; });
    dialogo.addEventListener("close", () => resolve(resposta), { once: true });
  });
}

function formulario(l = null, dia = null, modelo = null) {
  const padrao = dia ?? (E.mes === hoje().slice(0, 7) ? hoje() : `${E.mes}-01`);
  const ini = l ?? { tipo: "despesa", data: padrao, descricao: "", categoria_id: "", conta_id: localStorage.getItem("financeiro.conta") || "", ...modelo };
  const historico = [...new Set(E.lancamentos.map((x) => x.descricao).filter(Boolean))].slice(0, 200);
  abrirDialogo(`<form>
    <header><h2 id="dialogo-titulo">${l ? "Editar lançamento" : "Novo lançamento"}</h2><button type="button" class="icone" data-fechar aria-label="Fechar">${svg("fechar")}</button></header>
    <div class="segmentos" role="radiogroup" aria-label="Tipo">${[["despesa", "Despesa"], ["receita", "Receita"]].map(([v, n]) => `<label><input type="radio" name="tipo" value="${v}" ${v === ini.tipo ? "checked" : ""}><span>${n}</span></label>`).join("")}</div>
    <label class="campo valor-grande"><span>Valor em reais</span><input name="valor" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${l || modelo ? editavel(Math.abs(ini.valor)) : ""}" required ${l ? "" : "autofocus"}></label>
    <label class="campo"><span>Descrição</span><input name="descricao" maxlength="200" autocomplete="off" list="historico" value="${esc(ini.descricao)}"></label>
    <datalist id="historico">${historico.map((d) => `<option value="${esc(d)}">`).join("")}</datalist>
    <div class="dupla"><label class="campo"><span>Categoria</span><select name="categoria"></select></label>
      <label class="campo"><span>Data</span><input name="data" type="date" value="${ini.data}" required></label></div>
    <label class="campo" data-nova hidden><span>Nome da nova categoria</span><input name="nova" maxlength="60"></label>
    <div class="dupla"><label class="campo"><span>Conta ou cartão</span><select name="conta"></select></label>
      <label class="campo" data-fatura hidden><span>Fatura</span><select name="fatura"></select></label>
      ${l ? "" : `<label class="campo" data-repete><span>Repetição</span><select name="repete"><option value="">Só uma vez</option><option value="parcelar">Parcelar</option><option value="repetir">Repetir todo mês</option></select></label>`}</div>
    ${l ? "" : `<label class="campo" data-vezes hidden><span>Quantos meses</span><input name="vezes" type="number" min="2" max="60" value="2"></label><p class="fraco" id="resumo-vezes" hidden></p>`}
    <label class="marcar" data-estorno><input type="checkbox" name="estorno" ${l?.valor < 0 ? "checked" : ""}><span>É um estorno: o dinheiro voltou</span></label>
    <div class="acoes">${l ? `<button type="button" class="botao perigo" id="excluir">Excluir</button>` : `<button class="botao" value="outro">Salvar e novo</button>`}<button class="botao principal" value="fechar">Salvar</button></div>
  </form>`);
  const f = dialogo.querySelector("form");
  let escolheu = Boolean(l || modelo);

  const montarContas = (sel) => {
    const opcoes = E.contas.filter((c) => c.tipo === "conta" || (c.tipo === "cartao" && f.tipo.value === "despesa") || (c.tipo === "caixinha" && c.id === l?.conta_id));
    f.conta.innerHTML = `<option value="">Não informar</option>${opcoes.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join("")}`;
    f.conta.value = opcoes.some((c) => c.id === sel) ? sel : "";
  };
  // Sugere a fatura pela data e deixa mover, porque o fechamento varia entre bancos.
  function montarFatura(sel = null) {
    const c = conta(f.conta.value), usa = f.tipo.value === "despesa" && c?.tipo === "cartao" && f.data.value >= c.acompanhar_desde;
    f.querySelector("[data-fatura]").hidden = !usa;
    if (!usa) { f.fatura.innerHTML = ""; return; }
    const certa = l?.grupo_id && l.conta_id === c.id && l.data === f.data.value && l.fatura_mes ? l.fatura_mes.slice(0, 7) : faturaDe(c, f.data.value), atual = sel ?? certa;
    const meses = [...new Set([-1, 0, 1, 2].map((n) => somarMesAno(certa, n)).concat(atual))].sort();
    f.fatura.innerHTML = meses.map((m) => `<option value="${m}" ${m === atual ? "selected" : ""}>${MESES[+m.slice(5) - 1].slice(0, 3)}, vence ${datasDaFatura(c, m).vencimento.slice(8)}/${m.slice(5)}</option>`).join("");
  }

  const montarCategorias = (sel) => {
    f.categoria.innerHTML = `<option value="">Sem categoria</option>${E.categorias.filter((c) => c.tipo === f.tipo.value).map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join("")}<option value="nova">Criar categoria…</option>`;
    f.categoria.value = sel || "";
    if (f.categoria.selectedIndex < 0) f.categoria.value = "";
    ajustar();
  };
  function ajustar() {
    const nova = f.categoria.value === "nova";
    f.querySelector("[data-nova]").hidden = !nova;
    f.nova.required = nova;
    f.querySelector("[data-estorno]").hidden = f.tipo.value === "receita";
    if (l) return;
    const estorno = f.tipo.value === "despesa" && f.estorno.checked;
    if (estorno) f.repete.value = "";
    f.querySelector("[data-repete]").hidden = estorno;
    const modo = f.repete.value, v = lerValor(f.valor.value), n = +f.vezes.value;
    f.querySelector("[data-vezes]").hidden = !modo;
    f.vezes.disabled = !modo;
    const resumo = f.querySelector("#resumo-vezes");
    resumo.hidden = !(modo && v && n >= 2 && n <= 60);
    const noDia = modo === "repetir" && !f.conta.value;
    f.conta.options[0].textContent = modo === "repetir" ? "Confirmar no dia" : "Não informar";
    if (!resumo.hidden) resumo.textContent = modo === "parcelar" ? `${n} parcelas de ${R(dividir(v, n)[0])}, uma por mês. O total é ${R(v)}.` : `${R(v)} por mês durante ${n} meses.${noDia ? ` Em cada mês, quando chegar o dia, o app pergunta ${f.tipo.value === "receita" ? "onde entrou" : "de qual conta ou cartão saiu"}.` : ""}`;
  }
  montarContas(ini.conta_id);
  montarFatura(ini.fatura_mes?.slice(0, 7));
  if (modelo?.repete) { f.repete.value = "repetir"; f.vezes.value = modelo.repete; }
  montarCategorias(ini.categoria_id);
  f.addEventListener("input", (ev) => {
    f.valor.setCustomValidity("");
    if (ev.target.name === "tipo") { escolheu = false; montarContas(f.conta.value); montarFatura(); return montarCategorias(); }
    if (ev.target.name === "conta" || ev.target.name === "data") montarFatura();
    if (ev.target.name === "categoria") { escolheu = true; if (f.categoria.value === "nova") { ajustar(); f.nova.focus(); return; } }
    // Descrição já usada: sugere a mesma categoria da última vez.
    if (ev.target.name === "descricao" && !escolheu) {
      const igual = E.lancamentos.find((x) => x.tipo === f.tipo.value && x.categoria_id && semAcento(x.descricao) === semAcento(f.descricao.value.trim()));
      if (igual) f.categoria.value = igual.categoria_id;
    }
    ajustar();
  });
  f.querySelector("#excluir")?.addEventListener("click", () => excluir(l));

  f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const valor = lerValor(f.valor.value);
    if (!valor) { f.valor.setCustomValidity("Digite um valor maior que zero, como 25,90."); f.valor.reportValidity(); return; }
    const outro = ev.submitter?.value === "outro", botoes = [...f.querySelectorAll(".acoes button")];
    botoes.forEach((b) => { b.disabled = true; });
    const deu = await executar(null, async () => {
      let categoria_id = f.categoria.value || null;
      if (categoria_id === "nova") {
        categoria_id = await criarCategoria(f.tipo.value, f.nova.value.trim());
        montarCategorias(categoria_id);
      }
      const base = { tipo: f.tipo.value, data: f.data.value, valor: f.tipo.value === "despesa" && f.estorno.checked ? -valor : valor, descricao: f.descricao.value.trim(), categoria_id, conta_id: f.conta.value || null };
      const c = conta(base.conta_id), primeira = f.fatura.value || null;
      if (l) await ok(sb.from("lancamentos").update({ ...base, fatura_mes: primeira ? `${primeira}-01` : null }).eq("id", l.id).select().single());
      else {
        const modo = f.repete.value, n = modo ? +f.vezes.value : 1, grupo_id = modo ? crypto.randomUUID() : null;
        const valores = modo === "parcelar" ? dividir(valor, n) : Array(n).fill(base.valor);
        if (valores.some((v) => v === 0)) throw new Error("o valor é pequeno demais para tantas parcelas.");
        const linhas = valores.map((v, i) => ({ ...base, valor: v, data: somarMeses(base.data, i), grupo_id, serie_tipo: { parcelar: "parcela", repetir: "repeticao" }[modo] ?? null, parcela: modo ? i + 1 : null, parcelas: modo ? n : null }));
        await ok(sb.from("lancamentos").insert(c?.tipo === "cartao" ? marcarFaturas(c, linhas, primeira) : linhas));
        if (base.conta_id && base.tipo === "despesa") localStorage.setItem("financeiro.conta", base.conta_id);
      }
    });
    botoes.forEach((b) => { b.disabled = false; });
    if (!deu) return;
    if (outro) {
      f.valor.value = f.descricao.value = f.nova.value = ""; f.repete.value = ""; f.estorno.checked = false; escolheu = false; montarFatura(); ajustar(); f.valor.focus();
    } else { dialogo.close(); E.mes = f.data.value.slice(0, 7); E.dia = null; }
    avisar(`${f.tipo.value === "despesa" && f.estorno.checked ? "Estorno salvo" : "Salvo"}: ${R(valor)}`);
    await executar(null, recarregar);
  });
}
function formularioConfirmar(l) {
  const receita = l.tipo === "receita", nome = l.descricao || nomeCategoria(l.categoria_id);
  const opcoes = E.contas.filter((c) => c.tipo === "conta" || (c.tipo === "cartao" && !receita));
  // Sugere a conta usada na última vez.
  const ultima = E.lancamentos.filter((x) => x.conta_id && x.data < l.data && (x.grupo_id === l.grupo_id || (l.descricao && mesmoNome(x.descricao, l.descricao)))).sort((a, b) => b.data.localeCompare(a.data))[0]?.conta_id;
  abrirDialogo(`<form><header><h2 id="dialogo-titulo">${esc(nome)}</h2><button type="button" class="icone" data-fechar aria-label="Fechar">${svg("fechar")}</button></header>
    <label class="campo"><span>${receita ? "Onde entrou" : "De onde saiu"}</span><select name="conta" required><option value="">Escolha a conta${receita ? "" : " ou o cartão"}</option>${opcoes.map((c) => `<option value="${c.id}" ${c.id === ultima ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>
    <div class="dupla"><label class="campo"><span>Valor em reais</span><input name="valor" inputmode="decimal" autocomplete="off" value="${editavel(l.valor)}" required></label>
      <label class="campo"><span>Data</span><input name="data" type="date" value="${l.data}" max="${hoje()}" required></label></div>
    <p class="fraco">Se o valor ou o dia foi outro, corrija aqui. Só este mês muda.</p>
    <div class="acoes"><button type="button" class="botao" id="sem-conta">Deixar sem conta</button><button class="botao principal">Confirmar</button></div></form>`);
  const f = dialogo.querySelector("form");
  f.addEventListener("input", () => f.valor.setCustomValidity(""));
  f.querySelector("#sem-conta").addEventListener("click", () => { dispensar(`conta:${l.id}`); dialogo.close(); });
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const valor = lerValor(f.valor.value), c = conta(f.conta.value);
    if (!valor) { f.valor.setCustomValidity("Digite um valor maior que zero, como 25,90."); return f.valor.reportValidity(); }
    const nova = { ...l, valor, data: f.data.value, conta_id: c.id, fatura_mes: null };
    const { data, conta_id, fatura_mes } = c.tipo === "cartao" ? marcarFaturas(c, [nova])[0] : nova;
    executar(ev.submitter, async () => {
      await ok(sb.from("lancamentos").update({ valor, data, conta_id, fatura_mes }).eq("id", l.id).select().single());
      await recarregar();
    }).then((deu) => { if (deu) { dialogo.close(); avisar(`Confirmado: ${c.nome}.`); } });
  });
}
function formularioOrcamento() {
  const mes = E.mes, cats = E.categorias.filter((c) => c.tipo === "despesa"), medias = mediaPorCategoria(E.lancamentos, mes);
  const { entrou } = resumo(E.lancamentos, mes), nome = nomeMes(mes).toLowerCase();
  const depois = [...new Set(E.orcamentos.map((o) => o.mes.slice(0, 7)).filter((m) => m > mes))].sort();
  abrirDialogo(`<form><header><h2 id="dialogo-titulo">Orçamento de ${nome}</h2><button type="button" class="icone" data-fechar aria-label="Fechar">${svg("fechar")}</button></header>
    <label class="campo"><span>Total para gastar no mês</span><input name="total" data-plano="" inputmode="decimal" autocomplete="off" value="${editavel(planejado(E.orcamentos, mes))}"></label>
    <fieldset><legend>Por categoria</legend><p class="fraco">Preencha só as que quiser controlar.</p>
      ${medias.size ? '<button type="button" class="botao" data-sugerir>Usar a média dos últimos meses</button>' : ""}
      <div class="planos">${cats.map((c) => `<label><span>${esc(c.nome)}</span><input data-plano="${c.id}" inputmode="decimal" autocomplete="off" placeholder="Sem plano" value="${editavel(planejado(E.orcamentos, mes, c.id))}"></label>`).join("")}</div></fieldset>
    <p data-soma aria-live="polite"></p>
    <div class="segmentos" role="radiogroup" aria-label="Validade">${[["", "Deste mês em diante"], ["so", "Só neste mês"]].map(([v, n]) => `<label><input type="radio" name="vale" value="${v}" ${v ? "" : "checked"}><span>${n}</span></label>`).join("")}</div>
    <p class="fraco" data-vale></p>
    <div class="acoes"><button class="botao principal">Salvar</button></div></form>`);
  const f = dialogo.querySelector("form"), campos = [...f.querySelectorAll("[data-plano]")];
  const zero = (x) => /^0*([.,]0*)?$/.test(x.value.trim()), ler = (x) => (zero(x) ? null : lerValor(x.value));
  const mostrar = () => {
    campos.forEach((x) => x.setCustomValidity(""));
    const somado = soma(campos.slice(1).map((x) => ({ valor: ler(x) ?? 0 }))), total = ler(f.total), plano = total ?? somado, partes = [];
    f.total.placeholder = somado ? `Soma das categorias: ${editavel(somado)}` : "0,00";
    if (total && somado > total) partes.push(`<span class="alerta">As categorias somam ${R(somado)}, ${R(somado - total)} a mais que o total.</span>`);
    else if (somado) partes.push(`As categorias somam <strong>${R(somado)}</strong>.${total && total > somado ? ` Sobram ${R(total - somado)} para o resto.` : ""}`);
    if (entrou > 0 && plano > entrou) partes.push(`<span class="alerta">O plano passa dos ${R(entrou)} que entraram em ${nome}.</span>`);
    f.querySelector("[data-soma]").innerHTML = partes.join(" ");
    f.querySelector("[data-soma]").hidden = !partes.length;
    f.querySelector("[data-vale]").textContent = f.vale.value ? "Os outros meses continuam como estão." : depois.length ? `Os meses seguintes ficam iguais, inclusive os que você já ajustou à parte.` : "Os meses anteriores não mudam.";
  };
  mostrar();
  f.addEventListener("input", mostrar);
  f.querySelector("[data-sugerir]")?.addEventListener("click", () => {
    const vazios = campos.slice(1).filter((x) => zero(x) && medias.has(x.dataset.plano));
    vazios.forEach((x) => { x.value = editavel(medias.get(x.dataset.plano)); });
    mostrar();
    avisar(vazios.length ? "Preenchi os campos vazios, arredondando para cima. Ajuste como quiser." : "Todas as categorias com gastos já têm valor.");
  });
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const ruim = campos.find((x) => !zero(x) && !lerValor(x.value));
    if (ruim) { ruim.setCustomValidity("Digite um valor como 1.250,00, ou deixe vazio."); return ruim.reportValidity(); }
    const linhas = gravarOrcamento(E.orcamentos, mes, new Map(campos.map((x) => [x.dataset.plano || null, ler(x)])), Boolean(f.vale.value));
    executar(ev.submitter, async () => {
      if (linhas.length) await ok(sb.from("orcamentos").upsert(linhas, { onConflict: "user_id,mes,categoria_id" }));
      await recarregar();
    }).then((deu) => { if (deu) { dialogo.close(); avisar("Orçamento salvo."); } });
  });
}
function formularioConta(c = null, tipoNovo = "conta", foco = "") {
  const cartaoAntigo = c?.tipo === "cartao", ini = c ?? { tipo: tipoNovo, nome: "", saldo_inicial: 0 };
  const dias = (sel) => `<option value="">Dia</option>${Array.from({ length: 31 }, (_, i) => `<option ${i + 1 === sel ? "selected" : ""}>${i + 1}</option>`).join("")}`;
  abrirDialogo(`<form><header><h2 id="dialogo-titulo">${c ? `Editar ${esc(c.nome)}` : { cartao: "Novo cartão", caixinha: "Nova caixinha", conta: "Nova conta" }[tipoNovo]}</h2><button type="button" class="icone" data-fechar aria-label="Fechar">${svg("fechar")}</button></header>
    ${cartaoAntigo ? '<input type="hidden" name="tipo" value="cartao">' : `<div class="segmentos" role="radiogroup" aria-label="Tipo">${[["conta", "Conta"], ["caixinha", "Caixinha"], ["cartao", "Cartão"]].map(([v, n]) => `<label><input type="radio" name="tipo" value="${v}" ${v === ini.tipo ? "checked" : ""}><span>${n}</span></label>`).join("")}</div>`}
    <label class="campo"><span>Nome</span><input name="nome" maxlength="60" value="${esc(ini.nome)}" required></label>
    <div class="dupla" data-cartao><label class="campo"><span>Fecha no dia</span><select name="fecha">${dias(c?.dia_fechamento)}</select></label><label class="campo"><span>Vence no dia</span><select name="vence">${dias(c?.dia_vencimento)}</select></label></div>
    <label class="campo" data-cartao><span>Limite, se quiser acompanhar</span><input name="limite" inputmode="decimal" placeholder="0,00" value="${editavel(c?.limite)}"></label>
    <label class="campo" data-so-caixinha><span>Quanto tem guardado hoje</span><input name="guardado" inputmode="decimal" placeholder="0,00" value="${c?.acompanhar_desde && !cartaoAntigo ? editavel(saldoDe(c)) : ""}"></label>
    <label class="campo" data-so-conta><span>Quanto tem na conta hoje</span><input name="saldo" inputmode="decimal" placeholder="0,00" value="${c && !cartaoAntigo ? editavel(saldoDe(c)) : ""}"></label>
    <div data-inicio><label class="campo"><span>Acompanhar desde</span><input name="desde" type="date" value="${c?.acompanhar_desde ?? hoje()}"></label></div>
    <p class="fraco" data-ajuda></p>
    <fieldset data-so-caixinha><legend>Meta, se quiser</legend>
      <div class="dupla"><label class="campo"><span>Quanto quer juntar</span><input name="meta" inputmode="decimal" autocomplete="off" placeholder="Sem meta" value="${editavel(c?.meta_valor)}"></label>
        <label class="campo"><span>Até quando (opcional)</span><input name="prazo" type="date" value="${c?.meta_prazo ?? ""}"></label></div></fieldset>
    <fieldset data-banco hidden><legend>Como está no app do banco</legend>
      <p class="fraco">Copie os valores que o banco mostra. O app desconta o que você já lançou, então nada conta duas vezes.</p>
      <div class="dupla" data-atuais></div>
      <label class="campo"><span>Limite já usado, no total</span><input name="usado" inputmode="decimal" placeholder="0,00"></label>
      <details><summary>Parcelas das próximas faturas</summary><div class="dupla" data-proximas></div></details>
      <p class="fraco" data-resumo></p></fieldset>
    <div class="acoes">${c ? '<button type="button" class="botao perigo" id="excluir-conta">Excluir</button>' : ""}<button class="botao principal">Salvar</button></div></form>`);
  const f = dialogo.querySelector("form");
  let mexeuData = Boolean(c?.acompanhar_desde), mexeuUsado = false, diasMontados = "";
  const zero = (t) => /^0*([.,]0*)?$/.test(t.trim());
  // O cartão como ficaria com o que está no formulário, já com as compras marcadas nas faturas.
  const rascunho = () => {
    const k = { ...(cartaoAntigo ? c : {}), id: c?.id ?? "novo", saldo_inicial: cartaoAntigo ? c.saldo_inicial : 0, faturas_iniciais: cartaoAntigo ? c.faturas_iniciais : {}, limite: lerValor(f.limite.value), dia_fechamento: +f.fecha.value, dia_vencimento: +f.vence.value, acompanhar_desde: f.desde.value };
    return { k, ls: marcarFaturas(k, E.lancamentos.filter((l) => l.conta_id === k.id && l.tipo === "despesa")) };
  };
  const camposFatura = () => [...f.querySelectorAll("[data-mes]")];
  const calcular = (usado) => {
    const { k, ls } = rascunho();
    return ajustarComBanco(k, ls, E.transferencias, hoje(), Object.fromEntries(camposFatura().map((x) => [x.dataset.mes, lerValor(x.value) ?? 0])), usado);
  };
  const lerUsado = () => (zero(f.usado.value) ? null : lerValor(f.usado.value));
  function montarBanco() {
    const { k, ls } = rascunho(), { aberta, meses } = faturasAjustaveis(k, hoje());
    const campo = (mes) => {
      const x = fatura(k, mes, ls, E.transferencias, hoje()), nome = MESES[+mes.slice(5) - 1];
      const rotulo = mes > aberta ? `${nome.slice(0, 3)} ${mes.slice(0, 4)}` : `Fatura ${mes === aberta ? "atual" : "fechada"}, vence ${x.vencimento.slice(8)}/${mes.slice(5)}`;
      return `<label class="campo"><span>${rotulo}</span><input data-mes="${mes}" inputmode="decimal" placeholder="0,00" value="${x.total > 0 ? editavel(x.total) : ""}"></label>`;
    };
    f.querySelector("[data-atuais]").innerHTML = meses.filter((m) => m <= aberta).map(campo).join("");
    f.querySelector("[data-proximas]").innerHTML = meses.filter((m) => m > aberta).map(campo).join("");
    const usado = limiteUsado(k, faturasDoCartao(k, ls, E.transferencias, hoje()));
    f.usado.value = usado > 0 ? editavel(usado) : "";
    mexeuUsado = k.saldo_inicial < 0;
  }
  const ajustar = () => {
    const pote = f.tipo.value === "caixinha", k = f.tipo.value === "cartao", pronto = k && f.fecha.value && f.vence.value;
    f.querySelectorAll("[data-cartao]").forEach((x) => { x.hidden = !k; });
    f.querySelector("[data-so-conta]").hidden = k || pote;
    f.querySelectorAll("[data-so-caixinha]").forEach((x) => { x.hidden = !pote; });
    f.querySelector("[data-inicio]").hidden = !k;
    f.fecha.required = f.vence.required = f.desde.required = k;
    const inicio = k && f.fecha.value ? inicioDoCiclo({ dia_fechamento: +f.fecha.value }, hoje()) : null;
    if (inicio && !mexeuData) f.desde.value = inicio;
    f.querySelector("[data-ajuda]").innerHTML = pote ? c?.tipo === "caixinha" ? "Mude aqui só para corrigir um erro. Se rendeu, use Atualizar saldo, que guarda o histórico." : "Depois, quando render, use Atualizar saldo para guardar o histórico."
      : !k ? "Copie o saldo que o banco mostra agora. Ele já inclui o que você lançou até hoje; os próximos lançamentos desta conta somam e descontam sozinhos. Vazio, a conta fica sem saldo."
      : inicio && f.desde.value > inicio ? `<span class="alerta">A fatura atual começou em ${dataCurta(inicio)}. Com essa data, compras lançadas antes de ${dataCurta(f.desde.value)} ficam fora dela.</span>`
      : "As compras a partir dessa data entram nas faturas. As anteriores ficam só no histórico.";
    f.querySelector("[data-banco]").hidden = !pronto;
    if (!pronto || !f.desde.value) return;
    const chave = [f.fecha.value, f.vence.value, f.desde.value].join();
    if (chave !== diasMontados) { diasMontados = chave; montarBanco(); }
    const { somaFaturas } = calcular(null);
    if (!mexeuUsado) f.usado.value = somaFaturas > 0 ? editavel(somaFaturas) : "";
    const r = calcular(lerUsado());
    f.querySelector("[data-resumo]").textContent = r.semFatura > 0 ? `${R(r.semFatura)} do limite usado ainda sem fatura definida. Preencha as próximas faturas para o app saber quando cada parcela vence.` : "";
    f.querySelector("[data-resumo]").hidden = !(r.semFatura > 0);
  };
  ajustar();
  f.addEventListener("input", (ev) => {
    f.querySelectorAll("input").forEach((x) => x.setCustomValidity(""));
    if (ev.target.name === "desde") mexeuData = true;
    if (ev.target.name === "usado") mexeuUsado = true;
    ajustar();
  });
  if (foco) { f[foco].focus(); f[foco].scrollIntoView({ block: "center" }); }
  f.querySelector("#excluir-conta")?.addEventListener("click", () => excluirItem("contas", c));
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const k = f.tipo.value === "cartao", texto = f.saldo.value.trim(), negativo = !k && /^[-−]/.test(texto), numero = lerValor(texto.replace(/^[-−]/, ""));
    const invalido = (campo, texto = "Digite um valor como 1.250,00, ou deixe vazio.") => { const d = campo.closest("details"); if (d) d.open = true; campo.setCustomValidity(texto); campo.reportValidity(); };
    const pote = f.tipo.value === "caixinha";
    if (pote && !zero(f.guardado.value) && !lerValor(f.guardado.value)) return invalido(f.guardado);
    const meta = pote && !zero(f.meta.value) ? lerValor(f.meta.value) : null, prazo = pote ? f.prazo.value || null : null;
    if (pote && !zero(f.meta.value) && !meta) return invalido(f.meta);
    if (prazo && !meta) return invalido(f.meta, "Informe quanto quer juntar até essa data.");
    if (prazo && prazo <= hoje() && prazo !== c?.meta_prazo) return invalido(f.prazo, "Escolha uma data futura.");
    if (!k && !pote && texto && !/^[-−]?0*([.,]0*)?$/.test(texto) && !numero) return invalido(f.saldo);
    if (k && f.limite.value.trim() && !lerValor(f.limite.value)) return invalido(f.limite);
    let divida = { faturas_iniciais: {}, saldo_inicial: 0 };
    if (k) {
      const ruim = [...camposFatura(), f.usado].find((x) => !zero(x.value) && !lerValor(x.value));
      if (ruim) return invalido(ruim);
      divida = calcular(lerUsado());
      if (divida.excesso.length) return invalido(f.querySelector(`[data-mes="${divida.excesso[0].mes}"]`), `Você já lançou ${R(divida.excesso[0].lancado)} nesta fatura. O total não pode ser menor.`);
      if (lerUsado() != null && divida.semFatura < 0) return invalido(f.usado, `As faturas somam ${R(divida.somaFaturas)}. O limite usado não pode ser menor.`);
    }
    const campos = {
      faturas_iniciais: divida.faturas_iniciais, tipo: f.tipo.value, nome: f.nome.value.trim(), acompanhar_desde: k ? f.desde.value : null, saldo_inicial: divida.saldo_inicial,
      limite: k ? lerValor(f.limite.value) : null, dia_fechamento: k ? +f.fecha.value : null, dia_vencimento: k ? +f.vence.value : null, meta_valor: meta, meta_prazo: prazo,
    };
    if (pote || (!k && texto)) {
      // Guarda o ponto de partida que faz o saldo de hoje bater com o valor informado.
      const valor = pote ? lerValor(f.guardado.value) ?? 0 : (negativo ? -1 : 1) * (numero ?? 0);
      const desde = !cartaoAntigo && c?.acompanhar_desde <= hoje() ? c.acompanhar_desde : hoje(), movimento = c ? saldoDe({ ...c, saldo_inicial: 0, acompanhar_desde: desde }) : 0;
      Object.assign(campos, { acompanhar_desde: desde, saldo_inicial: Math.round((valor - movimento) * 100) / 100 });
    }
    executar(ev.submitter, async () => {
      const salva = await ok(c ? sb.from("contas").update(campos).eq("id", c.id).select().single() : sb.from("contas").insert(campos).select().single());
      if (k && c) await atualizarFaturas(salva);
      await recarregar();
    }).then((deu) => { if (deu) { dialogo.close(); avisar("Salvo."); } });
  });
}
// Marca as compras do cartão que ainda não têm fatura e solta as anteriores ao início.
async function atualizarFaturas(cartao) {
  const minhas = E.lancamentos.filter((l) => l.conta_id === cartao.id && l.tipo === "despesa"), porMes = new Map();
  marcarFaturas(cartao, minhas).forEach((l, i) => {
    if (l.fatura_mes !== minhas[i].fatura_mes) porMes.set(l.fatura_mes, [...(porMes.get(l.fatura_mes) ?? []), l.id]);
  });
  for (const [fatura_mes, ids] of porMes) await emLotes(ids, (parte) => ok(sb.from("lancamentos").update({ fatura_mes }).in("id", parte)), 100);
}
function formularioRendimento(id) {
  const potes = caixinhas().filter((c) => c.acompanhar_desde);
  if (!potes.length) return avisar("Toque na caixinha e informe quanto tem guardado hoje.");
  const inicial = id ?? potes[0].id;
  abrirDialogo(`<form><header><h2 id="dialogo-titulo">Atualizar saldo</h2><button type="button" class="icone" data-fechar aria-label="Fechar">${svg("fechar")}</button></header>
    ${potes.length > 1 ? `<label class="campo"><span>Caixinha</span><select name="pote">${potes.map((c) => `<option value="${c.id}" ${c.id === inicial ? "selected" : ""}>${esc(c.nome)}</option>`).join("")}</select></label>` : `<input type="hidden" name="pote" value="${inicial}">`}
    <label class="campo valor-grande"><span>Quanto o banco mostra agora</span><input name="valor" inputmode="decimal" autocomplete="off" placeholder="0,00" required autofocus></label>
    <label class="campo"><span>Data desse saldo</span><input name="data" type="date" max="${hoje()}" value="${hoje()}" required></label>
    <p data-previa aria-live="polite"></p>
    <div class="acoes"><button class="botao principal">Salvar rendimento</button></div></form>`);
  const f = dialogo.querySelector("form");
  const calcular = () => {
    const c = conta(f.pote.value), ultima = E.rendimentos.filter((r) => r.conta_id === c.id).map((r) => r.data).sort().at(-1) ?? c.acompanhar_desde;
    f.data.min = ultima;
    const antes = f.data.value ? saldoDe(c, f.data.value) : 0, texto = f.valor.value.trim(), novo = /^0+([.,]0*)?$/.test(texto) ? 0 : lerValor(texto);
    return { c, ultima, antes, novo, diferenca: novo == null ? null : Math.round((novo - antes) * 100) / 100 };
  };
  const mostrar = () => {
    f.valor.setCustomValidity("");
    const { ultima, antes, diferenca } = calcular();
    f.querySelector("[data-previa]").innerHTML = diferenca == null ? `<span class="fraco">No app estão ${R(antes)}. A última atualização foi em ${dataCurta(ultima)}.</span>`
      : diferenca === 0 ? "O saldo é o mesmo: não rendeu nada." : `${diferenca > 0 ? "Rendeu" : "Perdeu"} <strong>${R(Math.abs(diferenca))}</strong>${antes > 0 ? ` (${(Math.abs(diferenca) / antes * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%)` : ""} desde ${dataCurta(ultima)}. <span class="fraco">Se você guardou ou resgatou nesse período, registre isso antes.</span>`;
  };
  mostrar();
  f.addEventListener("input", mostrar);
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const { c, diferenca } = calcular();
    if (!diferenca) { f.valor.setCustomValidity(diferenca === 0 ? "O saldo é igual ao que já está no app." : "Digite um valor como 829,40."); return f.valor.reportValidity(); }
    executar(ev.submitter, async () => {
      await ok(sb.from("rendimentos").insert({ conta_id: c.id, data: f.data.value, valor: diferenca }));
      await recarregar();
    }).then((deu) => { if (deu) { dialogo.close(); avisar(`${diferenca > 0 ? "Rendimento" : "Perda"} de ${R(Math.abs(diferenca))} salvo no histórico.`.replace(/^(Perda.*)salvo/, "$1salva")); } });
  });
}
function formularioTransferencia(pagar = null, modo = "", pote = "") {
  const op = (c, sel) => `<option value="${c.id}" ${c.id === sel ? "selected" : ""}>${esc(c.nome)}</option>`, contas = correntes();
  const origem = modo === "resgatar" ? caixinhas() : contas, destino = modo === "guardar" ? caixinhas() : contas;
  const titulo = { guardar: "Guardar em caixinha", resgatar: "Resgatar de caixinha" }[modo] ?? "Transferir entre contas";
  abrirDialogo(`<form><header><h2 id="dialogo-titulo">${pagar ? `Pagar fatura ${esc(pagar.cartao.nome)}` : titulo}</h2><button type="button" class="icone" data-fechar aria-label="Fechar">${svg("fechar")}</button></header>
    <label class="campo valor-grande"><span>Valor em reais</span><input name="valor" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${pagar ? editavel(pagar.falta) : ""}" required></label>
    <div class="dupla"><label class="campo"><span>Saiu de</span><select name="de">${pagar ? '<option value="">Não informar</option>' : ""}${origem.map((c) => op(c, modo === "resgatar" && pote ? pote : origem[0]?.id)).join("")}</select></label>
      ${pagar ? "" : `<label class="campo"><span>Foi para</span><select name="para">${destino.map((c) => op(c, modo === "guardar" && pote ? pote : destino[modo ? 0 : 1]?.id)).join("")}</select></label>`}
      <label class="campo"><span>Data</span><input name="data" type="date" value="${hoje()}" required></label></div>
    <p class="fraco">${pagar ? "Se pagar só uma parte, a fatura mostra quanto falta. Juros e multa você lança como despesa." : "Não conta como receita nem como despesa."}</p>
    <div class="acoes"><button class="botao principal">Salvar</button></div></form>`);
  const f = dialogo.querySelector("form");
  f.addEventListener("input", () => { f.valor.setCustomValidity(""); f.para?.setCustomValidity(""); });
  f.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const valor = lerValor(f.valor.value);
    if (!valor) { f.valor.setCustomValidity("Digite um valor maior que zero, como 25,90."); return f.valor.reportValidity(); }
    if (f.para && f.para.value === f.de.value) { f.para.setCustomValidity("Escolha uma conta diferente."); return f.para.reportValidity(); }
    executar(ev.submitter, async () => {
      await ok(sb.from("transferencias").insert({ data: f.data.value, valor, de_conta_id: f.de.value || null, para_conta_id: pagar ? pagar.cartao.id : f.para.value, fatura_mes: pagar ? `${pagar.mes}-01` : null }));
      await recarregar();
    }).then((deu) => { if (deu) { dialogo.close(); avisar(pagar ? "Pagamento registrado." : "Transferência salva."); } });
  });
}
async function excluirItem(tabela, item) {
  const cat = tabela === "categorias", usos = E.lancamentos.filter((l) => (cat ? l.categoria_id : l.conta_id) === item.id).length;
  const r = await confirmar(`Excluir ${item.nome}?`, (usos ? `${usos === 1 ? "1 lançamento continua salvo, mas fica" : `${usos} lançamentos continuam salvos, mas ficam`} ${cat ? "sem categoria" : "sem conta e fora das faturas"}.` : "Nenhum lançamento usa este item.") + (cat && E.orcamentos.some((o) => o.categoria_id === item.id) ? " O orçamento desta categoria é apagado, inclusive o dos meses passados." : ""), [["sim", "Excluir"]]);
  if (r) await executar(null, async () => { await ok(sb.from(tabela).delete().eq("id", item.id)); await recarregar(); });
}
async function criarCategoria(tipo, nome) {
  if (!nome) throw new Error("dê um nome para a categoria.");
  const igual = E.categorias.find((c) => c.tipo === tipo && mesmoNome(c.nome, nome));
  if (igual) return igual.id;
  const nova = await ok(sb.from("categorias").insert({ tipo, nome }).select().single());
  E.categorias = [...E.categorias, nova].sort(porNome);
  return nova.id;
}
async function excluir(l) {
  const futuras = l.grupo_id && l.parcela < l.parcelas;
  const r = await confirmar("Excluir lançamento?", `${l.descricao || nomeCategoria(l.categoria_id)}, ${R(l.valor)}. Não dá para desfazer.`,
    futuras ? [["um", "Só este"], ["futuras", "Este e os próximos"]] : [["um", "Excluir"]]);
  if (!r) return;
  await executar(null, async () => {
    const q = sb.from("lancamentos").delete();
    await ok(r === "um" ? q.eq("id", l.id) : q.eq("grupo_id", l.grupo_id).gte("parcela", l.parcela));
    await recarregar();
    avisar("Excluído.");
  });
}

/* ---------- Importar e exportar ---------- */
async function importar(url, token) {
  const ler = async (aba) => {
    const u = new URL(url);
    u.searchParams.set("aba", aba); u.searchParams.set("token", token);
    const resposta = await fetch(u);
    const dados = await resposta.json().catch(() => null);
    if (!Array.isArray(dados)) throw new Error(`a planilha recusou a aba ${aba}. Confira o endereço e o código.`);
    return dados;
  };
  const [d, r] = await Promise.all([ler("DESPESAS"), ler("RECEITAS")]);
  const cd = converterPlanilha(d, "despesa"), cr = converterPlanilha(r, "receita"), itens = [...cd.itens, ...cr.itens];
  if (!itens.length) throw new Error("não achei nenhum lançamento na planilha.");

  // Nomes que só mudam em maiúsculas ou espaços são o mesmo item.
  const faltam = (lista, tem) => lista.filter((x, i) => !tem.some((y) => y.tipo === x.tipo && mesmoNome(y.nome, x.nome)) && lista.findIndex((y) => y.tipo === x.tipo && mesmoNome(y.nome, x.nome)) === i);
  const cats = faltam(itens.map((i) => ({ tipo: i.tipo, nome: i.categoria })), E.categorias);
  const contas = faltam(itens.filter((i) => i.conta).map((i) => ({ nome: i.conta })), E.contas.map((c) => ({ nome: c.nome })));
  if (cats.length) await ok(sb.from("categorias").insert(cats));
  if (contas.length) await ok(sb.from("contas").insert(contas));
  await carregar();
  const linhas = itens.map((i) => {
    const c = i.conta ? E.contas.find((x) => mesmoNome(x.nome, i.conta)) : null;
    const l = { tipo: i.tipo, data: i.data, valor: i.valor, descricao: i.descricao, categoria_id: E.categorias.find((x) => x.tipo === i.tipo && mesmoNome(x.nome, i.categoria)).id, conta_id: c?.id ?? null, chave_importacao: i.chave, fatura_mes: null };
    return c?.tipo === "cartao" ? marcarFaturas(c, [l])[0] : l;
  });
  let novas = 0;
  await emLotes(linhas, async (parte) => {
    novas += (await ok(sb.from("lancamentos").upsert(parte, { onConflict: "user_id,chave_importacao", ignoreDuplicates: true }).select("id"))).length;
  });
  return { novas, repetidas: linhas.length - novas, itens, ignoradas: { DESPESAS: cd.ignoradas, RECEITAS: cr.ignoradas } };
}
function mostrarConferencia(r) {
  const meses = [...new Set(r.itens.map((i) => i.data.slice(0, 7)))].sort(), fora = Object.entries(r.ignoradas).filter(([, n]) => n.length);
  abrirDialogo(`<div class="corpo"><header><h2 id="dialogo-titulo">Importação concluída</h2><button class="icone" data-fechar aria-label="Fechar">${svg("fechar")}</button></header>
    <p>${r.novas === 1 ? "1 lançamento novo" : `${r.novas} lançamentos novos`}${r.repetidas ? `. ${r.repetidas} já estavam aqui` : ""}.</p>
    ${fora.map(([aba, n]) => `<p class="alerta">Aba ${aba}: ${n.length === 1 ? "a linha" : "as linhas"} ${n.slice(0, 20).join(", ")}${n.length > 20 ? ` e mais ${n.length - 20}` : ""} não ${n.length === 1 ? "entrou" : "entraram"}, por falta de data ou valor válido.</p>`).join("")}
    <p class="fraco">Compare com o total de cada mês na planilha:</p>
    <table><thead><tr><th>Mês</th><th>Receitas</th><th>Despesas</th></tr></thead><tbody>${meses.map((m) => { const x = resumo(r.itens, m); return `<tr><th scope="row">${MESES[+m.slice(5) - 1].slice(0, 3)} ${m.slice(0, 4)}</th><td>${R(x.entrou)}</td><td>${R(x.saiu)}</td></tr>`; }).join("")}</tbody></table>
    <div class="acoes"><button class="botao principal" data-fechar>Fechar</button></div></div>`);
}
function baixar(conteudo, nome, tipo) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function baixarBackup() {
  await carregar();
  const { categorias, contas, lancamentos, transferencias, rendimentos, orcamentos } = E;
  baixar(JSON.stringify({ formato: "financeiro", versao: 1, criado_em: new Date().toISOString(), categorias, contas, lancamentos, transferencias, rendimentos, orcamentos }), `financeiro-backup-${hoje()}.json`, "application/json");
  avisar(`Backup com ${lancamentos.length} lançamentos. Guarde fora deste aparelho.`);
}
async function restaurarBackup(arquivo) {
  let copia;
  try { copia = JSON.parse(await arquivo.text()); } catch { throw new Error("este arquivo não é um backup do Financeiro."); }
  await carregar();
  // Identificador derivado do original e do usuário: restaurar de novo não duplica.
  const novos = new Map();
  for (const t of ["categorias", "contas", "lancamentos", "transferencias", "rendimentos", "orcamentos"]) for (const x of copia?.[t] ?? []) {
    const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${E.usuario.id}:${x.id}`)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    novos.set(x.id, `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`);
  }
  const { inserir, atualizar } = planejarRestauracao(copia, E, (id) => novos.get(id));
  const r = await confirmar("Restaurar este backup?", `Entram ${inserir.lancamentos.length} lançamentos e ${inserir.transferencias.length} transferências que não estão aqui. Nada é apagado.`, [["sim", "Restaurar"]]);
  if (!r) return;
  for (const t of ["categorias", "contas"]) for (const { id, ...campos } of atualizar[t]) await ok(sb.from(t).update(campos).eq("id", id));
  for (const t of ["categorias", "contas", "lancamentos", "transferencias", "rendimentos", "orcamentos"]) await emLotes(inserir[t], (parte) => ok(sb.from(t).insert(parte)));
  await recarregar();
  avisar("Backup restaurado.");
}
function exportar() {
  // Aspas em tudo; apóstrofo evita que o Excel execute texto como fórmula.
  const cel = (v) => /^-?\d+,\d\d$/.test(v) ? `"${v}"` : `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const linhas = [["Data", "Tipo", "Valor", "Descrição", "Categoria", "Conta", "Fatura"], ...E.lancamentos.map((l) => [l.data.split("-").reverse().join("/"), l.tipo, editavel(l.valor), l.descricao, nomeCategoria(l.categoria_id), nomeConta(l.conta_id), l.fatura_mes ? l.fatura_mes.slice(0, 7).split("-").reverse().join("/") : ""])];
  baixar("\ufeff" + linhas.map((l) => l.map(cel).join(";")).join("\r\n"), `financeiro-${hoje()}.csv`, "text/csv");
}

/* ---------- Eventos ---------- */
app.addEventListener("click", async (ev) => {
  const el = ev.target.closest("[data-acao]");
  if (!el) return;
  const { acao, id } = el.dataset;
  if (acao === "novo") formulario();
  if (acao === "ver-gastos") { E.mes = hoje().slice(0, 7); E.filtro = { busca: "", tipo: "despesa", categoria: id }; location.hash = "lancamentos"; }
  if (acao === "ver-resumo") { E.mes = id; if (rota() === "mes") { desenhar(); scrollTo(0, 0); } else location.hash = "mes"; }
  if (acao === "dispensar") dispensar(el.dataset.chave);
  if (acao === "confirmar-conta") formularioConfirmar(E.lancamentos.find((l) => l.id === id));
  if (acao === "redefinir-alertas") { localStorage.removeItem("financeiro.dispensados"); desenhar(); }
  if (acao === "lancar-repetido" || acao === "prever-repetido") {
    const x = repetidos().find((y) => y.chave === id), { descricao, categoria_id, conta_id } = x.ultimo;
    formulario(null, null, { descricao, categoria_id, conta_id, valor: x.valor, data: x.proxima, repete: acao === "prever-repetido" ? 6 : null });
  }
  if (acao === "editar-orcamento") formularioOrcamento();
  if (acao === "prever-mes") E.mes = el.dataset.mes;
  if (acao === "prever" || acao === "prever-mes") {
    const amanha = isoLocal(new Date(Date.now() + 864e5));
    formulario(null, amanha.startsWith(E.mes) || E.mes > amanha.slice(0, 7) ? (amanha.startsWith(E.mes) ? amanha : `${E.mes}-01`) : hoje());
  }
  if (acao === "editar") formulario(E.lancamentos.find((l) => l.id === id));
  if (acao === "periodo") { E.mes = somarMesAno(E.mes, +el.dataset.n * (rota() === "ano" ? 12 : 1)); E.dia = null; desenhar(); app.querySelector(`[data-acao=periodo][data-n="${el.dataset.n}"]`)?.focus(); }
  if (acao === "hoje") { E.mes = hoje().slice(0, 7); E.dia = null; desenhar(); }
  if (acao === "dia") { E.dia = +el.dataset.dia; const y = scrollY; desenhar(); scrollTo(0, y); app.querySelector(`[data-dia="${E.dia}"]`)?.focus({ preventScroll: true }); }
  if (acao === "ir-mes") { E.mes = el.dataset.mes; E.dia = null; }
  if (acao === "ver-categoria") E.filtro = { busca: "", tipo: "despesa", categoria: id };
  if (acao === "limpar") { E.filtro = { busca: "", tipo: "", categoria: "" }; desenhar(); }
  if (acao === "ver-evolucao") { E.relatorio = id; desenhar(); document.getElementById("g-evolucao").scrollIntoView({ block: "center" }); document.getElementById("rel-categoria").focus({ preventScroll: true }); }
  if (acao === "exportar") exportar();
  if (acao === "sair") executar(el, () => ok(sb.auth.signOut({ scope: "local" })));
  if (acao === "apagar-categoria") excluirItem("categorias", E.categorias.find((c) => c.id === id));
  if (acao === "nova-conta") formularioConta(null, el.dataset.tipo);
  if (acao === "editar-conta") formularioConta(conta(id), "conta", el.dataset.foco);
  if (acao === "transferir") formularioTransferencia(null, el.dataset.modo, id);
  if (acao === "atualizar-saldo") formularioRendimento(id);
  if (acao === "pagar") { const c = conta(partes()[1]); formularioTransferencia({ cartao: c, ...fatura(c, partes()[2] ?? faturaDe(c, hoje()), E.lancamentos, E.transferencias, hoje()) }); }
  if (acao === "apagar-transferencia") {
    const t = E.transferencias.find((x) => x.id === id);
    if (await confirmar(t.fatura_mes ? "Excluir pagamento?" : "Excluir transferência?", `${R(t.valor)}, em ${dataCurta(t.data)}. O saldo das contas é refeito.`, [["sim", "Excluir"]]))
      await executar(null, async () => { await ok(sb.from("transferencias").delete().eq("id", id)); await recarregar(); });
  }
  if (acao === "apagar-rendimento") {
    const x = E.rendimentos.find((y) => y.id === id);
    if (await confirmar("Excluir rendimento?", `${R(x.valor)}, em ${dataCurta(x.data)}. O saldo da caixinha é refeito.`, [["sim", "Excluir"]]))
      await executar(null, async () => { await ok(sb.from("rendimentos").delete().eq("id", id)); await recarregar(); });
  }
  if (acao === "backup") executar(el, baixarBackup);
  if (acao === "restaurar") document.getElementById("arquivo-backup").click();
});
for (const evento of ["pointerover", "focusin", "click"]) app.addEventListener(evento, (ev) => {
  const el = ev.target.closest?.("[data-leitura]");
  if (el) el.closest(".grafico").querySelector(".leitura").textContent = el.dataset.leitura;
});
app.addEventListener("change", async (ev) => {
  if (ev.target.name === "tema") {
    if (ev.target.value) { document.documentElement.dataset.tema = ev.target.value; localStorage.setItem("financeiro.tema", ev.target.value); }
    else { delete document.documentElement.dataset.tema; localStorage.removeItem("financeiro.tema"); }
    return;
  }
  if (ev.target.id === "arquivo-backup") {
    const arquivo = ev.target.files[0];
    ev.target.value = "";
    if (arquivo) executar(null, () => restaurarBackup(arquivo));
    return;
  }
  if (ev.target.id === "rel-categoria") {
    E.relatorio = ev.target.value;
    const y = scrollY;
    desenhar(); scrollTo(0, y); document.getElementById("rel-categoria").focus({ preventScroll: true });
    return;
  }
  const { muda, id } = ev.target.dataset;
  if (!muda) return;
  const texto = ev.target.value.trim(), item = E.categorias.find((c) => c.id === id);
  if (!texto) { ev.target.value = item.nome; return; }
  const deu = await executar(null, async () => { Object.assign(item, await ok(sb.from("categorias").update({ nome: texto }).eq("id", id).select().single())); });
  ev.target.value = item.nome;
  if (deu) avisar("Salvo.");
});
app.addEventListener("submit", (ev) => {
  const f = ev.target, alvo = f.dataset.novo;
  if (alvo) {
    ev.preventDefault();
    const nome = f.nome.value.trim();
    if (nome) executar(ev.submitter, async () => {
      await criarCategoria(alvo, nome);
      await recarregar();
    });
  }
  if (f.id === "importar") {
    ev.preventDefault();
    ev.submitter.textContent = "Importando…";
    executar(ev.submitter, async () => {
      const r = await importar(f.url.value, f.token.value);
      await recarregar();
      mostrarConferencia(r);
    }).then(() => { ev.submitter.textContent = "Importar"; });
  }
});
addEventListener("hashchange", () => { desenhar(); scrollTo(0, 0); });

// Ao voltar para o app, busca o que foi lançado em outro aparelho.
let ultimaBusca = 0;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !E.usuario || dialogo.open || rota() === "ajustes" || Date.now() - ultimaBusca < 30000) return;
  ultimaBusca = Date.now();
  carregar().then(() => { if (!dialogo.open && document.activeElement?.tagName !== "INPUT") desenhar(); }).catch(() => {});
});

/* ---------- Início ---------- */
let recuperando = false;
async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  if (recuperando) return telaEntrada("nova");
  if (!session) { E.usuario = null; return telaEntrada(); }
  if (E.usuario?.id === session.user.id) return;
  E.usuario = session.user;
  app.innerHTML = '<p class="carregando" role="status">Carregando seus lançamentos…</p>';
  try { await carregar(); ultimaBusca = Date.now(); desenhar(); }
  catch (e) {
    console.error(e);
    E.usuario = null;
    app.innerHTML = `<div class="carregando"><p>${esc(explicar(e))}</p><p><button class="botao">Tentar de novo</button></p></div>`;
    app.querySelector("button").onclick = iniciar;
  }
}
sb.auth.onAuthStateChange((evento) => {
  if (evento === "PASSWORD_RECOVERY") recuperando = true;
  if (evento === "SIGNED_OUT") Object.assign(E, { usuario: null, lancamentos: [], categorias: [], contas: [], transferencias: [], rendimentos: [] });
  // O cliente ainda segura a trava da sessão aqui; adiar evita bloqueio.
  if (["PASSWORD_RECOVERY", "SIGNED_IN", "SIGNED_OUT"].includes(evento)) setTimeout(iniciar, 0);
});
iniciar();
