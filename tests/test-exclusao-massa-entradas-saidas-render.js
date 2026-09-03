/* =====================================================================
   Smoke test (navegador real) do pedido da usuária: "Eu gostaria de ter
   a opção de apagar vários na entrada e saída." — mesmo padrão de
   exclusão em massa já usado em Produtos (js/render-fichas.js, ver
   tests/test-fichas-tabela-e-exclusao-multipla-render.js): checkbox por
   linha, "Selecionar todas" no cabeçalho, barra com contagem + "Cancelar
   seleção" + "Excluir selecionados", tudo reiniciado ao trocar de tela ou
   de filtro de mês/ano.

   Diferença importante em relação a Produtos: Store.removeEntrada/
   removeSaida não têm nenhuma trava de "já vendido" (isso só existe para
   fichas técnicas) — qualquer entrada/saída selecionada pode ser excluída.

   Cobre:
   1. Coluna de seleção existe nas tabelas de Entradas e Saídas.
   2. Barra de seleção começa escondida e aparece ao marcar linhas.
   3. Selecionar 2 entradas e excluir remove só essas 2.
   4. "Selecionar todas" marca só as linhas visíveis no filtro de mês
      atual (uma saída de um mês anterior, fora do filtro, nunca é
      afetada mesmo com "selecionar todas" marcado).
   5. "Cancelar seleção" desmarca tudo sem excluir nada.
   6. A seleção nunca sobrevive a uma nova renderização da tela (trocar de
      tela e voltar limpa qualquer seleção anterior).
   ===================================================================== */
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage();
  const pageErrors = [];
  const dialogMessages = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('dialog', dialog => { dialogMessages.push(dialog.message()); dialog.accept(); });
  page.on('console', msg => {
    if(msg.type()==='error' && !msg.text().includes('ERR_TUNNEL_CONNECTION_FAILED') && !msg.text().includes('Failed to load resource')){
      pageErrors.push('[console.error] ' + msg.text());
    }
  });

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  // Datas calculadas em cima de "hoje" (nunca fixas), pra nunca depender do
  // mês/ano em que o teste é rodado — mesmo cuidado já usado nos outros
  // testes de importação de fluxo de caixa.
  const hojeIso = await page.evaluate(() => new Date().toISOString().substring(0,10));
  const mesAnteriorIso = await page.evaluate(() => {
    const h = new Date();
    const d = new Date(h.getFullYear(), h.getMonth()-1, 15);
    return d.toISOString().substring(0,10);
  });

  await page.evaluate(({ hojeIso, mesAnteriorIso }) => {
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
      insumos:[], fichas:[], categoriasProduto: [], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[],
      entradas:[
        { id:'e1', data:hojeIso, valor:100, categoriaId:null, descricao:'', formaPagamento:'Dinheiro', clienteNome:'Cliente A', vendaId:null, contratoId:null, taxas:null, desconto:null, referenciaExterna:null, criadoEm:new Date().toISOString() },
        { id:'e2', data:hojeIso, valor:200, categoriaId:null, descricao:'', formaPagamento:'PIX', clienteNome:'Cliente B', vendaId:null, contratoId:null, taxas:null, desconto:null, referenciaExterna:null, criadoEm:new Date().toISOString() },
        { id:'e3', data:hojeIso, valor:300, categoriaId:null, descricao:'', formaPagamento:'Dinheiro', clienteNome:'Cliente C', vendaId:null, contratoId:null, taxas:null, desconto:null, referenciaExterna:null, criadoEm:new Date().toISOString() }
      ],
      saidas:[
        { id:'s1', data:hojeIso, valor:50, categoriaId:null, descricao:'', formaPagamento:'Dinheiro', fornecedor:'Fornecedor X', criadoEm:new Date().toISOString(), caixinhaLancamentoId:null, referenciaExterna:null },
        { id:'s2', data:hojeIso, valor:75, categoriaId:null, descricao:'', formaPagamento:'PIX', fornecedor:'Fornecedor Y', criadoEm:new Date().toISOString(), caixinhaLancamentoId:null, referenciaExterna:null },
        { id:'s3', data:hojeIso, valor:90, categoriaId:null, descricao:'', formaPagamento:'Dinheiro', fornecedor:'Fornecedor Z', criadoEm:new Date().toISOString(), caixinhaLancamentoId:null, referenciaExterna:null },
        // fora do filtro de mês atual — nunca deve ser afetada por "selecionar todas"/exclusão em massa da tela
        { id:'s4', data:mesAnteriorIso, valor:999, categoriaId:null, descricao:'', formaPagamento:'Dinheiro', fornecedor:'Fornecedor Fora do Mês', criadoEm:new Date().toISOString(), caixinhaLancamentoId:null, referenciaExterna:null }
      ],
      planejado:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[], usuariosEmpresa:[], lojas:[], movimentosEstoque:[]
    };
    Store._companyId = 'comp-donana';
    Auth.state = { session:{}, userId:'user-gerente-1', nome:'Dona Ana', email:'ana@donana.com', papel:'company_admin', companyId:'comp-donana', empresaNome:'Donana Lanchonete' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  }, { hojeIso, mesAnteriorIso });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Entradas: coluna de seleção existe, barra começa escondida ============ */
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  check('Coluna "Selecionar todas" existe na tabela de Entradas', await page.evaluate(() => !!document.getElementById('ent_checkTodas')));
  check('3 linhas de entrada aparecem (todas do mês atual)', await page.evaluate(() => document.querySelectorAll('.ent-check-item').length) === 3);
  const barraEntradasInicial = await page.evaluate(() => document.getElementById('ent_barraSelecao').style.display);
  check('Barra de seleção de Entradas começa escondida (nenhuma linha marcada)', barraEntradasInicial === 'none');

  /* ============ (2) Selecionar 2 entradas e excluir só essas 2 ============ */
  await page.evaluate(() => {
    const marcar = (textoParcial) => {
      const tr = Array.from(document.querySelectorAll('table.data-table tbody tr')).find(tr=>tr.textContent.includes(textoParcial));
      const chk = tr.querySelector('.ent-check-item');
      chk.checked = true;
      chk.dispatchEvent(new Event('change'));
    };
    marcar('Cliente A');
    marcar('Cliente B');
  });
  await page.waitForTimeout(80);
  const contagemEntradas = await page.evaluate(() => document.getElementById('ent_contagemSelecao').textContent);
  check('Barra de Entradas mostra "2 selecionado(s)"', /2\s*selecionado/i.test(contagemEntradas));
  const barraEntradasVisivel = await page.evaluate(() => document.getElementById('ent_barraSelecao').style.display !== 'none');
  check('Barra de exclusão em massa de Entradas fica visível ao selecionar', barraEntradasVisivel);

  await page.click('button:has-text("Excluir selecionados")');
  await page.waitForTimeout(150);
  check('A confirmação mencionou a quantidade certa (2)', dialogMessages.some(m=>/2\s*entrada\(s\)/i.test(m)));

  const entradasFinal = await page.evaluate(() => Store.get().entradas.map(e=>e.id));
  check('Cliente A foi excluído', !entradasFinal.includes('e1'));
  check('Cliente B foi excluído', !entradasFinal.includes('e2'));
  check('Cliente C continua existindo (não foi marcado)', entradasFinal.includes('e3'));
  check('Só sobrou 1 entrada no total', entradasFinal.length === 1);

  /* ============ (3) A seleção nunca sobrevive a uma nova renderização (trocar de tela e voltar) ============ */
  await page.evaluate(() => {
    const tr = Array.from(document.querySelectorAll('table.data-table tbody tr')).find(tr=>tr.textContent.includes('Cliente C'));
    const chk = tr.querySelector('.ent-check-item');
    chk.checked = true;
    chk.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(80);
  const contagemAntesTroca = await page.evaluate(() => document.getElementById('ent_contagemSelecao').textContent);
  check('Selecionou 1 entrada antes de trocar de tela', /1\s*selecionado/i.test(contagemAntesTroca));

  await page.evaluate(() => { location.hash = '#/saidas'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => { location.hash = '#/entradas'; });
  await page.waitForTimeout(150);
  const barraAposVoltar = await page.evaluate(() => document.getElementById('ent_barraSelecao').style.display);
  check('Ao voltar pra Entradas, a barra de seleção está escondida de novo (seleção não sobreviveu)', barraAposVoltar === 'none');
  const checkboxesDesmarcados = await page.evaluate(() => Array.from(document.querySelectorAll('.ent-check-item')).every(el=>!el.checked));
  check('Nenhum checkbox continua marcado depois de voltar pra tela', checkboxesDesmarcados);

  /* ============ (4) Saídas: "Selecionar todas" respeita o filtro de mês (não afeta a saída de outro mês) ============ */
  await page.evaluate(() => { location.hash = '#/saidas'; });
  await page.waitForTimeout(150);
  check('3 linhas de saída aparecem (a de outro mês fica fora do filtro atual)', await page.evaluate(() => document.querySelectorAll('.sai-check-item').length) === 3);

  await page.evaluate(() => {
    const checkTodas = document.getElementById('sai_checkTodas');
    checkTodas.checked = true;
    checkTodas.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(80);
  const contagemSaidasTodas = await page.evaluate(() => document.getElementById('sai_contagemSelecao').textContent);
  check('"Selecionar todas" em Saídas marca só as 3 linhas visíveis no mês atual', /3\s*selecionado/i.test(contagemSaidasTodas));

  /* ============ (5) "Cancelar seleção" desmarca tudo sem excluir nada ============ */
  await page.click('button:has-text("Cancelar seleção")');
  await page.waitForTimeout(80);
  const barraSaidasAposCancelar = await page.evaluate(() => document.getElementById('sai_barraSelecao').style.display);
  check('"Cancelar seleção" esconde a barra de novo', barraSaidasAposCancelar === 'none');
  const saidasAposCancelar = await page.evaluate(() => Store.get().saidas.length);
  check('Nenhuma saída foi excluída ao cancelar a seleção', saidasAposCancelar === 4);

  /* ============ (6) Selecionar todas de novo e excluir — a saída de outro mês nunca é tocada ============ */
  await page.evaluate(() => {
    const checkTodas = document.getElementById('sai_checkTodas');
    checkTodas.checked = true;
    checkTodas.dispatchEvent(new Event('change'));
  });
  await page.waitForTimeout(80);
  await page.click('button:has-text("Excluir selecionados")');
  await page.waitForTimeout(150);
  check('A confirmação mencionou a quantidade certa (3, não 4)', dialogMessages.some(m=>/3\s*saída\(s\)/i.test(m)));
  const saidasFinal = await page.evaluate(() => Store.get().saidas.map(s=>s.id));
  check('As 3 saídas do mês atual foram excluídas', !saidasFinal.includes('s1') && !saidasFinal.includes('s2') && !saidasFinal.includes('s3'));
  check('A saída de outro mês (fora do filtro) NUNCA foi tocada, mesmo com "selecionar todas" marcado', saidasFinal.includes('s4'));
  check('Só sobrou a saída de outro mês no total', saidasFinal.length === 1);

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Exclusão em massa em Entradas e Saídas) ===');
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
