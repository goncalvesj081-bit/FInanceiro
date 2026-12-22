# Financeiro

App pessoal de despesas e receitas. HTML, CSS e JavaScript sem etapa de build, publicado pelo GitHub Pages, com dados e login no Supabase.

| Arquivo | Conteúdo |
| --- | --- |
| `index.html`, `app.css`, `app.js` | Página, estilo e aplicação |
| `calculos.js` | Datas, dinheiro e conversão da planilha (funções puras) |
| `tema.js` | Aplica o tema claro ou escuro antes da primeira pintura |
| `supabase/migrations/` | Estrutura do banco |
| `vendor/` | Biblioteca do Supabase, versão fixa |

A chave em `app.js` é a pública. O acesso aos dados é controlado por RLS: cada usuário só lê e altera as próprias linhas.

Para rodar localmente: `python3 -m http.server` e abra `http://localhost:8000`.

No painel do Supabase, em Authentication > URL Configuration, o Site URL precisa ser o endereço publicado. Os links de confirmação e de troca de senha levam para ele.

Ao mudar `app.js`, `app.css`, `tema.js` ou `calculos.js`, aumente o número em `?v=` no `index.html` e no `import` de `app.js`. O GitHub Pages deixa os arquivos em cache por 10 minutos, e sem isso o navegador pode misturar a página antiga com o código novo.
