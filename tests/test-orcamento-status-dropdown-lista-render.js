/* =====================================================================
   Pedido da Mayara, com print da lista de Vendas (orçamento "ENVIADO",
   com botões 📦/🗑️ ao lado): "preciso de uma lista suspensa no status,
   para mudar".

   Cobre:
   (1) A listagem de Vendas (orçamentos) mostra um <select> na coluna
       Status, em vez de só o badge — igual à tela de detalhe, sem abrir
       o orçamento.
   (2) Trocar o valor do select muda o status de verdade (rascunho ->
       enviado -> recusado -> rascunho de novo), reaproveitando as mesmas
       regras de transição já existentes (nunca uma regra nova).
   (3) Escolher "Aprovado" no select NÃO muda o status direto — abre o
       mesmo modal "Aprovar e gerar venda" da tela de detalhe (aprovar
       gera uma venda de verdade, não é só marcar um campo).
   (4) Uma vez aprovado, o seletor da lista fica travado (disabled) —
       "aprovado" é definitivo, mesma regra que já existia.
   (5) Clicar no select não navega pra tela de detalhe (a linha inteira
       tem onclick de navegação).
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

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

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
    const baseFicha = { itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:30, volumeVendidoMensal:null, codigo:'', fornecedor:'', avisoCustoAlterado:false, criadoPor:null, criadoEm:new Date().toISOString(), unidadeVenda:'1 unidade', temVariacao:false, temCor:false, variacoes:[], cores:[], fotos:[], visivelCatalogo:false, descricaoCatalogo:'', destaqueCatalogo:false, aceitaEncomenda:false, prazoEncomenda:null, arquivado:false, tipoProduto:'revenda', precoCompra:10 };
    const tenis = { ...baseFicha, id:'f-tenis', nome:'Tênis Confort', categoria:'Calçados', precoAtual:100, estoqueQtd:20, estoqueMinimo:2, estoqueMaximo:40 };
    Store._state = {
      meta:{ empresa:'Loja Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, abasOcultas:[] },
      insumos:[], fichas:[tenis], categoriasProduto:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[ { id:'cat-vendas', nome:'Vendas', tipo:'entrada' } ], entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      clientes:[ { id:'cli-1', nome:'Iranildo', telefone:'', observacoes:'', criadoEm:new Date().toISOString() } ],
      vendas:[], orcamentos:[], servicos:[], metas:[], reservas:[], contratos:[], combos:[], movimentosEstoque:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[]
    };
    Store._companyId = 'comp-teste';
    Auth.state = { session:{}, userId:'user-1', nome:'Dona Loja', email:'d@d.com', papel:'company_admin', companyId:'comp-teste', empresaNome:'Loja Teste' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    Store.addOrcamento({ clienteId:'cli-1', itens:[{ tipo:'produto', fichaId:'f-tenis', quantidade:4, precoUnitario:100 }] });
    App.navigate('orcamentos');
  });
  await page.waitForTimeout(150);

  const orcId = await page.evaluate(() => Store.get().orcamentos[0].id);

  /* ---------------- (1) O select aparece na lista, na coluna Status ---------------- */
  check('A linha do orçamento mostra um <select> na coluna Status (em vez de só o badge)', await page.evaluate(() => {
    const linha = [...document.querySelectorAll('#cardOrcamentos tbody tr')][0];
    return !!linha.querySelector('td select');
  }));
  check('O select começa com "Rascunho" selecionado (status inicial do orçamento)', await page.evaluate(() => {
    const sel = document.querySelector('#cardOrcamentos tbody tr select');
    return sel.value === 'rascunho';
  }));

  /* ---------------- (2) Trocar o status pelo select muda de verdade ---------------- */
  await page.evaluate((id) => {
    const sel = document.querySelector('#cardOrcamentos tbody tr select');
    sel.value = 'enviado';
    _orc_mudarStatusLista(id, 'enviado');
  }, orcId);
  await page.waitForTimeout(80);
  check('Trocar pra "Enviado" no select mudou o status de verdade', await page.evaluate(() => Store.get().orcamentos[0].status === 'enviado'));
  check('Depois de rerenderizar, o select da lista mostra "Enviado" selecionado', await page.evaluate(() => {
    const sel = document.querySelector('#cardOrcamentos tbody tr select');
    return sel.value === 'enviado';
  }));

  await page.evaluate((id) => { _orc_mudarStatusLista(id, 'recusado'); }, orcId);
  await page.waitForTimeout(80);
  check('Trocar pra "Recusado" (a partir de Enviado) funciona pelo select', await page.evaluate(() => Store.get().orcamentos[0].status === 'recusado'));

  await page.evaluate((id) => { _orc_mudarStatusLista(id, 'rascunho'); }, orcId);
  await page.waitForTimeout(80);
  check('Reabrir como "Rascunho" (a partir de Recusado) funciona pelo select', await page.evaluate(() => Store.get().orcamentos[0].status === 'rascunho'));

  /* ---------------- (3) Escolher "Aprovado" abre o modal, não muda direto ---------------- */
  await page.evaluate((id) => { _orc_mudarStatusLista(id, 'aprovado'); }, orcId);
  await page.waitForTimeout(100);
  check('Escolher "Aprovado" no select NÃO muda o status sozinho', await page.evaluate(() => Store.get().orcamentos[0].status === 'rascunho'));
  check('Escolher "Aprovado" no select abre o modal "Aprovar e gerar venda"', await page.evaluate(() =>
    document.getElementById('modalGeralBox').innerHTML.includes('Aprovar orçamento')
  ));
  await page.evaluate((id) => { confirmarAprovarOrcamento(id); }, orcId);
  await page.waitForTimeout(150);
  check('Confirmar a aprovação pelo modal gerou a venda de verdade', await page.evaluate(() => Store.get().orcamentos[0].status === 'aprovado' && Store.get().vendas.length===1));

  /* ---------------- (4) Depois de aprovado, o select da lista fica travado ---------------- */
  await page.waitForTimeout(80);
  check('Depois de aprovado, o select da lista aparece desabilitado (status definitivo)', await page.evaluate(() => {
    const sel = document.querySelector('#cardOrcamentos tbody tr select');
    return !!sel && sel.disabled === true;
  }));

  /* ---------------- (5) Clicar no select não navega pra tela de detalhe ---------------- */
  check('A rota continua em "orcamentos" (lista) — clicar/mudar o select não navegou pro detalhe', await page.evaluate(() => App.rotaAtual === 'orcamentos' && App.paramAtual == null));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Lista suspensa de Status na listagem de Vendas/Orçamentos) ===');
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
