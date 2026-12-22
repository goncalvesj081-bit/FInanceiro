# Financeiro

App pessoal de despesas e receitas. HTML, CSS e JavaScript sem etapa de build, publicado pelo GitHub Pages, com dados e login no Supabase.

| Arquivo | Conteúdo |
| --- | --- |
| `index.html`, `app.css`, `app.js` | Página, estilo e aplicação |
| `calculos.js` | Regras financeiras: resumos, saldo, faturas, parcelas, importação e backup (funções puras) |
| `tema.js` | Aplica o tema claro ou escuro antes da primeira pintura |
| `supabase/migrations/` | Estrutura do banco |
| `testes/` | Testes das regras, das telas e do banco |
| `vendor/` | Biblioteca do Supabase, versão fixa |

A chave em `app.js` é a pública. O acesso aos dados é controlado por RLS: cada usuário só lê e altera as próprias linhas.

Para rodar localmente: `python3 -m http.server` e abra `http://localhost:8000`.

No painel do Supabase, em Authentication > URL Configuration, o Site URL precisa ser o endereço publicado. Os links de confirmação e de troca de senha levam para ele.

Ao mudar `app.js`, `app.css`, `tema.js` ou `calculos.js`, aumente o número em `?v=` no `index.html` e no `import` de `app.js`. O GitHub Pages deixa os arquivos em cache por 10 minutos, e sem isso o navegador pode misturar a página antiga com o código novo.

## Testes

- `npm test`: regras financeiras. Só precisa do Node.
- `npm run test:telas`: o app num navegador, com uma imitação do Supabase. Precisa do Playwright instalado no sistema.
- `testes/banco.sql`: regras e isolamento no banco. Rode no editor SQL do Supabase; ele desfaz tudo no final.

## Regras que não podem quebrar

- Pagamento de fatura e transferência ficam em `transferencias`, nunca em `lancamentos`. É isso que impede contar a despesa duas vezes.
- O total da fatura é sempre calculado, nunca gravado. Só o mês da fatura (`fatura_mes`) fica na compra.
- Estorno é despesa com valor negativo.
- Toda conta de dinheiro fica em `calculos.js`, com teste.
