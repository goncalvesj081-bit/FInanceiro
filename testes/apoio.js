// Abre o app num navegador com uma imitação em memória do Supabase e da planilha.
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const { chromium } = createRequire("/")("playwright");
const raiz = path.resolve(import.meta.dirname, "..");
const TIPOS = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".woff2": "font/woff2", ".png": "image/png", ".webmanifest": "application/json" };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

export async function abrir({ planilha = {}, hoje = "2026-12-22T15:00:00-03:00", fotos = process.env.FOTOS } = {}) {
  const servidor = http.createServer((req, res) => {
    let f = path.join(raiz, req.url.split("?")[0]);
    if (f.endsWith("/")) f += "index.html";
    if (!fs.existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TIPOS[path.extname(f)] ?? "text/plain" }).end(fs.readFileSync(f));
  });
  await new Promise((r) => servidor.listen(0, r));
  const url = `http://localhost:${servidor.address().port}/`;
  const navegador = await chromium.launch();
  const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: "pt-BR", timezoneId: "America/Sao_Paulo", reducedMotion: "reduce" });
  const banco = { categorias: [], contas: [], lancamentos: [], transferencias: [], rendimentos: [], orcamentos: [] };
  const PADRAO = { contas: { tipo: "conta", saldo_inicial: 0, limite: null, dia_fechamento: null, dia_vencimento: null, acompanhar_desde: null, faturas_iniciais: {}, meta_valor: null, meta_prazo: null }, categorias: { limite_mensal: null } };
  const user = { id: "u1", email: "teste@exemplo.com", aud: "authenticated", role: "authenticated" };

  await contexto.route("https://*.supabase.co/**", (rota) => {
    const q = rota.request(), u = new URL(q.url()), m = q.method(), P = u.searchParams;
    const json = (status, corpo) => rota.fulfill({ status, headers: CORS, contentType: "application/json", body: JSON.stringify(corpo) });
    if (m === "OPTIONS") return json(200, {});
    if (u.pathname.includes("/auth/")) {
      if (!u.pathname.endsWith("token")) return json(200, u.pathname.endsWith("signup") ? user : {});
      if (q.postDataJSON().password !== "certa123") return json(400, { code: "invalid_credentials", message: "Invalid login credentials" });
      const jwt = `${[{ alg: "HS256" }, { sub: "u1", exp: 4e9 }].map((x) => Buffer.from(JSON.stringify(x)).toString("base64url")).join(".")}.x`;
      return json(200, { access_token: jwt, refresh_token: "r", token_type: "bearer", expires_in: 3e8, user });
    }
    const t = u.pathname.split("/").pop(), um = (q.headers().accept ?? "").includes("vnd.pgrst.object");
    const bate = (l) => [...P].every(([k, v]) => {
      if (v.startsWith("eq.")) return String(l[k]) === v.slice(3);
      if (v.startsWith("gte.")) return l[k] >= +v.slice(4);
      if (v.startsWith("in.")) return v.slice(4, -1).replaceAll('"', "").split(",").includes(l[k]);
      return true;
    });
    if (m === "GET") {
      const ls = banco[t].filter(bate).sort((a, b) => (b.data ?? b.mes ?? "").localeCompare(a.data ?? a.mes ?? "")), i = +(P.get("offset") ?? 0);
      return json(200, ls.slice(i, i + +(P.get("limit") ?? 1e9)));
    }
    if (m === "POST") {
      const conflito = P.get("on_conflict")?.split(",").filter((k) => k !== "user_id"), novos = [];
      for (const l of [q.postDataJSON()].flat()) {
        const igual = conflito && banco[t].find((x) => conflito.every((k) => x[k] === l[k]));
        if (igual) { if ((q.headers().prefer ?? "").includes("merge-duplicates")) Object.assign(igual, l); continue; }
        if (l.nome && banco[t].some((x) => x.tipo === (l.tipo ?? x.tipo) && x.nome.trim().toLowerCase() === l.nome.trim().toLowerCase())) return json(409, { code: "23505", message: "duplicate key" });
        const n = { id: crypto.randomUUID(), ...PADRAO[t], ...l };
        banco[t].push(n); novos.push(n);
      }
      return json(201, um ? novos[0] : novos);
    }
    const alvo = banco[t].filter(bate);
    if (m === "PATCH") { alvo.forEach((x) => Object.assign(x, q.postDataJSON())); return json(200, um ? alvo[0] : alvo); }
    if (t === "contas" && banco.transferencias.some((x) => alvo.some((c) => [x.de_conta_id, x.para_conta_id].includes(c.id)))) return json(409, { code: "23503", message: 'violates foreign key constraint on table "transferencias"' });
    banco[t] = banco[t].filter((l) => !alvo.includes(l));
    return json(200, []);
  });
  await contexto.route("https://script.google.com/**", (rota) => {
    const P = new URL(rota.request().url()).searchParams;
    rota.fulfill({ headers: CORS, contentType: "application/json", body: JSON.stringify(P.get("token") === "tk" ? planilha[P.get("aba")] : { erro: "token" }) });
  });

  const p = await contexto.newPage(), erros = [];
  p.setDefaultTimeout(5000);
  await p.clock.setFixedTime(new Date(hoje));
  p.on("pageerror", (e) => erros.push(e.message));
  p.on("dialog", (d) => { erros.push("código da planilha executado"); d.dismiss(); });
  let falhas = 0;
  const conferir = (nome, valor) => { if (!valor) falhas++; console.log(valor ? "ok   " : "FALHA", nome); };
  const ir = async (r) => { await p.goto(`${url}#${r}`); await p.waitForTimeout(80); };
  return {
    p, banco, conferir, ir, url,
    aviso: () => p.locator("#aviso").textContent(),
    numero: async (sel) => Number((await p.locator(sel).first().textContent()).replace("−", "-").replace(/[^\d,-]/g, "").replace(",", ".")),
    foto: (nome, inteira = true) => fotos ? p.screenshot({ path: path.join(fotos, `${nome}.png`), fullPage: inteira }) : null,
    larguras: async (rotas) => {
      for (const width of [390, 320]) {
        await p.setViewportSize({ width, height: 700 });
        for (const r of rotas) { await ir(r); conferir(`${r.split("/")[0]} cabe em ${width}px`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
      }
      await p.setViewportSize({ width: 390, height: 844 });
    },
    entrar: async () => { await p.goto(url); await p.fill("[name=email]", "teste@exemplo.com"); await p.fill("[name=senha]", "certa123"); await p.click("form button"); await p.waitForSelector(".quadro"); },
    fim: async () => { conferir(`sem erros na página ${erros.join("; ")}`, !erros.length); await navegador.close(); servidor.close(); process.exitCode = falhas ? 1 : 0; },
  };
}
