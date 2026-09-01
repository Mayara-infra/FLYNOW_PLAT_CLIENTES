# FLYNOW GESTÃO — Análise Técnica e Proposta de Arquitetura
## Módulo de Estoque + Melhorias de Precificação + Caixa Geral + Papéis

**Nenhum arquivo foi alterado para produzir este documento.** Conforme pedido no item 38 do briefing, esta é só a análise + proposta — a implementação só começa depois da sua aprovação, em etapas, uma validada de cada vez.

---

## 1. Sobre o pedido "retirar Custos Fixos (Precificação) do menu"

Fui checar antes de mexer, porque essa tela alimenta um cálculo que continua rodando por trás: o **Ponto de Equilíbrio *por produto*** (dentro do detalhe de cada Ficha Técnica/Precificação) usa a soma da tabela `custos_fixos` como divisor. Se eu só tirasse o item do menu agora, essa conta ficaria travada no último valor cadastrado — nunca mais atualizaria, mas continuaria aparecendo na tela como se fosse um número válido. Isso quebraria silenciosamente uma funcionalidade existente, o que você pediu explicitamente para eu não fazer.

A boa notícia: o que você está pedindo aqui é exatamente o item 18 do seu próprio briefing ("os custos fixos cadastrados no sistema devem poder alimentar automaticamente a precificação") — ou seja, a solução certa não é só esconder o menu, é **trocar a fonte de dado**: fazer a Precificação usar os custos fixos reais que já vêm da classificação Fixo/Variável em Categorias + Planejado x Realizado (que é exatamente o que você já acompanha), em vez da tabela `custos_fixos` cadastrada à parte. Feito isso, o item de menu deixa de fazer sentido e sai naturalmente. Coloquei isso como parte da Etapa 7 abaixo (Melhoria da Precificação) para resolver a causa, não só o sintoma.

---

## 2. O que já existe hoje (mapeado direto no código, sem suposição)

### 2.1 Produtos, Insumos e Fichas Técnicas

- **Não existe uma tabela "produtos" separada.** `fichas_tecnicas` é o único catálogo vendável desde a Etapa 3 — decisão sua, confirmada na época ("quero que o cadastro de produtos já puxe nas entradas"). Ela já tem `codigo`, `fornecedor`, `estoque_qtd`, `estoque_repor_em` (ponto único de alerta — **não existe mínimo/máximo separados hoje**).
- `fichas_tecnicas_itens` já liga produto → insumo → quantidade + unidade de uso (é a "receita"). Mas essa ligação **só serve para calcular custo hoje** — vender um produto fabricado não desconta o insumo da receita, só desconta `estoque_qtd` do próprio produto acabado.
- `insumos` **não tem saldo de estoque real.** `quantidade_compra`/`valor_compra` são só o retrato do último lote comprado (usado pra calcular custo por unidade) — não é um número que sobe/desce como estoque de verdade.
- Baixa automática de estoque **já existe, mas só parcialmente**: `Store.addVenda` desconta `fichas_tecnicas.estoque_qtd` na hora da venda (e devolve se a venda for excluída) — só para produto com estoque controlado, nunca pra insumo.
- Não existe: histórico de movimentação de estoque, entrada/saída de estoque como operação própria, lista de compras automática, nem autocomplete de verdade (hoje é `<select>` simples nas vendas, e uma lista com filtro de texto ao adicionar insumo numa ficha).

### 2.2 Vendas, Financeiro e Caixinhas

- O padrão "operação gera lançamento financeiro automaticamente" **já existe e funciona bem** em 2 lugares: Venda paga → Entrada (`entradas.venda_id`), Parcela de contrato recebida → Entrada (`entradas.contrato_id`). É o mesmo padrão que vou usar pra Saída de caixinha → Saída financeira.
- **Não existe hoje** nenhum indicador único "Caixa Geral" — o Dashboard já calcula os ingredientes (saldo inicial, entradas do período, saídas do período) mas mostra em 3 cartões separados, nunca compostos num só número.
- **`saidas` não tem nenhuma coluna de vínculo** (nem com venda, nem com caixinha) — só `entradas` tem esse recurso hoje.
- Nas 4 Caixinhas: o "valor da semana" hoje **nunca é editável** — é sempre a soma automática das Entradas reais da semana (decisão sua, do Ajuste 6: "deveria vir automático, nunca um campo livre"). A retirada de caixinha hoje só pede Data/Valor/Descrição (livre, opcional) e **não gera nenhuma Saída financeira** — fica isolada só no controle interno da caixinha.

### 2.3 Precificação e Custos

- `custos_fixos` (cadastro manual, mensal) já alimenta automaticamente o Ponto de Equilíbrio *por produto* — mas não entra no preço sugerido.
- `taxas` já alimenta automaticamente o preço sugerido.
- Os "custos adicionais" do produto (embalagem, frete, taxas extra, outros) **já ficam salvos por produto** — ao contrário do que pode ter parecido, eles não somem ao reabrir a ficha. O problema real é outro: não existe uma lista reutilizável desses tipos de custo — cada produto novo começa zerado e você digita os 4 valores do zero, sempre.
- A fórmula de preço sugerido já é assumida como provisória no próprio código (aguardando a metodologia oficial da FLYNOW) e já separa Lucro em R$ e Margem sobre a venda em %. **Não existe hoje** o indicador "% de lucro sobre o custo" (markup) — só existe margem sobre a venda.
- Existem **dois conceitos de "custo fixo" que não se conversam**: a tabela `custos_fixos` (usada só na Precificação) e a classificação Fixo/Variável em Categorias (usada no Dashboard/Ponto de Equilíbrio do negócio, com dado real de Saídas). Isso já estava documentado como pendência desde a Etapa 5 — o seu pedido de unificar via item 18 é a oportunidade de resolver isso de vez.

### 2.4 Papéis e Permissões

Hoje existem **3 valores possíveis** no campo `papel`, mas só 2 deles existem *dentro de uma empresa cliente*:

| Papel no banco | Como aparece na tela | Quem é |
|---|---|---|
| `flynow_admin` | Admin FLYNOW | Equipe da consultoria (cross-empresa) |
| `company_admin` | **Gerente** | Acesso total dentro da própria empresa |
| `company_user` | **Atendente de caixa** | Acesso restrito (Entradas/Saídas/Vendas/Insumos/Produtos) |

**Isso confirma exatamente a sua decisão anterior** ("não precisa ter gerente e dono, somente gerente") — não existem "Dono" nem "Funcionário" hoje, nem no banco (o campo `papel` tem uma trava que só aceita esses 3 valores) nem nas telas.

⚠️ **Preciso do seu ok aqui antes de seguir** — ver Seção 4, Decisão 1.

---

## 3. Proposta de arquitetura (o que eu recomendo, aguardando sua aprovação)

### 3.1 Estoque — desenho unificado, não duplicado

**Recomendo NÃO criar uma tabela "produtos" nova e separada.** Em vez disso: manter `fichas_tecnicas` como catálogo único (evita duplicar tudo que já depende dela — Vendas, Precificação, Dashboard, 5 etapas de histórico), e adicionar um campo `tipo_produto` (`'revenda'` ou `'fabricado'`). Produto de revenda simplesmente não tem itens de ficha técnica (não consome insumo); produto fabricado tem. Isso entrega exatamente a diferenciação que você pediu no item 12, sem duplicar o catálogo nem quebrar o vínculo Vendas↔Entradas que já existe desde a Etapa 3.

**Tabelas novas:**
- `movimentos_estoque` — histórico de TODA movimentação (entrada, saída, ajuste, baixa por venda, consumo por ficha técnica), com item, tipo, quantidade, estoque antes/depois, motivo, origem (venda/compra/ajuste/consumo), usuário responsável e data. É a peça central que falta hoje — sem ela não dá pra ter o item 13 (histórico) nem rastreabilidade de verdade.
- Estender `fichas_tecnicas`: trocar `estoque_repor_em` (ponto único) por `estoque_minimo` e `estoque_maximo` (mantendo compatibilidade — migro o valor existente para `estoque_minimo`).
- Estender `insumos`: adicionar `estoque_qtd`, `estoque_minimo`, `estoque_maximo` reais (hoje não existe saldo, só o retrato da última compra).
- **Ponto técnico que preciso resolver com cuidado (item 11):** a ficha técnica guarda a quantidade do insumo em `unidade_uso` (ex: gramas), mas o insumo é comprado em `unidade_compra` (ex: quilos). Hoje não existe conversão entre as duas. Antes de fazer a baixa automática de insumo funcionar de verdade, vou precisar de um fator de conversão por insumo (ex: "1 kg = 1000 g") — vou propor isso na Etapa 5 do plano de implementação (Integração com Fichas Técnicas), com uma tela simples pra você informar essa conversão quando as unidades forem diferentes.

**Lista de compras:** não precisa de tabela nova — é um cálculo (`estoque_máximo - estoque_atual`, para todo item abaixo do mínimo), com um campo simples "comprado/pendente" por item pra você marcar.

**Autocomplete de verdade:** vou trocar os `<select>` simples (Vendas) e a lista filtrada (Insumo→Ficha) por um componente de busca único, reutilizável nas duas telas — resolve o item 4.

### 3.2 Financeiro — Caixa Geral + Caixinha vinculada

- **Caixa Geral**: novo indicador único no Dashboard, calculado a partir do que já existe (`Calc.saldoInicial` + entradas do período − saídas do período) — não precisa de tabela nova, só compor o que já está calculado em campos separados.
- **Saída de caixinha → Saída financeira automática**: vou adicionar `saidas.origem_caixinha` (igual ao padrão já usado em `venda_id`/`contrato_id`), tornar "Motivo" um campo obrigatório (hoje é livre e opcional) e, ao confirmar a retirada, gerar a Saída automaticamente — mesmo padrão já testado 2x no sistema.
- **Valor da semana editável**: aqui preciso do seu ok explícito, porque é uma reversão de uma decisão sua anterior (ver Decisão 3 abaixo).

### 3.3 Precificação

- Trocar a fonte do Ponto de Equilíbrio por produto: em vez da tabela `custos_fixos` manual, usar os custos fixos reais (Categorias com grupo="fixo" + Saídas do mês, o mesmo dado que já alimenta o Ponto de Equilíbrio do negócio no Dashboard) — resolve o pedido do início desta mensagem e o item 18, e finalmente unifica os dois conceitos de "custo fixo" que hoje não se conversam.
- Biblioteca de custos adicionais reutilizável (embalagem, frete, comissão, taxa de cartão, delivery, etc.) — cadastrada uma vez, reaproveitada em qualquer produto novo, em vez de digitar do zero toda vez.
- Novo indicador: **% de lucro sobre o custo** (markup), mostrado ao lado da margem sobre a venda que já existe — sem remover nada, só adicionando o segundo conceito, claramente rotulado, pra não confundir os dois (é literalmente o que você pediu no item 22).
- Campo "Posicionamento" (Econômico/Padrão/Premium) como um fator a mais na fórmula — mantendo a fórmula transparente e visível na tela, como já é hoje.

### 3.4 Permissões e Caixa Geral restrito

Depende da sua resposta na Decisão 1 abaixo. Tecnicamente, vale registrar: hoje toda permissão do sistema é "por tela inteira" (o Atendente simplesmente não acessa o Dashboard). Esconder só o Caixa Geral dentro de uma tela que outros papéis também veem é um tipo de controle mais fino, que ainda não existe em nenhum lugar do sistema — é factível, mas é uma peça nova (não é só reaproveitar o padrão atual).

---

## 4. Decisões confirmadas por você (26/08/2026)

1. **Papéis:** continuam só 2 dentro de cada empresa (nada de "Dono" novo no banco). O que muda: o papel hoje rotulado "Atendente de caixa" passa a se chamar **"Colaborador"** na tela, e o cadastro de usuário (tela "Usuários", `js/render-usuarios.js`) ganha um campo novo **"Função"** — texto livre e editável (ex: "Caixa", "Cozinha", "Estoque", "Entregador") — puramente organizacional, para o Gerente identificar quem é quem. Esse campo **não muda permissão nenhuma** (quem decide o que cada um pode fazer continua sendo só `company_admin`/`company_user` no banco, via RLS) — é só um rótulo, editável a qualquer momento pelo Gerente, sem afetar acesso.
2. **Catálogo de produtos:** único (`fichas_tecnicas` + campo `tipo_produto` revenda/fabricado) — confirmado, sem duplicar cadastro.
3. **Caixinhas:** valor da semana continua vindo automático da soma das Entradas reais, mas com um campo de ajuste pontual antes de confirmar a divisão daquela semana (não vira campo livre digitado toda semana).

Essas decisões já estão refletidas no plano da Seção 3 e na lista de tabelas da Seção 5 abaixo.

---

## 5. Tabelas — resumo técnico (novas e alteradas)

**Novas:** `movimentos_estoque`.

**Alteradas:**
- `fichas_tecnicas`: + `tipo_produto`, `estoque_minimo`, `estoque_maximo` (substitui `estoque_repor_em`, migrando o valor existente).
- `insumos`: + `estoque_qtd`, `estoque_minimo`, `estoque_maximo`, `fator_conversao_uso` (opcional).
- `saidas`: + `origem_caixinha` (FK opcional).
- `caixinhas_lancamentos`: `descricao` passa a ser obrigatório quando `tipo='saida'` (motivo).
- `users`: + `funcao` (texto livre, opcional, editável pelo Gerente — só organizacional, não afeta RLS/permissão). Rótulo de `company_user` na tela muda de "Atendente de caixa" para "Colaborador" (o valor `papel='company_user'` no banco não muda, mesmo princípio já usado na Etapa 6.2 para não arriscar login existente).

Nenhuma tabela existente é removida. Nenhum dado existente é apagado.

---

## 6. Ordem de implementação proposta

Sigo a ordem que você já desenhou no item 39, com 2 ajustes de sequência: coloco a conversão de unidade (insumo↔ficha técnica) dentro da Etapa 5, e a unificação dos "custos fixos" dentro da Etapa 7 — que é onde tecnicamente eles pertencem.

1. Banco de dados e estrutura de estoque (`movimentos_estoque`, colunas novas)
2. Cadastro de produtos e insumos (tipo_produto, mínimo/máximo, autocomplete)
3. Entrada e saída de estoque (operação própria + histórico)
4. Integração com vendas (baixa automática, sem duplicar)
5. Integração com fichas técnicas (baixa de insumo por receita + conversão de unidade)
6. Lista de compras
7. Melhoria da precificação (custos fixos unificados, custos adicionais reutilizáveis, markup, posicionamento)
8. Melhoria das 4 caixinhas (retirada → Saída automática, motivo obrigatório, valor da semana conforme sua decisão)
9. Caixa geral e permissões
10. Dashboard e relatórios de estoque
11. Testes completos (mesmo padrão do projeto inteiro: Node contra banco falso + Chromium real)

Cada etapa entregue com o que mudou, como testar, e confirmação de que nada anterior quebrou — sem avançar pra próxima sem sua validação, como você pediu.
