# Auditoria para a versão 2.0

Etapa 0 do Plano de Evolução 2.0. Data: 22/12/2026. Este texto descreve o app **antes** das mudanças.

> **Atualização de 22/12/2026:** os passos 1 a 3 e 5 a 8 da seção 6 foram feitos, com as regras recomendadas. Falta o passo 4, importar a planilha, e conferir uma fatura num mês real. A situação atual está em [COMO-ESTA-O-APP.md](COMO-ESTA-O-APP.md).

## Resumo

A base serve para a versão 2.0 e não precisa ser reconstruída. Mas quatro pontos devem ser resolvidos **antes de importar a planilha e de criar os cartões**:

1. **Estornos da planilha ficam de fora.** A importação ignora valores negativos, então o total de um mês pode não bater.
2. **O app não sabe quanto você tem.** "Sobra do mês" é o que entrou menos o que saiu no mês. Não existe saldo de conta, e sem ele não há como responder "quanto tenho disponível" nem projetar saldo.
3. **Parcela e repetição são gravadas do mesmo jeito.** Depois de salvas, o banco não distingue uma compra em 3x de um aluguel lançado por 3 meses.
4. **Não há backup automático nem testes guardados no projeto.** O plano gratuito do Supabase não inclui backup diário.

O banco ainda não tem nenhum lançamento. É o melhor momento para mudar a estrutura: não há histórico para converter nem para perder.

## 1. Arquitetura atual

```
Navegador (GitHub Pages)
  index.html    página e regras de segurança do navegador
  tema.js       aplica o tema antes de desenhar
  app.js        telas, formulários, acesso ao banco, importação, CSV
  calculos.js   datas, dinheiro, parcelas, conversão da planilha
  app.css       estilo
      |
      v
Supabase
  Auth          e-mail e senha
  Postgres      3 tabelas, com acesso separado por usuário
```

- Ao entrar, o app baixa **todos** os lançamentos e calcula tudo no aparelho. Depois de cada gravação, baixa tudo de novo. É simples e serve para alguns milhares de linhas.
- Parte das contas financeiras está dentro das telas: sobra, valor por dia e comparação com o mês anterior em `telaMes` (`app.js:180`), limites em `blocoCategorias` (`app.js:225`), totais do ano em `telaAno` (`app.js:270`). Se cartões e projeção repetirem esse padrão, as telas podem mostrar resultados diferentes.
- A única dependência é a biblioteca do Supabase, com versão fixa.

| Tela | Função | Usa |
| --- | --- | --- |
| Mês | `telaMes`, `blocoDias`, `blocoCategorias` | lançamentos, categorias |
| Lançamentos | `telaLancamentos`, `listaFiltrada` | as três tabelas |
| Ano | `telaAno` | lançamentos, categorias |
| Ajustes | `telaAjustes`, `importar`, `exportar` | as três tabelas |
| Formulário | `formulario`, `excluir` | as três tabelas |

## 2. Tabelas e relacionamentos

```
usuário 1 --- N categorias    tipo, nome, limite_mensal
        1 --- N contas        nome
        1 --- N lancamentos   tipo, data, valor, descricao,
                              grupo_id, parcela, parcelas, chave_importacao
                              N --- 0..1 categorias
                              N --- 0..1 contas
```

**O que o banco já garante**
- Cada usuário só lê e altera as próprias linhas.
- Um lançamento não pode usar categoria ou conta de outro usuário.
- O valor é sempre maior que zero e tem duas casas decimais.
- A mesma linha da planilha não entra duas vezes.
- Excluir categoria ou conta mantém os lançamentos.

**O que o banco ainda aceita, e não deveria** (testado e desfeito)
- Receita em categoria de despesa.
- Contas `Nubank` e `nubank ` como se fossem duas.
- Parcela "5 de 3", sem grupo.
- Data no ano 0202, um erro de digitação comum.

O app evita o primeiro caso no formulário. Os outros dependem de atenção de quem digita.

## 3. Regras atuais

**Lançamentos**
- A despesa conta no mês da data dela. Lançamentos com data futura já entram no resultado do mês.
- A receita nunca guarda a conta em que caiu (`app.js:392`).
- O limite de uma categoria vale para todos os meses. Mudar o limite hoje muda também a leitura dos meses passados.

**Parcelas**
- 100,00 em 3x vira três lançamentos: 33,34, 33,33 e 33,33, um por mês, a partir da data informada. Os centavos que sobram vão para as primeiras.
- Dia 31 cai no último dia do mês quando ele é mais curto, e volta ao 31 no seguinte.

**Repetições**
- O valor inteiro é gravado em cada mês, de 2 a 60 meses. Usa os mesmos campos das parcelas e também aparece como "1 de 12".

**Edição e exclusão**
- Editar altera só aquele lançamento, nunca a série.
- Excluir permite escolher só um, ou ele e os próximos.

**Importação**
- Cada linha é reconhecida pelo conteúdo: tipo, data, valor, categoria, conta e descrição.
- Se você corrigir uma linha na planilha e importar de novo, ela entra como nova e a antiga continua.
- Se você excluir no app um lançamento importado e importar de novo, ele volta.

## 4. Riscos

| Risco | Efeito | Quando resolver |
| --- | --- | --- |
| Valor negativo da planilha é ignorado; o aviso fala só em "sem data ou valor válido" | Total importado diferente da planilha | Antes de importar |
| Sem backup diário no plano gratuito, e o CSV não serve para restaurar | Perda definitiva em caso de erro | Antes de importar |
| Projeto gratuito é [pausado após cerca de 7 dias com pouco uso](https://supabase.com/docs/guides/platform/free-project-pausing) e pode ser retomado em até 90 dias | O app para de abrir até ser retomado no painel | Saber que existe; o Supabase avisa por e-mail |
| Parcela e repetição iguais no banco | Repetições tratadas como compra parcelada na fatura | Antes de importar ou usar |
| Sem saldo de conta, e receita sem conta | Projeção impossível | Junto com os cartões |
| Pagamento de fatura só poderia ser lançado como despesa | Gasto contado duas vezes | Cartões. Até lá, **não lance o pagamento da fatura** |
| Os testes não estão no repositório | Uma mudança pode quebrar outra sem ninguém notar | Antes dos cartões |
| Contas dentro das telas | Números diferentes entre telas | Antes dos cartões |
| Permissão desnecessária nas tabelas (`TRUNCATE`), que o app não usa | Baixo; é limpeza | Na próxima migração |
| Cadastro aberto a qualquer pessoa | Estranhos podem criar conta, sem ver seus dados | Quando quiser, no painel |

## 5. Proposta de alterações no banco

### Os seis conceitos

| Conceito | Como fica |
| --- | --- |
| Compra | Um ou mais lançamentos de despesa |
| Parcela | Um lançamento, ligado aos outros por `grupo_id` |
| Despesa no orçamento | O lançamento, no mês da data dele, como hoje |
| Fatura | **Não é gravada.** É a soma dos lançamentos do cartão marcados para aquele vencimento |
| Pagamento da fatura | Uma transferência da conta para o cartão |
| Transferência | Tabela própria, fora dos lançamentos |

A proteção contra contagem dupla vem daí: transferências ficam em outra tabela, então nenhuma soma de despesas consegue incluí-las.

**Exemplo.** Compra de R$ 300 em 3x no dia 20/12. O cartão fecha dia 25 e vence dia 5.

| Mês | Despesa no orçamento | Fatura que vence no mês | Sai da conta |
| --- | --- | --- | --- |
| Dezembro | 100 | 0 | 0 |
| Janeiro | 100 | 100 | 100 |
| Fevereiro | 100 | 100 | 100 |
| Março | 0 | 100 | 100 |
| **Total** | **300** | **300** | **300** |

### Migração A: base, antes de importar

- `lancamentos.serie_tipo`: `parcela` ou `repeticao`. Obrigatório quando há grupo, com `parcela` entre 1 e `parcelas`.
- `lancamentos.valor`: aceita negativo só em despesa, para estornos. As somas atuais continuam corretas; os gráficos precisam tratar total negativo.
- A categoria precisa ser do mesmo tipo do lançamento.
- Nomes de conta e categoria únicos sem diferenciar maiúsculas e espaços nas pontas. A importação precisa seguir a mesma regra.
- Data entre 2000 e 2100.
- Remover a permissão que sobra.

### Migração B: cartões e saldo

- `contas.tipo`: `conta` ou `cartao`. Tudo que já existir começa como `conta`.
- `contas.limite`, `dia_fechamento` e `dia_vencimento`, só para cartão.
- `contas.saldo_inicial` e `acompanhar_desde`: o ponto de partida do saldo. No cartão, o que já se devia nessa data.
- `lancamentos.fatura_mes`: mês de vencimento da fatura. É gravado na compra, então mudar o dia de fechamento não mexe no passado, e dá para mover uma compra de fatura.
- `transferencias`: data, valor, conta de origem, conta de destino e, em pagamentos, o mês da fatura. Com a mesma separação por usuário.

Cálculos que saem daí:
- **Saldo da conta** = saldo inicial + receitas − despesas + transferências recebidas − enviadas, desde a data inicial.
- **Limite disponível** = limite − dívida inicial − todas as compras no cartão, com parcelas futuras + pagamentos.
- **Situação da fatura**: aberta ou fechada pela data; paga quando os pagamentos cobrem o total.

As duas migrações só acrescentam ou restringem. Nenhuma apaga lançamentos.

## 6. Plano para cartões e faturas

Cada passo pode ser publicado sozinho.

| Passo | Entrega | Como saber que terminou |
| --- | --- | --- |
| 1 | Testes no repositório; contas saem das telas para `calculos.js` | Todos os números atuais continuam iguais |
| 2 | Backup completo em arquivo, com restauração | Restaurar numa conta de teste devolve tudo igual |
| 3 | Migração A, estornos e importação corrigida | Estorno entra e reduz o total |
| 4 | **Você importa a planilha** e confere os meses | Total igual ao da planilha |
| 5 | Migração B; cadastro de cartão e de saldo inicial; conta nas receitas | Saldo no app igual ao do banco |
| 6 | Compra no cartão escolhe a fatura; tela de faturas | Fatura no app igual à do banco |
| 7 | Pagamento de fatura e transferências | O pagamento não muda o total de despesas |
| 8 | Aviso de vencimento e limite disponível | Conferido num mês real |

**Casos a testar nos passos 5 a 8:** compra um dia antes, no dia e um dia depois do fechamento; fechamento dia 31 em mês curto; vencimento no mês seguinte ao fechamento; parcelas na virada do ano; pagamento parcial e maior que o total; estorno depois da fatura paga; exclusão de parcela em fatura paga; mudança do dia de fechamento; isolamento entre usuários na tabela nova.

### Decisões de negócio

| Pergunta | Recomendação |
| --- | --- |
| Em que mês a compra pesa no orçamento? | No mês da compra, como hoje. A fatura vale para o caixa |
| Compra no dia do fechamento? | Vai para a próxima fatura, com opção de mover, porque varia por banco |
| Pagamento parcial? | A fatura mostra quanto falta. Juros e multa são lançados como despesa |
| Estorno? | Despesa negativa na mesma categoria, na fatura em que o banco devolver |
| Compras antigas da planilha? | Continuam no histórico. As faturas começam na data em que você passar a acompanhar o cartão |
| Cartão adicional? | Fica fora por enquanto; use o mesmo cartão |

## 7. Ajustes sugeridos no plano

- **Numeração:** a tabela da seção 7 vai de 0 a 9, mas as fases detalhadas vão de 0 a 4, com conteúdos diferentes para o mesmo número. Sugiro usar só a tabela.
- **Importação depois da Migração A**, e não antes, pelos motivos acima.
- **Saldo inicial junto com os cartões.** O plano só fala em "saldo atual" na projeção, mas não diz de onde ele vem.
- **"Já foram testados":** com exceção da proteção entre usuários, esses testes usaram uma imitação do Supabase e da planilha. O uso real ainda precisa ser confirmado.
- **Sugestão de categoria** (4.5) já existe quando a descrição é repetida.
- **Repetição sem data final** cabe melhor na etapa de projeção, que é quem precisa dela.
