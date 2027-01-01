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
- Gastos por categoria, com aviso quando passa do planejado.

### Orçamento
- Total para gastar no mês, valores por categoria, ou os dois. Só com categorias, o plano é a soma delas.
- Vale só no mês escolhido ou dele em diante. Mudar um mês não altera os anteriores.
- Mostra o que já foi gasto, o que está por vir e quanto ainda dá para usar, no mês e por dia.
- Gastos lançados com data futura, como contas e parcelas, já ficam reservados.
- Sugere valores pela média dos últimos 3 meses com gastos.
- Parcelas de compras anteriores ao app não entram no orçamento. A tela avisa quando existem.

### Alertas
- Categoria acima do normal, comparada com a média dos 3 meses anteriores até a mesma altura do mês.
- Categoria perto do limite do orçamento.
- Gastos que se repetem todo mês: lista, aviso de aumento de preço e de cobrança que não apareceu. Dá para prever os próximos meses a partir deles.
- Resumo de cada mês fechado, com o que mais pesou e o que mudou.
- São sugestões: nada é lançado nem alterado sozinho. O cálculo é feito no aparelho, e nenhum dado sai para outro serviço.
- Alerta dispensado some só no aparelho em que foi dispensado.

### Projeção de saldo
- Quanto deve ter na conta no fim deste mês e dos próximos 5, partindo do saldo de hoje.
- Considera receitas e despesas lançadas com data futura, faturas no vencimento, transferências e caixinhas.
- Mostra de onde veio cada valor, o que já está definido e o que é estimado.
- Avisa em que dia pode faltar dinheiro.
- Mostra também como ficaria gastando o que resta do orçamento.

### Lançamentos
- Lista do mês separada por dia, com busca e filtros por tipo e categoria.
- Lançar, editar e excluir despesas, receitas e estornos.
- Parcelar uma compra ou repetir um valor todo mês, de 2 a 60 meses.
- Conta que se repete pode ficar com **Confirmar no dia**: quando a data chega, a tela Mês pergunta de qual conta ou cartão saiu, e dá para corrigir o valor e o dia.
- Excluir só uma parcela, ou ela e as próximas.
- Ao repetir uma descrição já usada, o app sugere a mesma categoria.

### Contas, cartões e faturas
- Saldo de cada conta e o total disponível hoje, a partir do saldo de hoje que você informa. Dá para corrigir a qualquer momento, sem escolher data.
- Caixinhas separadas do dinheiro da conta, com guardar e resgatar. Nada disso conta como despesa.
- Atualização do saldo da caixinha, com histórico de quanto rendeu em cada período. O rendimento não entra nas receitas do mês.
- Meta por caixinha, com valor e prazo opcional: quanto falta, quanto guardar por mês, em que mês chega no ritmo atual e a evolução ao longo do tempo.
- Cartão com dia de fechamento, dia de vencimento e limite.
- Fatura atual, limite usado e parcelas de compras anteriores ao app, copiados do banco.
- Cada compra no cartão entra na fatura certa, e dá para mover para outra.
- Compra no dia do fechamento vai para a próxima fatura.
- Parcelas entram em faturas seguidas.
- Pagamento total ou parcial da fatura, sem contar como despesa.
- Limite disponível, já descontando parcelas futuras.
- Transferência entre contas.
- Aviso na tela do mês quando uma fatura está fechada, vencida ou vence em até 7 dias.

### Relatórios
- Situação de hoje: dinheiro na conta, faturas em aberto, parcelas a vencer e orçamento usado.
- Gráfico do saldo na conta, dos últimos meses e o previsto para os próximos.
- Quanto já está comprometido em cada mês à frente.
- Quanto entrou, saiu e sobrou em cada mês do ano e no total, com média e comparação com o ano anterior.
- Gastos ao longo do ano, de todas as categorias ou de uma só.
- Gastos do ano por categoria.

### Ajustes
- Categorias de despesa e de receita.
- Importar a planilha antiga do Google. Repetir a importação não duplica, e no fim aparece o total de cada mês para conferir.
- Tema claro, escuro ou automático.
- Baixar um backup completo e restaurar.
- Baixar tudo em CSV.

## Como funciona

- O app é feito em HTML, CSS e JavaScript, sem etapa de build.
- O banco tem seis tabelas:

| Tabela | O que guarda |
| --- | --- |
| `lancamentos` | Despesas e receitas: data, valor, descrição, categoria, conta, parcela e fatura |
| `categorias` | Nome e tipo |
| `contas` | Contas, cartões e caixinhas, com saldo inicial, limite, fechamento, vencimento e meta |
| `transferencias` | Transferências entre contas e pagamentos de fatura |
| `rendimentos` | Quanto cada caixinha rendeu entre uma atualização e outra |
| `orcamentos` | Quanto se planeja gastar, no total ou por categoria. Vale do mês em diante, até o próximo valor |

- Excluir uma categoria apaga o orçamento dela.
- Excluir uma categoria ou conta não apaga os lançamentos. Eles só ficam sem categoria ou sem conta.
- Uma conta com transferências ou pagamentos não pode ser excluída enquanto eles existirem.
- O plano gratuito do Supabase não faz backup diário e pausa o projeto após cerca de 7 dias com pouco uso.
- Os lançamentos novos vão só para o Supabase. A planilha do Google não é mais atualizada.

A lista de arquivos e as instruções para mexer no código estão no [README](README.md).

## O que já foi testado

- Cadastro de lançamentos, parcelas, edição, exclusão, busca, orçamento, projeção, relatórios, metas, alertas, importação, CSV, backup, cartões, faturas e pagamentos, com uma imitação do Supabase e da planilha.
- Telas no celular e no computador, nos temas claro e escuro.
- Proteção entre usuários, no banco de verdade.

## O que falta confirmar no uso real

- [ ] Site URL preenchido no Supabase
- [x] Criar a conta e confirmar pelo e-mail
- [ ] Recuperar a senha
- [ ] Importar a planilha e comparar o total dos meses
- [ ] Acompanhar uma fatura real, do fechamento ao pagamento

## O que ainda não tem

- Uso sem internet
- Gravação na planilha do Google junto com o Supabase
- Perguntas em linguagem natural sobre os dados
- Juros, multa ou crédito passados automaticamente de uma fatura para outra
- Repetição sem data para acabar
- Editar várias parcelas de uma vez
