/* =====================================================================
   Smoke test das telas novas/ampliadas da Etapa 4, parte 1 (banco +
   Produtos ampliados/estoque, Serviços, Custos Fixos x Variáveis) num
   navegador real. Segue o mesmo padrão do teste da Etapa 3: injeta
   estado falso no Store e um window._sb() falso (sem Supabase real),
   e interage de verdade com os formulários mais frágeis (nova venda
   com produto + serviço, formulário de serviço).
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

  // ---------- Vendas: item de produto + item de serviço na mesma venda ----------
  await page.evaluate(() => { location.hash = '#/vendas'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => { abrirFormVenda(); });
  await page.waitForTimeout(150);
  check('Nova venda abre com seletor de tipo (produto/serviço) quando há os dois cadastrados', await page.evaluate(() => !!document.querySelector('#vendaItensContainer select')));

  await page.evaluate(() => { _venda_addLinha(); });
  await page.waitForTimeout(100);
  await page.evaluate(() => { _venda_mudarTipo(1, 'servico'); });
  await page.waitForTimeout(100);
  check('2ª linha trocada para "serviço" já preenche o preço do serviço (8)', await page.evaluate(() => window._vendaItens[1].tipo==='servico' && window._vendaItens[1].precoUnitario===8));

  const estoqueAntesDaVenda = await page.evaluate(() => Store.getFicha('ficha-1').estoqueQtd);
  await page.evaluate(() => { _venda_setCampo(0, 'quantidade', '3'); });
  await page.waitForTimeout(80);
  await page.evaluate(() => { document.getElementById('ven_status').value = 'pago'; salvarVenda(); });
  await page.waitForTimeout(150);
  const estoqueDepoisDaVenda = await page.evaluate(() => Store.getFicha('ficha-1').estoqueQtd);
  check('Registrar a venda (produto+serviço) desconta o estoque do produto (10-3=7)', estoqueDepoisDaVenda === estoqueAntesDaVenda - 3);
  check('A venda registrada tem 1 item de produto e 1 de serviço', await page.evaluate(() => {
    const v = Store.get().vendas[0];
    return v.itens.some(it=>it.tipo==='produto') && v.itens.some(it=>it.tipo==='servico');
  }));

  // Excluir a venda devolve o estoque
  const vendaId = await page.evaluate(() => Store.get().vendas[0].id);
  await page.evaluate((id) => { excluirVenda(id); }, vendaId);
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
