# FLYNOW GESTÃO — Etapas 1-5 (completas) + Etapa 6.1 (Admin Flynow + Empresas + Planos) + Etapa 6.2 (Usuários por empresa: Gerente + Atendente de caixa)

Este pacote é a evolução da ferramenta de precificação para o FLYNOW GESTÃO. Etapas 1 (login, empresa, banco de dados real, segurança), 2 (Entradas, Saídas, Categorias, Planejado x Realizado), 3 (Clientes, Vendas), 4 (Produtos ampliados/estoque, Serviços, Custos Fixos x Variáveis, Dashboard com gráficos e filtro mensal) e 5 (Contratos, menu agrupado, Dashboard ampliado, 4 Caixinhas, e 7 rodadas de ajuste — ver seções 5.x abaixo) já estão validadas em produção.

Esta entrega dá continuidade à **Etapa 6: transformação do FLYNOW GESTÃO em SaaS com assinatura recorrente** — **6.1 (Admin Flynow + Empresas + Planos)**, já validada, e a nova sub-etapa **6.2 (Usuários por empresa)**: você consegue criar uma empresa nova + primeiro usuário direto pelo Admin Flynow, e cada Gerente consegue criar Atendentes de caixa (acesso restrito) dentro da própria empresa. Ver seção 8 para a 6.1 e a **seção 9 para a 6.2 (é aqui que está o mais importante para configurar agora — inclui um passo novo no Vercel)**. **Assinatura, pagamento, trial, inadimplência, onboarding e o restante do escopo da Etapa 6 ainda NÃO existem nesta entrega** — entram nas próximas sub-etapas, uma de cada vez, como combinado.

Os módulos que já existiam (Insumos, Fichas Técnicas, Custos Fixos "de precificação", Taxas, Precificação, Simulador, Análise Gerencial, Relatórios) continuam funcionando exatamente como antes.

## 1. Criar/atualizar o banco de dados (Supabase)

1. Se ainda não tem um projeto Supabase, crie uma conta gratuita em **https://supabase.com** e um novo projeto (escolha uma senha de banco forte e guarde-a) e espere o projeto terminar de provisionar (1-2 minutos).
2. No menu lateral, abra **SQL Editor** → **New query**.
3. Cole e rode, **nesta ordem**, o conteúdo de (pule os que você já rodou em entregas anteriores):
   - `sql/001_etapa1_login_empresa_seguranca.sql`
   - `sql/002_etapa2_entradas_saidas_categorias_planejado.sql`
   - `sql/003_etapa3_clientes_vendas.sql`
   - `sql/004_etapa4_produtos_servicos_estoque_custos_metas.sql`
   - `sql/005_etapa5_contratos.sql`
   - `sql/006_etapa5_segmento_negocio.sql`
   - `sql/007_etapa5_caixinhas.sql`
   - **`sql/008_etapa6_planos_admin.sql` (novo nesta entrega — rode este agora).**
4. No menu lateral, abra **Project Settings → API**. Copie **Project URL** e **anon public key** (se ainda não fez isso).

## 2. Conectar o sistema ao banco

Abra `js/supabase-config.js` e cole os dois valores nas variáveis `SUPABASE_URL` e `SUPABASE_ANON_KEY` (pule este passo se já estiver configurado de uma etapa anterior — este arquivo sempre vem com valores de exemplo em pacotes novos, por segurança, então normalmente é preciso colar de novo a cada entrega).

## 3. Criar a primeira empresa e o primeiro usuário (só na primeira vez)

Nesta etapa, as contas são provisionadas pela FLYNOW (sem autocadastro público) — então isso é feito diretamente no Supabase:

1. No **SQL Editor**, rode (trocando o nome da empresa):
   ```sql
   insert into public.companies (nome, faturamento_medio_mensal)
   values ('Donana Lanchonete e Espetaria', null)
   returning id;
   ```
   Guarde o `id` retornado (é um UUID).
2. No menu lateral, abra **Authentication → Users → Add user** e crie o primeiro usuário com e-mail e senha (marque "Auto Confirm User" para não depender do envio de e-mail de confirmação). Copie o `id` (UUID) desse usuário.
3. De volta ao **SQL Editor**, rode (trocando os UUIDs e dados pelo que você acabou de criar):
   ```sql
   insert into public.users (id, company_id, nome, email, papel)
   values ('UUID-DO-USUARIO', 'UUID-DA-EMPRESA', 'Nome do responsável', 'email@empresa.com', 'company_admin');
   ```
4. Pronto — esse e-mail/senha já pode fazer login no sistema.

> Uma área administrativa dentro do próprio FLYNOW GESTÃO para fazer isso sem SQL está prevista para uma etapa futura.

## 4. Rodar o sistema

Como o sistema depende de um banco de dados real (e de autenticação), ele precisa ser aberto a partir de um servidor web, não direto do arquivo (`file://`). Formas simples de rodar:

- **Hospedagem gratuita (recomendado):** suba esta pasta na aba **Deploys** do mesmo site do Netlify que você já usa (não crie um site novo a cada vez — isso gera links diferentes e confunde qual está no ar).
- **Teste local:** com Node instalado, rode `npx serve .` dentro desta pasta e abra o endereço local que aparecer.

Depois de qualquer deploy novo, force um recarregamento completo da página (Ctrl+Shift+R) antes de testar.

## 5. Novidades da Etapa 5 — Contratos

- **Nova aba "Contratos"** no menu, com Data, Cliente, Status, Data de início e Data de fim — exatamente os campos que você pediu.
- **Parcelas:** cada contrato tem uma ou mais parcelas (valor + data prevista). O **valor total do contrato é sempre calculado automaticamente** como a soma das parcelas — você nunca digita esse total separado, então ele nunca fica "fora de sincronia".
- **Vínculo automático com Entradas:** quando você marca uma parcela como **recebida** (na tela "Ver parcelas"), o sistema gera automaticamente uma Entrada financeira com aquele valor e a data do recebimento — exatamente o mesmo padrão que já existia entre Vendas e Entradas (venda fiado → marcar recebido → vira entrada).
- **Status do contrato** (Ativo, Encerrado, Cancelado, Inadimplente/atrasado) é sempre escolhido por você — o sistema nunca muda esse campo sozinho. Só como aviso visual, a tela mostra separadamente quando um contrato tem alguma parcela **vencida e ainda não recebida** (comparação simples de data, recalculada sempre que a tela abre).
- **Parcela já recebida não pode ser editada nem removida** — assim o histórico do que já entrou no caixa nunca é perdido ou alterado por engano. Excluir um contrato inteiro também nunca apaga as entradas já geradas por ele.
- **Vínculo mais visível entre Entradas e Vendas/Contratos:** na tela de Entradas, qualquer lançamento que veio de uma venda agora mostra uma tag clicável "🧾 venda", e qualquer lançamento que veio de um contrato mostra "📄 contrato" — clicar leva direto para a tela de origem. Isso deixa claro, olhando só a lista de Entradas, de onde cada valor realmente veio (respondendo ao que você notou: "as entradas são vendas" — agora fica visível o vínculo, sem remover nenhuma das duas telas, já que Vendas também mostra os indicadores de itens mais vendidos que você gostou).
- **Ajuste depois do seu teste (rodada 2):** cada linha da listagem de Contratos agora mostra também **Recebido** e **Falta receber** (não só o valor total), e os cartões de resumo ganharam **"Contratos ativos"** ao lado do total geral de contratos.

## 5.1 Novidades da Etapa 5 — Menu lateral agrupado

Depois de testar Contratos, você comentou que o menu lateral estava ficando com muitos itens soltos e sugeriu agrupar por área. Apresentei 3 estruturas possíveis e você escolheu a que mais se aproximava da sua ideia original:

- **Precificação:** Insumos, Fichas Técnicas, Serviços, Taxas e Despesas, Precificação, Simulador.
- **Fluxo de Caixa:** Entradas, Saídas, Vendas, Contratos, Clientes.
- **Cadastre seus custos:** Categorias, Custos Fixos (Precificação), Planejado x Realizado.
- **Análise & Relatórios:** Análise Gerencial, Relatórios.
- Dashboard fica solto no topo (visão geral) e Configurações solta no final — sem grupo, por serem únicas.

**Um cuidado que vale explicar:** o item "Custos Fixos" dentro de "Cadastre seus custos" é o custo fixo mensal usado **só na Precificação** (ponto de equilíbrio) — uma tabela separada do campo "grupo" (fixo/variável) que já existe dentro de Categorias e que alimenta o Dashboard (Gastos Fixos x Variáveis das Saídas). São dois sistemas diferentes que coincidem só no nome. Para não confundir os dois dentro do mesmo grupo do menu, renomeei esse item para **"Custos Fixos (Precificação)"** — a tela em si e tudo que ela faz continuam exatamente iguais, só o texto do menu ficou mais claro. Se preferir o nome original, é só avisar.

## 5.2 Novidades da Etapa 5 — Ordem do menu + Dashboard ampliado

Depois de mais um teste em produção, você pediu 3 mudanças, todas já implementadas e testadas:

- **Nova ordem dos grupos do menu:** Dashboard → Fluxo de Caixa → Cadastre seus custos → Precificação → Análise & Relatórios → Configurações (os dois últimos mantidos no fim, já que você não pediu uma posição específica para eles).
- **Gráfico de pizza "7 itens mais vendidos do mês"** no Dashboard, usando os mesmos dados de ranking que já existiam em Vendas e Análise Gerencial (`Calc.itensMaisVendidos`) — mostra os 7 produtos/serviços com maior quantidade vendida no mês filtrado. Se não houver nenhuma venda no mês, o card mostra uma mensagem em vez de um gráfico vazio.
- **Cor na tabela "Movimentação diária":** cada linha fica **verde** quando o lucro do dia (entradas − saídas) é positivo ou zero, e **vermelha** quando é negativo. Um dia sem nenhum lançamento (nem entrada, nem saída) fica sem cor — para não sugerir "dia bom" quando na verdade não houve nenhum movimento naquele dia.

## 5.3 Novidades da Etapa 5 — Análise FLYNOW + Segmento do negócio

Antes de construir estas duas partes, te chamei para confirmar algumas decisões (como a Análise FLYNOW deveria ser gerada, se as metas sugeridas deveriam ter número ou não, e se o segmento seria lista fixa ou texto livre) — você escolheu as opções recomendadas em todas. Ficou assim:

- **Card "📊 Análise FLYNOW" no Dashboard**, logo abaixo dos gráficos. É um **texto gerado por regras automáticas, não por inteligência artificial** — não criei nenhum servidor novo nem usei nenhuma IA externa para isso, então não há custo adicional nem exposição de dados a terceiros. O texto:
  - Compara o faturamento e o lucro do mês filtrado com o mês anterior (só quando o mês anterior tiver lançamentos de verdade — nunca inventa uma comparação).
  - Avisa se o mês bateu ou não a Meta definida (e se nenhuma meta foi definida, avisa isso também).
  - **Sugere uma meta simples para o próximo mês**, calculada como +5% sobre a média do faturamento dos últimos meses com lançamentos reais — uma regra provisória e simples (do mesmo jeito que a fórmula de precificação é provisória), sempre deixada clara no texto como "apenas um ponto de partida". Se ainda não houver nenhum mês anterior com dados, o sistema avisa isso em vez de sugerir um número do nada.
  - Um botão **"Usar sugestão como meta"** abre o mesmo formulário de Meta já existente, só que pré-preenchido com o valor sugerido — a meta só é gravada de verdade se você clicar em Salvar, igual a qualquer outra meta do sistema.
  - Se o segmento do negócio estiver preenchido em Configurações, acrescenta 1-2 **dicas gerais daquele segmento** (conhecimento de mercado, não um cálculo com os seus dados) — sempre com o aviso "referência de mercado, não calculada com os seus dados" no próprio texto, pra nunca ser confundida com uma análise dos seus números.
- **Novo campo "Segmento do negócio" em Configurações**, opcional, com uma lista fixa de opções (Alimentação, Beleza e Estética, Varejo/Comércio, Serviços em geral, Saúde e Bem-estar, Educação, Outros). Esse campo **só alimenta as dicas da Análise FLYNOW** — não muda nenhum cálculo financeiro do sistema.

## 5.5 Novidades da Etapa 5 — Data de recebimento editável, parcelas previstas em Entradas, filtro por ano em Contratos

Mais 3 pedidos específicos, implementados direto:

- **Data de recebimento editável:** em "Ver parcelas", cada parcela ainda não recebida agora tem um campo de data ao lado do botão "Marcar recebida" (vem preenchido com a data de hoje, mas você pode trocar) — porque nem sempre você vai registrar o recebimento no mesmo dia em que ele aconteceu. Essa é a data que fica salva na parcela e na Entrada gerada por ela.
- **Parcelas previstas na tela de Entradas:** parcelas de contrato com data prevista dentro do mês filtrado, e que ainda não foram recebidas, agora aparecem num card separado chamado "Parcelas previstas de contratos", com um aviso visual (Previsto / Atrasada). **Isso é só um lembrete visual — nunca entra no total de Entradas nem em nenhum outro cálculo financeiro do sistema** (Faturamento, Lucro, etc.). Dinheiro só é contado de verdade quando você realmente marca a parcela como recebida em Contratos; até lá, ele fica separado, deixando claro o que é dinheiro real e o que é só previsão.
- **Novo card "Valor previsto de recebimento do mês"** ao lado do "Total de entradas no período", com a soma dessas parcelas previstas — para você ver de relance quanto ainda está para entrar no mês, sem misturar com o que já entrou de verdade.
- **Filtro por ano em Contratos:** a tela de Contratos ganhou um seletor de Ano (com "Todos" como opção padrão, para nunca esconder contrato nenhum sem você pedir) — filtra a listagem e os cartões de resumo (Valor total, Recebido, A receber, Contratos ativos, Nº de contratos) pelo ano do contrato.

## 5.6 Novidades da Etapa 5 — 4 Caixinhas + card semanal no Dashboard

Você pediu uma aba para as 4 caixinhas (Operacional, Investimento, Reserva de Emergência, Pró-labore) com percentual ajustável, um campo para o valor da semana que fique sempre registrado (acumulando entradas e saídas de cada caixinha), e um card separado no Dashboard com o resumo da semana (entradas, saídas, sobra) + filtro de semana do ano. Antes de construir, te chamei para 2 decisões de desenho e você escolheu, nas duas vezes, a opção **mais rígida** (não a "recomendada" mais simples):

- **Os 4 percentuais precisam somar exatamente 100% para poder salvar** — o botão "Salvar percentuais" fica desabilitado até a soma bater 100% (com uma pequena tolerância de arredondamento).
- **O "valor da semana" não é digitado** — ele vem automaticamente da soma das suas Entradas reais já cadastradas na semana selecionada, para nunca divergir do que está em Entradas nem exigir que você digite o mesmo número duas vezes.

**Sobre não inventar percentuais (importante):** os documentos da metodologia FLYNOW (Documento 03 — Metodologia Financeira, e Metodologia de Crescimento) são explícitos: *"o assistente não deve inventar percentuais ou regras para as quatro caixinhas"*, e que isso deve ficar bloqueado até a FLYNOW documentar formalmente a estrutura oficial. Entendo que esta implementação está de acordo com essa regra — e não é uma exceção a ela — porque: (1) os 4 nomes das caixinhas foram escolhidos por você, não sugeridos pelo sistema; (2) o percentual de cada caixinha nasce **em branco**, sem nenhum valor padrão ou sugestão automática — exatamente como já acontece com Meta e Reserva no Dashboard, sempre digitados por quem usa o sistema; (3) a tela mostra um aviso permanente lembrando que a metodologia oficial ainda não foi formalizada. Se a FLYNOW quiser, no futuro, travar os percentuais numa estrutura oficial (em vez de deixá-los livres por empresa), é só avisar que eu ajusto.

Como funciona na prática:

- **Tela "4 Caixinhas"** (novo item no menu, dentro de "Fluxo de Caixa"):
  - Um campo de percentual (%) para cada uma das 4 caixinhas — começam vazios. Ao lado, a soma atual é mostrada ao vivo, e o botão "Salvar percentuais" só libera quando a soma bate 100%.
  - Um seletor de **semana do ano** (campo nativo do navegador, tipo "semana"). Abaixo dele, um card mostra o período (segunda a domingo) e o **"Entradas da semana (valor a dividir)"** — sempre calculado, nunca digitado.
  - Botão **"Dividir esta semana entre as caixinhas"**: gera 1 lançamento de entrada por caixinha (valor da semana × percentual daquela caixinha), só fica habilitado com os percentuais salvos e somando 100% e com alguma Entrada real na semana. Se você tentar dividir a mesma semana de novo, a tela avisa antes (os lançamentos anteriores não são apagados nem substituídos — a divisão nova só soma).
  - Um card por caixinha, com o **saldo acumulado** (entradas − saídas, considerando todos os lançamentos já registrados nela), o histórico de lançamentos (mais recentes primeiro) e um botão **"Registrar retirada"** para lançar uma saída manual (ex: usar parte do dinheiro da caixinha) — com data, valor e descrição.
  - **Os lançamentos de caixinha são um controle interno, separado das suas Entradas/Saídas reais** — dividir a semana ou registrar uma retirada nunca cria, edita ou apaga nenhuma linha das telas de Entradas/Saídas. É só uma forma de organizar, dentro do sistema, como o dinheiro que já entrou está sendo distribuído.
- **Card "Resumo da semana" no Dashboard**, separado do filtro de mês existente (tem seu próprio seletor de semana do ano): mostra Entradas da semana, Saídas da semana e o que sobrou, sempre a partir das suas Entradas/Saídas reais já cadastradas.

## 5.7 Novidades da Etapa 5 — Ajuste 7 (Vendas fundida em Entradas, valor faturado por cliente, Dashboard por Ano, Top 3 clientes, Meta x Faturamento, Ponto de equilíbrio, dados visíveis nos gráficos)

Você pediu 7 ajustes na mesma mensagem — implementei todos, documentando aqui a interpretação que usei em cada um (nenhuma foi inventada sem base no que você pediu, mas envolveram uma decisão de desenho que vale registrar):

- **"Essa aba venda tá redundante... pode ser a entradas, todos esses dados pode somar com a aba entrada e ser uma só":** a tela **Vendas deixou de existir como tela separada** — sumiu do menu lateral. Tudo que só existia em Vendas (nº de vendas, ticket médio, "a receber fiado", produtos mais vendidos, o botão "+ Nova venda" com a montagem de itens/estoque) passou a viver dentro da tela **Entradas**, junto com os lançamentos financeiros de sempre. **Nada da lógica de vendas foi perdida** — o desconto de estoque, o cálculo de ticket médio, o vínculo com cliente, a venda fiado gerando um lembrete (não uma Entrada) até ser recebida: tudo continua funcionando exatamente igual, só que numa tela só. O link antigo `#/vendas` continua funcionando (mostra a mesma tela de Entradas) para não quebrar nenhum atalho ou favorito que você já tenha salvo.
- **"Na aba cliente, eu preciso do valor faturado por cliente":** a tela Clientes ganhou a coluna **"Valor faturado"**, calculada como a soma de todas as vendas + o valor de todos os contratos vinculados àquele cliente (histórico completo, sem filtro de mês). Decisão de desenho: usei "faturado" no sentido comercial (vendido/contratado), **não** "dinheiro em caixa" — por isso inclui vendas fiado ainda não recebidas e contratos com parcelas pendentes. Deixei essa definição explicada na própria tela, exatamente para não ser confundida com saldo real. A lista agora vem ordenada do cliente que mais faturou para o que menos faturou.
- **"No dashboard tenha um ícone dos 3 clientes que mais compraram no mês":** novo card **"🏆 Top 3 clientes"** no Dashboard, com medalhas (🥇🥈🥉), valor comprado e nº de vendas de cada um — sempre baseado só em vendas com cliente identificado (uma venda sem cliente selecionado nunca é atribuída a ninguém "no chute").
- **"Além do filtro por mês, eu preciso do filtro ano, para eu ver o geral do ano e não só por mês":** o Dashboard ganhou um botão **"Mês" / "Ano inteiro"** ao lado dos filtros de mês/ano. Ligado no modo "Ano", os KPIs principais, a tabela "Resumo geral", os 5 gráficos, a tabela de movimentação (que passa a mostrar 12 linhas — 1 por mês — em vez dos dias do mês) e o "Resumo dos seus gastos" passam a somar o ano inteiro. **Importante:** o card "Resumo da semana" e o card "📊 Análise FLYNOW" continuam sempre com seus próprios filtros de sempre (semana / mês), **não são afetados** por esse novo botão — nunca fazem sentido "por ano". Meta e Reserva anuais são sempre a **soma** das metas/reservas mensais que você já definiu manualmente mês a mês (nunca uma conta nova) — se faltar meta em algum mês, o sistema mostra "soma de N mês(es) com meta definida" em vez de fingir que o ano inteiro tem meta.
- **"Adicione um gráfico de barra referente ao total da minha meta x faturamento mensal junto com a %":** novo gráfico **"Meta x Faturamento"**, com um selo colorido mostrando a % da meta batida no período (verde ≥100%, amarelo ≥70%, vermelho abaixo disso). Se não houver meta definida no período, o gráfico não aparece e a tela explica por quê — nunca inventa uma meta para mostrar o gráfico.
- **"Os gráficos adicione os dados visíveis":** escrevi um pluginzinho próprio para o Chart.js (sem adicionar nenhuma biblioteca nova ao projeto) que desenha o valor de cada barra/ponto/fatia diretamente em cima do gráfico — além do tooltip que já aparecia ao passar o mouse. Aplicado nos 5 gráficos do Dashboard.
- **"Adicione um gráfico ou um cartão do valor do ponto de equilíbrio do negócio":** novo card **"⚖️ Ponto de equilíbrio do negócio"**, com a fórmula clássica (Custos fixos reais ÷ Margem de contribuição). Decisão de desenho importante: o sistema tem **dois conceitos diferentes** de "custos fixos" — a tabela de Custos Fixos da Precificação (usada no ponto de equilíbrio *por produto*) e a classificação Fixo/Variável de Categorias (usada no "Resumo dos seus gastos" do Dashboard). Este card usa a **segunda** (gastos reais já classificados), porque é a visão do negócio como um todo, não de um produto isolado. Igual às outras fórmulas do sistema, esta é **provisória e está isolada numa única função** (`Calc.pontoEquilibrioNegocio`), com aviso na própria tela — e se faltar faturamento, gastos variáveis ou classificação de categorias, o card mostra uma mensagem explicando o que falta em vez de um número inventado.

## 6. O que mudou por baixo dos panos (para quem for mexer no código)

- 2 tabelas novas no banco: `contratos` e `contratos_parcelas`; 1 coluna nova em `entradas` (`contrato_id`) — tudo em `sql/005_etapa5_contratos.sql`.
- `js/store.js` ganhou `addContrato`, `getContrato`, `updateContrato` (só cabeçalho), `addParcelaContrato`, `removeParcelaContrato` (bloqueia parcela paga), `marcarParcelaRecebida` (gera a Entrada) e `removeContrato` (nunca apaga entradas já geradas, só desvincula).
- `js/calculos.js` ganhou `Calc.contratoResumo` (parcelas pagas/pendentes/atrasadas, valor recebido/pendente) e `Calc.contratosComParcelaAtrasada`.
- Novo arquivo `js/render-contratos.js`: listagem, formulário de novo contrato com parcelas dinâmicas (mesmo padrão de "Nova venda"), e uma tela "Ver parcelas" para marcar recebimentos e adicionar parcelas depois.
- `js/render-entradas.js` ganhou as tags clicáveis "🧾 venda" / "📄 contrato".
- `js/render-contratos.js`: listagem ganhou colunas "Recebido" e "Falta receber" por linha (`Calc.contratoResumo`), e um KPI "Contratos ativos" (contagem de `status==='ativo'`).
- `js/app.js`: `NAV_ITEMS` (lista plana) virou `NAV_GROUPS` (lista de grupos com rótulo + itens); `NAV_ITEMS` continua existindo, derivada automaticamente de `NAV_GROUPS` (`flatMap`), para não quebrar nada que dependa da lista plana. `App.montarMenu()` passou a renderizar um `<div class="nav-group-label">` antes de cada grupo com rótulo. Ordem dos grupos atualizada nesta entrega.
- `css/styles.css` ganhou a classe `.nav-group-label` (título de seção no menu lateral, discreto, maiúsculo), `.linha-lucro-positivo`/`.linha-lucro-negativo` (cor de fundo das linhas da Movimentação diária) e o `.charts-grid` passou a usar `auto-fit` (em vez de sempre 3 colunas fixas) para acomodar o novo 4º gráfico sem deixar espaço vazio.
- `js/render-dashboard.js` ganhou o gráfico `chartDashItensMaisVendidos` (pizza, `Calc.itensMaisVendidos` limitado aos 7 primeiros do mês filtrado) e a classe condicional de cor em cada linha da tabela "Movimentação diária" (`linha-lucro-positivo`/`linha-lucro-negativo`, calculada a partir do sinal do lucro do dia — nunca gravada, sempre recalculada a cada renderização).
- 1 tabela alterada no banco: `companies` ganhou a coluna `segmento_negocio` — `sql/006_etapa5_segmento_negocio.sql`.
- `js/calculos.js` ganhou `Calc.mesAnterior`, `Calc.proximoMes`, `Calc.historicoFaturamentoMesesAnteriores` (só considera meses com lançamentos reais) e `Calc.metaSugeridaProximoMes` (regra provisória e isolada, mesmo espírito da fórmula de precificação).
- `js/analise.js` ganhou `SEGMENTOS_NEGOCIO` (lista fixa), `DICAS_SEGMENTO` (dicas genéricas por segmento) e `Analise.analiseFlynowMes()` (monta o texto da Análise FLYNOW a partir dos mesmos números já calculados pelo Dashboard, para nunca haver dois valores diferentes de "lucro" na mesma tela).
- `js/render-dashboard.js` ganhou o card "📊 Análise FLYNOW" e a função `abrirEditarMetaMes(mes, ano, valorSugerido)` (generalização de `abrirEditarMeta`, para permitir abrir o formulário de Meta de um mês diferente do filtrado, com sugestão pré-preenchida).
- `js/store.js`: `estadoPadrao().meta` ganhou `segmentoNegocio`; `_carregarDoSupabase()` e `updateMeta()` atualizados para ler/gravar essa coluna.
- `js/render-config.js` ganhou o campo "Segmento do negócio" (select com as opções de `SEGMENTOS_NEGOCIO`).
- `js/render-contratos.js`: parcela pendente ganhou um `<input type="date">` próprio (id `dataRecebParcela_<id>`) ao lado do botão "Marcar recebida"; `confirmarRecebimentoParcela` agora lê essa data em vez de deixar `Store.marcarParcelaRecebida` usar sempre "hoje" (o Store já aceitava esse parâmetro desde a versão inicial de Contratos — só a tela ainda não deixava escolher). Tela também ganhou o filtro `window._filtroContratosAno` + select "Ano" (`mudarFiltroContratosAno()`), aplicado antes de calcular os KPIs e passado para `renderListaContratos(contratosFiltrados)`.
- `js/calculos.js` ganhou `Calc.parcelasPrevistasNoMes` (parcelas de contrato com data prevista no mês informado e ainda não recebidas) e `Calc.valorPrevistoRecebimentoMes` — usados só para exibição, nunca somados a nenhum total financeiro real.
- `js/render-entradas.js` ganhou o KPI "Valor previsto de recebimento do mês" e o card "Parcelas previstas de contratos", ambos derivados de `Calc.parcelasPrevistasNoMes` — não criam nem leem nenhuma linha da tabela `entradas`, é uma visão só de leitura sobre os dados de `contratos`.
- Os arquivos `.js`/`.css` são carregados com um parâmetro `?v=N` no `index.html` — agora `?v=16`.
- 2 tabelas novas no banco: `caixinhas` (percentual por empresa/tipo, sempre podendo ficar nulo) e `caixinhas_lancamentos` (entradas/saídas de cada caixinha, com `semana_origem` opcional) — `sql/007_etapa5_caixinhas.sql`.
- `js/store.js` ganhou `getCaixinha`, `salvarPercentuaisCaixinhas` (upsert dos 4 percentuais de uma vez), `addLancamentoCaixinha`, `removeLancamentoCaixinha` e `semanaJaDividida` (checa se alguma caixinha já tem lançamento com aquele `semanaOrigem`, para avisar antes de dividir de novo).
- `js/calculos.js` ganhou as funções de semana ISO 8601 (`Calc.dataParaSemanaISO`, `Calc.semanaAtualISO`, `Calc.semanaISOParaIntervalo` — convertem entre uma data e a string "AAAA-Www" do `<input type="week">`), `Calc.resumoSemana` (entradas/saídas/saldo dentro de um intervalo de datas) e as funções de caixinha (`Calc.somaPercentuaisCaixinhas`, `Calc.saldoCaixinha`).
- Novo arquivo `js/render-caixinhas.js`: tela completa (percentuais, divisão da semana, cards de saldo por caixinha, retiradas manuais).
- `js/render-dashboard.js` ganhou o card "Resumo da semana" (Entradas/Saídas/Sobra), com seu próprio seletor de semana do ano, independente do filtro de mês.
- `js/app.js`: novo item "4 Caixinhas" no grupo "Fluxo de Caixa" do menu, rota `caixinhas`.
- `tests/test-store-mock.js` ganhou verificações da lógica de caixinhas e semana ISO; novo arquivo `tests/test-etapa5-ajuste6-render.js` cobre a tela completa e o card semanal do Dashboard num navegador real.
- **Ajuste 7:** `js/render-vendas.js` deixou de ter `renderVendas()`/`mudarFiltroVendas()` (viraram um arquivo só de lógica: `renderProdutosMaisVendidosHtml`, montagem/salvamento de venda, confirmação de recebimento fiado) — quem passou a chamar essas funções é `js/render-entradas.js`. `js/app.js`: `NAV_GROUPS` perdeu o item "Vendas"; a rota `#/vendas` no `App.render()` virou um alias que chama `renderEntradas(root)` (mantido só por compatibilidade com links antigos).
- `js/calculos.js` ganhou o bloco "Visão anual" (`Calc.filtrarVendasPorAno`, `Calc.resumoMovimentacaoAno`, `Calc.recebidosFiadoNoAno`, `Calc.movimentacaoMensal`, `Calc.metaAnual`, `Calc.reservaAnual`, `Calc.custosPorGrupoAno` — todos somando dados reais já cadastrados, nunca estimando um mês sem lançamento como zero, e `metaAnual`/`reservaAnual` retornam `null` se nenhum mês do ano tiver meta/reserva definida), `Calc.topClientesPeriodo` (ranking por valor comprado, só considera vendas com cliente identificado), `Calc.faturamentoPorCliente` (vendas + contratos de um cliente, histórico completo) e `Calc.pontoEquilibrioNegocio` (fórmula provisória isolada, documentada no topo da função).
- `js/render-dashboard.js`: `renderDashboard()` ganhou um segundo conjunto de variáveis "paralelo" (prefixo `p`, ex.: `pFaturamento`, `pMetaValor`, `pGrupos`) que alterna entre visão mensal e anual conforme `window._modoPeriodoDashboard` (`'mes'` | `'ano'`, alternado por `mudarModoPeriodoDashboard()`) — as variáveis mensais originais (`faturamentoReal`, `gastosReal`, `metaMes`...) continuam existindo sem nenhuma alteração e seguem alimentando só a Análise FLYNOW e o card semanal, que nunca mudam com esse filtro. Ganhou também o gráfico `chartDashMetaFaturamento` e um plugin próprio de data labels (`_registrarPluginDataLabels`, registrado uma vez globalmente no Chart.js) que desenha o valor de cada barra/ponto/fatia direto no gráfico. **Detalhe técnico que vale documentar:** o formatter de cada gráfico é guardado em `window._flynowChartFormatters[canvasId]`, fora de `chart.options` — porque o Chart.js v4 trata qualquer valor do tipo `function` dentro de `options` como "scriptable option" e o chama sozinho com o contexto interno dele, o que quebrava o `fmtBRL` (recebia um objeto do Chart.js em vez do número real). Guardar o formatter fora de `options` evita esse comportamento.
- `js/render-clientes.js`: `renderListaClientes()` ganhou a coluna "Valor faturado" (`Calc.faturamentoPorCliente`) e passou a ordenar a lista do maior para o menor valor faturado.
- Novo arquivo `tests/test-etapa5-ajuste7-render.js`: cobre a tela Entradas fundida com Vendas (KPIs, botões, card de fiado pendente, produtos mais vendidos, alias `#/vendas`), a coluna "Valor faturado" em Clientes (valor certo e ordenação), e o Dashboard nos dois modos (Mês e Ano inteiro) — KPIs, Top 3 clientes, % da meta no gráfico Meta x Faturamento, card de Ponto de equilíbrio, o plugin de data labels registrado para os 5 gráficos, e a garantia de que a Análise FLYNOW não muda com o filtro de ano.

## 7. O que ainda falta para a Etapa 5 ser considerada 100% validada

Testei a lógica (`Store.addContrato`, `marcarParcelaRecebida`, bloqueios de parcela paga, `Calc.contratoResumo`, e agora também `salvarPercentuaisCaixinhas`, `addLancamentoCaixinha`, `Calc.semanaISOParaIntervalo`/`Calc.resumoSemana`/`Calc.saldoCaixinha`) e as telas num navegador real: cadastro de contrato com 2 parcelas calculando o total automaticamente, marcar parcela como recebida gerando a Entrada, tentativa de remover parcela paga sendo bloqueada, as tags "venda"/"contrato" aparecendo e navegando corretamente em Entradas, os cartões de resumo e as colunas Recebido/Falta receber da listagem, a nova ordem do menu, o gráfico de pizza dos 7 itens mais vendidos (incluindo o caso de nenhuma venda no mês), a cor verde/vermelha da Movimentação diária (incluindo dias sem nenhum lançamento, que ficam sem cor), a Análise FLYNOW (comparação com o mês anterior, aviso de meta, sugestão de meta baseada em histórico real, o botão "Usar sugestão como meta" pré-preenchendo mas só gravando após Salvar, o caso de mês sem nenhum lançamento, e a dica de segmento só aparecendo depois de configurada), o campo de Segmento do negócio em Configurações, a data de recebimento editável de uma parcela (inclusive que a Entrada gerada usa a data escolhida, não sempre "hoje"), o card de parcelas previstas em Entradas (inclusive que uma parcela prevista para o mês seguinte não aparece, e que o valor previsto nunca é somado ao total real de entradas), o filtro por ano em Contratos (inclusive voltando para "Todos"), e agora a tela "4 Caixinhas" completa (botão de salvar percentuais bloqueado até somar 100%, valor da semana calculado automaticamente a partir de Entradas reais — nunca digitado, divisão gerando 1 lançamento por caixinha com o valor certo, aviso ao tentar dividir a mesma semana de novo, retirada manual descontando do saldo, e a garantia de que nada disso cria ou duplica Entradas/Saídas reais) e o card semanal do Dashboard (soma correta dentro do período, valores fora da semana excluídos, filtro de semana funcionando independente do filtro de mês) — todas as verificações passando, além de reconfirmar as verificações das etapas anteriores (nenhuma quebrou com essas mudanças). Também conferi visualmente a tela de 4 Caixinhas e o card semanal do Dashboard num navegador real. O que ainda não foi testado é contra o seu banco Supabase real: rodar o `007` (novo nesta entrega), configurar os 4 percentuais de verdade, registrar algumas Entradas numa semana e testar a divisão, registrar uma retirada, conferir o saldo acumulado de cada caixinha, e ver o card semanal do Dashboard com dados reais — além de tudo que já estava pendente de validação em produção das rodadas anteriores (rodar o `006` se ainda não rodou, cadastrar um contrato de verdade com parcelas, marcar uma parcela como recebida escolhendo uma data diferente de hoje, etc.). Depois que você testar, me avise o resultado.

**Ajuste 7 (esta entrega):** testei também num navegador real, num cenário com 2 clientes, 4 vendas (2 pagas, 1 fiado, 1 em mês anterior) e 1 contrato: a tela Entradas mostrando os KPIs de venda corretos (nº de vendas contando a fiado, ticket médio, "a receber" batendo só com a fiado, total de entradas batendo só com o que realmente entrou), o card de vendas fiado pendente listando certo, o botão "Nova venda" continuando a funcionar dentro de Entradas, e o link antigo `#/vendas` continuando a abrir a mesma tela; a coluna "Valor faturado" em Clientes com o valor certo (vendas + contrato) e a ordenação do maior para o menor; e o Dashboard nos dois modos — no modo "Mês" as mesmas contas de sempre, e no modo "Ano inteiro" a soma dos dois meses de teste batendo certinho nos KPIs, na meta anual (com o aviso de "soma de 1 mês com meta definida", já que só um dos dois meses tinha meta), no gráfico Meta x Faturamento (75% no mês, 90% no ano) e no Top 3 clientes — sempre confirmando que a Análise FLYNOW e o card semanal continuam do jeito que sempre foram, sem mudar com esse novo filtro. Reconfirmei também que nenhuma das validações das etapas/ajustes anteriores quebrou com essas mudanças (329 verificações automatizadas ao todo, em 11 arquivos de teste, todas passando). O que ainda não testei é contra o seu banco Supabase real — as mudanças desta rodada são só de tela e cálculo (nenhuma tabela nova, nenhum SQL para rodar), mas vale conferir com dados de verdade: cadastrar algumas vendas com clientes diferentes, ver o "Valor faturado" em Clientes, e comparar o Dashboard no modo Ano com uma conferência manual de pelo menos um mês.

**Ainda faltam também as 2 informações de contato de suporte (WhatsApp e e-mail) que você pediu — só não implementei essa parte porque preciso que você me passe os números/endereços reais (não posso inventar esse dado); assim que você mandar, eu já deixo pronto no próximo pacote.**

## 8. Etapa 6 — Transformação em SaaS: sub-etapa 6.1 (Admin Flynow + Empresas + Planos)

Antes de codificar, entreguei uma análise técnica completa do sistema existente (arquitetura, tabelas, RLS, autenticação, Store, rotas, riscos de segurança e o plano de implementação da 6.1), como você pediu, e só comecei depois do seu "sim". Esta seção documenta exatamente o que foi entregue nesta primeira sub-etapa — seguindo o seu próprio checklist de fechamento por sub-etapa (arquivos alterados, tabelas criadas, testes realizados, o que falta validar).

**Escopo desta rodada — só isso, de propósito:** um painel administrativo exclusivo da equipe FLYNOW (`flynow_admin`), com KPIs básicos, listagem/detalhe de todas as empresas clientes (cross-tenant) e um catálogo de planos comerciais configurável (preço + funcionalidades incluídas). **Não** inclui assinatura, pagamento, trial, inadimplência, suspensão, onboarding, índice de saúde ou modo consultoria — isso é o restante da Etapa 6 (6.2 em diante), uma sub-etapa de cada vez, com sua validação entre elas.

### 8.1 Como criar o primeiro usuário Admin Flynow

Ninguém tem acesso ao painel administrativo até você promover explicitamente um usuário. Não existe (e não deveria existir) nenhum jeito de um usuário virar `flynow_admin` sozinho pela tela — é sempre uma ação manual no banco:

1. Rode `sql/008_etapa6_planos_admin.sql` (cria as tabelas novas e já deixa os 3 planos iniciais cadastrados).
2. Escolha um usuário já existente (ou crie um novo, do mesmo jeito descrito na seção 3 deste README) e rode no SQL Editor:
   ```sql
   update public.users set papel = 'flynow_admin' where id = 'UUID-DO-USUARIO';
   ```
3. Esse usuário passa a ver o grupo "Admin Flynow" no menu lateral (Painel Admin, Empresas, Planos) no próximo login/recarregamento — sem precisar de nenhuma outra configuração.

Assim como o restante do sistema, quem garante de verdade que só `flynow_admin` acessa esses dados é o **RLS no banco** (função `is_flynow_admin()` usada nas novas policies) — a checagem em `js/app.js` é só reforço visual, nunca a proteção real.

### 8.2 O que existe hoje no Admin Flynow

- **Painel** (`#/admin`): total de empresas, empresas por status (ativa/teste/inativa), empresas por plano, total de usuários. **Não mostra MRR, churn, ticket médio nem trial** — esses dependem da tabela de assinaturas (Etapa 6.2) e eu preferi não exibir um número que ainda não existe de verdade em vez de estimar ou inventar.
- **Empresas** (`#/admin-empresas`): listagem de TODAS as empresas clientes (nome, status, plano, nº de usuários, data de cadastro) e uma tela de detalhe por empresa (dados cadastrais, segmento, faturamento médio informado, lista de usuários com papel e último acesso, e um seletor para atribuir/trocar o plano da empresa). **Atualização da Etapa 6.2:** agora existe o botão "+ Nova empresa", que cadastra a empresa e já cria o primeiro usuário dela (Gerente) numa única etapa — ver seção 9.
- **Planos** (`#/admin-planos`): CRUD completo dos planos (nome, chave, valor mensal, descrição, limite de usuários opcional, ativo/inativo) e das features incluídas em cada um (clique no badge pra ligar/desligar). Os 3 planos do seu briefing já vêm cadastrados pelo `008` (FLYNOW START R$59, FLYNOW GESTÃO R$99, FLYNOW PRO R$149), cada um com as features que você descreveu.

**Importante sobre as features:** ligar/desligar uma feature aqui só atualiza o **cadastro** (`plan_features`) — nenhuma tela do sistema ainda valida essas flags para bloquear acesso de verdade. Isso é a Etapa 6.4 (Controle de acesso por plano), que vai passar a consultar exatamente este catálogo. Documentei isso também dentro do código (comentários em `sql/008...` e `js/store-admin.js`), pra não passar a impressão de que a restrição já está em vigor.

**Sobre "limite de usuários" do plano PRO:** existe o campo `limite_usuarios` na tabela `plans` (você pode preencher), mas ele é só informativo nesta etapa — o sistema não impede cadastrar mais usuários do que o limite. Fiscalizar isso de verdade fica para uma etapa futura, pra não inventar uma regra de bloqueio que ainda não foi implementada.

### 8.3 Arquivos alterados/criados nesta rodada

**Novos:**
- `sql/008_etapa6_planos_admin.sql`
- `js/store-admin.js` (módulo `AdminStore`, separado do `Store` principal)
- `js/render-admin-dashboard.js`
- `js/render-admin-empresas.js`
- `js/render-admin-planos.js`
- `tests/test-etapa6-1-store-mock.js`
- `tests/test-etapa6-1-render.js`

**Alterados:**
- `js/app.js`: novo `ADMIN_NAV_GROUP` (fora de `NAV_GROUPS`/`NAV_ITEMS`, anexado condicionalmente em `montarMenu()` só para `flynow_admin`), 3 rotas novas (`admin`, `admin-empresas`, `admin-planos`) no `switch` de `render()`, novo método `App._entrarAreaAdmin()` (guarda de papel + carga sob demanda do `AdminStore`), novas entradas em `TITULOS`.
- `index.html`: 4 `<script>` novos (antes de `app.js`), todos os `?v=16` viraram `?v=17`.
- `README.md` (este arquivo).

**Nada foi removido, renomeado ou teve o comportamento alterado** em nenhum arquivo das Etapas 1-5 — só adições.

### 8.4 Tabelas criadas/alteradas no banco (`sql/008_etapa6_planos_admin.sql`)

- **Novas:** `plans` (catálogo de planos), `plan_features` (feature flags por plano), `admin_audit_logs` (auditoria das ações do painel administrativo — separada da `auditoria` já existente, que é por empresa).
- **Alterada:** `companies` ganhou a coluna `plan_id` (FK opcional para `plans`, nullable — nenhuma empresa existente foi afetada).
- **Nova função:** `is_flynow_admin()` (`security definer`, checa `papel='flynow_admin'` em `public.users`).
- **Novas policies de RLS:** `plans`/`plan_features` (SELECT liberado a qualquer usuário autenticado, escrita só para `is_flynow_admin()`); `companies` ganhou 2 policies **novas e aditivas** (`companies_admin_select`/`companies_admin_update`, restritas a `is_flynow_admin()`) — a policy original (`companies_select`, só a própria empresa) continua intacta; `users` ganhou `users_admin_select` (mesma lógica, necessária para o Admin ver os usuários de qualquer empresa no detalhe); `admin_audit_logs` (INSERT/SELECT só para `is_flynow_admin()`, sem UPDATE/DELETE — imutável, igual à `auditoria`).

**Este é o ponto de maior atenção de segurança desta rodada** (documentado também nos comentários do próprio SQL): as novas policies de `companies`/`users` liberam leitura cross-tenant, mas **só** para quem `is_flynow_admin()` retorna `true` — e o Postgres combina policies permissivas com OR, então usuários comuns continuam restritos exatamente como antes.

### 8.5 Testes realizados

- **`tests/test-etapa6-1-store-mock.js`** (Node, banco falso em memória — lógica do `AdminStore`, sem RLS real): carregar empresas/usuários de tenants diferentes, isolamento de `usuariosDaEmpresa`, CRUD de plano (criar/editar), features de plano (ligar/desligar com upsert, não duplica linha), atribuir plano a uma empresa sem afetar outra, **bloqueio de exclusão de plano em uso**, auditoria administrativa gravada em cada ação, KPIs básicos — **25 verificações, todas passando**.
- **`tests/test-etapa6-1-render.js`** (Playwright, navegador real): usuário comum não vê o menu Admin Flynow e é bloqueado navegando direto pro hash (`#/admin`, `#/admin-empresas`, `#/admin-planos`) sem o `AdminStore` sequer carregar; depois que o papel vira `flynow_admin`, o menu aparece e as 3 telas funcionam; a listagem de Empresas mostra empresas de **dois tenants diferentes** (prova do acesso cross-tenant) e o detalhe de cada empresa só lista os usuários dela mesma (nunca mistura); trocar o plano de uma empresa pela tela persiste; CRUD de plano pelo formulário (criar, ver badges de feature) funciona — **26 verificações, todas passando**.
- **Suíte de regressão completa** (as 11 verificações existentes das Etapas 1-5 + as 2 novas acima, 13 arquivos ao todo): **381 verificações automatizadas, 0 falhas** — nada quebrou.

### 8.6 O que ainda precisa ser validado em produção

- Rodar `sql/008_etapa6_planos_admin.sql` no seu projeto Supabase real e conferir que os 3 planos aparecem certos em **Planos**.
- Promover um usuário de verdade a `flynow_admin` (passo 8.1) e confirmar visualmente que só ele vê o menu "Admin Flynow" — e que outro usuário (`company_admin`/`company_user`) continua sem ver nem conseguir acessar via URL direta.
- **O teste que só dá pra fazer contra o Supabase real (não simulável no banco falso):** logado como um usuário comum, tentar consultar `plans`, `companies` de outra empresa ou `admin_audit_logs` diretamente pela API do Supabase (não só pela tela) e confirmar que o RLS recusa — os testes automatizados desta entrega provam a lógica da aplicação, mas só um teste contra o banco real prova que o RLS em si está configurado corretamente no seu projeto.
- Cadastrar/editar um plano de verdade pela tela e conferir que a empresa certa reflete o plano atribuído.
- Depois dessa validação, aguardo sua confirmação para seguir para a próxima sub-etapa do roadmap SaaS — não vou avançar sozinho, como combinado.

## 9. Etapa 6.2 — Usuários por empresa (Gerente + Atendente de caixa)

Pedido seu: (1) você (FLYNOW) poder criar uma empresa nova + o primeiro login dela direto da plataforma; (2) dentro de cada empresa, o Gerente poder criar um login de Atendente de caixa, com acesso restrito (só Entradas, Saídas e cadastro de Produtos); (3) conseguir ver quem lançou cada Entrada/Saída/Produto.

**Diferente de tudo que veio até aqui, esta etapa tem uma peça nova: uma função de servidor.** Todo o resto do sistema roda só no navegador (site estático + banco), mas criar um login de verdade exige uma chave especial do Supabase que **nunca pode aparecer no site**. Por isso, esta entrega inclui um arquivo novo, `api/criar-usuario.js`, que roda no próprio Vercel (não em lugar nenhum novo, nem exige conta nova) — mas ele só funciona depois de um passo extra de configuração, abaixo.

### 9.1 Passo obrigatório e novo: configurar a chave secreta no Vercel

Sem este passo, os botões "Nova empresa" e "Novo atendente de caixa" aparecem na tela, mas dão erro ao tentar salvar (a própria mensagem de erro vai indicar isso).

1. No painel do Supabase do seu projeto, vá em **Project Settings → API**.
2. Copie o valor de **"service_role" key** (fica na mesma tela da "anon public" key que você já usou no `supabase-config.js` — mas **NUNCA** cole a service_role no `supabase-config.js` nem em nenhum arquivo do site! Essa chave é diferente da "anon" — ela dá acesso total ao banco, sem passar pelas regras de segurança. Ela só pode existir dentro do Vercel, no passo abaixo).
3. No painel do **Vercel**, abra o projeto → **Settings → Environment Variables**.
4. Adicione duas variáveis nesta tela (nome exatamente como abaixo, sem espaço):
   - `SUPABASE_URL` → cole a **Project URL** do seu Supabase (a mesma que está em `supabase-config.js`, sem `/rest/v1/` no final).
   - `SUPABASE_SERVICE_ROLE_KEY` → cole a chave "service_role" copiada no passo 2.
5. Salve, e depois faça um novo deploy (qualquer commit novo já dispara isso automaticamente — ou use o botão "Redeploy" no painel do Vercel na aba Deployments, no deploy mais recente) para a função passar a enxergar essas variáveis.

### 9.2 Rodar a migration nova no Supabase

Cole o conteúdo de `sql/009_etapa6_usuarios_papeis.sql` no **SQL Editor** do seu projeto Supabase (o mesmo onde você já rodou os arquivos anteriores) e execute. Ela é aditiva — não apaga nem altera nenhum dado que já existe.

### 9.3 O que existe hoje

- **Papéis dentro de uma empresa continuam sendo os dois de sempre por baixo dos panos** (`company_admin`/`company_user` no banco — não renomeei para não mexer em login que já existe), só que agora aparecem na tela como **"Gerente"** e **"Atendente de caixa"**, com permissão de verdade diferente entre os dois (antes os dois tinham exatamente o mesmo acesso):
  - **Gerente:** continua vendo e usando tudo, exatamente como sempre — Dashboard, Financeiro, Precificação, Configurações, e agora também a tela nova **Usuários**.
  - **Atendente de caixa:** só enxerga e usa Entradas, Saídas, Insumos e Produtos (Fichas Técnicas). Tudo o mais fica bloqueado — tanto escondido no menu quanto recusado pelo próprio banco (RLS), não é só uma tela escondida.
- **Tela nova "Usuários"** (`#/usuarios`, só para Gerente): lista quem tem acesso à empresa (nome, e-mail, papel, cadastrado em, último acesso) e o botão **"+ Novo atendente de caixa"** (nome, e-mail, senha inicial).
- **Botão "+ Nova empresa"** na tela Empresas do Admin Flynow: cadastra a empresa e já cria o primeiro usuário dela (sempre Gerente) numa única etapa.
- **"Lançado por"**: Entradas, Saídas e Produtos passam a mostrar, abaixo da descrição, quem registrou aquele lançamento (só aparece em lançamentos feitos a partir de agora — os antigos não têm essa informação, e o sistema nunca inventa um autor que não existe).

**Uma decisão que tomei e quero deixar clara:** para o Atendente de caixa conseguir mesmo "cadastrar produtos" (como você pediu), ele também precisa enxergar a tela de **Insumos** — sem isso, ele ficaria travado sempre que um produto novo precisasse de um ingrediente que ainda não existe no sistema. Então o acesso dele ficou: Entradas, Saídas, Insumos e Produtos. Serviços ficou como **só leitura** para ele (consegue vender um serviço já cadastrado, mas só o Gerente cria/edita o catálogo de serviços) — se quiser que eu ajuste esse recorte, é só pedir.

### 9.4 Arquivos alterados/criados nesta rodada

**Novos:**
- `sql/009_etapa6_usuarios_papeis.sql`
- `api/criar-usuario.js` (a função de servidor)
- `js/render-usuarios.js`
- `tests/test-etapa6-2-usuarios-papeis.js`
- `tests/test-etapa6-2-render.js`

**Alterados:**
- `js/utils.js`: nova função `chamarApiCriarUsuario()` (chama `api/criar-usuario.js`, usada tanto pelo Admin Flynow quanto pelo Gerente).
- `js/store.js`: nova entrada `usuariosEmpresa` no estado (carregada em `_carregarDoSupabase`), `Store.nomeUsuario()`, `Store.criarAtendente()`; `entradas`/`saidas`/`fichas` passaram a mapear o campo novo `criadoPor`.
- `js/store-admin.js`: novo `AdminStore.criarEmpresaComGerente()`.
- `js/render-admin-empresas.js`: botão e formulário "+ Nova empresa"; rótulos de papel atualizados (Gerente/Atendente de caixa).
- `js/render-entradas.js`, `js/render-saidas.js`, `js/render-fichas.js`: mostram "Lançado por"/"Cadastrado por" quando existir.
- `js/app.js`: novo `GERENTE_NAV_GROUP` (item "Usuários"), novo `ATENDENTE_NAV_GROUPS` (menu restrito), guarda de rota para o Atendente em `render()`, novo `App._entrarAreaGerente()`, nova entrada em `TITULOS`.
- `js/auth.js`: rótulo do papel na barra lateral virou Gerente/Atendente de caixa/Admin FLYNOW.
- `index.html`: 1 `<script>` novo (`render-usuarios.js`), todos os `?v=17` viraram `?v=18`.
- `README.md` (este arquivo).

**Nada foi removido, renomeado ou teve o comportamento alterado** para quem já é Gerente/`company_admin` hoje — o acesso dele continua exatamente o mesmo de antes. A única mudança de comportamento é para um usuário `company_user` já existente, que passa a ter acesso restrito a partir de agora (se você já tiver algum usuário `company_user` cadastrado que precisa continuar com acesso completo, promova-o a `company_admin` com um `update` no SQL Editor, igual ao passo 8.1).

### 9.5 Tabelas/RLS alteradas no banco (`sql/009_etapa6_usuarios_papeis.sql`)

- **Colunas novas** (nullable, aditivas): `entradas.criado_por`, `saidas.criado_por`, `fichas_tecnicas.criado_por` — preenchidas **automaticamente** por um gatilho no banco (não depende de nenhuma tela lembrar de mandar esse dado).
- **RLS mais restritiva para `company_user` (Atendente de caixa)** em: `custos_fixos`, `taxas`, `planejado`, `metas`, `reservas`, `contratos`, `contratos_parcelas`, `caixinhas`, `caixinhas_lancamentos` (bloqueado por completo) e `servicos` (só leitura). `entradas`, `saidas`, `categorias`, `clientes`, `fichas_tecnicas`, `fichas_tecnicas_itens`, `insumos`, `insumos_historico_precos` continuam com o acesso amplo de sempre.
- **Nova policy de INSERT em `companies`**, restrita a `is_flynow_admin()` — antes não existia NENHUMA forma de criar empresa pelo app, nem para o Admin Flynow.
- **Nova policy de INSERT em `users`** (defesa em profundidade — quem garante a permissão de verdade é a checagem dentro de `api/criar-usuario.js`, que usa a service role e por isso já ignora RLS): `flynow_admin` insere em qualquer empresa/papel; `company_admin` só insere na própria empresa, e só com papel `company_user` (nunca cria outro Gerente).

### 9.6 Testes realizados

- **`tests/test-etapa6-2-usuarios-papeis.js`** (Node, sem Supabase real — 30 verificações): a função `api/criar-usuario.js` de ponta a ponta, com um `fetch` falso simulando o Supabase — sem token → 401; método errado → 405; Atendente tentando criar qualquer usuário → 403; Gerente tentando criar usuário **fora da própria empresa** → 403 (isolamento); Gerente criando Atendente → sucesso, e o papel é **sempre forçado para `company_user`** mesmo se o pedido tentar outro papel; senha curta → 400; e-mail duplicado → 409; alguém que não é da FLYNOW tentando criar empresa nova → 403; `flynow_admin` criando empresa nova → sucesso, primeiro usuário sempre Gerente; **e o caso mais importante de todos: se a criação do login funcionar mas a criação do PERFIL falhar por qualquer motivo, o login é desfeito automaticamente** (nunca fica um usuário "fantasma" sem empresa). Mais `Store.criarAtendente`/`Store.nomeUsuario`/`AdminStore.criarEmpresaComGerente` contra um banco falso.
- **`tests/test-etapa6-2-render.js`** (Playwright, navegador real — 36 verificações): "Lançado por" aparece em Entradas/Saídas; menu do Gerente mostra "Usuários"; criar um Atendente pela tela funciona e aparece na lista na hora; erro da API (ex: e-mail duplicado) aparece no toast sem travar a tela; menu do Atendente mostra **só** as 4 rotas permitidas; Atendente é bloqueado (mensagem, não a tela em branco) em **todas as 14 rotas restantes** (Dashboard, Usuários, Financeiro, Precificação, Análise, Configurações, Admin Flynow); Atendente acessa normalmente as 4 rotas liberadas; Admin Flynow cria empresa nova pela tela e ela aparece na listagem na hora.
- **Suíte de regressão completa** (15 arquivos de teste ao todo, incluindo as 2 novas rotinas acima): **todas passando, 0 falhas** — nada quebrou nas Etapas 1-5, 6.1.

### 9.7 O que ainda precisa ser validado em produção

- Fazer o passo 9.1 (variáveis de ambiente no Vercel) — sem isso, os botões de criar usuário/empresa não funcionam.
- Rodar `sql/009_etapa6_usuarios_papeis.sql` no seu Supabase real.
- Criar uma empresa de teste pelo Admin Flynow ("+ Nova empresa") e conferir que o login do Gerente funciona de verdade (fazer logout e entrar com o e-mail/senha cadastrados).
- Logado como esse Gerente, criar um Atendente de caixa pela tela Usuários, e testar o login dele: confirmar que o menu dele mostra só Entradas/Saídas/Insumos/Produtos, e que tentar digitar `#/dashboard` (ou qualquer outra rota) na barra de endereço mostra a mensagem de bloqueio.
- **O teste que só dá pra fazer contra o Supabase real:** logado como Atendente de caixa, tentar consultar `contratos`, `metas`, `caixinhas` de outra empresa (ou até da própria empresa) diretamente pela API do Supabase (não só pela tela) e confirmar que o RLS recusa — os testes automatizados provam a lógica da aplicação, só um teste contra o banco real confirma que a policy está mesmo em vigor no seu projeto.
- Cadastrar uma Entrada/Saída/Produto com o Atendente logado e confirmar que "Lançado por" aparece certo quando o Gerente olhar depois.

## 10. Etapa 7.1 — Banco de dados e estrutura de Estoque

Primeira sub-etapa do módulo de Controle de Estoque (ver `FLYNOW GESTÃO - Etapa 7 Análise Técnica`, entregue e aprovada). Escopo desta rodada, e só isso: **banco de dados**. Nenhuma tela nova ainda — isso entra nas próximas sub-etapas (7.2 em diante).

### 10.1 O que rodar

No SQL Editor do seu Supabase, rode `sql/010_etapa7_estoque_banco.sql`. Não precisa de nenhuma variável de ambiente nova nem alteração no Vercel — é só banco.

### 10.2 O que mudou

- **Tabela nova `movimentos_estoque`**: histórico completo e **imutável** (nunca editado nem apagado) de toda entrada/saída/ajuste de estoque, de produto ou de insumo — a peça que faltava para o estoque parar de ser só um número sobrescrito e virar um histórico de verdade, com origem (compra/venda/consumo por ficha técnica/ajuste/perda/etc.), quantidade, saldo antes/depois e quem fez.
- **`fichas_tecnicas`** ganhou `tipo_produto` (`revenda`/`fabricado` — classificado automaticamente nos produtos já cadastrados, olhando se o produto já tem itens de ficha técnica ou não) e `estoque_minimo`/`estoque_maximo` (substituem o antigo `estoque_repor_em`, migrando o valor já cadastrado — a coluna antiga continua existindo por enquanto, só é trocada nas telas na Etapa 7.2).
- **`insumos`** ganhou saldo de estoque real (`estoque_qtd`, `estoque_minimo`, `estoque_maximo` — hoje `insumos` só guardava o retrato da última compra, não um saldo) e `fator_conversao_uso` (conversão entre a unidade de compra do insumo e a unidade usada na ficha técnica, ex: 1 kg = 1000 g — necessário pra Etapa 7.5 conseguir descontar insumo por receita com segurança).
- **`saidas`** ganhou `caixinha_lancamento_id` (prepara a Etapa 7.8: retirada de caixinha vai gerar Saída financeira automaticamente, mesmo padrão já usado em `entradas.venda_id`/`entradas.contrato_id`).
- **`users`** ganhou `funcao` (texto livre, ex: "Caixa", "Cozinha") — conforme sua decisão, o papel "Atendente de caixa" passa a aparecer como **"Colaborador"** na tela (o valor no banco continua `company_user`, mesmo princípio da Etapa 6.2), e esse campo novo é só organizacional — nunca é usado pra decidir permissão. **Pendência já identificada para a Etapa 7.2:** hoje a policy de UPDATE em `users` só permite a própria pessoa editar seu próprio cadastro (`id = auth.uid()`) — vou precisar de uma policy nova permitindo o Gerente editar a `funcao` de um Colaborador da própria empresa, sem abrir brecha para ele mudar papel/empresa de ninguém.

Nenhuma tabela existente foi removida, nenhuma coluna existente foi apagada, nenhum dado existente foi alterado (só preenchido automaticamente onde fazia sentido, como classificar produtos já cadastrados em revenda/fabricado).

### 10.3 Testes realizados

Diferente das etapas anteriores (que testam lógica de aplicação contra um banco falso em JavaScript), esta migration foi testada **contra um Postgres real** — subi um banco local, rodei as migrations 001 a 009 (o estado atual do seu banco) e só depois a 010, para garantir que ela realmente se aplica em cima do que já existe, sem depender de suposição:

- Migration roda sem erro do zero, e roda de novo sem erro (idempotente).
- Classificação automática `revenda`/`fabricado`: testado com um produto sem ficha técnica (classificado `revenda`) e um produto com insumo vinculado (classificado `fabricado`) — os dois vieram certos.
- Restrição "produto OU insumo, nunca os dois" em `movimentos_estoque`: testado tentando gravar os dois ao mesmo tempo (rejeitado) e nenhum dos dois (rejeitado).
- Quantidade sempre positiva: testado gravando quantidade zero (rejeitado).
- Preenchimento automático de "quem fez" (`criado_por`): testado, preenche sozinho sem a tela precisar mandar.
- **Isolamento entre empresas testado com RLS de verdade** (não só a lógica da aplicação): criei uma segunda empresa de teste e, logado como usuário da Empresa A, confirmei que ele só enxerga movimentos da própria empresa (nunca da B) e que uma tentativa de gravar um movimento na empresa errada é recusada pelo próprio banco.
- Imutabilidade do histórico: testado tentando editar e apagar um movimento já gravado — o banco recusa (silenciosamente, como uma linha que não existe pra você) porque não existe nenhuma policy de UPDATE/DELETE nessa tabela, de propósito.
- Suíte de regressão das Etapas 1-6.2 (parte em Node, sem depender de navegador): **todas passando** — nenhuma mudança de comportamento na aplicação, já que esta etapa é só banco.

### 10.4 Próximos passos

Depois de você rodar a migration, sigo para a **Etapa 7.2 (Cadastro de produtos e insumos)** — telas de estoque mínimo/máximo, o campo tipo de produto, saldo de insumo, e a policy nova de `users` para o Gerente editar a função do Colaborador.
- Depois dessa validação, aguardo sua confirmação para seguir para a próxima sub-etapa do roadmap SaaS.

## 11. Etapa 7.2 — Cadastro de produtos e insumos

Segunda sub-etapa do módulo de Estoque. Escopo: as **telas** passam a usar o que a Etapa 7.1 preparou no banco — tipo de produto, estoque mínimo/máximo, saldo de insumo — e a pendência de permissão identificada na etapa anterior (Gerente editar a função do Colaborador) foi resolvida.

### 11.1 O que rodar

No SQL Editor do seu Supabase, rode `sql/011_etapa7_cadastro_produtos_insumos.sql` (depois da 010, se ainda não tiver rodado). Depois, suba os arquivos `.js` alterados no GitHub (lista abaixo) — o Vercel publica sozinho em 1-2 minutos.

### 11.2 O que mudou

- **Produtos (Fichas técnicas)**: cada produto agora tem um **Tipo** — "Revenda" (comprado pronto, sem receita) ou "Fabricado" (tem receita, usa insumos) — escolhido ao criar e editável depois. A listagem ganhou uma coluna "Tipo" e o alerta de estoque baixo passou a considerar o novo campo **Estoque mínimo** (o antigo "Repor em" some da tela, mas o dado continua guardado por baixo, então nada se perde). O detalhe do produto ganhou tiles de Estoque mínimo/máximo e, quando o estoque está baixo, uma sugestão de quanto comprar para chegar ao máximo.
- **Insumos**: ganharam saldo de estoque de verdade — Estoque atual, mínimo e máximo, editáveis no cadastro. A listagem mostra o saldo e avisa quando algum insumo está no mínimo ou abaixo, e o menu lateral (item "Insumos") também ganhou o selo de alerta, do mesmo jeito que "Produtos" já tinha.
- **Vendas**: o campo de escolher o produto/serviço no lançamento de uma venda ganhou uma **busca** acima da lista — comum quando o catálogo cresce e rolar a lista fica ruim. É um filtro simples (esconde o que não combina com o texto digitado), não mexeu em nada da lógica de desconto de estoque ou de cálculo que já existia e é testada há várias etapas.
- **Usuários**: o papel antes chamado de "Atendente de caixa" agora aparece como **"Colaborador"** em toda a tela (o valor gravado no banco continua `company_user`, então nenhum login quebra). Colaboradores ganharam um campo **Função** (livre, ex: "Caixa", "Cozinha") — só organizacional, nunca interfere no que a pessoa pode acessar — que o Gerente cadastra na hora de criar o acesso ou edita depois pelo botão ✏️ na lista de Usuários.

### 11.3 Testes realizados

- **Automatizado, em Node** (`tests/test-etapa7-2-produtos-insumos.js`, 26 checks): as funções novas de cálculo (estoque baixo de produto com e sem o dado antigo "Repor em", estoque baixo de insumo, quanto comprar) e as operações de cadastro (criar/editar produto com tipo e estoque mínimo/máximo, criar/editar insumo com saldo, editar a função de um colaborador) contra um banco falso em memória — sem tocar no Supabase de verdade.
- **Automatizado, num navegador real** (`tests/test-etapa7-2-render.js`, 27 checks): a tela de Produtos mostrando os badges de tipo e o alerta de estoque baixo, o formulário de novo/editar produto com os campos novos, a mesma coisa para Insumos, a busca funcionando na tela de Vendas sem quebrar a seleção, e o fluxo completo de criar um Colaborador com Função e depois editar essa função pela lista de Usuários.
- **Regressão completa**: toda a suíte de testes das Etapas 1 a 6.2 (12 arquivos, mock em Node + navegador real) rodada de novo depois das mudanças — todos passando, incluindo dois ajustes de dois checks do teste da Etapa 6.2 que checavam o texto antigo "Atendente de caixa" (atualizados para "Colaborador", já que essa troca de rótulo foi intencional desta etapa).
- Continua sem testar RLS de verdade aqui (isso já foi validado à parte, direto contra Postgres real, na entrega da Etapa 7.1 — ver seção 10.3 acima — e a única policy nova desta etapa, `users_update_gerente`, foi testada lá: Gerente edita a função de um Colaborador da própria empresa, mas não consegue promovê-lo a Gerente nem editar ninguém de outra empresa).

### 11.4 Checklist para você validar na plataforma

1. Abra um produto existente e confira se ele apareceu classificado como "Revenda" ou "Fabricado" (automático, com base em já ter ou não itens de ficha técnica) — mude se estiver errado, em "Editar dados do produto".
2. Cadastre (ou edite) um produto com Estoque mínimo e máximo, deixe o estoque atual abaixo do mínimo, e confira: aparece o selo de alerta na lista de Produtos, o alerta no menu lateral, e a sugestão de quanto comprar no detalhe do produto.
3. Faça o mesmo teste em Insumos (estoque mínimo/máximo + alerta).
4. Numa venda nova, use o campo de busca acima da lista de produto/serviço e confirme que filtra certo e que a venda registra normalmente.
5. Crie um Colaborador novo já preenchendo a Função, depois edite a Função de um Colaborador existente pelo botão ✏️ na tela de Usuários.

### 11.5 Próximos passos

Com sua validação desta etapa, sigo para a **Etapa 7.3 (Entrada e saída de estoque)** — o formulário único de "Nova Entrada" com desconto/acréscimo automático de saldo, seguindo a ordem de implementação combinada.

## 12. Etapa 7.3 (parte 1) — Estoque exclusivo + preço de compra/venda/lucro automático

Depois da 7.2, você pediu ajustes adicionais nas telas de Estoque, Precificação, Caixinhas e Dashboard (ver `FLYNOW GESTÃO - Etapa 7 Ajustes` no seu Project, com a análise completa e as decisões que você confirmou). Esta é a primeira parte, que você aprovou para começar: um grupo de menu exclusivo para Estoque, e os campos de preço de compra/venda/lucro automático nos produtos de revenda. As próximas partes (Nova Entrada única, sinalização verde/vermelho + lista de compras, precificação por markup, caixinhas editáveis, Caixa Geral) seguem uma de cada vez, com sua validação entre elas.

### 12.1 O que rodar

No SQL Editor do seu Supabase, rode `sql/012_etapa7_produtos_revenda_preco_compra.sql`. Depois suba os arquivos `.js` alterados (lista abaixo) no GitHub — o Vercel publica sozinho.

### 12.2 O que mudou

- **Menu lateral:** "Insumos" e "Produtos" (antes "Fichas Técnicas") saíram de dentro do grupo "Precificação" e agora têm um grupo próprio, **"Estoque"** — exatamente o que você apontou que estava faltando. O grupo "Precificação" continua com Serviços, Taxas, Precificação e Simulador.
- **Produtos do tipo Revenda** (comprado pronto, sem receita) ganharam dois campos novos: **Preço de compra** e **Preço de venda** (esse já existia, era o antigo "preço atual" usado em Vendas — não duplicamos o dado). O **Lucro** aparece automaticamente (venda − compra), tanto em R$ quanto em % — e essa porcentagem já é calculada **sobre o custo** (markup), como você pediu, não sobre o preço de venda. Produtos do tipo Fabricado continuam sem esses campos, porque o custo deles vem da ficha técnica (insumos), não de uma compra.
- Esses campos aparecem no cadastro de produto novo, na edição, na listagem (coluna "Lucro") e no detalhe do produto (seção "Compra e venda") — sempre escondidos automaticamente quando o produto é do tipo Fabricado, para não confundir.

### 12.3 Testes realizados

- **Automatizado, em Node** (`tests/test-etapa7-3-produtos-revenda.js`, 15 checks): a fórmula de lucro (R$ e % sobre o custo), incluindo os casos de dado faltando, compra igual a zero (sem dividir por zero) e lucro negativo (venda abaixo do custo — o sistema não esconde isso); e o cadastro/edição de produto persistindo os campos novos sem apagar o que já existia.
- **Automatizado, num navegador real** (`tests/test-etapa7-3-estoque-render.js`, 17 checks): o grupo "Estoque" aparecendo no menu com exatamente Produtos e Insumos dentro; a coluna Lucro na listagem (calculada para revenda, travessão para fabricado); o formulário de novo produto e o de editar mostrando/escondendo os campos de compra e venda conforme o tipo escolhido; e o detalhe do produto mostrando (ou não) a seção "Compra e venda" corretamente.
- **Regressão completa**: os 12 arquivos de teste das Etapas 1 a 7.2 rodados de novo depois da mudança de menu — todos passando, confirmando que mover Produtos/Insumos de grupo não quebrou nenhuma badge, rota ou teste que dependia deles.

### 12.4 Checklist para você validar na plataforma

1. Veja se o menu lateral agora mostra um grupo "Estoque" com Produtos e Insumos.
2. Cadastre (ou edite) um produto de Revenda com preço de compra e de venda, e confira se o lucro aparece certo na listagem e no detalhe do produto.
3. Confirme que um produto Fabricado não mostra os campos de compra/venda em lugar nenhum.

### 12.5 Próximos passos

Com sua validação, sigo para o próximo bloco combinado: unificar "Nova Entrada" e "Nova Venda" num só formulário (item opcional, cliente, semana automática, taxas/desconto opcionais).

## 13. Etapa 7 Ajustes, parte 2 — "Nova entrada" única

Você reforçou o pedido (mostrando sua planilha de referência: Data, Semana, Categoria, O que foi vendido, Quantidade, Cliente, Descrição, Valor, Pagamento, Taxas) de ter uma única forma de lançar uma entrada, no lugar dos dois botões separados "Nova venda" e "Nova entrada simples". Esta parte entrega exatamente isso.

### 13.1 O que rodar

No SQL Editor do seu Supabase, rode `sql/013_etapa7_entrada_unica.sql`. Depois suba os arquivos `.js` alterados no GitHub — o Vercel publica sozinho.

### 13.2 O que mudou

- A tela de Entradas agora tem **um único botão: "+ Nova entrada"**. Os antigos "🧾 + Nova venda" e "+ Nova entrada simples" saíram — o "Registrar uma venda" do Dashboard também foi atualizado para abrir o mesmo formulário novo.
- O formulário novo tem: **Data** (hoje, editável), **Semana** (calculada sozinha a partir da data — só o número, do jeito que você já usava na sua planilha), **Categoria**, **"O que foi vendido"** (busca/seleciona um produto já cadastrado — opcional, pode deixar em branco para um recebimento sem produto vinculado, como um aporte), **Quantidade** e **Status** (aparecem só quando um produto é escolhido), **Cliente** (digitado livremente, sem precisar cadastrar cliente antes), **Descrição**, **Valor** (calculado sozinho como preço de venda × quantidade, menos o desconto informado — mas sempre editável depois, à mão), **Forma de pagamento**, **Taxas** (opcional) e **Desconto** (opcional).
- **Quando um produto é escolhido**: o lançamento continua virando uma Venda por trás (mesmo motor de sempre) — por isso o estoque é baixado automaticamente e os indicadores de nº de vendas/ticket médio/produtos mais vendidos continuam corretos, exatamente como já era.
- **Quando nenhum produto é escolhido**: vira uma Entrada simples, sem efeito nenhum no estoque.
- A listagem de Entradas ganhou as colunas **Semana**, **Item** e **Qtd** (além das que já existiam), para você ver de relance o que foi lançado — igual à sua planilha.
- "Taxas" é só informativo (não muda o valor lançado, é uma lembrança de quanto foi cobrado de taxa da maquininha, por exemplo). "Desconto" já deve estar refletido no campo Valor final — fica guardado à parte só de lembrete.

### 13.3 Testes realizados

- **Automatizado, em Node** (`tests/test-etapa7-3-entrada-unica-store.js`, 27 checks): o cálculo da semana a partir de uma data; uma venda com item guardando cliente/categoria/descrição/taxas/desconto e gerando a Entrada automaticamente com esses mesmos dados; o mesmo fluxo para uma venda fiado (a entrada só nasce no recebimento); uma entrada sem item não mexendo em estoque; e a persistência de tudo isso no banco.
- **Automatizado, num navegador real** (`tests/test-etapa7-3-entrada-unica-render.js`, 22 checks): o botão único substituindo os dois antigos; o toggle de Quantidade/Status ao escolher um item; o cálculo automático do valor (e a redução pelo desconto); o valor continuando editável; o aviso de estoque baixo no form; salvar com item baixando estoque e aparecendo certo na listagem; salvar sem item não mexendo em estoque.
- **Regressão completa**: os 19 arquivos de teste anteriores rodados de novo — todos passando. Dois testes antigos (`test-etapa5-ajuste7-render.js`, `test-etapa7-2-render.js`) tiveram checagens pontuais atualizadas porque testavam diretamente os botões "Nova venda"/"Nova entrada simples", que foram intencionalmente substituídos pelo botão único — a mesma lógica de "teste desatualizado por uma mudança de tela intencional" já usada na 7.2 com a renomeação para "Colaborador".

### 13.4 Checklist para você validar na plataforma

1. Veja se a tela de Entradas agora mostra só o botão "+ Nova entrada".
2. Registre uma entrada COM produto escolhido: confira se o valor calcula sozinho, se dá pra editar, se o estoque desconta, e se a linha aparece na listagem com Semana/Item/Quantidade certos.
3. Registre uma entrada SEM produto (deixando "O que foi vendido" em branco): confira que ela aparece normalmente e não mexe em nenhum estoque.

### 13.5 Próximos passos

Com sua validação, sigo para o próximo bloco: sinalização verde/vermelho de estoque + lista de compras automática.

## 14. Etapa 7 Ajustes, parte 3 — Estoque separado da Precificação (Movimentações, Controle, Lista de Compras)

Você mandou o print da sua própria planilha de controle de estoque (4 abas: Cadastro, Movimentações do Estoque, Controle de Estoque, Lista de Compras) e pediu para o app seguir essa mesma lógica, separada de vez da tela de Precificação. Esta entrega completa as 4 abas.

### 14.1 O que rodar

No SQL Editor do seu Supabase, rode `sql/014_etapa7_movimentacoes_lojas.sql`. Depois suba os arquivos alterados no GitHub — o Vercel publica sozinho.

### 14.2 O que mudou

- O grupo de menu **"Estoque"** agora tem 5 telas: **Produtos** e **Insumos** (o "Cadastro" — já existiam), e 3 novas: **Movimentações**, **Controle de Estoque** e **Lista de Compras**.
- **Movimentações do Estoque**: um histórico de toda entrada, saída, ajuste de contagem e transferência de estoque, de qualquer produto ou insumo. Você registra um movimento escolhendo o item, a quantidade (ou, no caso de "Ajuste", a nova contagem física — o sistema calcula a diferença sozinho), e opcionalmente uma loja e um motivo. **Toda venda também aparece aqui automaticamente** — a baixa de estoque de uma venda sempre deixa um rastro completo, não é mais um número que muda sem explicação.
- **Sobre "Transferência de loja"**: como você confirmou, o estoque continua sendo um número só por empresa (não é dividido por loja) — "loja" é só uma etiqueta de rastreio (de onde saiu, para onde foi), sem separar o saldo. Se no futuro você precisar do saldo separado de verdade por loja, isso é um projeto à parte, maior, que a gente desenha quando for a hora.
- **Controle de Estoque**: uma lista única com todo produto de revenda e insumo que tem estoque controlado, mostrando a quantidade atual, se está "Precisa repor" ou "Estoque ok", e o custo do estoque parado (quantidade × custo unitário), com o total geral no topo — igual à sua planilha. Produtos fabricados aparecem na lista (para você ver a quantidade), mas sem custo próprio — o custo deles já está contado nos insumos que os compõem.
- **Lista de Compras**: para cada insumo e produto de revenda com estoque máximo cadastrado, calcula quanto comprar (estoque máximo − atual, nunca negativo) e o valor estimado dessa compra, com o total geral no topo. Produtos fabricados não entram aqui — ninguém compra um fabricado pronto, só os insumos dele (que já estão na lista).
- A categoria sugerida ao cadastrar um insumo ganhou as opções que você usa na sua planilha (Perecíveis, Carnes, Verduras), além das que já existiam — continua sendo só uma sugestão, você pode digitar qualquer categoria.

### 14.3 Testes realizados

- **Automatizado, em Node** (`tests/test-etapa7-4-estoque-separado-store.js`, 22 checks): cadastro de lojas; os 4 tipos de movimento (entrada soma, saída subtrai, ajuste calcula a diferença da recontagem, transferência não muda o saldo total mas fica registrada); e a rastreabilidade completa — uma venda gera automaticamente um movimento de saída, e excluir a venda gera o estorno.
- **Automatizado, num navegador real** (`tests/test-etapa7-4-estoque-separado-render.js`, 24 checks): as 5 telas no menu; cadastro rápido de loja; os toggles do formulário de movimento (Quantidade x Nova contagem, Loja única x origem/destino); um movimento de entrada realmente somando no estoque e aparecendo na listagem; a tela de Controle de Estoque com o status e custo corretos; a Lista de Compras calculando "Comprar" certo e excluindo produtos fabricados.
- **Regressão completa**: os 21 arquivos de teste anteriores rodados de novo — todos passando. Duas checagens em testes antigos (`test-etapa6-2-render.js`, `test-etapa7-3-estoque-render.js`) foram atualizadas porque contavam o número exato de itens do grupo "Estoque"/rotas do Colaborador, que cresceu de propósito com as 3 telas novas.

### 14.4 Checklist para você validar na plataforma

1. Veja se o menu "Estoque" agora mostra as 5 telas.
2. Cadastre uma loja e registre um movimento de Entrada de um insumo: confira se o estoque aumenta e se o movimento aparece na listagem.
3. Abra Controle de Estoque e Lista de Compras: confira se os números batem com o que você espera (estoque atual, status, quanto comprar).

### 14.5 Próximos passos

Com sua validação, sigo para o próximo bloco combinado: a precificação por markup (custos fixos automáticos, custos adicionais editáveis direto na Precificação, posicionamento configurável por empresa) e as Caixinhas editáveis com retirada gerando Saída automática.

## 15. Ajustes pós-Etapa 7.3 — Precificação sobre custo, revenda sem insumos, filtro de produtos, exportação da Lista de Compras e Caixinha gerando Saída real

Você mandou uma lista com 6 ajustes de uma vez. Todos foram implementados diretamente (são refinamentos de coisas já existentes, sem decisão nova a tomar), exceto onde marcado.

### 15.1 O que rodar

No SQL Editor do seu Supabase, rode `sql/015_ajuste_precificacao_caixinhas.sql`. Depois suba os arquivos alterados no GitHub — o Vercel publica sozinho.

### 15.2 O que mudou (um item por ponto da sua lista)

1. **"Fichas Técnicas" de volta na Precificação** — voltou como atalho dentro do menu "Precificação" (é a mesma tela de "Produtos" que já existe em "Estoque" — agora tem os dois caminhos, cada um com o nome que faz sentido no contexto).
2. **Revenda não usa insumos** — a ficha técnica de um produto de Revenda não mostra mais a seção de Insumos (nem o botão de adicionar). Em "Custos adicionais do produto", só aparecem os campos **Taxas** e **Outros** (Embalagem e Frete somem, já que o produto é comprado pronto). Produto Fabricado continua igual, com os 4 campos e a seção de insumos completa.
3. **Filtro por tipo em Produtos** — a tela de Produtos ganhou um seletor (Todos / Fabricado / Revenda) para filtrar a lista.
4. **Margem sobre o custo, não sobre o preço** — o campo "Margem de lucro desejada" na Precificação agora calcula o preço sugerido em cima do custo do produto (ex: custo R$10, margem 50% = preço R$15), e não mais "de trás para frente" a partir do preço final. Isso muda o preço sugerido de todo produto que já tinha margem cadastrada — vale conferir os preços depois de publicar. Essa mudança de fórmula está isolada em `Calc.calcularPrecoSugerido` (js/calculos.js) e todo o app (Precificação, Análise Gerencial, Dashboard, exportação em Excel) passou a usar o mesmo número de margem, calculado num único lugar.
5. **Exportar a Lista de Compras** — a tela ganhou dois botões, "Exportar PDF" e "Exportar Excel", com a mesma lista que aparece na tela (produto, estoque atual/máximo, quanto comprar, valor estimado).
6. **Retirada de caixinha gera Saída real** — até aqui, os lançamentos das 4 Caixinhas eram só um controle interno (nunca tocavam nas Entradas/Saídas reais, por decisão explícita da Etapa 5). Agora, toda vez que você registra uma **retirada** (saída) em qualquer caixinha, uma **Saída real** também é criada automaticamente em "Saídas" (com uma tag "🧰 caixinha" que leva de volta para "4 Caixinhas"). A **divisão da semana** (entrada) continua sem duplicar nada — senão o dinheiro contaria em dobro. Se você excluir o lançamento da caixinha depois, a Saída real **não é apagada** — só perde o vínculo com a caixinha (mesmo princípio já usado com vendas e contratos: dinheiro que já saiu não some do seu controle de caixa sem você decidir isso direto em Saídas).

### 15.3 Testes realizados

- **Automatizado, em Node** (`tests/test-ajuste8-precificacao-caixinhas-store.js`, 18 checks): a nova fórmula de preço/margem com e sem percentuais embutidos, inclusive o caso de erro (percentuais ≥ 100%); uma retirada de caixinha gerando a Saída real vinculada com o valor e a descrição certos; a divisão da semana (entrada) confirmando que NÃO gera nada; e excluir o lançamento de caixinha desvinculando (sem apagar) a Saída real.
- **Automatizado, num navegador real** (`tests/test-ajuste8-precificacao-caixinhas-render.js`, 18 checks): o atalho duplicado de Fichas Técnicas no menu (sem duplicar o contador de alerta); a ficha de revenda escondendo insumos e mostrando só Taxas/Outros, com a ficha fabricada continuando normal; o filtro por tipo na lista de Produtos; o preço sugerido com a nova fórmula na tela de Precificação; e os botões de exportar na Lista de Compras.
- **Regressão completa**: todos os arquivos de teste anteriores rodados de novo — todos passando. Uma checagem em teste antigo (`test-etapa5-ajuste6-render.js`) foi atualizada porque testava explicitamente que a retirada de caixinha NÃO afetava Saídas reais — exatamente o comportamento que você pediu para mudar agora (documentado inline no teste).

### 15.4 Checklist para você validar na plataforma

1. Confira se "Fichas Técnicas" aparece no menu dentro de "Precificação" (além de "Produtos" em "Estoque").
2. Abra um produto de Revenda e confira se não tem mais a seção de Insumos, e se "Custos adicionais" mostra só Taxas e Outros.
3. Na lista de Produtos, teste o filtro por tipo.
4. Na Precificação de um produto, confira se o preço sugerido bate com "custo × (1 + margem%)" — os preços sugeridos vão mudar em relação ao que você via antes.
5. Na Lista de Compras, teste os botões de exportar PDF e Excel.
6. Registre uma retirada em qualquer caixinha e confira se ela aparece também em "Saídas" com a tag "🧰 caixinha".

### 15.5 Próximos passos

Com sua validação, sigo para o restante do bloco combinado que ainda falta: custos fixos automáticos e posicionamento configurável (Econômico/Padrão/Premium) na Precificação, e o restante das Caixinhas editáveis.

## 16. Ajustes pós-Ajuste 8 — Categoria automática, exclusão de usuários, categoria de produto cadastrável, "Cadastre seu produto", lembrete de custo fixo e menu reorganizado

Nova lista de 6 ajustes, recebida logo depois da entrega do bloco anterior (item 15). Implementados diretamente, com uma ressalva sobre o menu (ver 16.2, ponto 6).

### 16.1 O que rodar

No SQL Editor do seu Supabase, rode `sql/016_ajuste_categorias_produto_custofixo_data.sql` (cria a tabela de categorias de produto e o campo de data de vencimento em Custos Fixos). Depois suba os arquivos alterados no GitHub — o Vercel publica sozinho.

### 16.2 O que mudou (um item por ponto da sua lista)

1. **Categoria da entrada "puxada" do cadastro do produto** — em "Nova entrada", ao escolher um produto, a Categoria é preenchida sozinha com a categoria já cadastrada nesse produto (ex: escolheu um produto de categoria "Bebidas" → a entrada já entra classificada em "Bebidas"). Se essa categoria financeira ainda não existir na sua lista de Categorias, ela é criada na hora. Continua editável: se você trocar a categoria manualmente, essa escolha não é sobrescrita depois.
2. **Gerente e Admin podem excluir usuários** — na tela de Usuários, Colaboradores agora têm um botão 🗑️ ao lado do de editar função. O Gerente só pode excluir Colaboradores (nunca outro Gerente); o Admin FLYNOW (na área administrativa, "Empresas → usuários") pode excluir qualquer usuário de qualquer empresa, menos a si mesmo. Excluir remove o acesso da pessoa ao sistema, mas **nunca apaga** os lançamentos que ela já fez (entradas, saídas, produtos cadastrados) — eles continuam existindo, só deixam de mostrar o nome dela como responsável, mesmo princípio já usado em todo o resto do sistema.
3. **Categoria de produto virou cadastro + lista suspensa** — a tela de Categorias ganhou uma terceira seção, "Categorias de produto" (ex: "Espetinhos", "Bebidas"), com o mesmo cadastrar/excluir das outras. Ao criar ou editar um produto em Fichas Técnicas, o campo Categoria deixou de ser texto livre e virou uma lista suspensa alimentada por esse cadastro. Um produto que já tinha uma categoria antiga (texto livre, sem estar cadastrada) continua mostrando essa categoria como opção selecionada — nada foi trocado por baixo dos panos.
4. **"Cadastre seu produto"** — o botão e o título do formulário que antes diziam "Nova ficha técnica" agora dizem "Cadastre seu produto" (a tela e a rota continuam as mesmas, chamadas de "Produtos"/"Fichas Técnicas" no menu).
5. **Lembrete de vencimento em Custos Fixos** — o cadastro de custo fixo ganhou um campo opcional "Data de vencimento". Quando faltar 7 dias ou menos para essa data (ou se ela já passou), um alerta aparece em "Análise Gerencial de Produtos" e no Dashboard, e a própria listagem de Custos Fixos mostra uma tag (ex: "em 3d" ou "atrasado há 2d") ao lado da data. Depois de pagar, é só atualizar a data para o próximo vencimento.
6. **Menu lateral reorganizado nos 6 grupos pedidos** — Painel Gerencial (Dashboard, 4 Caixinhas, Contratos, Análise Gerencial de Produtos, Relatórios), Fluxo de Caixa (só Entradas e Saídas agora), Estoque (sem mudança), Precificação (Taxas e Despesas, Fichas Técnicas, Precificação, Simulador), Cadastros (Categorias, Custos Fixos, Planejado x Realizado, Serviços) e Configurações (Configurações Gerais + Usuários, agora no mesmo grupo). **Duas telas não estavam na sua lista — Clientes e Relatórios** — e precisei decidir onde colocá-las: Clientes foi para "Cadastros" (por ser um cadastro/registro, como os outros itens desse grupo) e Relatórios ficou em "Painel Gerencial", logo depois de Análise Gerencial de Produtos (por ser outra visão gerencial do negócio). São fáceis de mover se você preferir outro lugar — é só avisar.

### 16.3 Testes realizados

- **Automatizado, em Node** (`tests/test-ajuste9-lista6-store.js`, 34 checks): categoria de entrada encontrada/criada a partir do nome do produto (sem duplicar por causa de maiúscula/minúscula); cadastro de categorias de produto (criar, encontrar por nome, bloqueio de exclusão quando em uso por um produto); exclusão de usuário chamando a função de servidor certa e atualizando a lista local, inclusive o caso de erro de permissão não sendo escondido; custo fixo persistindo a data de vencimento; e os alertas de vencimento próximo/atrasado sendo gerados corretamente (e não gerados quando não há data).
- **Automatizado, num navegador real** (`tests/test-ajuste9-lista6-render.js`, 23 checks): os 6 grupos do menu na ordem e com os itens certos; a categoria da entrada sendo preenchida sozinha ao escolher um produto (e não sobrescrevendo uma escolha manual); o select de categoria de produto no cadastro e na edição; o botão/título "Cadastre seu produto"; a seção de Categorias de produto na tela de Categorias; o botão de excluir usuário (e sua ausência para o próprio usuário logado); o campo de data em Custos Fixos e o aviso de vencimento na listagem e em Análise Gerencial.
- **Regressão completa**: todos os 27 arquivos de teste (25 anteriores + os 2 novos) rodados de novo, todos passando. Dois ajustes mecânicos foram feitos nos testes existentes para acomodar a tabela nova (`categorias_produto`): os bancos falsos usados pelos testes de Store (6 arquivos) ganharam essa tabela na lista, e `Store.get()` passou a inicializar `categoriasProduto` como lista vazia quando ausente (mesmo padrão já usado para `lojas`/`movimentosEstoque`), para nenhum teste ou tela antiga quebrar por não conhecer o campo novo.

### 16.4 Checklist para você validar na plataforma

1. Registre uma "Nova entrada" escolhendo um produto e confira se a Categoria já vem preenchida sozinha.
2. Na tela de Usuários, exclua um Colaborador de teste e confira que os lançamentos dele continuam existindo.
3. Cadastre uma categoria de produto nova em Categorias, depois confira se ela aparece na lista suspensa ao cadastrar/editar um produto.
4. Confira se o botão agora diz "Cadastre seu produto".
5. Cadastre um custo fixo com data de vencimento próxima (poucos dias) e confira o aviso em Custos Fixos e em Análise Gerencial de Produtos.
6. Percorra o menu lateral e confira se os 6 grupos e a posição de cada item batem com o que você pediu — em especial onde ficaram Clientes e Relatórios (ver 16.2, ponto 6).

### 16.5 Próximos passos

Seguindo para o restante do bloco combinado (custos fixos automáticos e posicionamento configurável na Precificação, e o restante das Caixinhas editáveis), assim que você validar este lote.

## 17. Importação de produtos por planilha (Excel/CSV)

Pedido: "preciso que tenha um botão de upload onde eu possa puxar os produtos de um excel ou PDF". Você confirmou (quando eu perguntei qual formato bate com seus arquivos reais) que o formato de verdade é **Excel/CSV com colunas** — então foi isso que entrou nesta entrega. Ficou de fora **importação de PDF**, explicado no ponto 17.4.

### 17.1 O que rodar

Nenhum SQL novo — esta funcionalidade só cria produtos usando o mesmo caminho que o cadastro manual já usa (tabela `fichas_tecnicas`). Basta subir os arquivos alterados no GitHub, o Vercel publica sozinho.

### 17.2 O que mudou

Na tela de Produtos (Fichas Técnicas), apareceu um botão **"⬆️ Importar produtos"** ao lado de "Cadastre seu produto" (e também aparece quando a lista de produtos está vazia). Ao clicar:

1. **Upload** — você escolhe um arquivo `.xlsx`, `.xls` ou `.csv`.
2. **Conferência do mapeamento** — o sistema lê os cabeçalhos da planilha e tenta adivinhar sozinho qual coluna é qual (Nome, Categoria, Tipo, Preço de venda, Preço de compra, Estoque atual/mínimo/máximo, Fornecedor, Código, Unidade de venda). Você vê essa sugestão numa tela de conferência, com uma prévia das primeiras linhas, e pode corrigir qualquer coluna antes de confirmar — nada é importado sem você conferir.
3. **Importação** — ao confirmar, cada linha da planilha vira um produto, do mesmo jeito que se você tivesse cadastrado manualmente. Preços em formato brasileiro (`"12,50"`, `"R$ 12,50"`, `"1.234,56"`) são reconhecidos automaticamente, assim como "Fabricado"/"Revenda" no campo Tipo. Linhas sem nome de produto são ignoradas (e contadas no resultado). Ao final, aparece um resumo: quantos produtos novos entraram, quantos já cadastrados foram atualizados e quantas linhas foram ignoradas.

**Nome repetido agora sobrepõe o cadastro (a seu pedido).** Se a planilha tiver um produto com o mesmo nome de um que você já cadastrou, o produto existente é **atualizado** com os dados da planilha, em vez de virar um segundo produto duplicado. Duas linhas com o mesmo nome dentro do próprio arquivo também se sobrepõem entre si (a última linha do arquivo é quem vale no final). Um cuidado que mantive: só as colunas que você de fato mapeou são sobrescritas — se, por exemplo, sua planilha não tiver uma coluna de "Estoque máximo", esse dado do produto existente não é apagado só porque a planilha não trouxe essa informação.

### 17.3 Testes realizados

- **Automatizado, num navegador real** (`tests/test-importar-produtos-render.js`, 24 checks): botão de importar presente na tela de Produtos; upload de um `.xlsx` real gerando a tela de mapeamento com auto-mapeamento correto (inclusive não confundindo Preço de venda com Preço de compra) e o aviso de que nome repetido sobrepõe; confirmação da importação criando/atualizando as fichas certas, com conversão correta de "Revenda"/"Fabricado" e de preço em formato BR ("12,50" → 12.5); linha sem nome sendo ignorada; produto com nome já cadastrado sendo **sobreposto** (nunca duplicado), com os dados da última linha da planilha, e sem apagar uma coluna (estoque máximo) que a planilha não trouxe; upload de `.csv` funcionando pelo mesmo motor.
- **Regressão completa**: todos os arquivos de teste do projeto rodados de novo a cada mudança, sempre passando (ver seção 18 para a contagem atual).

### 17.4 Sobre importar de PDF

PDF ficou de fora desta entrega. O motivo: um PDF pode ser uma planilha exportada (com linhas e colunas bem definidas) ou pode ser um cardápio/texto livre (sem estrutura de tabela) — o jeito de "ler" cada um é bem diferente, e sem um arquivo real seu para testar eu corria o risco de o sistema extrair um preço ou custo errado sem avisar, o que fere um princípio que sigo à risca aqui: nunca inventar ou arriscar dado financeiro sem ter certeza. Se você ainda quiser essa opção, me manda um PDF de exemplo (pode estar com dados fictícios) que eu avalio se dá para fazer com segurança e volto com uma proposta.

## 18. Tabela de Produtos com mais colunas/cores + exclusão de vários produtos de uma vez

Pedido logo em seguida: "quero que nessa planilha eu consiga ver o preço de custo, preço de venda, lucro, estoque atual, estoque mínimo e estoque máximo de cada item. e que a coluna de estoque mínimo fique em um corzinha vermelho claro, e o máximo verde claro, e que cada categoria fique em uma cor dieferente (tons claros)", junto com "quero... que tenha a opção de excluir vários de uma vez só".

### 18.1 O que rodar

Nenhum SQL novo. Basta subir os arquivos alterados no GitHub.

### 18.2 O que mudou

Na tela de Produtos, a tabela agora mostra, para cada produto: Preço de custo, Preço de venda, Lucro, Estoque atual, Estoque mínimo e Estoque máximo (antes só aparecia "Custo total" e "Estoque"). Para produtos de Revenda, Preço de custo é o preço de compra; para produtos Fabricados, é o custo calculado a partir da ficha técnica (insumos + custos adicionais) — o Lucro é sempre venda menos custo, dos dois jeitos.

A coluna "Estoque mínimo" ganhou um fundo vermelho clarinho e a "Estoque máximo" um fundo verde clarinho, fixos (a cor da coluna não depende do valor — é só para você localizar essas duas colunas mais rápido no meio de tantos números). Cada categoria de produto agora tem uma cor de fundo diferente na etiqueta (tons claros, dentro de uma paleta de 10 cores) — a cor de cada categoria é sempre a mesma em qualquer tela, escolhida automaticamente pelo nome dela.

Também apareceu uma caixa de seleção (checkbox) em cada linha da tabela, mais uma no cabeçalho para marcar/desmarcar todas de uma vez. Ao marcar pelo menos um produto, surge uma barra com a contagem de selecionados e um botão **"🗑️ Excluir selecionados"**, que apaga todos de uma vez (com uma confirmação mostrando os nomes antes). A mesma trava de sempre continua valendo: um produto que já foi vendido não pode ser excluído (nem sozinho, nem numa exclusão em massa) — se algum dos selecionados estiver nessa situação, o sistema exclui os que pode e avisa quais não puderam ser excluídos, sem travar a operação inteira.

### 18.3 Testes realizados

- **Automatizado, num navegador real** (`tests/test-fichas-tabela-e-exclusao-multipla-render.js`, 21 checks): as 6 colunas novas aparecem na tabela; os valores de custo/venda/lucro batem tanto para um produto de Revenda quanto para um Fabricado sem insumos (custo zero); a coluna de Estoque mínimo tem o fundo vermelho clarinho certo e a de Estoque máximo o verde clarinho certo; dois produtos da mesma categoria têm exatamente a mesma cor de etiqueta e um produto de categoria diferente tem uma cor diferente; selecionar 2 produtos mostra a barra de seleção com a contagem certa; excluir selecionados remove os que podem ser excluídos e mantém intacto um produto que já foi vendido; o checkbox "selecionar todos" marca todas as fichas visíveis.
- **Regressão completa**: todos os 29 arquivos de teste do projeto (28 anteriores + este novo) rodados de novo, todos passando.

## 19. Insumo preparado (sub-receita / preparo interno)

Pedido: você percebeu que alguns insumos, na verdade, são **receitas próprias** — feitas internamente e depois usadas (ou divididas) em outros produtos. O exemplo que você deu foi a "Massa pronta de salgado": ela mesma tem uma receita (farinha, ovos, etc.), rende várias porções, e cada porção vira um salgado diferente. Outro exemplo seu foi o frango cozido desfiado, que vocês preparam em lote e depois dividem por grama entre várias receitas. Antes desta entrega, o sistema só sabia lidar com dois tipos de coisa: um **insumo comprado** (você compra X por R$Y de um fornecedor) e uma **ficha técnica/produto** (vendido ao cliente, com receita de insumos). Não existia um jeito de dizer "isto aqui é uma receita, mas não é vendida direto — ela é usada como ingrediente de outras receitas".

Antes de programar, te expliquei o que entendi e propus duas alternativas (colocar um campo "rendimento" direto na ficha técnica, ou criar um novo tipo de insumo "preparado") — você escolheu a segunda, por ficar mais parecido com o insumo pronto para uso em qualquer receita futura, inclusive precificando o custo por grama/unidade automaticamente. Você também escolheu que o rendimento pode ser medido em unidades OU peso/volume, dependendo do preparo (não uma regra única), e pediu para eu migrar automaticamente a "Massa pronta de salgado" que você já tinha cadastrado.

### 19.1 O que rodar

Antes de publicar esta versão, rode no SQL Editor do Supabase o arquivo **`sql/017_insumo_preparado.sql`** (idempotente — pode rodar mais de uma vez sem problema). Ele adiciona a coluna `tipo_origem` na tabela `insumos` e cria a tabela nova `insumos_itens_preparo` (a receita de cada preparo).

**Depois de publicar, você mesma precisa converter a "Massa pronta de salgado"** — eu não tenho acesso ao seu banco de dados real, então não consigo fazer essa migração por trás dos panos. É rápido: abra o produto "Massa pronta de salgado" na tela de Produtos, clique no botão **"🔁 Transformar em insumo preparado"** no fim da página, informe quanto a receita rende (ex: "rende 1.600 g" ou "rende 8 porções", como você preferir) e confirme. A receita (os mesmos insumos e quantidades que já estavam cadastrados) é copiada automaticamente — você não precisa recadastrar nada.

### 19.2 O que mudou

**Um novo tipo de insumo.** Ao cadastrar um insumo novo, agora você escolhe o "Tipo de origem": **🛒 Comprado pronto** (como sempre foi — você compra de um fornecedor) ou **🔁 Preparo interno** (uma receita/sub-receita feita por vocês). Essa escolha não pode ser mudada depois de criado o insumo, para não complicar a tela.

Para um insumo preparado, os campos mudam de sentido: em vez de "Quantidade comprada" e "Valor total pago", você informa **"Quantidade que a receita rende"** (ex: 1.600 g, ou 8 unidades) — e não existe mais "Fornecedor" nem "Data da compra", porque não é uma compra. O **custo nunca é digitado**: depois de criado, você adiciona os ingredientes da receita (a mesma tela de busca + quantidade + unidade que já existia nas fichas técnicas, agora dentro do próprio cadastro do insumo) e o sistema calcula sozinho o custo total (soma dos ingredientes) dividido pelo rendimento — exatamente como você pediu ("acho que dá pra ficar como insumo mesmo e precificar para saber o valor por grama").

**A "regra de ouro" agora vale em cadeia.** Já era assim: se o preço de um insumo muda, todo produto que usa esse insumo é avisado automaticamente para revisar o preço de venda. Agora isso também vale para insumos preparados, em quantos níveis forem necessários: se a farinha fica mais cara → a "Massa pronta de salgado" (que usa farinha) tem o custo recalculado sozinha → qualquer produto que usa a massa é avisado. Se você tiver um preparo que usa outro preparo como ingrediente (ex: um recheio composto que usa a massa pronta), a cadeia continua por quantos níveis for preciso, sempre automaticamente.

**Na listagem de Insumos**, um insumo preparado ganha uma etiqueta "🔁 Preparado" ao lado do nome, e a coluna "Compra" mostra "rende X" em vez de "X por R$Y" (e a coluna Fornecedor fica vazia, já que não é uma compra).

**Na ficha técnica**, apareceu o botão **"🔁 Transformar em insumo preparado"**, para o caso de você ter cadastrado um preparo por engano como se fosse um produto vendável (como aconteceu com a "Massa pronta de salgado"). Ele pede o rendimento total e copia a receita automaticamente. Duas proteções: (1) um produto que já foi vendido não pode ser convertido, pelo mesmo motivo que não pode ser excluído — para não perder o histórico da venda; (2) se a ficha tiver custos adicionais (embalagem/frete/taxas/outros) preenchidos, o sistema avisa que esse valor **não** é levado para o insumo preparado (esse conceito não existe lá, só a soma dos ingredientes) — nada é perdido silenciosamente, você só recebe o aviso.

### 19.3 Testes realizados

- **Automatizado, lógica do Store contra um banco falso** (`tests/test-insumo-preparado-store.js`, 34 checks): criação de insumo comprado (padrão) e preparado; um preparado novo nasce com custo zerado, sem fornecedor/data, receita vazia; adicionar ingredientes calcula o custo automaticamente (soma dos ingredientes); ficha técnica que usa um insumo preparado calcula o custo certo; preparo que usa outro preparo (2 níveis) calcula certo; mudar o preço de um ingrediente recalcula em cadeia (insumo → preparo → preparo de 2º nível → produtos que usam qualquer um deles), com histórico e notificação; proteção contra loop infinito numa referência circular entre dois preparados (o formulário evita isso na tela, mas o Store não trava mesmo que aconteça); bloqueio de remoção de um insumo usado como ingrediente de um preparo; remoção de ingrediente da receita; conversão de ficha técnica em insumo preparado (sucesso, aviso de custos adicionais ignorados, bloqueio quando o produto já foi vendido, exigência de informar o rendimento).
- **Automatizado, num navegador real** (`tests/test-insumo-preparado-render.js`, 24 checks): criar um insumo preparado pela tela (o formulário esconde fornecedor/valor/data e troca os rótulos ao escolher "preparado"); depois de salvar, o formulário reabre automaticamente já na tela de adicionar ingredientes; adicionar um ingrediente calcula o custo na hora e atualiza a lista; remover um ingrediente funciona; a listagem mostra a etiqueta "Preparado" e o texto "rende"; ao editar um preparado já existente, o tipo aparece fixo (não dá para mudar); o botão "Transformar em insumo preparado" na ficha técnica funciona de ponta a ponta (remove a ficha, cria o insumo com a receita copiada e o rendimento informado).
- **Regressão completa**: todos os 31 arquivos de teste do projeto (29 anteriores + estes 2 novos) rodados de novo, todos passando.

## 20. Importar relatório de entradas/saídas de outro sistema (Fluxo de Caixa)

Pedido: "eu quero que algum botão no sistema de fluxo de caixa onde eu posso colocar o relatorio de entradas e saidas (que pode ser de outro sistema) e cadastrar automaticamente no nosso sistema, com todos os dados". Você mandou como exemplo um relatório real de vendas em PDF (de outro sistema/POS usado pela Donana) e, quando perguntei, você confirmou: aceitar PDF, Excel e CSV; analisar linha a linha se é entrada ou saída (em vez de assumir um tipo fixo pro arquivo inteiro); cliente não identificado vira o texto "(não informado)"; detectar duplicidade pelo ID da linha e pular os repetidos; e você mencionou que esse sistema de origem já distingue relatórios do tipo Venda(entrada) e do tipo Saída.

**Uma decisão de projeto que tomei e quero deixar clara:** cada linha do relatório vira um lançamento financeiro simples — uma Entrada ou uma Saída — e não uma "Venda" com produto. O motivo é que o relatório de vendas que você mandou não traz o detalhamento de qual produto foi vendido em cada linha (só o total e a quantidade de itens), e inventar um produto genérico pra encaixar seria arriscar um dado que você não confirmou — o mesmo princípio de "nunca inventar/adulterar dado financeiro" que já segui no ponto 17.4. Se no futuro você tiver um relatório com o produto de cada venda, dá pra evoluir isso.

### 20.1 O que rodar

Antes de publicar esta versão, rode no SQL Editor do Supabase o arquivo **`sql/018_importacao_fluxo_caixa.sql`** (idempotente — pode rodar mais de uma vez sem problema). Ele adiciona a coluna `referencia_externa` nas tabelas `entradas` e `saidas`, e cria um índice único (por empresa) que impede duas linhas com a mesma referência — a trava contra duplicidade fica tanto na tela quanto no banco, mesmo padrão já usado em outras partes do sistema.

### 20.2 O que mudou

Nas telas de **Entradas** e de **Saídas**, apareceu um botão **"⬆️ Importar relatório"** ao lado do botão de "+ Nova entrada"/"+ Nova saída" (os dois abrem a mesma janela, porque um relatório pode trazer os dois tipos de lançamento juntos). Ao clicar:

1. **Upload** — você escolhe um arquivo `.pdf`, `.xlsx`, `.xls` ou `.csv`.
2. **Mapeamento de colunas** (só para Excel/CSV — um PDF no layout já validado pula direto pro passo 3) — o sistema tenta adivinhar sozinho qual coluna é Data, Valor, Tipo, Forma de pagamento, Cliente/Fornecedor, Descrição, Status e ID/Referência externa. Se a planilha não tiver uma coluna de Tipo, você escolhe um tipo padrão (Entrada ou Saída) pra aplicar a todas as linhas — mas ainda dá pra corrigir linha a linha no próximo passo.
3. **Conferência** — uma tela com uma linha por lançamento encontrado, mostrando Data, Cliente/Fornecedor, Forma de pagamento, Valor, **Tipo** (um menu editável, pra você corrigir se o sistema classificou errado) e Status. Uma caixinha "Importar" em cada linha já vem **desmarcada automaticamente** em duas situações: (a) a linha já foi importada antes (mesmo ID/referência — a trava contra duplicidade) ou (b) a linha tem um status diferente de "Paga"/concluída (ex: "Cancelada", "Pendente") — nesses casos o sistema nunca conta automaticamente como receita, só avisa e deixa você decidir. Quando o arquivo é um PDF que declara um total (como "Total em Vendas: R$ ..."), aparece um selo comparando esse total com a soma das linhas que o sistema encontrou, pra você confirmar que leu tudo certo antes de importar.
4. **Resultado** — quantas entradas e saídas entraram, quantas foram puladas por já terem sido importadas antes, quantas ficaram de fora por não estarem marcadas, e quantas linhas deram erro (data ou valor inválido).

**Formatos de PDF suportados nesta versão** (cada um validado com um arquivo real que você mandou, antes de entrar no sistema):
- **"Relatório de Vendas"** (colunas ID, Data, Hora, Cliente, Forma de pagamento, Total, Itens, Status) — o sistema leu as 265 linhas do seu relatório de exemplo corretamente, com o total batendo exatamente com o valor declarado no rodapé (R$ 14.814,33).
- **"Entradas e Saídas Listagem"** (o extrato do dia do seu outro sistema, com entrada e saída juntas) — colunas ID, Data+Hora, Referência (texto livre: "Venda", "Sangria", "Taxa delivery"...), Valor e Tipo. Você me avisou que "a saida ta como negativo, acho que no nosso sistema tem entrar posivito pois fica separado" — segui exatamente essa lógica: aqui é o **sinal do valor** que decide se a linha é Entrada ou Saída (negativo = saída), e o valor final sempre entra **positivo** no lançamento (já que aqui entradas e saídas ficam em telas/tabelas separadas). As linhas "Abertura Caixa"/"Fechamento Caixa" desse relatório não são lançamentos de verdade (são só o registro de abrir/fechar o caixa físico) — ficam de fora automaticamente, com um aviso contando quantas foram ignoradas, pra nunca sumirem sem explicação. O texto da coluna Referência (ex: "Venda", "Sangria") vira a Descrição do lançamento.

Se você mandar um PDF de outro sistema ou layout diferente desses dois, o sistema **avisa que não reconhece o formato** em vez de tentar adivinhar e arriscar importar algo errado — me manda um exemplo real que eu valido antes de liberar aquele formato também. Excel e CSV não têm essa limitação: qualquer planilha funciona, porque você confere/ajusta o mapeamento de colunas na hora.

**Duplicidade** é detectada pelo ID/código da linha no arquivo de origem (guardado como "referência externa" no lançamento). Reimportar o mesmo arquivo — ou um arquivo novo que tenha linhas de um período já importado antes — nunca duplica: as linhas repetidas vêm desmarcadas na conferência e, mesmo que de alguma forma fossem confirmadas, o banco de dados também recusa duas linhas com a mesma referência.

**Ajuste — "ele leu, mas não importou as saídas":** você relatou isso depois de importar o relatório "Entradas e Saídas Listagem". Investigando, as saídas TINHAM sido importadas certinho — o problema era só de navegação: (a) o botão "Concluir" sempre voltava pra tela de Entradas, mesmo quando você abriu a importação a partir de Saídas, e (b) o filtro de mês/ano de cada tela é independente e não acompanhava a data do relatório importado, então se o relatório era de um dia/mês diferente do que a tela estava mostrando, os lançamentos existiam mas ficavam fora de vista. Corrigido nos dois pontos: agora "Concluir" volta pra tela de onde você abriu o import, e o filtro de mês/ano dela já é ajustado pro período que acabou de entrar. Na mesma investigação também apareceu um segundo bug, este em CSV/Excel: uma data em dd/mm/aaaa com o dia menor ou igual a 12 (ex.: "10/08/2026") podia ser lida errado, como se fosse o formato americano mm/dd/aaaa, trocando dia e mês silenciosamente — também corrigido.

### 20.3 Testes realizados

- **Automatizado, lógica do Store contra um banco falso** (`tests/test-importacao-fluxocaixa-store.js`, 24 checks): `addEntrada`/`addSaida` persistindo e recarregando a referência externa; `Store.importarLancamentosFluxoCaixa` roteando corretamente entrada x saída; dedup pela mesma referência tanto entre duas chamadas separadas (simulando reimportar o mesmo arquivo) quanto contra lançamentos que já existiam antes; lançamentos sem referência externa nunca sendo tratados como duplicados entre si; validação de data/valor inválidos virando erro sem criar lançamento fantasma; cliente não informado caindo para "(não informado)".
- **Automatizado, num navegador real** (`tests/test-importacao-fluxocaixa-render.js`, 52 checks), usando PDFs gerados nos dois layouts validados com arquivos reais da Donana (a extração em si foi conferida à parte, direto contra os arquivos reais, antes de qualquer código de produção) e planilhas CSV de teste: botão presente em Entradas e em Saídas (cada um avisando de qual tela veio); upload de PDF ("Relatório de Vendas") pulando direto pra conferência; linha "Paga" vindo marcada e linha "Cancelada" vindo desmarcada por padrão; selo de conferência batendo com o total declarado no PDF; importação criando só as entradas marcadas, com cliente "(não informado)" quando não identificado; reimportar o mesmo PDF detectando as duplicatas e não duplicando nada; upload de CSV com coluna de Tipo caindo no mapeamento, com auto-mapeamento correto e roteamento por linha (Venda→Entrada, Saída→Saída); CSV sem coluna de Tipo oferecendo o seletor de tipo padrão; correção manual do Tipo de uma linha e desmarcar "Importar" funcionando antes de confirmar; PDF no layout "Entradas e Saídas Listagem" reconhecendo corretamente as linhas de Entrada e Saída (com o sinal do valor invertido pro nosso sistema), ignorando as linhas de abertura/fechamento de caixa e batendo com os totais de entradas e saídas declarados no rodapé do relatório; **e o ajuste de navegação**: importar a partir de Saídas guarda essa tela como origem, "Concluir" volta pra Saídas (não Entradas), o filtro de mês/ano de Saídas é atualizado pro mês do lançamento importado (usando uma data de outro mês, com dia ≤ 12, que também comprova a correção do bug de dia/mês trocado do CSV) e a saída recém-importada aparece de fato na tela, já no mês certo.
- **Regressão completa**: todos os 34 arquivos de teste do projeto rodados de novo, todos passando.

## 21. Baixar relatório de Fluxo de Caixa em PDF (dados já cadastrados no sistema)

Pedido, logo em seguida ao ponto 20: "quero que inclua tambem um botão para eu puxar o relatorio do dia de entradas e saidas, e do mês. e tambem na aba de dashboard". Diferente do botão "⬆️ Importar relatório" (que traz dados de **fora** pra dentro do sistema), este é o caminho inverso: baixa em PDF os lançamentos que **já estão cadastrados** no FLYNOW GESTÃO, pra você imprimir, guardar ou mandar pra alguém.

### 21.1 O que rodar

Nenhum SQL novo — usa os mesmos dados de Entradas e Saídas que já existem. Basta subir os arquivos alterados.

### 21.2 O que mudou

Nas telas de **Entradas**, **Saídas** e no **Dashboard**, apareceu um botão **"📄 Emitir relatório"**. Ao clicar, abre uma janela onde você **escolhe a data de início e a data final** do período que quer baixar — pode ser um único dia (mesma data nos dois campos) ou qualquer intervalo. Pra não precisar digitar toda vez, tem dois atalhos que preenchem os campos na hora: **"Hoje"** e **"Este mês"** (usa o mês que já está selecionado no filtro daquela tela) — depois é só clicar em "Gerar PDF".

**Ajuste:** na primeira versão desse recurso, só existiam os botões prontos "Relatório do dia" (sempre hoje) e "Relatório do mês" (sempre o mês da tela). Você pediu para poder "escolher o dia do relatorio ou do periodo que eu quero emitir" — por exemplo, pra baixar o relatório de um dia passado, não só de hoje. Esta janela com os dois campos de data resolve isso, mantendo os atalhos de hoje/mês só como um jeito rápido de preencher.

O PDF gerado traz:

- Um resumo no topo: Total de entradas, Total de saídas e o Resultado do período (fica em vermelho quando negativo).
- Uma tabela de Entradas e uma de Saídas do período escolhido, cada uma com Data, Categoria, Cliente/Descrição, Forma de pagamento e Valor.
- O nome da sua empresa, o período do relatório e a data em que foi gerado.

Se a data final vier antes da data de início, o sistema avisa e não gera nada. Se não houver nenhuma entrada nem saída cadastrada no período escolhido, o sistema também avisa em vez de gerar um PDF vazio.

### 21.3 Testes realizados

- **Automatizado, num navegador real** (`tests/test-relatorio-fluxocaixa-pdf-render.js`, 28 checks): botão "Emitir relatório" presente em Entradas, Saídas e Dashboard; a janela abre com os dois campos de data já preenchidos com hoje; o atalho "Este mês" preenche do primeiro ao último dia do mês certo, e gerar a partir dele inclui os lançamentos de hoje e exclui um lançamento de outro mês usado de propósito no teste, com o nome do arquivo cobrindo o mês inteiro; o atalho "Hoje" sobrescreve datas antigas digitadas antes e gera um relatório só daquele dia, com a soma certa; um **período personalizado digitado à mão** (nem hoje, nem o mês inteiro — o pedido literal dela) localiza certinho um lançamento de um dia específico de outro mês, provando que a escolha livre de período funciona de verdade; data final antes da inicial mostra aviso e não gera nada; gerar relatório de um período sem nenhum lançamento mostra aviso em vez de um PDF vazio. Como o teste roda num navegador de verdade sem baixar arquivo nenhum (evita disparar download no ambiente automatizado), o construtor do jsPDF é interceptado só durante o teste pra capturar os textos que iriam pro PDF e conferir os valores — o PDF de verdade, gerado no navegador da usuária, usa exatamente o mesmo código.
- **Regressão completa**: todos os 34 arquivos de teste do projeto rodados de novo, todos passando.

## 22. Colaborador (funcionário) ganhou acesso à tela de Clientes

Pedido: "Eu preciso que o perfil de funcionário tenha acesso ao cadastro de clientes também". "Funcionário" aqui é o papel que na tela aparece como **Colaborador** (o mesmo `company_user` da Etapa 6.2/7.2) — até esta entrega, ele via só Entradas, Saídas, Insumos, Produtos e as telas de Estoque; "Clientes" ficava de fora, tanto do menu quanto de uma tentativa de acessar `#/clientes` direto pela barra de endereço (a mensagem de bloqueio aparecia mesmo assim).

### 22.1 O que rodar

Nenhum SQL novo. A tabela `clientes` nunca teve restrição de acesso por papel no banco (`sql/003_etapa3_clientes_vendas.sql`) — a política de segurança (RLS) sempre liberou qualquer usuário logado da própria empresa, de qualquer papel; a única trava que existia era esta tela ter sido deixada de fora do menu/das rotas permitidas do Colaborador, de propósito, lá na Etapa 6.2. Basta subir o arquivo alterado.

### 22.2 O que mudou

`js/app.js`: "Clientes" foi adicionado ao menu do Colaborador (ao lado de Entradas/Saídas, já que cadastrar um cliente costuma acontecer junto de registrar uma venda) e à lista de rotas que ele pode acessar diretamente pelo link. Continua funcionando exatamente como antes para o Gerente — essa mudança é só uma liberação a mais para o Colaborador.

### 22.3 Testes realizados

- **Automatizado, num navegador real** (`tests/test-etapa6-2-render.js`, atualizado): o teste que já existia da Etapa 6.2 — que confirma o menu restrito do Colaborador e o bloqueio de rota — foi atualizado pra incluir "Clientes" na lista de telas permitidas: o menu do Colaborador mostra exatamente Entradas, Saídas, Clientes, Insumos, Produtos, Movimentações, Controle de Estoque e Lista de Compras (nem a mais, nem a menos), e acessar `#/clientes` funciona normalmente (sem a mensagem de bloqueio) — as outras telas continuam bloqueadas do mesmo jeito de sempre.
- **Regressão completa**: todos os 34 arquivos de teste do projeto rodados de novo, todos passando.

## 23. Importar relatório de Insumos por planilha (Excel/CSV)

Pedido: "Eu preciso que na aba produtos aceite pdf e Excel. E que na aba insumos eu consiga colocar relatório também, PDF e Excel". A aba Produtos já aceitava Excel/CSV desde a Etapa 7.2 (só faltava PDF); a aba Insumos não tinha **nenhuma** importação — todo insumo era cadastrado um por um, manualmente. Perguntei que tipo de relatório de Insumos você queria importar e você confirmou: "Na verdade eu quero incluir um relatório para puxar automático os itens" — ou seja, uma importação geral por planilha, no mesmo espírito da de Produtos.

**PDF ficou de fora desta entrega, tanto de Produtos quanto de Insumos** — a mesma decisão já tomada antes (ponto 20): nunca construo um leitor de PDF sem validar contra um arquivo real do seu dia a dia, porque um layout mal interpretado pode importar preço, quantidade ou custo errado sem avisar. Você confirmou que vai mandar os PDFs/Excel de exemplo — assim que chegarem, valido a leitura e libero o PDF nas duas abas.

### 23.1 O que rodar

Nenhum SQL novo — usa a mesma tabela `insumos` e o mesmo `Store.addInsumo`/`Store.updateInsumo` de sempre. Basta subir os arquivos alterados.

### 23.2 O que mudou

Na tela de **Insumos**, apareceu um botão **"⬆️ Importar relatório"** ao lado do "+ Novo insumo". Ao clicar, abre o mesmo tipo de assistente em 3 passos já usado em Produtos e no Fluxo de Caixa:

1. **Upload** — você escolhe um arquivo `.xlsx`, `.xls` ou `.csv` (PDF ainda não, veja acima).
2. **Mapeamento de colunas** — o sistema tenta adivinhar sozinho qual coluna é Nome, Categoria, Fornecedor, Data da compra, Quantidade comprada, Unidade de compra, Valor total pago, Estoque atual, Estoque mínimo e Estoque máximo, com uma prévia da planilha na tela. Se a planilha não tiver uma coluna de Unidade, aparece um seletor de "unidade padrão" pra aplicar em todas as linhas.
3. **Resultado** — quantos insumos novos foram criados, quantos já existentes foram atualizados, quantas linhas foram ignoradas e quantas deram erro.

**Regras que segui, pensando no risco maior que um erro em Insumos tem (o custo de um insumo se espalha para todas as fichas técnicas que o usam, diferente de um produto sozinho):**

- **Nome, quantidade comprada e valor pago são obrigatórios em cada linha** — os mesmos três campos que já são obrigatórios no formulário manual "+ Novo insumo". Uma linha sem um desses três vira um erro reportado, nunca um insumo "fantasma" com custo zerado.
- **Nome repetido sobrepõe o cadastro existente** (mesma lógica de Produtos) — mas só nas colunas que a planilha realmente trouxe; o que não foi mapeado no seu arquivo não é apagado do cadastro atual. Isso passa pela mesma função `Store.updateInsumo` usada na edição manual, então a "regra de ouro" do sistema — recalcular automaticamente o custo de preparados e fichas técnicas quando o preço de um insumo muda — dispara normalmente, sem precisar de nenhum código especial pra importação.
- **Insumo do tipo "preparado" (sub-receita interna) nunca é sobrescrito por um relatório de compra** — o custo dele já é calculado sozinho a partir dos ingredientes da própria receita interna, então se a planilha trouxer uma linha com o mesmo nome de um insumo preparado, essa linha é ignorada (contada à parte no resultado) em vez de zerar ou substituir um valor que não devia vir de fora.
- **Unidade de medida por texto livre** (ex.: "Quilograma", "Litro", "Unidade") é reconhecida e convertida pro código do sistema (kg, l, un, ...); um texto não reconhecido cai em "outra" em vez de arriscar um código errado (ex.: nunca chuta "kg" só porque não entendeu).

### 23.3 Testes realizados

- **Automatizado, num navegador real** (`tests/test-importar-insumos-render.js`, 30 checks): botão "Importar relatório" presente na tela de Insumos; upload de planilha `.xlsx` com auto-mapeamento correto das 9 colunas (Nome, Categoria, Fornecedor, Data, Quantidade, Unidade, Valor, Estoque atual, Estoque mínimo); seletor de "unidade padrão" escondido quando a planilha já tem coluna de Unidade, e aparecendo quando não tem (testado também num CSV sem essa coluna, criando o insumo com a unidade padrão escolhida); reconhecimento de sinônimos de unidade ("Quilograma"→kg, "Unidade"→un, "Litro"→l); 2 insumos novos criados; 1 insumo já existente ("Farinha") atualizado com os dados da planilha, incluindo uma data ambígua (dia ≤ 12) lida certa — confirma que a mesma correção do bug de dia/mês trocado (ponto 20) também vale aqui — e o histórico de preço da Farinha crescendo, provando que a "regra de ouro" de recálculo de custo disparou; 1 linha ignorada por já existir um insumo do tipo PREPARADO com aquele nome, e confirmação de que esse insumo preparado não foi tocado (valor pago, fornecedor e quantidade continuam exatamente como estavam); 3 linhas com erro reportado (sem nome, sem quantidade, sem valor) e confirmação de que nenhuma virou insumo; contagem final de insumos batendo certinho (nada duplicado, nada sobrescrito indevidamente).
- **Regressão completa**: todos os 35 arquivos de teste do projeto rodados de novo, todos passando.

## 24. Exclusão em massa em Entradas e Saídas

Pedido: "Eu gostaria de ter a opção de apagar vários na entrada e saída." Mesmo recurso que já existia em Produtos desde o ponto 7 acima ("quero... a opção de excluir vários de uma vez só"), agora também em Entradas e Saídas.

### 24.1 O que rodar

Nenhum SQL novo — usa os mesmos `Store.removeEntrada`/`Store.removeSaida` de sempre (o botão de excluir uma entrada/saída por vez, que já existia). Basta subir os arquivos alterados.

### 24.2 O que mudou

Nas tabelas de **Entradas** e de **Saídas**, apareceu uma coluna de seleção (checkbox) em cada linha, mais um checkbox "Selecionar todas" no cabeçalho da tabela — mesmo padrão visual e de comportamento já usado em Produtos. Ao marcar pelo menos uma linha, aparece uma barra com a contagem de selecionados e dois botões: "Cancelar seleção" (desmarca tudo sem excluir nada) e "🗑️ Excluir selecionados" (pede confirmação, mostrando um resumo das primeiras linhas marcadas, e exclui todas de uma vez).

Alguns detalhes importantes de comportamento:

- **"Selecionar todas" respeita o filtro de mês/ano da tela** — só marca as linhas que estão sendo exibidas no período selecionado. Uma entrada ou saída de outro mês nunca é tocada, mesmo com "Selecionar todas" marcado.
- **A seleção nunca sobrevive a uma nova visita à tela** — sair de Entradas e voltar (ou trocar o filtro de mês/ano) sempre começa com nada selecionado, pra nunca excluir por engano algo que ficou marcado de uma visita anterior.
- Diferente da exclusão em massa de Produtos (que bloqueia excluir um produto já vendido), Entradas e Saídas não têm essa trava — qualquer lançamento selecionado pode ser excluído, igual já era na exclusão individual (um por um) que já existia.

### 24.3 Testes realizados

- **Automatizado, num navegador real** (`tests/test-exclusao-massa-entradas-saidas-render.js`, novo, 21 checks): coluna de seleção presente nas duas telas; barra de seleção começa escondida e aparece ao marcar linhas; selecionar 2 entradas e excluir remove só essas 2 (a terceira continua); a confirmação mostra a quantidade certa; a seleção é reiniciada ao trocar de tela e voltar; "Selecionar todas" em Saídas marca só as linhas do mês atual (uma saída de um mês anterior, fora do filtro, nunca aparece nem é afetada); "Cancelar seleção" desfaz a marcação sem excluir nada; excluir com "todas" marcadas remove só as do mês corrente, mantendo intacta a de outro mês.
- **Regressão completa**: todos os 36 arquivos de teste do projeto rodados de novo, todos passando.

## 25. Importar relatório não duplica mais — substitui (Fluxo de Caixa e Insumos)

Pedido: "quero que quando eu colocar relatorios ele não duplique, substitua. nos insumos tbm (igual dos produtos)."

**No Fluxo de Caixa (Entradas/Saídas), o comportamento mudou de verdade:** até esta entrega, quando você importava um relatório e uma linha já tinha sido importada antes (mesmo ID/referência do relatório de origem), essa linha era simplesmente PULADA — o que impedia, por exemplo, reimportar uma versão corrigida do relatório do dia pra consertar um valor errado. Agora, se a referência já existe, o lançamento existente é **atualizado** com os dados da nova linha (data, valor, forma de pagamento, cliente/fornecedor), em vez de ser ignorado. Nada é duplicado: continua existindo só um lançamento por referência.

**Em Produtos e em Insumos, esse comportamento já era exatamente esse desde que a importação por planilha foi criada** — nome repetido sempre sobrepôs o cadastro existente (nunca duplicou). Não precisou de nenhuma mudança de código nessas duas telas; é só uma confirmação de que já funcionam do jeito que você pediu.

### 25.1 O que rodar

Nenhum SQL novo. Basta subir os arquivos alterados.

### 25.2 O que mudou

Na tela de conferência da importação de Fluxo de Caixa: uma linha cuja referência já existe no sistema agora vem **marcada por padrão** (antes vinha desmarcada, porque seria pulada) e ganha um selo "🔄 será atualizado" em vez do antigo "já importado". Um aviso no topo da tela explica: essas linhas, ao confirmar, atualizam o lançamento existente em vez de criar um novo. Na tela de resultado, em vez de "X linha(s) pulada(s) por já terem sido importadas antes", agora aparece "X entrada(s)/saída(s) já existente(s) foram atualizada(s) com os dados do relatório".

Por baixo, `Store.importarLancamentosFluxoCaixa` passou a procurar, pra cada linha com referência externa, se já existe uma entrada/saída com essa referência — se existir, chama `Store.updateEntrada`/`Store.updateSaida` (a mesma função usada quando você edita um lançamento manualmente); se não existir, cria um novo como sempre. Duas linhas com a mesma referência dentro do **mesmo** arquivo também se sobrepõem entre si — a última linha lida vence, a mesma regra "sobrepor por nome" já usada em Produtos e Insumos, aqui aplicada à referência externa.

### 25.3 Testes realizados

- **Automatizado, lógica do Store** (`tests/test-importacao-fluxocaixa-store.js`, atualizado): reimportar as mesmas referências com valores corrigidos atualiza os 2 lançamentos existentes (em vez de pular), sem criar nenhum lançamento novo e sem crescer o total cadastrado; o id do lançamento não muda (foi atualizado, não recriado); o mesmo vale contra uma referência que já existia antes de qualquer importação; duas linhas com a mesma referência dentro do mesmo arquivo se sobrepõem, com a última prevalecendo.
- **Automatizado, num navegador real** (`tests/test-importacao-fluxocaixa-render.js`, atualizado): reimportar um PDF com as mesmas referências (81668 e 81700) mas valores/forma de pagamento/cliente diferentes — simulando a usuária reimportando uma versão corrigida do relatório do dia — mostra as linhas já marcadas na conferência (não desmarcadas), o resultado avisa que 2 entradas foram atualizadas (não "0 importadas" sem explicação), e os valores no sistema realmente viram os novos (não ficam duplicados nem continuam com o valor antigo).
- **Regressão completa**: todos os 36 arquivos de teste do projeto rodados de novo, todos passando (essa mudança também exigiu ajustar um seletor de um teste mais antigo, `tests/test-relatorio-fluxocaixa-pdf-render.js`, que clicava num botão "Cancelar" sem especificar qual — depois da exclusão em massa da parte 24, o texto "Cancelar" passou a existir em mais de um botão na tela; o teste passou a procurar o botão só dentro do modal certo).

## 26. Leitura automática de foto de Nota Fiscal (em avaliação — ainda não implementado)

Pedido, na mesma mensagem dos dois ajustes acima: "Da pra colocar uma opção de adicionar uma foto da NF nas entradas e saidas, e ler item por item e emputar automatica sem colocar manual item po item". Antes de programar qualquer coisa, perguntei o tipo de nota que você fotografa e se já tem exemplos reais — sua resposta: **cupom fiscal/NFC-e com QR code**, e você ainda não tem uma foto de exemplo pronta, mas vai conseguir.

Essa informação muda bastante a viabilidade: como é NFC-e com QR code, a ideia não é "adivinhar" o texto de uma foto (OCR), que erra bastante com foto torta, papel amassado ou letra pequena — é ler o QR code (ele contém um link de consulta oficial da nota na Sefaz do estado) e buscar os dados oficiais e estruturados dessa nota, que são muito mais confiáveis. Ainda assim, isso é uma funcionalidade nova e de maior porte que uma importação de planilha: envolve decidir como o link do QR code será consultado (idealmente sem expor isso a limitações de navegador entre domínios) e como cada item da nota (nome, quantidade, valor) vai virar um insumo ou um lançamento automaticamente — o tipo de decisão de arquitetura que vale planejar com calma, e principalmente **validar a leitura contra uma foto real antes de qualquer coisa ir pro ar**, seguindo o mesmo princípio já usado com os PDFs de Produtos/Insumos (pontos 17 e 23) e do Fluxo de Caixa (ponto 20): nunca automatizar a entrada de um dado financeiro sem antes conferir que a leitura está correta.

**Próximo passo:** aguardando você mandar uma foto real de uma NF/cupom fiscal (com o QR code visível) pra eu validar a leitura antes de desenhar e construir esse recurso.

## 27. Cor do card "Diferença" na Precificação + busca e ordem alfabética em Produtos e Insumos

Depois de usar o sistema com uma cliente real, você mandou uma lista de 5 pontos de melhoria, com prints. Esta entrega resolve os dois primeiros (os outros três — categoria de transferência entre contas, vencimento de produtos/insumos e rateio automático de custos fixos nas fichas técnicas — dependem de eu confirmar o alcance com você antes de programar, então vêm numa pergunta separada).

### 27.1 Card "Diferença" errado na cor (ponto 1 da sua lista)

Pedido: "esse item em vermelho, tem que ser verde, informando que o lucro será positivo se ela manter o preço atual."

**O que estava errado:** na tela de detalhe da Precificação de um produto, o card "Diferença" comparava o preço sugerido com o preço atual (sugerido − atual) e pintava de vermelho sempre que esse número dava negativo — o que acontece toda vez que você cobra **mais** do que o sistema sugere. Só que cobrar mais que o sugerido não é um problema: é lucro extra. A cor estava respondendo à pergunta errada.

**O que mudou:** a cor do card agora responde à pergunta que realmente importa — "se ela mantiver o preço atual, o lucro dá positivo ou negativo?" — usando o lucro estimado com o preço atual (que o sistema já calculava, só não usava pra decidir a cor). Fica **verde** quando esse lucro é positivo ou zero (mesmo que o preço atual esteja acima do sugerido) e **vermelho** só quando o preço atual realmente dá prejuízo (abaixo do custo). O número mostrado no card continua sendo o mesmo de sempre (a diferença entre sugerido e atual, em R$ e %); só a cor e o texto de apoio mudaram, e o texto de apoio agora também mostra o lucro atual estimado em R$.

### 27.2 Ordem alfabética e busca em Produtos e Insumos (ponto 4 da sua lista)

Pedido: "Produtos e insumos, quero que fique em ordem alfabetica e tenha um campus para procurar o produto."

**O que mudou:** nas telas de **Produtos** e de **Insumos**, a listagem agora vem sempre em ordem alfabética pelo nome (antes vinha na ordem de cadastro). Um campo de busca novo, no topo da lista, filtra pelo nome conforme você digita — sem diferenciar maiúscula/minúscula nem acento (buscar "agua" encontra "Água de Coco", por exemplo). Em Produtos, a busca funciona junto com o filtro de tipo (Revenda/Fabricado) que já existia. Se nada combinar com o que foi digitado, aparece uma mensagem avisando, em vez de uma lista vazia sem explicação. A busca sempre volta vazia quando você sai da tela e retorna, do mesmo jeito que a seleção de exclusão em massa (ponto 24) já funciona.

### 27.3 O que rodar

Nenhum SQL novo. Basta subir os arquivos alterados.

### 27.4 Testes realizados

- **Automatizado, num navegador real** (`tests/test-ajuste19-cor-diferenca-busca-ordenacao-render.js`, novo, 12 checks): um caso de preço atual acima do sugerido com lucro positivo mostra o card verde (não mais vermelho); um caso de preço atual real abaixo do custo (prejuízo de verdade) mostra o card vermelho — provando que, com a lógica antiga, esse caso de prejuízo real teria aparecido errado, em verde; Produtos aparecem na ordem alfabética exata; o campo de busca existe e filtra sem acento (ex.: "agua" encontra só "Água de Coco"; "combo" encontra os dois produtos "Combo..." na ordem certa); busca sem resultado mostra mensagem clara; a busca volta vazia ao sair e voltar pra tela; Insumos aparecem em ordem alfabética, com busca funcionando do mesmo jeito; nenhum erro de JS durante o teste.
- **Regressão completa**: todos os 37 arquivos de teste do projeto rodados de novo, todos passando (a nova ordem alfabética de Insumos exigiu ajustar um teste mais antigo, `tests/test-etapa7-2-render.js`, que clicava no botão "Editar" assumindo que a Farinha era a primeira linha da lista — depois de ordenar por nome, "Copo descartável" passou a vir antes; o teste passou a localizar a linha certa pelo nome em vez de pela posição).

### 27.5 Os outros três pontos da sua lista

Os pontos 2, 3 e 5 (categoria de transferência entre contas, vencimento de produtos/insumos e rateio automático de custos fixos nas fichas técnicas) já estão implementados e testados — ver seções 28, 29 e 30 abaixo.

## 28. Categoria "Transferência entre contas" não conta como faturamento (ponto 2 da sua lista)

Pedido: "adicionar uma categoria na entrada e saida 'Transferencia entre contas' e o sistema entender que essa categoria é só registro e não der baixa no faturamento (nem entrada e saida)."

Decisão confirmada com você antes de programar: a categoria existe nos **dois tipos** (entrada e saída), e fica de fora de **todos** os totais financeiros do sistema — não só nas telas de Entradas/Saídas, mas também Dashboard, Análise FLYNOW, Planejado x Realizado e relatório em PDF.

**O que mudou:**

- O sistema cria sozinho, na primeira vez que carrega os dados da empresa, duas categorias especiais chamadas **"Transferência entre contas"** — uma de entrada, uma de saída. Você não precisa cadastrar nada. Elas aparecem na tela de Categorias com um selo **"🔒 especial do sistema"**, sem os botões de editar/excluir (não dá pra excluir nem renomear, pra evitar que alguém sem querer vire essa trava sem categoria).
- Um lançamento de entrada ou saída feito com essa categoria continua aparecendo normalmente na lista (com um selo "🔄" em vez do selo colorido normal), mas o **valor dele não entra em nenhuma soma** do sistema: não conta no total de Entradas nem de Saídas, não conta no Dashboard, não conta na Análise FLYNOW, não aparece como linha em Planejado x Realizado, não conta nos gráficos de "custos por grupo", e não entra no relatório em PDF. Quando há alguma transferência lançada no mês, o total da tela mostra uma notinha "não inclui transferência(s) entre contas" pra deixar claro que o número bate mesmo assim.
- Essa exclusão foi feita num único lugar central do cálculo (a função que soma qualquer lista de entradas/saídas), então funciona automaticamente em qualquer tela nova que vier a somar esses valores no futuro — não depende de lembrar de excluir em cada lugar separado.

### 28.1 O que rodar

Antes de subir os arquivos `.js`, rode no **SQL Editor** do Supabase o arquivo **`sql/019_ajuste19_transferencia_vencimento_rateio.sql`** (idempotente — seguro rodar mais de uma vez). Ele cria a coluna `transferencia` em `categorias`, e as colunas `data_vencimento` em `fichas_tecnicas` e `insumos` (usadas também nos pontos 3 e 5, seções 29 e 30). Depois suba os arquivos alterados no GitHub — o Vercel publica sozinho em 1-2 minutos.

### 28.2 Testes realizados

- **Automatizado, na lógica do sistema** (parte de `tests/test-ajuste19-transferencia-vencimento-rateio-store.js`): as duas categorias especiais são criadas sozinhas ao carregar os dados, e não duplicam se o sistema recarregar de novo; tentar excluir uma delas é bloqueado com mensagem clara; um lançamento feito com essa categoria fica marcado internamente como "é transferência"; a soma de entradas e de saídas ignora esses lançamentos; Planejado x Realizado nunca mostra essa categoria como linha; os gráficos de custos por grupo também ignoram.
- **Automatizado, num navegador real** (parte de `tests/test-ajuste19-transferencia-vencimento-rateio-render.js`): a tela de Categorias mostra as duas categorias especiais com o selo de cadeado e sem botão de excluir; os totais de Entradas e Saídas excluem o valor da transferência e mostram a notinha explicativa; o selo "🔄" aparece na linha do lançamento; a categoria de transferência aparece como opção nos formulários de entrada/saída.
- **Regressão completa**: todos os 39 arquivos de teste do projeto passando (1 teste mais antigo, `tests/test-ajuste9-lista6-store.js`, precisou de um ajuste de uma linha porque assumia zero categorias de entrada logo após o sistema carregar — agora existe a categoria especial nova; o teste foi corrigido para contar só categorias comuns).

## 29. Vencimento de produtos e insumos, com alerta (ponto 3 da sua lista)

Pedido: "Adicionar um campus de vencimento dos produtos e insumos, e alerta quanto tiver com 15 dias proximo do vencimento, (acho que isso se encaixa melhor na movimentação do estoque)."

Decisão confirmada com você antes de programar: versão simples, sem controle de lote/remessa — um único campo de data de vencimento por produto ou insumo (o mesmo padrão que já existe em Custos Fixos), em vez de rastrear vencimentos separados por remessa de estoque. Isso significa que, se você registrar uma nova entrada de estoque com uma validade diferente, ela **substitui** a validade anterior daquele produto/insumo (não fica um histórico por lote) — é a mesma lógica de "substituir por nome" já usada em outras partes do sistema (por exemplo, ao reimportar uma planilha).

**O que mudou:**

- Nas telas de **Produtos** e de **Insumos**, dá pra informar uma "Data de vencimento" (opcional) tanto no cadastro/edição quanto ao registrar uma **entrada de estoque** em Movimentações (o campo só aparece quando o tipo do movimento é "entrada" — não faz sentido numa saída ou transferência).
- A lista de Produtos e a de Insumos ganharam uma coluna "Vencimento", com um selo colorido quando a validade está a 15 dias ou menos (amarelo) ou já vencida (vermelho). Um aviso no topo da lista resume quantos itens estão nessa situação.
- Um novo alerta aparece no sino de notificações (e no contador da barra lateral) exatamente como já acontece hoje com Custos Fixos: "atenção" quando faltam até 15 dias, "crítico" quando já venceu.

### 29.1 O que rodar

O mesmo arquivo SQL da seção 28 (`sql/019_ajuste19_transferencia_vencimento_rateio.sql`) já cria as colunas de vencimento em Produtos e Insumos — se você já rodou por causa do ponto 2, não precisa rodar de novo. Depois suba os arquivos alterados no GitHub.

### 29.2 Testes realizados

- **Automatizado, na lógica do sistema**: cadastrar/editar um produto ou insumo grava a data de vencimento; registrar uma entrada de estoque com data de vencimento atualiza o produto/insumo (e uma saída não mexe nisso); o alerta aparece corretamente para um item vencendo em poucos dias, para um já vencido, e não aparece para quem não tem data cadastrada ou está vencendo daqui a mais de 15 dias.
- **Automatizado, num navegador real**: os banners e a coluna "Vencimento" aparecem nas listas de Produtos e Insumos com o selo certo; os formulários de edição pré-preenchem a data já cadastrada; o campo de vencimento em Movimentações aparece só quando o tipo é "entrada"; registrar uma entrada com nova validade atualiza a ficha/insumo (conferido lendo o cadastro depois de salvar).
- **Regressão completa**: incluída junto com a da seção 28 (39 arquivos, todos passando).

## 30. Custo fixo por produto: indicação automática nas fichas técnicas (ponto 5 da sua lista)

Pedido: "quero que os custos fixos cadastrados seja usado automaticamente (com uma metodologia certa e adequada) dentro das fichas tecnicas, que o valor ja venha como indicação pra ser usado por produto."

Decisão confirmada com você antes de programar: rateio **proporcional ao volume de vendas mensal** de cada produto (o campo "volume vendido por mês" que já existia na ficha técnica) — quem vende mais absorve uma fatia maior do custo fixo total, em vez de todo produto pagar o mesmo valor fixo independente de quanto vende.

**Importante: isso é só uma indicação, não muda nenhum cálculo oficial.** O preço sugerido e o Ponto de Equilíbrio continuam sendo calculados exatamente como antes. Essa indicação aparece num card separado, marcado como "⚠️ indicação provisória" (o mesmo tipo de aviso que já existe hoje na explicação da fórmula de precificação), justamente porque ratear custo fixo por produto é sempre uma aproximação — não existe uma forma 100% exata de dizer "quanto desse aluguel pertence a este espetinho". A ideia é te dar um número de referência pra usar seu julgamento, não substituir sua decisão.

**O que mudou:** na tela de detalhe da Precificação de um produto, apareceu um novo card "Custo fixo por produto" mostrando: o total de custos fixos cadastrados no mês, a fatia desse total que cabe a este produto (calculada pelo volume de vendas dele em relação ao volume de todos os produtos que têm esse campo preenchido), e quanto isso representa por unidade vendida. Se o produto ainda não tiver o campo "volume vendido por mês" preenchido, aparece uma mensagem pedindo pra preencher (sem isso não dá pra ratear). Se não houver custo fixo nenhum cadastrado, o card explica que não há o que ratear ainda.

### 30.1 O que rodar

Nenhuma coluna nova além das já citadas nas seções 28/29 — este ponto é só cálculo (não precisa de campo novo no banco). Se você já rodou `sql/019_ajuste19_transferencia_vencimento_rateio.sql` por causa dos pontos 2 ou 3, não precisa rodar nada a mais. Suba os arquivos alterados no GitHub.

### 30.2 Testes realizados

- **Automatizado, na lógica do sistema**: sem custo fixo cadastrado ou sem nenhum produto com volume preenchido, o cálculo devolve "sem indicação" (nunca inventa um número); com dados preenchidos, o valor por unidade bate com a conta manual (total de custo fixo dividido pela soma dos volumes de todos os produtos com volume preenchido).
- **Automatizado, num navegador real**: um produto sem volume preenchido mostra a mensagem pedindo pra preencher; um produto com volume preenchido mostra o valor calculado corretamente; o card nunca aparece misturado com o preço sugerido nem com o Ponto de Equilíbrio (são blocos visualmente separados).
- **Regressão completa**: incluída junto com a da seção 28 (39 arquivos, todos passando).

## 31. Ajuste de UX em Produtos/Insumos/Precificação (menos confusão, menos informação duplicada)

Pedido: uma análise da tela de Precificação, Produtos e Insumos "como se você precisasse usar o sistema", listando tudo que dá pra melhorar pra facilitar a vida do cliente — o incômodo relatado foi achar as telas **um pouco confusas ou com informação duplicada no input, principalmente na parte de colocar os insumos no produto (produto fabricado)**. Depois de entregar essa análise por escrito, você aprovou implementar os ajustes de maior impacto e menor risco nela (deixando dois itens maiores, de arquitetura — a sobreposição de "Categorias" e o conceito duplo de "custo fixo" — combinados para uma etapa separada, como já estava na própria análise).

**O que mudou:**

- **Adicionar insumo (Produtos) agora funciona igual ao "ingrediente" de um insumo preparado**: antes, cada insumo adicionado fechava o modal — pra montar uma ficha técnica com 8 insumos, eram 8 idas e vindas. Agora o modal mostra, no topo, a lista dos insumos já adicionados (com opção de remover ali mesmo) e continua aberto depois de cada "+ Adicionar à lista", para adicionar quantos precisar seguidos. Um botão "Concluir" fecha tudo de uma vez e atualiza a tela por trás.
- **"+ Cadastrar novo insumo" direto de dentro do modal de Adicionar insumo**: se o insumo que falta ainda não existe na Base de Insumos, não precisa mais abandonar o cadastro da ficha técnica para ir criá-lo em outra tela — um link abre o cadastro de insumo novo e, ao salvar, volta direto para o mesmo produto com o insumo recém-criado já selecionado, pronto pra informar a quantidade.
- **Botão de criar produto muda de texto conforme o tipo**: "Criar e adicionar insumos" quando o tipo é Fabricado, e "Criar produto" quando é Revenda (que não tem insumos) — o texto antigo, fixo, confundia quem estava cadastrando um produto de revenda.
- **Nomes que se repetiam em telas diferentes, com sentidos diferentes, foram diferenciados**: o campo de custo adicional "Taxas" (em Produtos, um valor em R$ só daquele produto) passou a se chamar "Taxas específicas deste produto", com uma nota explicando a diferença para as taxas em % da tela "Taxas e Despesas" (que valem para todos os produtos). O campo "Quanto você cobra atualmente?" (em Precificação) passou a se chamar "Preço de venda", com uma nota deixando claro que é o mesmo campo mostrado em Produtos — muda em um lugar, atualiza no outro (antes, o mesmo dado aparecia com dois nomes diferentes, dando a impressão de que eram coisas distintas).
- **Notas explicativas nos campos de "unidade"** (Unidade de venda, em Produtos): um texto curto deixa claro que é sobre como o produto é vendido (ex: "1 unidade", "300g", "porção"), diferente da unidade de compra dos insumos — que já tinha sua própria explicação dinâmica dentro do modal de Adicionar insumo.
- O Simulador já tinha um aviso deixando claro que as mudanças ali não afetam os dados cadastrados — revisado e mantido como está, sem necessidade de mudança adicional.

**Itens da análise deixados de fora deste ajuste, por serem decisões maiores de arquitetura (como já estava combinado):** unificar os dois conceitos de "custo fixo" (a tela Custos Fixos x a classificação Fixo/Variável dentro de Categorias) e reorganizar a tela "Categorias" para separar categorias financeiras de categorias de produto. Ficam para quando você quiser tratar isso como uma etapa própria.

### 31.1 O que rodar

Nenhuma coluna nova no banco — é só ajuste de tela (JavaScript). Suba os arquivos alterados no GitHub normalmente.

### 31.2 Testes realizados

- **Automatizado, num navegador real** (novo arquivo `tests/test-fichas-adicionar-insumo-ux-render.js`, 29 verificações): modal "Adicionar insumo" mostra a lista de insumos já adicionados e continua aberto depois de cada adição e de cada remoção feita ali dentro; "Concluir" fecha o modal e atualiza a ficha por trás sem precisar navegar de novo; o atalho "+ Cadastrar novo insumo" cria o insumo e volta para o mesmo produto com ele pré-selecionado; cancelar esse atalho limpa a marcação interna (sem "grudar" num cadastro futuro sem relação); o texto do botão de criar produto muda corretamente entre Fabricado e Revenda; os novos rótulos ("Taxas específicas deste produto", "Preço de venda") aparecem nas telas certas.
- **Regressão completa**: 40 arquivos de teste, todos passando (a suíte ganhou este 1 arquivo novo; os outros 39 já existentes continuam passando sem alteração — só 1 teste antigo precisou ser ajustado, `test-ajuste8-precificacao-caixinhas-render.js`, porque comparava o texto exato do rótulo "Taxas" que mudou de nome).

## 32. Metodologia oficial de precificação FLYNOW (custo fixo + posicionamento + análise de mercado) e Precificação de Serviços (módulo novo)

Você trouxe a metodologia oficial da FLYNOW usada com os clientes ("O que forma um preço?" / "Precificação de Serviços/Produtos" — `Preço = Custo + Tempo + Margem + Posicionamento`) e pediu para incluir no sistema, além da análise de preço de mercado. A conversa definiu 3 mudanças em Produtos e a criação de um método de precificação para Serviços (que não existia).

**Em Produtos (Precificação):**

- **Custo fixo rateado passa a entrar automaticamente no preço sugerido** (antes era só uma indicação separada, mostrada num card à parte — ver seção 30 — e nunca influenciava o cálculo). O rateio automático é somado ao custo variável ANTES de aplicar a margem — **veja a seção 32.3 para a conta exata usada hoje (rateio por faturamento esperado)**. **Continua editável por produto**: um campo "Custo fixo rateado" na tela de Precificação aceita um valor manual que sobrescreve o automático para aquele produto específico, com um link para voltar a usar o automático a qualquer momento.
- **Posicionamento (%), opcional e livre**: um novo campo ajusta o preço já calculado com a margem — percentual positivo para um posicionamento premium, negativo para um posicionamento mais econômico. Sem limite mínimo ou máximo, por decisão sua.
- **Análise de mercado**: dois campos novos (menor e maior preço encontrado na concorrência) só para referência e comparação visual — uma frase abaixo diz se o preço sugerido está dentro, abaixo ou acima da faixa informada. **Nunca entra na fórmula do preço sugerido.**

A fórmula do preço sugerido de um produto passou a ser:

```
custo-base da margem = custo variável (insumos + custos adicionais) + custo fixo rateado (automático ou manual)
preço com margem = custo-base × (1 + margem desejada %) / (1 − percentuais %)
preço final = preço com margem × (1 + posicionamento %)
```

O Ponto de Equilíbrio e a "Margem de contribuição" continuam calculados do jeito contábil de sempre (sem o custo fixo rateado embutido) — de propósito, para não contar o custo fixo duas vezes (uma já embutida no preço, outra ao dividir o custo fixo total pela margem de contribuição para achar o ponto de equilíbrio).

**Precificação de Serviços (módulo novo — antes um serviço só tinha nome e valor, sem nenhum cálculo de custo):**

Você pediu para incluir um método de precificação de serviços com: custos fixos, tempo de execução, deslocamento (se tiver), insumos e posicionamento/prêmio. Definimos juntas os detalhes:

- **Valor da hora**: um valor por serviço (não um valor único fixo da empresa) — serviços diferentes podem ter profissionais ou complexidades com custos de hora diferentes.
- **Insumos**: serviços podem usar insumos, reaproveitando exatamente a mesma tela de "Adicionar insumo" de Produtos (a mesma lista, o mesmo atalho de cadastrar um insumo novo sem perder o lugar).
- **Deslocamento**: valor fixo em R$ por execução (não por km rodado).
- **Custo fixo rateado**: cada um calcula separado — Serviços têm um pool PRÓPRIO de rateio (nunca somado ao de Produtos), por decisão sua, mesmo sabendo que isso significa que o custo fixo total da empresa é considerado duas vezes (uma no rateio de produtos, outra no de serviços). **A conta do rateio automático — por faturamento esperado — está na seção 32.3.**

A fórmula do preço sugerido de um serviço:

```
custo variável = custo dos insumos + (tempo estimado × valor da hora) + deslocamento
custo-base da margem = custo variável + custo fixo rateado (pool próprio de serviços, automático ou manual)
preço com margem = custo-base × (1 + margem desejada %) / (1 − percentuais %)
preço final = preço com margem × (1 + posicionamento %)
```

**O que mudou nas telas:**

- **Serviços** ganhou um cadastro mais completo (tempo estimado, valor da hora, deslocamento, volume vendido por mês) e uma página de detalhe própria (clique num serviço na lista) com a seção "Insumos deste serviço".
- **Precificação** agora tem duas listas — "Precificação por produto" (como já existia) e "Precificação por serviço" (nova) — cada uma levando para uma página de detalhe com o cálculo completo, custo fixo rateado editável, posicionamento e análise de mercado (os mesmos 3 campos de Produtos, adaptados para serviço).

### 32.1 O que rodar

Rode `sql/020_precificacao_custofixo_posicionamento_mercado_servicos.sql` no SQL Editor do Supabase (cole o arquivo inteiro → Run). Ele adiciona: em `fichas_tecnicas`, as colunas `custo_fixo_rateado`, `posicionamento_pct`, `preco_mercado_min` e `preco_mercado_max`; em `servicos`, as colunas `tempo_estimado_horas`, `valor_hora`, `custo_deslocamento`, `volume_vendido_mensal`, `custo_fixo_rateado`, `margem_desejada_pct`, `posicionamento_pct`, `preco_mercado_min` e `preco_mercado_max`; e uma tabela nova `servicos_itens` (insumos usados num serviço, mesma estrutura de `fichas_tecnicas_itens`, com a mesma proteção de segurança por empresa). Seguro rodar mais de uma vez. Depois, suba os arquivos alterados no GitHub.

### 32.2 Testes realizados

- **Automatizado, na lógica do sistema** (novo arquivo `tests/test-metodologia-precificacao-produtos-servicos-calculos.js`, 30 verificações): o posicionamento ajusta o preço corretamente (positivo e negativo); o custo fixo rateado automático é calculado certo e embutido no custo-base da margem; um valor manual sobrescreve o automático; sem os dados novos (chamada como era antes), o resultado é idêntico ao da fórmula anterior (nada quebrou para quem ainda não usa a novidade); a margem de contribuição e o ponto de equilíbrio continuam sem contar o custo fixo em dobro; o cálculo de Serviços reproduz o exemplo numérico que validamos juntas (insumos R$10 + mão de obra 2h×R$25 + deslocamento R$15 + custo fixo R$8 = R$83 de custo, margem 40% = R$116,20, posicionamento +20% = R$139,44); o pool de rateio de custo fixo de Serviços não se mistura com o de Produtos.
- **Automatizado, num navegador real** (novo arquivo `tests/test-metodologia-precificacao-produtos-servicos-render.js`, 29 verificações): os campos novos aparecem na tela de Precificação de um produto; editar o custo fixo, o posicionamento e a análise de mercado atualiza o Store e o preço sugerido na tela; limpar o custo fixo volta para o automático; o cadastro de Serviço tem os campos novos; a página de detalhe do serviço mostra "Insumos deste serviço" e reaproveita o mesmo modal de Produtos (inclusive salvando no serviço, não na ficha); a tela de Precificação lista produtos e serviços em seções separadas; o detalhe de Precificação de um serviço calcula o preço sugerido certo.
- **Regressão completa**: 42 arquivos de teste (a suíte ganhou 2 arquivos novos; os 40 já existentes continuam passando sem alteração de comportamento — só 2 verificações num teste antigo precisaram ser atualizadas, `test-ajuste19-transferencia-vencimento-rateio-render.js`, porque checavam o texto do antigo card "⚠️ indicação provisória" que foi substituído pelo campo editável).

### 32.3 Ajuste de metodologia: rateio automático agora é por faturamento esperado (não mais por volume de unidades)

Depois de ver a tela funcionando com dados reais da Donana, você notou que o rateio automático (custo fixo total ÷ soma do volume vendido mensal de todos os produtos) dava números fora da realidade — um produto de R$55 recebendo R$129,35 de custo fixo rateado, mais do que o próprio preço de venda. O problema: dividir o custo fixo pela **quantidade de unidades vendidas** trata um produto caro e um produto barato como se pesassem igual no rateio — um produto vendido em poucas unidades mas de ticket alto acaba puxando pouco custo fixo, e um produto vendido em muitas unidades baratas acaba puxando demais.

Você validou a alternativa de **ratear pelo faturamento esperado** (preço de venda × volume vendido mensal) em vez da quantidade de unidades — assim, cada produto paga uma fatia do custo fixo proporcional ao quanto ele fatura, não a quantas unidades ele vende. E pediu para aplicar em Produtos e em Serviços (cada um com seu pool próprio, sem misturar).

**Nova conta do rateio automático:**

```
faturamento esperado do item = preço de venda (ou valor do serviço) × volume vendido mensal
fatia do custo fixo do item = custo fixo total × (faturamento esperado do item ÷ soma do faturamento esperado de todos os itens com preço E volume preenchidos)
taxa de rateio por unidade = fatia do custo fixo do item ÷ volume vendido mensal do item
```

Cada produto (ou serviço) passa a ter sua PRÓPRIA taxa de rateio, proporcional ao seu próprio preço — diferente do método antigo, que dava a mesma taxa para todo mundo. Uma consequência direta e esperada: **um produto sem preço de venda e volume vendido mensal cadastrados (os dois, ao mesmo tempo) não recebe mais nenhum valor automático** — antes ele recebia a mesma taxa dos demais produtos mesmo sem ter seus próprios dados; agora a tela pede para preencher esses dois campos (ou informar um valor manual) antes de mostrar um automático. Isso também vale para os campos "Custo fixo rateado" tanto em Produtos quanto em Serviços — a tela explica a situação em cada um dos três casos (sem custos fixos cadastrados / sem preço e volume deste item / valor automático calculado).

A fórmula do preço sugerido continua exatamente a mesma (`custo-base = custo variável + custo fixo rateado; preço com margem = custo-base × margem; preço final = preço com margem × posicionamento`) — só a CONTA do "custo fixo rateado automático" mudou. Um valor manual no campo "Custo fixo rateado" continua sobrescrevendo o automático normalmente, em Produtos e em Serviços. O método antigo (rateio por volume de unidades) continua existindo no código (`Calc.custoFixoSugeridoPorUnidade`) só por compatibilidade interna, mas não é mais usado como padrão em nenhuma tela.

**O que rodar:** nada — esta é uma mudança só de cálculo e de tela, não mexe no banco de dados (o `sql/020` já rodado continua valendo, nenhuma coluna nova).

**Testes atualizados:**

- `tests/test-metodologia-precificacao-produtos-servicos-calculos.js` ganhou 3 verificações novas (agora 33) confirmando que um produto sem preço/volume próprios não recebe rateio automático e não afeta a taxa dos demais produtos; as verificações existentes foram recalculadas para a nova fórmula (exemplo: com custo fixo total R$1.000 e dois produtos — um de R$30×100un e outro de R$5×400un — o produto de R$30 passa a receber R$6/unidade de rateio automático, não mais R$2/unidade).
- `tests/test-ajuste19-transferencia-vencimento-rateio-render.js`: as 2 verificações de rateio (já reescritas uma vez na seção 32) foram reescritas de novo — o produto sem volume cadastrado agora corretamente NÃO recebe automático, e o produto com dados próprios mostra a nova taxa proporcional ao faturamento (R$2,31, não mais R$2,00).
- `tests/test-metodologia-precificacao-produtos-servicos-render.js`: sem mudança necessária — no cenário de teste (uma só ficha com preço e volume cadastrados) a nova fórmula dá o mesmo resultado numérico do método antigo, porque com um único item a fatia do faturamento é sempre 100%.
- Suíte completa (42 arquivos) voltou a passar 100% depois dos ajustes acima.

## 33. "Valor em caixa" (Dashboard), "Montar combos" (Produtos) e Margem real vs desejada (Análise Gerencial)

Você trouxe 3 pedidos a partir de screenshots do Dashboard, da lista de Produtos e da Análise Gerencial de Produtos.

**1. "Valor em caixa" (antes "Saldo inicial"):**

O KPI "Saldo inicial" do Dashboard, na prática, é o valor em caixa da empresa — mas ele só era calculado a partir de entradas e saídas já registradas no sistema, então uma empresa que começa a usar o FLYNOW GESTÃO no meio da vida (com dinheiro já em caixa) aparecia sempre com R$ 0,00 antes do primeiro mês de uso. Agora:

- O rótulo do KPI virou **"Valor em caixa"**.
- Em **Configurações → Dados da empresa**, dois campos novos: **"Valor em caixa"** (R$) e **"Data do valor em caixa"** — informados uma única vez, na data em que a empresa começou a usar o sistema.
- O Dashboard passa a somar esse valor manual ao saldo calculado (entradas − saídas antes do período consultado), mas só quando a data informada é igual ou anterior ao início do período — assim, consultar um mês ANTERIOR à data em que a empresa começou a usar o sistema não soma esse valor indevidamente.

**2. "Montar combos" (Produtos) — pedido específico da Surreal Doces:**

A cliente Surreal Doces monta pacotes de coffee break com produtos já cadastrados. Um botão novo **"🎁 Montar combos"** na tela de Produtos abre uma tela própria (`#/combos`) onde é possível:

- Criar um combo com nome e, opcionalmente, **"para quantas pessoas"** (campo só informativo — mostra custo/preço por pessoa, mas **não multiplica automaticamente** a quantidade de cada item: a quantidade de cada produto é digitada item a item, igual ao "Adicionar insumo" de Produtos/Serviços).
- Adicionar produtos já cadastrados com a quantidade de cada um, através do mesmo padrão de modal usado em "Adicionar insumo" (busca por nome, fica aberto para adicionar vários seguidos).
- Ver, calculado **ao vivo** (nunca congelado — se o preço ou o custo de um produto mudar depois, o combo reflete a mudança automaticamente): custo total, preço de venda sugerido (soma do preço de venda atual de cada item na quantidade informada) e lucro.
- Sobrescrever o preço de venda do combo manualmente (por exemplo, para dar um desconto por fechar o pacote inteiro) — se deixado em branco, usa a soma sugerida dos itens.
- Emitir um **PDF de proposta comercial** para enviar ao cliente, com nome do combo, nome de cada produto, quantidade, preço de venda, para quantas pessoas e a data — **sem nenhum dado de custo ou lucro** (isso é só para uso interno seu, dentro do sistema).
- Combos ficam salvos como **cadastro reutilizável** (não é um cálculo avulso que se perde ao fechar a tela) — dá para reabrir, editar e reemitir o PDF sempre que precisar.
- Um produto que está sendo usado em um combo não pode ser excluído em Produtos (mesma proteção já existente para produto já vendido) — é preciso removê-lo do combo primeiro.

**3. Margem real vs Margem desejada (Análise Gerencial de Produtos):**

Você notou que produtos de revenda (ex: "COCA COLA Lata") apareciam na Análise Gerencial com o aviso "SEM PREÇO CALCULADO", e pediu que a análise passasse a ser feita em cima da **margem real** (a que realmente está sendo praticada, calculada a partir do preço de venda atual) em vez da **margem desejada** (o alvo cadastrado no produto) — com uma coluna própria para cada uma.

Investigando a causa do "sem preço calculado": produtos de revenda não têm insumos/itens de ficha técnica, então o cálculo de custo variável deles sempre dava zero — e o sistema trata custo zero como "não é possível calcular preço", descartando o resultado inteiro (inclusive a margem real, que nem dependia desse cálculo estar certo). O problema não aparecia só na Análise: as mesmas telas de Precificação, Alertas e exportações também ficavam sem calcular nada para produtos de revenda. A correção foi na raiz: o custo de um produto de revenda passou a incluir o **preço de compra** cadastrado nele (`Calc.calcularCustoFicha`) — isso corrige automaticamente todas as telas que dependiam desse cálculo, sem precisar de um caminho separado para revenda em cada uma.

Com a raiz corrigida:

- A tabela "Comparação entre produtos" da Análise Gerencial ganhou as colunas **Margem real** e **Margem desejada** lado a lado (além de Custo, Preço e Lucro, que agora refletem o preço de venda ATUAL, não mais um preço-sugerido teórico) — produtos sem custo cadastrado continuam sinalizados ("sem custo cadastrado"), mas célula a célula (a Margem desejada, por exemplo, continua aparecendo mesmo sem custo, já que é um campo direto do cadastro).
- Os destaques da tabela ("maior margem", "menor margem"), a seção "Oportunidades (margem x volume)" e a "Análise FLYNOW" passaram a usar a margem real (só entre os produtos que já têm preço de venda informado).
- O alerta de oportunidade (Alertas) passou a usar a margem real pelo mesmo motivo.
- Um efeito colateral identificado e corrigido: como o cálculo de preço sugerido de revenda passou a "funcionar" (antes ele nunca calculava nada), o campo "Valor" de uma nova venda passou a sugerir, por um instante, um preço teórico de margem em vez do preço de venda atualmente cadastrado no produto — corrigido para sempre priorizar o preço de venda atual (é o que a etiqueta do campo já dizia: "preço de venda do item"), caindo no cálculo teórico só quando não há preço de venda informado ainda.

### 33.1 O que rodar

Rode `sql/021_valor_em_caixa_combos.sql` no SQL Editor do Supabase (cole o arquivo inteiro → Run). Ele adiciona: em `companies`, as colunas `saldo_inicial_caixa` e `saldo_inicial_data`; e duas tabelas novas, `combos` (nome, pessoas, preço de venda, observações) e `combos_itens` (produto + quantidade de cada item de um combo), com a mesma proteção de segurança por empresa das demais tabelas. Seguro rodar mais de uma vez. Depois, suba os arquivos alterados no GitHub.

### 33.2 Testes realizados

- **Margem real vs desejada** (novo arquivo `tests/test-margem-real-analise-render.js`, 17 verificações): confirma que o custo de um produto de revenda passa a incluir o preço de compra (e que isso NÃO acontece com um produto fabricado, mesmo que o campo de preço de compra esteja preenchido por engano); que o produto de revenda deixa de cair em erro e passa a ter margem real calculada; que a tabela da Análise Gerencial mostra as colunas "Margem real" e "Margem desejada"; que um produto de revenda não aparece mais com "sem preço calculado"; que um produto sem nenhum custo cadastrado continua sinalizado, mas mostrando a margem desejada mesmo assim; e que um produto com custo mas sem preço de venda informado mostra a margem desejada sem quebrar por falta da margem real.
- **Valor em caixa** (verificações novas em `tests/test-store-mock.js` e ajuste em `tests/test-etapa4-dashboard-render.js` para o novo rótulo): o valor manual só entra na soma quando a data informada é igual ou anterior ao início do período consultado (testado com data antes, depois e exatamente no início do período); `Store.updateMeta` grava e persiste `saldoInicialCaixa`/`saldoInicialData`.
- **Montar combos** (novo arquivo `tests/test-montar-combos-render.js`, 28 verificações, e verificações novas em `tests/test-store-mock.js`): o botão em Produtos navega para a tela de combos; criar um combo e adicionar produtos calcula custo/preço/lucro corretamente ao vivo; editar a quantidade de um item e sobrescrever o preço de venda recalculam os totais; remover um item recalcula; um produto em uso num combo não pode ser excluído em Produtos (com a mensagem citando o nome do combo); o PDF de proposta mostra nome/quantidade/preço/pessoas mas nunca menciona custo ou lucro; excluir o combo funciona. No Store: todo o CRUD (`addCombo`/`getCombo`/`updateCombo`/`removeCombo`/`addItemCombo`/`updateItemCombo`/`removeItemCombo`) persiste corretamente no banco (mock).
- **Regressão completa**: a suíte ganhou 2 arquivos de teste novos (44 no total); os demais continuam passando sem alteração de comportamento — só 1 verificação precisou ser atualizada (`test-etapa4-dashboard-render.js`, pelo novo rótulo "Valor em caixa" no lugar de "Saldo inicial") e os mocks de banco falso de 10 arquivos de teste precisaram ganhar as tabelas `combos`/`combos_itens` vazias (mesmo ajuste que já tinha acontecido quando `servicos_itens` foi criada).

## 34. Correção de duplicidade no "Valor em caixa", remoção do aviso amarelo, Cliente na Entrada, Produto/Serviço em "O que foi vendido" e visual do "Resumo dos seus gastos"

**1. Bug de duplicidade no "Valor em caixa" (corrigido):**

Você percebeu que o "Valor em caixa" do Dashboard estava vindo muito maior do que o valor informado em Configurações (ex: R$ 27.390,11 no Dashboard contra R$ 3.609,48 cadastrado). Causa: `Calc.saldoInicial` somava o valor manual **por cima** de todo o histórico de entradas/saídas já registrado antes do período consultado — ou seja, se a empresa já tinha lançamentos anteriores à data do "Valor em caixa" (o que é normal, já que a data é só quando você começou a preencher esse campo, não quando você começou a usar o sistema), esses lançamentos eram contados duas vezes: uma "escondidos" dentro do valor manual informado, e outra de novo pela soma automática.

Corrigido para funcionar do jeito que você pediu: **a partir da data informada, o valor em caixa vira a nova base**, e só os lançamentos daquela data em diante entram na conta por cima dele — lançamentos anteriores à data não são mais somados de novo. Sempre que você atualizar o valor ou a data em Configurações, o Dashboard já reflete o novo cálculo na hora (o número nunca fica "travado", é recalculado do zero a cada vez).

> ⚠️ **Atualização (ver item 35 abaixo):** esta correção ainda tinha uma lacuna — só substituía a base pelo valor manual quando a data informada era igual ou anterior ao início do mês/ano que você estava vendo no Dashboard. Se a data caía DENTRO do próprio mês filtrado (o caso mais comum: cadastrar o valor hoje, no meio do mês), o valor manual era ignorado e o card voltava a mostrar o cálculo antigo — foi exatamente o que você viu de novo nos mesmos prints. O item 35 corrige isso de vez, tornando esse card independente do filtro de mês/ano.

**2. Aviso amarelo removido do modal "Sobre o cálculo":**

O modal (botão "Sobre o cálculo", no topo do sistema) não mostra mais o aviso amarelo sobre a metodologia de precificação ser provisória — o resto da explicação da fórmula continua lá.

**3. "Cliente na Entrada" — lista suspensa de clientes cadastrados:**

O campo "Cliente" de "Nova entrada" (tanto no formulário completo, que também deixa escolher um produto ou serviço, quanto no formulário simples de edição de uma entrada) era texto livre — dava pra digitar qualquer nome, mas isso nunca contava para o "Valor faturado" de ninguém na aba Clientes, mesmo digitando o nome de um cliente já cadastrado. Agora é uma **lista suspensa** com os clientes já cadastrados (continua opcional — dá pra deixar em "Sem cliente identificado"). Selecionando um cliente:

- A entrada fica de verdade vinculada a ele.
- Uma entrada avulsa (sem produto/serviço, tipo um aporte ou reembolso) com um cliente selecionado passa a somar no **"Valor faturado"** dele, na aba Clientes.
- Também aparece no **Top Clientes do Dashboard**.
- Uma entrada gerada automaticamente por uma Venda **nunca soma essa conta de novo** (ela já é contada através da própria venda) — não tem duplicidade nesse cálculo.
- Excluir um cliente não apaga as entradas dele — só desvincula (`cliente_id` some, o valor e a data continuam no histórico), igual já acontecia com vendas.

**4. Produto ou Serviço em "O que foi vendido" (Nova entrada):**

O campo "O que foi vendido" da tela de Entradas só listava produtos cadastrados. Se a empresa também tem serviços cadastrados, agora aparece um seletor **Produto / Serviço** logo acima da busca — escolhendo "Serviço", a lista (e a busca) passam a mostrar os serviços cadastrados, e o valor sugerido é calculado a partir do valor do serviço (em vez do preço de venda de um produto). Selecionar um serviço gera uma Venda com o item marcado como serviço, exatamente como já acontecia no formulário multi-item de "Nova venda" — só que agora também nesse formulário único e mais rápido. Se a empresa só tem produtos (ou só serviços) cadastrados, o seletor nem aparece — a lista já mostra direto o que existe, sem perguntar.

**5. Visual do card "Resumo dos seus gastos" (Dashboard):**

Você pediu para deixar esse card mais bonito, com cores e nomes — sem virar um gráfico, só a tabela mesmo com mais identidade visual. Cada categoria (Aluguel, Energia, Marketing...) ganhou um pontinho colorido ao lado do nome (uma cor por categoria, só identidade visual, não muda nenhum cálculo). O valor "Real" de cada categoria com um Estimado cadastrado fica **verde** quando está dentro do orçamento e **vermelho com um ⚠️** quando estourou o estimado (categorias sem nenhum valor Estimado cadastrado em Planejado continuam neutras, já que não há com o que comparar). A linha de Total de cada grupo (Fixos/Variáveis) ganhou um fundo destacado para ficar mais fácil de bater o olho.

### 34.1 O que rodar

Rode `sql/022_cliente_id_entradas.sql` no SQL Editor do Supabase (cole o arquivo inteiro → Run). Ele adiciona a coluna `cliente_id` na tabela `entradas` (referenciando `clientes`, apagar um cliente deixa essa coluna em branco em vez de apagar a entrada). Seguro rodar mais de uma vez. Depois, suba os arquivos alterados no GitHub.

### 34.2 Testes realizados

- **Valor em caixa sem duplicidade** (novas verificações em `tests/test-store-mock.js`): o caso que expunha o bug antigo — valor manual com data exatamente no início do período consultado — antes retornava o valor manual somado a TODO o acumulado anterior; agora retorna só o valor manual (comprovado comparando com o resultado antigo, que dá um número bem diferente). Um segundo caso, com a data do valor manual no meio de um mês com lançamentos antes e depois dela, confirma que só os lançamentos de "a partir daquela data" entram na soma.
- **Cliente na Entrada** (novas verificações em `tests/test-store-mock.js` e no novo arquivo `tests/test-cliente-entrada-produtoservico-render.js`): `Store.addEntrada`/`updateEntrada` gravam e atualizam `cliente_id`; `Calc.faturamentoPorCliente` e `Calc.topClientesPeriodo` somam uma entrada avulsa vinculada a um cliente (e continuam funcionando sem esse parâmetro novo, por compatibilidade); uma entrada gerada por uma venda nunca tem `clienteId` preenchido (evita duplicidade); trocar o cliente vinculado numa entrada reflete corretamente nos dois clientes (some de um, aparece no outro); excluir um cliente desvincula a entrada sem apagá-la. No navegador: o dropdown aparece nos dois formulários (completo e simples), com a opção de deixar sem cliente; salvar com um cliente escolhido reflete no "Valor faturado" da aba Clientes.
- **Produto/Serviço em "O que foi vendido"** (`tests/test-cliente-entrada-produtoservico-render.js`): o seletor aparece só quando a empresa tem produto E serviço cadastrados; trocar para "Serviço" troca a lista e a busca; selecionar um serviço calcula o valor sugerido a partir do valor dele e mostra Quantidade; salvar cria uma Venda com o item marcado como serviço.
- **Modal sem o aviso amarelo**: verificado que o texto de aviso não aparece mais, mantendo o resto da explicação da fórmula.
- **Visual do "Resumo dos seus gastos"** (novas verificações em `tests/test-etapa4-dashboard-render.js`, reaproveitando o fixture que já tinha uma categoria dentro do orçamento e outra estourada): "Aluguel" (real 90, estimado 930) mostra o Real na cor de sucesso sem aviso; "Materiais" (real 341,50, estimado 100) mostra o Real na cor de erro com o ⚠️; toda categoria tem o pontinho colorido; a linha de Total tem o fundo destacado.
- **Regressão completa**: a suíte ganhou 1 arquivo de teste novo (45 no total); os demais continuam passando — 2 arquivos precisaram ser ajustados: `test-etapa7-3-entrada-unica-render.js` (preenchia o antigo campo de texto livre "Cliente", agora seleciona um cliente cadastrado no dropdown, com o fixture ganhando 2 clientes de exemplo) e `test-etapa4-dashboard-render.js` (ganhou as verificações novas do item acima, sem perder nenhuma das anteriores).

## 35. "Valor em caixa" passa a ser sempre "quanto tem em caixa agora" (independente do filtro de mês/ano)

Você mandou de volta os mesmos prints do bug original (R$ 27.390,11 no Dashboard contra R$ 3.609,48 cadastrado em Configurações) e perguntou se eu tinha entendido o que você queria. Reanalisando: a correção do item 34.1 só trocava a base pelo valor manual quando a data cadastrada era igual ou anterior ao início do mês/ano que o Dashboard estava filtrando — ela nunca disparava quando a data caía dentro do PRÓPRIO mês em que você estava olhando (que é o caso mais comum: você cadastra o valor hoje, no meio do mês, e o card deveria refletir isso na hora). Fora dessa condição, o cálculo caía de volta no comportamento "soma tudo antes do mês", que é exatamente o que produzia aquele número bem maior e sem relação com o valor que você tinha acabado de informar.

Perguntei diretamente como você espera que esse card se comporte, com um exemplo numérico, e você escolheu: **o "Valor em caixa" deve ser sempre "hoje", direto — ignorando completamente o filtro de mês/ano do Dashboard.** Ou seja, esse card virou "quanto tem em caixa agora" (valor manual + tudo que entrou/saiu desde a data cadastrada até hoje, sem limite superior de data), sempre o mesmo número não importa qual mês/ano você estiver vendo no Dashboard — diferente de Faturamento e Gastos, que continuam mudando com o filtro.

Implementação: criada uma função nova, `Calc.valorEmCaixaAtual(entradas, saidas, saldoManual)`, que nem recebe mês/ano como parâmetro (por isso é sempre o mesmo valor, filtrando ou não). `Calc.saldoInicial` (usada até aqui, "saldo antes de um período") foi mantida no código sem alterações — só deixou de ser chamada pelo Dashboard — para não descartar a cobertura de teste que já existia em cima dela e por não haver mais nenhuma tela que precise de um "saldo antes de tal mês". O rótulo do card no Dashboard também mudou: em vez de "antes de setembro"/"antes de 2026", agora mostra "atualizado agora" (ou "sem valor cadastrado em Configurações", quando a empresa nunca preencheu o campo) seguido de "não muda com o filtro de período" — para deixar claro, na própria tela, que esse número é diferente de Faturamento/Gastos. O texto de ajuda em Configurações também foi atualizado no mesmo sentido.

Sem valor manual cadastrado, o cálculo passou a somar TUDO que já foi lançado desde o início (não há uma "data zero" informada pela usuária para servir de base — a única base neutra possível é zero).

### 35.1 O que rodar

Nada — este ajuste é só de cálculo e de tela, não mexe no banco de dados (nenhuma coluna nova, nenhuma tabela nova). Basta subir os arquivos alterados no GitHub.

### 35.2 Testes realizados

- **`Calc.valorEmCaixaAtual`** (novas verificações em `tests/test-store-mock.js`): sem valor manual, soma tudo que já foi lançado (entradas − saídas), sem nenhuma base; com valor manual bem anterior a tudo, soma tudo + o manual; com o valor manual cadastrado no MEIO de um mês com lançamentos antes e depois dele, soma só os lançamentos "a partir daquela data" (sem duplicar os de antes, e sem ignorar o valor manual); comprovado que a função nunca corta num limite superior de data (um lançamento de um mês seguinte ao da data manual também entra na soma).
- **Dashboard sem o bug relatado** (`tests/test-cliente-entrada-produtoservico-render.js`, cenário reescrito para reproduzir o caso exato reportado): fixture com a data do valor em caixa (13/09) no MESMO mês que o Dashboard está filtrando (setembro/2026), com um lançamento antes dela (05/09, R$1.000) e um depois (20/09, R$80). Confirmado que o card mostra R$580,00 (500 do manual + 80 do lançamento depois da data) — nem R$0,00 (o valor manual sendo ignorado, o bug relatado) nem R$1.580,00 (duplicando o lançamento anterior à data).
- **Regressão completa**: os 45 arquivos de teste da suíte passam sem nenhuma outra alteração de comportamento — nenhum arquivo novo, nenhum outro arquivo precisou ser ajustado.

## 36. Busca + ordem alfabética em todas as telas de lista, e margem sobre o preço de venda (além da margem sobre o custo)

Pedido em duas partes, junto com prints da tela de Precificação do "Suco de maracujá":

> "Preciso que em todas as abas, Produtos, analise, insumos, precificação... todas TODAS que tenha uma lista grande tenha a opção de pesquisar e que todas fiquem em ordem alfabética. QUERO que além da margem sugerida, eu quero que calcule automaticamente a margem da precificação em cima do preço de venda."

**Parte 1 — busca + ordem alfabética.** Produtos e Insumos já tinham esse padrão desde o ajuste 27 (busca ignorando acentos + ordenação alfabética pt-BR) — não foram alterados. O mesmo padrão foi generalizado em `js/utils.js` (`semAcento` e `filtrarOrdenarPorNome`, esta última aceitando tanto o nome de um campo — ex: `'nome'` — quanto uma função, para telas sem um único campo "nome") e aplicado em: Serviços, Precificação (lista de produtos e lista de serviços, cada uma com sua própria busca), Análise Gerencial (tabela "Comparação entre produtos"), Taxas e Despesas, Montar Combos, Custos Fixos (busca por categoria OU descrição, já que não existe um campo "nome" único), Categorias (as três listas — entrada, saída e categorias de produto — cada uma com sua própria busca), Lista de Compras e Controle de Estoque. Em todos os casos o padrão é o mesmo de Produtos/Insumos: o campo de busca fica FORA do bloco que é repintado a cada tecla digitada, então o cursor nunca "pula" enquanto você digita; KPIs e totais (soma de percentuais, total de custos fixos, valor total da lista de compras, etc.) sempre somam TODOS os itens cadastrados, independente do texto de busca — só a tabela é filtrada.

Duas exceções deliberadas: em **Clientes**, a lista continua ordenada por valor faturado (do maior para o menor) — um recurso de ranking já existente e confirmado antes — com a busca por nome entrando por cima desse ranking, sem substituí-lo; se preferir a lista de Clientes em ordem alfabética por padrão (com um botão para alternar para "por faturamento"), me avise que ajusto. Em **Vendas, Entradas, Saídas, Movimentações, Contratos e Planejado x Realizado** não foi adicionada busca por nome — são listas organizadas por data/período, com seus próprios filtros de mês/ano, e "ordem alfabética" não faz sentido para um histórico de lançamentos.

**Parte 2 — margem sobre o preço de venda.** Até aqui, a única "margem" calculada em Precificação (Produtos e Serviços) era sobre o CUSTO (na prática um markup — pedido explícito de um ajuste anterior, ponto 4 da lista pós-Etapa 7). Agora, ao lado dela, o sistema calcula automaticamente também a margem sobre o PREÇO DE VENDA sugerido (`lucro ÷ preço sugerido`, a leitura clássica de "margem" em contabilidade) — as duas convivem, uma nunca substitui a outra. Aparece como um novo card "Margem sobre o preço de venda" na página de detalhe da Precificação (Produtos e Serviços), logo ao lado do card "Margem de lucro" (sobre o custo); e na seção "Preço atual x preço sugerido" da mesma página, os dois cards de margem agora mostram as duas leituras juntas (ex: "margem 60% sobre o custo · 37,5% sobre o preço"). As tabelas-resumo de Precificação e Análise Gerencial não foram alteradas (continuam mostrando só a margem sobre o custo, para não sobrecarregar a tabela) — se quiser essa segunda margem também nas tabelas, me avise.

### 36.1 O que rodar

Nada — ajuste só de cálculo e de tela, não mexe no banco de dados (nenhuma coluna nova, nenhuma tabela nova). Basta subir os arquivos alterados no GitHub.

### 36.2 Testes realizados

- **`filtrarOrdenarPorNome`/`semAcento`** (novo arquivo `tests/test-busca-alfabetica-margem-preco.js`): busca ignora acentos e maiúsculas/minúsculas em ambos os lados (ex: buscar "maracuja" encontra "Maracujá"); ordena alfabeticamente em pt-BR mesmo com acentos; busca sem resultado devolve lista vazia (nunca inventa item); busca vazia devolve a lista inteira, só ordenada; aceita um campo composto via função (caso de Custos Fixos — categoria + descrição).
- **`margemSobrePrecoPct`/`margemAtualSobrePrecoPct`** (mesmo arquivo novo): confirmado que a margem sobre o custo (`margemPct`/`margemAtualPct`) continua exatamente igual a antes, em Produtos e Serviços; a nova margem sobre o preço bate com `lucro ÷ preço` no exemplo numérico calculado à mão; nenhuma divisão por zero quando o produto ainda não tem custo cadastrado (a função continua devolvendo erro, como antes).
- **Regressão completa**: os 46 arquivos de teste da suíte (45 já existentes + o novo) passam sem nenhuma outra alteração de comportamento.

## 37. Editar parcela de contrato, e botão para ocultar o menu lateral

Dois pedidos pontuais:

**Editar parcela de contrato.** Em "Ver parcelas" (tela de Contratos), até aqui só dava para marcar uma parcela como recebida ou excluí-la — se o valor ou a data prevista tivessem sido digitados errado, a única saída era excluir a parcela e criar outra (perdendo a numeração original). Agora existe um botão "✏️ Editar parcela" ao lado do de excluir: clicando nele, a linha da parcela vira um formulário rápido (valor + data prevista) com "Salvar"/"Cancelar", sem precisar sair da lista de parcelas. Só funciona em parcelas que ainda não foram recebidas — uma parcela já paga não pode ser editada (mesma regra que já existia para excluir uma parcela paga: nunca alterar o histórico de algo que já virou uma Entrada financeira). O valor total do contrato é sempre recalculado automaticamente depois da edição, como já acontecia ao adicionar ou remover uma parcela.

**Botão de ocultar o menu lateral.** Em telas maiores (computador), agora tem um botão "«" ao lado do título de cada página que esconde o menu lateral inteiro, dando mais espaço pra tela — clicar de novo ("»") traz ele de volta. A preferência fica lembrada no navegador entre uma visita e outra. No celular, onde o menu já funciona diferente (escondido por padrão, aberto pelo ☰), esse botão novo nem aparece, pra não conviver com o hambúrguer que já faz o mesmo papel lá.

### 37.1 O que rodar

Nada — os dois ajustes são só de tela/interface. O de parcelas usa uma coluna que já existe (`contratos_parcelas.valor`/`data_prevista`); o de ocultar o menu não mexe em banco de dados nenhum.

### 37.2 Testes realizados

- **`Store.updateParcelaContrato`** (novas verificações em `tests/test-store-mock.js`): bloqueia edição de uma parcela já recebida (e confirma que o valor original permanece intacto no banco); edita valor e data de uma parcela pendente e confirma que o valor total do contrato é recalculado corretamente e que a mudança é persistida no banco; devolve erro (sem quebrar) para uma parcela inexistente.
- **Regressão completa**: os 46 arquivos de teste da suíte passam sem nenhuma outra alteração de comportamento.
- **Botão de ocultar o menu**: verificação manual recomendada após subir os arquivos (é uma mudança só de tela, sem lógica de cálculo para cobrir em teste automatizado) — clicar no botão "«" no computador, confirmar que o menu some e a tela ganha o espaço todo, clicar em "»" para trazer de volta, e recarregar a página para confirmar que a preferência foi lembrada.

## 38. Diagnóstico do erro "Não foi possível salvar 'entrada'..." (e confirmação de que editar entrada já existe)

A usuária relatou que, toda vez que registra uma entrada — inclusive as geradas automaticamente ao marcar uma parcela de contrato como recebida —, aparece o aviso vermelho "Não foi possível salvar 'entrada' no banco de dados. Verifique sua conexão e tente novamente.", mas mesmo assim o lançamento aparece na tela.

**O que foi investigado.** O sistema é desenhado para nunca esconder um erro de gravação (ver o comentário no topo de `js/store.js`): toda função `addX/updateX/removeX` primeiro atualiza a tela na hora (por isso o lançamento aparece imediatamente) e, em paralelo, tenta gravar no Supabase — se a gravação falhar, o aviso aparece, mas o que já apareceu na tela **não é desfeito automaticamente**. Ou seja: "aparece na tela mas dá erro" não quer dizer necessariamente "salvou mesmo assim" — pode ser que a gravação de fato tenha falhado, e o lançamento só continue visível até a próxima vez que a página recarregar os dados do banco (nesse momento ele sumiria, porque nunca chegou a ser gravado).

Foram descartadas como causa: o gatilho que preenche automaticamente quem lançou o registro (`tg_set_criado_por`) e a trava que evita importar duas vezes a mesma linha de um relatório importado (`uq_entradas_referencia_externa`) — nenhum dos dois se aplica ao caminho de "marcar parcela como recebida". Não foi encontrada nenhuma causa certa nesta rodada porque isso depende de ver o erro técnico exato que o banco da FLYNOW (o projeto Supabase da empresa) devolve — algo que só aparece nos bastidores, sem acesso direto ao projeto.

**O que foi corrigido nesta parte:** o aviso de erro agora inclui, entre parênteses, o motivo técnico exato devolvido pelo banco (mensagem + código), em vez de mostrar sempre o mesmo texto genérico. Assim, da próxima vez que isso acontecer, um print da tela já é suficiente para descobrir a causa exata (por exemplo, se for um problema de permissão de acesso, o texto vai mostrar algo como "new row violates row-level security policy" — se for outra coisa, o texto técnico vai apontar exatamente o quê).

**Sobre "editar uma entrada":** essa opção já existe hoje — na tela Entradas, o botão "✏️" ao lado de cada lançamento abre o mesmo formulário de cadastro já preenchido, incluindo entradas que vieram de uma parcela de contrato recebida. Nenhuma mudança de código foi necessária para isso; se o que falta é diferente (por exemplo, poder corrigir uma parcela que já foi marcada como recebida diretamente na tela de Contratos, hoje bloqueado de propósito para proteger o lançamento financeiro já gerado), vale confirmar para ajustar essa regra especificamente.

### 38.1 O que rodar

Nada de novo no banco — só o texto do aviso de erro mudou (`js/store.js`).

### 38.2 Testes realizados

- **Novo teste em `tests/test-store-mock.js`**: simula um erro de verdade vindo do banco falso (código `42501`, mensagem de violação de política de segurança) ao gravar uma entrada, e confirma que o aviso de erro exibido inclui essa mensagem e esse código — e confirma também que o lançamento permanece na tela mesmo com o erro (reproduzindo exatamente o comportamento relatado).
- **Regressão completa**: os 46 arquivos de teste da suíte passam sem nenhuma outra alteração de comportamento.
- Também foi corrigido, nesta mesma rodada de testes, um problema no próprio mock de teste: o elemento de aviso (toast) simulado era recriado do zero a cada consulta, então nenhum teste anterior conseguia realmente conferir o texto que aparecia nele — agora o mock reaproveita um único elemento, e o novo teste acima é o primeiro a checar o texto do aviso de verdade.

## 39. Compras no cartão de crédito (previsão em Planejado x Realizado)

Pedido da usuária: registrar uma compra parcelada feita num cartão de crédito — item, fornecedor, valor total, quantas parcelas e o dia de pagamento — e já ver esse valor dividido mês a mês dentro do Planejado x Realizado, sem precisar montar a divisão na mão.

**Cadastro de Cartões (novo, em Cadastros).** Uma lista simples (só o nome do cartão, ex: "Nubank PJ", "Inter") — igual Clientes/Categorias — usada só para identificar em qual cartão uma compra foi feita.

**Compras no cartão (dentro de Planejado x Realizado).** Um novo card "Compras no cartão de crédito" foi adicionado nessa tela, com a lista de compras já cadastradas e um botão "+ Nova compra no cartão". Cada compra pede: cartão, categoria de saída (pra saber onde ela entra no comparativo acima), item, fornecedor (opcional), valor total, quantas vezes e o dia de pagamento da fatura. A partir desses 4 números (valor total, parcelas, dia de pagamento e data da compra), o sistema já calcula sozinho o calendário completo de parcelas: o valor de cada parcela (valor total ÷ parcelas, com o arredondamento de centavos, se houver, ficando na última parcela) e em qual mês cada uma cai (a 1ª parcela entra no mês da própria compra se o dia de pagamento ainda não tiver passado; senão, no mês seguinte — e as parcelas seguintes vêm uma por mês a partir daí). Um botão "👁️ Ver parcelas" mostra esse calendário completo (mês a mês) de qualquer compra.

**Como isso aparece no comparativo.** A parcela do mês soma automaticamente em cima do "Planejado" da categoria escolhida, naquele mês — se você já tinha definido um valor planejado manual pra ela, os dois aparecem somados (com uma notinha mostrando quanto é manual e quanto é de cartão); se não tinha nenhum valor definido, a categoria deixa de aparecer como "não definido" e passa a mostrar só a previsão do cartão. **Importante: isso é só previsão** — igual às parcelas previstas de contratos que já existiam em Entradas, nada aqui vira uma Saída sozinho. A Saída de verdade continua sendo lançada manualmente por você quando a fatura do cartão é paga (evita duplicar valor, ou ficar errado se a fatura real vier diferente do previsto por causa de juros ou outras compras).

Editar uma compra (mudar valor total, nº de parcelas, dia de pagamento ou data) recalcula o calendário inteiro sozinho — não existe uma lista de parcelas gravada linha a linha pra sincronizar manualmente. Excluir uma compra tira a previsão dela do Planejado x Realizado, sem mexer em nenhuma Saída já lançada. Excluir um cartão não apaga as compras já lançadas nele, só desvincula (mesma regra já usada para excluir um Cliente).

### 39.1 O que rodar

Rodar `sql/023_cartoes_compras_cartao.sql` no SQL Editor do Supabase (cria as tabelas `cartoes` e `compras_cartao`, com Row Level Security no mesmo padrão de sempre).

### 39.2 Testes realizados

- **Novas verificações em `tests/test-store-mock.js`** para `Calc.parcelasCompraCartao` (calendário de parcelas: quantidade certa, mês da 1ª parcela conforme o dia de pagamento, soma batendo exatamente com o valor total, arredondamento na última parcela), `Calc.planejadoXRealizado` com compras no cartão (soma em cima do planejado manual existente, aparece mesmo sem planejado manual definido, não inventa nada em mês sem parcela) e o CRUD completo de `Store.addCartao/updateCartao/removeCartao/addCompraCartao/updateCompraCartao/removeCompraCartao` (incluindo editar uma compra e o calendário inteiro se reorganizar sozinho, e excluir um cartão sem apagar as compras já lançadas nele).
- **Regressão completa**: os 46 arquivos de teste da suíte passam. Como `Store.init()` agora também carrega as tabelas `cartoes`/`compras_cartao`, os bancos falsos de 9 outros arquivos de teste (cada um com seu próprio mock) precisaram ganhar essas duas chaves vazias — e um teste de menu (`test-ajuste9-lista6-render.js`) precisou ser atualizado porque o grupo "Cadastros" ganhou um 6º item ("Cartões").

## 40. Editar uma parcela de contrato já recebida

Pedido da usuária: em Contratos → "Parcelas do contrato", o botão "✏️" só aparecia em parcelas ainda pendentes — uma parcela já marcada como recebida não podia ser editada de jeito nenhum, só apagada (e nem isso, se já tivesse sido paga). Se o valor ou a data fossem digitados errados na hora de marcar como recebida, não tinha como corrigir.

**O que mudou.** Agora o "✏️" aparece também nas parcelas já recebidas. Ao clicar, abre um campo para editar o valor e a data de recebimento (não a data prevista, que não faz mais sentido depois de paga). Ao salvar, além de corrigir a parcela, o sistema tenta encontrar a Entrada financeira que foi gerada automaticamente por aquela parcela (em Entradas) e corrige o valor/data dela também — pra nunca deixar o contrato e o financeiro desalinhados.

**O aviso mostrado ao salvar** informa qual dos dois aconteceu: "Parcela e a entrada financeira vinculada foram atualizadas" quando os dois foram corrigidos juntos, ou um aviso amarelo/vermelho explicando que a entrada não foi encontrada (ver ressalva abaixo) e que a correção nela, se precisar, tem que ser feita manualmente na tela Entradas.

**Ressalva importante — parcelas recebidas ANTES desta atualização.** Esse vínculo entre a parcela e a Entrada gerada por ela (`entradas.parcela_contrato_id`, nova coluna) só é preenchido a partir de agora, quando você marcar uma parcela como recebida depois de rodar o SQL abaixo. Uma parcela que **já estava** marcada como recebida antes disso não tem esse vínculo salvo — editá-la vai funcionar normalmente (a parcela é corrigida), mas o sistema não vai achar a Entrada correspondente pra corrigir automaticamente, e vai avisar disso na hora. Nesse caso, se precisar corrigir o valor/data também na Entrada, é só fazer manualmente em Entradas (usando o "✏️" que já existe lá).

Excluir uma parcela já recebida continua bloqueado, exatamente como antes — só a edição foi liberada, porque corrigir um número já digitado é bem diferente de apagar um histórico de recebimento.

### 40.1 O que rodar

Rodar `sql/024_parcela_contrato_id_entradas.sql` no SQL Editor do Supabase (adiciona a coluna `entradas.parcela_contrato_id`, ligando cada entrada gerada por uma parcela de contrato à parcela exata que a gerou). Seguro rodar mais de uma vez.

### 40.2 Testes realizados

- **Novas verificações em `tests/test-store-mock.js`**: confirma que a Entrada gerada ao marcar uma parcela como recebida agora guarda o vínculo (`parcelaContratoId`); que `Store.updateParcelaContrato` permite editar uma parcela já recebida (valor e data de recebimento), recalcula o valor do contrato e persiste tudo no banco; que a Entrada vinculada é corrigida junto (valor e data) e isso também é persistido; que uma parcela paga *sem* Entrada vinculada encontrada (simulando uma parcela recebida antes desta atualização) ainda é editada normalmente, mas o retorno sinaliza que não encontrou a entrada pra corrigir; e que `removeParcelaContrato` continua bloqueando a remoção de uma parcela já paga (só a edição foi liberada).
- **Regressão completa**: os 46 arquivos de teste da suíte passam, incluindo uma conta que precisou ser recalculada em um teste já existente (o valor total do contrato de teste mudou depois que a parcela1 passou a ser editada dentro do próprio teste).

## 41. Excluir uma parcela de contrato já recebida (antes só editar tinha sido liberado)

Pedido da usuária, na sequência direta da parte anterior: "eu consigo editar mas não exclui, e quando eu excluir se tiver nas entradas tem que excluir também". Ou seja: em "Parcelas do contrato", uma parcela já recebida ganhou o "✏️" na parte 28, mas o "🗑️" continuava aparecendo só nas pendentes — parcela paga não podia ser excluída de jeito nenhum.

**O que mudou.** O "🗑️" agora aparece também nas parcelas já recebidas. Ao confirmar a exclusão, além de remover a parcela do contrato, o sistema procura a Entrada financeira que tinha sido gerada automaticamente por aquela parcela (em Entradas) e exclui ela também — pra nunca sobrar um lançamento financeiro solto, sem a parcela que o originou. A confirmação, nesse caso, avisa especificamente que a entrada vinculada também vai ser excluída.

**Mesma ressalva da parte anterior — parcelas recebidas antes da parte 28.** O vínculo entre a parcela e a Entrada que ela gerou (`entradas.parcela_contrato_id`) só existe para parcelas marcadas como recebidas a partir daquela atualização. Excluir uma parcela paga que não tem esse vínculo (recebida antes disso) continua funcionando — a parcela é removida —, mas o sistema não acha a Entrada correspondente pra excluir automaticamente, e avisa disso na hora. Nesse caso, se a entrada ainda existir e precisar sair, é só excluir manualmente em Entradas.

Nenhuma tabela nova nem coluna nova nesta parte — é só uma continuação da parte 28, usando o mesmo vínculo (`parcela_contrato_id`) já criado por `sql/024`. Se você já rodou aquele SQL, não precisa rodar nada novo agora.

### 41.1 O que rodar

Nada novo no banco (reaproveita `sql/024_parcela_contrato_id_entradas.sql` da parte 28 — se ainda não rodou aquele, é só isso que falta).

### 41.2 Testes realizados

- **Novas verificações em `tests/test-store-mock.js`**: uma parcela criada e marcada como recebida só para este teste é removida com `Store.removeParcelaContrato`, e confirma que a Entrada vinculada a ela também é removida (do cache local e do banco falso), e que o valor do contrato volta ao valor original depois da limpeza; um segundo caso confirma que remover uma parcela paga *sem* Entrada vinculada encontrada (simulando uma parcela recebida antes da parte 28) ainda remove a parcela normalmente, mas sinaliza que não achou a entrada pra remover junto.
- **Teste de tela ajustado** (`tests/test-etapa5-contratos-render.js`): o smoke test que antes confirmava que excluir uma parcela paga era bloqueado agora confirma o oposto — que o botão de excluir aparece também numa parcela já recebida (sem de fato clicar nele nesse teste, pra não desmontar os dados usados pelos checks seguintes de Entradas — a exclusão de verdade, com a Entrada vinculada sendo removida junto, já é coberta em profundidade no `test-store-mock.js`).
- **Regressão completa**: os 46 arquivos de teste da suíte passam, checado também em cópia limpa do projeto.

## 42. "Valor faturado" (tela Clientes) passa a somar só as Entradas de verdade

Pedido da usuária, olhando a lista de Clientes: "aqui ta somando o valor do contrato + as entradas, eu quero que some somente as entradas". Até aqui, "Valor faturado" somava o valor TOTAL das vendas do cliente (mesmo uma venda fiado ainda não recebida) + o valor TOTAL dos contratos vinculados a ele (mesmo com parcelas ainda pendentes) + as entradas avulsas. Isso inflava o número: um contrato de R$1.500 com só R$500 já recebidos aparecia todo (R$1.500) na conta do cliente, como se já tivesse entrado inteiro no caixa.

**O que mudou.** "Valor faturado" agora soma só as Entradas que já existem de verdade (dinheiro que já entrou): vendas já pagas, parcelas de contrato já recebidas, e entradas avulsas lançadas com o cliente selecionado. Uma venda fiado ainda não recebida, ou uma parcela de contrato ainda pendente, não geram Entrada — então não entram nessa soma até que sejam efetivamente recebidas. O texto de ajuda acima da tabela, em Clientes, foi atualizado para explicar isso.

Como a Entrada gerada automaticamente por uma venda ou por uma parcela de contrato guarda só o nome do cliente (não o cadastro dele), o cálculo passou a olhar também para `vendas`/`contratos` só pra achar essa ligação (qual venda/contrato é desse cliente) — mas o valor somado é sempre o da Entrada, nunca o da venda/contrato em si.

### 42.1 O que rodar

Nada no banco — é só lógica de cálculo (`js/calculos.js`) e o texto de ajuda da tela (`js/render-clientes.js`).

### 42.2 Testes realizados

- **`tests/test-store-mock.js`**: novo teste confirma que a Entrada gerada por uma parcela de contrato já recebida entra na soma do "Valor faturado" do cliente, mas as parcelas ainda pendentes do mesmo contrato não entram (o total fica bem abaixo do valor cheio do contrato). Um teste antigo, que checava que a função "funciona sem o 4º parâmetro (entradas)", foi corrigido — como o cálculo agora é só sobre entradas, sem esse parâmetro o resultado é sempre 0 (nunca mais inventa um valor a partir de vendas/contratos).
- **`tests/test-etapa5-ajuste7-render.js`** (smoke test de tela): o cenário de teste tinha uma venda fiado ainda não recebida e um contrato com a única parcela ainda pendente — o valor esperado de "Valor faturado" foi corrigido de R$3.500,00 (que incluía os dois, ainda não recebidos) para R$1.300,00 (só as 2 vendas já pagas desse cliente).

## 43. Catálogo Online (piloto VK Shoes) — Etapa A: cadastro (fotos, tamanhos, campos de catálogo)

Cliente VK Shoes (revende sapatos) perguntou se dava pra ter um catálogo online, com fotos e descrição, ligado ao estoque real. Análise técnica completa foi feita e salva no projeto FLYNOW ("FLYNOW GESTÃO - Catálogo Online (piloto VK Shoes) - Análise Técnica"), com o plano dividido em 4 etapas. Esta parte é só a **Etapa A**: o cadastro. Não existe vitrine pública ainda, e a tela de Vendas não muda nesta etapa — isso vem nas próximas (B, C, D), cada uma sujeita a aprovação antes de começar.

Decisões já confirmadas com a usuária: escopo final é vitrine + carrinho + pedido via WhatsApp (etapas C/D, futuras); os produtos com variação de tamanho usam uma faixa fixa de **33 a 44** (não é numeração livre por produto); o WhatsApp do catálogo é o mesmo já usado pela empresa; e por enquanto é um piloto só pra VK Shoes (mas dentro do mesmo modelo multiempresa — qualquer empresa cliente poderá ativar depois).

**O que foi adicionado nesta etapa:**

- **Variação de tamanho.** Em "Editar dados do produto", um novo checkbox "Tem variação de tamanho (calçado)?". Ao marcar e salvar, o sistema cria automaticamente 12 linhas de estoque (tamanhos 33 a 44, todas começando em 0) pro produto. A partir daí, a tela do produto ganha uma seção "Estoque por tamanho", com um campo numérico por tamanho — o estoque total do produto (usado em todo o resto do sistema: alertas de estoque baixo, Lista de Compras, Controle de Estoque) passa a ser sempre a SOMA desses tamanhos, calculada automaticamente. O campo antigo "Estoque atual" do formulário de edição se esconde quando a variação está ligada (e mostra um aviso explicando onde editar agora), pra não ter dois lugares controlando o mesmo número.
- **Fotos do produto.** Nova seção "Fotos do produto" na tela de cada produto, com upload de imagem (JPG/PNG), miniaturas, botão de excluir foto e botão de definir qualquer foto como capa (a primeira foto vira capa automaticamente). As fotos ficam guardadas no Supabase Storage, num bucket público chamado `produtos-fotos`.
- **Campos de catálogo.** Nova seção "Catálogo online" na tela de cada produto: um checkbox pra escolher se aquele produto aparece (ou não) na futura vitrine pública, e um campo de descrição voltado pro cliente final (pode ser diferente de qualquer observação interna do produto).

**Nada disso aparece pra clientes finais ainda** — é só cadastro, preparando o terreno. A vitrine pública (Etapa C) e o carrinho com pedido via WhatsApp (Etapa D) são as próximas etapas, cada uma com sua própria validação antes de começar.

### 43.1 O que rodar

1. **SQL** (`sql/025_catalogo_online_variacao_tamanho.sql`): cria as tabelas `fichas_tecnicas_variacoes` e `fichas_tecnicas_fotos`, adiciona as colunas novas em `fichas_tecnicas` (`tem_variacao`, `visivel_catalogo`, `descricao_catalogo`) e em `companies` (`catalogo_ativo`, `catalogo_slug`, `whatsapp_catalogo`), e configura o RLS de sempre (só a própria empresa enxerga seus dados). Seguro rodar mais de uma vez.
2. **Passo manual no Supabase Dashboard (fora do SQL Editor, uma vez só):** Storage → New bucket → nome `produtos-fotos` → marcar **"Public bucket"** → Save. **Sem isso, o upload de fotos não funciona** — o sistema mostra um aviso claro se tentar sem o bucket configurado.

### 43.2 Testes realizados

- **`tests/test-store-mock.js`**: cobertura completa dos novos métodos de `Store` — criação automática das 12 variações (33 a 44) ao ligar `temVariacao`, sem duplicar se já existiam; `updateEstoqueVariacao` (isolamento entre tamanhos, recálculo do total, erro pra tamanho inválido, não recria variações já existentes); `visivelCatalogo`/`descricaoCatalogo` salvando e persistindo; upload de foto (sucesso e erro de produto não encontrado); adicionar/remover/definir capa de foto (incluindo o caso de remover a última foto restante); e os novos campos de `updateMeta` (`catalogoAtivo`, `catalogoSlug`, `whatsappCatalogo`).
- **Novo `tests/test-catalogo-online-render.js`** (smoke test de tela, navegador real): confirma que o toggle "Tem variação de tamanho" aparece no formulário de edição; que ligá-lo cria a grade de 12 campos (33 a 44) na tela; que editar um tamanho pela tela atualiza o Store e o total exibido; que o checkbox e a descrição do catálogo salvam corretamente; e que a seção de fotos reflete fielmente o que está no Store (adicionar, trocar capa, remover).
- **Regressão completa**: os 47 arquivos de teste da suíte passam, checado também em cópia limpa do projeto.

## 44. Catálogo Online — visual do cadastro (Estoque por tamanho, Fotos, Catálogo) redesenhado

Pedido da usuária, vendo a parte 31 pela primeira vez: "eu acho que devia ser uma coisa separada, mais destacada, uma cor destacada informando estoque-catálogo, tá tudo muito branco, é só texto, tá confuso, muito texto e informação, deixa mais visual e separado". As 3 seções novas da Etapa A (Estoque por tamanho, Fotos do produto, Catálogo online) estavam soltas na tela do produto, no mesmo estilo de texto simples do resto da ficha — sem nenhum destaque visual que deixasse claro que aquilo é um bloco só, de um recurso novo.

**O que mudou.** As 3 seções agora vivem dentro de um único bloco visual destacado — "Catálogo Online" — com cabeçalho escuro (gradiente azul-marinho → lilás, cores da marca FLYNOW) mostrando o nome do recurso, uma etiqueta "Piloto VK Shoes" e, do lado direito, um indicador colorido que já mostra de cara se o produto está "✅ Visível no catálogo" ou "🚫 Fora do catálogo" (clicável — liga/desliga direto por ali). Dentro do bloco, cada parte (Estoque por tamanho / Fotos do produto / Descrição para o catálogo) ganhou seu próprio cartão branco com um ícone e um título curto, ao invés de títulos genéricos em cima de texto corrido. Os tamanhos sem estoque (33 a 44) agora aparecem com um contorno laranja de aviso, pra chamar atenção visualmente sem precisar ler número por número. As fotos ganharam miniaturas maiores com cantos arredondados, um selo verde "CAPA" na foto de capa, e uma caixa com borda pontilhada e ícone quando ainda não tem nenhuma foto (em vez de só um texto "Nenhuma foto adicionada ainda").

Mudança 100% visual — nenhuma lógica de `Store` foi alterada, só `css/styles.css` (novo bloco de estilos "CATÁLOGO ONLINE") e o HTML gerado em `js/render-fichas.js`.

### 44.1 O que rodar

Nada no banco — é só CSS e HTML/JS de tela.

### 44.2 Testes realizados

- **`tests/test-catalogo-online-render.js`** ajustado para os novos seletores (o checkbox de "Visível no catálogo" ganhou um id fixo, `fi_visivelCatalogo_<id>`, em vez de ser localizado pelo texto do label, que mudou) — todos os 18 checks continuam passando, incluindo os que confirmam presença das seções e o comportamento de ligar/desligar visibilidade, editar tamanho e gerenciar fotos.
- **Verificação visual**: captura de tela do bloco novo com dados de exemplo (tamanhos com estoque zerado destacados em laranja, 3 fotos com selo de capa) confirmando o layout esperado antes da entrega.
- **Regressão completa**: os 47 arquivos de teste da suíte passam, checado também em cópia limpa do projeto.

## 45. Catálogo Online — correção: fotos "subiam" sem erro mas não apareciam (faltava permissão de envio no Storage)

Depois de ver a parte 32, a usuária tentou cadastrar fotos de verdade e recebeu o erro "Não foi possível enviar a foto (Bucket not found)". Depois de criar o bucket `produtos-fotos` manualmente (passo já documentado na parte 31), o erro sumiu da tela — mas as fotos enviadas apareciam quebradas, e checando o bucket pelo Supabase Dashboard, ele continuava vazio, mesmo depois de "enviar" uma foto pela tela.

**Causa raiz.** Marcar um bucket como "Public" no Supabase controla só a LEITURA — o link de uma foto já enviada fica acessível pra qualquer pessoa, sem precisar estar logada. O ENVIO (upload) de um arquivo pro bucket é controlado à parte, por uma política de segurança (Row Level Security) na tabela interna `storage.objects` — e criar um bucket pelo Dashboard não cria nenhuma política automaticamente. Sem nenhuma política lá (o print do bucket mostrava "Policies: 0"), o Supabase não deixa ninguém enviar nada. Esse passo não tinha sido incluído no `sql/025` original porque não é um comportamento óbvio — só apareceu na prática, testando com a usuária.

**O que mudou.** Novo arquivo `sql/026_catalogo_online_storage_policies.sql`, com 4 políticas de segurança no `storage.objects`, seguindo a mesma lógica do resto do sistema: um usuário logado só pode enviar, ver, atualizar ou apagar fotos dentro da pastinha da PRÓPRIA empresa dele (o caminho de cada foto sempre começa com o id da empresa, verificado com a função `storage.foldername(name)`). Nenhum código de tela ou de `Store` mudou — é só uma política de acesso que faltava no banco.

### 45.1 O que rodar

**`sql/026_catalogo_online_storage_policies.sql`** no SQL Editor do Supabase (precisa já ter rodado o `sql/025` antes, que cria o bucket e as tabelas). Seguro rodar mais de uma vez.

Depois de rodar, as 2 fotos que ficaram "quebradas" na tela (de tentativas anteriores, que nunca chegaram a salvar de verdade no Storage) podem ser apagadas pelo 🗑️ na tela do produto e reenviadas — agora devem aparecer normalmente.

### 45.2 Testes realizados

Correção só de banco (política de acesso do Storage) — não há como simular Row Level Security do Storage nos testes automatizados existentes (eles usam um Supabase falso, sem esse tipo de regra). Validação feita em conjunto com a usuária, direto no ambiente de produção dela: erro "Bucket not found" reproduzido, causa raiz confirmada checando o bucket vazio no Dashboard e o "Policies: 0", e a política nova redigida a partir disso. **Confirmado pela usuária em produção: o envio de fotos passou a funcionar normalmente depois de criadas as 4 políticas (a criação pelo SQL Editor esbarrou num erro de permissão à parte — "must be owner of table objects" — resolvido criando as mesmas políticas pela tela Storage → Policies do Supabase Dashboard, que não tem essa restrição).**

## 46. Catálogo Online — Etapa B: Vendas passa a exigir o tamanho vendido

Continuação combinada com a usuária depois da Etapa A (cadastro) e do ajuste visual: produtos com variação de tamanho (como o tênis da VK Shoes) agora exigem escolher o tamanho na hora de registrar uma venda — sem isso, o sistema não saberia de qual tamanho descontar o estoque.

**O que mudou.** No formulário único "Nova entrada" (o mesmo usado pra registrar toda venda), escolher um produto com variação de tamanho faz aparecer um campo obrigatório "Tamanho vendido", com uma opção pra cada tamanho cadastrado — mostrando o estoque de cada um (ou "esgotado" quando zerado). Tentar salvar sem escolher o tamanho é bloqueado com um aviso. O estoque descontado é sempre o do tamanho específico escolhido — o "estoque atual" que aparece na ficha do produto (a soma de todos os tamanhos) é só recalculado automaticamente depois, nunca editado direto.

**Decisão confirmada com a usuária: vender um tamanho esgotado NÃO é bloqueado.** Se o tamanho escolhido já está com estoque zero (ou vai ficar negativo depois da venda), o sistema avisa mas deixa registrar a venda mesmo assim — o estoque desse tamanho fica negativo, sinalizando visualmente que aquele tamanho precisa de reposição, sem travar uma venda que já aconteceu de verdade (ex: numa loja física, o produto pode ter sido vendido antes do estoque no sistema ser atualizado).

Excluir uma venda de um produto com tamanho devolve o estoque certinho pro tamanho de onde saiu (nunca para o total genérico do produto).

### 46.1 O que rodar

**`sql/027_catalogo_online_venda_exige_tamanho.sql`** no SQL Editor do Supabase — adiciona uma coluna opcional "tamanho" em `vendas_itens` (pra guardar qual tamanho foi vendido) e em `movimentos_estoque` (pra manter o histórico de estoque rastreável por tamanho). Seguro rodar mais de uma vez. Precisa já ter rodado o `sql/025` antes.

### 46.2 Testes realizados

- **`tests/test-store-mock.js`**: novo bloco de testes reaproveitando o produto "tênis" já usado nos testes da Etapa A — confirma que vender um tamanho desconta só aquele tamanho (sem afetar os outros), que o estoque total do produto é recalculado corretamente, que o tamanho vendido é persistido no banco falso (`vendas_itens` e `movimentos_estoque`), que vender um tamanho já esgotado não é bloqueado (fica negativo), que uma venda sem tamanho informado (chamada direta, sem passar pela tela) não altera nenhum estoque por segurança, e que excluir uma venda devolve o estoque certinho pro tamanho de origem.
- **Novo `tests/test-catalogo-online-venda-tamanho-render.js`** (smoke test de tela, navegador real): cobre o fluxo completo pela UI — produto sem variação não mostra o campo de tamanho; produto com variação mostra o campo com as opções certas (estoque de cada tamanho, ou "esgotado"); salvar sem escolher o tamanho é bloqueado; vender um tamanho com estoque desconta só ele; vender um tamanho esgotado é permitido, com aviso. Um bug foi pego e corrigido durante a escrita deste teste: o seletor de tamanho não tinha uma opção vazia inicial, então o navegador selecionava o primeiro tamanho (33) sozinho — e a validação de "campo obrigatório" nunca disparava, porque o campo nunca ficava vazio de verdade. Corrigido adicionando um placeholder "Escolha o tamanho..." como primeira opção.

## 47. Catálogo Online — Etapas C e D: vitrine pública + carrinho com pedido via WhatsApp

Últimas duas etapas do plano original do Catálogo Online (piloto VK Shoes), entregues juntas a pedido da usuária. Antes disso, o catálogo só existia por dentro do sistema (cadastro de fotos/tamanhos/visibilidade — Etapa A — e a venda exigindo tamanho — Etapa B). Agora existe uma **página pública, sem necessidade de login**, que qualquer cliente final pode abrir (por exemplo, pelo link da bio do Instagram da loja), montar um pedido e mandar pronto pelo WhatsApp da loja. Continua **sem nenhum pagamento ou checkout dentro do sistema** — essa decisão já tinha sido tomada com a Mayara desde a análise inicial.

**Como ativar (tela Configurações → card "Catálogo Online"):** marque "Ativar catálogo online", defina um identificador da loja (o "slug" — ex: `vk-shoes`, usado no link) e o WhatsApp que vai receber os pedidos. Com os dois preenchidos, aparece o link público completo, com um botão para copiar e outro para abrir o catálogo numa aba nova. Só produtos marcados como "Visível no catálogo" (Etapa A, na ficha técnica) aparecem na vitrine.

**A vitrine pública (`catalogo.html?empresa=<slug>`):** mostra os produtos em cards com foto, nome, descrição voltada pro cliente final, preço e categoria (com filtro por categoria quando há mais de uma). Produtos com variação de tamanho mostram os tamanhos como "chips" clicáveis — os esgotados aparecem desabilitados, riscados, e é obrigatório escolher um tamanho disponível antes de conseguir adicionar ao carrinho. Produtos sem variação mostram "Esgotado" diretamente quando o estoque está zerado.

**Carrinho e pedido:** um botão flutuante mostra a quantidade de itens e abre um painel com a lista (nome, tamanho quando houver, quantidade editável, remover item) e o total sempre recalculado. O botão "Fazer pedido pelo WhatsApp" monta uma mensagem de texto já formatada (cada item, quantidade, tamanho e valor, mais o total) e abre o WhatsApp da loja com a mensagem pronta pra enviar — o cliente só confirma o envio. **O carrinho existe só na memória da aba do navegador** (como já estava combinado desde a análise inicial): fechar ou atualizar a página zera o carrinho; nada é gravado no banco de dados até a loja, do outro lado do WhatsApp, registrar a venda de verdade pelo sistema (com o tamanho certo, seguindo a Etapa B).

**Segurança do dado público — o ponto mais delicado desta entrega.** A vitrine nunca acessa as tabelas internas (`fichas_tecnicas`, `companies` etc.) diretamente — ela lê de uma **view** nova (`vw_catalogo_publico`, ver `sql/028`) que já filtra sozinha por "catálogo ativo" e "produto visível", e que **nunca expõe** quantidade exata de estoque (só um "disponível: sim/não" por tamanho), custo, fornecedor ou qualquer outro dado interno — exatamente como estava desenhado desde a análise técnica original. Só essa view ganhou permissão de leitura para visitantes sem login (`anon`); todo o resto do banco continua 100% protegido como sempre.

### 47.1 O que rodar

**`sql/028_catalogo_online_vitrine_publica.sql`** no SQL Editor do Supabase — cria a view pública `vw_catalogo_publico` e dá permissão de leitura dela para visitantes sem login. Não altera nenhuma tabela existente. Precisa já ter rodado o `sql/025` antes (Etapa A).

### 47.2 Arquivos novos

- **`catalogo.html`** — a página pública da vitrine (fora do app autenticado, não passa pela tela de login).
- **`css/catalogo-publico.css`** — visual próprio da vitrine (não depende do `css/styles.css` do app interno).
- **`js/catalogo-publico.js`** — toda a lógica da vitrine: carregar os produtos da view pública, carrinho em memória, montar a mensagem do pedido e abrir o WhatsApp.

### 47.3 Testes realizados

- **Novo `tests/test-catalogo-online-config-render.js`**: cobre o card "Catálogo Online" em Configurações — ativar/desativar, normalização do slug (remove espaço, acento, maiúscula e símbolo automaticamente, ex: "VK Shoes!" vira "vk-shoes"), o WhatsApp guardado só com dígitos mesmo digitado com formatação, e o link público só aparecendo quando o catálogo está ativo E o slug está definido.
- **Novo `tests/test-catalogo-online-vitrine-render.js`**: abre `catalogo.html` diretamente (sem passar pelo app), num navegador real, com dados de teste simulando a view pública. Cobre: link sem "empresa=" avisando "link inválido"; slug sem catálogo ativo avisando "não encontrado"; produto sem variação disponível e esgotado; produto com variação mostrando os tamanhos certos (esgotados desabilitados) e exigindo escolher um tamanho antes de habilitar "Adicionar ao carrinho"; adicionar/remover itens do carrinho e alterar quantidade com o total sempre recalculado; e o botão "Fazer pedido" montando a mensagem certa (itens, tamanho, total) e abrindo o link `wa.me` com o número certo da loja.
- Regressão completa: os 50 arquivos de teste do projeto, todos passando (checado também em cópia limpa do repositório).

### 47.4 Correção: o link copiado abria dentro do próprio sistema, em vez da página pública

A Mayara testou o link gerado pelo campo "Link do catálogo" (em Configurações) e ele veio assim: `.../#/catalogo.html?empresa=vkshoes` — abrindo a própria tela do sistema (rota `#/...`), não a vitrine pública de verdade. A causa: a função que monta esse link (`_catalogo_urlPublica`, em `js/render-config.js`) usava `location.href` como base, e removia só o último "pedaço" da URL — pensada pra funcionar mesmo com a URL contendo "index.html" (como no ambiente de teste, que roda direto de um arquivo local). No sistema publicado de verdade (Vercel), a URL não tem "index.html" visível e usa `#/config` pra navegar entre telas — a função removeu só o "config" depois da `#`, deixando o "#/" no meio do link.

**Corrigido** trocando a base do link de `location.href` (que inclui a parte depois do `#`) para `location.pathname` (que, por definição, nunca inclui o que vem depois do `#`) — elimina esse problema de raiz, em vez de tentar prever todo formato de URL possível com um ajuste pontual. Foi acrescentado também um teste que confere que o link nunca contém `#`, pra pegar qualquer regressão parecida no futuro.

## 48. Catálogo Online — logo, cores personalizadas, filtro por tamanho, modal de detalhes do produto e tela própria em Cadastros + menu lateral com grupos recolhíveis

A Mayara mandou uma rodada de feedback visual/estrutural depois de ver a vitrine e o menu lateral em produção, com 6 pedidos numa mensagem só, todos entregues juntos nesta mesma entrega:

1. Logo da loja estampada na vitrine + um "fundo bonito" no cabeçalho.
2. Cores personalizadas da vitrine (em vez de só a cor padrão da FLYNOW).
3. Cada card de produto poder ser clicado para abrir mais detalhes.
4. Filtro por tamanho na vitrine, além do filtro por categoria que já existia.
5. Cada grupo do menu lateral ganhar uma seta pra abrir/recolher, "pra ficar mais organizado".
6. O cadastro do catálogo (fotos, tamanhos/estoque, visibilidade, descrição) deixar de morar dentro de "Fichas Técnicas" e virar uma tela própria em Cadastros, que já lista os produtos e continua ligada aos mesmos dados de sempre.

**1 e 2 — Logo e cores personalizadas da vitrine.** Em Configurações → card "Catálogo Online", 3 campos novos: upload da logo (reaproveita o mesmo bucket "produtos-fotos" já usado nas fotos de produto, num subcaminho `<empresa>/_logo/...` — sem precisar configurar nenhum bucket ou política novos no Supabase) com botão de remover, e dois seletores de cor (`<input type="color">`) — "Cor principal da vitrine" (fundo do cabeçalho) e "Cor de destaque" (botões, preços, tamanho selecionado) — cada um com um botão "↺ Usar cor padrão" que aparece só quando a cor foi personalizada. Sem nada configurado, a vitrine continua exatamente com o visual padrão da FLYNOW de sempre. Na vitrine pública, a logo aparece no cabeçalho (que também ganhou uma camada decorativa de fundo — círculos suaves em degradê, só visual, "o fundo bonito" pedido) e as cores substituem as variáveis CSS `--cat-azul-900`/`--cat-acento-600`/`--cat-acento-500` em tempo real, via `document.documentElement.style.setProperty(...)`.

**3 — Modal de detalhes do produto.** Clicar em qualquer parte do card (exceto nos controles de tamanho/adicionar, que têm `stopPropagation`) abre um modal com galeria de fotos (foto principal + miniaturas clicáveis, quando há mais de uma), nome, descrição completa, preço, os mesmos chips de tamanho e o mesmo botão de adicionar ao carrinho — escolher o tamanho no modal ou no card mantém os dois sincronizados (é o mesmo produto na mesma tela).

**4 — Filtro por tamanho.** Uma segunda fileira de "pills" (igual ao filtro de categoria, que continua existindo) aparece quando há mais de um tamanho com pelo menos um produto disponível — tamanhos 100% esgotados não entram no filtro, já que filtrar por eles não ajudaria ninguém a encontrar nada. Os dois filtros (categoria e tamanho) se combinam com "E": escolher uma categoria e um tamanho mostra só produtos que atendem os dois ao mesmo tempo.

**5 — Menu lateral com grupos recolhíveis.** Cada grupo com rótulo (Painel Gerencial, Fluxo de Caixa, Estoque, Precificação, Cadastros, Configurações) ganhou uma seta (▾ expandido / ▸ recolhido) ao lado do nome — clicar recolhe ou expande só aquele grupo, sem afetar os outros. O estado de cada grupo fica lembrado (`localStorage`, uma chave por grupo) entre remontagens do menu e entre visitas, sempre expandido por padrão na primeira vez — mesma ideia já usada no botão que esconde o menu lateral inteiro.

**6 — Catálogo com tela própria em Cadastros.** A tela de "Fichas Técnicas" (produto) deixou de mostrar o bloco inteiro de catálogo (que antes vinha antes de "Excluir esta ficha técnica") — no lugar, um aviso curto com um link "abrir no Catálogo". A nova rota `#/catalogo` (item "Catálogo" dentro do grupo Cadastros do menu) lista todos os produtos cadastrados, com foto de capa, nome, categoria e um selo "Visível"/"Fora do catálogo"; clicar num produto abre `#/catalogo/<id>`, com exatamente o mesmo conteúdo que antes vivia dentro de Fichas Técnicas (estoque por tamanho quando o produto tem variação, fotos, checkbox de visibilidade e descrição para o catálogo) — os dados continuam sendo os mesmos de sempre (`fichas_tecnicas`/`fichas_tecnicas_variacoes`/`fichas_tecnicas_fotos`, via `Store`), só a tela que edita isso mudou de lugar. Um link de volta leva para a lista, e um link "Ver ficha técnica" leva de volta ao cadastro/preço/insumos do produto.

### 48.1 O que rodar

**`sql/029_catalogo_online_branding.sql`** no SQL Editor do Supabase — adiciona as 4 colunas de logo/cores em `companies` e atualiza a view pública `vw_catalogo_publico` (`sql/028`) para também expor `logo_url`/`cor_primaria`/`cor_secundaria` (dados de marca/visual, nunca informação sensível — não muda nada da segurança da view). Seguro rodar mais de uma vez. Precisa já ter rodado o `sql/025` e o `sql/028` antes.

**Correção pós-entrega nº1 (SQL):** a primeira versão deste arquivo dava o erro `cannot change name of view column "produto_id" to "logo_url"` ao rodar no Supabase. Causa: o Postgres só permite que um `create or replace view` ACRESCENTE coluna no final da lista do `select` — as 3 colunas novas (`logo_url`/`cor_primaria`/`cor_secundaria`) tinham sido colocadas logo depois de `whatsapp` e antes de `produto_id`, o que "empurra" a posição de todas as colunas seguintes (o Postgres exige que toda coluna já existente continue na mesma posição). Corrigido movendo as 3 colunas novas para o final do `select` (depois de `fotos`) — o comportamento da view não muda em nada, só a ordem das colunas no SQL; como o código lê cada campo pelo nome (`data[0].logo_url` etc., nunca por posição), nenhum outro arquivo precisou de ajuste.

**Correção pós-entrega nº2 (visual — filtro de tamanho escondido atrás do cabeçalho):** a usuária mandou um print mostrando a fileira de filtros de tamanho parcialmente coberta pelo cabeçalho vermelho, com o texto cortado. **Causa raiz:** `.cat-root` (o contêiner logo abaixo do cabeçalho) tinha um `margin-top:-16px` desde a Parte 35 — um leve efeito de "sobrepor" o cabeçalho, inofensivo na época porque `.cat-header` ainda não era `position:relative`. Nesta mesma Parte 37, o cabeçalho ganhou a camada decorativa de fundo (`.cat-header-bg`, `position:absolute`) e por isso precisou virar `position:relative` — o que teve um efeito colateral não previsto: um elemento posicionado (mesmo sem `z-index` explícito) é sempre desenhado pelo navegador por CIMA de irmãos não posicionados, independente da ordem no HTML. Com isso, o antigo `-16px` passou a esconder de verdade o topo dos filtros por baixo do cabeçalho, em vez de só um efeito visual sutil. **Corrigido** trocando o `margin-top` negativo por um respiro positivo (`18px`), eliminando a sobreposição. **De brinde, a pedido da usuária** ("coloca um filtro com a lista suspensa"): o filtro de tamanho deixou de ser uma fileira de "pills" (que quebrava em 2 linhas e ficava apertada com muitos tamanhos cadastrados) e virou uma lista suspensa (`<select>`) — nunca quebra linha, seja qual for a quantidade de tamanhos. O filtro de categoria continua como fileira de "pills" por enquanto (poucos itens, sem o mesmo problema).

### 48.2 Arquivos novos

- **`js/render-catalogo.js`** — a nova tela "Cadastros → Catálogo" (lista de produtos + edição do catálogo de cada um), com o conteúdo que antes vivia dentro de `js/render-fichas.js`.
- **`tests/test-sidebar-grupos-colapsaveis.js`** — cobre os grupos recolhíveis do menu lateral.

### 48.3 Testes realizados

- **`tests/test-catalogo-online-render.js`** (reescrito): agora cobre a tela nova (`#/catalogo` e `#/catalogo/<id>`), confirma que Fichas Técnicas passou a só mostrar o aviso com o link, e repete todas as checagens de antes (variação de tamanho, fotos, descrição do catálogo) na tela nova, com as funções renomeadas (`salvarEstoqueVariacaoCatalogo` etc.).
- **`tests/test-catalogo-online-vitrine-render.js`** (ampliado): novos blocos cobrindo o filtro por tamanho isolado e combinado com o de categoria, a logo/cores personalizadas aplicadas (e o padrão da FLYNOW quando nada foi configurado), e o modal de detalhes (abrir pelo clique no card, sincronização do tamanho escolhido entre modal e card, fechar pelo "✕").
- **`tests/test-catalogo-online-config-render.js`** (ampliado): novos blocos cobrindo upload/remoção da logo (Storage mockado) e escolha/restauração das duas cores personalizadas.
- **Novo `tests/test-sidebar-grupos-colapsaveis.js`**: confirma que os 6 grupos com rótulo aparecem com a seta, que recolher um grupo não afeta os outros, que o estado recolhido sobrevive a uma remontagem do menu (`App.montarMenu()` de novo) e que navegar continua funcionando depois de recolher/expandir.
- Três testes já existentes que liam a estrutura do menu lateral direto do DOM (`tests/test-ajuste8-precificacao-caixinhas-render.js`, `tests/test-ajuste9-lista6-render.js`, `tests/test-etapa7-3-estoque-render.js`, `tests/test-etapa7-4-estoque-separado-render.js`) precisaram de um ajuste pontual: liam o texto inteiro de `.nav-group-label` e andavam pelos "irmãos" diretos pra achar os itens do grupo — os dois deixaram de funcionar assim que o rótulo passou a ter a seta ao lado (texto extra) e os itens passaram a morar dentro de um `.nav-group-items` (por causa do recolher/expandir). Ajustados pra ler só o nome do grupo (primeiro `<span>`) e olhar dentro do container certo — sem mudar o que cada teste de fato verifica.
- Regressão completa: os 51 arquivos de teste do projeto, todos passando (checado também em cópia limpa do repositório).

## 49. Catálogo Online deixa de ser piloto — recurso padrão para qualquer empresa/ramo

A Mayara pediu para tirar o rótulo de "piloto" do Catálogo Online e deixar claro que o recurso está aberto para qualquer empresa cliente, de qualquer ramo (calçados, roupas, alimentos, doces etc.), não só para o primeiro cliente que testou (VK Shoes).

**O que já era assim por baixo.** O Catálogo Online sempre foi construído dentro do modelo multiempresa padrão do sistema — nunca existiu nenhuma trava de código, RLS ou configuração que restringisse o recurso a uma empresa específica. Qualquer empresa já podia (e continua podendo) ativar o catálogo sozinha, em Configurações → "Catálogo Online", com seu próprio identificador (slug), WhatsApp, logo e cores. "Piloto: só VK Shoes por enquanto" era só uma frase que sobrou em rótulos e comentários da primeira entrega — nunca foi uma restrição de verdade.

**O que mudou nesta entrega.** Puramente textual/visual, sem nenhuma mudança de comportamento:

- O selo roxo "Piloto VK Shoes" foi removido das 3 telas onde aparecia: Cadastros → Catálogo (lista de produtos), Cadastros → Catálogo → produto (edição de um produto) e Configurações → card "Catálogo Online".
- A descrição do item "Catálogo Online" no menu lateral não menciona mais "(piloto VK Shoes)".
- O campo "Identificador da loja (slug)", em Configurações, trocou o exemplo de `vk-shoes` para `minha-loja`.
- Comentários internos do código (não visíveis pra ninguém usando o sistema) que diziam "Catálogo Online (piloto VK Shoes)" foram atualizados para só "Catálogo Online".
- `sql/030_catalogo_online_generalizar.sql`: migração só de metadado (`comment on column`/`comment on view`) atualizando a documentação das colunas `companies.catalogo_ativo`/`catalogo_slug` e da view `vw_catalogo_publico` no próprio banco — não muda nenhuma coluna, tabela, policy ou dado.

**Importante — o que ainda é específico de calçados.** A "variação de tamanho" (o checkbox "Tem variação de tamanho (calçado)?" na ficha do produto) continua com uma faixa fixa de **33 a 44**, travada no próprio banco (`fichas_tecnicas_variacoes.tamanho smallint check (tamanho between 33 and 44)`). Isso não bloqueia nada para outros ramos: é um campo opcional por produto — uma lanchonete ou uma loja de doces simplesmente não marca essa opção, e o catálogo funciona 100% normal (fotos, preço, descrição, estoque simples, visibilidade). Já para uma loja de roupas que quisesse tamanhos como P/M/G/GG (em vez de números de calçado), a faixa fixa 33-44 não serve como está — generalizar isso (tamanhos como texto livre, por produto) é uma mudança de verdade — toca banco, formulário de cadastro, tela de vendas, vitrine pública e os testes que cobrem tudo isso — e vale ser tratada como uma etapa própria, com o mesmo cuidado (análise antes de codar) já usado em todo o resto do Catálogo Online. Fica combinado com a Mayara se/quando entrar na fila.

### 49.1 Testes realizados

- `tests/test-catalogo-online-config-render.js`: o check que confirmava a presença do selo "Piloto VK Shoes" foi trocado para confirmar que **nenhum** selo de "piloto" aparece mais na tela.
- Regressão completa: os 51 arquivos de teste do projeto rodados duas vezes (cópia local e cópia `/tmp` limpa) — 50 passando integralmente; o único teste que não fecha 100% (`tests/test-ui-smoke.js`) falha por um motivo que não tem nada a ver com esta entrega (nem com nenhuma entrega anterior): ele espera ver o aviso de "banco não configurado" na tela de login, mas o arquivo `js/supabase-config.js` deste ambiente de verificação já vem com a URL/chave reais do Supabase da Mayara (não o placeholder `COLE_AQUI`), então o sistema corretamente se considera configurado e não mostra o aviso. É uma particularidade de testar contra um arquivo de configuração de produção, não um bug.

## 50. Catálogo Online — tamanho/variação flexível para qualquer ramo (Etapa E)

A Parte 49 (item anterior) já deixava claro que a faixa fixa de calçados (33 a 44) era a última coisa realmente travada para "só sapato" no Catálogo Online. Esta entrega resolve isso: a variação de um produto (chamada de "tamanho" na tela, mas que agora serve pra qualquer tipo de variação simples — número de calçado, tamanho de roupa, tamanho de porção etc.) deixa de ser uma faixa numérica fixa e passa a ser definida pela própria empresa, produto por produto.

**Como fica pra quem usa.** No cadastro do produto (Cadastros → Catálogo → produto), ao marcar "Tem variação de tamanho?", em vez da grade de 33 a 44 aparecer pronta sozinha, aparece agora uma escolha:

- **Calçados (33 a 44)** — a mesma faixa numérica de sempre, pronta com um clique (é o que a VK Shoes e qualquer loja de calçado vão continuar usando).
- **Roupas (PP, P, M, G, GG, XG)** — a lista de tamanhos de roupa mais comum, também pronta com um clique.
- **Personalizado** — um campo de texto livre onde a empresa digita a própria lista separada por vírgula (ex.: "300ml, 500ml, 700ml" pra uma lanchonete, ou "Infantil, Adulto" pra qualquer outro caso) — cada item digitado vira uma linha da grade, na ordem em que foi digitado.

Depois de criada a grade (com qualquer um dos 3 caminhos), cada linha continua editável (estoque de cada tamanho, igual sempre foi) e agora também pode ser **removida individualmente** (✕ no canto do card) ou **ter uma linha nova adicionada** a qualquer momento (campo "+ adicionar tamanho" abaixo da grade) — sem precisar apagar e recomeçar a grade inteira. Remover uma linha não apaga o histórico de vendas/movimentos de estoque que já usaram aquele tamanho — só para de aparecer como opção nas vendas novas.

Na vitrine pública e na tela de vendas, os tamanhos aparecem sempre na mesma ordem em que foram cadastrados (e não mais em ordem numérica, que não faz sentido pra "PP, P, M, G, GG, XG" nem pra listas personalizadas).

**Por baixo do capô.**

- `sql/031_catalogo_online_tamanho_flexivel.sql`: migração que troca `fichas_tecnicas_variacoes.tamanho` de número (`smallint`, travado entre 33 e 44) para texto livre, e acrescenta uma coluna nova `ordem` (`smallint`) que guarda a posição de cada linha — como o tamanho virou texto arbitrário, não dá mais pra usar o próprio valor pra ordenar (não existe uma ordem "natural" entre "P" e "GG", por exemplo). Pra não perder a ordenação nem os dados de quem já usa o catálogo (a VK Shoes), a migração primeiro copia o número atual de cada linha para a nova coluna `ordem` (preservando 33→1, 34→2, etc.) e só depois converte a coluna `tamanho` pra texto — nessa ordem, pra garantir que nada se perde. A view pública `vw_catalogo_publico` passa a expor também o campo `ordem` de cada tamanho, além do texto. A mesma migração também atualiza `vendas_itens.tamanho` e `movimentos_estoque.tamanho` (guardam o tamanho de cada venda/movimento de estoque) do mesmo jeito, de número pra texto — sem isso, registrar uma venda com um tamanho em texto (como "P") teria dado erro direto no banco.
- `js/store.js`: a criação automática da grade de 33-44 ao marcar "Tem variação de tamanho" foi removida — agora esse checkbox só liga a opção; a grade em si só é criada quando a empresa escolhe um preset ou digita a lista personalizada, através de um método novo (`Store.criarVariacoesTamanho`). Dois métodos novos cuidam de editar a grade depois de criada: `Store.adicionarVariacaoTamanho` (uma linha nova) e `Store.removerVariacaoTamanho` (remove uma linha e recalcula o estoque total do produto).
- `js/render-catalogo.js`: a tela de cadastro do produto ganhou o seletor de preset/personalizado (só aparece quando ainda não existe nenhum tamanho cadastrado) e, na grade já criada, o botão de remover linha e o campo de adicionar uma linha nova.
- `js/render-vendas.js` e `js/catalogo-publico.js` (a vitrine pública e o carrinho): os dois lugares que mostram/escolhem um tamanho pararam de tratar o valor como número (`Number(...)`) — passam a tratar como texto do início ao fim, e passam a ordenar pela nova coluna `ordem` em vez de ordem numérica.
- **Correção encontrada durante a implementação (antes de qualquer teste rodar):** o código que desenha os "chips" de tamanho na vitrine pública (`js/catalogo-publico.js`) montava o clique de cada chip assim: `_catSelecionarTamanho('id-do-produto', ${t.tamanho})` — sem aspas ao redor do tamanho. Isso nunca deu problema porque o tamanho sempre foi um número (`38`, por exemplo, vira só `38` mesmo sem aspas e funciona). Com tamanho virando texto, um valor como `P` teria gerado um clique quebrado (`_catSelecionarTamanho('id-do-produto', P)` — o navegador tentaria ler `P` como se fosse o nome de uma variável, e todo clique nesse chip daria erro). Encontrado ao revisar o arquivo inteiro antes de editar (e não só o trecho que parecia precisar mudar) e corrigido usando o mesmo jeito de escapar texto que o filtro de categoria, ali do lado, já usava.

**Importante — rodar a migração antes de usar.** Como qualquer mudança de banco deste projeto, o arquivo `sql/031_catalogo_online_tamanho_flexivel.sql` precisa ser rodado no SQL Editor do Supabase antes desta entrega funcionar contra o banco de produção. Ele foi escrito pra ser seguro mesmo com a VK Shoes já usando o catálogo hoje: a faixa 33-44 dela continua funcionando exatamente igual (só que agora guardada como texto "33", "34" etc., na mesma ordem de sempre), nada precisa ser recadastrado.

**Correção pós-entrega nº1 (SQL — erro ao rodar a migração):** a primeira versão do `sql/031` dava o erro `cannot alter type of a column used by a view or rule` ao tentar rodar no Supabase. Causa: o Postgres não permite trocar o tipo de uma coluna (`alter column ... type`) enquanto qualquer view depender dela — mesmo que a dependência esteja só dentro de uma subquery, como é o caso de `vw_catalogo_publico`, que lê `fichas_tecnicas_variacoes.tamanho` dentro do `select` que monta a coluna `tamanhos`. **Corrigido** adicionando `drop view if exists public.vw_catalogo_publico;` logo antes da troca de tipo da coluna `tamanho` — a própria migração já recriava essa view mais abaixo (pra incluir o campo `ordem`), então a view volta a existir no mesmo arquivo, com as permissões de leitura pública (`grant ... to anon`) reaplicadas em seguida, também já presentes no arquivo.

**Correção pós-entrega nº2 (SQL — segundo erro, depois da correção nº1):** com a view já fora do caminho, apareceu um segundo erro: `operator does not exist: text >= integer`. Causa: as colunas `tamanho` de `fichas_tecnicas_variacoes`/`vendas_itens`/`movimentos_estoque` tinham, desde `sql/025`/`sql/027`, uma trava do tipo `check (tamanho between 33 and 44)` — uma comparação numérica. A primeira versão do `sql/031` trocava o tipo da coluna pra texto e só DEPOIS removia essa trava antiga — mas o Postgres revalida toda constraint que ainda existe na coluna no momento da troca de tipo, e "texto >= 33" não é uma comparação válida. **Corrigido** invertendo a ordem nas 3 tabelas: a trava antiga é removida ANTES da troca de tipo, e só depois de a coluna já ser texto é que a trava nova (não pode ficar em branco) entra. Nenhuma outra parte da migração muda; seguro rodar de novo do zero mesmo que uma tentativa anterior tenha parado no meio (todos os passos usam `if exists`/`if not exists`).

### 50.1 Testes realizados

- `tests/test-store-mock.js`: reescrito o bloco de "Catálogo Online — fotos, variação de tamanho" para refletir que a grade não é mais criada automaticamente, com checagens novas para `criarVariacoesTamanho` (incluindo a trava contra criar duas vezes), `adicionarVariacaoTamanho` e `removerVariacaoTamanho`.
- `tests/test-catalogo-online-render.js`: passou a cobrir a tela de escolha de preset (Calçados/Roupas/Personalizado), a criação da grade a partir de um preset, e adicionar/remover uma linha da grade já criada.
- `tests/test-catalogo-online-venda-tamanho-render.js`: ajustado pra tratar tamanho como texto (`'38'` em vez de `38`) em todas as comparações, sem mudar o que o teste cobre.
- `tests/test-catalogo-online-vitrine-render.js`: mesmo ajuste (dados simulados e comparações com tamanho em texto, mais o campo `ordem` novo nos dados simulados da vitrine).
- Regressão completa: os 51 arquivos de teste do projeto rodados duas vezes (cópia local e cópia `/tmp` limpa) — 50 passando integralmente; o único que não fecha (`tests/test-ui-smoke.js`) é a mesma falha pré-existente e sem relação com esta entrega, já explicada na Parte 49 acima (credenciais reais de Supabase neste ambiente de verificação, em vez do placeholder que o teste espera).

## 51. Precificação — "Taxas específicas deste produto" passa a aceitar R$ ou %

A Mayara pediu um campo pra colocar a "Taxas específicas deste produto" (Cadastros → Produtos → produto → "Custos adicionais do produto") em porcentagem, em vez de só em R$ como sempre foi — o caso real é uma comissão de marketplace, que hoje precisa ser convertida pra R$ na mão toda vez que o preço do produto muda.

**Como funciona agora.** O campo ganhou um seletor "R$ / %" ao lado. Com "R$" (padrão — nenhum produto já cadastrado muda de comportamento até a empresa trocar o seletor manualmente), continua exatamente como sempre foi: um valor fixo somado aos outros custos do produto (embalagem, frete, outros). Com "%", o número deixa de contar como custo e passa a ser uma porcentagem sobre o preço de venda, **embutida automaticamente no preço sugerido** — junto com as taxas gerais (Configurações → Taxas e Despesas), mas valendo só para este produto — usando a mesma fórmula que as taxas gerais já usam (embutir "por divisão", garantindo que sobra a margem pedida mesmo depois de descontar a taxa). Trocar entre R$ e % não apaga nem recalcula o número digitado — só muda como ele é interpretado dali em diante.

**Por baixo do capô.** `sql/032_precificacao_taxa_especifica_percentual.sql`: coluna nova `fichas_tecnicas.taxa_extra_tipo` (`'rs'` ou `'pct'`, padrão `'rs'`) — dizendo como ler o valor que já existia em `taxas_extra`; nenhum dado muda de valor, só a leitura dele. `js/calculos.js`: `calcularCustoFicha` para de somar essa taxa em "Custos adicionais" (R$) quando o tipo é `%` — em vez disso devolve `taxaEspecificaPct`, separado; `calcularPrecificacaoFicha` soma esse percentual aos percentuais gerais antes de calcular o preço (mesma fórmula de sempre, só um número a mais entrando na soma). `js/render-fichas.js`: o seletor na tela, e a "Taxas específicas" some da nota de "Custos adicionais" quando é `%` (com uma explicação de onde ela foi parar). `js/render-precificacao.js`: o KPI "Impostos/taxas/comissões" ganhou uma notinha indicando quando parte da porcentagem é específica deste produto. `js/export-excel.js`: a planilha exportada (abas Precificação e Simulações) também soma essa % específica na fórmula do preço, além da taxa geral — senão o Excel calcularia um preço diferente do mostrado no sistema para produtos com essa taxa em %.

**Correção de bug encontrado durante a implementação (não relacionado à % em si).** Ao mexer em `atualizarCustoAdicional` (a função que salva Embalagem/Frete/Taxas/Outros nesta tela) para acrescentar o seletor, foi encontrado que ela **nunca persistia de verdade** essas edições: mutava a ficha em memória e chamava `Store.salvar()` — que, desde a virada do sistema para "grava direto a cada mutação" (bem no início do projeto), é só uma função de compatibilidade que não grava nada no Supabase. Ou seja, editar Embalagem, Frete, Taxas específicas ou Outros nesta tela funcionava só até a página ser recarregada — a mudança nunca ia pro banco de verdade. **Corrigido** trocando essa chamada por `Store.updateFicha`, que já sabe gravar `custosAdicionais` corretamente (usado por todo o resto do sistema). Esse bug já existia antes desta entrega e afetava as 4 empresas que já usam o Catálogo/Precificação — vale conferir se algum produto de cliente ficou com Embalagem/Frete/Taxas/Outros diferente do que foi digitado alguma vez (o valor salvo de verdade é sempre o que a tela mostra HOJE, não o que foi digitado antes de um recarregamento).

### 51.1 O que rodar

**`sql/032_precificacao_taxa_especifica_percentual.sql`** no SQL Editor do Supabase — adiciona a coluna `taxa_extra_tipo` em `fichas_tecnicas`, com padrão `'rs'`. Não muda nenhum dado existente. Seguro rodar mais de uma vez.

### 51.2 Testes realizados

- **`tests/test-precificacao-taxa-especifica-percentual-calculos.js`** (novo): cobre `Calc.calcularCustoFicha`/`calcularPrecificacaoFicha` com `taxaTipo` `'rs'`, `'pct'` e sem `taxaTipo` nenhum (ficha antiga — compatibilidade total, preço idêntico ao caso `'rs'`); soma da % específica com taxas gerais já cadastradas; `comparacaoPrecoAtual` refletindo a % corretamente.
- **`tests/test-precificacao-taxa-especifica-percentual-render.js`** (novo): cobre o seletor na tela (nasce em "R$"), a troca pra "%" e de volta, o preço sugerido embutindo a taxa corretamente na tela de Precificação — e, principalmente, **prova a correção do bug de persistência**: verifica que editar o valor e trocar o seletor agora chamam `update()` de verdade no Supabase (simulado), o que nunca acontecia antes desta entrega.
- **`tests/test-store-mock.js`**: novo bloco cobrindo `taxa_extra_tipo` gravado desde a criação da ficha (`addFicha`), atualizado via `updateFicha`, e sobrevivendo a um `Store.init()` (simulando reabrir o sistema) — encontrou, já durante a escrita do teste, que `addFicha` não estava enviando `taxa_extra_tipo` no insert inicial (ficaria dependendo só do padrão da coluna no banco); corrigido incluindo o campo explicitamente, junto dos outros custos que a ficha já zera na criação.
- Regressão completa: os 53 arquivos de teste do projeto rodados duas vezes (cópia local e cópia `/tmp` limpa) — 52 passando integralmente; o único que não fecha (`tests/test-ui-smoke.js`) é a mesma falha pré-existente e sem relação com esta entrega (credenciais reais de Supabase neste ambiente de verificação, em vez do placeholder que o teste espera).

## 52. 4 Caixinhas — "Entradas da semana (valor a dividir)" continua automático, mas agora é editável

A Mayara pediu (tela "Dividir a semana entre as caixinhas"): *"eu quero que o valor da semana que as caixinhas puxam, continue puxando mas que seja editavel"*.

**Como funciona agora.** O campo "Entradas da semana (valor a dividir)" continua nascendo com a soma automática das Entradas reais já cadastradas na semana selecionada — exatamente como sempre foi, sem nenhuma mudança pra quem nunca mexer nele. A diferença é que agora dá pra editar esse número antes de clicar em "Dividir esta semana" (ex: a usuária já sabe que falta lançar uma Entrada e quer prever o valor certo, ou quer dividir só uma parte do total). Ao editar, aparece um aviso deixando claro que o valor foi alterado manualmente, mostrando qual seria o automático, com um link "Usar o valor automático" para voltar a ele a qualquer momento.

Essa edição **não é salva em lugar nenhum** — é só da tela, na sessão atual. Trocar de semana no seletor, sair da tela e voltar, ou recarregar a página sempre volta a mostrar o valor automático (a soma real das Entradas), igual sempre foi. Isso segue o mesmo padrão já usado em outros lugares do sistema (ex: o campo "Valor" da tela de Nova entrada, que vem pré-preenchido com um valor sugerido mas totalmente editável, sem persistir a edição em nenhum outro lugar). Ao dividir a semana com um valor editado, o lançamento gerado em cada caixinha anota na descrição que o valor foi ajustado manualmente e qual era o automático — para nunca ficar confuso depois porque o total das caixinhas não bate com a soma das Entradas da semana em outra tela.

**Por baixo do capô.** `js/render-caixinhas.js`: o antigo `<div class="kpi-tile">` somente-leitura virou um campo `<input type="number" id="cx_valorSemana">` (mesmo padrão visual `prefix-wrap` "R$" usado em outros formulários do sistema), com `onchange="alterarValorSemanaCaixinha(this.value)"`. Um override em memória, `window._cxValorSemanaOverride = {semana, valor}`, guarda a edição só enquanto a semana selecionada não muda — `mudarSemanaCaixinhas()` limpa esse override sempre que a semana é trocada, então a semana nova (ou a mesma depois de recarregar a página) volta a mostrar o valor automático. Nova função `restaurarValorSemanaAutomatico()` limpa o override e mostra um toast. `dividirSemanaCaixinhas()` passou a usar esse mesmo valor (automático ou editado) para calcular o valor de cada caixinha, em vez de sempre recalcular direto de `Calc.resumoSemana` — e anota o ajuste na descrição do lançamento quando há override. Nenhuma mudança em `Calc.resumoSemana` nem em nenhuma tabela do banco — a soma automática das Entradas reais continua exatamente a mesma, só passou a ser um ponto de partida editável em vez de fixo.

### 52.1 O que rodar

Nenhuma migração de banco nesta entrega — é só JS (`js/render-caixinhas.js`) e `index.html` (`?v=57`).

### 52.2 Testes realizados

- **`tests/test-caixinhas-valor-semana-editavel-render.js`** (novo, 20 verificações): campo nasce editável com o valor automático; editar não toca no Store nem persiste nada; aviso de "alterado manualmente" aparece e some ao restaurar; dividir a semana com o valor editado usa o valor digitado (não o automático) no cálculo de cada caixinha, com a descrição do lançamento anotando o ajuste; trocar de semana sempre reseta a edição; um `App.rerender()` qualquer (sem trocar de semana) não perde o valor editado.
- **`tests/test-etapa5-ajuste6-render.js`** (atualizado): as duas verificações que assumiam um campo somente-leitura (texto fixo, "nenhum input number além dos percentuais") foram trocadas para refletir o novo campo editável, mantendo a mesma cobertura de que o valor nasce certo (automático) e o fluxo de divisão continua funcionando.
- Regressão completa: todos os 54 arquivos de teste do projeto rodados — 53 passando integralmente; o único que não fecha (`tests/test-ui-smoke.js`) é a mesma falha pré-existente e sem relação com esta entrega, já documentada nas entregas anteriores.

## 53. Custos Fixos ligado a Categoria (auto-preenche Planejado x Realizado) + correção de um aviso confuso nos Tamanhos de produto

Dois pedidos numa mensagem só.

**53.1 — Custos Fixos ligado a Categoria, auto-preenchendo Planejado x Realizado.** Pedido da Mayara: *"quero que quando eu cadastre os custos fixos nas categorias, ja puxe em planejado x realizado em lista suspensa. para não digitar novamente e tambem nos custos fixos para colocar so o valor."*

Até esta entrega, "Categoria" em Custos Fixos era um texto livre solto (com sugestões fixas tipo "Aluguel", "Salários"...), sem NENHUMA relação com as categorias de saída usadas no resto do sistema — cadastrar "Aluguel" ali e "Aluguel" de novo em Planejado x Realizado eram duas coisas completamente desligadas. Resultado: o mesmo valor (ex: R$425 de aluguel) precisava ser digitado duas vezes, em dois lugares diferentes, sem nenhuma garantia de que os dois números continuassem batendo.

**Como funciona agora.** O campo "Categoria" em Custos Fixos virou uma lista suspensa de verdade, com as mesmas categorias de saída usadas em Planejado x Realizado — e uma opção "+ Nova categoria de saída..." pra quando a categoria ainda não existir (cria na hora, sem sair da tela). O valor mensal de cada custo fixo passa a somar automaticamente no "Planejado" da categoria vinculada, em Planejado x Realizado — mesmo sem nenhum valor manual definido lá, a categoria já aparece na tabela com o valor do custo fixo. Isso segue exatamente o mesmo mecanismo que já existia para "Compras no cartão de crédito" (soma em cima do valor manual, nunca grava nada na tabela de planejado — é só somado na hora de montar a tela), então os dois convivem numa mesma categoria sem conflito: planejado manual + custo fixo + parcela de cartão, todos somados, com a quebra de cada parcela visível abaixo do total.

Pra evitar o risco óbvio de double-conta (ela já tinha, por exemplo, um planejado manual de R$425 em "Aluguel" E agora vai ter também um Custo Fixo de R$425 vinculado à mesma categoria, virando R$850 sem querer), duas proteções: (1) o formulário "Definir valor planejado" mostra uma nota avisando quanto já vem automaticamente de Custo Fixo/cartão pra aquela categoria, antes de digitar qualquer coisa manual; (2) a própria tabela de Planejado x Realizado mostra um aviso "⚠️ confira se não é contagem em dobro" na linha de qualquer categoria que tenha valor manual E custo fixo somados ao mesmo tempo. **Ação recomendada pra Mayara:** depois de ligar os custos fixos às categorias certas, vale abrir Planejado x Realizado e zerar (ou apagar) qualquer valor manual que já existia pra essas mesmas categorias, se ele já era o mesmo número do custo fixo — senão o total planejado fica dobrado.

Custo fixo cadastrado ANTES desta entrega continua funcionando exatamente igual (com o texto livre de sempre) até ser aberto/editado de novo: ao abrir pra editar, o sistema tenta achar uma categoria de saída já cadastrada com o mesmo nome (sem diferenciar maiúsculas/acentos) e já pré-seleciona ela — clicar em Salvar sem mudar nada já liga o custo fixo à categoria de verdade, migrando sozinho.

**Por baixo do capô.** `js/store.js` ganhou `obterOuCriarCategoriaSaidaPorNome` (mesmo espírito de `obterOuCriarCategoriaEntradaPorNome`, já usado em Vendas). `custos_fixos` ganhou a coluna `categoria_id` (nullable — `sql/033_custos_fixos_categoria_id.sql`); `addCustoFixo`/`updateCustoFixo` gravam ela. `removeCategoria` passou a bloquear a exclusão de uma categoria com um Custo Fixo vinculado (mesma regra já aplicada a lançamentos/planejado). `js/calculos.js` ganhou `Calc.custosFixosPorCategoria` (soma recorrente, sem mês/ano — diferente de uma parcela de cartão, um custo fixo vale pra qualquer mês) e `Calc.planejadoXRealizado` passou a somar `previstoCustoFixo` em cima do estimado manual e do previsto de cartão, e a listar a categoria mesmo sem planejado manual quando só há um custo fixo vinculado a ela. `js/render-custosfixos.js`: o campo Categoria virou `<select>` + opção "+ Nova categoria..." com um campo de texto que só aparece quando escolhida. `js/render-planejado.js`: quebra do "Planejado" mostra a parcela de custo fixo separada da de cartão; nota dinâmica no formulário de definir planejado; aviso de contagem em dobro na tabela.

**53.2 — Correção: aviso confuso quando "Tem variação de tamanho" está ligado mas a grade ainda não foi criada.** A Mayara reportou: *"cadastrei um novo produto e não ta aparecendo os tamanhos dos produtos."* Investigando, a causa não foi nenhum bug no cadastro de tamanhos em si (Cadastros → Catálogo → escolher um modelo → "Criar grade de tamanhos" continua funcionando normalmente) — foi uma mensagem enganosa NO CAMINHO até lá: depois de marcar "Tem variação de tamanho?" no produto e salvar, a tela do produto (Fichas Técnicas) continuava mostrando "Estoque não controlado para este produto. Você pode ativar em 'Editar dados do produto'" — a MESMA mensagem de quando a variação nunca foi ligada, mesmo já tendo acabado de ligar. Isso confundia, porque parecia que a ativação não tinha funcionado, quando na verdade só faltava o passo seguinte (criar a grade de tamanhos em Cadastros → Catálogo), sem nenhum aviso claro apontando pra lá.

**Corrigido:** quando "Tem variação de tamanho" está ligado mas a grade ainda não existe, a tela agora mostra uma mensagem própria — "'Tem variação de tamanho' está ligado, mas a grade de tamanhos deste produto ainda não foi criada... Criar a grade de tamanhos agora" — com link direto pra Cadastros → Catálogo, produto certo. A listagem de Cadastros → Catálogo também ganhou um selo "⚠️ criar tamanhos" nos produtos nessa situação, pra ficar fácil de identificar de longe quais produtos ainda precisam desse passo. Os dois avisos somem sozinhos assim que a grade é criada.

**Lembrete do fluxo completo (sem bug, só documentando):** 1) em Fichas Técnicas → Editar produto, marcar "Tem variação de tamanho?" e salvar; 2) ir em Cadastros → Catálogo, clicar no produto (agora com o selo de aviso); 3) escolher um modelo de tamanhos (Calçados 33-44, Roupas PP-XG, ou uma lista personalizada) e clicar em "Criar grade de tamanhos". Só depois desse passo 3 os tamanhos aparecem em Vendas, Catálogo Online e no controle de estoque.

**Por baixo do capô (53.2).** `js/render-fichas.js`: `renderFichaDetalhe`, bloco "Estoque" — nova condição `ficha.estoqueQtd==null && ficha.temVariacao` antes da condição antiga (que agora só cobre "sem variação nenhuma e sem estoque controlado"). `js/render-catalogo.js`: `_catalogoListaLinhaHtml` ganhou `variacoesPendentes` (mesmo cálculo: `temVariacao && variacoes.length===0`) controlando o texto "tamanhos pendentes" e o badge de alerta.

### 53.1 O que rodar

**`sql/033_custos_fixos_categoria_id.sql`** no SQL Editor do Supabase — adiciona a coluna `categoria_id` (nullable) em `custos_fixos`. Não muda nenhum dado existente. Seguro rodar mais de uma vez.

### 53.2 Testes realizados

- **`tests/test-store-mock.js`** (bloco novo): `obterOuCriarCategoriaSaidaPorNome` reaproveita categoria existente (case-insensitive) e cria uma nova quando não existe; `addCustoFixo`/`updateCustoFixo` gravam `categoria_id`; `planejadoXRealizado` soma `previstoCustoFixo` em cima do manual (1200+425=1625) e do previsto de cartão; custo fixo soma igual em QUALQUER mês (recorrente); categoria só com custo fixo (sem planejado manual, sem lançamento) já aparece no comparativo; trocar a categoria de um custo fixo religa corretamente (categoria antiga some do comparativo, nova passa a somar os dois custos fixos vinculados a ela); `removeCategoria` bloqueia exclusão de categoria em uso por um Custo Fixo; remover os custos fixos volta o estimado a ser só o manual.
- **`tests/test-custosfixos-planejado-categoria-render.js`** (novo, 17 verificações): formulário de custo fixo tem select de categoria (não mais texto livre); escolher categoria existente + só o valor liga o custo fixo a ela; o valor aparece automaticamente em Planejado x Realizado sem definir nada manual; "+ Nova categoria" cria na hora; custo fixo ANTIGO com nome batendo é religado automaticamente ao reabrir/salvar; nota do valor automático no formulário de "Definir valor planejado"; aviso de contagem em dobro quando manual + custo fixo coexistem na mesma categoria.
- **`tests/test-ajuste9-lista6-render.js`** (regressão, sem mudança): confirma que custo fixo com categoria em texto livre sem nenhuma categoria de saída cadastrada ainda (cenário legado completo) continua funcionando — cai em "+ Nova categoria" com o texto antigo preenchido.
- **`tests/test-catalogo-online-render.js`** (atualizado): novas verificações confirmando que a mensagem antiga e confusa ("ative em Editar dados do produto") não aparece mais quando a variação já está ligada; a mensagem nova, com link direto pro Catálogo, aparece no lugar; o selo "criar tamanhos" aparece na listagem do Catálogo e some depois que a grade é criada.
- Regressão completa: todos os 55 arquivos de teste do projeto rodados — 54 passando integralmente; o único que não fecha (`tests/test-ui-smoke.js`) é a mesma falha pré-existente e sem relação com esta entrega, já documentada nas entregas anteriores.

## 54. Custo Fixo — vencimento passa a ser um dia fixo do mês, com alerta mensal automático

Pedido da Mayara: *"PRECISO QUE ESSA DATA SEJA UM DIA FIXO NO MES E SEJA ALERTADO MENSALMENTE."*

**O problema.** Até esta entrega, "Data de vencimento" em Custos Fixos era uma data única (ex: 10/10/2026). Funcionava pro primeiro alerta, mas depois de pagar era preciso ABRIR o custo fixo de novo e trocar manualmente a data pro próximo mês (10/11/2026, depois 10/12/2026...) — senão o sistema achava que o pagamento tinha ficado "atrasado" pra sempre. Nas telas que a Mayara mandou, dava pra ver vários custos fixos com datas absolutas desse jeito, cada um exigindo essa atualização manual todo mês.

**Como funciona agora.** O campo virou "Dia do vencimento" — um número de 1 a 31, o dia do mês em que aquele custo fixo normalmente vence (ex: todo dia 10). O sistema calcula sozinho, toda vez que a tela é aberta, qual é a PRÓXIMA ocorrência: se o dia deste mês ainda não chegou, é ele; se já passou, já é o mesmo dia do mês seguinte — sem precisar editar nada depois de pagar. O alerta (em Análise Gerencial e no Dashboard) continua avisando a partir de 7 dias antes do vencimento, exatamente como já funcionava.

Mês mais curto que o dia escolhido (ex: dia 31 pedido, mas fevereiro só tem 28 ou 29) usa o último dia daquele mês — nunca "31 de fevereiro", que não existe.

**Importante — o que muda no significado do alerta:** com o dia fixo, o custo fixo NUNCA mais aparece como "atrasado", porque a próxima ocorrência sempre já rola pro mês seguinte sozinha assim que a data deste mês passa. Isso é uma troca deliberada: antes dava pra saber "isso venceu e não foi pago"; agora o sistema só mostra "faltam X dias pro próximo vencimento" — o controle de "paguei ou não paguei esse mês" fica por conta da Mayara mesmo (o Custo Fixo não tem, hoje, um botão de "marcar como pago"). Se no futuro for útil ter esse controle separado, é uma entrega nova.

**Migração automática.** Custo fixo cadastrado ANTES desta entrega continua com a data única de sempre, funcionando exatamente igual (incluindo poder ficar "atrasado"), até ser aberto pra editar: ao abrir, o sistema extrai o dia do mês daquela data antiga e já pré-preenche o novo campo "Dia do vencimento" com ele — clicar em Salvar, mesmo sem mudar mais nada, já migra o registro pro dia fixo. Não existe nenhuma migração forçada em massa; cada custo fixo migra sozinho na próxima vez que for editado.

**Por baixo do capô.** `custos_fixos` ganhou a coluna `dia_vencimento` (smallint, nullable, 1 a 31 — `sql/034_custos_fixos_dia_vencimento_fixo.sql`). `js/calculos.js` ganhou `Calc.proximoVencimentoDiaFixo(diaVencimento, hojeRef)` (calcula a próxima ocorrência a partir de hoje, com clamp pro último dia do mês) e `Calc.diasParaProximoVencimentoDiaFixo` (dias até lá — nunca negativo). `js/store.js`: `addCustoFixo`/`updateCustoFixo` passam a persistir `dia_vencimento`; `_carregarDoSupabase` mapeia de volta pro estado. `js/alertas.js`: o bloco de alerta de vencimento de Custo Fixo agora checa primeiro se `diaVencimento` está preenchido (caminho novo, sempre nível "atenção", nunca "crítico"/atrasado) — se não estiver, cai no caminho antigo de sempre (`dataVencimento`, que pode ficar atrasado), sem nenhuma mudança de comportamento pra quem não migrou. `js/render-custosfixos.js`: o campo do formulário virou um número (1-31) com a mesma lógica de pré-preenchimento-ao-editar já usada pra Categoria (parte 53); a listagem mostra "Todo dia D" + o badge de aviso pra quem já migrou, e continua mostrando a data única de sempre pra quem não migrou ainda.

### 54. O que rodar

**`sql/034_custos_fixos_dia_vencimento_fixo.sql`** no SQL Editor do Supabase — adiciona a coluna `dia_vencimento` (nullable) em `custos_fixos`. Não muda nenhum dado existente. Seguro rodar mais de uma vez.

### 54. Testes realizados

- **`tests/test-custofixo-dia-fixo-calculos.js`** (novo, 13 verificações): `Calc.proximoVencimentoDiaFixo`/`diasParaProximoVencimentoDiaFixo` — dia deste mês ainda não passou, já passou (rola pro mês seguinte), é hoje, clamp em fevereiro (normal e bissexto), clamp num mês de 30 dias, virada de ano (dezembro → janeiro do ano seguinte), e confirma que o resultado nunca é negativo.
- **`tests/test-custofixo-dia-fixo-store.js`** (novo, 12 verificações): `addCustoFixo`/`updateCustoFixo` gravam e persistem `diaVencimento`; `_carregarDoSupabase` recarrega como `Number` (não string/NaN); `Alertas.gerar` usa o caminho novo pra quem já migrou (nível "atenção", nunca "crítico"), sem gerar alerta fora da janela de 7 dias.
- **`tests/test-custofixo-dia-fixo-render.js`** (novo, 9 verificações): formulário mostra o campo novo "Dia do vencimento" (não mais a data única); custo fixo migrado mostra "Todo dia D" + badge na listagem; custo fixo NÃO migrado continua mostrando a data única normalmente; editar um custo fixo antigo pré-preenche o dia extraído da data antiga, e salvar migra o registro de verdade; dia fora do intervalo 1-31 não deixa salvar.
- **`tests/test-ajuste9-lista6-store.js`** (regressão, sem mudança no código nem no teste): os 5 checks de Custo Fixo com data única continuam passando — inclusive o alerta "crítico"/atrasado, confirmando que o caminho antigo não foi afetado.
- **`tests/test-ajuste9-lista6-render.js`** (regressão, 1 verificação ajustada): a checagem "formulário tem o campo de data de vencimento" passou a checar o campo novo (`cf_diaVencimento`), já que o campo de data única foi substituído nesta entrega; as outras verificações (aviso na listagem, alerta em Análise Gerencial) continuam idênticas e passando.
- **`tests/test-custosfixos-planejado-categoria-render.js`** (regressão, sem mudança): as 17 verificações da parte 53 (categoria ligada a Planejado x Realizado) continuam passando — mudança isolada ao vencimento, não mexeu em nada de categoria.
- Regressão completa: todos os 58 arquivos de teste do projeto rodados — 57 passando integralmente; o único que não fecha (`tests/test-ui-smoke.js`) é a mesma falha pré-existente e sem relação com esta entrega (o ambiente já está com um Supabase de verdade configurado em `js/supabase-config.js`, então o teste que espera a tela de "banco não configurado" não se aplica aqui), já documentada nas entregas anteriores.

## 55. Excluir uma Entrada de venda exclui tudo em cascata + Controle de Estoque por tamanho + correção de um bug real no Catálogo Online

Três pedidos numa mensagem só, com 4 prints (listagem de Produtos com o aviso de exclusão bloqueada, Controle de Estoque, e o Catálogo Online mostrando um tamanho "esgotado" incorretamente).

**55.1 — Excluir uma Entrada gerada por uma Venda agora exclui a Venda inteira, devolve o estoque e libera o produto.** Pedido da Mayara: *"Não tenho mais nenhum registro de venda do determinado produto pois apaguei, mas mesmo assim ele não deixa eu apagar o produto. eu preciso que o sistema entenda se eu apago uma entrada ou um saida ele suma de todos os historico, vendas, estoque, produto, ele não contabilize mais em nada."*

Investigando: desde que "Vendas" foi fundida em "Entradas" (Ajuste 7), toda venda com pagamento à vista gera automaticamente uma Entrada financeira vinculada a ela (`entrada.vendaId`). O botão de excluir na tela de Entradas, porém, só apagava essa linha financeira (`Store.removeEntrada`) — a Venda em si (com seus itens, ligados ao produto) e a baixa de estoque que ela causou continuavam existindo pra sempre, órfãs no banco. Duas consequências reais que a Mayara bateu de frente: (1) o produto continuava bloqueado com "já foi vendido" mesmo sem nenhuma Entrada visível dele em lugar nenhum; (2) o estoque descontado pela venda nunca era devolvido, ficando artificialmente mais baixo do que deveria pra sempre. Uma função separada que JÁ fazia a coisa certa (`Store.removeVenda` — usada quando se exclui uma venda pela ponta contrária, devolvendo estoque e removendo a Venda/itens do banco) simplesmente nunca era chamada por esse caminho.

**Corrigido:** `Store.removeEntrada` agora verifica se a Entrada sendo excluída tem uma Venda vinculada — se tiver, excluir a Entrada exclui a Venda inteira junto (mesmo mecanismo de `Store.removeVenda`: devolve o estoque, soma por produto+tamanho, e remove a Venda/itens do banco). Uma Entrada lançada manualmente (sem nenhuma venda por trás) continua sendo excluída exatamente como sempre, sem nenhuma mudança. A tela agora avisa isso explicitamente ANTES de confirmar a exclusão ("Esta entrada foi gerada por uma venda. Excluir aqui também exclui a venda inteira... e devolve o estoque baixado por ela. Continuar?"), tanto na exclusão individual quanto na exclusão em massa — pra nunca ser uma surpresa.

**Sobre "ou uma saída" do pedido:** investigado e confirmado que uma Saída, neste sistema, NUNCA teve nenhum vínculo com estoque ou produto (só "Entrada única"/Vendas descontam estoque automaticamente) — excluir uma Saída já sempre se comportou exatamente do jeito que a Mayara está pedindo (some da tela, sem deixar nenhum rastro em outro lugar). Não havia nada pra corrigir aí.

**Por baixo do capô.** `js/store.js`, `Store.removeEntrada`: busca a entrada ANTES de excluí-la; se `entrada.vendaId` existir, chama `this.removeVenda(entrada.vendaId)` (que já cuidava de estornar estoque e apagar a Venda/itens) antes de seguir com a exclusão normal da própria linha de Entrada. `js/render-entradas.js`: `excluirEntrada`/`excluirEntradasSelecionadas` ganharam o aviso específico (checando `entrada.vendaId` antes de montar a mensagem de confirmação) e um toast confirmando que o estoque foi devolvido.

**55.2 — Controle de Estoque agora mostra a quantidade por tamanho.** Pedido: *"PRECISO QUE SE O PRODUTO TIVER VARIAÇÃO DE TAMANHO, O CONTROLE DE ESTOQUE FIQUE POR TAMANHO TAMBEM."* Até esta entrega, um produto com grade de tamanhos aparecia em Controle de Estoque só com o TOTAL (soma de todos os tamanhos) — sem dar pra ver, direto naquela tela, qual tamanho específico estava zerado ou precisando repor.

**Corrigido:** um produto com variação de tamanho e grade já criada agora ganha, além da linha de sempre (o total — nenhuma mudança pra quem não usa tamanhos), uma linha extra POR TAMANHO logo abaixo, indentada, com a quantidade e o custo daquele tamanho específico. Não existe (nem existia) um "mínimo/máximo" cadastrado por tamanho no sistema — só no produto como um todo — por isso a linha de tamanho não tem a coluna "Status: precisa repor"; em vez disso, mostra um aviso "⚠️ Esgotado" quando a quantidade daquele tamanho específico está zerada, que já é a informação mais direta (saber exatamente qual tamanho comprar).

**Por baixo do capô.** `js/render-movimentacoes.js`, `_itensComEstoqueControlado` (a função compartilhada entre Controle de Estoque, Movimentações e Lista de Compras): passou a incluir `temVariacao`/`variacoes` no objeto de cada produto. `js/render-controle-estoque.js`: nova função `_linhaControleEstoqueHtml(l)` monta a linha principal (igual sempre) + uma linha por tamanho quando aplicável; os KPIs do topo (custo total, itens controlados, precisando repor) continuam calculados só em cima da linha principal de cada produto/insumo — nenhuma mudança de contagem, só a tabela ganhou mais detalhe visual.

**55.3 — Correção de bug real: um tamanho aparecia disponível no Catálogo Online, mas dizia "esgotado" ao tentar adicionar ao carrinho.** Pedido: *"MESMO COM O TAMANHO NO CATALAGO, ELE DIZ QUE ESTA ESGOTADO E NÇAO COLOCA NO CARRINHO."*

Investigando com um print da vitrine (tamanho 41 aparecendo habilitado/disponível, mas ao tentar adicionar mostrava "Esse tamanho está esgotado" e não colocava no carrinho): a causa é uma comparação de tipos. O rótulo de um tamanho (ex: "41") é um TEXTO livre desde a Fase 4/parte 39 — mas em alguns registros esse valor pode chegar como NÚMERO em vez de texto (o exemplo mais provável: um produto cujos tamanhos foram cadastrados antes da migração `sql/031` que tornou a coluna um texto livre). Ao clicar num chip de tamanho na vitrine, o valor selecionado É SEMPRE uma string (é assim que o clique é gerado); ao comparar esse valor com o vindo do banco (`t.tamanho===tamanho`), se o do banco fosse um NÚMERO, "41" (texto) nunca é igual a 41 (número) numa comparação estrita — o tamanho "sumia" da checagem de disponibilidade mesmo estando genuinamente disponível e aparecendo habilitado na tela, gerando a mensagem enganosa de "esgotado".

**Corrigido em dois níveis, pra fechar a causa e não só o sintoma:** (1) toda comparação de tamanho na vitrine pública (`js/catalogo-publico.js`) — seleção do chip, filtro por tamanho no topo, checagem de disponibilidade ao adicionar ao carrinho — passou a usar uma função nova, `_catTamanhoEq(a,b)`, que compara sempre como texto, nunca supondo que os dois lados já chegaram no mesmo tipo; (2) na origem dos dados (`Store._carregarDoSupabase`, usada pela tela administrativa — cadastro de tamanhos, venda por tamanho, Movimentações, Controle de Estoque), o campo `tamanho` de cada variação passou a ser sempre convertido com `String(...)` ao entrar no estado do sistema, garantindo que — não importa o que o banco devolva — o resto do código (que já assumia texto em vários pontos, com comentários avisando "nunca mais Number()") sempre trabalhe com o tipo certo.

**Por baixo do capô.** `js/catalogo-publico.js`: nova função `_catTamanhoEq(a,b)` (compara como texto; `null`/`undefined` só são iguais a si mesmos, pra "nenhum tamanho escolhido" continuar se comportando igual); usada em `renderCatalogoRaiz` (mapa de ordenação do filtro + seleção do `<option>`), `renderGrid` (filtro por tamanho), `_catTamanhosHtml` (chip marcado como selecionado) e `adicionarAoCarrinho` (checagem de disponibilidade — o ponto exato do bug relatado). `js/store.js`, `_carregarDoSupabase`: `tamanho: String(v.tamanho)` ao montar `variacoesPorFicha` (era `tamanho: v.tamanho`, sem conversão).

### 55. Testes realizados

- **`tests/test-produto-vendido-exclusao-cascata-store.js`** (novo, 17 verificações): Entrada manual continua sendo excluída normalmente, sem tocar em nenhuma venda; excluir a Entrada de uma venda "pago" remove a Venda inteira (estado E banco falso), devolve o estoque, e libera `removeFicha` que antes ficava bloqueada; mesmo comportamento confirmado pro caminho de uma venda "fiado" recebida depois (`marcarVendaRecebida` gera a Entrada só no recebimento — o vínculo funciona igual).
- **`tests/test-produto-vendido-exclusao-cascata-render.js`** (novo, 13 verificações): Controle de Estoque mostra o total do produto + uma linha por tamanho (incluindo o aviso de "esgotado" no tamanho zerado), sem afetar um produto sem variação; excluir uma Entrada manual mostra o aviso de sempre; excluir a Entrada de uma venda mostra o aviso novo mencionando venda/estoque, remove a venda, devolve o estoque (inclusive no tamanho certo) e libera o produto de "já foi vendido".
- **`tests/test-catalogo-tamanho-tipo-misto-render.js`** (novo, 8 verificações — reproduz o bug relatado): catálogo com um produto cujos tamanhos vêm como NÚMERO (simulando dado legado); o tamanho disponível aparece habilitado, é selecionável, e — o ponto central do bug — consegue ser adicionado ao carrinho de verdade, sem o toast falso de "esgotado".
- **`tests/test-catalogo-online-vitrine-render.js`**, **`tests/test-catalogo-online-venda-tamanho-render.js`**, **`tests/test-catalogo-online-config-render.js`**, **`tests/test-catalogo-online-render.js`** (regressão, sem mudança): cenário "normal" (tamanho sempre como texto) continua funcionando idêntico depois da correção com `_catTamanhoEq`.
- **`tests/test-store-mock.js`**, **`tests/test-exclusao-massa-entradas-saidas-render.js`**, **`tests/test-montar-combos-render.js`** (regressão, sem mudança): cenários que já testavam `removeFicha`/`removeEntrada` continuam passando idênticos — nenhum deles excluía a Entrada gerada por uma venda, então não exercitavam o caminho novo.
- Regressão completa: todos os 61 arquivos de teste do projeto rodados — 60 passando integralmente; o único que não fecha (`tests/test-ui-smoke.js`) é a mesma falha pré-existente e sem relação com esta entrega, já documentada nas entregas anteriores.

## 56. Análise de UX geral + 4 melhorias: ícones de ajuda, limpeza de código morto, cadastro de produto num passo só, e nomes de menu mais claros

Pedido da Mayara: *"Claude, eu quero que você entre no nosso sistema, veja e reveja todas as funções e analise o que pode melhorar, to achando algumas funções redundantes e confusa. o cadastro de produtos que cadastro, e volto para editar no lápis para colocar mais informações. quero tirar esses textos de todo o sistema, deixa ele em forma de icone de interrogação para passar o mouse e aparecer a ajuda. analise e me volte com suas conclusões."* (com um print da tela de Produtos, cheia de parágrafos de ajuda sempre visíveis embaixo dos campos).

Esta foi feita em duas etapas: primeiro uma análise sem mexer em código nenhum, entregue como documento à parte ("Análise UX e Arquitetura do Sistema", salva no projeto FLYNOW), com as conclusões do que valia a pena mudar. Depois, com a aprovação da Mayara, a implementação das 4 frentes que ela escolheu da análise (as 4 abaixo).

**56.1 — Textos de ajuda viraram um ícone "?" com dica ao passar o mouse, em todo o sistema.** Levantamento: existiam cerca de 50 textos de ajuda usando o padrão `.field .help` (sempre visíveis, embaixo do campo), espalhados por 12 telas — a mais carregada, de longe, era a de Produtos (a do print da Mayara), com 15 deles.

**Feito:** criado um componente novo (`.campo-ajuda`/`.campo-ajuda-icone`/`.campo-ajuda-texto`, em `css/styles.css`) — um ícone "?" pequeno e discreto que mostra o texto original (sem nenhuma palavra cortada) numa bolha ao passar o mouse, focar pelo teclado (Tab) ou tocar, e esconde de novo ao sair. Os 50 textos foram convertidos automaticamente (mesmo texto, só a forma de mostrar mudou) nos 12 arquivos. Três exceções deliberadas: três desses textos continham um LINK clicável de verdade (ex: "+ Cadastrar novo insumo", "voltar a usar o automático") — um link dentro de uma dica que só aparece com o mouse em cima não funciona bem no celular (não existe hover no toque) nem é uma boa prática de acessibilidade, então esses três ficaram como texto pequeno sempre visível (`small-muted`), não viraram ícone — só a explicação passiva em volta deles é que virou tooltip, quando havia uma.

**Por baixo do capô.** `css/styles.css`: removida a regra antiga `.field .help`; adicionado o componente `.campo-ajuda` (ícone circular, balão posicionado acima, controlado por `:hover`/`:focus-within` em CSS puro, sem JavaScript). Conversão aplicada via script único em `js/render-fichas.js`, `render-config.js`, `render-servicos.js`, `render-precificacao.js`, `render-insumos.js`, `render-dashboard.js`, `render-custosfixos.js`, `render-combos.js`, `render-categorias.js`, `render-planejado.js`, `render-movimentacoes.js` e `render-catalogo.js`. Três casos com `id` fixo, cujo texto é atualizado dinamicamente via `textContent` depois de renderizado (`ai_help` em Produtos, `pi_help` em Insumos, `pxr_notaAutomatico` em Planejado x Realizado) precisaram de atenção extra: o `id` ficou no balão de texto (não no ícone), então o código que já atualizava esse texto continuou funcionando sem mudança nenhuma; o caso de Planejado x Realizado (que começa vazio e só ganha texto quando há valor automático a mostrar) ganhou uma linha a mais em `_pxrAtualizarNotaAutomatico` pra esconder o ícone inteiro quando não há nada pra explicar (evita um "?" vazio). Os dois links que precisaram sair do balão de ajuda (Custo Fixo Rateado, em Produtos e em Serviços — "voltar a usar o automático") tiveram sua explicação maior mantida como tooltip, com o link ficando de fora, como texto pequeno sempre visível, só quando existe um valor manual pra voltar atrás.

**56.2 — Limpeza de código morto: metade da antiga tela de "Vendas" nunca era mais chamada por nada.** A análise encontrou isso ao investigar "funções redundantes/confusas": desde que a tela de Vendas foi fundida em Entradas (Ajuste 7) e, depois, o formulário único "Nova entrada" substituiu o antigo "Nova venda" com carrinho de vários itens (Ajuste pós-7.2), a implementação antiga inteira (`abrirFormVenda`, `salvarVenda`, `excluirVenda`, `mudarFiltroVendas`, e a família `_venda_*` — 9 funções, quase metade do arquivo) tinha ficado no código sem nenhum botão ou link chamando-a — confirmado por busca em todo o `js/`: nenhuma delas aparecia fora da própria definição, e `mudarFiltroVendas` nem sequer era mencionada em comentário em lugar nenhum.

**Feito:** essas 9 funções foram removidas de `js/render-vendas.js`. `_precoSugeridoOuAtual` (que fazia parte desse bloco) foi mantida — é reaproveitada de verdade pelo formulário atual (`_lanc_recalcularValor`). O comentário de cabeçalho do arquivo, que citava as funções antigas como se ainda fossem usadas pela tela de Entradas, foi corrigido. Nenhuma tela ou botão visível para a Mayara mudou — é limpeza interna, o sistema se comporta exatamente igual.

**56.3 — Cadastrar um produto agora pede tudo de uma vez — sem precisar reabrir pelo lápis ✏️ depois.** Pedido: *"o cadastro de produtos que cadastro, e volto para editar no lápis para colocar mais informações."* Investigado: o formulário de criação só pedia nome/categoria/unidade/tipo — 8 campos (volume vendido por mês, código, fornecedor, "tem variação de tamanho?", estoque atual/mínimo/máximo, data de vencimento) só existiam no formulário de "Editar dados do produto", forçando sempre duas etapas. Não havia nenhuma razão técnica pra essa separação — `Store.addFicha` já aceitava quase todos esses campos (só `volumeVendidoMensal` precisou ser corrigido, ver abaixo) — era só o formulário de criação que não pedia tudo de uma vez.

**Feito:** o formulário "Cadastre seu produto" ganhou uma seção "Detalhes adicionais (opcional)" com os mesmos 8 campos do formulário de edição — pode preencher na hora ou deixar em branco e completar depois, exatamente como já era possível. Quem já marca "Tem variação de tamanho?" na criação é levado direto para a tela do Catálogo (escolher os tamanhos), em vez de cair na tela de detalhe do produto e precisar achar o link "abrir no Catálogo" de novo — a tela de Catálogo já lida bem com um produto recém-criado sem nenhum tamanho ainda (mostra a grade pra criar, do jeito que sempre mostrou pra um produto existente sem grade). O formulário de "Editar dados do produto" não mudou em nada — continua existindo do jeito de sempre.

**Por baixo do capô.** `js/store.js`, `Store.addFicha`: agora aceita e grava `dados.volumeVendidoMensal` (antes ficava sempre `null`, ignorando o que fosse passado — só `updateFicha` aceitava esse campo; agora os dois aceitam, igual todos os outros campos novos do formulário, que `addFicha` já aceitava desde antes). `js/render-fichas.js`: `abrirFormNovaFicha` ganhou os campos novos (`nf_volume`, `nf_codigo`, `nf_fornecedor`, `nf_temVariacao`, `nf_estoque`, `nf_estoqueMinimo`, `nf_estoqueMaximo`, `nf_dataVencimento`) e uma função nova, `_nfToggleCamposVariacao` (mesma lógica de `_efToggleCamposVariacao`, do formulário de edição); `salvarNovaFicha` passou a coletar e enviar todos eles pra `Store.addFicha`, e navega direto pro Catálogo quando "tem variação" foi marcado.

**56.4 — Nomes de menu mais claros.** A análise identificou dois pontos de confusão de nomenclatura no menu lateral: (1) "Produtos" (grupo Estoque) e "Fichas Técnicas" (grupo Precificação) são o mesmo cadastro, acessível por dois atalhos — isso é proposital (cada grupo tem seu contexto), mas foi mantido como estava (o rótulo "Fichas Técnicas" já tinha sido especificamente pedido de volta pela Mayara no Ajuste 8, então não foi mexido, pra não desfazer uma escolha deliberada dela); (2) o grupo "Estoque" tinha a palavra "Estoque" repetida em vários lugares (o próprio grupo, "Controle de Estoque", e — sem estar no nome, mas sendo do mesmo assunto — "Movimentações"), dificultando saber qual tela é qual de relance.

**Feito:** "Movimentações" (histórico de tudo que já aconteceu no estoque) virou **"Histórico de Estoque"** — nome mais explícito, e que combina com os vizinhos: "Histórico de Estoque" (passado) + "Controle de Estoque" (agora) + "Lista de Compras" (futuro). A rota por trás (`movimentacoes-estoque`) não mudou, só o rótulo visível no menu e o título da tela.

**Por baixo do capô.** `js/app.js`: `NAV_GROUPS` e `ATENDENTE_NAV_GROUPS` (o item aparece nos dois — grupo "Estoque" comum a todo mundo) tiveram o `label` do item `movimentacoes-estoque` trocado de `'Movimentações'` para `'Histórico de Estoque'`; `TITULOS['movimentacoes-estoque']` foi alinhado pro mesmo nome, pra não mostrar um nome no menu e outro no topo da tela.

### 56. Testes realizados

- **`tests/test-ajuda-icone-render.js`** (novo, 15 verificações): o texto de ajuda de "Unidade de venda" não aparece mais sempre visível; passar o mouse no ícone mostra o balão com o texto original completo; tirar o mouse esconde; focar por teclado (sem mouse) também mostra — acessibilidade; nenhum vestígio do padrão antigo `.field .help` sobra na tela; o caso dinâmico `ai_help` (texto que muda conforme o insumo escolhido) continua funcionando dentro do ícone; o caso `pxr_notaAutomatico` (Planejado x Realizado) esconde o ícone inteiro quando não há nada a mostrar, e volta a aparecer com o texto certo quando há.
- **Regressão completa** (todos os 62 arquivos de teste, incluindo o novo): 61 passando; o único que não fecha (`tests/test-ui-smoke.js`) é a mesma falha pré-existente (banco configurado com credenciais reais neste ambiente), sem relação com esta entrega.
- **Ajustes em 6 testes pré-existentes**, necessários por causa das mudanças acima (nenhum aponta um problema real — todos as causas foram conferidas e são consequência esperada das mudanças, não bugs):
  - `tests/test-etapa3-render.js` e `tests/test-etapa4-render.js`: usavam o formulário antigo "Nova venda" (`abrirFormVenda`), removido na 56.2 por ser código morto — adaptados para usar o formulário atual (`abrirFormLancamento`/`salvarLancamento`), mantendo a mesma cobertura de fundo (registrar como fiado, confirmar recebimento, descontar/devolver estoque).
  - `tests/test-ajuste8-precificacao-caixinhas-render.js`, `tests/test-precificacao-taxa-especifica-percentual-render.js`, `tests/test-ajuste19-transferencia-vencimento-rateio-render.js`: checavam um texto de ajuda usando `innerText()` (que só enxerga texto visível) — como o texto agora fica escondido até o hover (56.1), passaram a usar `textContent` (que enxerga o conteúdo mesmo escondido por CSS), sem precisar simular hover pra continuar validando o conteúdo.
  - `tests/test-fichas-adicionar-insumo-ux-render.js`: clicava no link "+ Cadastrar novo insumo", que tinha virado parte de um balão de ajuda escondido — corrigido primeiro no código (56.1, o link voltou a ficar sempre visível, não escondido atrás de hover) e o teste passou a funcionar de novo sem nenhuma mudança nele mesmo.

## 57. Redesenho da vitrine pública do Catálogo Online (sidebar, busca, destaques, "ordenar por")

Pedido da Mayara: um print de referência de um layout de e-commerce comum — sidebar de categorias, barra de busca, ícone de carrinho, "ordenar por", filtros de tamanho/cor, uma faixa de destaques no topo e a logo da loja "mais destacada". Antes de implementar, foram alinhadas duas coisas que o sistema ainda não tinha pronto: o catálogo não guarda a **cor** de um produto (só tamanho) — ficou de fora por enquanto, sem inventar um dado que não existe; e não havia um jeito de marcar um produto como "destaque" — a Mayara escolheu que isso fosse manual (um interruptor no cadastro), não automático.

**Feito — vitrine pública (`catalogo.html`):**

- **Logo mais destacada** no cabeçalho: maior (72px, 58px no celular — antes 56px fixo), com anel branco e sombra mais forte, chamando atenção antes do nome da loja.
- **Ícone de carrinho** saiu do canto flutuante da tela e passou a morar dentro do cabeçalho, ao lado do nome da loja — mesmo comportamento de sempre (badge com a quantidade, abre o mesmo painel).
- **Barra de busca**, sempre visível no cabeçalho, filtra por nome ou descrição do produto (ignora acento/maiúscula, ex: buscar "tenis" encontra "Tênis Casual").
- **Sidebar de categorias**, à esquerda no computador (sempre visível) e como um menu que abre/fecha (☰) no celular — mesmos filtros de categoria e tamanho de sempre, só mudaram de lugar (antes ficavam em cima da grade). Escolher uma categoria ou tamanho fecha o menu sozinho no celular.
- **Faixa de "Destaques"** no topo, com os produtos que a empresa marcou manualmente (ver abaixo) — some completamente quando nenhum produto está marcado. Independente dos filtros/busca/ordenação da grade principal (é uma vitrine fixa).
- **"Ordenar por"**: Relevância (ordem padrão), Menor preço, Maior preço ou Nome A-Z — só muda a ordem, nunca esconde produto.
- **Filtro de cor:** não incluído nesta entrega — o catálogo ainda não tem esse dado por produto; decisão combinada com a Mayara pra não inventar um campo sem necessidade real ainda.

**Feito — marcar um produto como destaque (Cadastros → Catálogo → produto):** novo interruptor "⭐ Mostrar em destaque", ao lado do já existente "Visível no catálogo" — são independentes (pode estar em destaque e visível, só visível, ou nenhum dos dois; um produto fora do catálogo nunca aparece nos Destaques mesmo marcado, porque a vitrine pública já filtra por "visível" antes de chegar lá). A listagem de produtos do Catálogo ganhou um selo "⭐ Destaque" pra identificar rápido quem está marcado.

**Por baixo do capô.**

- **`sql/035_catalogo_online_destaque.sql`** (nova migração): coluna `fichas_tecnicas.destaque_catalogo` (booleano, `default false`) + `vw_catalogo_publico` atualizada pra expor essa coluna como `destaque`.
- **`js/store.js`**: `getFicha` (mapeamento do banco), `addFicha` e `updateFicha` passaram a ler/gravar `destaqueCatalogo` (`destaque_catalogo` no banco) — mesmo padrão já usado por `visivelCatalogo`.
- **`js/render-catalogo.js`**: o novo interruptor de destaque, e o selo "⭐ Destaque" na listagem.
- **`js/catalogo-publico.js`** (reescrito): `renderCatalogoRaiz` passou a preencher dois containers separados — os filtros vão pra dentro da sidebar (`#catFiltrosSidebar`), e a faixa de Destaques (`renderDestaques`, nova) + barra "Ordenar por" + grade continuam em `#catRoot`. Os ids/classes dos filtros de sempre (`#catFiltrosCategoria`, `#catSelectTamanho`, `.cat-filtro-pill` etc.) **não mudaram**, só de container — por isso a suíte de testes já existente (`test-catalogo-online-vitrine-render.js`, `test-catalogo-tamanho-tipo-misto-render.js`) passou sem precisar de nenhum ajuste. Como o mesmo produto pode aparecer ao mesmo tempo na faixa de Destaques e na grade principal, `_catCardHtml` ganhou um parâmetro de "variante" que gera um prefixo de id próprio pros cards de Destaques (`cat-destaque-produto-…`/`cat-destaque-tamanho-…`/`cat-destaque-add-…`) — evita ids duplicados no HTML, e `_catSelecionarTamanho` atualiza os dois lugares juntos (escolher o tamanho num, reflete no outro). Busca (`_catBuscar`) e ordenação (`_catOrdenarPor`) só re-renderizam a grade (`renderGrid`), não a sidebar nem os Destaques — mais leve, e o campo de busca nunca perde o foco porque ele nem faz parte do `#catRoot` reconstruído.
- **`catalogo.html`**: novo `<div class="cat-layout">` com a sidebar (`<aside id="catSidebar">`) e o conteúdo principal (`<main id="catRoot">`) lado a lado; botão de menu (`#catMenuBtn`) e o carrinho movidos para dentro do `<header>`; barra de busca nova (`#catBusca`).
- **`css/catalogo-publico.css`** (reescrito): layout em duas colunas (`.cat-layout`/`.cat-sidebar`/`.cat-main`), sidebar vira gaveta deslizante (`transform`) com fundo escurecido (`.cat-sidebar-overlay`) abaixo de 880px, logo maior, faixa de Destaques com rolagem horizontal (`.cat-destaques-scroll`), barra "Ordenar por" (`.cat-toolbar`).

### 57. Testes realizados

- **`tests/test-catalogo-vitrine-layout-render.js`** (novo, 27 verificações): faixa de Destaques mostra só os produtos marcados (e some quando nenhum está); o mesmo produto aparece em Destaques e na grade sem ids duplicados; escolher um tamanho no card de Destaques sincroniza com o card da grade (e adicionar ao carrinho por ali funciona); "Ordenar por" (menor/maior preço, nome A-Z) reordena a grade sem esconder produto; busca por nome (sem acento) filtra a grade e atualiza a contagem, sem afetar a faixa de Destaques; sidebar abre/fecha pelo menu (☰), pelo fundo escurecido, pelo "✕" e sozinha ao escolher uma categoria; carrinho migrou pra dentro do cabeçalho; logo maior que o padrão antigo.
- **`tests/test-catalogo-online-render.js`** (6 verificações novas): o interruptor "Mostrar em destaque" existe, liga/desliga `destaqueCatalogo` no Store independente de `visivelCatalogo`, e o selo "⭐ Destaque" aparece/some na listagem.
- **Regressão completa** (todos os 63 arquivos de teste, incluindo os 2 novos/ajustados): 62 passando; o único que não fecha (`tests/test-ui-smoke.js`) é a mesma falha pré-existente e não relacionada (banco configurado com credenciais reais neste ambiente).
- Nenhum teste pré-existente precisou de ajuste — os ids/classes/funções da vitrine "clássica" (filtro de categoria/tamanho, carrinho, modal de detalhes, branding) foram preservados de propósito.

## 58. Vendas "órfãs" (de antes da exclusão em cascata) — achar e limpar direto pela tela

Pedido da Mayara, retomando o mesmo relato da Parte 55/56.2: *"AInda ta com esse probelma, eu preciso que Não tenho mais nenhum registro de venda do determinado produto pois apaguei, mas mesmo assim ele não deixa eu apagar o produto."* — com prints mostrando um produto ("Sapato 1") bloqueado por "já foi vendido" e, ao mesmo tempo, o card "Produtos mais vendidos" do Dashboard contando 2 vendas dele, com "Total de entradas no período" em R$ 0,00 e "A receber (fiado)" também em R$ 0,00 — ou seja, as vendas existiam sem nenhum dinheiro contado em lugar nenhum.

**Investigado:** a correção anterior (Parte 55, "excluir uma Entrada de venda exclui tudo em cascata") já resolve isso para qualquer exclusão feita *depois* dela — `Store.removeEntrada` passou a excluir a Venda inteira junto. O problema da Mayara é mais antigo: ela excluiu a Entrada daquela venda *antes* dessa correção existir, quando excluir uma Entrada só apagava a linha financeira e deixava a Venda (com seus itens, ligada ao produto) órfã para sempre no banco — sem nenhuma Entrada, mas contando normalmente em "Produtos mais vendidos" e travando `removeFicha`. A correção da Parte 55 impede *novos* casos, mas não limpa esse resíduo que já ficou gravado.

**Feito:** a tela de Entradas agora detecta essas vendas órfãs sozinha e mostra um aviso no topo (não filtrado por mês, para não precisar caçar mês a mês) — **"N venda(s) sem nenhuma entrada vinculada"**, com data, produto(s)/serviço(s) e valor de cada uma, e um botão "🗑️ Excluir venda" em cada linha (mais um botão "Excluir todas" quando há mais de uma). Excluir usa o mesmo `Store.removeVenda` de sempre: some do histórico, devolve o estoque baixado por ela e libera o produto para exclusão. O aviso desaparece sozinho assim que não sobra nenhuma venda órfã.

**Por baixo do capô.** `js/store.js`: nova função `Store.listarVendasOrfas()` — retorna as vendas com `status==='pago'` que não têm nenhuma `Entrada` com `vendaId` apontando para elas. Uma venda `'fiado'` ainda não recebida nunca entra nessa lista de propósito (é esperado ela não ter Entrada ainda — só `marcarVendaRecebida` cria a Entrada, no momento do recebimento). `js/render-entradas.js`: `renderEntradas` passou a calcular `vendasOrfas` (todo o histórico, sem filtro de mês) e mostrar o aviso quando há alguma; `_ent_resumoItensVenda` monta a descrição curta de cada venda; `excluirVendaOrfa`/`excluirTodasVendasOrfas` chamam `Store.removeVenda` (individual ou em lote), com o mesmo aviso de confirmação já usado nas outras exclusões em massa do sistema.

### 58. Testes realizados

- **`tests/test-produto-vendido-exclusao-cascata-store.js`** (6 verificações novas): reproduz o cenário real (uma venda "pago" sem nenhuma Entrada, nunca passando por `removeEntrada` — simula o dado já deixado órfão) e confirma que `listarVendasOrfas` encontra essas vendas, que uma venda "fiado" pendente nunca entra na lista, que `removeFicha` continua bloqueado até elas serem excluídas, e que excluí-las devolve o estoque e limpa o banco de verdade.
- **`tests/test-produto-vendido-exclusao-cascata-render.js`** (10 verificações novas): a tela de Entradas mostra o aviso com o produto e o valor certos; o produto continua bloqueado até a venda órfã ser excluída pela tela; excluir libera o produto e devolve o estoque; o aviso some sozinho sem nenhuma venda órfã restante; com 2 vendas órfãs ao mesmo tempo, "Excluir todas" limpa as duas de uma vez.
- **Regressão completa** (todos os 63 arquivos de teste): 62 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente e sem relação com esta entrega.

## 59. Personalizar menu — ocultar/reexibir abas da barra lateral em Configurações Gerais

Pedido direto da Mayara: *"gostaria nas configurações gerais eu podesse ocutar algumas abas que não usa, ocultar e reexibir sempre que quiser."* Cada empresa usa só uma parte das telas do sistema (uma loja não usa Contratos, outra não usa Cartões, etc.) e a barra lateral ficava com abas que nunca eram abertas — sem nenhum jeito de "arrumar a casa".

**Feito:** novo card **"Personalizar menu"** em Configurações Gerais, com uma lista de checkboxes (uma por tela) organizada em 3 colunas — desmarcar uma esconde aquela aba da barra lateral na hora, marcar de novo traz ela de volta. Quando há pelo menos uma aba escondida, aparece um botão **"Reexibir todas (N)"** para voltar tudo de uma vez sem precisar marcar item por item. Duas telas nunca aparecem na lista e nunca podem ser escondidas — **Dashboard** e a própria **Configurações Gerais** — justamente para ninguém ficar sem jeito de reabrir uma aba escondida por engano. Quando uma tela tem 2 atalhos diferentes no menu (ex: "Produtos", que aparece tanto em Estoque quanto em Precificação como "Fichas Técnicas"), ela entra **uma única vez** na lista de personalização — ocultar esse item some com os 2 atalhos juntos. Se todas as telas de um grupo (ex: "Fluxo de Caixa") ficam ocultas, o próprio cabeçalho do grupo some da barra lateral, em vez de ficar um título sem nada embaixo. Essa preferência é **da empresa**, não da pessoa — segue o mesmo padrão de toda a tela de Configurações Gerais (nome, faturamento, catálogo, cores) — e nunca afeta o menu do Atendente de caixa, que já é outro, fixo e definido pelo papel, não por preferência.

**Por baixo do capô.** `sql/036_menu_abas_ocultas.sql`: nova coluna `companies.abas_ocultas jsonb not null default '[]'::jsonb`. `js/store.js`: `abasOcultas` entra em `meta` (estado padrão, carga do Supabase e `updateMeta`); novos métodos `Store.alternarAbaOculta(rota, ocultar)` (recusa mexer em `dashboard`/`config`) e `Store.reexibirTodasAbas()` (zera a lista). `js/app.js`: `App.montarMenu()` passou a filtrar os itens das rotas ocultas antes de montar a barra lateral — só para quem vê o menu completo (Dono/Gerente); o menu do Atendente (`ATENDENTE_NAV_GROUPS`) nunca passa por esse filtro; grupos que ficam sem nenhum item depois do filtro são removidos inteiros. `js/render-config.js`: novo card com `_config_itensMenuHideable()` (monta a lista deduplicada por rota a partir de `NAV_GROUPS`) e os handlers `alternarAbaMenu()`/`reexibirTodasAbasMenu()`.

**Importante:** como esta parte adiciona uma coluna nova no banco, é preciso rodar `sql/036_menu_abas_ocultas.sql` no SQL Editor do Supabase antes de as ocultações começarem a salvar — o arquivo é seguro de rodar mais de uma vez e não afeta nenhuma empresa existente (todo mundo nasce sem nada oculto).

### 59. Testes realizados

- **`tests/test-personalizar-menu-render.js`** (26 verificações novas): o card aparece em Configurações; `dashboard` e `config` não têm checkbox; a rota `fichas` (2 atalhos) aparece só 1x na lista; desmarcar um item grava em `meta.abasOcultas`, persiste no Supabase (`update` em `companies` com `abas_ocultas`) e some da barra lateral na hora, sem afetar o resto do menu; ocultar `fichas` some com os 2 atalhos juntos; ocultar todos os itens de "Fluxo de Caixa" some com o cabeçalho do grupo inteiro (grupos vizinhos continuam normais); marcar de novo devolve o item; "Reexibir todas (N)" zera tudo de uma vez e o próprio botão some da tela; o menu do Atendente de caixa nunca é afetado por `abasOcultas`, mesmo com itens ocultos configurados na empresa; nenhum erro de JS durante o teste.
- **Regressão completa** (todos os 64 arquivos de teste): 63 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente e sem relação com esta entrega.

## 60. Faixa de Destaques do Catálogo Online — card simplificado (só foto, nome, descrição e preço)

Pedido direto da Mayara, com 2 prints da faixa de "Destaques" da vitrine pública (VK Shoes): *"quero que essa parte dos destaqyes fique só a foto (pode ser até um pouco maior, o nome, descroção e preço."* Os cards de Destaques vinham com o mesmo conteúdo dos cards da grade principal — seletor de tamanho e botão "Adicionar ao carrinho" — o que deixava a faixa poluída e repetitiva, já que ela é pensada como uma vitrine rápida, não como o lugar de finalizar a escolha.

**Feito:** o card da faixa de **Destaques** agora mostra só foto (um pouco maior — a largura do card foi de 168px para 190px), nome, descrição e preço, sem seletor de tamanho nem botão de comprar. O card continua clicável (como já era) e abre o mesmo modal de detalhes de sempre, onde a cliente escolhe o tamanho (quando o produto tem) e adiciona ao carrinho normalmente — nada foi removido de verdade, só saiu do card resumido da faixa. **A grade principal do catálogo (abaixo dos Destaques) não mudou em nada** — continua com foto, nome, descrição, preço, seletor de tamanho e botão "Adicionar ao carrinho", exatamente como sempre.

**Por baixo do capô.** `js/catalogo-publico.js`, `_catCardHtml(p, variante)`: quando `variante==='destaque'`, `disponibilidadeHtml` (seletor de tamanho/aviso de esgotado) e `botaoHtml` (botão de comprar) passam a ser strings vazias — o card da grade principal (variante omitida/`'grid'`) continua montando os dois normalmente, sem nenhuma mudança de comportamento. `css/catalogo-publico.css`: `.cat-card-destaque` de `width:168px` para `width:190px`.

**Cache-busting:** `catalogo.html` — `js/catalogo-publico.js` de `?v=6` para `?v=7`, `css/catalogo-publico.css` de `?v=4` para `?v=5`.

### 60. Testes realizados

- **`tests/test-catalogo-vitrine-layout-render.js`** (ajustado — a parte antiga do teste que selecionava tamanho e clicava em "Adicionar" direto pelo card de Destaques foi substituída, já que esses controles saíram do card): confirma que o card de Destaques não tem mais `id` de seletor de tamanho nem de botão de adicionar; confirma que ele mostra foto/nome/descrição/preço normalmente; confirma que o card da grade principal continua com seletor de tamanho e botão como sempre; confirma que clicar no card de Destaques abre o modal de detalhes do produto certo, que dentro do modal dá pra escolher o tamanho e adicionar ao carrinho normalmente (carrinho atualiza para 1 item).
- **Regressão completa** (todos os 64 arquivos de teste): 63 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente e sem relação com esta entrega.

## 61. Card "Catálogo Online" em Configurações Gerais vira uma seção retrátil (setinha)

Pedido direto da Mayara, com 2 prints do card "Catálogo Online" (ativar catálogo, slug, WhatsApp, logo, cores, link) mostrando tudo aberto de uma vez na tela de Configurações: *"quero que toda essas configuração fique dentro da aba catalago online em uma aba com setinha suspensa."*

**Feito:** o card "Catálogo Online" agora começa **recolhido** — mostra só o título e a descrição, com uma setinha (▸) ao lado do título. Clicar em qualquer lugar do cabeçalho abre (▾) e mostra todos os campos de sempre (ativar catálogo, slug, WhatsApp, logo, cores, link público); clicar de novo recolhe. O navegador lembra se você deixou aberto ou fechado — na próxima vez que abrir Configurações, o card volta do jeito que você deixou. Nada dentro do card mudou: os mesmos campos, salvando do mesmo jeito de sempre — só a exibição deles é que virou retrátil, pra não poluir a tela de quem só quer mexer em outra coisa em Configurações.

**Por baixo do capô.** `js/render-config.js`: novas funções `_configCatalogoColapsado()` (lê `localStorage.flynow_config_catalogo_colapsado`; ausente = recolhido por padrão) e `toggleConfigCatalogoColapsado()` (inverte e chama `App.rerender()`) — mesmo padrão já usado pelas setinhas de grupo da barra lateral (`App._grupoColapsado`/`toggleNavGrupo`, Fase 4 parte 37). É uma preferência de tela salva no navegador (não é dado da empresa — cada pessoa/aparelho guarda a própria escolha, sem precisar de coluna nova no banco). O cabeçalho do card ganhou a classe `card-header-colapsavel` (cursor de clique) e um `<span class="card-header-chevron">`; o corpo do card (`form-grid` com todos os campos) só é montado no HTML quando o card está aberto. `css/styles.css`: `.card-header-colapsavel{cursor:pointer;}` e `.card-header-chevron{...}` novos.

### 61. Testes realizados

- **`tests/test-catalogo-online-config-render.js`** (ajustado, 8 verificações novas no início): o card nasce recolhido (nenhum dos campos existe no HTML ainda) com a setinha fechada (▸); clicar no cabeçalho expande (campos aparecem, setinha vira ▾); clicar de novo recolhe (campos somem de novo); expandido mais uma vez, segue o resto do teste (que cobre ativar catálogo, slug, WhatsApp, logo, cores, link) exatamente como antes, sem nenhuma mudança de comportamento dos campos em si.
- **Regressão completa** (todos os 64 arquivos de teste): 63 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente e sem relação com esta entrega.

## 62. Controle de Estoque — tamanhos do produto viram uma "barra suspensa"

Pedido direto da Mayara, com 2 prints da tela de Controle de Estoque mostrando o produto "ADIZERO BOSTON 12 PRATA" com 12 linhas de tamanho (33 a 44) sempre visíveis, uma embaixo da outra: *"quero tambem que no controle de estoque fique os tamanhos em uma barra suspensa do produto."* Mesmo raciocínio da Parte 50 (Catálogo Online): a tabela de Controle de Estoque ficava comprida demais quando havia vários produtos com grade de tamanho, cada um "abrindo" um bloco de linhas fixas.

**Feito:** os tamanhos de um produto agora ficam atrás de um botão **"Tamanhos ▸"** ao lado do nome, dentro da própria linha do produto — fechado por padrão. Clicar nele abre (▾) e mostra as linhas de tamanho de sempre (quantidade, esgotado quando zerado, custo do estoque daquele tamanho); clicar de novo fecha. Cada produto abre/fecha independente dos outros, e digitar na busca não fecha o que já estava aberto. Nada do CONTEÚDO mudou — mesmas colunas, mesmos números, mesma regra de "esgotado"; só a forma de mostrar ficou retrátil.

**Por baixo do capô.** `js/render-controle-estoque.js`: novo estado em memória `window._controleEstoqueExpandido` (objeto `{ [fichaId]: true/false }`, reiniciado toda vez que a tela é aberta — não é preferência salva, é só o "modo de leitura" da visita atual) e nova função `toggleControleEstoqueTamanhos(fichaId)` (inverte e chama só `renderTabelaControleEstoque()`, não a tela toda — preserva o texto já digitado na busca). `_linhaControleEstoqueHtml(l)`: a antiga nota de texto "(por tamanho abaixo)" virou o botão `.ce-tamanhos-toggle` com a seta (▸/▾); as linhas de tamanho (`<tr class="linha-tamanho-controle-estoque">`) só entram no HTML quando aquele produto está expandido. `css/styles.css`: `.ce-tamanhos-toggle`/`.ce-tamanhos-chevron` novos (pill clicável, mesmo espírito visual da setinha do card retrátil da Parte 50).

### 62. Testes realizados

- **`tests/test-produto-vendido-exclusao-cascata-render.js`** (ajustado): fechado por padrão, "Tamanho 41" não aparece na tabela, mas o botão "Tamanhos" aparece na linha do produto com variação; clicar no botão abre a lista e "Tamanho 41" (com 13) e "Tamanho 33" (esgotado) aparecem certinhos; o produto sem variação (Camisa) não ganha nem o botão nem nenhuma linha de tamanho. O resto do teste (exclusão em cascata de Entrada/Venda, vendas órfãs) segue exatamente como antes, sem nenhuma mudança de comportamento.
- **Regressão completa** (todos os 64 arquivos de teste): 63 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente e sem relação com esta entrega.

## 63. Correção: "Configurações da vitrine" do Catálogo Online sai de Configurações Gerais e passa a morar na própria tela "Catálogo Online"

A Parte 50 tinha deixado o card do Catálogo Online (ativar, slug, WhatsApp, logo, cores, link) retrátil, mas ainda dentro de **Configurações Gerais**. A Mayara mandou os mesmos 2 prints de novo apontando: *"as confirgurações do catalago online continua nas configurações"* — deixando claro que o pedido original ("quero que toda essas configuração fique dentro da aba catalago online") era literal: essas configurações deveriam morar dentro da **aba/tela "Catálogo Online"** (onde já se escolhe quais produtos aparecem na vitrine, marca fotos, tamanhos etc.), não dentro de Configurações Gerais.

**Feito:** o card inteiro (mesmos campos, mesma lógica de sempre — nada mudou no comportamento) foi **movido** de Configurações Gerais para o topo da tela "Catálogo Online" (menu Estoque → Catálogo), renomeado para **"Configurações da vitrine"** pra não se confundir com o título da própria tela. Continua retrátil (setinha ▸/▾, recolhido por padrão) — clicar no cabeçalho expande e mostra ativar catálogo, identificador (slug), WhatsApp, logo, cores e o link público, exatamente como antes. Logo abaixo, no mesmo lugar de sempre, continua a lista de produtos com o toggle de visibilidade no catálogo (agora com o card renomeado para "Produtos no catálogo", pra ficar claro que é uma seção separada da configuração da vitrine). O card "Catálogo Online" saiu de vez de Configurações Gerais.

**Por baixo do capô.** Todo o bloco HTML e as funções `_catalogo_urlPublica`, `_catalogo_normalizarSlug`, `_catalogo_salvarSlug`, `_catalogo_salvarWhatsapp`, `_catalogo_copiarLink`, `_catalogo_subirLogo`, `_catalogo_removerLogo`, `_catalogo_salvarCor`, `_catalogo_resetarCor` saíram de `js/render-config.js` e foram para `js/render-catalogo.js` (dentro de `renderCatalogo`, a tela da rota `#/catalogo`) — mesmos nomes de função e mesmos ids de campo (`cfg_catalogoAtivo`, `cfg_catalogoSlug` etc.), só o arquivo/tela mudou. O par retrátil `_configCatalogoColapsado`/`toggleConfigCatalogoColapsado` também saiu de `render-config.js` e virou `_catalogoVitrineColapsada`/`toggleCatalogoVitrineColapsada` em `render-catalogo.js`, com uma chave de `localStorage` própria (`flynow_catalogo_vitrine_colapsada` — quem já tinha a preferência salva na chave antiga simplesmente recomeça recolhido, que já era o padrão). Nenhuma mudança de banco de dados — os mesmos campos de `companies` de sempre (`catalogo_ativo`, `catalogo_slug` etc.), só mudou onde a tela vive.

### 63. Testes realizados

- **`tests/test-catalogo-online-config-render.js`** (movido/ajustado — agora navega para `#/catalogo` em vez de `#/config`): confirma que a tela "Catálogo Online" mostra o card "Configurações da vitrine" (recolhido por padrão, mesma dança de abrir/fechar da Parte 50) e, logo abaixo, a lista de produtos ("Produtos no catálogo") no mesmo lugar de sempre; todo o resto do teste (ativar catálogo, slug normalizado, WhatsApp só dígitos, link público, upload/remoção de logo, cores personalizadas) segue passando sem nenhuma mudança de comportamento — só de endereço.
- **Regressão completa** (todos os 64 arquivos de teste): 63 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente e sem relação com esta entrega.

## 64. Admin Flynow → Empresas: excluir empresas inativas/de teste

A Mayara mandou um print do painel Admin Flynow → Empresas: 13 linhas, várias duplicadas ("Donana" repetida, "Flynow"/"FLYNOW" repetida) e várias com "0" usuários — contas de teste que nunca foram usadas de verdade. Pedido: *"quero conseguir excluir contas inativas"*.

**Feito:** só o **Admin FLYNOW** (não `company_admin`) consegue excluir uma empresa, e só quando ela **não tem nenhum usuário vinculado**. Dois lugares novos na tela de Empresas:

- Na **listagem**, cada linha ganhou um botão 🗑️. Fica **desabilitado** (cinza, cursor bloqueado) enquanto a empresa tiver algum usuário, com um tooltip explicando que é preciso excluir os usuários primeiro (na tela de detalhe da empresa, que já tinha essa opção). Fica **habilitado** assim que a empresa chega a zero usuários.
- Na **tela de detalhe** de cada empresa, uma nova seção **"Zona de risco"** com o botão "Excluir esta empresa", com a mesma regra (desabilitado com usuário, habilitado sem) e um aviso explícito de que a exclusão é **permanente** e apaga todos os dados da empresa (entradas, saídas, fichas técnicas, vendas, clientes, contratos, caixinhas etc.).

A exclusão pede **duas confirmações seguidas** — o mesmo padrão já usado em "Apagar todos os dados desta empresa" (Configurações → Zona de risco): a primeira avisa que é permanente e sem volta, a segunda é a última confirmação antes de executar.

**Por baixo do capô.** Nova função de servidor `api/excluir-empresa.js` (mesmo padrão de `api/criar-usuario.js`/`api/excluir-usuario.js`: valida o token de quem chamou, confere que é `flynow_admin` via chave de serviço, e só então executa). Ela confere de novo, no servidor, que a empresa não tem nenhum usuário (devolve erro 409 com mensagem clara se tiver — segunda camada de proteção, além do botão desabilitado no front) e, se estiver livre, apaga a linha em `public.companies`. Como **todas as outras tabelas com `company_id` usam `on delete cascade`** (menos `public.users`, que é `on delete restrict` de propósito — por isso a exigência de zero usuários), apagar a empresa já arrasta automaticamente entradas, saídas, fichas, vendas, clientes, contratos, caixinhas e tudo mais daquela empresa. **Nenhuma migração de banco foi necessária** — o schema já suportava isso.

O front ganhou `chamarApiExcluirEmpresa` (`js/utils.js`, mesmo padrão de fetch com Bearer token de `chamarApiCriarUsuario`) e `AdminStore.excluirEmpresa(companyId)` (`js/store-admin.js`), que chama a API, remove a empresa do cache local do AdminStore e registra um log de auditoria (`excluir_empresa`) — com `company_id: null` no log (porque a empresa já não existe mais no banco na hora de gravar) mas o id real guardado dentro de `detalhes`, pra não violar a referência da tabela de auditoria. `js/render-admin-empresas.js` ganhou o botão 🗑️ na listagem, a seção "Zona de risco" no detalhe, e a função `excluirEmpresaAdmin` com a dupla confirmação; ao excluir a partir da própria listagem, a tela é forçada a atualizar com `App.rerender()` (excluir com o hash já em `#/admin-empresas` não dispara `hashchange` sozinho).

**Limitação conhecida e deixada de fora de propósito:** arquivos enviados pro Supabase Storage (logo da empresa, fotos de produtos) **não são apagados** junto — ficam órfãos no Storage. Isso não foi pedido e mexer em limpeza de Storage é um escopo à parte; fica registrado aqui caso vire um pedido futuro.

### 64. Testes realizados

- **`tests/test-ajuste9-lista6-store.js`** (ampliado): cobre `AdminStore.excluirEmpresa` — chama a API com o `companyId` certo, remove a empresa certa do cache mantendo as outras, registra a auditoria com `company_id` nulo e o id real dentro de `detalhes`, e propaga o erro da API (empresa ainda com usuário) sem remover nada do cache. 41/41 testes passando.
- **`tests/test-admin-excluir-empresa-render.js`** (novo, Playwright): cenário com 3 empresas (1 com usuário, 2 "Donana" sem nenhum) reproduzindo o print da Mayara — confirma botão desabilitado com tooltip certo pra quem tem usuário, botões habilitados pra quem não tem, dupla confirmação, exclusão bem-sucedida atualizando a listagem na hora (mesmo excluindo direto da lista, sem trocar de tela), exclusão a partir da "Zona de risco" no detalhe, e o caminho de erro (API devolve que a empresa ainda tem usuário) aparecendo como toast em vez de ser escondido, sem tirar a empresa do cache nem sair da tela. 20/20 checks, nenhum erro de JS.
- **Regressão completa** (todos os 65 arquivos de teste): 64 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente e sem relação com esta entrega.

## 65. Importar planilha FLYNOW (Configurações Gerais) — traz Serviços, Clientes, Entradas/Saídas e Caixinhas de uma vez

A Mayara mandou a planilha real de uma cliente dela (SANTOS CORREIA ARQUITETURA E ENGENHARIA), que usava a planilha padrão da FLYNOW antes de vir pro sistema, e pediu: *"quero uma forma de imputar essa planilha no sistema e puxar todos os dados de uma vez só, por que se não da muito trabalho paara colocar ttudo manualmente"*.

**Feito:** um novo botão **"⬆️ Importar planilha"** em Configurações Gerais abre um assistente que lê o arquivo `.xlsx` inteiro (as 23 abas da planilha padrão da FLYNOW: Cadastros, um mês por aba, Meus Clientes, CAIXINHAS etc.) e mostra **uma tela de conferência única** com tudo que encontrou, organizado por seção — Serviços, Clientes, Caixinhas e, para cada mês reconhecido, Entradas e Saídas — cada seção com sua própria caixinha "Importar" por linha (e "marcar/desmarcar todos"). Nada é gravado até a Mayara clicar em "Importar tudo que está marcado".

**O que é trazido nesta versão:**
- **Serviços** (aba Cadastros, "Cadastro de Serviços"): nome + valor, quando a planilha tiver preenchido. Quando o valor vem em branco (como na maioria dos serviços da SANTOS CORREIA), o serviço é criado com valor 0 e fica marcado na tela como "não informado" — nunca inventamos um preço.
- **Clientes** (aba "Meus Clientes"): nome, WhatsApp e observações (endereço + outra informação). As colunas "Nº de vendas/serviços" e "Receita gerada" NÃO são trazidas — são números que a própria planilha calcula a partir do histórico dela, e o sistema calcula os dele sozinho a partir das Entradas importadas; trazer os da planilha arriscaria descolar do que fica realmente lançado.
- **Entradas e Saídas** de todos os meses reconhecidos (Janeiro a Dezembro). A categoria de cada linha vira uma categoria de verdade no sistema (criada na hora se ainda não existir, reaproveitando `obterOuCriarCategoriaEntradaPorNome`/`obterOuCriarCategoriaSaidaPorNome` — as mesmas funções já usadas em Custos Fixos e no cadastro manual).
- **Caixinhas** (aba CAIXINHAS): os 4 percentuais — só são importados se os 4 vierem preenchidos E somarem exatamente 100%, a mesma regra que a tela de Caixinhas já exige manualmente. A planilha guarda os percentuais como fração (0,15); o sistema converte para a escala 0-100 (15) que já usa internamente.

**O que a tela avisa que encontrou mas NÃO importa ainda** (a planilha real usada pra validar não tinha nenhum dado preenchido nessas abas — não dava pra testar com segurança): Produtos e Materiais/Insumos (aba Cadastros), Controle de Estoque, Movimentações de estoque (dentro de cada mês) e Registro de Fiados. Quando alguma dessas é encontrada com linhas preenchidas, aparece um aviso claro na conferência — nunca some com o dado silenciosamente.

**Por que "por texto de cabeçalho", nunca por letra de coluna fixa:** a planilha real usada pra validar tinha um detalhe importante — os meses **não têm exatamente as mesmas colunas entre si**. Janeiro a Junho têm uma coluna "Valor" simples nas Entradas; Julho a Dezembro têm "Valor Previsto" + "Valor Recebido" + "Status" no lugar (colunas extras que a cliente foi adicionando ao longo do ano). Se a leitura fosse por letra de coluna fixa, ela quebraria ou leria a coluna errada a partir de Julho. Por isso a leitura localiza primeiro os 3 blocos (Entradas/Saídas/Movimentações) pelos rótulos da linha 2 ("Controle de Entradas"/"Controle de Saídas"/"Movimentações do Estoque") e, dentro de cada bloco, procura cada campo pelo TEXTO do cabeçalho — então a posição das colunas pode mudar de mês pra mês sem quebrar nada. Quando existe "Valor Recebido", ele é usado no lugar de "Valor Previsto" (é o que realmente entrou, não uma previsão).

**Duplicidade:** cada linha de Entrada/Saída ganha uma referência estável (`planilha:{aba}:entrada:{linha}` / `...:saida:{linha}`) — reimportar o mesmo arquivo (ou uma versão corrigida dele) **atualiza** o lançamento já existente em vez de duplicar, mesmo padrão já usado no "Importar relatório" de Entradas/Saídas. Serviços e Clientes usam uma regra diferente, mais conservadora: se já existe um cadastro com o mesmo nome, a linha da planilha é **ignorada** (nunca sobrescreve um cadastro que a usuária pode já ter ajustado manualmente na mão) — a tela mostra um selo "já existe" nesses casos.

**Validado com o arquivo real da SANTOS CORREIA** (23 abas, dados reais de Julho a Dezembro): reconheceu os 12 meses, 17 serviços, 26 clientes, os 4 percentuais das caixinhas (somando 100%), 33 entradas e 44 saídas — sem nenhum produto/material/movimentação (essas abas estavam vazias nesse arquivo, então nada foi perdido silenciosamente, só não havia nada lá pra trazer).

**Por baixo do capô.** Novo arquivo `js/import-planilha-flynow.js` com o parser (funções `_pflynow_*`) e o assistente (3 telas: Upload → Conferência → Resultado, mesmo padrão visual de `js/import-fluxocaixa.js`). Nova função `Store.importarPlanilhaFlynow(dados)` em `js/store.js`, que aplica cada seção na ordem certa (Serviços e Clientes primeiro, porque as Entradas tentam linkar o Cliente pelo nome; Caixinhas; Entradas; Saídas por último) reaproveitando as mesmas funções do cadastro manual (`addServico`, `addCliente`, `addEntrada`/`updateEntrada`, `addSaida`/`updateSaida`, `salvarPercentuaisCaixinhas`) — nenhuma regra de negócio nova foi criada, só a leitura da planilha e a conferência. Botão novo em `js/render-config.js` ("Importar dados de uma planilha"), entre "Backup dos dados" e "Zona de risco". Nenhuma migração de banco foi necessária.

### 65. Testes realizados

- **`tests/test-importar-planilha-flynow-render.js`** (novo, Playwright): monta um `.xlsx` sintético com a mesma biblioteca do app (SheetJS), reproduzindo os pontos mais delicados da planilha real — duas abas de mês com **layouts diferentes** ("Janeiro" com "Valor" simples, "Julho" com "Valor Previsto"/"Valor Recebido"/"Status"), um cliente que já existe no cadastro (não duplica), um serviço sem valor preenchido (vira valor 0, nunca inventado), Produtos/Materiais com 1 linha cada (aparecem só como aviso), e uma linha com status "Pendente" (vem desmarcada por padrão, mas pode ser marcada na mão). 23/23 checks — cobre desde o botão em Configurações até os dados finais gravados no Store (incluindo o link automático do `clienteId` numa Entrada com um Cliente importado na mesma leva, e a criação das categorias corretas). Nenhum erro de JS.
- **Verificação extra contra o arquivo real** da SANTOS CORREIA (não é um teste automatizado do repositório, só uma conferência pontual desta entrega): confirmou os números acima (17 serviços, 26 clientes, 33 entradas, 44 saídas, 12 meses, caixinhas somando 100%) sem nenhum erro de JS.
- **Regressão completa** (todos os 66 arquivos de teste): 65 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente e sem relação com esta entrega.

## 66. Correção no Importar planilha FLYNOW — Categorias de saída (lista oficial), Contratos e visibilidade das Saídas de todos os meses

Depois de testar a versão anterior (item 65) com o arquivo real, a Mayara reportou: *"Deu certo algumas coisa, analisa a aplanilha novamente. Vou dizer o que não veio: Saidas de todos os meses / Categorias de saida / Contratos"*.

**O que estava acontecendo, item por item:**

- **"Saídas de todos os meses":** não era um bug de leitura — reconferindo a planilha real, Setembro a Dezembro realmente não têm nenhuma Saída lançada (só Julho e Agosto têm dado de verdade). O problema de verdade era outro: as telas de Entradas e Saídas sempre abrem filtradas no mês **atual** por padrão, e como os dados importados são de meses passados (Julho/Agosto), eles ficavam escondidos até a Mayara trocar o filtro manualmente — o mesmo tipo de bug já resolvido antes no "Importar relatório" de fluxo de caixa, só que o importador novo não tinha essa correção ainda.
- **"Categorias de saída":** a versão anterior só criava uma categoria de saída quando ela aparecia numa Saída realmente lançada. Mas a aba Cadastros tem uma lista OFICIAL e mais completa — "Insira seus gastos fixos" / "Insira seus gastos variáveis" — com categorias que a cliente já cadastrou mas talvez ainda não tenha usado em nenhum lançamento (e a classificação fixo/variável de cada uma, que alimenta os relatórios de Custos Fixos). Essa lista não estava sendo lida.
- **"Contratos":** a aba **"Con. Recebimentos"** (a mesma que aparece no 3º print que a Mayara mandou, "CONTROLE DE RECEBIMENTOS") nunca tinha sido analisada — não existia leitura nenhuma dela.

**Corrigido:**

- **Categorias de saída** agora é uma seção própria na conferência: traz a lista completa de "Gastos Fixos"/"Gastos Variáveis" da aba Cadastros (encontrada pelo texto dos dois rótulos, nunca por posição fixa), já classificada como Fixo ou Variável. Se a categoria já existe no cadastro mas ainda sem grupo definido, a importação só completa o grupo (nunca sobrescreve uma categoria já classificada); se não existe, cria nova. É processada **antes** das Saídas de propósito, pra quando uma linha de Saída precisar da categoria "Aluguel", por exemplo, ela já encontre a categoria certa (com o grupo certo) em vez de criar uma categoria solta sem classificação.
- **Contratos** agora é lido da aba "Con. Recebimentos": cada contrato aparece em duas linhas na planilha (uma "PLANEJADO", com o combinado, e uma "REAL" logo abaixo, com o que já entrou) — só a linha PLANEJADO vira Contrato no sistema, com uma parcela por mês com valor preenchido (a planilha só informa o mês, nunca o dia exato, então a parcela vai pro dia 1 daquele mês — deixado bem claro na tela). O valor "já pago segundo a planilha" (linha REAL) aparece só como informação na conferência, **nunca vira um lançamento novo**: esse dinheiro já chega ao sistema pelas Entradas de cada mês (ex. "PARCELA 04/08"), então contá-lo de novo aqui duplicaria a receita. Pelo mesmo motivo, todas as parcelas do contrato são importadas com status "pendente" (a única forma de marcar uma parcela como recebida no sistema é na tela de Contratos, e isso automaticamente cria uma Entrada nova — o que duplicaria a mesma receita). Contrato de um cliente que não bate com nenhum nome (nem no cadastro nem nesta mesma importação) entra sem vínculo, com um aviso na tela e uma observação registrada no próprio contrato — nunca é descartado. Dedup por cliente + data de assinatura (a tabela de contratos não tem uma coluna de referência externa própria — evitamos criar uma só pra isso — então reimportar o mesmo arquivo reconhece o mesmo contrato e não duplica).
- **Visibilidade:** depois de confirmar a importação, o sistema agora ajusta sozinho o filtro de mês das telas de Entradas e de Saídas pro mês mais antigo que veio na importação (ex. Julho/2026), então pelo menos o começo dos dados já aparece sem precisar trocar nada. Como uma importação pode trazer vários meses de uma vez, a tela de resultado também mostra, por extenso, quais meses tiveram Entrada e quais tiveram Saída — pra Mayara saber exatamente quais meses trocar no filtro pra ver o resto.

**Validado com o arquivo real da SANTOS CORREIA:** 33 categorias de saída (17 fixas + 16 variáveis) e 3 contratos reais (JOÃO LOBATO — 8 parcelas, R$ 7.976; POUSADA O BORÓ - LILIAM — 2 parcelas, R$ 4.500; EDIGLAUCIO — 6 parcelas, R$ 8.820), com os valores "já pago segundo a planilha" corretos vindos das linhas REAL. Confirmado de novo que Setembro a Dezembro genuinamente não têm nenhuma Saída na planilha (não é bug) — Julho é o mês mais antigo com dado, e é pra ele que o filtro das telas de Entradas/Saídas passa a apontar automaticamente depois da importação.

**Por baixo do capô.** `js/import-planilha-flynow.js`: duas funções de leitura novas, `_pflynow_parseCategoriasSaida` (aba Cadastros) e `_pflynow_parseContratos` (aba "Con. Recebimentos"), mais as duas novas seções na tela de conferência e o ajuste de `window._filtroEntradas`/`window._filtroSaidas` + aviso de meses na tela de resultado, dentro de `_importarPlanilhaFlynow_confirmar`. `js/store.js`: dois blocos novos em `Store.importarPlanilhaFlynow` — Categorias de saída (reaproveita `addCategoria`/`updateCategoria`) e Contratos (reaproveita `addContrato`, sem nunca chamar `marcarParcelaRecebida`, pelo motivo explicado acima). Nenhuma migração de banco.

### 66. Testes realizados

- **`tests/test-importar-planilha-flynow-render.js`** (atualizado): a planilha sintética ganhou a lista "Gastos Fixos"/"Gastos Variáveis" (incluindo uma categoria que já existe no Store sem grupo, pra confirmar que é classificada em vez de duplicada, e uma que também aparece numa linha de Saída, pra confirmar que não vira duas categorias) e a aba "Con. Recebimentos" com um contrato pareado PLANEJADO/REAL de um cliente novo (2 parcelas, com o "já pago" correto), um contrato de um cliente inexistente (selo "sem cliente", criado sem vínculo) e um contrato sem nenhuma parcela preenchida (ignorado). 37/37 checks — cobre as duas seções novas na conferência e no resultado, o `clienteId` do contrato linkado corretamente, nenhuma parcela marcada como "recebida" automaticamente, e o ajuste de `window._filtroEntradas`/`window._filtroSaidas` pro mês mais antigo importado (Janeiro, no cenário do teste). Nenhum erro de JS.
- **Verificação extra contra o arquivo real** da SANTOS CORREIA (conferência pontual, não faz parte do repositório de testes): confirmou os 33 categorias de saída (17 fixas + 16 variáveis) e os 3 contratos reais com parcelas/valores corretos, e reconfirmou que Setembro-Dezembro não têm Saída real nenhuma na planilha da cliente (a "ausência" reportada era um dado real da planilha, não um bug de leitura).
- **Regressão completa** (todos os 66 arquivos de teste): 65 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (credenciais reais do Supabase configuradas neste ambiente, sem relação com esta entrega).

## 67. Correção: não dava para excluir lançamentos da caixinha "por conta da formatação"

A Mayara mandou 2 prints da tela de 4 Caixinhas mostrando a coluna "Descrição" cortada na borda direita de cada card, e disse: *"EU NÃO CONSIGO EXCLUIR OS ITENS DA CAIXINHA, POR CONTA DDA FORMATAÇÃO"*.

**Causa:** a tabela de lançamentos de cada caixinha (dentro de um card estreito, lado a lado com as outras 3) não tinha a "caixinha de rolagem horizontal" (`overflow-x:auto`) que toda outra tabela do sistema já usa (Entradas, Saídas, o importador de planilha etc.). Quando a descrição do lançamento era comprida — como o texto que "Dividir a semana" gera automaticamente, "Divisão da semana 2026-W34 (2026-08-17 a 2026-08-23)" — a tabela ficava mais larga que o card, e a última coluna (o botão 🗑️ de excluir) saía da área visível sem nenhum jeito de rolar até ela.

**Corrigido:** a tabela agora fica dentro de um `<div>` com rolagem horizontal (mesmo padrão já usado no resto do sistema), e a coluna Descrição ganhou uma largura máxima com quebra de linha — na maioria dos casos isso já é suficiente pra tabela inteira caber no card sem precisar rolar nada; quando a descrição for realmente muito comprida, dá pra rolar o card pros lados pra alcançar o botão. Também foi adicionado um `title="Excluir lançamento"` no botão, pra ficar claro ao passar o mouse.

**Por baixo do capô.** `js/render-caixinhas.js`: a tabela de lançamentos de cada caixinha (dentro do `.charts-grid`) ganhou o wrapper `<div style="overflow-x:auto;">` e a célula de Descrição ganhou `max-width:220px;white-space:normal;word-break:break-word;`. Nenhuma mudança de lógica — só formatação.

### 67. Testes realizados

- **`tests/test-caixinhas-excluir-lancamento-render.js`** (novo, Playwright): monta um lançamento com a MESMA descrição longa reportada pela usuária, numa tela de largura normal (não gigante), e confirma que (1) a tabela está dentro do wrapper de rolagem, (2) o botão de excluir existe e tem posição/tamanho visíveis, (3) o clique nele **realmente funciona** (o teste usa o clique de verdade do Playwright, que falha com timeout se o elemento estiver coberto/inacessível — o mesmo problema que a usuária relatou), removendo o lançamento certo do Store sem afetar os demais nem a Saída real vinculada a outro lançamento. 9/9 checks, nenhum erro de JS. **Confirmado que o teste realmente pega o bug:** rodado de propósito contra a versão SEM a correção, o clique estourou timeout com o erro exato `<div class="card">…</div> intercepts pointer events` — a mesma causa raiz relatada pela usuária — antes de restaurar a correção.
- **Regressão completa** (todos os 67 arquivos de teste): 66 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente, sem relação com esta entrega.

## 68. Catálogo Online — carrinho do cabeçalho sempre visível (mesmo zerado) + botão flutuante do carrinho no rodapé

Pedido da Mayara: *"gostaria que além do carrinho em cima (que quero fixo mesmo zerado), ele ficasse volante em baixo, tipo uma bolinha que acompanhasse a página"*.

**Causa do "sempre zerado sumia":** desde a Entrega 57 (redesenho da vitrine), o ícone do carrinho mora no cabeçalho e só aparece (`display:flex`) depois que o primeiro item é adicionado — com o carrinho vazio ele ficava com `display:none`, então o cliente só descobria que existe um carrinho depois de adicionar algo por outro caminho (o próprio card do produto). E como o cabeçalho não é fixo (`position:relative`, rola junto com a página), assim que o cliente descia pra ver mais produtos o ícone saía de vista de qualquer forma — não tinha como voltar ao carrinho sem rolar de volta ao topo.

**Feito:**

- **Ícone do cabeçalho sempre visível.** Continua no mesmo lugar de sempre, mas agora aparece desde que a página carrega, mostrando "0" — só o número muda conforme o carrinho enche/esvazia. Nunca mais some.
- **Botão flutuante novo (FAB).** Uma "bolinha" 🛒 fixa no canto inferior direito da tela (`position:fixed`), com o mesmo número de itens do ícone do cabeçalho, sincronizados sempre juntos. Como é `fixed` (não rola com a página), fica acompanhando o cliente o tempo todo, mesmo depois de descer bastante na grade de produtos — clicar nela abre o mesmo painel do carrinho de sempre. Em telas pequenas, respeita a área "segura" do aparelho (notch/barra de gestos) com `env(safe-area-inset-bottom)`.
- O aviso de "Adicionado ao carrinho." (toast) subiu um pouco no rodapé pra nunca ficar por cima da bolinha nova.

**Por baixo do capô.**

- **`catalogo.html`**: tirado o `style="display:none;"` inline do `#catCarrinhoBtn` (cabeçalho); novo `<button id="catCarrinhoFab">` no fim do `<body>` (fora do `<header>`, pra `position:fixed` valer relativo à tela inteira, não ao cabeçalho).
- **`js/catalogo-publico.js`**: `Carrinho.atualizarBadge()` não esconde mais o botão do cabeçalho (`btn.style.display = total>0 ? 'flex' : 'none'` virou só atualizar o texto) e passou a atualizar também `#catCarrinhoFabQtd` com o mesmo total.
- **`css/catalogo-publico.css`**: nova classe `.cat-carrinho-fab` (56px, redondo, sombra, `z-index:45` — fica abaixo do painel do carrinho e do modal de produto, que têm `z-index` 50+, então some sozinho atrás deles quando abertos) e `.cat-carrinho-fab-qtd` (badge branco, mesmo padrão visual do badge do cabeçalho). `.cat-toast` ganhou `bottom:88px` (antes 24px) e `max-width` pra nunca mais encostar na bolinha.

### 68. Testes realizados

- **`tests/test-catalogo-carrinho-flutuante-render.js`** (novo, 14 verificações): ícone do cabeçalho visível com "0" assim que a página carrega, sem esperar nenhum item; FAB existe, é `position:fixed` e também começa com "0"; adicionar 1 item atualiza os dois badges juntos para "1"; clicar no FAB abre o painel de sempre com o item certo dentro; remover o item volta os dois badges pra "0" **sem nenhum dos dois sumir da tela** (o ponto central do pedido). Nenhum erro de JS.
- **Regressão completa** (todos os 68 arquivos de teste, incluindo o novo): 67 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente, sem relação com esta entrega.
- Nenhum teste pré-existente precisou de ajuste — os ids/classes/funções do carrinho "clássico" (`#catCarrinhoBtn`, `#catCarrinhoQtd`, `Carrinho.abrir/fechar/atualizarBadge`) foram preservados de propósito; o FAB é só um segundo caminho pro mesmo painel.

### 68. O que rodar

Nenhum SQL novo — mudança só de tela (HTML/CSS/JS da vitrine pública). Basta subir os arquivos alterados: `catalogo.html`, `css/catalogo-publico.css`, `js/catalogo-publico.js`.

## 69. "Nova entrada" — lista de produtos/serviços em "O que foi vendido" passa a ficar em ordem alfabética

A Mayara mandou 2 prints do dropdown "O que foi vendido" da tela de Entradas, com os tênis fora de ordem (ADIZERO BOSTON, ADIDAS CAMPUS TODO PRETO, ADIDAS CAMPUS VERDE, ADIDAS CAMPUS CINZA, ADIDAS CAMPUS BRANCO, ADIDAS SAMBA OFF, FILA..., NIKE..., OLIMPIKUS..., NEW BALANCE..., AIR FORCE... — a ordem em que cada produto foi cadastrado, não alfabética) e pediu: *"gostaria que os produtos ficasse em ordem alfabética"*.

**Corrigido:** o seletor "O que foi vendido" (produto ou serviço) da tela "Nova entrada" agora sempre lista em ordem alfabética A→Z, ignorando acento e maiúscula/minúscula — mesmo padrão de ordenação já usado em outras listas do sistema (Fichas Técnicas, Insumos). A opção "— Nenhum produto específico —"/"— Nenhum serviço específico —" continua sempre em primeiro, antes de qualquer nome. Vale tanto pra lista de produtos quanto pra de serviços (o mesmo seletor troca de conteúdo ao alternar entre os dois).

**Por baixo do capô.** `js/render-vendas.js`, função `_lanc_htmlOpcoesItem` (monta as `<option>` do campo `#lc_item`): antes mapeava `state.fichas`/`state.servicos` direto, na ordem que vinham do Store (= ordem de cadastro); agora ordena uma cópia da lista com `.sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{sensitivity:'base'}))` antes de montar as opções. Não mexe na ordem de nenhum outro lugar do sistema (Fichas Técnicas, catálogo online etc.) nem no Store — só na montagem deste dropdown específico.

### 69. Testes realizados

- **`tests/test-nova-entrada-item-ordem-alfabetica-render.js`** (novo, 6 verificações): reproduz os MESMOS nomes fora de ordem do print da usuária (18 tênis) como fixture e confirma que a lista de produtos sai em ordem alfabética A→Z, que a opção vazia continua em primeiro, e que a lista de serviços (ao trocar o tipo no mesmo seletor) também sai ordenada. Nenhum erro de JS.
- Rodados também os testes já existentes que usam o campo `#lc_item` (`test-etapa3-render.js`, `test-etapa4-render.js`, `test-ajuste9-lista6-render.js`, `test-catalogo-online-venda-tamanho-render.js`, `test-cliente-entrada-produtoservico-render.js`, `test-etapa5-ajuste7-render.js`, `test-etapa7-2-render.js`, `test-etapa7-3-entrada-unica-render.js`) — todos continuam passando, porque selecionam item por `id`/texto, nunca por posição na lista.
- **Regressão completa** (todos os 70 arquivos de teste, incluindo o novo): 69 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente, sem relação com esta entrega.

### 69. O que rodar

Nenhum SQL novo — mudança só de lógica de tela. Basta subir o arquivo alterado: `js/render-vendas.js`.

## 70. Planejado x Realizado — todas as categorias aparecem sempre, em todos os meses, com coluna Fixo/Variável

A Mayara mandou um print da tela e pediu: *"quero que no planejado e realizado já venha todos os custos na tabela em todos os meses, e fique somente para editar, e que tenha a informação se é fixo ou variavel (de acordo com as categorias) e os fixos já fiquem os valores de acordo com o cadastrado nos custos fixos, assim eu não preciso todo mês ficar adicionando um por um."*

**Causa:** desde a Fase 4/parte 42 (Custo Fixo já somava automaticamente no Planejado), uma categoria só aparecia nesta tela quando tinha pelo menos UM destes: um valor planejado manual definido, algum lançamento (entrada/saída) naquele mês, uma parcela de compra no cartão prevista, ou um Custo Fixo vinculado. Sem nenhum desses quatro, a categoria simplesmente não aparecia — cada mês novo, a Mayara tinha que clicar em "+ Definir valor planejado" categoria por categoria só pra ela voltar a aparecer na lista.

**Feito:**

- **Todas as categorias cadastradas aparecem sempre, em qualquer mês.** A tabela deixou de ser "só quem tem algo ligado" e virou uma lista fixa de todas as categorias (menos "Transferência entre contas", que nunca conta como faturamento nem despesa) — vira só uma lista pra **editar**, nunca mais pra "adicionar" uma categoria que já existe no cadastro. Categoria sem nada definido mostra "não definido" no Planejado (nunca inventa um valor).
- **Nova coluna "Fixo/Variável"**, entre Tipo e Planejado — mostra a MESMA classificação já cadastrada em Categorias (o campo "Grupo": Fixo ou Variável), nunca uma segunda classificação duplicada. Só existe pra categorias de SAÍDA (é um conceito de despesa): mostra "Fixo", "Variável", ou "não classificado" quando a categoria de saída ainda não foi classificada lá em Categorias. Categoria de ENTRADA mostra "não se aplica".
- **Custo Fixo continua puxando o valor automaticamente** (isso já funcionava desde a Fase 4/parte 42, e continua): uma categoria com um Custo Fixo vinculado já nasce com esse valor como Planejado, sem precisar digitar de novo — e continua editável pelo lápis (✏️) a qualquer momento, exatamente como pedido ("os fixos já fiquem os valores de acordo com o cadastrado nos custos fixos... mas que possa editar tbm").

**Por baixo do capô.**

- **`js/calculos.js`**, `Calc.planejadoXRealizado`: trocado o `Set` que só juntava categorias com planejado/lançamento/cartão/custo-fixo por, simplesmente, `state.categorias.filter(c=>!c.transferencia)` — todas as categorias, sempre. O resto do cálculo (estimado manual + previsto de cartão + previsto de custo fixo, realizado, diferença) não mudou nada; só passou a rodar pra TODA categoria, não só pras "relevantes". `.filter(Boolean)` no fim virou desnecessário (removido) — como agora vem direto de `state.categorias`, nunca existe uma linha sem categoria.
- **`js/render-planejado.js`**: nova coluna "Fixo/Variável" na tabela, preenchida por `_pxrGrupoHtml` (nova função) — reaproveita `GRUPOS_CUSTO` já definido em `js/render-categorias.js` (mesmo mapa `{fixo:'Fixo', variavel:'Variável'}`, sem duplicar). Mensagem de "tabela vazia" trocada de "Nada planejado ou lançado neste período" pra "Nenhuma categoria cadastrada" (com link pra Categorias) — agora só aparece de fato quando a empresa não tem NENHUMA categoria cadastrada ainda, já que qualquer categoria existente sempre gera uma linha.
- **`tests/test-store-mock.js`**: um check antigo assumia que uma categoria "sumia" do comparativo quando perdia o último vínculo (Custo Fixo reatribuído pra outra categoria) — esse comportamento era exatamente o que a Mayara pediu pra mudar, então o check foi atualizado pra confirmar o oposto: a categoria continua aparecendo, só que com o estimado voltando a "não definido".

### 70. Testes realizados

- **`tests/test-planejado-todas-categorias-fixo-variavel-render.js`** (novo, 15 verificações): num mês escolhido de propósito SEM nenhum lançamento/planejado/cartão, confirma que as 4 categorias cadastradas (2 de saída com Custo Fixo/sem, 1 de entrada) aparecem todas, sem nenhuma sumir; a categoria com Custo Fixo já vem com o valor certo como Planejado (com a quebra "de custo fixo"); a coluna Fixo/Variável mostra "Fixo"/"Variável"/"não classificado"/"não se aplica" corretamente conforme o grupo e o tipo de cada categoria; categoria sem nada definido mostra "não definido"; e uma categoria que "antes nem apareceria" (Gasolina, variável, zerada) já abre direto no formulário de EDITAR ao clicar no lápis, sem precisar de nenhum passo de "adicionar" antes. Nenhum erro de JS.
- **`tests/test-store-mock.js`** (1 check atualizado): confirmado que uma categoria sem mais nenhum vínculo (Custo Fixo, planejado manual, lançamento) continua aparecendo em `Calc.planejadoXRealizado`, só que com `estimado`/`estimadoManual` nulos — não soma mais nada, mas nunca desaparece da lista.
- Rodados também os testes já existentes que tocam esta tela (`test-ajuda-icone-render.js`, `test-custosfixos-planejado-categoria-render.js`, `test-ajuste19-transferencia-vencimento-rateio-store.js`, `test-etapa2-render.js`) — todos continuam passando sem nenhum ajuste, porque testavam categorias que JÁ apareciam (com dado vinculado), nunca a ausência de uma categoria.
- **Regressão completa** (todos os 72 arquivos de teste, incluindo o novo): 71 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente, sem relação com esta entrega.

### 70. O que rodar

Nenhum SQL novo — mudança só de lógica e tela (usa os dados de Categorias e Custos Fixos que já existem). Basta subir os arquivos alterados: `js/calculos.js`, `js/render-planejado.js`.

## 71. "Vendas sem entrada" — bug real de gravação corrigido: recuperação de entrada perdida + salvamento mais seguro

A Mayara já tinha perguntado antes o que significava o aviso de "venda(s) sem nenhuma entrada vinculada" (2 casos) — foi explicado, na hora, como sujeira antiga de antes de existir a exclusão em cascata. Ela então mandou um novo print, agora com **7 casos**, com datas recentes (25 a 28/09), e disse: *"Meus clientes estão reclamando que registram uma entrada e depois aparece isso, e some das entradas. acredito que tenha algum bug. preciso que veja isso e retorne esses erros para as entradas."*

**A explicação anterior estava incompleta — havia sim um bug real**, e o print com o número crescendo (2 → 7, com datas da semana) confirma isso. A explicação de "sujeira antiga" ficava sem sentido, e é importante corrigir isso claramente: o problema não é histórico, é atual.

**Causa encontrada:** ao registrar uma venda paga em "Nova entrada", o sistema grava duas coisas em segundo plano, uma depois da outra — primeiro a Venda, depois a Entrada vinculada a ela — e o formulário fechava e avisava "sucesso" IMEDIATAMENTE, sem esperar nenhuma das duas gravações terminar de verdade no banco. Se a pessoa trocasse de aplicativo (ex: WhatsApp, muito comum no celular) ou a aba fosse fechada/o navegador suspendesse o app em segundo plano bem nesse intervalo — que pode durar só um instante, mas em conexão de celular às vezes mais — a gravação da Venda (que dispara primeiro) tem mais chance de terminar antes da interrupção, enquanto a gravação da Entrada (que dispara depois, em paralelo) é a mais provável de ser cortada no meio do caminho, e some sem nenhum aviso de erro (porque a própria aba/JS é encerrada antes do erro poder aparecer). Resultado: a venda fica salva, a entrada dela não — exatamente o "registro uma entrada e depois... some das entradas" relatado.

Não foi possível confirmar isso olhando os dados reais de produção (por segurança, este ambiente nunca acessa o banco de dados ao vivo da empresa), então esta é a explicação mais provável encontrada a partir do código — mas o mais importante é que ela deixa de importar: com a correção abaixo, mesmo que essa interrupção continue acontecendo às vezes, agora existe um jeito de recuperar o que se perdeu, e ficou bem mais raro dela acontecer.

**Feito — duas partes:**

1. **Recuperação (para os 7 casos já existentes e qualquer futuro):** o aviso "X venda(s) sem nenhuma entrada vinculada", na tela de Entradas, ganhou um novo botão **"💾 Registrar a entrada que faltou"** ao lado do já existente "🗑️ Excluir venda". Ele recria a Entrada usando os próprios dados da venda (mesma data, mesmo valor, mesma forma de pagamento, mesmo cliente e categoria) — sem precisar digitar nada de novo. O botão de excluir continua existindo, pro caso raro de a venda realmente não fazer mais sentido (nesse caso ela é órfã por outro motivo, não por este bug) — a tela agora deixa claro que "Registrar a entrada" é o caminho certo quando o dinheiro foi mesmo recebido.
2. **Prevenção (pra reduzir o bug voltar a acontecer):** o formulário de "Nova entrada" (e o botão "Confirmar recebimento" de venda fiado) agora **espera a gravação de verdade terminar no banco antes de fechar e avisar sucesso** — o botão Salvar fica desabilitado durante essa espera (sempre rápida, geralmente bem menos de 1 segundo) em vez de deixar a pessoa livre pra trocar de aba/aplicativo antes da Entrada realmente ter sido salva. Isso não elimina 100% o risco (o navegador sempre pode ser fechado de forma abrupta a qualquer momento, de qualquer sistema), mas fecha a janela de tempo mais comum — o intervalo entre "clicou em salvar" e "a gravação realmente terminou" — que antes ficava completamente livre.

**Por baixo do capô.**

- **`js/store.js`**:
  - `_persistir(promessa, contexto)` passou a **retornar** a Promise da gravação (antes não retornava nada) — nunca rejeita, resolve sempre com `{ok, error}`, pra quem chamou poder esperar terminar sem precisar de try/catch.
  - `Store.addEntrada` guarda essa Promise numa propriedade `_prontoEscrita` do item retornado, com `Object.defineProperty(..., {enumerable:false})` — de propósito NÃO-enumerável, pra nunca aparecer em `{...entrada}`, `Object.keys`, `JSON.stringify` nem em nenhum lugar que copie os campos da entrada (confirmado por busca em `js/calculos.js` e no resto do código: nenhum spread desses lugares seria afetado).
  - `Store.addVenda` e `Store.marcarVendaRecebida` combinam a Promise da gravação da Venda com a `_prontoEscrita` da Entrada gerada (`Promise.all([...])`) e guardam o resultado, do mesmo jeito não-enumerável, em `venda._prontoEscrita`.
  - Nova função `Store.recuperarEntradaDeVenda(vendaId)`: recria a Entrada faltante a partir dos dados da própria venda (mesmo padrão de `Store.addVenda`/`marcarVendaRecebida`), com proteção contra duplicidade — se a venda já tiver ganho uma entrada entre a tela carregar e o clique (outro dispositivo, clique duplo), não faz nada e devolve `null`. De propósito não é automático/silencioso — é sempre uma ação explícita da usuária, porque uma venda pode estar "sem entrada" também por ter sido excluída de propósito antes da correção em cascata existir, e recriar sozinho arriscaria reviver dinheiro que já tinha sido removido intencionalmente.
- **`js/render-entradas.js`**: novo botão "💾 Registrar a entrada que faltou" (`recuperarEntradaDeVendaOrfa`) ao lado do "🗑️ Excluir venda" já existente, em cada linha do aviso de vendas órfãs; texto do aviso atualizado pra explicar a causa real (gravação perdida) em vez de só "sujeira antiga".
- **`js/render-vendas.js`**: `salvarLancamento()` (formulário de "Nova entrada") e `confirmarRecebimentoVenda()` (botão de receber venda fiado) passaram a ser `async` e fazem `await venda._prontoEscrita` (ou `entrada._prontoEscrita`) antes de fechar o modal/avisar sucesso; botão "Salvar" ganhou `id="lc_btnSalvar"` e é desabilitado (`_lancDesativarBotaoSalvar`) durante essa espera.

**Sobre os 7 casos já existentes:** eles continuam na tela de Entradas, com o novo botão "💾 Registrar a entrada que faltou" disponível pra cada um — a Mayara (ou qualquer usuária/gerente) pode revisar cada venda e, pra cada uma que o dinheiro tiver sido realmente recebido, clicar pra recuperar a entrada.

### 71. Testes realizados

- **`tests/test-recuperar-entrada-venda-orfa-render.js`** (novo, 17 verificações): 2 vendas órfãs de fixture — recuperar a entrada da primeira recria uma Entrada com os mesmos dados (valor, data, forma de pagamento, cliente) e ela sai da lista de "sem entrada vinculada"; chamar a recuperação de novo pra ela (simulando duplo clique/outro dispositivo) não cria uma segunda entrada; e, com uma gravação de "entradas" deliberadamente lenta (simulando a interrupção real), confirma que salvarLancamento() mantém o modal ABERTO e o botão Salvar DESABILITADO enquanto a gravação não termina, só fechando e criando a entrada vinculada depois que ela termina de verdade. Nenhum erro de JS.
- Rodados também todos os testes existentes que passam por `Store.addVenda`/`addEntrada`/`marcarVendaRecebida`/`salvarLancamento` (`test-etapa7-3-entrada-unica-render.js`, `test-etapa7-3-entrada-unica-store.js`, `test-cliente-entrada-produtoservico-render.js`, `test-nova-entrada-item-ordem-alfabetica-render.js`, `test-exclusao-massa-entradas-saidas-render.js`, `test-store-mock.js`) — todos continuam passando sem nenhum ajuste, porque a Promise `_prontoEscrita` resolve rápido o bastante (mock síncrono) pra não atrasar nenhuma verificação existente.
- **Regressão completa** (todos os 71 arquivos de teste, incluindo o novo): 70 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente, sem relação com esta entrega.

### 71. O que rodar

Nenhum SQL novo — mudança só de lógica de gravação e tela. Basta subir os arquivos alterados: `js/store.js`, `js/render-entradas.js`, `js/render-vendas.js`.

## 72. "Vendas sem entrada" — causa real encontrada: corrida de chave estrangeira entre a gravação da Venda e da Entrada (não era só sobre trocar de aba)

A Mayara testou a entrega da parte 71 e mandou um print novo (1 venda sem entrada, "ADIZERO ADIOS PRO 3", registrada às 29/09) com o retorno: *"Fiz esse teste, consegui voltar aquelas mas registrei outra e ficou a mesma coisa, precisamos eliminar isso, registrar uma venda/entrada e não ir para esse aviso, somente se eu realmente excluir."* — ou seja, a parte 71 recuperou o histórico, mas o bug continuava acontecendo em vendas NOVAS, mesmo sem nenhuma troca de aba/aplicativo envolvida.

**Isso apontou pra uma causa mais funda e mais simples do que a teoria da parte 71 (aba trocada).** Investigando de novo: `entradas.venda_id` tem uma restrição de chave estrangeira pra `vendas.id` no banco (`sql/003_etapa3_clientes_vendas.sql`). `Store.addVenda` sempre disparou as DUAS gravações — a Venda e a Entrada vinculada a ela — ao MESMO TEMPO, como duas requisições de rede concorrentes e independentes, sem nenhuma garantia de qual termina de gravar (commitar) primeiro no Postgres. A correção da parte 71 (esperar tudo terminar antes de fechar o formulário) reduzia a chance de perder a gravação por causa de troca de aba, mas **não mudava a ORDEM em que as duas gravações chegavam no banco** — se a gravação da Entrada chegasse e tentasse confirmar antes da Venda ainda estar comitada, o Postgres rejeitava a Entrada por violação de chave estrangeira (o `venda_id` "ainda não existe" do ponto de vista do banco naquele milissegundo) — e isso podia acontecer em QUALQUER venda nova, só pela variação normal de latência de rede entre as duas chamadas, sem relação nenhuma com o app ser trocado. É essa corrida que fazia a entrada nova continuar sumindo mesmo no teste da Mayara.

**Corrigido na raiz:** a gravação da Entrada de uma venda (paga na hora, ou fiado recebida depois) agora só é DISPARADA pro banco depois que a gravação da Venda correspondente REALMENTE tiver terminado (confirmado, não só "clicado em salvar") — nunca mais em paralelo. Isso elimina a corrida de vez, não só reduz a janela de tempo em que ela podia acontecer. Se a gravação da Venda falhar por qualquer outro motivo, a Entrada nem chega a tentar gravar (evita um segundo erro confuso, redundante com o da Venda).

**Também corrigido, importante:** o `index.html` usa um número de versão (`?v=NN`) nos links dos arquivos `.js`, especificamente pra forçar o navegador a buscar a versão nova em vez de uma cópia antiga guardada em cache — e a entrega da parte 71 **esqueceu de incluir o `index.html` com esse número atualizado**. Isso pode ter contribuído pro teste da Mayara não mostrar a correção: mesmo com o conteúdo de `js/store.js` atualizado no ar, o navegador (ou o cache do Vercel) podia continuar servindo a cópia antiga do arquivo, porque o link pedia o mesmo `?v=71` de antes. Desta vez o `index.html` está incluído no pacote, com a versão em `?v=72` — é importante subir ele junto com os `.js`, sempre que uma entrega disser pra isso.

**Por baixo do capô.**

- **`js/store.js`**: `Store.addEntrada(dados, opts)` ganhou um segundo parâmetro opcional, `opts.aguardar` — uma Promise (`{ok, error}`) que a gravação real desta entrada espera terminar (e só segue adiante se tiver dado certo) antes de disparar o `insert` no banco. Sem `opts.aguardar` (todo o resto do sistema que já chama `addEntrada` sem passar isso), o comportamento continua exatamente igual a antes: dispara na hora. `Store.addVenda` e `Store.marcarVendaRecebida` passam `{ aguardar: escritaVenda }` — a Promise da gravação da própria Venda — fechando a corrida.
- **`index.html`**: todos os `?v=71` viraram `?v=72` (cache-busting).

### 72. Testes realizados

- **`tests/test-vendas-entrada-corrida-fk-store.js`** (novo, 12 verificações, contra um "banco falso" que simula de verdade a restrição de chave estrangeira do Postgres): com a gravação da Venda deliberadamente lenta (pior caso), confirma que a gravação da Entrada NUNCA é tentada antes da Venda terminar de confirmar — e que, depois de esperar, as duas terminam gravadas com sucesso, sem nenhum erro de chave estrangeira nem toast de erro; cobre também o recebimento de uma venda fiado (mesma proteção) e o caso da própria gravação da Venda falhar (a Entrada nunca chega a tentar, sem toast duplicado). Sem esta correção, este teste teria falhado sempre — é ele que prova que a corrida foi realmente eliminada, não só reduzida.
- **Regressão completa** (todos os 72 arquivos de teste, incluindo o novo): 71 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente, sem relação com esta entrega.

### 72. O que rodar

Nenhum SQL novo. Suba os arquivos alterados: `js/store.js` e **`index.html`** (o número de versão mudou — sem ele, o navegador pode continuar usando arquivos antigos guardados em cache).

## 73. Custo adicional de "Embalagem" também para produtos de revenda

A Mayara mandou um print da tela de um produto (Adizero Adios Pro 3, revenda) e pediu: *"adicione o custo adicional de embalagem, nos produtos de revenda também para somar na precificação."*

**Causa:** em "Custos adicionais do produto", um produto de REVENDA só mostrava os campos Taxas específicas e Outros — Embalagem e Frete só apareciam para produto FABRICADO (a ideia original era que, pra quem revende, o custo de compra já cobria tudo). Mas quem revende também tem, com frequência, um custo de embalagem próprio (uma sacola, uma caixa, uma etiqueta) — diferente do frete de compra, que já é considerado parte do "Preço de compra" cadastrado em "Compra e venda". Vale registrar que o cálculo (`Calc.calcularCustoFicha`, `js/calculos.js`) já somava `custosAdicionais.embalagem` no custo de QUALQUER produto, revenda incluído — só faltava o campo na tela pra dar pra digitar o valor; por isso a mudança é só de tela, sem tocar no cálculo.

**Feito:** produto de revenda agora mostra também o campo "Embalagem" em Custos adicionais do produto (ao lado de Taxas específicas e Outros) — Frete continua sem aparecer pra revenda, porque esse continua sendo considerado parte do preço de compra já cadastrado. O valor digitado soma automaticamente no "Custo total (variável) por unidade" e no preço sugerido em Precificação, exatamente como já acontecia com Taxas e Outros.

**Por baixo do capô.** `js/render-fichas.js`, no formulário de "Custos adicionais do produto": a lista de campos mostrados para revenda passou de `['taxas','outros']` para `['embalagem','taxas','outros']` (a de fabricado continua `['embalagem','frete','taxas','outros']`, sem mudança); texto de apoio abaixo do título atualizado pra explicar a distinção (embalagem soma, frete de compra não tem campo separado porque já está em "Compra e venda"). Nenhuma mudança em `js/calculos.js` nem em `js/store.js` — o cálculo e a gravação já suportavam `embalagem` pra qualquer tipo de produto.

### 73. Testes realizados

- **`tests/test-revenda-embalagem-custo-render.js`** (novo, 9 verificações): reproduz o produto do print (revenda, Outros R$3, preço de compra R$41, Custo total R$44,00); confirma que o campo "Embalagem" aparece (e Frete continua sem aparecer); preenche Embalagem com 5, confirma que `Store.updateFicha` grava `custosAdicionais.embalagem` de verdade (e dispara a gravação no banco); confirma que o Custo total passa a R$49,00; e confirma que o preço sugerido em Precificação já usa esse custo novo (49 × 1,4 = 68,60) — prova que o valor realmente "soma na precificação", não só aparece na tela.
- **`tests/test-ajuste8-precificacao-caixinhas-render.js`** (1 check atualizado): o check que confirmava "revenda mostra só Taxas e Outros" foi atualizado pra confirmar o novo comportamento pedido (Embalagem, Taxas e Outros; Frete continua de fora).
- Rodados também os outros testes que tocam esta tela (`test-precificacao-taxa-especifica-percentual-render.js`, `test-importar-insumos-render.js`) — continuam passando sem ajuste, porque usam produtos fabricados ou não dependem da lista exata de campos mostrados.
- **Regressão completa** (todos os 73 arquivos de teste, incluindo o novo): 72 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente, sem relação com esta entrega.

### 73. O que rodar

Nenhum SQL novo. Suba os arquivos alterados: `js/render-fichas.js` e `index.html` (versão `?v=73`, cache-busting).

## 74. Catálogo Online — 5 ajustes pedidos de uma vez: cores por produto, frete por localidade, análise semanal no Dashboard, slogan e logo maior no cabeçalho da vitrine

A Mayara mandou uma lista de 5 ajustes de uma vez para o catálogo/Dashboard, com a decisão de entregar tudo junto no final (nenhum zip parcial foi enviado até esta entrega):

1. *"Incluir cores em um único produto ex: Hoje eu cadastro SAPATO 01 BRANCO, SAPATO 1 PRETO... Eu quero cadastrar um único produto e cadastrar as cores deles, e no catálogo ficar as bolinhas com as cores correspondentes e numerações disponíveis."*
2. *"Incluir no catálogo localidades e valores do frete... quero que no catálogo tenha um cadastro de fretes onde eu coloque a localidade e o valor do frete, e assim que o cliente entre no catálogo apareça flutuante para ele colocar a localidade e no carrinho já apareça o valor do frete de acordo com a localidade, e quando for para wpp ela já vá dizendo onde entregar (e tenha também a opção de retirada em loja)."*
3. *"Incluir análises entre semana (no dashboard eu quero também uma análise semanal, compare produtos, preços, entradas, saídas, número de vendas...)."*
4. *"Incluir frase no catálogo (quero uma opção de colocar tipo um slogan em baixo do nome da marca)."*
5. *"Incluir logo marca maior na rosa (quero que a logo fique do tamanho desse retângulo rosa, mas que fique encaixada, possa movimentar para encaixar)."*

**1. Cores por produto (bolinhas + numerações por cor).** Antes, cada cor de um mesmo modelo tinha que ser cadastrada como um produto separado (ex: "Sapato Social Branco", "Sapato Social Preto"), cada um com seu próprio estoque e sem nenhuma ligação entre eles. Agora um produto pode ligar "🎨 Com cores" (Cadastros → Catálogo → produto) e cadastrar quantas cores quiser, cada uma com nome, uma cor (bolinha) escolhida num seletor, e sua PRÓPRIA grade de tamanhos com estoque 100% independente das outras cores (decisão tomada com a Mayara: nunca um estoque compartilhado entre cores). Na vitrine pública, o cliente vê as bolinhas de cada cor no card do produto; escolher uma cor mostra a grade de tamanhos daquela cor (disponível/esgotado); o carrinho e a mensagem do WhatsApp levam a cor e o tamanho escolhidos. Quem já tem produtos cadastrados em separado por cor não precisa recadastrar nada à mão: a nova ferramenta "Juntar produtos em cores" (link dentro da seção de cores de qualquer produto) deixa escolher um produto principal e, para cada produto que hoje é uma cor separada, escolher o produto e dar um nome pra cor — o histórico de vendas e o estoque atual de cada um são preservados dentro do produto principal, e os produtos escolhidos como cor são excluídos ao final.

**2. Frete por localidade + retirada em loja.** Nova seção "Frete e retirada" em Cadastros → Catálogo: cadastro de localidades com o valor do frete de cada uma, e um interruptor para ligar/desligar "Retirar na loja" (sem custo). Na vitrine pública, um aviso flutuante aparece automaticamente pedindo para o cliente escolher a localidade (ou retirada) — mas ele pode fechar/ignorar sem travar a navegação, e reabrir depois clicando em "escolher localidade" dentro do carrinho (decisão tomada com a Mayara). Depois de escolhida, a localidade some no carrinho junto com o valor do frete somado ao total, e a mensagem pronta pro WhatsApp já leva a informação de onde entregar (ou que é retirada na loja) e o total já com o frete somado. Um catálogo que não cadastrou nenhum frete nem ligou retirada continua funcionando exatamente como antes — nada disso aparece.

**3. Análise semanal no Dashboard.** Novo card "Comparativo semanal" no Dashboard, logo abaixo do resumo da semana selecionada: compara a semana atual com a semana imediatamente anterior — número de vendas, entradas, saídas e o produto/serviço mais vendido de cada uma — sempre com um selo (▲/▼) mostrando a variação percentual em cada linha, para ficar fácil ver se a semana melhorou ou piorou.

**4. Slogan abaixo do nome da loja.** Campo novo em Configurações da vitrine ("Frase/slogan da loja") — o texto digitado aparece no cabeçalho da vitrine pública, embaixo do nome da empresa. Opcional: se ficar em branco, o cabeçalho continua exatamente como antes (sem espaço vazio sobrando).

**5. Logo maior e encaixável no cabeçalho.** A moldura da logo no cabeçalho da vitrine (o "retângulo rosa") ficou bem maior. Como cada empresa tem uma logo com proporção/enquadramento diferente, um controle novo em Configurações da vitrine deixa mover a posição (horizontal/vertical) e ajustar o zoom da imagem dentro da moldura, até encaixar do jeito que a Mayara quiser — sem precisar editar a imagem em outro programa antes de subir.

**Bug real corrigido de passagem:** ao revisar o carregamento do catálogo a partir do banco (`Store._carregarDoSupabase`), a lista de colunas lidas da tabela `companies` estava sem 4 colunas que o slogan/logo-encaixe (item 4/5 acima) já usava internamente — ou seja, mesmo depois de configurados, o slogan e o encaixe da logo nunca chegariam a carregar de um banco de dados real (só pareciam funcionar nos testes automatizados, porque o mock deles ignora a lista de colunas do `select()`). Corrigido junto com esta entrega.

**Por baixo do capô.**
- **SQL:** `sql/037_catalogo_slogan_logo_ajuste.sql` (slogan + 3 colunas de encaixe da logo em `companies`), `sql/038_catalogo_fretes.sql` (tabela `fretes`, `companies.catalogo_permite_retirada`, view `vw_catalogo_fretes_publico`), `sql/039_catalogo_cores.sql` (tabela `fichas_tecnicas_cores`, `fichas_tecnicas.tem_cor`, `fichas_tecnicas_variacoes.cor_id`, `cor_id`/`cor_nome` em `vendas_itens`/`movimentos_estoque`) — os três recriam `vw_catalogo_publico` (`create or replace view`) para expor as colunas novas na vitrine pública.
- **`js/store.js`:** correção das colunas do `select()` de `companies`; `fretes`/`fichasCoresRes` somados ao `Promise.all` de carregamento; CRUD de frete (`getFrete`/`addFrete`/`updateFrete`/`removeFrete`) e de cor (`getCorProduto`/`addCorProduto`/`updateCorProduto`/`removerCorProduto`); `Store.mesclarFichasEmCores` (ferramenta de juntar automaticamente); `criarVariacoesTamanho`/`adicionarVariacaoTamanho`/`updateEstoqueVariacao` ganharam um parâmetro opcional `corId` (nulo por padrão, mantendo 100% de compatibilidade com produto sem cor); `addVenda`/`addMovimentoEstoque` passaram a levar `corId`/`corNome` (fotografia do nome da cor na hora, como já acontecia com `precoUnitario`).
- **`js/calculos.js`:** `filtrarVendasPorIntervalo`, `semanaAnteriorISO`, `comparativoSemanal` (análise semanal do Dashboard).
- **`js/render-dashboard.js`:** card "Comparativo semanal" + selo de variação percentual.
- **`js/render-vendas.js`:** ao lançar uma venda de um produto com cor, o formulário passa a exigir escolher a COR antes do tamanho — a grade de tamanho mostrada é sempre a daquela cor específica (estoque independente).
- **`js/render-catalogo.js`:** seção "🎨 Cores deste produto" (ligar/desligar, adicionar/remover cor, grade de tamanhos por cor), tela da ferramenta "Juntar produtos em cores" (`renderCatalogoMesclarCores`), seção "Frete e retirada", campo de slogan e controle de posição/zoom da logo.
- **`js/catalogo-publico.js` + `catalogo.html` + `css/catalogo-publico.css`:** bolinhas de cor no card/modal (`_catCoresHtml`), grade de tamanho por cor (`_catCoresEtamanhoHtml`), carrinho e mensagem do WhatsApp com cor+tamanho; aviso flutuante de frete/retirada (dispensável) e linha de frete no carrinho; slogan no cabeçalho; posição/zoom ajustáveis da logo.
- **`js/app.js`:** rota nova `catalogoMesclarCores`.

### 74. Testes realizados

- **`tests/test-catalogo-cores-produto-render.js`** (novo, 29 verificações): cobre as três pontas de cores por produto — cadastro de cores com grades de tamanho independentes (estoque de um mesmo rótulo de tamanho não se mistura entre cores), a ferramenta de juntar automaticamente (dois produtos cadastrados em separado virando duas cores de um produto principal, com estoque e um caso sem variação de tamanho virando uma linha "Único" — tudo preservado) e a vitrine pública (bolinhas de cor, grade de tamanho trocando ao escolher outra cor, carrinho/WhatsApp com cor+tamanho, filtro de tamanho do topo enxergando qualquer cor).
- **`tests/test-catalogo-frete-localidade-render.js`** (novo, 25 verificações): cadastro de fretes (adicionar/editar/remover localidade, não deixar duplicar, ligar/desligar retirada) e a vitrine pública (aviso flutuante automático e dispensável, escolha refletida no carrinho e na mensagem do WhatsApp, e o caso sem nenhum frete/retirada cadastrado).
- **`tests/test-dashboard-comparativo-semanal-render.js`** (novo, 17 verificações): card "Comparativo semanal" comparando a semana escolhida com a anterior, incluindo o caso da primeira semana do sistema (sem semana anterior pra comparar).
- **`tests/test-catalogo-slogan-logo-encaixe-render.js`** (novo): campo de slogan (aparece/some do cabeçalho conforme configurado) e controle de posição/zoom da logo.
- **Regressão completa** (todos os 77 arquivos de teste, incluindo os 4 novos desta entrega): 76 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 74. O que rodar

Rode, na ordem, os três arquivos SQL novos no SQL Editor do Supabase (seguros de rodar mais de uma vez): `sql/037_catalogo_slogan_logo_ajuste.sql`, `sql/038_catalogo_fretes.sql` e `sql/039_catalogo_cores.sql`. Depois suba todos os arquivos alterados: `index.html` (versão `?v=74`), `catalogo.html` (agora aponta pra `css/catalogo-publico.css?v=7` e `js/catalogo-publico.js?v=9`), `js/store.js`, `js/calculos.js`, `js/render-dashboard.js`, `js/render-vendas.js`, `js/render-catalogo.js`, `js/catalogo-publico.js`, `css/catalogo-publico.css`, `js/app.js` e `css/styles.css`.

**Correção antes da primeira tentativa da Mayara ter ido pra produção:** rodar `sql/037` deu o erro `cannot change name of view column "whatsapp" to "slogan"` (com a dica `Use ALTER VIEW ... RENAME COLUMN`). Causa: o Postgres só deixa um `create or replace view` ACRESCENTAR colunas no final da lista de colunas — ele recusa a troca se uma coluna nova for inserida no meio (aqui, `slogan` entrou antes de `whatsapp`, empurrando ela pra posição seguinte, o que o Postgres trata como "renomear" a coluna 4). O mesmo problema, ainda escondido, existia também em `sql/038` (colunas de encaixe da logo no meio, antes de `cor_primaria`) e em `sql/039` (`tem_cor` e `cores` no meio). Corrigido nos três arquivos: todas as colunas de antes continuam na mesma posição, e cada coluna nova foi movida pro final da lista — a ordem das colunas nunca importa pro app (que sempre lê pelo nome), só importa pro Postgres aceitar o `create or replace view` sem erro. Testado de ponta a ponta rodando os três arquivos, em sequência, contra um banco Postgres partindo exatamente da forma da view de antes (`sql/035`) — os três aplicaram sem nenhum erro, e uma consulta de verdade na view (produto com slogan e com cor cadastrada) devolveu os dados certos, incluindo o `cores` aninhado com a grade de tamanhos de cada cor. Como o Postgres roda um script colado inteiro como uma transação só, o erro da Mayara desfez também as partes que tinham funcionado antes dele (as colunas novas de `companies`) — pode simplesmente colar o `sql/037` de novo do zero, sem precisar desfazer nada à mão.

## 75. Catálogo Online — Pronta entrega + Sob encomenda (pedido de uma nova cliente, doces e salgados)

Pedido da Mayara: *"tenho outra cliente minha que vai usar o catalago, mas ela vende doces e salgados, então não tem numeração, ela vai disponibilizar os itens que estão disponivel para pronta entrega e outros para encomenda."*

Decisões tomadas com a Mayara antes de começar:

1. Um produto pode estar em pronta entrega (com estoque de verdade) E aceitar encomenda ao mesmo tempo — não é um ou-outro. Quando o estoque de um produto que aceita encomenda zera, ele nunca fica "esgotado" de verdade: passa a mostrar "Sob encomenda" em vez de travar.
2. O prazo de encomenda é um texto livre e opcional por produto (ex: "com 2 dias de antecedência").
3. Itens sob encomenda nunca controlam estoque pra travar a compra — encomenda nunca esgota.
4. A mensagem pronta pro WhatsApp avisa quais itens do pedido são sob encomenda.

**Como funciona.** Em Cadastros → Catálogo → produto, um novo interruptor "Aceita encomenda" (ao lado dos já existentes de visível/destaque). Ligado, aparece um campo opcional de "Prazo de encomenda" (texto livre, ex: "2 dias de antecedência") — desligar o interruptor esconde o campo de novo mas não apaga o texto já digitado, exatamente como o padrão já usado para o "Com cores"/"Com tamanhos" desta tela. Na vitrine pública, um produto que NUNCA ligou "Aceita encomenda" continua se comportando exatamente como sempre (nada muda — "Esgotado" trava a compra quando o estoque zera). Um produto com "Aceita encomenda" ligado passa a mostrar um selo verde "✅ Pronta entrega" quando tem estoque, ou "🕒 Sob encomenda" (+ o prazo, se cadastrado) quando não tem — nos dois casos o botão "Adicionar ao carrinho"/"Encomendar" continua clicável. O mesmo princípio vale para produtos com tamanho (grade de numeração) ou cor: um tamanho/cor sem estoque, num produto que aceita encomenda, fica com um visual próprio (anel/borda tracejada azul, não a aparência "zerada" do esgotado) em vez de ficar desabilitado. No carrinho, um item adicionado sem estoque disponível (via encomenda) ganha uma tag "🕒 sob encomenda" ao lado do nome; e a mensagem pronta pro WhatsApp marca a linha do pedido com `[SOB ENCOMENDA — prazo]` e acrescenta um aviso no final do texto quando o pedido tem pelo menos um item assim, pedindo confirmação de prazo.

**Por baixo do capô.**
- **SQL:** `sql/040_catalogo_encomenda.sql` — duas colunas novas em `fichas_tecnicas` (`aceita_encomenda boolean not null default false`, `prazo_encomenda text`), e `create or replace view public.vw_catalogo_publico` acrescentando as duas na vitrine pública. Seguindo a lição aprendida e documentada na correção da entrega #74: as colunas novas foram colocadas estritamente no FINAL da lista de colunas (depois de `cores`, a última coluna de `sql/039`), nunca no meio — testado de ponta a ponta rodando `037 → 038 → 039 → 040` em sequência contra um Postgres real, sem nenhum erro.
- **`js/store.js`:** `aceitaEncomenda`/`prazoEncomenda` lidos no carregamento da ficha (`_carregarDoSupabase`), gravados em `addFicha` e `updateFicha` (patch pro Supabase: `aceita_encomenda`/`prazo_encomenda`). Independente de `temVariacao`/`temCor`/estoque atual — um produto pode estar disponível agora E aceitar encomenda ao mesmo tempo.
- **`js/render-catalogo.js`:** interruptor "Aceita encomenda" + campo de prazo (só visível quando ligado) na tela de produto do Catálogo.
- **`js/catalogo-publico.js`:** `_catDisponibilidadeSimplesHtml` (selo de pronta entrega/sob encomenda pra produto sem tamanho/cor — o caso principal pedido, doce/salgado); `_catTamanhosHtml`/`_catCoresHtml`/`_catCoresEtamanhoHtml` ganharam a classe `encomenda` (tamanho/cor sem estoque mas encomendável, nunca desabilitado); `_catBotaoAddHtml` troca o rótulo "Esgotado" por "Encomendar" quando o produto aceita encomenda; `adicionarAoCarrinho` deixa de bloquear a adição quando o produto/tamanho/cor aceita encomenda, e guarda no item do carrinho uma fotografia (`encomenda`/`prazoEncomenda`) de se aquela adição específica precisou do caminho de encomenda; `Carrinho.renderItens`/`montarMensagem` mostram a tag/aviso.
- **`css/catalogo-publico.css`:** `.cat-prontaentrega-msg`, `.cat-encomenda-msg`, `.cat-tamanho-chip.encomenda`, `.cat-cor-bolinha.encomenda`, `.cat-carrinho-item-encomenda`.
- **`js/render-vendas.js`:** nenhuma mudança necessária — o lançamento de venda offline já deixava o estoque ficar negativo sem bloquear ("Estoque zerado não bloqueia a venda — só avisa"), comportamento que já cobre um produto que aceita encomenda sem precisar de nenhum caso especial novo.

### 75. Testes realizados

- **`tests/test-catalogo-pronta-entrega-encomenda-render.js`** (novo, 24 verificações): tela admin (interruptor liga/desliga, grava no Store, campo de prazo aparece/some e persiste mesmo desligado); vitrine pública com um produto em pronta entrega + aceita encomenda (selo "Pronta entrega", botão habilitado), um produto sem estoque que aceita encomenda (selo "Sob encomenda" + prazo, botão vira "Encomendar" e continua clicável, item entra de fato no carrinho, toast avisa), e um produto sem estoque que NÃO aceita encomenda (continua "Esgotado" de verdade, botão trava, nada entra no carrinho — prova que nada muda pra quem não usa o recurso); carrinho mostrando a tag "sob encomenda"; mensagem do WhatsApp com `[SOB ENCOMENDA]` + prazo e o aviso final de confirmação.
- **Regressão completa** (todos os 78 arquivos de teste, incluindo o novo): 77 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 75. O que rodar

Rode `sql/040_catalogo_encomenda.sql` no SQL Editor do Supabase (seguro de rodar mais de uma vez — e só depois de já ter rodado 037/038/039). Depois suba os arquivos alterados: `index.html` (versão `?v=75`), `catalogo.html` (agora aponta pra `css/catalogo-publico.css?v=8` e `js/catalogo-publico.js?v=10`), `js/store.js`, `js/render-catalogo.js`, `js/catalogo-publico.js` e `css/catalogo-publico.css`.

## 76. Cadastros → Catálogo: marcar/desmarcar Visível/Pronta entrega/Sob encomenda direto na lista, sem abrir o produto

A Mayara mandou um print da lista de produtos do Catálogo e pediu: *"acho que as 3 opções de: Visivel no catalago, pronta entrega e sob encomenda, deve ficar 3 opções de marcar e desmarcar aqui fora, para ficar mais pratico, de sair selecionando por produto e não precisar entrar dentro do produto, quero que cada opção fique de uma cor, e fique a legenda la em cima visivel mesmo se eu rolar a pagina."*

**Feito.** Cada linha da lista "Produtos no catálogo" (Cadastros → Catálogo) agora mostra 3 pílulas clicáveis, uma cor por opção — 🟢 **Visível** (verde), 🔵 **Pronta entrega** (azul) e 🟣 **Sob encomenda** (lilás, a cor de acento da FLYNOW) — em vez do selo único de antes. Clicar numa pílula marca/desmarca na hora, sem navegar pra dentro do produto (um clique na pílula não abre mais o produto; só clicar no resto da linha continua abrindo, como sempre). Acima da lista, uma legenda com as 3 cores fica fixa (sticky) no topo enquanto a lista rola por baixo dela — sempre visível, mesmo com muitos produtos cadastrados.

"Visível" e "Sob encomenda" são os mesmos campos que já existiam dentro do produto (`visivelCatalogo`/`aceitaEncomenda`) — a pílula só é um atalho pra não precisar abrir. "Pronta entrega" é diferente: hoje esse estado não é um campo próprio, é calculado a partir do estoque (`estoqueQtd > 0`). Pra um produto SEM tamanho/cor (o caso principal: a cliente de doces/salgados da entrega #75, sem numeração), a pílula vira um atalho rápido de sim/não — ligar grava `estoqueQtd=1` (disponível), desligar grava `estoqueQtd=0` (sem estoque, nada é apagado do cadastro) — pra uma quantidade exata, continua editando em Fichas Técnicas. Pra um produto COM tamanho ou cor (grade), a disponibilidade é por LINHA da grade, não um valor único pro produto inteiro — pra esses, a pílula "Pronta entrega" fica desabilitada na lista (cinza, sem clique), porque editar isso de verdade exige abrir o produto e mexer no estoque de cada tamanho/cor.

**Por baixo do capô.**
- **`css/styles.css`:** `.catalogo-chip-toggle` (+ modificadores `.catalogo-chip-visivel`/`.catalogo-chip-prontaentrega`/`.catalogo-chip-encomenda`, cada um com sua cor) — pílula marcada/desmarcada; `.catalogo-lista-scroll` + `.catalogo-lista-legenda` (`position:sticky;top:0`) — área rolável da lista com a legenda grudada no topo.
- **`js/render-catalogo.js`:** `_catalogoListaLinhaHtml` ganhou as 3 pílulas (cada uma com `event.stopPropagation()` pra não disparar a navegação da linha) + `_catalogoTemEstoqueDisponivel` (calcula o estado "ligado" da pílula de pronta entrega, inclusive pra produto com grade, só pra exibição); `_catalogoListaAlternarVisivel`/`_catalogoListaAlternarProntaEntrega`/`_catalogoListaAlternarEncomenda` (as 3 funções de clique, chamando `Store.updateFicha` e re-renderizando); legenda adicionada em `renderCatalogo`.

### 76. Testes realizados

- **`tests/test-catalogo-lista-chips-render.js`** (novo, 21 verificações): legenda com as 3 cores/rótulos; as 3 pílulas de um produto simples refletindo o estado real e marcando/desmarcando de verdade no Store a cada clique, sem navegar pra dentro do produto; "Pronta entrega" ligando/desligando o estoque; produto com grade (tamanho) mostrando a pílula de pronta entrega desabilitada e não quebrando ao tentar clicar; legenda continuando visível (mesma posição) depois de rolar a lista.
- **Regressão completa** (todos os 80 arquivos de teste, incluindo o novo): 79 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 76. O que rodar

Nenhum SQL novo. Suba os arquivos alterados: `index.html` (versão `?v=76`), `js/render-catalogo.js` e `css/styles.css`.

## 77. Barra lateral com a marca do cliente (logo + nome) em vez da marca FLYNOW

A Mayara mandou um print da barra lateral (logo FLYNOW + "FLYNOW GESTÃO" + "VK SHOES") e pediu: *"aqui eu quero que no lugar da logo da flynow fique a logo do cliente, que ele coloque nas configurações. Onde tem FLYNOW GESTÃO fique o nome do cliente e o onde tem o nome do cliente fique flynow gestão."*

**Feito.** Em Configurações Gerais → Dados da empresa, um campo novo "Logo da empresa na barra lateral" deixa cada empresa enviar sua própria logo (JPG/PNG). A partir daí, a barra lateral do sistema passa a mostrar: a logo do cliente (no lugar da logo da FLYNOW), o nome da empresa em negrito (no lugar de "FLYNOW GESTÃO") e "FLYNOW GESTÃO" como subtítulo pequeno embaixo (no lugar do nome da empresa, que estava ali antes) — exatamente a troca pedida. Sem nenhuma logo cadastrada (o caso de toda empresa hoje, antes desta entrega), a barra lateral continua mostrando a logo da FLYNOW normalmente — só os dois textos já vêm invertidos, porque essa parte não depende de nenhum cadastro novo. A logo da tela de LOGIN (antes de entrar no sistema) não muda — continua sendo sempre a da FLYNOW, porque nesse momento o sistema ainda não sabe qual empresa é.

**Por baixo do capô.**
- **SQL:** `sql/041_logo_sistema.sql` — 2 colunas novas em `companies` (`logo_sistema_url`, `logo_sistema_storage_path`), independentes da logo da vitrine pública (`catalogo_logo_url`, de outra entrega) — um alter de tabela simples, sem view nenhuma envolvida (não tem o risco de coluna no meio da lista que já pegou as entregas #74/#75).
- **`js/store.js`:** `logoSistemaUrl`/`logoSistemaStoragePath` no `estadoPadrao`, no `select()`/mapeamento de `companies` em `_carregarDoSupabase`, no patch de `updateMeta`; `uploadLogoSistema`/`removerLogoSistema` (mesmo bucket `produtos-fotos` já usado pela logo do catálogo e fotos de produto, só que num subcaminho próprio `_logo-sistema/`).
- **`js/render-config.js`:** campo de upload/preview/remover em "Dados da empresa" (`_config_subirLogoSistema`/`_config_removerLogoSistema`).
- **`js/app.js`:** `App.atualizarMarcaSidebar()` — lê `Store.get().meta` e atualiza a logo/título/subtítulo da barra lateral; chamada automaticamente dentro de `App.render()` (então qualquer `App.rerender()` já mantém a marca em dia, sem precisar lembrar de chamar isso em cada lugar que muda nome/logo).
- **`js/auth.js`:** o título da barra lateral já entra com o nome certo assim que o login confirma (antes mesmo do `Store.init()` terminar, usando o nome que já veio junto do login) — a logo em si só troca depois, quando os dados da empresa chegam.
- **`index.html`:** `id="sidebarMarcaTitulo"` adicionado na div que antes era só texto fixo "FLYNOW GESTÃO".

### 77. Testes realizados

- **`tests/test-marca-sidebar-logo-cliente-render.js`** (novo, 14 verificações): sem logo cadastrada, a barra lateral mostra a logo da FLYNOW mas já com os textos invertidos; upload troca a logo na hora (sem precisar recarregar a página); remover volta pra logo padrão; mudar o nome da empresa atualiza o título na hora; a logo da tela de login nunca muda.
- **Regressão completa** (todos os 81 arquivos de teste, incluindo o novo): 80 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 77. O que rodar

Rode `sql/041_logo_sistema.sql` no SQL Editor do Supabase (seguro de rodar mais de uma vez). Depois suba os arquivos alterados: `index.html` (versão `?v=77`), `js/store.js`, `js/render-config.js`, `js/app.js` e `js/auth.js`.

## 78. Card "Frete e retirada" retrátil + parar de rolar a página pro topo a cada clique

Dois ajustes pequenos pedidos pela Mayara, de passagem, depois de ver a tela de verdade:

1. *"quero que o frete tenha a setinha para fechar a janela igual da configuração da vitrine"* — o card "Frete e retirada" (Cadastros → Catálogo) ganhou a mesma setinha retrátil (▸/▾) que o card "Configurações da vitrine" já tinha, e por padrão também começa fechado — menos peso visual pra quem só quer ver a lista de produtos, exatamente a mesma lógica já usada ali.
2. *"toda vida que seleciona um item, ele sobe para inicio da pagina, tem como alterar isso?"* — reportado depois da entrega #76 (pílulas de Visível/Pronta entrega/Sob encomenda direto na lista): marcar/desmarcar uma pílula num produto lá embaixo da lista jogava a tela de volta pro topo. Causa: toda atualização de tela (`App.rerender()`, chamado em centenas de lugares do sistema depois de qualquer gravação) passava pela mesma função que uma navegação de verdade, e essa função sempre rolava a página pro topo. Agora só rola pro topo quando a pessoa realmente troca de tela (outra rota, ou outro produto/registro dentro da mesma rota) — atualizar a mesma tela (marcar uma pílula, salvar um campo, etc.) preserva a posição de rolagem de onde a pessoa estava. Esse comportamento valia pra TODA a aplicação (não só o Catálogo), então o ajuste corrige o mesmo incômodo em qualquer tela que já tivesse esse padrão.

**Por baixo do capô.**
- **`js/render-catalogo.js`:** card "Frete e retirada" ganhou `card-header-colapsavel` + `_catalogoFreteColapsada()`/`toggleCatalogoFreteColapsada()` (mesmo padrão de `_catalogoVitrineColapsada`/`toggleCatalogoVitrineColapsada`, chave própria no localStorage); o botão "+ Novo frete" no cabeçalho ganhou `event.stopPropagation()` pra não abrir/fechar o card ao clicar nele.
- **`js/app.js`:** `App.render()` só chama `window.scrollTo({top:0})` quando a rota OU o parâmetro muda desde a última renderização (comparando com `this.rotaAtual`/`this.paramAtual` antes de sobrescrevê-los) — uma atualização da mesma tela não mexe mais na rolagem.

### 78. Testes realizados

- **`tests/test-app-preservar-rolagem-render.js`** (novo, 5 verificações): rolar a lista do Catálogo e clicar numa pílula preserva a posição de rolagem; navegar de verdade pra outra rota continua voltando ao topo; trocar de produto dentro da mesma rota (parâmetro diferente) também volta ao topo.
- **`tests/test-catalogo-frete-localidade-render.js`** (3 checks novos/ajustados): confirma que o card começa recolhido e que a setinha abre — o resto do teste (cadastro/edição/remoção de frete, vitrine pública) continua passando sem nenhuma outra mudança.
- **Regressão completa** (todos os 82 arquivos de teste, incluindo o novo): 81 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 78. O que rodar

Nenhum SQL novo. Suba os arquivos alterados: `index.html` (versão `?v=78`), `js/render-catalogo.js` e `js/app.js`.

## 79. Marca d'água da logo no cabeçalho da vitrine pública

Pedido da Mayara, com print do cabeçalho rosa da vitrine da VK Shoes: *"quero colocar uma marca dagua nessa parte rosa"*.

Como o pedido era aberto, confirmei dois pontos antes de implementar:
1. **O que a marca d'água mostra?** → a própria logo da empresa (não um texto "FLYNOW GESTÃO").
2. **Como ela aparece?** → um padrão repetido (mosaico) — a logo pequena e translúcida, repetida cobrindo todo o fundo rosa — e não uma logo grande só num canto.

**Feito.** O cabeçalho rosa (fundo com gradiente) da vitrine pública agora mostra, atrás do conteúdo (logo normal, nome da empresa, slogan, busca), um mosaico repetido e bem translúcido da própria logo cadastrada pela empresa em Configurações da vitrine. Quando a empresa ainda não tem logo cadastrada, o cabeçalho continua exatamente como antes — sem nenhum espaço vazio nem imagem quebrada.

**Por baixo do capô.**
- **`catalogo.html`:** nova `<div id="catHeaderMarcaDagua" class="cat-header-marca-dagua">`, inserida como irmã de `.cat-header-bg` (a camada de círculos decorativos já existente), antes de `.cat-header-topo` — mesmo truque de empilhamento: por vir antes no HTML e não ter `z-index`, fica sempre atrás do conteúdo do cabeçalho automaticamente.
- **`css/catalogo-publico.css`:** `.cat-header-marca-dagua` — `position:absolute;inset:0;pointer-events:none` (não interfere em clique nenhum), `display:none` por padrão, `background-repeat:repeat` + `background-size:72px 72px` (o mosaico) e `opacity:.14` (bem translúcida, só textura).
- **`js/catalogo-publico.js`:** `_catAplicarBranding()` — quando `CATALOGO.logoUrl` existe, define `background-image: url(...)` com a mesma logo da empresa e mostra a camada (`display:''`); sem logo cadastrada, mantém escondida.

### 79. Testes realizados

- **`tests/test-catalogo-marca-dagua-render.js`** (novo, 10 verificações): com logo cadastrada, a camada aparece usando a mesma logo da empresa, em mosaico repetido, translúcida e sem interceptar cliques; sem logo cadastrada, a camada fica escondida e sem background quebrado; sem regressão na logo normal do cabeçalho nem na camada de círculos decorativos já existente.
- **Regressão completa** (todos os 83 arquivos de teste, incluindo o novo): 82 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 79. O que rodar

Nenhum SQL novo (reaproveita a logo da vitrine já existente, `catalogo_logo_url`). Suba os arquivos alterados: `catalogo.html` (CSS `?v=9`, JS `?v=11`), `css/catalogo-publico.css` e `js/catalogo-publico.js`.

## 80. Logo do cabeçalho maior, redonda e sem a borda branca

Pedido da Mayara, depois de ver a vitrine de verdade da VK Shoes com a logo publicada: *"a logo ficou pequena, com essa borda feia branca, quero que fique maior, maior resolução, e que fique redonda"*.

**Feito.**
- A logo do cabeçalho da vitrine pública ficou **maior** (128px → 168px no computador, 88px → 120px no celular) — ocupa mais espaço do fundo rosa.
- Ficou **redonda** (antes era um quadrado com cantos arredondados).
- O anel branco grosso e opaco em volta (3px, quase sólido) — que ficava feio em cima de logos escuras/pretas, tipo a da VK Shoes — virou uma borda bem mais fina e discreta (1px, bem translúcida), só uma separação sutil do fundo.
- A prévia de encaixe da logo em Cadastros → Catálogo → Configurações da vitrine também passou a ser redonda, pra bater com o formato real que aparece na vitrine.

Sobre **"maior resolução"**: isso não é algo que a tela resolva sozinha — a imagem da logo é enviada pro sistema exatamente do jeito que foi mandada, sem nenhuma compressão ou redução no caminho (`Store.uploadLogoEmpresa`, em `js/store.js`). Aumentar a moldura na tela deixa mais visível a nitidez (ou falta dela) do arquivo original. Pra ficar afiada nesse tamanho maior, o ideal é reenviar a logo em Configurações da vitrine com um arquivo de boa resolução (por exemplo, pelo menos 400×400px, de preferência em PNG com fundo transparente ou já recortada em círculo/quadrado).

**Por baixo do capô.**
- **`css/catalogo-publico.css`:** `.cat-logo` — `width`/`height` de 128px para 168px, `border-radius:22px` → `50%`, `border` de `3px solid rgba(255,255,255,.85)` para `1px solid rgba(255,255,255,.35)`; versão mobile (`@media max-width:600px`) de 88px para 120px.
- **`css/styles.css`:** `.catalogo-logo-encaixe-preview` (prévia no admin) também ganhou `border-radius:50%`, pra bater com o formato novo da vitrine.

### 80. Testes realizados

- **`tests/test-catalogo-logo-redonda-maior-render.js`** (novo, 6 verificações): a logo do cabeçalho na vitrine pública ficou maior que antes, com `border-radius:50%` e borda bem mais fina; a prévia de encaixe no admin também ficou redonda.
- **Regressão completa** (todos os 84 arquivos de teste, incluindo o novo): 83 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 80. O que rodar

Nenhum SQL novo. Suba os arquivos alterados: `index.html` (versão `?v=79`), `catalogo.html` (CSS `?v=10`), `css/catalogo-publico.css` e `css/styles.css`.

## 81. Botão "Remover valor manual" em Planejado x Realizado (corrige o aviso preso de "contagem em dobro")

Pedido da Mayara, com print de Planejado x Realizado mostrando 3 categorias com valor manual E Custo Fixo somados (ex: R$ 40,00 manual + R$ 40,00 de custo fixo = R$ 80,00) e o aviso vermelho *"⚠️ confira se não é contagem em dobro"*: *"como retirar esse erro e tirar o duplicado?"*

O aviso em si já existia desde a Fase 4/parte 42 — ele aparece de propósito sempre que uma categoria tem AO MESMO TEMPO um valor manual definido aqui E um Custo Fixo vinculado, porque os dois são somados (às vezes isso é intencional — um custo fixo normal mais uma previsão extra pontual —, mas no caso da Mayara os números batiam exatos com o Custo Fixo, ou seja, era de fato o mesmo valor contado duas vezes).

**O problema**: antes desta entrega, a única forma de tentar corrigir isso pela tela era editar o valor manual e colocar 0 — mas isso **não bastava**: um valor manual "0 definido" continua contando como "existe um valor manual" por baixo do capô, então o aviso nunca sumia, mesmo depois de corrigido. Não existia nenhum jeito de *remover* o valor manual por completo pela tela.

**Feito.** O formulário de "Definir valor planejado" (ícone ✏️, em cada linha da tabela) ganhou um botão **"Remover valor manual"** — só aparece quando a categoria já tem um valor manual definido. Ele apaga o registro manual por completo (não só zera), e a categoria volta a usar só o que já vem automático de Custo Fixo/compras no cartão. Sem valor manual nenhum, o aviso de contagem em dobro não tem mais motivo pra aparecer — e some de verdade.

**O que fazer agora, pra cada uma das categorias do print** (depois de subir esta entrega): abra Planejado x Realizado → clique no ✏️ da categoria → clique em "Remover valor manual" → confirme. O Planejado dela passa a mostrar só o valor do Custo Fixo (sem dobrar), e o aviso desaparece.

**Por baixo do capô.**
- **`js/store.js`:** novo método `Store.removerPlanejado(categoriaId, mes, ano)` — remove o registro de `planejado` (estado local + `delete` no Supabase), em vez de só zerar `valorEstimado`.
- **`js/render-planejado.js`:** botão "Remover valor manual" dentro de `abrirFormPlanejado` (só quando já existe um valor manual pra aquela categoria/mês) + nova função `removerPlanejadoManual(categoriaId)` (confirmação → `Store.removerPlanejado` → fecha o modal → atualiza a tela).

### 81. Testes realizados

- **`tests/test-custosfixos-planejado-categoria-render.js`** (6 novas verificações, arquivo já existente): o botão "Remover valor manual" aparece só quando há valor manual definido; clicar nele remove o registro por completo (`Store.getPlanejado` volta a dar `null`); o total da categoria volta a ser só o automático do Custo Fixo, sem dobrar; o aviso de contagem em dobro some; reabrindo o formulário sem nenhum valor manual, o botão não aparece mais.
- **Regressão completa** (todos os 84 arquivos de teste): 83 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 81. O que rodar

Nenhum SQL novo. Suba os arquivos alterados: `index.html` (versão `?v=80`), `js/store.js` e `js/render-planejado.js`.

## 82. Logo própria também maior e redonda na barra lateral do sistema

Pedido da Mayara, com print da barra lateral mostrando a logo da VK Shoes pequena e quadrada: *"essa parte da foto ainda não deu certo"* — a entrega #80 tinha deixado a logo redonda/maior só na vitrine pública (o fundo rosa do catálogo); a logo própria da barra lateral do SISTEMA (entrega #77, upload separado em Configurações Gerais → Dados da empresa) continuava com a moldura pequena e quadrada de antes.

**Feito.** Quando a empresa tem uma logo própria cadastrada (a mesma logo que aparece no lugar de "FLYNOW GESTÃO" na barra lateral), a moldura dela agora fica maior e redonda, igual já tinha ficado na vitrine. **Sem** logo própria cadastrada — ou seja, enquanto a barra lateral mostra o logotipo padrão da FLYNOW (que é um logotipo largo/retangular, não um ícone) — a moldura continua retangular, do jeito de sempre: forçar ela num círculo cortaria o logotipo da FLYNOW de um jeito feio. A troca é automática, conforme a empresa tem ou não uma logo própria cadastrada.

**Por baixo do capô.**
- **`index.html`:** a `div.logo-chip` da barra lateral ganhou `id="sidebarLogoChip"` (pra poder ser controlada por classe via JS); removida a altura fixa (`style="height:22px"`) que vinha direto na tag `<img>`, agora só controlada pelo CSS.
- **`css/styles.css`:** nova classe `.logo-chip-personalizada` — `width:40px;height:40px;border-radius:50%;overflow:hidden` no chip, `object-fit:cover` na imagem — só aplicada quando há logo própria.
- **`js/app.js`:** `App.atualizarMarcaSidebar()` passou a ligar/desligar `.logo-chip-personalizada` em `#sidebarLogoChip`, conforme `meta.logoSistemaUrl` existe ou não (mesma função que já trocava a logo/título/subtítulo, chamada automaticamente dentro de `App.render()`).

### 82. Testes realizados

- **`tests/test-marca-sidebar-logo-cliente-render.js`** (3 novas verificações no arquivo já existente): sem logo própria, a moldura não fica redonda; com logo própria cadastrada, fica maior e redonda; removendo a logo, volta a ser retangular.
- **Regressão completa** (todos os 84 arquivos de teste): 83 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 82. O que rodar

Nenhum SQL novo. Suba os arquivos alterados: `index.html` (versão `?v=81`), `css/styles.css` e `js/app.js`.

## 83. "Arquivar produto" (Produtos + Catálogo) — e uma ferramenta que já existia pra resolver a transição de cores

Duas conversas da Mayara, encadeadas:

1. *"Lembra que pedi para incluir cores nos produtos para deixar um unico produto e opções de cor? agora eu preciso excluir alguns produtos que são o mesmo mas que sp muda a cor que ja estavam cadastrado. Eu tava tentando apagar para cadastrar um novo mas como ja teve venda dele, ele não deixa. qual sua alternativa para essa transição?"*
2. *"quero um item de arquivar produto, pois assim não fica varios itens nos produtos e catalago. quero que fique separado com uma setinha para mostar ou não dentro da aba produtos."*

**Antes de tudo — sobre a pergunta 1 (a transição de cores): existe uma ferramenta pronta pra isso, melhor que arquivar.** Ao montar esta entrega eu reencontrei a tela **"Juntar em cores"** (já tinha sido construída antes e tem um link discreto dentro da tela de Catálogo de cada produto: *"Já tem produtos cadastrados em separado por cor? Use a ferramenta de juntar automaticamente..."*). Ela foi feita exatamente pro seu caso: você escolhe o produto "principal" (o que vai ficar com as opções de cor) e escolhe os produtos "secundários" (as versões antigas separadas por cor, tipo "SAPATO 01 BRANCO" e "SAPATO 01 PRETO") — a ferramenta:

- Transforma cada secundário numa opção de cor dentro do principal (com o mesmo grid de tamanho/estoque que ele já tinha).
- **Transfere o histórico** — todas as vendas e movimentos de estoque que apontavam pro produto antigo passam a apontar pro produto novo (já com a cor/tamanho certos). Nada se perde nos relatórios.
- E só então **apaga os produtos antigos de verdade** — sem bloqueio, porque nesse momento o histórico já foi todo transferido pro produto novo.

Resultado: zero produto "sobrando", histórico intacto, sem precisar arquivar nada manualmente. Pra usar: abra qualquer um dos produtos de cor separada → aba Catálogo → o link "Juntar em cores" no topo da tela.

**Agora, a pergunta 2: "Arquivar produto".** Isso continua útil pro outro caso — um produto que você quer parar de vender e não vai ser substituído/fundido em nada (só descontinuado). Pra esse caso, **feito**:

- Cada produto ativo, na lista de Produtos, ganhou um botão **"Arquivar"** (📦) — ao lado do de excluir. Diferente de excluir, arquivar nunca é bloqueado, mesmo num produto que já teve venda — porque arquivar não apaga nada, só tira o produto da frente.
- O produto arquivado some da lista ativa de Produtos e some também da lista de Cadastros → Catálogo (incluindo da ferramenta "Juntar em cores", acima) — e automaticamente desliga a visibilidade dele na vitrine pública.
- Ele vai para uma seção separada, **"Produtos arquivados"**, com uma setinha (▸/▾) pra mostrar ou escolher não mostrar — começa recolhida, do jeito que você pediu.
- Dentro dela, cada produto arquivado tem um botão **"Desarquivar"** (📤), que devolve ele pra lista ativa (mas não liga a visibilidade na vitrine de volta automaticamente — se quiser mostrar de novo no catálogo, é preciso religar manualmente).
- Dá pra arquivar vários de uma vez: selecione os produtos (checkbox) e use "Arquivar selecionados", na mesma barra que já tinha "Excluir selecionados".
- A tela de detalhe do produto também mostra um badge "Arquivado" e troca o botão "Arquivar produto" por "Desarquivar produto".
- Nada é realmente apagado: histórico de vendas, relatórios, Dashboard e Análise continuam intactos pra um produto arquivado — só some do dia a dia de Produtos e Catálogo.

**Por baixo do capô.**
- **`sql/042_ficha_arquivada.sql`:** `alter table fichas_tecnicas add column arquivado boolean not null default false`.
- **`js/store.js`:** `arquivado` mapeado em `_carregarDoSupabase`/`addFicha`/`updateFicha`; novos métodos `Store.arquivarFicha(id)` (seta `arquivado=true` e, se estava visível no catálogo, desliga `visivelCatalogo`) e `Store.desarquivarFicha(id)` (seta `arquivado=false`, sem tocar em `visivelCatalogo`).
- **`js/render-fichas.js`:** `renderListaFichas` passa a filtrar `!f.arquivado`; novo botão "Arquivar" em cada linha e "Arquivar selecionados" na barra de seleção; nova seção colapsável `renderListaFichasArquivadas` (estado salvo em `localStorage`, chave `flynow_fichas_arquivadas_colapsada`); badge e botão trocado em `renderFichaDetalhe`.
- **`js/render-catalogo.js`:** a lista de produtos em Cadastros → Catálogo (`renderCatalogo`) e o seletor de produtos da ferramenta "Juntar em cores" (`renderCatalogoMesclarCores`) também passaram a filtrar produtos arquivados.
- Escopo desta entrega: só Produtos e Catálogo (do jeito que você pediu). Vendas, Combos, Precificação, Simulador, Lista de Compras, Controle de Estoque, Relatórios, Análise e Dashboard continuam mostrando produtos arquivados normalmente quando aparecem em registros do passado (histórico) — se quiser que algum desses também esconda produtos arquivados em telas de cadastro novo, me avisa que a gente estende.

### 83. Testes realizados

- **`tests/test-ficha-arquivar-produto-render.js`** (novo, 21 verificações): botão "Arquivar" em cada linha ativa; arquivar funciona mesmo num produto já vendido (nunca bloqueia); some da lista ativa e aparece na seção separada recolhida, com contador; a setinha abre a seção; arquivar desliga `visivelCatalogo` e some do Catálogo admin; desarquivar devolve pra lista ativa; arquivar em massa via seleção; badge e botão trocado na tela de detalhe; nada é apagado de verdade (histórico de vendas intacto).
- **Regressão completa** (todos os 84 arquivos de teste, incluindo o novo): 83 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 83. O que rodar

1. Rode `sql/042_ficha_arquivada.sql` no Supabase (SQL Editor).
2. Suba os arquivos alterados: `index.html` (versão `?v=82`), `js/store.js`, `js/render-fichas.js` e `js/render-catalogo.js`.

## 84. Campo de busca + filtro por categoria na aba Catálogo

Pedido da Mayara, com print da lista de Catálogo cheia de produtos (53 no caso, precisando rolar a tela toda pra achar um): *"QUERO UM CAMPUS DE PESQUISA E DE FILTRO POR CATEGORIA DENTRO DA ABA CATALAGO"*.

A lista de Produtos (Fichas Técnicas) já tinha um campo de busca — mas Cadastros → Catálogo (a tela que lista os mesmos produtos pra gerenciar visibilidade/pronta entrega/encomenda na vitrine) ainda não tinha nenhum jeito de filtrar.

**Feito.** A tela de Catálogo ganhou, bem acima da lista de produtos:
- Um campo de **busca por nome** (mesmo comportamento de Produtos: ignora acento e maiúscula/minúscula).
- Um **select de categoria** — lista só as categorias que de fato têm produto no catálogo (ordenado, sem repetir), com "Todas as categorias" como opção inicial.
- Os dois filtros se combinam (busca "nike" + categoria "Sapatos" mostra só os Nikes daquela categoria).
- Sem nenhum resultado, aparece "Nenhum produto encontrado...". Limpar a busca ou voltar pra "Todas as categorias" devolve a lista inteira.
- Clicar numa das pílulas (Visível/Pronta entrega/Sob encomenda) direto na lista **não reseta mais** o filtro nem apaga o que foi digitado — antes, clicar numa pílula recarregava a tela inteira (`App.rerender()`), o que voltaria o filtro do zero a cada clique; agora só a lista de produtos é redesenhada.

**Por baixo do capô.**
- **`js/render-catalogo.js`:** `window._catalogoBusca`/`window._catalogoFiltroCategoria` (reiniciados ao abrir a tela, mesmo padrão de `window._buscaProdutos` em Fichas Técnicas); a lista de produtos foi isolada numa função própria, `renderCatalogoListaProdutos()`, que redesenha só o container `#catalogoListaProdutosContainer` (sem recarregar a tela toda, pra não perder foco do campo de busca nem recolher os cards de Configurações da vitrine/Frete); `_catalogoOpcoesFiltroCategoriaHtml()` monta o select a partir das categorias realmente presentes entre os produtos; as 3 funções de pílula (`_catalogoListaAlternarVisivel`/`ProntaEntrega`/`Encomenda`) passaram a chamar `renderCatalogoListaProdutos()` em vez de `App.rerender()`.

### 84. Testes realizados

- **`tests/test-catalogo-busca-filtro-categoria-render.js`** (novo, 16 verificações): campo de busca e select de categoria aparecem; select lista só as categorias presentes, ordenadas, sem repetir; busca por nome (maiúscula/acento) filtra; filtro por categoria filtra; busca + categoria juntos (E); "Nenhum produto encontrado" quando não bate nada; limpar os filtros devolve a lista cheia; produto arquivado nunca aparece; clicar numa pílula não reseta o filtro ativo nem o texto digitado.
- **Regressão completa** (todos os 85 arquivos de teste, incluindo o novo): 84 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 84. O que rodar

Nenhum SQL novo. Suba os arquivos alterados: `index.html` (versão `?v=83`) e `js/render-catalogo.js`.

## 85. Nova aba "Vendas" (orçamento com vários produtos → PDF → vira venda de verdade com 1 clique)

Pedido da Mayara, com print da aba Entradas (hoje só dá pra lançar venda de 1 item por vez): *"Claude, dentro do fluxo de caixa quero incluir uma aba vendas, porque tipo: se um cliente vem me comprar varios itens, eu abro tipo a venda, escolho varios produtos (fica tipo um orçamento, nome da empresa, nome do cliente e seu dados, os itens, quantidade + preço de cada um e preço total, e dai eu consiga imprimir um documento (orçamento para enviar para o cliente, com data de validade, data de entregar, valor do frete). entendeu, antes de fazer me mandar o que você entendeu e sugerir"*.

Antes de construir, te mandei o que entendi e 3 perguntas (via as opções que te mostrei) — você escolheu: **aprovar vira venda de verdade com 1 clique**, **cliente vem do cadastro de Clientes** e **com status (Rascunho/Enviado/Aprovado/Recusado/Expirado)**. É exatamente isso que foi construído.

**Feito.** Nova aba **"Vendas"** dentro de "Fluxo de Caixa" (ao lado de Entradas/Saídas):

- **"+ Novo orçamento"** pede o cliente (do seu cadastro de Clientes — obrigatório), data de validade, data de entrega prevista, frete e observações. Nasce numerado (nº 1, 2, 3...) e com status **Rascunho**.
- Dentro do orçamento, **"+ Adicionar produto"** escolhe qualquer produto do seu catálogo (com cor/tamanho quando o produto tiver variação), quantidade e preço unitário — dá pra adicionar quantos quiser, editar quantidade ou remover um item direto na tabela, sem reabrir modal. O **total é sempre recalculado automaticamente** (soma dos itens + frete).
- **Status** com os botões certos pra cada momento: Rascunho → **"Marcar como enviado"** → Enviado → **"Aprovar"** ou **"Marcar como recusado"**. Enviado/Recusado podem **voltar pra Rascunho** se precisar editar de novo. Um orçamento com data de validade vencida (e ainda não aprovado) ganha automaticamente um aviso visual de **"Vencido"** — não é um status novo gravado no banco, é calculado toda vez que a tela abre comparando com a data de hoje.
- **Imprimir/gerar o PDF** pra enviar ao cliente — mesmo visual de "De/Para", itens com quantidade e preço, frete e total, validade e entrega prevista, exatamente como você pediu. Nunca mostra custo ou lucro (só o que o cliente precisa ver).
- **Aprovar vira venda de verdade na hora** (1 clique, como você escolheu): gera automaticamente uma Venda com todos os itens do orçamento, desconta o estoque de cada produto (inclusive por cor/tamanho) e gera a Entrada financeira correspondente — o mesmo motor que a aba Vendas já usava pra venda de 1 item, só que agora alimentado pelos vários itens do orçamento. **Aprovado é definitivo**: depois disso o orçamento não pode mais ser editado, excluído, ou aprovado de novo — ele passa a só mostrar um aviso de que já virou a venda nº X.
- **Lista de orçamentos** com busca (por cliente) e filtro por status.
- Produto usado em algum orçamento (de qualquer status) não pode ser excluído — mesma lógica que já existia pra produto vendido/em combo — mas pode ser **arquivado** normalmente (ver entrega #83) se não for mais vender.

**Por baixo do capô.**
- **`sql/043_orcamentos.sql`:** novas tabelas `orcamentos` e `orcamentos_itens` (RLS por empresa, mesma política das demais tabelas) e `vendas.frete` (novo campo, `numeric not null default 0`). `orcamentos_itens.ficha_id` é `on delete restrict` — propositalmente, pra nenhum produto referenciado num orçamento poder ser excluído direto no banco, do mesmo jeito que `combos_itens` (entrega anterior).
- **`js/store.js`:** `orcamentos` carregado em `_carregarDoSupabase`; `removeFicha` ganhou um 3º bloqueio (além de "já vendido" e "em combo"): produto usado em orçamento; `removeCliente` desvincula (não bloqueia) o cliente de orçamentos antigos; `addVenda` ganhou suporte a `frete`; novos métodos `addOrcamento`, `updateOrcamento`, `removeOrcamento`, `marcarOrcamentoEnviado`, `marcarOrcamentoRecusado`, `voltarOrcamentoParaRascunho` e `aprovarOrcamento` (esse último chama `Store.addVenda` por dentro — não duplica a lógica de estoque/caixa que já existia).
- **`js/app.js`:** nova rota `orcamentos` dentro do grupo "Fluxo de Caixa"; não aparece no menu do Atendente de caixa (mesma restrição de acesso de Vendas).
- **`js/render-orcamentos.js`** (novo arquivo): tela de lista, criação, detalhe (itens, edição, status) e aprovação.
- **`js/export-pdf.js`:** novo `gerarPDFOrcamento`, no mesmo molde visual do PDF de combos que você já conhece.

### 85. Testes realizados

- **`tests/test-orcamentos-vendas-render.js`** (novo, 48 verificações): aba no menu; criação exige cliente; adicionar produto simples e com cor/tamanho (com validação); editar/remover item na tabela; fluxo completo de status (rascunho → enviado → recusado → voltar rascunho → enviado → aprovado); aprovação gera venda de verdade com os itens certos, desconta estoque (inclusive por tamanho/cor) e gera Entrada com o frete somado no total; orçamento aprovado trava edição/exclusão/reaprovação (tela e Store); produto usado em orçamento não pode ser excluído mas pode ser arquivado; conteúdo do PDF (cliente, itens, cor, frete, total, sem custo/lucro, nome do arquivo); busca e filtro por status na lista.
- Dois testes antigos (`test-personalizar-menu-render.js` e `test-ajuste9-lista6-render.js`) tiveram um pequeno ajuste de contagem, porque passaram a existir 3 itens dentro do grupo "Fluxo de Caixa" em vez de 2 — nada no comportamento deles mudou, só a expectativa de quantidade.
- **Regressão completa** (todos os 86 arquivos de teste, incluindo o novo): 85 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 85. O que rodar

1. Rode `sql/043_orcamentos.sql` no Supabase (SQL Editor).
2. Suba os arquivos alterados: `index.html` (versão `?v=84`), `js/store.js`, `js/app.js`, `js/export-pdf.js` e o novo `js/render-orcamentos.js`.

## 86. Endereço completo no cadastro de Clientes (aparece no orçamento/PDF)

Pedido da Mayara, na sequência direta da entrega #85: *"quero que no cadastro do cliente eu cadastre o endereço completo, para que possa aparecer no orçamento quando fizer"*.

**Feito.** O formulário de cliente (Cadastros → Clientes) ganhou uma seção nova, **"Endereço (opcional)"**, com Rua/Logradouro, Número, Complemento, Bairro, Cidade, Estado (UF) e CEP — todos opcionais, já que nem todo cliente precisa de endereço completo e nenhum cliente antigo tinha isso cadastrado.

- O Estado é salvo sempre em maiúscula, não importa como você digitar.
- O endereço aparece formatado (ex: *"Rua das Flores, 123 - Apto 4B, Aldeota, Fortaleza - CE, CEP 60150-160"*) em dois lugares: na **tela de detalhe do orçamento** (abaixo do nome/telefone do cliente) e no **PDF do orçamento** (nova linha "Endereço", quebrando em 2 linhas se for longo, pra nunca vazar da página).
- Se o cliente não tiver nenhum campo de endereço preenchido, a linha simplesmente não aparece em nenhum dos dois lugares — sem espaço vazio ou "não informado" poluindo a tela/PDF.
- Cliente com endereço parcial (por exemplo, só cidade e estado, sem rua) mostra só o que tem, sem vírgula ou hífen sobrando.

**Por baixo do capô.**
- **`sql/044_clientes_endereco.sql`:** 7 colunas novas em `clientes` (`endereco_cep`, `endereco_rua`, `endereco_numero`, `endereco_complemento`, `endereco_bairro`, `endereco_cidade`, `endereco_estado`), todas opcionais.
- **`js/utils.js`:** nova função `formatarEnderecoCliente(cliente)` — monta a linha de endereço só com os campos que existirem, e devolve string vazia se não tiver nenhum (reaproveitada nos dois lugares que mostram endereço, pra nunca ficar fora de sincronia).
- **`js/store.js`:** os 7 campos novos mapeados em `_carregarDoSupabase`, `addCliente` e `updateCliente`.
- **`js/render-clientes.js`:** novos campos no formulário de cliente (`abrirFormCliente`/`salvarCliente`).
- **`js/render-orcamentos.js`:** linha de endereço (📍) na tela de detalhe do orçamento, logo abaixo do cliente.
- **`js/export-pdf.js`:** nova linha "Endereço" no PDF do orçamento (`gerarPDFOrcamento`), com quebra automática de linha pra endereços longos.

### 86. Testes realizados

- **`tests/test-cliente-endereco-render.js`** (novo, 27 verificações): campos novos aparecem no formulário; criar cliente com endereço completo persiste tudo certo (Store e payload do banco, com Estado sempre em maiúscula); editar um cliente antigo sem endereço não quebra e aceita endereço parcial; endereço aparece formatado na tela do orçamento e no PDF; cliente sem nenhum campo de endereço não mostra linha nenhuma; `formatarEnderecoCliente` nunca quebra com cliente nulo ou campos faltando.
- **Regressão completa** (todos os 87 arquivos de teste, incluindo o novo): 86 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 86. O que rodar

1. Rode `sql/044_clientes_endereco.sql` no Supabase (SQL Editor).
2. Suba os arquivos alterados: `index.html` (versão `?v=85`), `js/utils.js`, `js/store.js`, `js/render-clientes.js`, `js/render-orcamentos.js` e `js/export-pdf.js`.

## 87. Redesign do PDF de orçamento — logo da sua empresa (não mais a da FLYNOW), campos em células, CNPJ/endereço/vendedor

Pedido da Mayara, com 2 prints (o PDF atual + um modelo de inspiração de outra empresa):

1. *"não quero a logo da flynow, tem que vim a logo da empresa (no caso ai do demetrio)"*
2. *"quero mais limpo, quero que os campus fiquem mais destacados, em celulas, que venha com os dados da empresa (nome, CNPJ, endereço, vendedor (usuario)). esses dados podem ficar nas configurações nos dados da empresa."*
3. *"coloquei um modelo para se inspirar, não precisa ter foto(ou pode ser opcional)"*

**Feito — os 3 pontos.**

1. **Logo própria, nunca mais a da FLYNOW.** O PDF de orçamento agora usa a **logo da sua empresa** (a mesma que você já cadastra em Configurações → Dados da empresa → "Logo da empresa na barra lateral", desde a entrega #79) no cabeçalho. Sem logo cadastrada, o cabeçalho mostra só o nome da empresa em texto — em nenhuma hipótese volta a aparecer a logo da FLYNOW nesse documento, já que ele vai direto pro cliente final do seu cliente (ex: o cliente da Demétrio), que nem sabe o que é FLYNOW.
2. **Layout mais limpo, em células.** O documento inteiro foi redesenhado: sem a faixa roxa que tinha antes, cabeçalho com o nome/logo/CNPJ/endereço da empresa à esquerda e uma caixinha com "Orçamento nº / Criado em / Válido até" à direita, um bloco de células bordadas pro Cliente/Vendedor/Telefone/Entrega prevista/Endereço do cliente, tabela de itens com cabeçalho destacado e linhas zebradas, e o total final numa caixinha destacada.
3. **Dados da empresa, vindo das Configurações.** Nome da empresa (já existia), **CNPJ** e **endereço completo** agora têm campos próprios em Configurações → Dados da empresa (todos opcionais) — e aparecem automaticamente no cabeçalho do PDF quando preenchidos. O **vendedor** é o usuário que estava logado quando criou o orçamento, mostrado automaticamente (sem precisar digitar nada).
4. **Fotos:** como você mesma disse, não são obrigatórias — por enquanto o PDF não mostra foto de produto (só o código, quando o produto tiver um cadastrado, e o nome) pra manter o documento leve e rápido de gerar. Se quiser foto dos produtos no PDF futuramente, é só pedir que a gente adiciona.

**Por baixo do capô.**
- **`sql/045_empresa_cnpj_endereco.sql`:** 8 colunas novas em `companies` (`cnpj` + o mesmo endereço estruturado de 7 campos que já existe em `clientes`, ver entrega #86), todas opcionais.
- **`js/store.js`:** os 8 campos novos mapeados em `_carregarDoSupabase`/`updateMeta`.
- **`js/render-config.js`:** novos campos de CNPJ e endereço na seção "Dados da empresa".
- **`js/export-pdf.js`:** `gerarPDFOrcamento` virou `async` (precisa baixar a imagem da logo antes de desenhar o PDF) e foi reescrita quase inteira — novo helper `_pdfCarregarLogoEmpresa` (baixa a logo cadastrada e converte pro formato que o jsPDF entende, nunca cai de volta pra logo da FLYNOW em caso de erro) e `_pdfLinhaCelulas` (desenha uma linha de células bordadas com rótulo + valor, reaproveitado em todo o cabeçalho e no bloco do cliente). A tabela de itens ganhou a coluna **Código** (usa o campo "Código" que a ficha técnica já tinha). Nome do arquivo baixado também mudou — agora usa o nome da sua empresa em vez de "flynow" fixo.
- **`js/render-orcamentos.js`:** a tela de detalhe do orçamento também passou a mostrar o **Vendedor**, ao lado da data de emissão.
- Nenhuma mudança no PDF de combos (`gerarPDFCombo`) ou no relatório de produto (`gerarPDFRelatorio`) — são documentos de uso interno, escopo desta entrega foi só o PDF que vai pro cliente final.

### 87. Testes realizados

- **`tests/test-orcamento-pdf-empresa-render.js`** (novo, 27 verificações): campos novos em Configurações (CNPJ/endereço) persistem certo (Store + payload do banco); PDF sem nada cadastrado não desenha nenhuma imagem e nunca menciona "FLYNOW"; com logo/CNPJ/endereço cadastrados, o PDF desenha a imagem e mostra tudo certo (CNPJ, endereço, vendedor, cliente, código do produto, quantidade, total, observações) — e continua nunca mencionando "FLYNOW"; nome do arquivo usa o nome da empresa; orçamento antigo com vendedor que não existe mais não quebra o PDF.
- Dois testes antigos (`tests/test-orcamentos-vendas-render.js`, `tests/test-cliente-endereco-render.js`) tiveram pequenos ajustes de expectativa (nome do arquivo do PDF mudou de "...-flynow.pdf" pra usar o nome da empresa; o rótulo "Endereço" no PDF agora vai em maiúsculas) — nada no comportamento deles quebrou, só a forma como o PDF novo mostra essas coisas.
- **Regressão completa** (todos os 88 arquivos de teste, incluindo o novo): 87 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 87. O que rodar

1. Rode `sql/045_empresa_cnpj_endereco.sql` no Supabase (SQL Editor).
2. Suba os arquivos alterados: `index.html` (versão `?v=86`), `js/store.js`, `js/render-config.js`, `js/render-orcamentos.js` e `js/export-pdf.js`.
3. Se ainda não tiver cadastrado, vá em Configurações → Dados da empresa e preencha a **logo** (já existia), o **CNPJ** e o **endereço** — eles só aparecem no PDF depois de cadastrados.

## 88. Entrada completa ao aprovar orçamento (cliente + categoria) + excluir/editar/arquivar orçamento já aprovado

Pedido da Mayara, com 1 print (uma "Editar entrada" gerada automaticamente mostrando "Categoria: Sem categoria" e "Cliente: Sem cliente identificado"):

*"a venda vai para entrada mas vai incompleta, eu quero que já va com todas essas informações, para eu não ter que preencher de novo. e tambem a opção de excluir os orçamento mesmo que ja aprovado, ou editar e aqruivar"*

**Feito — os 2 pedidos.**

1. **Entrada gerada automaticamente agora sai completa.** Ao aprovar um orçamento (ou marcar uma venda fiado como recebida), a Entrada financeira gerada sozinha já vem com o **cliente** vinculado de verdade (não só o nome em texto — aparece certinho na tela de Entradas e conta no "Valor faturado" dele em Clientes/Dashboard) e, novo nesta entrega, a tela de aprovação ganhou um campo de **Categoria** pra você escolher na hora — a Entrada já nasce categorizada, sem precisar editar depois.
2. **Orçamento já aprovado: editar, excluir e arquivar.** Agora, mesmo depois de aprovado (já virou venda de verdade), você pode: editar os dados do cabeçalho (cliente, datas, frete, observações) a qualquer momento; **excluir** o orçamento inteiro — isso remove só o documento/proposta, a venda já gerada (estoque descontado, Entrada lançada) continua intacta em Vendas/Entradas, exatamente como estava; e **arquivar** (novo botão, mesmo princípio de "Arquivar produto") pra tirar da lista principal sem apagar nada, com uma seção própria "Orçamentos arquivados" (recolhida por padrão) pra achar de novo quando precisar. Os **itens** do orçamento continuam travados depois de aprovado — a venda já foi gerada com aquela composição exata (estoque e Entrada já lançados), então editar os itens aqui desincronizaria tudo.

**Por baixo do capô.**
- **`sql/046_orcamento_arquivado.sql`:** 1 coluna nova em `orcamentos` (`arquivado`, booleano, padrão `false`).
- **`js/store.js`:**
  - `addVenda`/`marcarVendaRecebida`: a Entrada gerada automaticamente passou a levar `clienteId` (antes só `clienteNome`) — conferido que isso não duplica nada em `Calc.faturamentoPorCliente`/`Calc.topClientesPeriodo` (cada Entrada ainda conta uma única vez).
  - `aprovarOrcamento`: passou a aceitar e repassar `categoriaId` pra Entrada gerada.
  - `updateOrcamento`: só bloqueia mais quando `dados.itens` é passado (edição dos itens) e o orçamento já está aprovado — o resto do cabeçalho (cliente, datas, frete, observações) pode ser editado a qualquer momento, em qualquer status.
  - `removeOrcamento`: não bloqueia mais exclusão de orçamento aprovado — exclui só o documento, nunca toca na venda/Entrada já geradas (elas não guardam referência de volta pro orçamento).
  - `arquivarOrcamento`/`desarquivarOrcamento` (novos): mesmo princípio de `arquivarFicha`/`desarquivarFicha` (entrega #83) — funcionam em qualquer status, nunca apagam nada.
- **`js/render-orcamentos.js`:** campo "Categoria" no modal de aprovação (`abrirAprovarOrcamento`); botões de editar/excluir/arquivar visíveis mesmo com o orçamento aprovado (só os controles de editar/remover item continuam escondidos); nova seção "Orçamentos arquivados" na lista (recolhida por padrão, localStorage) e botão de arquivar/desarquivar na tela de detalhe e na lista.

### 88. Testes realizados

- **`tests/test-orcamentos-vendas-render.js`** (ampliado): a Entrada gerada na aprovação agora é conferida com `clienteId` e `categoriaId` certos; os botões de editar/excluir/arquivar aparecem mesmo com o orçamento aprovado; editar o cabeçalho (observações) funciona depois de aprovado, mas editar os itens continua bloqueado; excluir e arquivar/desarquivar um orçamento já aprovado funcionam e não afetam a venda/Entrada já geradas; o teste do bloqueio de excluir produto usado num orçamento (seção 8) foi ajustado para usar outro produto de fixture, já que a Bolsa passou a ser reaproveitada nos novos testes de exclusão/arquivamento.
- **`tests/test-store-mock.js`** (3 verificações ajustadas): como a Entrada de uma venda agora sempre guarda o `clienteId` direto (não só via `vendaId`), ela continua "lembrando" do cliente mesmo se a venda de origem for excluída depois — os 3 testes que checavam os valores exatos de faturamento/ranking por cliente foram atualizados pra somar esse valor que antes se perdia (comportamento antigo), e não mais duplicado pela mesma Entrada contada duas vezes (continua contando uma única vez).
- **Regressão completa** (todos os 88 arquivos de teste): 87 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 88. O que rodar

1. Rode `sql/046_orcamento_arquivado.sql` no Supabase (SQL Editor).
2. Suba os arquivos alterados: `index.html` (versão `?v=87`), `js/store.js` e `js/render-orcamentos.js`.
3. Nada precisa ser preenchido manualmente — a próxima vez que você aprovar um orçamento, é só escolher a categoria na tela de aprovação (o cliente já vem sozinho).

## 89. Progresso das parcelas no cartão — coluna "X/Y" + emoji quando está acabando

Pedido da Mayara, com 1 print da tela "Planejado x Realizado":

*"QUERO UMA COLUNA DE QUANTAS PARECLAS EU JA PAGUEI, TIPO 2/5, 5/12, E TAMBEM ME AVISAR QUANDO FOR A ULTIMA PARCELA COLOCAR UM EMOGI COMEMORANDO QUE JA ESTA ACABANDO"*

**Feito.** A tabela "Compras no cartão de crédito" (dentro de Planejado x Realizado) ganhou uma nova coluna, **"Pagas"**, mostrando quantas parcelas já venceram até hoje sobre o total — exatamente no formato que você pediu, tipo **"2/9"** ou **"4/5"**. Quando só falta a última parcela pra quitar a compra (ou ela já foi totalmente quitada), aparece um **🎉** do lado, pra você bater o olho e já saber que está acabando.

Importante: essa contagem é só pela **data** de cada parcela (mesmo espírito do resto dessa tela — nunca vira uma Saída nem um "pago" de verdade sozinha, é sempre previsão). Ou seja, ela conta como "paga" qualquer parcela cujo mês/dia de vencimento já passou, não importa se você realmente já quitou a fatura do cartão ou não — é um indicador de progresso no tempo, não um controle de pagamento de fatura.

**Por baixo do capô.**
- **`js/calculos.js`:** nova função `Calc.parcelasPagasCompraCartao(compra, hojeStr)` — reaproveita `Calc.parcelasCompraCartao` (já existente) e conta quantas parcelas têm `dataPrevista` menor ou igual a hoje. Devolve `{ pagas, total, faltamUltima }`, onde `faltamUltima` fica `true` quando só resta 1 parcela (a atual já é a última) ou quando já pagou todas — esse é o sinal usado pra mostrar o emoji.
- **`js/render-planejado.js`:** nova coluna "Pagas" na tabela de Compras no cartão, com o novo helper `_progressoParcelasCartaoHtml`.

### 89. Testes realizados

- **`tests/test-progresso-parcelas-cartao-render.js`** (novo, 14 verificações): confere o cálculo de `Calc.parcelasPagasCompraCartao` com 3 cenários (no meio do caminho, quase acabando, já quitada) e confirma que a coluna nova aparece na tabela com o texto certo ("2/9", "4/5", "3/3") e o emoji 🎉 só aparece quando falta a última parcela ou já terminou — nunca no meio do caminho. Como o cálculo usa a data de hoje de verdade quando chamado pela tela (sem o parâmetro opcional `hojeStr`), o teste "congela" a data do sistema num valor fixo (10/10/2026) só dentro da página de teste, pra o resultado não depender do dia em que o teste é rodado.
- **Regressão completa** (todos os 89 arquivos de teste, incluindo o novo): 88 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 89. O que rodar

1. Nenhuma mudança de banco — suba só os arquivos alterados: `index.html` (versão `?v=88`), `js/calculos.js` e `js/render-planejado.js`.

## 90. Selo de "Finalizado" + opção de arquivar a compra no cartão depois de finalizada

Pedido da Mayara, direto em seguida do #89:

*"E TAMBEM COLOCAR UM SINAL DE FINALIZADO E A OPÇÃO DE ARQUIVAR DEPOIS DE FINALIZADO"*

**Feito.** Quando uma compra no cartão termina de parcelar (todas as parcelas já venceram), a coluna "Pagas" troca o emoji de "quase lá" por um selo **"✅ Finalizado"** — e só a partir daí aparece um botão de **Arquivar** (📦) naquela linha. Arquivar tira a compra da lista principal de "Compras no cartão" (ela vai pra uma seção própria "Compras no cartão arquivadas", recolhida por padrão, igual já funciona em Produtos e Orçamentos) sem apagar nada — pode desarquivar quando quiser. Enquanto a compra ainda está parcelando (mesmo que falte só a última), o botão de arquivar nem aparece — faz sentido arquivar só depois que ela realmente "acabou".

**Por baixo do capô.**
- **`sql/047_compra_cartao_arquivada.sql`:** 1 coluna nova em `compras_cartao` (`arquivado`, booleano, padrão `false`) — mesmo princípio das entregas #83/#88.
- **`js/calculos.js`:** `Calc.parcelasPagasCompraCartao` ganhou um 3º campo no retorno, `finalizado` (true quando todas as parcelas já venceram). O campo `faltamUltima` (emoji 🎉) agora é exclusivo do "falta exatamente 1 e ainda não venceu" — antes ele também cobria o caso "já terminou", que virou o `finalizado` novo.
- **`js/store.js`:** `arquivarCompraCartao`/`desarquivarCompraCartao` (novos) — `arquivarCompraCartao` **bloqueia** (com mensagem clara) se a compra ainda não está finalizada, é a única "arquivar" do sistema com essa trava (Produtos e Orçamentos arquivam em qualquer status).
- **`js/render-planejado.js`:** coluna "Pagas" mostra o selo "✅ Finalizado" quando aplicável; botão de arquivar só nas linhas finalizadas; nova seção retrátil "Compras no cartão arquivadas" na tela de Planejado x Realizado.

### 90. Testes realizados

- **`tests/test-progresso-parcelas-cartao-render.js`** (ampliado, agora cobre as partes 89 e 90 juntas): confere que `finalizado` e `faltamUltima` nunca ficam `true` ao mesmo tempo; que o selo "Finalizado" substitui o emoji na linha certa; que `Store.arquivarCompraCartao` bloqueia as compras "no meio do caminho" e "quase acabando", mas funciona na finalizada; que o botão de arquivar só aparece nas linhas finalizadas; e o fluxo completo de arquivar → sumir da lista principal → aparecer na seção de arquivadas → desarquivar → voltar pra lista.
- **Regressão completa** (todos os 89 arquivos de teste): 88 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 90. O que rodar

1. Rode `sql/047_compra_cartao_arquivada.sql` no Supabase (SQL Editor).
2. Suba os arquivos alterados: `index.html` (versão `?v=89`), `js/calculos.js`, `js/store.js` e `js/render-planejado.js`.

## 91. Correção — a parcela do dia do vencimento aparecia como "já paga" antes da hora

Pedido da Mayara, com 2 prints da coluna "Pagas" de "Compras no cartão":

*"tem um erro, tipo essas faturas ainda vou pagar dia 15, mas ele entende que eu ja paguei a ultima"*

**Corrigido.** O cálculo da entrega #89 contava uma parcela como "já paga" quando a data dela era **menor ou igual** a hoje — isso incluía o próprio dia do vencimento, mesmo antes de você ter pago de verdade (se hoje é dia 15 e a parcela vence hoje, dia 15, ela já contava como paga, mesmo com o dia ainda em andamento). Agora a conta é **menor que** hoje (estritamente): a parcela só passa a contar como paga a partir do dia **seguinte** ao vencimento — no próprio dia do vencimento, ela continua "a pagar hoje" (não conta ainda, e não dispara nem o selo "Finalizado" nem libera o botão de Arquivar antes da hora).

**Por baixo do capô.**
- **`js/calculos.js`:** `Calc.parcelasPagasCompraCartao` — trocado `dataPrevista <= hoje` por `dataPrevista < hoje` no filtro das parcelas "pagas".

### 91. Testes realizados

- **`tests/test-progresso-parcelas-cartao-render.js`** (ampliado): nova compra de teste cuja última parcela vence exatamente "hoje" (data congelada do teste) — confere que ela aparece como "1/2" (não "2/2"), sem o selo "Finalizado" nem o botão de arquivar, e que no dia seguinte ela passa a contar como paga (vira "2/2", finalizado=true).
- **Regressão completa** (todos os 89 arquivos de teste): 88 passando; a única falha (`tests/test-ui-smoke.js`) é a mesma pré-existente (banco configurado com credenciais reais), sem relação com esta entrega.

### 91. O que rodar

1. Nenhuma mudança de banco — suba só os arquivos alterados: `index.html` (versão `?v=90`) e `js/calculos.js`.

## 92. "Valor em caixa" deixa de somar com os lançamentos — só muda quando você atualiza em Configurações

Pedido da Mayara, com 1 print de Configurações → Dados da empresa (Valor em caixa R$ 2.421,09, data 21/10/2026):

*"eu coloquei o valor em caixa e não atualizou no dashborad, acho que ele fez foi somar com o que ja tinha. não é para acontecer isso"*

E, depois de eu explicar como o cálculo funcionava até então, ela confirmou o que realmente esperava:

*"Eu acredito que ele somou com o valor que ja tinha, mas eu preciso somente que ele atualize caso eu mude nas configurações"*

**Corrigido.** Até esta entrega, o KPI "Valor em caixa" do Dashboard somava o valor manual cadastrado em Configurações com **todas as Entradas e Saídas lançadas a partir da data informada** — por isso o número no Dashboard ficava maior do que o valor digitado, sempre que havia lançamentos depois daquela data (funcionava como projetado, mas não era o que a Mayara esperava). Agora, quando você tem um valor cadastrado em "Valor em caixa", o Dashboard mostra **exatamente esse número** — ele só muda quando você mesma volta em Configurações e atualiza o campo de novo. Lançamentos de Entradas e Saídas não alteram mais esse KPI. O campo "Data do valor em caixa" continua existindo, mas agora é só uma referência de quando você atualizou o valor pela última vez — não entra em nenhuma conta.

Sem nenhum valor cadastrado em "Valor em caixa" (empresa que nunca usou esse campo), o Dashboard continua calculando automaticamente: soma de todas as Entradas menos todas as Saídas já lançadas, exatamente como sempre foi.

**Por baixo do capô.**
- **`js/calculos.js`:** `Calc.valorEmCaixaAtual` simplificada — com valor manual, devolve `Number(saldoManual.valor)` direto, sem somar `entradas`/`saidas`; sem valor manual, mantém a soma automática de tudo já lançado (comportamento inalterado nesse caso).
- **`js/render-dashboard.js`:** texto auxiliar do KPI "Valor em caixa" atualizado — mostra "atualizado por você em [data]" quando há valor manual, em vez de "atualizado agora" (que dava a entender, erradamente, que o número ainda reagia a lançamentos).
- **`js/render-config.js`:** texto de ajuda (ícone "?") dos campos "Valor em caixa" e "Data do valor em caixa" reescrito pra deixar claro que o valor é fixo até você atualizar, e que a data é só referência.

### 92. Testes realizados

- **`tests/test-store-mock.js`** (ampliado): confere que, com valor manual cadastrado, `Calc.valorEmCaixaAtual` devolve exatamente esse valor mesmo havendo lançamentos antes E depois da data informada no fixture; que uma nova Entrada lançada depois do valor manual não muda o resultado; e que atualizar o valor manual (novo número) reflete imediatamente.
- **`tests/test-cliente-entrada-produtoservico-render.js`** (ajustado): o cenário já existente (valor manual de R$ 500 com uma entrada de R$ 1.000 antes e uma de R$ 80 depois, no mesmo mês filtrado) agora espera que o KPI mostre exatamente **R$ 500,00** (antes esperava R$ 580,00, somando a entrada de depois — esse era o comportamento antigo que a Mayara pediu pra tirar).
- **Regressão completa** (95 arquivos de teste): os dois arquivos acima e todo o resto que toca Dashboard/Configurações continuam passando. A regressão também encontrou **8 falhas pré-existentes, sem nenhuma relação com esta entrega** (todas com o mesmo erro de infraestrutura de teste, `Cannot read properties of undefined (reading 'filter')`, dentro do mock de banco de cada arquivo — não em código de produção): `test-ajuste8-precificacao-caixinhas-store.js`, `test-catalogo-online-venda-tamanho-render.js`, `test-etapa7-2-produtos-insumos.js`, `test-etapa7-3-entrada-unica-store.js`, `test-etapa7-3-produtos-revenda.js`, `test-etapa7-4-estoque-separado-store.js`, `test-importacao-fluxocaixa-store.js` e `test-insumo-preparado-store.js` — além da falha já conhecida de sempre, `test-ui-smoke.js` (banco com credenciais reais). Nenhum desses arquivos foi tocado nesta entrega; vale revisar esse grupo numa próxima rodada, separadamente.

### 92. O que rodar

1. Nenhuma mudança de banco — suba só os arquivos alterados: `index.html` (versão `?v=91`), `js/calculos.js`, `js/render-dashboard.js` e `js/render-config.js`.

## 93. Relatório de pagamento de Contrato, em PDF, pra mandar ao cliente

Pedido da Mayara, com print da listagem de Contratos (linha "CHURRASCARIA - O JOZIMAR", R$ 28.899,46, "18/26 pagas"):

*"eu gostaria de emitir tipo um relatorio de pagamento para enviar pro cliente, quanto ele ja pagou, e quanto falta, o valor total, as parcelas pagas e quando pagou."*

**Feito.** A tela de Contratos ganhou um botão novo, **📄**, do lado de "Ver parcelas" na listagem (e também dentro do próprio modal "Ver parcelas", como "📄 Relatório de pagamento") — ele gera um PDF pronto pra mandar ao cliente, com o mesmo visual do PDF de Orçamento (logo e dados da sua empresa no cabeçalho): nome do cliente, valor total do contrato, quanto já foi pago, quanto ainda falta, quantas parcelas estão pagas (ex.: "18/26"), e uma tabela com cada parcela — valor, data prevista, status (Paga / Pendente / Atrasada) e a data em que foi efetivamente paga (parcela que ainda não foi paga não mostra nenhuma data de pagamento, pra não inventar informação).

**Por baixo do capô.**
- **`js/export-pdf.js`:** nova função `gerarPDFRelatorioContrato(contratoId)`, reaproveitando os mesmos helpers do PDF de orçamento (`_pdfCarregarLogoEmpresa`, `_pdfLinhaCelulas`) — mesma identidade visual, mesma lógica de logo/CNPJ/endereço da empresa.
- **`js/render-contratos.js`:** botão "📄" na listagem e botão "📄 Relatório de pagamento" no modal "Ver parcelas", ambos chamando a função nova.

### 93. Testes realizados

- **`tests/test-relatorio-pagamento-contrato-pdf-render.js`** (novo, 20 verificações): confere que o botão aparece na listagem e no modal; que o PDF mostra nome/CNPJ da empresa, nome do cliente, valor total, valor pago, valor pendente, contagem de parcelas pagas, as datas de recebimento de cada parcela paga, e os status certos (Paga/Pendente/Atrasada, incluindo o aviso de parcela em atraso); e que um contrato sem cliente vinculado não quebra o PDF (mostra "não informado").
- **Regressão completa** (90 arquivos de teste, incluindo o novo): nada relacionado a esta entrega quebrou. Seguem as mesmas 9 falhas pré-existentes já documentadas na entrega #92 (infraestrutura de mock em testes de outras áreas, sem relação com Contratos/PDF) — nenhum desses arquivos foi tocado aqui também.

### 93. O que rodar

1. Nenhuma mudança de banco — suba só os arquivos alterados: `index.html` (versão `?v=92`), `js/export-pdf.js` e `js/render-contratos.js`.

## 94. Caixinhas mais legíveis (sem arrastar pro lado) + confirmação sobre retirada + cabeçalho do catálogo ajustado

Pedido da Mayara, com 2 prints (as 3 Caixinhas — Operacional/Investimento/Reserva de Emergência — cada uma com uma tabelinha cortando a coluna "Descrição" no meio da palavra; e o cabeçalho do catálogo público, com a logo redonda bem coladinha do nome do negócio):

*"quero que as caixinhas fiquem melhor distriuidas na tela, para eu possa ver o detalhamento sem arrastar. e me confirma se quando eu retiro um valor de qualquer uma das caixinhas de vai automaticamente para as saidas?"*

*"outra coisa, o catalago o nome do negocio ta quase em cima da imagem, regula isso pra mim"*

**Sobre a confirmação: sim, já funciona assim, sem precisar mudar nada.** Toda retirada feita em qualquer Caixinha já cai automaticamente em Saídas — é a mesma função desde que as Caixinhas foram criadas (`Store.addLancamentoCaixinha`, quando o lançamento é do tipo "saída", chama `addSaida` por baixo dos panos, já vinculando os dois registros). Se você excluir a retirada na tela da Caixinha, a Saída ligada a ela some junto.

**Corrigido — Caixinhas.** A lista de lançamentos de cada Caixinha (dentro do card, embaixo do gráfico) era uma tabela estreita de 5 colunas espremida dentro do card — a coluna "Descrição" ficava cortada e só dava pra ler arrastando a tabela pro lado. Trocada por uma lista empilhada: cada lançamento agora é um bloco com tipo + data + valor numa linha, e a descrição **completa**, sem corte, numa linha só pra ela embaixo. Os cards das Caixinhas também ganharam mais espaço de largura mínima na tela (de 300px pra 340px), então menos gente vai precisar rolar a tela pros lados pra ver os 3 cards completos.

**Corrigido — Catálogo.** No cabeçalho da vitrine pública, o espaço entre a logo redonda e o nome do negócio aumentou (de 14px pra 22px+). Mas o problema mesmo só aparecia em tela de celular: com ☰, logo, nome e 🛒 todos disputando espaço numa linha só, sobrava menos de 80px pro nome — por isso ele vinha cortado tipo "SURR…". Agora, em telas de celular, o nome do negócio (junto com "Catálogo Online" e o slogan) ganha a linha de baixo pra ele, em largura cheia e centralizado — ☰, logo e 🛒 ficam numa primeira linha só, sem brigar por espaço com o nome. Nomes de negócio bem longos agora quebram linha em vez de serem cortados.

**Por baixo do capô.**
- **`js/render-caixinhas.js`:** lista de lançamentos de cada Caixinha trocada de `<table>` (com scroll horizontal) pra uma lista empilhada (`.cx-lancamentos` / `.cx-lancamento-item`), com a descrição numa linha dedicada, sem corte.
- **`css/styles.css`:** `.charts-grid` (grade onde ficam os cards de Caixinhas, entre outros) com largura mínima de coluna maior (300px → 340px); novas classes pro layout empilhado dos lançamentos.
- **`css/catalogo-publico.css`:** `.cat-header-topo` com mais espaço entre logo e texto, e `flex-wrap` habilitado; regra nova dentro do bloco `@media (max-width:600px)` fazendo o nome do negócio (`.cat-header-txt`) ocupar a linha de baixo, em largura cheia, e o título poder quebrar linha em vez de cortar com "…".
- **`catalogo.html`:** versão do CSS do catálogo público `catalogo-publico.css?v=10` → `?v=11`.

### 94. Testes realizados

- **`tests/test-caixinhas-excluir-lancamento-render.js`** (ajustado): confirma que a lista de lançamentos não é mais uma tabela, que a descrição aparece completa, e — a prova objetiva do pedido da Mayara — que o card inteiro não precisa de rolagem horizontal (`scrollWidth <= clientWidth`) em nenhum momento. Continua confirmando que excluir um lançamento some com a Saída vinculada, sem afetar os outros.
- **`tests/test-catalogo-header-espacamento-render.js`** (novo, 10 verificações): no computador, confirma que a logo e o nome continuam lado a lado com mais espaço entre eles; no celular, confirma que o nome do negócio empilha numa linha cheia abaixo da logo, aparece **sem nenhum corte** (nome testado: "Surreal Doces e Salgados", igual ao print da Mayara), e que mesmo um nome bem mais longo não estoura a tela nem é cortado; confirma que ☰ e 🛒 continuam alinhados com a logo na primeira linha.
- **Bônus — 7 das 9 falhas pré-existentes das entregas #92/#93 foram resolvidas.** Elas tinham a mesma causa: o mock de banco de teste desses 7 arquivos não incluía as tabelas `orcamentos`/`orcamentos_itens` (criadas na entrega #85), e desde então toda inicialização do sistema nos testes quebrava com "Cannot read properties of undefined (reading 'filter')" — um problema só na simulação de teste, nunca no sistema de verdade. Corrigido em: `test-ajuste8-precificacao-caixinhas-store.js`, `test-etapa7-2-produtos-insumos.js`, `test-etapa7-3-entrada-unica-store.js`, `test-etapa7-3-produtos-revenda.js`, `test-etapa7-4-estoque-separado-store.js`, `test-importacao-fluxocaixa-store.js` e `test-insumo-preparado-store.js` — todos os 7 voltaram a passar 100%, confirmado individualmente.
- **Restam 2 falhas conhecidas, sem relação com nada desta entrega nem das anteriores** (não foram tocadas): `test-catalogo-online-venda-tamanho-render.js` (um problema real, mas separado, no controle de estoque por tamanho nas Vendas do catálogo — fica pra uma próxima rodada) e `test-ui-smoke.js` (falha de sempre, porque esse teste específico depende de credenciais de um banco de dados real).
- **Regressão completa** (91 arquivos de teste): confirmada do zero ao fim, sem nenhuma quebra nova.

### 94. O que rodar

1. Nenhuma mudança de banco — suba os arquivos alterados: `index.html` (versão `?v=93`), `catalogo.html` (CSS `?v=11`), `js/render-caixinhas.js`, `css/styles.css` e `css/catalogo-publico.css`.

## 95. Relatório de pagamento de Contrato — layout redesenhado (logo em destaque, cores, ordem por data)

Pedido da Mayara, com 3 prints do PDF gerado (contrato "CHURRASCARIA - O JOZIMAR" — um deles recortado, com cada coluna da tabela de parcelas marcada em vermelho, mostrando um vão enorme em branco entre a coluna "Parcela" e as demais):

*"ajuste o layout desse relatorio, venha a logo da empresa (no caso desse perfil da flynow), em destaque o valor do contrato, em verde o que ja foi pago, em amarelo o que falta pagar. onde tem parcelas pendentes, coloca em aberto (pois pendente parece que ta atrasado), quero que as parcelas fiquem em ordem de data de pagamento. Fiquem a tabela centralizada. e mais organzada, o titulo da tabela em azul da flynow"*

**Feito — redesenho completo do relatório que criamos na entrega #93.** Item a item:

- **Logo em destaque.** Esse contrato (perfil "Flynow Consultoria de negocios") não tinha nenhuma logo própria cadastrada em Configurações, então o relatório saía sem logo nenhuma. Agora, quando não há logo cadastrada, o relatório usa a logo oficial da FLYNOW em vez de ficar em branco — e ela também ficou maior (mais em destaque) no cabeçalho.
- **Valor do contrato em destaque.** Em vez de ser só mais uma das 4 células iguais, "VALOR DO CONTRATO" agora é uma faixa cheia, grande, no azul escuro da marca — bem mais chamativa.
- **Verde / amarelo.** "JÁ PAGO" ficou verde e "FALTA PAGAR" ficou amarelo/âmbar (as mesmas cores já usadas no resto do sistema pra "pago"/"alerta"). O status de cada parcela também ganhou essas cores: parcela paga em verde, em aberto em amarelo, atrasada em laranja.
- **"Em aberto" em vez de "Pendente".** Como você falou, "pendente" dava a entender que tava atrasado — trocado em todo o relatório.
- **Parcelas em ordem de data de pagamento.** Antes a tabela ordenava pelo número da parcela — e percebi, pelo seu print, que esse contrato tem duas parcelas cadastradas com o mesmo número ("18" aparecendo duas vezes, faltando os números 15, 16 e 17), o que deixava a lista com essa cara estranha. Agora a ordenação é pela data (de pagamento, quando já paga; prevista, quando ainda não) — então a tabela sai sempre na ordem cronológica certa, não importa o que está cadastrado no número da parcela. **Separado disso:** os números repetidos/faltando em si são um problema nos dados desse contrato específico, não do relatório — fica como ponto em aberto pra você confirmar se quer que eu corrija a numeração das parcelas desse contrato também.
- **Tabela centralizada e mais organizada.** O vão enorme em branco que aparecia entre as colunas "Parcela" e "Valor" (por isso a tabela parecia descentralizada) era um bug nas larguras das colunas — agora as 5 colunas dividem a largura da tabela de forma proporcional, sem vãos, com o texto de cada uma centralizado.
- **Título da tabela em azul da Flynow.** O título "RELATÓRIO DE PAGAMENTO" e o cabeçalho da tabela de parcelas (fundo) agora usam o azul escuro da marca, em vez do cinza de antes.

**Bônus, corrigido de passagem:** o aviso "⚠ X parcela(s) em atraso" tinha um símbolo (⚠) que a fonte do PDF não suporta e saía como "&" no arquivo final — tirado o símbolo (a cor laranja + negrito já deixa o aviso bem visível).

**Por baixo do capô.**
- **`js/export-pdf.js`:** `gerarPDFRelatorioContrato` — fallback pra `FLYNOW_LOGO_BASE64` quando não há logo cadastrada; logo maior (56/150pt, era 44/130pt), com quebra de linha automática no nome da empresa pra não invadir a caixinha "Contrato de" no canto superior direito; bloco "VALOR DO CONTRATO" como faixa destacada; células "JÁ PAGO"/"FALTA PAGAR"/"PARCELAS PAGAS" com cores; ordenação das parcelas por data (`dataRecebimento || dataPrevista`) em vez de `numero`; status "Em aberto"; colunas da tabela redistribuídas em larguras proporcionais com texto centralizado; título do relatório e cabeçalho da tabela no azul da marca; removido o símbolo "⚠" quebrado do aviso de atraso.

### 95. Testes realizados

- **`tests/test-relatorio-pagamento-contrato-pdf-render.js`** (ampliado, 23 verificações): além de tudo que já cobria na entrega #93, agora confere que "VALOR DO CONTRATO" aparece em destaque; que o texto "Em aberto" aparece no lugar de "Pendente" (e que "Pendente" não aparece mais em lugar nenhum); que uma imagem é desenhada no PDF mesmo sem logo cadastrada (confirma o fallback pra logo da FLYNOW); e, com um contrato de teste reproduzindo o bug visto no print (duas parcelas com `numero: 18` e datas diferentes), confirma que a tabela sai ordenada pela data de pagamento, não pelo número.
- **Verificação visual:** gerei o PDF de verdade (com os mesmos dados do seu contrato) e revisei a imagem renderizada — confirmando visualmente a logo maior, a faixa azul do valor do contrato, as cores verde/amarelo/laranja, o cabeçalho da tabela em azul, as colunas alinhadas e centralizadas, e a quebra de linha do nome da empresa sem mais invadir a caixinha de datas.
- **Regressão completa** (91 arquivos de teste): nada relacionado a esta entrega quebrou. Seguem as mesmas 2 falhas conhecidas e sem relação (estoque por tamanho nas Vendas do catálogo, e o smoke test que depende de credenciais de banco real).

### 95. O que rodar

1. Nenhuma mudança de banco — suba só o arquivo alterado: `index.html` (versão `?v=94`) e `js/export-pdf.js`.

## 96. "Valor em caixa" vira ponto de partida — atualiza sozinho com novas Entradas/Saídas

Pedido da Mayara, com print do Dashboard (card "Valor em caixa", R$ 3.218,77, "atualizado por você em 26/10/2026 · não muda com o filtro de período"):

*"eu fiz uma saida agora e o valor de caixa não atualizou"*

**Contexto — é a 3ª volta nesse mesmo KPI.** Na entrega #92, o pedido foi o oposto: que o "Valor em caixa" só mudasse quando ela mesma voltasse em Configurações e atualizasse o número, porque a versão de então estava somando (dobrando) lançamentos que ela já tinha contado na cabeça ao digitar o valor. Aquela correção resolveu a duplicidade, mas foi longe demais — virou um valor 100% congelado, e agora uma Saída nova não refletia em lugar nenhum. Perguntada diretamente como preferia que funcionasse dali pra frente, ela escolheu a opção **"vira ponto de partida"**.

**Feito.** A partir de agora:

- O valor que você cadastra em Configurações vira uma **base, numa data**.
- Toda Entrada ou Saída lançada **depois** dessa data soma ou subtrai automaticamente do "Valor em caixa" do Dashboard — sem precisar voltar em Configurações toda vez.
- Lançamentos **no mesmo dia da data cadastrada, ou antes dela**, continuam de fora da conta — é exatamente isso que evita o bug original (contar de novo algo que você já tinha incluído no número que digitou).
- **Proteção extra:** sempre que você digita um novo "Valor em caixa", o campo "Data do valor em caixa" agora é preenchido sozinho com a data de hoje — pra nunca mais acontecer de atualizar o valor e esquecer de também atualizar a data (o que reintroduziria o mesmo bug de duplicidade). Se quiser um ponto de partida diferente de hoje, é só editar a data manualmente depois. Limpar o valor também limpa a data junto.

**Por baixo do capô.**
- **`js/calculos.js`:** `Calc.valorEmCaixaAtual` — com valor manual cadastrado E com data, soma Entradas/Saídas com data estritamente DEPOIS da data do valor manual (exclui o próprio dia, de propósito — era essa inclusão que causava a duplicidade reportada na #92). Sem data cadastrada (valor antigo, sem referência), mantém congelado.
- **`js/render-dashboard.js`:** subtítulo do KPI atualizado — agora diz "ponto de partida em [data] · atualiza sozinho com novas entradas/saídas".
- **`js/render-config.js`:** nova função `_cfgAtualizarSaldoInicialCaixa` — digitar um valor carimba a data de hoje automaticamente; limpar o valor limpa a data junto. Tooltips dos dois campos reescritos pra explicar o novo comportamento (a data agora REALMENTE entra no cálculo, diferente de antes).

### 96. Testes realizados

- **`tests/test-store-mock.js`** (ampliado): confirma que `valorEmCaixaAtual` soma só lançamentos com data depois da data do valor manual (exclui antes E o próprio dia); que sem data cadastrada fica congelado; que uma nova Entrada depois da data SOMA e uma nova Saída depois da data SUBTRAI, automaticamente; e que atualizar o valor manual reflete na hora.
- **`tests/test-cliente-entrada-produtoservico-render.js`** (ajustado): o cenário já existente (valor manual de R$ 500, uma entrada de R$ 1.000 antes da data e uma de R$ 80 depois, no mesmo mês) agora espera **R$ 580,00** (500 + 80 da entrada de depois) — era R$ 500,00 na versão anterior.
- **`tests/test-valor-em-caixa-ponto-partida-render.js`** (novo, 10 verificações): no formulário de Configurações, confirma que digitar o valor carimba a data de hoje sozinho (e que isso aparece já atualizado na tela); que limpar o valor limpa a data; e, ponta a ponta no Dashboard, que uma Saída lançada depois da data do valor manual já reflete sozinha (1.000 → 850,00) enquanto uma Entrada no mesmo dia da data cadastrada não altera nada.
- **Regressão completa** (92 arquivos de teste, incluindo o novo): os arquivos ligados a esta entrega (Dashboard, Configurações, cálculo) passaram limpos. Nesta rodada específica, 7 testes do Catálogo Online falharam por instabilidade de rede do ambiente desta sessão (não do código) — eles usam fotos de produto com URL de exemplo (`exemplo.com`), e a conexão de rede do ambiente ficou instável bem na hora de carregar essas imagens de teste; reexecutados sozinhos, continuaram inconsistentes, mas nenhum arquivo relacionado a esta entrega (`js/calculos.js`, `js/render-dashboard.js`, `js/render-config.js`) sequer é carregado pela tela de Catálogo Online — são arquivos completamente separados. Segue também a falha de sempre do smoke test que depende de credenciais de banco real. Vale uma nova rodada de regressão num momento de rede mais estável pra confirmar os testes de Catálogo.

### 96. O que rodar

1. Nenhuma mudança de banco — suba os arquivos alterados: `index.html` (versão `?v=95`), `js/calculos.js`, `js/render-dashboard.js` e `js/render-config.js`.

## 97. Soma dos totais em "Parcelas previstas de contratos" e novo resumo no topo de Planejado x Realizado

Pedido da Mayara, com 2 prints — um do card "Parcelas previstas de contratos" (tela Entradas) e outro da tela "Planejado x Realizado":

*"na primeira imagem eu quero que o sistema some o valor total das parcelas de contratos a receber. e no planjeado x realizado quero um cartçao em cima com o valor de entrada e saida planejado e realizado"*

**Feito — duas mudanças, as duas só de leitura (nenhum dado novo é gravado, só somado na tela).**

**1) Parcelas previstas de contratos (tela Entradas).** O total das parcelas de contrato ainda não recebidas no mês já existia como um KPI lá em cima da tela ("Valor previsto de recebimento do mês"), mas o print que a Mayara mandou mostrava só o card da tabela, sem aquele KPI por perto — então o total passou a aparecer direto dentro do próprio card, em dois lugares pra não ter como passar batido: uma linha **"Total previsto"** logo abaixo da descrição do card, e uma linha de **total no rodapé da tabela** (mesmo valor, em negrito, acima da lista de "ver em contratos").

**2) Planejado x Realizado.** Novo card **"Resumo do período"** no topo da tela, antes da tabela categoria-a-categoria, com 4 números somando todas as categorias do mês filtrado: Entradas planejadas, Entradas realizadas, Saídas planejadas e Saídas realizadas. Quando a Saída realizada passa da planejada, os dois cartões de Saída ficam com o mesmo destaque visual (fundo de atenção) já usado em outros KPIs do sistema pra chamar atenção pra um gasto acima do previsto — sem precisar abrir cada categoria da tabela de baixo pra perceber isso.

**Por baixo do capô.**
- **`js/render-entradas.js`:** o card `#cardParcelasPrevistas` ganhou a linha de total no cabeçalho (reaproveitando a mesma soma `valorPrevisto` que o KPI já calculava) e um `<tfoot>` na tabela.
- **`js/render-planejado.js`:** `renderPlanejadoXRealizado` agora soma `linhas` (o resultado de `Calc.planejadoXRealizado`, que já existia) separando por `categoria.tipo` ('entrada'/'saida') e somando `estimado` (tratando categoria sem planejamento como R$0 na soma — ela continua de fora do total planejado, mas o realizado dela entra normal) e `realizado`. Nenhuma função nova em `js/calculos.js` — é só uma soma em cima do que `planejadoXRealizado` já devolvia.

### 97. Testes realizados

- **`tests/test-totais-parcelas-previstas-planejado-render.js`** (novo, 11 verificações): cenário com 3 contratos/parcelas pendentes num mês (e uma 4ª parcela de propósito no mês seguinte, pra confirmar que ela fica de fora da soma) — confirma o total certo (R$ 3.066,67) tanto no cabeçalho do card quanto no rodapé da tabela em Entradas; e, em Planejado x Realizado, confirma os 4 números do "Resumo do período" (1.500/1.000 de entrada, 200/300 de saída), que o card aparece ANTES da tabela, e que os cartões de Saída ficam com o destaque de atenção quando o realizado passa do planejado.
- Também rodei o cenário manualmente com os 4 clientes exatos do print da Mayara (Demetrio Construções, Surreal Doces, VK Shoes, Churrascaria - O Jozimar) — o total bateu certinho com R$ 5.441,67, o mesmo número (arredondado) que já aparecia como "Planejado" da categoria "Parcela de contrato" no segundo print dela.
- **Regressão completa** (93 arquivos de teste, incluindo o novo) rodada depois da mudança — ver resultado abaixo.

### 97. O que rodar

1. Nenhuma mudança de banco — suba os arquivos alterados: `index.html` (versão `?v=97`), `js/render-entradas.js` e `js/render-planejado.js`.

## 98. "Valor em caixa" — desempate por horário pra lançamentos do mesmo dia do ponto de partida

Pedido da Mayara, com print do Dashboard (card "Valor em caixa", R$ 1.721,05, "ponto de partida em 01/11/2026 · atualiza sozinho com novas entradas/saídas"):

*"dei uma saida e nao atualizou o caixa"*

**É a 4ª volta nesse mesmo KPI** — e desta vez não era nem a duplicidade da #92, nem o congelamento da versão intermediária, nem o caso "dia seguinte" que a #96 já cobria. Perguntei pra confirmar antes de mexer de novo (depois das duas voltas anteriores, não ia arriscar mudar errado uma 3ª vez): ela confirmou que **o ponto de partida foi cadastrado hoje e a saída também foi lançada hoje** — exatamente o caso que a regra da #96 ("lançamentos no mesmo dia do ponto de partida não entram") deixava de fora de propósito, só que esse "mesmo dia" é o cenário mais comum de todos: cadastrar o valor e já continuar usando o sistema no mesmo dia.

**O problema de fundo.** Lançamentos no mesmo dia do ponto de partida são genuinamente ambíguos — podem já estar contados no valor que você digitou (ex: você lançou uma saída de manhã, conferiu o caixa à tarde e digitou o valor já com ela descontada) ou podem ser novos, lançados depois que você já tinha digitado o valor (o seu caso: você cadastrou o valor e, na sequência, lançou a saída). A versão da #96 tratava os dois casos da mesma forma — excluía sempre — porque só tinha a DATA de cada lançamento pra comparar, e data sozinha não resolve isso.

**A correção.** Agora o sistema também guarda o HORÁRIO exato em que você salva o "Valor em caixa" (não só o dia). Pra lançamentos do mesmo dia do ponto de partida, o desempate passou a ser por horário: um lançamento criado DEPOIS do momento em que você salvou o valor entra na conta automaticamente; um que já existia ANTES de você salvar continua de fora (protegendo contra a duplicidade original da #92). Lançamentos de outros dias continuam exatamente como já funcionavam — nenhuma mudança aí.

**Isso tem um efeito colateral bom, mas que você precisa saber:** se você editar só a "Data do valor em caixa" manualmente (sem reeditar o valor), o sistema não sabe mais qual seria o horário certo de referência — nesse caso ele volta a excluir tudo do mesmo dia, do jeito mais seguro (comportamento da #96). O desempate por horário só vale quando você digita o valor em caixa pelo campo de valor mesmo.

**Por baixo do capô.**
- **`sql/048_saldo_inicial_atualizado_em.sql`** (nova migração): coluna `saldo_inicial_atualizado_em` (timestamptz) em `public.companies`.
- **`js/store.js`:** novo campo `meta.saldoInicialAtualizadoEm`, lido/gravado junto com `saldoInicialCaixa`/`saldoInicialData` (select, carregamento do estado, e `updateMeta`).
- **`js/calculos.js`:** `Calc.valorEmCaixaAtual` — pra lançamentos do mesmo dia do ponto de partida, compara `saldoManual.atualizadoEm` com `l.criadoEm` do lançamento; sem os dois horários pra comparar (valor antigo sem o campo novo, ou lançamento sem `criadoEm`), cai no comportamento conservador de sempre.
- **`js/render-config.js`:** `_cfgAtualizarSaldoInicialCaixa` agora também carimba `saldoInicialAtualizadoEm` com o horário exato de agora; editar a "Data do valor em caixa" manualmente limpa esse horário (volta ao modo conservador — ver acima). Tooltips dos dois campos atualizados.
- **`js/render-dashboard.js`:** o `saldoManual` montado pra chamar `Calc.valorEmCaixaAtual` precisava passar o novo `atualizadoEm` adiante — sem isso a correção no cálculo não chegava no Dashboard (pego pelo teste automatizado antes de entregar, ver abaixo).

### 98. Testes realizados

- **`tests/test-store-mock.js`** (ampliado, 7 verificações novas): cobre a lógica pura do desempate — lançamento do mesmo dia criado DEPOIS do horário salvo entra; criado ANTES não entra; sem `criadoEm` ou sem `atualizadoEm` cai no padrão conservador (não entra); dia seguinte continua entrando sempre, sem precisar de horário. Também cobre que `Store.updateMeta` persiste `saldoInicialAtualizadoEm` na tabela `companies` (mock).
- **`tests/test-valor-em-caixa-ponto-partida-render.js`** (ampliado, 9 verificações novas): reproduz o fluxo real na tela — digitar o valor carimba o horário junto com a data; limpar o valor limpa os dois; e, ponta a ponta no Dashboard, uma Saída lançada no MESMO DIA do ponto de partida, mas DEPOIS de salvar o valor, já reflete sozinha (2.000 → 1.880,00) — o caso exato relatado. Também confirma que uma saída que já existia ANTES de salvar o valor continua de fora, e que editar a data manualmente limpa o horário carimbado. **Foi esse teste que pegou o bug de fiação** em `js/render-dashboard.js` (o `saldoManual` montado ali não estava repassando o `atualizadoEm` pro cálculo) antes da entrega — sem ele, a correção funcionaria no cálculo mas não apareceria de verdade no Dashboard.
- **Verificação visual:** reproduzi o cenário exato do print dela (valor R$ 1.721,05 cadastrado hoje + saída de R$ 250,00 lançada no mesmo dia, depois de salvar) e conferi por screenshot que o Dashboard já mostra R$ 1.471,05 sozinho.
- **Regressão completa** (93 arquivos de teste) rodada depois da mudança — ver resultado abaixo.

### 98. O que rodar

1. **Rodar a migração nova no Supabase** (SQL Editor): `sql/048_saldo_inicial_atualizado_em.sql` — só adiciona uma coluna, não afeta dados existentes.
2. Subir os arquivos alterados: `index.html` (versão `?v=98`), `js/calculos.js`, `js/store.js`, `js/render-config.js`, `js/render-dashboard.js`.
3. **Importante pra você, Mayara:** o desempate por horário só funciona pra lançamentos feitos a partir de AGORA (depois dessa atualização) — lançamentos e valores cadastrados antes não têm o horário salvo, então continuam no comportamento conservador de sempre (exclui o mesmo dia). Não precisa fazer nada diferente: é só continuar usando normalmente que a partir de agora funciona.
