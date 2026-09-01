/* =====================================================================
   Smoke test da tela de Insumos (novo tipo "insumo preparado" — sub-
   receita/preparo interno) e do botão de conversão de ficha técnica em
   insumo preparado, num navegador real. Cobre:
   1. Criar um insumo preparado pela tela (toggle de tipo de origem
      escondendo fornecedor/valor/data), adicionar e remover ingredientes
      da receita, ver o custo recalculado automaticamente.
   2. Badge "Preparado" e coluna "Compra" adaptada na listagem.
   3. Botão "Transformar em insumo preparado" na ficha técnica.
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

    const farinha = { id:'insumo-farinha', nome:'Farinha de trigo', categoria:'Alimentos', tipoOrigem:'comprado', unidadeCompra:'kg', qtdComprada:1, valorPago:5, fornecedor:'Fornecedor A', dataCompra:null, observacoes:'', estoqueQtd:null, estoqueMinimo:null, estoqueMaximo:null, itensPreparo:[], criadoEm:new Date().toISOString(), historico:[{data:new Date().toISOString(), qtdComprada:1, valorPago:5, unidadeCompra:'kg', fornecedor:'Fornecedor A', custoPorUnidadeCompra:5, variacaoPct:null, motivo:'Cadastro inicial'}] };
    const fichaMassa = { id:'ficha-massa', nome:'Massa pronta de salgado', categoria:'Salgados', unidadeVenda:'1 unidade', tipoProduto:'fabricado', itens:[{id:'item-1', insumoId:'insumo-farinha', qtdUtilizada:1000, unidadeUso:'g'}], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, precoAtual:null, margemDesejadaPct:30, volumeVendidoMensal:null, avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, criadoEm:new Date().toISOString() };
    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:10000, atualizadoEm:null },
      insumos:[farinha], fichas:[fichaMassa], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.evaluate(() => { location.hash = '#/insumos'; });
  await page.waitForTimeout(150);
  const listaInicial = await page.locator('#viewRoot').innerText();
  check('Tela Insumos mostra o insumo comprado de teste', listaInicial.includes('Farinha de trigo'));

  // ---------- Criar um insumo preparado pela tela ----------
  await page.evaluate(() => { abrirFormInsumo(); });
  await page.waitForTimeout(150);
  check('Modal de novo insumo tem o seletor de tipo de origem', await page.evaluate(() => !!document.getElementById('fi_tipoOrigem')));

  await page.selectOption('#fi_tipoOrigem', 'preparado');
  await page.waitForTimeout(100);
  check('Escolher "preparado" esconde o campo Fornecedor', await page.evaluate(() => document.getElementById('fi_campo_fornecedor').style.display === 'none'));
  check('Escolher "preparado" esconde o campo Valor total pago', await page.evaluate(() => document.getElementById('fi_campo_valor').style.display === 'none'));
  check('Escolher "preparado" esconde o campo Data da compra', await page.evaluate(() => document.getElementById('fi_campo_data').style.display === 'none'));
  check('Escolher "preparado" troca o rótulo de quantidade para "rende"', (await page.locator('#fi_lbl_qtd').innerText()).includes('rende'));

  await page.fill('#fi_nome', 'Massa pronta de salgado (novo)');
  await page.fill('#fi_qtd', '1600');
  await page.selectOption('#fi_unidade', 'g');
  await page.evaluate(() => { salvarInsumo(null); });
  await page.waitForTimeout(200);

  const novoPreparadoId = await page.evaluate(() => Store.get().insumos.find(i=>i.nome==='Massa pronta de salgado (novo)').id);
  check('salvarInsumo() cria o insumo com tipoOrigem preparado', await page.evaluate((id) => Store.getInsumo(id).tipoOrigem === 'preparado', novoPreparadoId));
  check('Depois de salvar um preparado novo, o modal reabre (não fecha)', await page.evaluate(() => document.getElementById('modalGeral').style.display !== 'none'));
  check('O modal reaberto já mostra a seção "Receita deste preparo"', await page.evaluate(() => !!document.getElementById('fi_listaPreparo')));

  // ---------- Adicionar um ingrediente à receita ----------
  await page.selectOption('#pi_insumo', 'insumo-farinha');
  await page.waitForTimeout(100);
  // A farinha foi comprada em "kg" — a família de unidade (peso) permite
  // qualquer uma compatível; escolhemos "g" explicitamente para o teste
  // ficar determinístico (o <select> não escolhe "g" sozinho, fica na
  // primeira opção da lista, que é "kg").
  await page.selectOption('#pi_unidade', 'g');
  await page.fill('#pi_qtd', '500');
  await page.waitForTimeout(80);
  await page.evaluate((id) => { _piConfirmarAdicionar(id); }, novoPreparadoId);
  await page.waitForTimeout(200);

  check('Ingrediente foi adicionado à receita do preparo', await page.evaluate((id) => Store.getInsumo(id).itensPreparo.length === 1, novoPreparadoId));
  // 500g de farinha a R$5/kg (R$0,005/g) = R$2,50
  check('Custo do preparo foi calculado automaticamente a partir do ingrediente (R$2,50)', await page.evaluate((id) => Math.abs(Store.getInsumo(id).valorPago - 2.5) < 0.01, novoPreparadoId));
  const modalAposAdicionar = await page.locator('#modalGeralBox').innerText();
  check('Modal reaberto depois de adicionar ingrediente continua no mesmo preparo (mostra a receita atualizada)', modalAposAdicionar.includes('Farinha de trigo'));

  // ---------- Remover o ingrediente ----------
  const itemPreparoId = await page.evaluate((id) => Store.getInsumo(id).itensPreparo[0].id, novoPreparadoId);
  await page.evaluate(({pid, iid}) => { _piRemoverItem(pid, iid); }, {pid:novoPreparadoId, iid:itemPreparoId});
  await page.waitForTimeout(200);
  check('_piRemoverItem remove o ingrediente da receita', await page.evaluate((id) => Store.getInsumo(id).itensPreparo.length === 0, novoPreparadoId));
  check('Custo do preparo volta a zero sem ingredientes', await page.evaluate((id) => Store.getInsumo(id).valorPago === 0, novoPreparadoId));

  await page.evaluate(() => { Modal.closeCustom(); });
  await page.waitForTimeout(100);

  // ---------- Badge e coluna "Compra" na listagem ----------
  // Nota: badges viram CAIXA ALTA por CSS (mesma observação de sempre nos
  // outros testes) — por isso comparamos em maiúsculas.
  const listaTexto = (await page.locator('#viewRoot').innerText());
  check('Listagem de insumos mostra o badge "Preparado"', listaTexto.toUpperCase().includes('PREPARADO'));
  check('Listagem de insumos mostra "rende" na coluna Compra do preparado', listaTexto.includes('rende'));

  // ---------- Editar um preparado existente mostra o tipo como fixo (não editável) ----------
  await page.evaluate((id) => { abrirFormInsumo(id); }, novoPreparadoId);
  await page.waitForTimeout(150);
  check('Ao editar um insumo preparado existente, o seletor de tipo não aparece (é imutável)', await page.evaluate(() => !document.getElementById('fi_tipoOrigem')));
  await page.evaluate(() => { Modal.closeCustom(); });
  await page.waitForTimeout(100);

  // ---------- Transformar ficha técnica em insumo preparado ----------
  await page.evaluate(() => { App.navigate('fichas', 'ficha-massa'); });
  await page.waitForTimeout(150);
  const fichasAntes = await page.evaluate(() => Store.get().fichas.length);
  await page.evaluate(() => { abrirTransformarEmPreparado('ficha-massa'); });
  await page.waitForTimeout(150);
  check('Modal de transformar em insumo preparado abre com o campo de rendimento', await page.evaluate(() => !!document.getElementById('tp_qtdRendimento')));

  await page.fill('#tp_qtdRendimento', '8');
  await page.selectOption('#tp_unidadeRendimento', 'un');
  await page.evaluate(() => { confirmarTransformarEmPreparado('ficha-massa'); });
  await page.waitForTimeout(200);

  const fichasDepois = await page.evaluate(() => Store.get().fichas.length);
  check('Converter a ficha em insumo preparado remove a ficha técnica original', fichasDepois === fichasAntes - 1);
  check('Navegou para a tela de Insumos depois de converter', await page.evaluate(() => location.hash === '#/insumos'));

  const insumoConvertido = await page.evaluate(() => Store.get().insumos.find(i=>i.nome==='Massa pronta de salgado'));
  check('A conversão criou um insumo preparado com o mesmo nome da ficha', !!insumoConvertido && insumoConvertido.tipoOrigem==='preparado');
  check('A conversão copiou a receita da ficha (1 ingrediente, farinha)', !!insumoConvertido && insumoConvertido.itensPreparo.length===1 && insumoConvertido.itensPreparo[0].insumoBaseId==='insumo-farinha');
  check('A conversão usou o rendimento informado no modal (8 un)', !!insumoConvertido && insumoConvertido.qtdComprada===8 && insumoConvertido.unidadeCompra==='un');

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  await page.screenshot({ path: 'shot-insumo-preparado.png', fullPage: true });

  console.log('=== RESULTADO (smoke test da tela de Insumos — insumo preparado / sub-receita) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
