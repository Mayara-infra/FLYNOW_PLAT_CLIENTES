/* =====================================================================
   Fase 4, parte 42 — Custos Fixos passa a ter uma Categoria de verdade
   (lista suspensa das mesmas categorias de saída de Planejado x
   Realizado), e o valor mensal de cada custo fixo passa a somar
   automaticamente no "Planejado" da categoria vinculada. Pedido da
   usuária: "quero que quando eu cadastre os custos fixos nas categorias,
   já puxe em planejado x realizado em lista suspensa, para não digitar
   novamente e também nos custos fixos para colocar só o valor."
   Smoke test de tela, num navegador real. Cobre:

   1. Formulário de novo custo fixo tem um SELECT de categoria (lista
      suspensa de categorias de saída já cadastradas), não mais texto
      livre com sugestões fixas.
   2. Escolher uma categoria já existente e salvar liga o custo fixo a
      ela (categoriaId) — sem digitar nome nenhum, só o valor.
   3. O valor do custo fixo aparece automaticamente em Planejado x
      Realizado, mesmo sem nenhum valor planejado manual definido.
   4. "+ Nova categoria de saída..." cria a categoria na hora quando não
      existe ainda.
   5. Custo fixo ANTIGO (categoria em texto livre, sem categoriaId) que
      bate o nome com uma categoria já cadastrada é ligado a ela
      automaticamente ao reabrir/salvar o formulário (migração suave).
   6. O formulário de "Definir valor planejado" avisa quando a categoria
      escolhida já tem valor vindo de Custo Fixo.
   7. Aviso de "possível contagem em dobro" aparece quando a mesma
      categoria tem valor manual E custo fixo vinculado.
   8. Fase 4, parte 81 — pedido da Mayara, vendo o aviso preso em
      categorias onde o manual era o MESMO valor do Custo Fixo: o botão
      "Remover valor manual" (no formulário de editar) apaga o valor
      manual por completo — não só zera — e o aviso some, voltando o
      Planejado a usar só o automático do Custo Fixo.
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
    window.__updatesRegistrados = [];
    window._sb = () => ({
      from(table){
        const self = {
          select(){ return self; }, eq(){ return self; }, order(){ return self; }, limit(){ return self; }, single(){ return self; },
          insert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error: null }); },
          update(patch){ return { eq(field, value){ window.__updatesRegistrados.push({ table, field, value, patch }); return Promise.resolve({ data:[], error:null }); } }; },
          delete(){ return { eq(){ return Promise.resolve({ data:[], error:null }); } }; },
          upsert(row){ return Promise.resolve({ data: Array.isArray(row)?row:[row], error:null }); },
          then(resolve){ return Promise.resolve(resolve({ data:[], error:null })); }
        };
        return self;
      }
    });

    const catAluguel = { id:'cat-aluguel', nome:'Aluguel', tipo:'saida', grupo:null, transferencia:false, criadoEm:new Date().toISOString() };
    const catInternet = { id:'cat-internet', nome:'Internet', tipo:'saida', grupo:null, transferencia:false, criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], categoriasProduto:[],
      custosFixos:[
        // Custo fixo ANTIGO — só categoria em texto livre, sem categoriaId,
        // mas o nome bate com uma categoria de saída já cadastrada (Internet).
        { id:'cf-internet-legado', categoria:'Internet', categoriaId:null, descricao:'', valorMensal:150, dataVencimento:null }
      ],
      taxas:[], notificacoes:[],
      categorias:[ catAluguel, catInternet ],
      entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroPlanejado = { mes:8, ano:2026 };
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Formulário tem SELECT de categoria ============ */
  await page.evaluate(() => { location.hash = '#/custos-fixos'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => abrirFormCustoFixo());
  await page.waitForTimeout(100);
  check('Formulário de novo custo fixo tem um <select> de categoria (lista suspensa)', await page.evaluate(() => { const el = document.getElementById('cf_categoriaSelect'); return !!el && el.tagName==='SELECT'; }));
  check('Lista suspensa oferece as categorias de saída já cadastradas (Aluguel, Internet)', await page.evaluate(() => {
    const opcoes = [...document.querySelectorAll('#cf_categoriaSelect option')].map(o=>o.textContent);
    return opcoes.some(t=>t==='Aluguel') && opcoes.some(t=>t==='Internet');
  }));
  check('Lista suspensa também oferece "+ Nova categoria de saída..."', await page.evaluate(() => [...document.querySelectorAll('#cf_categoriaSelect option')].some(o=>o.value==='__nova__')));

  /* ============ (2) Escolher categoria existente + valor — sem digitar nome ============ */
  await page.selectOption('#cf_categoriaSelect', 'cat-aluguel');
  await page.fill('#cf_valor', '425');
  await page.evaluate(() => salvarCustoFixo(null));
  await page.waitForTimeout(150);

  check('Novo custo fixo foi criado e ligado à categoria "Aluguel" (categoriaId)', await page.evaluate(() => Store.get().custosFixos.some(c=>c.categoriaId==='cat-aluguel' && c.valorMensal===425)));
  check('O texto "categoria" do custo fixo também foi preenchido a partir da categoria escolhida', await page.evaluate(() => Store.get().custosFixos.find(c=>c.categoriaId==='cat-aluguel').categoria === 'Aluguel'));

  /* ============ (3) O valor aparece automaticamente em Planejado x Realizado ============ */
  await page.evaluate(() => { location.hash = '#/planejado'; });
  await page.waitForTimeout(150);
  let textoPlanejado = await page.locator('#viewRoot').innerText();
  check('"Aluguel" aparece em Planejado x Realizado mesmo sem nenhum valor planejado manual definido', /Aluguel/.test(textoPlanejado));
  check('O valor de 425,00 (do Custo Fixo) aparece como Planejado de "Aluguel"', /425,00/.test(textoPlanejado));
  check('A quebra do valor indica que vem "de custo fixo"', /de custo fixo/.test(textoPlanejado));

  /* ============ (5) Custo fixo antigo (texto livre) liga sozinho ao reabrir/salvar ============ */
  await page.evaluate(() => { location.hash = '#/custos-fixos'; });
  await page.waitForTimeout(150);
  const idLegado = await page.evaluate(() => Store.get().custosFixos.find(c=>c.categoria==='Internet').id);
  await page.evaluate((id) => abrirFormCustoFixo(id), idLegado);
  await page.waitForTimeout(100);
  check('Ao reabrir um custo fixo antigo com nome batendo, a categoria "Internet" já vem pré-selecionada (não cai em "+ Nova categoria")', await page.evaluate(() => document.getElementById('cf_categoriaSelect').value === 'cat-internet'));
  await page.evaluate((id) => salvarCustoFixo(id), idLegado);
  await page.waitForTimeout(150);
  check('Depois de salvar de novo, o custo fixo antigo agora tem categoriaId ligado de verdade', await page.evaluate(() => Store.get().custosFixos.find(c=>c.id==='cf-internet-legado').categoriaId === 'cat-internet'));

  /* ============ (4) "+ Nova categoria de saída..." cria na hora ============ */
  await page.evaluate(() => abrirFormCustoFixo());
  await page.waitForTimeout(100);
  await page.selectOption('#cf_categoriaSelect', '__nova__');
  check('Escolher "+ Nova categoria" mostra o campo de texto pro nome', await page.evaluate(() => document.getElementById('cf_novaCategoriaWrap').style.display !== 'none'));
  await page.fill('#cf_categoriaNova', 'Contabilidade');
  await page.fill('#cf_valor', '300');
  await page.evaluate(() => salvarCustoFixo(null));
  await page.waitForTimeout(150);
  check('Categoria nova "Contabilidade" (tipo saída) foi criada', await page.evaluate(() => Store.get().categorias.some(c=>c.nome==='Contabilidade' && c.tipo==='saida')));
  check('O novo custo fixo já nasce ligado a ela', await page.evaluate(() => {
    const cat = Store.get().categorias.find(c=>c.nome==='Contabilidade');
    return Store.get().custosFixos.some(c=>c.categoriaId===cat.id && c.valorMensal===300);
  }));

  /* ============ (6)/(7) Nota no formulário de Planejado + aviso de contagem em dobro ============ */
  await page.evaluate(() => { location.hash = '#/planejado'; });
  await page.waitForTimeout(150);
  await page.evaluate(() => abrirFormPlanejado('cat-aluguel'));
  await page.waitForTimeout(100);
  let notaAutomatico = await page.evaluate(() => document.getElementById('pxr_notaAutomatico').textContent);
  check('Ao editar o planejado de "Aluguel", a nota avisa do valor automático já vindo do Custo Fixo (425,00)', /425,00/.test(notaAutomatico) && /Custo Fixo/.test(notaAutomatico));
  await page.fill('#pxr_valor', '425');
  await page.evaluate(() => salvarPlanejado());
  await page.waitForTimeout(150);

  textoPlanejado = await page.locator('#viewRoot').innerText();
  check('Depois de também definir um valor MANUAL igual (425) para a mesma categoria, o total soma os dois (850,00)', /850,00/.test(textoPlanejado));
  check('Aparece o aviso de possível contagem em dobro', /contagem em dobro/.test(textoPlanejado));

  /* ============ (8) "Remover valor manual" apaga o manual (não só zera) e o aviso some ============ */
  await page.evaluate(() => abrirFormPlanejado('cat-aluguel'));
  await page.waitForTimeout(100);
  check('Com valor manual definido, o botão "Remover valor manual" aparece no formulário', await page.evaluate(() => !!document.querySelector('.modal-actions button[onclick*="removerPlanejadoManual"]')));
  await page.evaluate(() => removerPlanejadoManual('cat-aluguel'));
  await page.waitForTimeout(150);

  check('Depois de remover, não sobra nenhum registro de planejado manual pra essa categoria/mês (Store.getPlanejado volta null)', await page.evaluate(() => Store.getPlanejado('cat-aluguel', 8, 2026) === null));
  textoPlanejado = await page.locator('#viewRoot').innerText();
  check('O total de "Aluguel" volta a ser só o automático do Custo Fixo (425,00), sem o manual somado em cima', /425,00/.test(textoPlanejado) && !/850,00/.test(textoPlanejado));
  check('O aviso de contagem em dobro some depois de remover o valor manual', !/contagem em dobro/.test(textoPlanejado));

  // Reabrindo o formulário da mesma categoria, sem valor manual nenhum, o
  // botão "Remover valor manual" não aparece mais (nada pra remover).
  await page.evaluate(() => abrirFormPlanejado('cat-aluguel'));
  await page.waitForTimeout(100);
  check('Sem nenhum valor manual, o botão "Remover valor manual" some do formulário', await page.evaluate(() => !document.querySelector('.modal-actions button[onclick*="removerPlanejadoManual"]')));
  await page.evaluate(() => Modal.closeCustom());

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Custos Fixos ligados a Categoria + auto-preenchimento em Planejado x Realizado, Fase 4 parte 42) ===');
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
