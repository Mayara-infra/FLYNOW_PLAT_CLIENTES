/* =====================================================================
   Smoke test (navegador real) da lista de 6 ajustes pedida pela usuária
   depois da entrega da Etapa 7 Ajustes, parte 3. Cobre:
   1. "Fichas Técnicas" de volta como atalho dentro do menu Precificação
      (além de "Produtos" em Estoque — mesma tela, dois atalhos).
   2. Produto de revenda não mostra a seção de Insumos; Custos adicionais
      mostra Embalagem, Taxas e Outros (só Frete some — o custo de compra,
      frete incluso, já está em "Compra e venda"; ver parte 73).
   3. Filtro por tipo na lista de Produtos.
   4. Margem de lucro exibida na tela de Precificação é sobre o custo.
   5. Botões de exportar PDF/Excel na Lista de Compras existem.
   (O ponto 6 — caixinha gera Saída real — já é coberto no teste de
   Store, tests/test-ajuste8-precificacao-caixinhas-store.js.)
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
        { id:'ficha-espetinho', nome:'Espetinho de frango', categoria:'Espetinho', unidadeVenda:'1 unidade',
          custosAdicionais:{embalagem:1,frete:0,taxas:0,outros:2}, itens:[], tipoProduto:'fabricado',
          precoCompra:null, precoAtual:10, margemDesejadaPct:50, volumeVendidoMensal:null,
          estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, estoqueReporEm:null,
          codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() },
        { id:'ficha-coca', nome:'Coca-Cola 600ml', categoria:'Bebidas', unidadeVenda:'1 unidade',
          custosAdicionais:{embalagem:5,frete:3,taxas:0,outros:0}, itens:[], tipoProduto:'revenda',
          precoCompra:4, precoAtual:6.5, margemDesejadaPct:30, volumeVendidoMensal:null,
          estoqueQtd:2, estoqueMinimo:10, estoqueMaximo:50, estoqueReporEm:10,
          codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString() }
      ],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa: [{ id:'user-gerente-1', nome:'Dona Ana (Gerente)', email:'ana@donana.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }],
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

  /* ============ (1) "Fichas Técnicas" de volta em Precificação ============
     Fase 4, parte 37 — cada grupo ganhou uma setinha pra recolher/expandir,
     então ".nav-group-label" agora tem 2 <span> (nome + seta) e os itens do
     grupo ficam dentro de um ".nav-group-items" (ver
     tests/test-sidebar-grupos-colapsaveis.js). */
  const nav = await page.evaluate(() => {
    const grupos = [...document.querySelectorAll('.nav-group-label')].map(g=>g.querySelector('span').textContent);
    const estoqueLabel = [...document.querySelectorAll('.nav-group-label')].find(g=>g.querySelector('span').textContent==='Estoque');
    const precifLabel = [...document.querySelectorAll('.nav-group-label')].find(g=>g.querySelector('span').textContent==='Precificação');
    const rotasDoGrupo = (label)=>{
      const itens = label && label.nextElementSibling;
      if(!itens || !itens.classList.contains('nav-group-items')) return [];
      return [...itens.querySelectorAll('.nav-item')].map(el=>el.dataset.rota);
    };
    return { grupos, estoque: rotasDoGrupo(estoqueLabel), precificacao: rotasDoGrupo(precifLabel) };
  });
  check('Grupo "Estoque" continua com "fichas" (Produtos)', nav.estoque.includes('fichas'));
  check('Grupo "Precificação" agora também tem "fichas" (Fichas Técnicas) de volta', nav.precificacao.includes('fichas'));
  check('Só existe UM elemento com id badgeNav_fichas (sem id duplicado)', await page.evaluate(() => document.querySelectorAll('[id="badgeNav_fichas"]').length === 1));
  const labelFichasEmPrecificacao = await page.evaluate(() => {
    const precifLabel = [...document.querySelectorAll('.nav-group-label')].find(g=>g.querySelector('span').textContent==='Precificação');
    const itens = precifLabel && precifLabel.nextElementSibling;
    if(!itens) return null;
    const item = [...itens.querySelectorAll('.nav-item')].find(el=>el.dataset.rota==='fichas');
    return item ? item.textContent : null;
  });
  check('O atalho em Precificação usa o rótulo "Fichas Técnicas"', (labelFichasEmPrecificacao||'').includes('Fichas Técnicas'));

  /* ============ (2) Produto de revenda não mostra Insumos; custos só Taxas/Outros ============ */
  await page.evaluate(() => { location.hash = '#/fichas/ficha-coca'; });
  await page.waitForTimeout(200);
  let textoRevenda = await page.locator('#viewRoot').innerText();
  check('Ficha de revenda mostra a mensagem de que não usa insumos', /não usam insumos/i.test(textoRevenda));
  check('Ficha de revenda NÃO tem o botão de adicionar insumo', await page.evaluate(() => !document.querySelector('button[onclick*="abrirAdicionarInsumoFicha"]')));
  const camposCustoRevenda = await page.evaluate(() => [...document.querySelectorAll('.form-grid.cols-3 .field label')].map(l=>l.textContent));
  check('Custos adicionais da revenda mostram Embalagem, Taxas e Outros (Frete continua sem aparecer)', JSON.stringify(camposCustoRevenda)===JSON.stringify(['Embalagem','Taxas específicas deste produto','Outros']));

  await page.evaluate(() => { location.hash = '#/fichas/ficha-espetinho'; });
  await page.waitForTimeout(200);
  let textoFabricado = await page.locator('#viewRoot').innerText();
  check('Ficha fabricada continua mostrando a seção de Insumos normalmente', /Insumos deste produto/i.test(textoFabricado) && !/não usam insumos/i.test(textoFabricado));
  const camposCustoFabricado = await page.evaluate(() => [...document.querySelectorAll('.form-grid.cols-3 .field label')].map(l=>l.textContent));
  check('Custos adicionais do fabricado continuam com os 4 campos', JSON.stringify(camposCustoFabricado)===JSON.stringify(['Embalagem','Frete','Taxas específicas deste produto','Outros']));

  /* ============ (3) Filtro por tipo na lista de Produtos ============ */
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(200);
  let textoLista = await page.locator('#viewRoot').innerText();
  check('Lista de produtos (sem filtro) mostra os 2 produtos', /Espetinho de frango/.test(textoLista) && /Coca-Cola/.test(textoLista));
  await page.selectOption('#fi_filtroTipo', 'revenda');
  await page.waitForTimeout(150);
  const linhasTabelaRevenda = await page.evaluate(() => [...document.querySelectorAll('.data-table tbody tr')].map(tr=>tr.textContent));
  check('Filtro "Revenda" mostra só a Coca-Cola na tabela', linhasTabelaRevenda.length===1 && /Coca-Cola/.test(linhasTabelaRevenda[0]));
  await page.selectOption('#fi_filtroTipo', 'fabricado');
  await page.waitForTimeout(150);
  // Só olha as linhas da TABELA (não o texto todo da tela) porque o aviso de
  // "estoque baixo" no topo é global e continua citando a Coca-Cola mesmo
  // filtrando por Fabricado — isso é esperado, não faz parte do filtro.
  const linhasTabelaFabricado = await page.evaluate(() => [...document.querySelectorAll('.data-table tbody tr')].map(tr=>tr.textContent));
  check('Filtro "Fabricado" mostra só o Espetinho na tabela', linhasTabelaFabricado.length===1 && /Espetinho de frango/.test(linhasTabelaFabricado[0]) && !/Coca-Cola/.test(linhasTabelaFabricado[0]));

  /* ============ (4) Margem em Precificação é sobre o custo ============ */
  await page.evaluate(() => { location.hash = '#/precificacao/ficha-espetinho'; });
  await page.waitForTimeout(200);
  // Parte 45.1: o texto de ajuda do campo virou um ícone "?" com tooltip
  // (só visível ao passar o mouse/focar) — usamos textContent (que enxerga
  // texto escondido por CSS) em vez de innerText (só o que está visível),
  // pra continuar checando o CONTEÚDO sem precisar simular hover aqui.
  const textoPrecificacao = await page.evaluate(() => document.getElementById('viewRoot').textContent);
  // custo variável = 1(embalagem)+2(outros) = 3, margem 50% => preço = 3*1.5 = 4,50
  check('Preço sugerido usa a nova fórmula (custo 3,00 x 1,5 = 4,50)', /4,50/.test(textoPrecificacao));
  check('Ajuda do campo de margem menciona "custo estimado"', /custo estimado/i.test(textoPrecificacao));

  /* ============ (5) Botões de exportar na Lista de Compras ============ */
  await page.evaluate(() => { location.hash = '#/lista-compras'; });
  await page.waitForTimeout(200);
  check('Botão de exportar PDF existe na Lista de Compras', await page.evaluate(() => !!document.querySelector('button[onclick="gerarPDFListaCompras()"]')));
  check('Botão de exportar Excel existe na Lista de Compras', await page.evaluate(() => !!document.querySelector('button[onclick="gerarExcelListaCompras()"]')));
  check('Funções de exportação da Lista de Compras estão definidas', await page.evaluate(() => typeof gerarPDFListaCompras==='function' && typeof gerarExcelListaCompras==='function'));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Ajuste pós-7.3 — lista de 6 ajustes, render/UI) ===');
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
