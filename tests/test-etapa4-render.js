/* =====================================================================
   Smoke test das telas novas/ampliadas da Etapa 4, parte 1 (banco +
   Produtos ampliados/estoque, Serviços, Custos Fixos x Variáveis) num
   navegador real. Segue o mesmo padrão do teste da Etapa 3: injeta
   estado falso no Store e um window._sb() falso (sem Supabase real),
   e interage de verdade com os formulários mais frágeis (lançamento de
   produto e de serviço, formulário de serviço).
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
          upsert(row){ return Promise.resolve({ data:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    const fichaEstoqueOk = { id:'ficha-1', nome:'Bolo de cenoura', categoria:'Bolos', unidadeVenda:'1 unidade', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:30, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'BOL-01', fornecedor:'Padaria Central', estoqueQtd:10, estoqueReporEm:3, criadoEm:new Date().toISOString() };
    const fichaEstoqueBaixo = { id:'ficha-2', nome:'Torta de limão', categoria:'Tortas', unidadeVenda:'1 unidade', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:40, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'TOR-01', fornecedor:'', estoqueQtd:2, estoqueReporEm:5, criadoEm:new Date().toISOString() };
    const servico1 = { id:'servico-1', nome:'Entrega', valor:8, criadoEm:new Date().toISOString() };
    const catAluguel = { id:'cat-1', nome:'Aluguel', tipo:'saida', grupo:'fixo', criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[], fichas:[fichaEstoqueOk, fichaEstoqueBaixo], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[catAluguel], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[],
      servicos:[servico1], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroVendas = { mes:8, ano:2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  // ---------- Produtos (Fichas Técnicas) ampliados ----------
  await page.evaluate(() => { location.hash = '#/fichas'; });
  await page.waitForTimeout(150);
  const fichasTexto = await page.locator('#viewRoot').innerText();
  check('Lista de Produtos mostra o código do produto', fichasTexto.includes('BOL-01'));
  check('Lista de Produtos mostra alerta de estoque baixo (Torta de limão)', fichasTexto.includes('Torta de limão') && fichasTexto.toUpperCase().includes('BAIXO'));

  await page.evaluate(() => { App.navigate('fichas', 'ficha-1'); });
  await page.waitForTimeout(150);
  const detalheTexto = await page.locator('#viewRoot').innerText();
  check('Detalhe do produto mostra o estoque atual (10)', /10/.test(detalheTexto) && detalheTexto.toUpperCase().includes('ESTOQUE'));
  check('Detalhe do produto mostra fornecedor', detalheTexto.includes('Padaria Central'));

  // ---------- Serviços: cadastro real via formulário ----------
  await page.evaluate(() => { location.hash = '#/servicos'; });
  await page.waitForTimeout(150);
  let servicosTexto = await page.locator('#viewRoot').innerText();
  check('Tela Serviços mostra o serviço de teste', servicosTexto.includes('Entrega'));

  const servicosAntes = await page.evaluate(() => Store.get().servicos.length);
  await page.evaluate(() => { abrirFormServico(); });
  await page.waitForTimeout(100);
  await page.fill('#srv_nome', 'Instalação');
  await page.fill('#srv_valor', '50');
  await page.evaluate(() => { salvarServico(null); });
  await page.waitForTimeout(150);
  const servicosDepois = await page.evaluate(() => Store.get().servicos.length);
  check('Cadastrar um novo serviço pelo formulário funciona', servicosDepois === servicosAntes + 1);
  servicosTexto = await page.locator('#viewRoot').innerText();
  check('Novo serviço aparece na lista', servicosTexto.includes('Instalação'));

  // ---------- Categorias: grupo fixo/variável ----------
  await page.evaluate(() => { location.hash = '#/categorias'; });
  await page.waitForTimeout(150);
  // Os badges têm text-transform:uppercase no CSS — innerText reflete o texto já
  // transformado pela renderização, então comparamos tudo em maiúsculas.
  const categoriasTexto = (await page.locator('#viewRoot').innerText()).toUpperCase();
  check('Categoria de saída mostra o grupo "Fixo"', categoriasTexto.includes('ALUGUEL') && categoriasTexto.includes('FIXO'));

  // ---------- Vendas: um lançamento de produto e um de serviço ----------
  // Nota (Parte 45.2): o formulário antigo "Nova venda" (várias linhas
  // numa venda só, produto+serviço juntos) foi removido por ser código
  // morto — o formulário atual (abrirFormLancamento) registra um item por
  // lançamento. A cobertura equivalente aqui virou dois lançamentos
  // separados, testando a mesma coisa de fundo: desconto de estoque do
  // produto e um lançamento de serviço funcionando.
  await page.evaluate(() => { location.hash = '#/vendas'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => { abrirFormLancamento(); });
  await page.waitForTimeout(150);
  check('"Nova entrada" abre com seletor de tipo (produto/serviço) quando há os dois cadastrados', await page.evaluate(() => !!document.getElementById('lc_tipoItem')));

  const estoqueAntesDaVenda = await page.evaluate(() => Store.getFicha('ficha-1').estoqueQtd);
  await page.selectOption('#lc_item', 'ficha-1');
  await page.waitForTimeout(80);
  await page.fill('#lc_quantidade', '3');
  await page.waitForTimeout(80);
  await page.evaluate(() => { document.getElementById('lc_status').value = 'pago'; salvarLancamento(); });
  await page.waitForTimeout(150);
  const estoqueDepoisDaVenda = await page.evaluate(() => Store.getFicha('ficha-1').estoqueQtd);
  check('Registrar o lançamento do produto desconta o estoque (10-3=7)', estoqueDepoisDaVenda === estoqueAntesDaVenda - 3);

  await page.evaluate(() => { abrirFormLancamento(); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { _lanc_mudarTipoItem('servico'); });
  await page.waitForTimeout(80);
  await page.selectOption('#lc_item', 'servico-1');
  await page.waitForTimeout(80);
  const valorSugeridoServico = await page.evaluate(() => document.getElementById('lc_valor').value);
  check('Lançamento de serviço já preenche o valor sugerido (8)', parseFloat(valorSugeridoServico) === 8);
  await page.evaluate(() => { document.getElementById('lc_status').value = 'pago'; salvarLancamento(); });
  await page.waitForTimeout(150);
  check('Os dois lançamentos viraram vendas (1 de produto, 1 de serviço)', await page.evaluate(() => {
    const vendas = Store.get().vendas;
    return vendas.some(v=>v.itens.some(it=>it.tipo==='produto')) && vendas.some(v=>v.itens.some(it=>it.tipo==='servico'));
  }));

  // Excluir a venda do produto (via Store, mesmo motor usado por
  // excluirEntrada/removeEntrada na tela de Entradas) devolve o estoque.
  const vendaProdutoId = await page.evaluate(() => Store.get().vendas.find(v=>v.itens.some(it=>it.tipo==='produto')).id);
  await page.evaluate((id) => { Store.removeVenda(id); }, vendaProdutoId);
  await page.waitForTimeout(150);
  const estoqueAposExcluir = await page.evaluate(() => Store.getFicha('ficha-1').estoqueQtd);
  check('Excluir a venda devolve o estoque do produto ao valor original (7+3=10)', estoqueAposExcluir === estoqueAntesDaVenda);

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  await page.screenshot({ path: 'shot-etapa4.png' });

  console.log('=== RESULTADO (smoke test das telas da Etapa 4, parte 1) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
