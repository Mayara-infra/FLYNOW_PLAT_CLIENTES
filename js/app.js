/* =====================================================================
   PRECIFICAÇÃO FLYNOW — app.js
   ---------------------------------------------------------------------
   Orquestração: navegação (rotas por hash), montagem do menu lateral,
   modais genéricos e o helper que junta Store + Calc para produzir a
   precificação de todas as fichas técnicas de uma vez (usado por várias
   telas: dashboard, análise, relatórios, exportação).
   ===================================================================== */

/**
 * Menu lateral agrupado (Etapa 5, reorganizado por completo no Ajuste
 * pós-7.3 — ponto 6 da lista: a usuária mandou a estrutura exata dos 6
 * grupos que queria, numerada. Reproduzida aqui item por item:
 *   1. Painel Gerencial: Dashboard, 4 Caixinhas, Contratos, Análise
 *      Gerencial de Produtos (a tela "análise" já existente, só com
 *      rótulo mais descritivo).
 *   2. Fluxo de Caixa: só Entradas e Saídas agora (Contratos e Clientes
 *      saíram daqui — Contratos foi para o Painel Gerencial acima;
 *      Clientes foi para Cadastros, por ser um cadastro/registro).
 *   3. Estoque: sem mudança (Produtos, Insumos, Movimentações, Controle
 *      de Estoque, Lista de Compras).
 *   4. Precificação: Taxas e Despesas, Fichas Técnicas, Precificação,
 *      Simulador — "Serviços" saiu daqui (foi para Cadastros, no lugar
 *      que a própria usuária indicou).
 *   5. Cadastros: Categorias, Custos Fixos, Planejado x Realizado,
 *      Serviços — mais Clientes (não citado na lista dela, mas é um
 *      cadastro/registro como os outros desta seção, então ficou aqui;
 *      fácil de mover se ela preferir outro lugar).
 *   6. Configurações: Configurações Gerais + Usuários (Usuários, que
 *      antes vivia num grupo à parte só do Gerente, ver ITEM_USUARIOS
 *      abaixo, passou a ser injetado DENTRO deste mesmo grupo/rótulo em
 *      App.montarMenu() — não é mais um grupo próprio).
 *
 * "Relatórios" também não foi citado na lista dela — ficou no Painel
 * Gerencial, logo depois de Análise Gerencial de Produtos, por ser outra
 * tela de visão gerencial/relatório do negócio como um todo.
 */
const NAV_GROUPS = [
  { label: 'Painel Gerencial', items: [
    {rota:'dashboard', label:'Dashboard', ic:'🏠'},
    {rota:'caixinhas', label:'4 Caixinhas', ic:'🧰'},
    {rota:'contratos', label:'Contratos', ic:'📄'},
    {rota:'analise', label:'Análise Gerencial de Produtos', ic:'📊'},
    {rota:'relatorios', label:'Relatórios', ic:'📄'}
  ]},
  { label: 'Fluxo de Caixa', items: [
    {rota:'entradas', label:'Entradas', ic:'💵'},
    {rota:'saidas', label:'Saídas', ic:'💸'},
    // Fase 4, parte 85 — pedido da Mayara: "dentro do fluxo de caixa
    // quero incluir uma aba vendas". A rota interna é "orcamentos" (não
    // "vendas") de propósito — "vendas" já existe como um alias morto que
    // só reaproveita a tela de Entradas (ver TITULOS/switch(rota) abaixo,
    // herdado do Ajuste 7, quando Vendas e Entradas viraram uma coisa só);
    // dar um nome novo evita qualquer confusão com esse alias antigo. O
    // RÓTULO no menu, que é o que ela vê, é "Vendas" como pedido.
    {rota:'orcamentos', label:'Vendas', ic:'🧾'}
  ]},
  // Etapa 7.3 — grupo próprio de Estoque (antes "Insumos"/"Fichas Técnicas"
  // estavam escondidos dentro de "Precificação", o que a usuária apontou
  // como confuso: ela esperava uma aba exclusiva de controle de estoque).
  // "Fichas Técnicas" virou "Produtos" no rótulo do menu (o nome interno
  // da tela/rota "fichas" não mudou, só como aparece aqui).
  // Ajuste pós-7.2, parte 3 — a usuária mandou a própria planilha de
  // controle de estoque (4 abas: Cadastro, Movimentações, Controle,
  // Lista de Compras) e pediu essa mesma separação, de vez, da tela de
  // Precificação. "Produtos"/"Insumos" já cobrem o "Cadastro"; as 3
  // telas novas completam o resto.
  { label: 'Estoque', items: [
    {rota:'fichas', label:'Produtos', ic:'📦', badge:true},
    {rota:'insumos', label:'Insumos', ic:'🧺', badge:true},
    // Parte 45.4 (pedido da usuária: "funções redundantes e confusa" —
    // análise de UX apontou que ter "Estoque" no rótulo de 3 lugares
    // diferentes deste grupo (o próprio grupo, "Controle de Estoque" e,
    // sem o nome mas fazendo parte do mesmo assunto, "Movimentações")
    // dificultava saber qual tela é qual de relance. "Movimentações"
    // virou "Histórico de Estoque" pra ficar claro, ao lado de "Controle
    // de Estoque" (a foto de AGORA), que ali é o histórico (o que já
    // aconteceu) — e "Lista de Compras" completa o trio (o que falta
    // comprar, olhando pra FRENTE). A rota (movimentacoes-estoque) não
    // mudou, só o rótulo visível no menu.
    {rota:'movimentacoes-estoque', label:'Histórico de Estoque', ic:'🔄'},
    {rota:'controle-estoque', label:'Controle de Estoque', ic:'📋'},
    {rota:'lista-compras', label:'Lista de Compras', ic:'🛒', badge:true}
  ]},
  // Ajuste pós-7.3 (ponto 1 da lista, mantido aqui) — o atalho de "Fichas
  // Técnicas" dentro do grupo de Precificação continua (é a mesma tela/
  // rota "fichas" que já existe em Estoque como "Produtos" — só um segundo
  // atalho, aqui com o nome que faz sentido no contexto de precificação).
  // Parte 45.4: a análise de UX pediu pra simplificar essa duplicidade de
  // nomes no menu, mas o rótulo "Fichas Técnicas" foi mantido de propósito
  // — ele já tinha sido especificamente pedido de volta pela usuária no
  // Ajuste 8 (ver tests/test-ajuste8-precificacao-caixinhas-render.js),
  // então não foi mexido aqui para não desfazer uma escolha deliberada
  // dela; quem muda esse rótulo específico, se quiser, é ela.
  { label: 'Precificação', items: [
    {rota:'taxas', label:'Taxas e Despesas', ic:'٪'},
    {rota:'fichas', label:'Fichas Técnicas', ic:'📋'},
    {rota:'precificacao', label:'Precificação', ic:'💰'},
    {rota:'simulador', label:'Simulador', ic:'🎛️'}
  ]},
  // Nota preservada de etapas anteriores: "Custos Fixos" aqui é o custo
  // fixo mensal usado SÓ na Precificação (ponto de equilíbrio) — uma
  // tabela (`custos_fixos`) totalmente separada do campo "grupo" (fixo/
  // variável) que existe dentro de Categorias, usado no Dashboard para
  // separar Gastos Fixos x Variáveis das Saídas. São dois sistemas
  // diferentes que só coincidem no nome (o rótulo perdeu o sufixo
  // "(Precificação)" ao mudar de grupo, mas a distinção continua valendo).
  { label: 'Cadastros', items: [
    {rota:'categorias', label:'Categorias', ic:'🏷️'},
    {rota:'custos-fixos', label:'Custos Fixos', ic:'🏢'},
    {rota:'planejado', label:'Planejado x Realizado', ic:'📈'},
    {rota:'servicos', label:'Serviços', ic:'🛠️'},
    {rota:'clientes', label:'Clientes', ic:'🧑‍🤝‍🧑'},
    // Pedido da usuária — cadastro de cartões de crédito, usado ao registrar
    // uma "Compra no cartão" dentro de Planejado x Realizado (ver sql/023).
    {rota:'cartoes', label:'Cartões', ic:'💳'},
    // Fase 4, parte 37 — a usuária pediu pra tirar o cadastro do Catálogo
    // Online de dentro de Fichas Técnicas e ter uma tela própria aqui em
    // Cadastros, que já lista os produtos e deixa editar tudo (fotos,
    // tamanhos/estoque, visibilidade, descrição) num lugar só — ver
    // js/render-catalogo.js (renderCatalogo/renderCatalogoProduto).
    {rota:'catalogo', label:'Catálogo', ic:'🛍️'}
  ]},
  { label: 'Configurações', items: [
    {rota:'config', label:'Configurações Gerais', ic:'⚙️'}
  ]}
];
/** Lista plana derivada dos grupos — mantida por compatibilidade com qualquer código/teste que precise iterar todas as rotas do menu sem se importar com o agrupamento. */
const NAV_ITEMS = NAV_GROUPS.flatMap(g=>g.items);

/**
 * Grupo do menu exclusivo do Admin Flynow (Etapa 6.1). Fica FORA de
 * NAV_GROUPS/NAV_ITEMS de propósito: é anexado condicionalmente em
 * App.montarMenu() só quando Auth.state.papel === 'flynow_admin', pra
 * não alterar a lista de rotas que qualquer código/teste existente já
 * espera encontrar em NAV_GROUPS/NAV_ITEMS para usuários comuns.
 *
 * As rotas usam hífen (admin-empresas, admin-planos) em vez de barra
 * (admin/empresas) porque App.parseHash() só reconhece um segmento de
 * parâmetro depois da rota (rota/param) — isso já é usado por outras
 * telas (ex: #/fichas/<id>). "admin-empresas/<id>" encaixa nesse mesmo
 * padrão sem precisar alterar parseHash().
 */
const ADMIN_NAV_GROUP = { label: 'Admin Flynow', items: [
  {rota:'admin', label:'Painel Admin', ic:'🛡️'},
  {rota:'admin-empresas', label:'Empresas', ic:'🏢'},
  {rota:'admin-planos', label:'Planos', ic:'🗂️'}
]};

/**
 * Item de menu exclusivo do Gerente/Admin (Etapa 6.2) — "Usuários". Fica
 * fora de NAV_GROUPS de propósito (só é injetado condicionalmente em
 * App.montarMenu(), conforme o papel). Ajuste pós-7.3 (ponto 6 da lista,
 * "CONFIGURAÇÕES: Configurações gerais, Usuarios"): deixou de ser um
 * grupo à parte no menu e passou a entrar DENTRO do mesmo grupo/rótulo
 * "Configurações" que já tem "Configurações Gerais" — ver montarMenu().
 */
const ITEM_USUARIOS = {rota:'usuarios', label:'Usuários', ic:'👥'};

/**
 * Menu do Atendente de caixa (company_user) — Etapa 6.2. Papel restrito:
 * lança Entradas/Saídas, cadastra Produtos (que, neste sistema, depende
 * também de enxergar a Base de Insumos — sem ela não dá para montar uma
 * ficha técnica nova) e, a partir do Ajuste 15, cadastra/consulta
 * Clientes (pedido explícito: "eu preciso que o perfil de funcionário
 * tenha acesso ao cadastro de clientes também" — faz sentido junto de
 * Entradas/Vendas, já que toda venda pode ser vinculada a um cliente).
 * Tudo o mais (Dashboard, Financeiro, Precificação, Análise,
 * Configurações, Usuários) fica fora deste menu — e bloqueado de
 * verdade no banco também (sql/009_...), não só aqui. Clientes em si
 * já não tinha nenhuma restrição de RLS por papel (só por empresa —
 * ver sql/003_etapa3_clientes_vendas.sql), então este ajuste foi só
 * de front-end (menu + guarda de rota).
 *
 * Pedido da Mayara (novo): "liberar as categorias, vendas, cartões e
 * catálogo para o perfil de colaborador". "Vendas" aqui é a mesma rota
 * "orcamentos" do menu do Gerente (ver comentário em NAV_GROUPS acima
 * sobre o alias morto "vendas") — colocada junto de Entradas/Saídas,
 * igual à ordem do grupo "Fluxo de Caixa" do Gerente. Categorias,
 * Cartões e Catálogo entraram num grupo "Cadastros" novo, espelhando o
 * grupo "Cadastros" do menu do Gerente. Categorias/Vendas/Cartões já
 * não tinham NENHUMA restrição de RLS por papel (só por empresa —
 * conferido em sql/009, sql/043 e sql/023) — mudança só de front-end.
 * Catálogo escreve em "companies" (Store.updateMeta), que até aqui só
 * aceitava UPDATE de company_admin — a sql/049 libera isso só para os
 * campos do Catálogo Online (um gatilho novo barra qualquer outro
 * campo de Configurações, mesmo que algum código tente mandar).
 */
const ATENDENTE_NAV_GROUPS = [
  { label: null, items: [
    {rota:'entradas', label:'Entradas', ic:'💵'},
    {rota:'saidas', label:'Saídas', ic:'💸'},
    {rota:'orcamentos', label:'Vendas', ic:'🧾'},
    {rota:'clientes', label:'Clientes', ic:'🧑‍🤝‍🧑'}
  ]},
  { label: 'Estoque', items: [
    {rota:'fichas', label:'Produtos', ic:'📦', badge:true},
    {rota:'insumos', label:'Insumos', ic:'🧺', badge:true},
    {rota:'movimentacoes-estoque', label:'Histórico de Estoque', ic:'🔄'},
    {rota:'controle-estoque', label:'Controle de Estoque', ic:'📋'},
    {rota:'lista-compras', label:'Lista de Compras', ic:'🛒', badge:true}
  ]},
  { label: 'Cadastros', items: [
    {rota:'categorias', label:'Categorias', ic:'🏷️'},
    {rota:'cartoes', label:'Cartões', ic:'💳'},
    {rota:'catalogo', label:'Catálogo', ic:'🛍️'}
  ]}
];
/** Rotas que o Atendente de caixa pode acessar — usado como reforço visual em App.render() (a proteção real é o RLS). */
const ATENDENTE_ROTAS_PERMITIDAS = ['entradas','vendas','fiados','orcamentos','saidas','clientes','insumos','fichas','movimentacoes-estoque','controle-estoque','lista-compras','categorias','cartoes','catalogo'];
const TITULOS = {
  'dashboard':['Dashboard','Visão geral do seu negócio'],
  'entradas':['Entradas','Registre suas vendas e entradas — tudo o que entrou na empresa, num lugar só'],
  'vendas':['Entradas','Registre suas vendas e entradas — tudo o que entrou na empresa, num lugar só'],
  // Pedido da Mayara: "quero que quando clique, abra uma tela grande e não
  // uma janela" — tela cheia (ver js/render-fiados.js), aberta a partir do
  // KPI "🧾 Fiados" da tela de Entradas (não tem item fixo no menu lateral).
  'fiados':['🧾 Fiados','Consolidado de todas as vendas fiado — em aberto, vencido e concluído — com filtro por status e cliente'],
  // Fase 4, parte 85 — orçamento: monta uma venda com vários produtos (um
  // documento pra imprimir/mandar pro cliente), que vira venda de verdade
  // (desconta estoque, gera Entrada) só quando aprovado.
  'orcamentos':['Vendas','Monte um orçamento com vários produtos para um cliente, imprima/gere o PDF para enviar, e aprove quando ele fechar — vira venda de verdade na hora'],
  'saidas':['Saídas','Registre o dinheiro que saiu da empresa'],
  'categorias':['Categorias','Organize suas entradas e saídas em categorias'],
  'planejado':['Planejado x Realizado','Compare o que foi estimado com o que realmente aconteceu, por categoria'],
  'clientes':['Clientes','Cadastro simples de clientes'],
  'contratos':['Contratos','Contratos com parcelas — cada parcela recebida vira uma entrada financeira automaticamente'],
  'caixinhas':['4 Caixinhas','Operacional, Investimento, Reserva de Emergência e Pró-labore — divida a semana e acompanhe o saldo de cada uma'],
  'insumos':['Base de Insumos','Cadastre cada insumo uma única vez e use em quantas fichas técnicas precisar'],
  'fichas':['Produtos','Cadastre os produtos que você vende — revenda (comprado pronto) ou fabricado (com receita e insumos) — com estoque, preço e lucro'],
  'combos':['Montar combos','Monte pacotes com produtos já cadastrados (ex: coffee break), veja o custo e o lucro calculados na hora, e emita um PDF de proposta para o cliente'],
  // Parte 45.4 — título alinhado ao novo rótulo do menu ("Histórico de
  // Estoque"), pra não mostrar um nome no menu e outro no topo da tela.
  'movimentacoes-estoque':['Histórico de Estoque','Entradas, saídas, ajustes e transferências de estoque, na ordem em que aconteceram'],
  'controle-estoque':['Controle de Estoque','Quantidade atual, status e custo do estoque parado de cada produto/insumo'],
  'lista-compras':['Lista de Compras','O que comprar e quanto, para voltar ao estoque máximo de cada item'],
  'servicos':['Serviços','Cadastre serviços vendidos — pode usar insumos e ter preço sugerido próprio, sem controle de estoque'],
  'custos-fixos':['Custos Fixos','Seus custos mensais que não variam com o volume de vendas'],
  'taxas':['Taxas e Despesas','Impostos, taxas de cartão, delivery, comissões e marketplace'],
  'precificacao':['Precificação','Custo, margem e preço sugerido de cada produto ou serviço'],
  'simulador':['Simulador','Simule cenários de preço, margem e quantidade'],
  'analise':['Análise Gerencial de Produtos','Comparação entre produtos e alertas inteligentes'],
  'relatorios':['Relatórios','Relatório profissional pronto para exportar'],
  'config':['Configurações','Dados da empresa e opções do sistema'],
  'catalogo':['Catálogo Online','Fotos, tamanhos, estoque e visibilidade dos produtos que aparecem na vitrine pública'],
  'catalogoMesclarCores':['Juntar produtos em cores','Transforme produtos hoje cadastrados em separado por cor num único produto com cores'],
  // Etapa 6.1 — Admin Flynow (área exclusiva da equipe FLYNOW)
  'admin':['Admin Flynow','Painel administrativo exclusivo da equipe FLYNOW'],
  'admin-empresas':['Empresas','Empresas clientes cadastradas no FLYNOW GESTÃO'],
  'admin-planos':['Planos','Catálogo de planos comerciais do FLYNOW GESTÃO'],
  // Etapa 6.2 — Usuários da empresa (Gerente + Atendente de caixa)
  'usuarios':['Usuários','Gerencie quem tem acesso à sua empresa e o que cada um pode fazer']
};

const Modal = {
  open(id){ document.getElementById(id).classList.add('open'); },
  close(id){ document.getElementById(id).classList.remove('open'); },
  openCustom(html, opts){
    const box = document.getElementById('modalGeralBox');
    box.innerHTML = html;
    // `opts.wide` — pedido da Mayara (tela "Fiados"): alguns modais
    // precisam de mais espaço que o padrão (600px) pra caber uma tabela
    // com várias colunas sem ficar espremida. Classe sempre reaplicada
    // (nunca só adicionada) pra não vazar "wide" pra um modal comum
    // aberto logo depois.
    box.classList.toggle('wide', !!(opts && opts.wide));
    this.open('modalGeral');
  },
  closeCustom(){ this.close('modalGeral'); }
};

const App = {
  rotaAtual: 'dashboard',
  paramAtual: null,
  _uiPronta: false,

  /** Chamado uma única vez quando a página carrega, independente de login. */
  wireStaticUI(){
    if(this._uiPronta) return;
    this._uiPronta = true;
    window.addEventListener('hashchange', ()=>this.render());
    document.getElementById('menuToggle').addEventListener('click', ()=>{
      document.getElementById('sidebar').classList.toggle('open');
    });
    this._wireSidebarCollapseToggle();
    document.getElementById('btnSobreFormula').addEventListener('click', ()=>Modal.open('modalFormula'));
    document.getElementById('btnNotificacoes').addEventListener('click', ()=>this.abrirNotificacoes());
    document.getElementById('modalGeral').addEventListener('click', (e)=>{ if(e.target.id==='modalGeral') Modal.closeCustom(); });
    document.getElementById('modalFormula').addEventListener('click', (e)=>{ if(e.target.id==='modalFormula') Modal.close('modalFormula'); });
  },

  /**
   * Botão de ocultar/mostrar o menu lateral (pedido da usuária, para
   * ganhar espaço de tela) — só existe em telas maiores (no celular o menu
   * já é escondido por padrão e usa o menu-toggle/hambúrguer). A
   * preferência fica lembrada entre visitas via localStorage — puramente
   * visual, nunca afeta dados; se o navegador bloquear localStorage (aba
   * anônima etc.), o botão continua funcionando, só não lembra na próxima
   * visita.
   */
  _wireSidebarCollapseToggle(){
    const btn = document.getElementById('sidebarCollapseToggle');
    const appShell = document.getElementById('appShell');
    if(!btn || !appShell) return;
    let colapsado = false;
    try{ colapsado = localStorage.getItem('flynow_sidebar_colapsado') === '1'; }catch(e){ /* localStorage indisponível — começa expandido */ }
    const aplicar = ()=>{
      appShell.classList.toggle('sidebar-hidden', colapsado);
      btn.textContent = colapsado ? '»' : '«';
      btn.title = colapsado ? 'Mostrar menu lateral' : 'Ocultar menu lateral';
      btn.setAttribute('aria-label', btn.title);
    };
    aplicar();
    btn.addEventListener('click', ()=>{
      colapsado = !colapsado;
      try{ localStorage.setItem('flynow_sidebar_colapsado', colapsado ? '1' : '0'); }catch(e){ /* ignora — só não lembra na próxima visita */ }
      aplicar();
    });
  },

  /**
   * Chamado pelo Auth logo depois de confirmar a sessão e carregar o
   * perfil (empresa + papel). Só a partir daqui os dados da empresa são
   * buscados no banco — nada é carregado antes do login.
   */
  async iniciarAposLogin(){
    if(this._entrando){
      console.log('[App] iniciarAposLogin() já estava em andamento — ignorando chamada duplicada.');
      return;
    }
    this._entrando = true;
    try{
      console.log('[App] iniciarAposLogin() chamado.');
      this.wireStaticUI();
      const root = document.getElementById('viewRoot');
      root.innerHTML = `<div class="card"><p class="small-muted">Carregando dados da empresa…</p></div>`;

      // Timeout de segurança: se o banco não responder em 15s, mostra um
      // erro claro em vez de deixar a tela "carregando" para sempre (o que
      // parece uma tela em branco para quem não está olhando o console).
      const timeoutMs = 15000;
      const timeout = new Promise((_, rej)=>setTimeout(()=>rej(new Error('TIMEOUT: Store.init() não respondeu em '+timeoutMs+'ms')), timeoutMs));

      try{
        console.log('[App] Chamando Store.init()…');
        await Promise.race([Store.init(), timeout]);
        console.log('[App] Store.init() concluído com sucesso.', Store.get());
      }catch(e){
        console.error('[App] Falha em Store.init():', e);
        root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Não foi possível carregar os dados da empresa agora (${escapeHtml(e && e.message ? e.message : 'erro desconhecido')}). Recarregue a página (Ctrl+Shift+R) ou tente novamente em instantes.</span></div>`;
        return;
      }
      console.log('[App] Montando menu e renderizando…');
      this.montarMenu();
      if(!location.hash) location.hash = '#/dashboard';
      this.render();
      console.log('[App] Render inicial concluído.');
    }finally{
      this._entrando = false;
    }
  },

  /**
   * Marca interna (barra lateral) — Fase 4, parte 79. Pedido da Mayara:
   * "no lugar da logo da flynow fique a logo do cliente... onde tem
   * FLYNOW GESTÃO fique o nome do cliente e onde tem o nome do cliente
   * fique flynow gestão". Ou seja, inverte os dois textos e troca a
   * logo — cadastrados em Configurações Gerais → Dados da empresa
   * (Store.meta.logoSistemaUrl/empresa). Sem logo cadastrada, continua
   * mostrando a logo padrão da FLYNOW (nunca fica vazio). Chamado uma
   * vez no login (depois que Store.init() já carregou meta) e de novo
   * sempre que a logo/nome mudam em Configurações Gerais.
   */
  atualizarMarcaSidebar(){
    const meta = Store.get().meta;
    const logo = document.getElementById('sidebarLogo');
    if(logo) logo.src = meta.logoSistemaUrl || FLYNOW_LOGO_BASE64;
    // Fase 4, parte 82 — pedido da Mayara: a logo própria da empresa
    // (diferente da logo padrão da FLYNOW, que é um logotipo largo e não
    // cairia bem redondo) fica maior e redonda aqui, igual já acontece na
    // vitrine pública (ver .logo-chip-personalizada em css/styles.css).
    const chip = document.getElementById('sidebarLogoChip');
    if(chip) chip.classList.toggle('logo-chip-personalizada', !!meta.logoSistemaUrl);
    const titulo = document.getElementById('sidebarMarcaTitulo');
    if(titulo) titulo.textContent = meta.empresa || (Auth.state && Auth.state.empresaNome) || 'FLYNOW GESTÃO';
    const subtitulo = document.getElementById('sidebarEmpresaNome');
    if(subtitulo) subtitulo.textContent = 'FLYNOW GESTÃO';
  },

  montarMenu(){
    const nav = document.getElementById('sidebarNav');
    // Cada papel enxerga um menu diferente — reforço VISUAL apenas. Quem
    // garante de verdade que um Atendente não acessa dado de Financeiro,
    // ou que ninguém vê empresa de outro tenant, é o RLS no banco
    // (sql/008_..., sql/009_...), nunca este "if" no front.
    const papel = Auth.state && Auth.state.papel;
    // Ajuste pós-7.3 — "Usuários" (Gerente/Admin) entra DENTRO do grupo
    // "Configurações" (mesmo rótulo de "Configurações Gerais"), em vez de
    // formar um grupo próprio — por isso clonamos NAV_GROUPS e injetamos
    // o item no grupo certo, ao invés de simplesmente concatenar um novo
    // grupo (que criaria um segundo cabeçalho ou nenhum, dependendo do rótulo).
    const comUsuarios = papel==='flynow_admin' || papel==='company_admin';
    let baseGroups = NAV_GROUPS;
    if(comUsuarios){
      baseGroups = NAV_GROUPS.map(g=>g.label==='Configurações' ? { ...g, items: [...g.items, ITEM_USUARIOS] } : g);
    }
    let grupos;
    if(papel==='flynow_admin') grupos = [...baseGroups, ADMIN_NAV_GROUP];
    else if(papel==='company_admin') grupos = baseGroups;
    else if(papel==='company_user') grupos = ATENDENTE_NAV_GROUPS;
    else grupos = NAV_GROUPS;
    // Personalizar menu (Fase 4, parte 48) — pedido da usuária: "gostaria
    // nas configurações gerais eu podesse ocutar algumas abas que não
    // usa". Só se aplica ao menu completo (Dono/Gerente, acima) — nunca
    // ao menu do Atendente de caixa (ATENDENTE_NAV_GROUPS), que já é uma
    // lista curta e fixa controlada por papel, não por preferência
    // pessoal. "dashboard"/"config" são filtrados fora da lista aqui
    // também (defesa extra — Store.alternarAbaOculta já impede os dois de
    // entrarem na lista, mas um dado antigo/editado direto no banco não
    // deveria conseguir esconder a única porta de volta às Configurações).
    if(papel!=='company_user'){
      const state = Store.get();
      const ocultas = new Set((state.meta.abasOcultas||[]).filter(r=>r!=='dashboard' && r!=='config'));
      if(ocultas.size>0){
        grupos = grupos
          .map(g=>({ ...g, items: g.items.filter(it=>!ocultas.has(it.rota)) }))
          .filter(g=>g.items.length>0);
      }
    }
    const itemHtml = item => `
        <div class="nav-item" data-rota="${item.rota}" onclick="App.navigate('${item.rota}')">
          <span class="ic">${item.ic}</span>
          <span>${item.label}</span>
          ${item.badge ? `<span class="badge-count" id="badgeNav_${item.rota}" style="display:none;"></span>` : ''}
        </div>
      `;
    // Pedido da usuária (Fase 4, parte 37): cada grupo do menu (label) ganha
    // uma setinha pra recolher/expandir, pra ficar "mais organizado" — o
    // estado de cada grupo fica lembrado entre visitas (mesmo padrão já
    // usado no botão de ocultar o menu inteiro, ver _wireSidebarCollapseToggle),
    // sempre expandido por padrão na primeira vez. Grupos sem label (ex: o
    // topo do menu do Atendente) continuam sem cabeçalho nenhum, como já era.
    nav.innerHTML = grupos.map(grupo=>{
      if(!grupo.label) return grupo.items.map(itemHtml).join('');
      const colapsado = this._grupoColapsado(grupo.label);
      return `
      <div class="nav-group-label" onclick="App.toggleNavGrupo('${grupo.label}')">
        <span>${grupo.label}</span>
        <span class="nav-group-chevron">${colapsado ? '▸' : '▾'}</span>
      </div>
      <div class="nav-group-items${colapsado ? ' colapsado' : ''}">
        ${grupo.items.map(itemHtml).join('')}
      </div>
    `;
    }).join('');
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active', n.dataset.rota===this.rotaAtual));
  },

  _grupoColapsado(label){
    try{ return localStorage.getItem('flynow_nav_grupo_colapsado_'+label) === '1'; }
    catch(e){ return false; }
  },

  toggleNavGrupo(label){
    const novoColapsado = !this._grupoColapsado(label);
    try{ localStorage.setItem('flynow_nav_grupo_colapsado_'+label, novoColapsado ? '1' : '0'); }
    catch(e){ /* ignora — só não lembra na próxima visita */ }
    this.montarMenu();
  },

  navigate(rota, param){
    location.hash = param ? `#/${rota}/${param}` : `#/${rota}`;
  },

  parseHash(){
    const partes = (location.hash || '#/dashboard').replace('#/','').split('/');
    return { rota: partes[0] || 'dashboard', param: partes[1] || null };
  },

  render(){
    const {rota, param} = this.parseHash();
    // Pedido da usuária: "toda vida que seleciona um item, ele sobe pra
    // início da página" — qualquer clique que chame App.rerender() (ex:
    // marcar/desmarcar uma pílula na lista do Catálogo, salvar um campo)
    // passa por aqui também, e antes SEMPRE rolava a tela pro topo, mesmo
    // ficando na mesma tela. Agora só rola pro topo quando a ROTA (ou o
    // parâmetro, ex: abrir outro produto) realmente muda — uma
    // atualização da MESMA tela preserva a posição de rolagem de onde a
    // pessoa estava.
    const mudouRota = rota !== this.rotaAtual || param !== this.paramAtual;
    this.rotaAtual = rota;
    this.paramAtual = param;
    document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active', n.dataset.rota===rota));
    document.getElementById('sidebar').classList.remove('open');
    // Fase 4, parte 79 — mantém a marca da barra lateral (logo/nome) sempre
    // em dia com o Store, sem precisar lembrar de chamar isso em cada
    // lugar que muda a logo/nome da empresa (basta um App.rerender()).
    this.atualizarMarcaSidebar();
    const [titulo, sub] = TITULOS[rota] || ['FLYNOW GESTÃO',''];
    document.getElementById('topbarTitulo').textContent = titulo;
    document.getElementById('topbarSub').textContent = sub;

    const root = document.getElementById('viewRoot');
    root.innerHTML = '';
    if(mudouRota) window.scrollTo({top:0});

    // Guarda de rota do Atendente de caixa (Etapa 6.2) — reforço visual;
    // a proteção real é o RLS (sql/009_etapa6_usuarios_papeis.sql), que
    // bloqueia a LEITURA/ESCRITA dos dados mesmo que alguém contorne
    // esta checagem digitando o hash direto na barra de endereço.
    if(Auth.state && Auth.state.papel==='company_user' && !ATENDENTE_ROTAS_PERMITIDAS.includes(rota)){
      root.innerHTML = `<div class="note-box error"><span class="icon">🔒</span><span>Seu acesso é de Colaborador — esta área não está disponível para o seu usuário. Fale com o Gerente da empresa se precisar de acesso.</span></div>`;
      this.atualizarBadges();
      return;
    }

    try{
      switch(rota){
        case 'dashboard': renderDashboard(root); break;
        case 'entradas': renderEntradas(root); break;
        case 'orcamentos': param ? renderOrcamentoDetalhe(root, param) : renderOrcamentos(root); break;
        case 'saidas': renderSaidas(root); break;
        case 'categorias': renderCategorias(root); break;
        case 'planejado': renderPlanejadoXRealizado(root); break;
        case 'clientes': renderClientes(root); break;
        case 'cartoes': renderCartoes(root); break;
        // "vendas" não é mais uma tela separada (Ajuste 7 — fundida com Entradas):
        // mantido como alias para não quebrar links/atalhos antigos com #/vendas.
        case 'vendas': renderEntradas(root); break;
        case 'fiados': renderFiados(root); break;
        case 'contratos': renderContratos(root); break;
        case 'caixinhas': renderCaixinhas(root); break;
        case 'insumos': renderInsumos(root); break;
        case 'fichas': param ? renderFichaDetalhe(root, param) : renderFichas(root); break;
        case 'combos': param ? renderComboDetalhe(root, param) : renderCombos(root); break;
        case 'movimentacoes-estoque': renderMovimentacoesEstoque(root); break;
        case 'controle-estoque': renderControleEstoque(root); break;
        case 'lista-compras': renderListaCompras(root); break;
        case 'servicos': param ? renderServicoDetalhe(root, param) : renderServicos(root); break;
        case 'custos-fixos': renderCustosFixos(root); break;
        case 'taxas': renderTaxas(root); break;
        case 'precificacao': param ? renderPrecificacaoDetalhe(root, param) : renderPrecificacao(root); break;
        case 'simulador': renderSimulador(root, param); break;
        case 'analise': renderAnalise(root); break;
        case 'relatorios': renderRelatorios(root, param); break;
        case 'config': renderConfig(root); break;
        // ---------------- Fase 4, parte 37 — Catálogo Online (tela própria) ----------------
        case 'catalogo': param ? renderCatalogoProduto(root, param) : renderCatalogo(root); break;
        // Fase 4, parte 76 — ferramenta de juntar produtos em cores.
        case 'catalogoMesclarCores': renderCatalogoMesclarCores(root, param); break;
        // ---------------- Etapa 6.2 — Usuários da empresa (Gerente) ----------------
        case 'usuarios': this._entrarAreaGerente(root, ()=>renderUsuarios(root)); break;
        // ---------------- Etapa 6.1 — Admin Flynow ----------------
        case 'admin': this._entrarAreaAdmin(root, ()=>renderAdminDashboard(root)); break;
        case 'admin-empresas': this._entrarAreaAdmin(root, ()=> param ? renderAdminEmpresaDetalhe(root, param) : renderAdminEmpresas(root)); break;
        case 'admin-planos': this._entrarAreaAdmin(root, ()=>renderAdminPlanos(root)); break;
        default: renderDashboard(root);
      }
    }catch(e){
      console.error(e);
      root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Ocorreu um erro ao carregar esta tela. Detalhes no console do navegador.</span></div>`;
    }
    this.atualizarBadges();
  },

  /**
   * Guarda de rota do Admin Flynow (Etapa 6.1). Bloqueia visualmente
   * quem não é flynow_admin — mas isso é só REFORÇO: a proteção real é
   * o RLS (is_flynow_admin() nas policies de plans/plan_features/
   * companies/users/admin_audit_logs). Mesmo que alguém contorne esta
   * checagem no navegador, o banco continua recusando os dados de
   * outras empresas.
   *
   * Carrega o AdminStore sob demanda (só na primeira vez que uma rota
   * admin é acessada) — o Store principal (dados da própria empresa)
   * não é alterado nem duplicado por isso.
   */
  async _entrarAreaAdmin(root, callback){
    if(!Auth.state || Auth.state.papel !== 'flynow_admin'){
      root.innerHTML = `<div class="note-box error"><span class="icon">🔒</span><span>Esta área é exclusiva da equipe FLYNOW Consultoria. Se você acredita que deveria ter acesso, entre em contato com o suporte.</span></div>`;
      return;
    }
    if(AdminStore._state){ callback(); return; }
    root.innerHTML = `<div class="card"><p class="small-muted">Carregando dados administrativos…</p></div>`;
    try{
      await AdminStore.init();
      callback();
    }catch(e){
      console.error('[App] Falha ao carregar AdminStore:', e);
      root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Não foi possível carregar os dados administrativos agora (${escapeHtml(e && e.message ? e.message : 'erro desconhecido')}). Tente novamente em instantes.</span></div>`;
    }
  },

  /**
   * Guarda de rota da tela de Usuários (Etapa 6.2) — visível só para
   * Gerente (company_admin) e flynow_admin. A permissão real de
   * verdade (quem pode CRIAR um usuário) é checada de novo, do zero,
   * dentro de api/criar-usuario.js — esta checagem aqui é só para não
   * mostrar a tela para quem não deveria nem vê-la.
   */
  _entrarAreaGerente(root, callback){
    const papel = Auth.state && Auth.state.papel;
    if(papel!=='company_admin' && papel!=='flynow_admin'){
      root.innerHTML = `<div class="note-box error"><span class="icon">🔒</span><span>Esta área é exclusiva do Gerente da empresa.</span></div>`;
      return;
    }
    callback();
  },

  rerender(){ this.render(); },

  atualizarBadges(){
    const state = Store.get();
    const naoLidas = Store.notificacoesNaoLidas().length;
    document.getElementById('notifCount').textContent = naoLidas>0 ? naoLidas : '';
    const badgeFichas = document.getElementById('badgeNav_fichas');
    if(badgeFichas){
      const emAviso = new Set([
        ...state.fichas.filter(f=>f.avisoCustoAlterado).map(f=>f.id),
        ...Calc.produtosComEstoqueBaixo(state.fichas).map(f=>f.id),
        // Ajuste 19, ponto 3 — vencimento próximo (15 dias) some junto no
        // mesmo aviso do menu, mesmo princípio já usado para estoque baixo.
        ...Calc.produtosComVencimentoProximo(state.fichas).map(f=>f.id)
      ]);
      badgeFichas.style.display = emAviso.size>0 ? 'inline-block' : 'none';
      badgeFichas.textContent = emAviso.size;
    }
    // Etapa 7.1/7.2 — mesmo alerta de estoque baixo que já existia só para
    // Produtos, agora também para Insumos (que passaram a ter saldo real).
    const badgeInsumos = document.getElementById('badgeNav_insumos');
    if(badgeInsumos){
      const emAvisoInsumos = new Set([
        ...Calc.insumosComEstoqueBaixo(state.insumos).map(i=>i.id),
        ...Calc.insumosComVencimentoProximo(state.insumos).map(i=>i.id)
      ]);
      badgeInsumos.style.display = emAvisoInsumos.size>0 ? 'inline-block' : 'none';
      badgeInsumos.textContent = emAvisoInsumos.size;
    }
    // Ajuste pós-7.2, parte 3 — quantos itens (produto de revenda ou insumo)
    // estão precisando de compra agora, para o usuário ver de relance no menu.
    const badgeListaCompras = document.getElementById('badgeNav_lista-compras');
    if(badgeListaCompras){
      const qtd = typeof _itensParaListaCompras==='function'
        ? _itensParaListaCompras().filter(it=>(Calc.quantidadeParaComprar(it)||0)>0).length
        : 0;
      badgeListaCompras.style.display = qtd>0 ? 'inline-block' : 'none';
      badgeListaCompras.textContent = qtd;
    }
  },

  abrirNotificacoes(){
    const state = Store.get();
    const lista = state.notificacoes.slice(0,20);
    const html = `
      <button class="modal-close" onclick="Modal.closeCustom()">×</button>
      <h3>Notificações</h3>
      ${lista.length===0 ? '<p class="small-muted">Nenhuma notificação por enquanto.</p>' : lista.map(n=>`
        <div class="alert-card nivel-${n.tipo==='insumo'?'atencao':'info'}" style="${n.lida?'opacity:.55;':''}">
          <div class="alert-titulo">${fmtData(n.data)}</div>
          <div class="alert-msg">${escapeHtml(n.mensagem)}</div>
          ${!n.lida ? `<button class="btn btn-secondary btn-sm" style="margin-top:8px;" onclick="Store.marcarNotificacaoLida('${n.id}');App.abrirNotificacoes();App.atualizarBadges();">Marcar como lida</button>` : ''}
        </div>
      `).join('')}
    `;
    Modal.openCustom(html);
  }
};

/* ---------------------------------------------------------------------
   Helper compartilhado: calcula a precificação de TODAS as fichas
   técnicas de uma vez (usado por dashboard, análise, relatórios e
   exportação). Fica aqui (e não em calculos.js) porque combina dados
   de várias partes do Store — é orquestração, não fórmula.
--------------------------------------------------------------------- */
function obterPrecificacoesTodasFichas(){
  const state = Store.get();
  const insumosPorId = {};
  state.insumos.forEach(i=>{ insumosPorId[i.id] = i; });
  const custosFixosTotal = Calc.totalCustosFixos(state.custosFixos);
  return state.fichas.map(ficha=>({
    ficha,
    resultado: Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state.taxas, custosFixosTotal, state.fichas)
  }));
}

/**
 * Mesmo papel de obterPrecificacoesTodasFichas, mas para Serviços (ajuste de
 * metodologia — Precificação de Serviços, ver sql/020). Fica separada (não
 * misturada na função acima) de propósito: Dashboard, Análise, Alertas e
 * Excel completo já esperam `{ficha, resultado}` só de produtos — misturar
 * serviços ali exigiria adaptar cada uma dessas telas, fora do escopo deste
 * ajuste (que pediu só a precificação de serviços em si). Por ora, só a
 * tela de Precificação usa isto (ver render-precificacao.js).
 */
function obterPrecificacoesTodosServicos(){
  const state = Store.get();
  const insumosPorId = {};
  state.insumos.forEach(i=>{ insumosPorId[i.id] = i; });
  const custosFixosTotal = Calc.totalCustosFixos(state.custosFixos);
  return state.servicos.map(servico=>({
    servico,
    resultado: Calc.calcularPrecificacaoServico(servico, insumosPorId, state.taxas, custosFixosTotal, state.servicos)
  }));
}

// O App não inicia mais sozinho no carregamento da página: quem dispara
// App.iniciarAposLogin() é o Auth, depois de confirmar sessão + empresa.
