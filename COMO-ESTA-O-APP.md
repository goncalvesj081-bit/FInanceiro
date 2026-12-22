# Como está o app Financeiro

Situação em 22/12/2026.

- **Endereço:** https://goncalvesj081-bit.github.io/FInanceiro/
- **Onde ficam os dados:** Supabase, projeto `Financeiro`, organização `BNF_ia`, região São Paulo
- **Onde fica o código:** este repositório. O que entra na `main` é publicado pelo GitHub Pages.

## O que dá para fazer

### Entrar
- Criar conta com e-mail e senha, entrar, sair e recuperar a senha.
- Cada pessoa só vê e altera os próprios dados.

### Mês
- Quanto sobra no mês e quanto dá para gastar por dia até o fim dele.
- Comparação com o mês anterior, até o mesmo dia.
- Gráfico de gasto por dia. Tocar num dia mostra os lançamentos dele.
- Gastos por categoria, com aviso quando passa do limite.

### Lançamentos
- Lista do mês separada por dia, com busca e filtros por tipo e categoria.
- Lançar, editar e excluir despesas e receitas.
- Parcelar uma compra ou repetir um valor todo mês, de 2 a 60 meses.
- Excluir só uma parcela, ou ela e as próximas.
- Ao repetir uma descrição já usada, o app sugere a mesma categoria.

### Ano
- Quanto entrou, saiu e sobrou em cada mês e no total.
- Gastos do ano por categoria.

### Ajustes
- Categorias, com limite mensal opcional nas de despesa.
- Contas e cartões.
- Importar a planilha antiga do Google. Repetir a importação não duplica.
- Tema claro, escuro ou automático.
- Baixar tudo em CSV.

## Como funciona

- O app é feito em HTML, CSS e JavaScript, sem etapa de build.
- O banco tem três tabelas:

| Tabela | O que guarda |
| --- | --- |
| `lancamentos` | Despesas e receitas: data, valor, descrição, categoria, conta e parcela |
| `categorias` | Nome, tipo e limite mensal |
| `contas` | Contas e cartões |

- Excluir uma categoria ou conta não apaga os lançamentos. Eles só ficam sem categoria ou sem conta.
- Os lançamentos novos vão só para o Supabase. A planilha do Google não é mais atualizada.

A lista de arquivos e as instruções para mexer no código estão no [README](README.md).

## O que já foi testado

- Cadastro de lançamentos, parcelas, edição, exclusão, busca, limites, importação e CSV, com uma imitação do Supabase e da planilha.
- Telas no celular e no computador, nos temas claro e escuro.
- Proteção entre usuários, no banco de verdade.

## O que falta confirmar no uso real

- [ ] Site URL preenchido no Supabase
- [x] Criar a conta e confirmar pelo e-mail
- [ ] Recuperar a senha
- [ ] Importar a planilha e comparar o total de um mês

## O que ainda não tem

- Uso sem internet
- Gravação na planilha do Google junto com o Supabase
- Fatura de cartão, com data de fechamento e vencimento
- Repetição sem data para acabar
- Editar várias parcelas de uma vez
