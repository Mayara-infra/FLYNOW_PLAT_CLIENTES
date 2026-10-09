/* =====================================================================
   Smoke test (navegador real) da NOVA lista de 6 ajustes pedida pela
   usuária logo depois da entrega do Ajuste 8. Cobre:
   1. "Nova entrada" puxa a categoria automaticamente do cadastro do
      produto escolhido (e não sobrescreve uma categoria já escolhida
      manualmente).
   2. Botão de excluir usuário aparece para Gerente/Admin (Colaborador).
   3. Categoria do produto é uma lista suspensa (select) alimentada por
      state.categoriasProduto, tanto no cadastro quanto na edição; tela
      de Categorias tem a seção "Categorias de produto" com cadastro.
   4. Botão/modal de novo produto usa "Cadastre seu produto".
   5. Custos Fixos tem campo de data de vencimento e mostra o aviso na
      listagem quando perto/atrasado.
   6. Menu lateral reorganizado nos 6 grupos pedidos.
   (Os testes de Store/cálculo ficam em tests/test-ajuste9-lista6-store.js.)
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('dialog', dialog => dialog.accept());
  page.on('console', msg => {
    if(msg.type()==='error' && !msg.text().includes('ERR_TUNNEL_CONNECTION_FAILED') && !msg.text().includes('Failed to load resource')){
      pageErrors.push('[console.error] ' + msg.text());
    }
  });

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    window._sb = () => ({
      from(){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    Store._state = {
      meta:{ empresa:'Donana Lanchonete', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[],
      fichas:[
        { id:'ficha-coca', nome:'Coca-Cola 350ml', categoria:'Bebidas', unidadeVenda:'1 unidade',
          custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, itens:[], tipoProduto:'revenda',
          precoCompra:3, precoAtual:6, margemDesejadaPct:30, volumeVendidoMensal:null,
          estoqueQtd:20, estoqueMinimo:5, estoqueMaximo:50, estoqueReporEm:5,
          codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      categoriasProduto: [
        { id:'catp-bebidas', nome:'Bebidas', criadoEm:new Date().toISOString() },
        { id:'catp-salgados', nome:'Salgados', criadoEm:new Date().toISOString() }
      ],
      custosFixos:[
        { id:'cf-aluguel', categoria:'Aluguel', descricao:'Loja', valorMensal:1200, dataVencimento: (()=>{ const d=new Date(); d.setDate(d.getDate()+3); return d.toISOString().substring(0,10); })() },
        { id:'cf-internet', categoria:'Internet', descricao:'', valorMensal:150, dataVencimento: null }
      ],
      taxas:[], notificacoes:[],
      categorias:[ {id:'cat-vendas-servicos', nome:'Venda de serviços', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString()} ],
      entradas:[], saidas:[], planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa: [
        { id:'user-gerente-1', nome:'Dona Ana (Gerente)', email:'ana@donana.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null },
        { id:'user-colab-1', nome:'Zeca', email:'zeca@donana.com', papel:'company_user', funcao:'Caixa', criadoEm:new Date().toISOString(), ultimoAcesso:null }
      ],
      lojas:[], movimentosEstoque:[]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (6) Menu lateral reorganizado ============
     Fase 4, parte 37 — cada grupo ganhou uma setinha pra recolher/expandir
     (ver tests/test-sidebar-grupos-colapsaveis.js), então o rótulo de cada
     grupo agora tem 2 <span> dentro de ".nav-group-label" (o nome + a seta),
     e os itens do grupo moraram pra dentro de um ".nav-group-items" — daí
     ler pelo primeiro <span> e olhar dentro desse container, em vez de
     comparar o texto inteiro do rótulo e andar pelos "irmãos" direto. */
  const menu = await page.evaluate(() => {
    const grupos = [...document.querySelectorAll('.nav-group-label')].map(g=>g.querySelector('span').textContent);
    const rotasDoGrupo = (nomeGrupo)=>{
      const label = [...document.querySelectorAll('.nav-group-label')].find(g=>g.querySelector('span').textContent===nomeGrupo);
      if(!label) return null;
      const itens = label.nextElementSibling;
      if(!itens || !itens.classList.contains('nav-group-items')) return null;
      return [...itens.querySelectorAll('.nav-item')].map(el=>el.dataset.rota);
    };
    return {
      grupos,
      painelGerencial: rotasDoGrupo('Painel Gerencial'),
      fluxoCaixa: rotasDoGrupo('Fluxo de Caixa'),
      estoque: rotasDoGrupo('Estoque'),
      precificacao: rotasDoGrupo('Precificação'),
      cadastros: rotasDoGrupo('Cadastros'),
      configuracoes: rotasDoGrupo('Configurações')
    };
  });
  check('Menu tem os 6 grupos, na ordem pedida', JSON.stringify(menu.grupos)===JSON.stringify(['Painel Gerencial','Fluxo de Caixa','Estoque','Precificação','Cadastros','Configurações']));
  check('"Painel Gerencial" tem Dashboard, 4 Caixinhas, Contratos, Análise Gerencial e Relatórios', JSON.stringify(menu.painelGerencial)===JSON.stringify(['dashboard','caixinhas','contratos','analise','relatorios']));
  // Fase 4, parte 85 — "Vendas" (orçamentos) entrou como 3º item de "Fluxo
  // de Caixa", ver js/render-orcamentos.js.
  check('"Fluxo de Caixa" tem Entradas, Saídas e Vendas (orçamentos)', JSON.stringify(menu.fluxoCaixa)===JSON.stringify(['entradas','saidas','orcamentos']));
  check('"Estoque" continua com as 5 telas de sempre', JSON.stringify(menu.estoque)===JSON.stringify(['fichas','insumos','movimentacoes-estoque','controle-estoque','lista-compras']));
  check('"Precificação" tem Taxas, Fichas Técnicas, Precificação e Simulador (sem Serviços)', JSON.stringify(menu.precificacao)===JSON.stringify(['taxas','fichas','precificacao','simulador']));
  // Pedido da usuária — cadastro de Cartões, usado nas Compras no cartão (ver
  // sql/023), entrou como o 6º item de "Cadastros" (Calc.parcelasCompraCartao).
  // "catalogo" (Fase 4, parte 37) entrou depois, como 7º item — ver
  // js/render-catalogo.js.
  check('"Cadastros" tem Categorias, Custos Fixos, Planejado, Serviços, Clientes, Cartões e Catálogo', JSON.stringify(menu.cadastros)===JSON.stringify(['categorias','custos-fixos','planejado','servicos','clientes','cartoes','catalogo']));
  check('"Configurações" (Gerente) tem Configurações Gerais + Usuários no MESMO grupo', JSON.stringify(menu.configuracoes)===JSON.stringify(['config','usuarios']));

  /* ============ (1) Categoria de entrada puxada do cadastro ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => abrirFormLancamento());
  await page.waitForTimeout(100);
  await page.selectOption('#lc_item', 'ficha-coca');
  await page.waitForTimeout(100);
  const categoriaAutoSelecionada = await page.evaluate(() => {
    const sel = document.getElementById('lc_categoria');
    const opt = sel.options[sel.selectedIndex];
    return opt ? opt.textContent : null;
  });
  check('Ao escolher um produto, a categoria da entrada é preenchida automaticamente com a categoria do produto (Bebidas)', categoriaAutoSelecionada==='Bebidas');
  check('A categoria "Bebidas" foi criada nas categorias de entrada (cadastro)', await page.evaluate(() => Store.get().categorias.some(c=>c.tipo==='entrada' && c.nome==='Bebidas')));

  // Escolher a categoria manualmente e trocar de produto de novo NÃO deve sobrescrever.
  await page.selectOption('#lc_categoria', 'cat-vendas-servicos');
  await page.evaluate(() => { document.getElementById('lc_item').value=''; _lanc_mudarItem(); });
  await page.selectOption('#lc_item', 'ficha-coca');
  await page.waitForTimeout(100);
  const categoriaAposEscolhaManual = await page.evaluate(() => document.getElementById('lc_categoria').value);
  check('Categoria escolhida manualmente NÃO é sobrescrita ao reselecionar o mesmo produto', categoriaAposEscolhaManual==='cat-vendas-servicos');
  await page.evaluate(() => Modal.closeCustom());

  /* ============ (3)+(4) Categoria de produto (select) + "Cadastre seu produto" ============ */
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);
  const botaoNovoProduto = await page.locator('button:has-text("Cadastre seu produto")').first().textContent();
  check('Botão da lista de produtos usa "Cadastre seu produto"', /Cadastre seu produto/.test(botaoNovoProduto));
  await page.evaluate(() => abrirFormNovaFicha());
  await page.waitForTimeout(100);
  const modalTitulo = await page.evaluate(() => document.querySelector('#modalGeralBox h3').textContent);
  check('Modal de novo produto tem o título "Cadastre seu produto"', modalTitulo==='Cadastre seu produto');
  const opcoesCategoriaNova = await page.evaluate(() => [...document.getElementById('nf_categoria').options].map(o=>o.textContent));
  check('Categoria do novo produto é um SELECT com as categorias cadastradas (Bebidas/Salgados)', opcoesCategoriaNova.includes('Bebidas') && opcoesCategoriaNova.includes('Salgados'));
  await page.evaluate(() => Modal.closeCustom());

  await page.evaluate(() => { location.hash = '#/fichas/ficha-coca'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => abrirEditarFicha('ficha-coca'));
  await page.waitForTimeout(100);
  const categoriaEdicaoEhSelect = await page.evaluate(() => document.getElementById('ef_categoria').tagName);
  const categoriaEdicaoSelecionada = await page.evaluate(() => document.getElementById('ef_categoria').value);
  check('Categoria na edição do produto também é um SELECT', categoriaEdicaoEhSelect==='SELECT');
  check('Categoria na edição já vem com a categoria atual do produto selecionada (Bebidas)', categoriaEdicaoSelecionada==='Bebidas');
  await page.evaluate(() => Modal.closeCustom());

  /* ============ (3) Tela de Categorias tem a seção "Categorias de produto" ============ */
  await page.evaluate(() => { location.hash = '#/categorias'; });
  await page.waitForTimeout(150);
  const textoCategorias = await page.locator('#viewRoot').innerText();
  check('Tela de Categorias mostra a seção "Categorias de produto"', /Categorias de produto/.test(textoCategorias));
  check('Tela de Categorias lista "Bebidas" e "Salgados" nas categorias de produto', /bebidas/i.test(textoCategorias) && /salgados/i.test(textoCategorias));

  /* ============ (2) Excluir usuário — botão para Gerente/Admin ============ */
  await page.evaluate(() => { location.hash = '#/usuarios'; });
  await page.waitForTimeout(150);
  check('Colaborador tem botão de excluir usuário', await page.evaluate(() => !!document.querySelector('button[onclick*="excluirUsuarioEmpresa(\'user-colab-1\'"]')));
  check('Gerente (você mesmo) NÃO tem botão de excluir a si mesmo', await page.evaluate(() => {
    const linhaGerente = [...document.querySelectorAll('tbody tr')].find(tr=>tr.textContent.includes('Dona Ana'));
    return linhaGerente && !linhaGerente.querySelector('button[onclick*="excluirUsuarioEmpresa"]');
  }));
  await page.evaluate(() => {
    Store.excluirUsuarioEmpresa = async (id) => { Store._state.usuariosEmpresa = Store._state.usuariosEmpresa.filter(u=>u.id!==id); return {ok:true}; };
  });
  await page.evaluate(() => excluirUsuarioEmpresa('user-colab-1','Zeca'));
  await page.waitForTimeout(150);
  const textoUsuariosDepois = await page.locator('#viewRoot').innerText();
  check('Depois de excluir, o Colaborador some da listagem', !/Zeca/.test(textoUsuariosDepois));

  /* ============ (5) Custos Fixos — data de vencimento + aviso ============ */
  await page.evaluate(() => { location.hash = '#/custos-fixos'; });
  await page.waitForTimeout(150);
  const textoCustosFixos = await page.locator('#viewRoot').innerText();
  check('Custo fixo perto do vencimento (3 dias) mostra aviso na listagem', /em 3d|vence hoje|atrasado/i.test(textoCustosFixos));
  await page.evaluate(() => abrirFormCustoFixo());
  await page.waitForTimeout(100);
  // Fase 4/parte 43 — o campo de data única virou "Dia do vencimento"
  // (dia fixo do mês, recalculado sozinho todo mês — ver render-custosfixos.js).
  check('Formulário de novo custo fixo tem o campo de dia do vencimento', await page.evaluate(() => !!document.getElementById('cf_diaVencimento')));
  await page.evaluate(() => Modal.closeCustom());

  // Alertas: Análise Gerencial deve listar o alerta de vencimento próximo.
  await page.evaluate(() => { location.hash = '#/analise'; });
  await page.waitForTimeout(150);
  const textoAnalise = await page.locator('#viewRoot').innerText();
  check('Análise Gerencial de Produtos lista o alerta de custo fixo perto do vencimento (Aluguel)', /Aluguel/.test(textoAnalise) && /vencimento/i.test(textoAnalise));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Nova lista de 6 ajustes pós-Ajuste 8, render/UI) ===');
  let allOk = true;
  checks.forEach(c=>{
    console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
    if(!c.ok) allOk = false;
  });
  if(pageErrors.length){
    console.log('\n--- Erros de página capturados ---');
    pageErrors.forEach(e=>console.log(e));
  }
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');
  await browser.close();
  process.exitCode = allOk ? 0 : 1;
})().catch(async e=>{
  console.error('ERRO NO TESTE:', e);
  process.exitCode = 1;
});
