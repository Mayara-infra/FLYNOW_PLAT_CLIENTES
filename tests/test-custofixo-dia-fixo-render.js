/* =====================================================================
   Fase 4, parte 43 — pedido da usuária: "PRECISO QUE ESSA DATA SEJA UM
   DIA FIXO NO MES E SEJA ALERTADO MENSALMENTE." Smoke test de tela, num
   navegador real (cobertura de cálculo puro em
   tests/test-custofixo-dia-fixo-calculos.js, de Store/Alertas em
   tests/test-custofixo-dia-fixo-store.js). Cobre:

   1. Formulário de custo fixo tem o campo NOVO "Dia do vencimento"
      (número, 1 a 31) no lugar da antiga data única.
   2. Custo fixo já migrado (diaVencimento preenchido) mostra "Todo dia D"
      + o badge de "perto do vencimento" na listagem.
   3. Custo fixo ANTIGO (só dataVencimento, sem diaVencimento) — ao abrir
      pra editar, o campo "Dia do vencimento" já vem PRÉ-PREENCHIDO com o
      dia extraído da data antiga; salvar sem mudar nada migra o registro
      (diaVencimento passa a existir de verdade).
   4. Custo fixo ANTIGO ainda não editado continua mostrando a data única
      normalmente na listagem (nada quebra pra quem não editou ainda).
   5. Validação: dia fora do intervalo 1-31 não deixa salvar.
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

    // Dia de hoje +3 (dentro da janela de 7 dias de aviso) — usado pro
    // custo fixo já migrado.
    const hoje = new Date();
    const diaDaquiA3 = (()=>{ const d = new Date(hoje); d.setDate(d.getDate()+3); return d.getDate(); })();
    // Data única antiga, também +3 dias, pro custo fixo NÃO migrado.
    const dataAntigaISO = (()=>{ const d = new Date(hoje); d.setDate(d.getDate()+3); return d.toISOString().substring(0,10); })();
    window.__diaDaquiA3 = diaDaquiA3;
    const diaDaDataAntiga = new Date(dataAntigaISO+'T00:00:00').getDate();
    window.__diaDaDataAntiga = diaDaDataAntiga;

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], categoriasProduto:[],
      custosFixos:[
        // Já migrado — dia fixo do mês, sem data única.
        { id:'cf-agua-migrado', categoria:'Água', categoriaId:null, descricao:'', valorMensal:80, dataVencimento:null, diaVencimento: diaDaquiA3 },
        // Ainda não migrado — só a data única antiga.
        { id:'cf-aluguel-legado', categoria:'Aluguel', categoriaId:null, descricao:'Loja', valorMensal:1200, dataVencimento: dataAntigaISO, diaVencimento: null }
      ],
      taxas:[], notificacoes:[],
      categorias:[],
      entradas:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[], clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.evaluate(() => { location.hash = '#/custos-fixos'; });
  await page.waitForTimeout(150);

  /* ============ (1) Campo novo no formulário ============ */
  await page.evaluate(() => abrirFormCustoFixo());
  await page.waitForTimeout(100);
  check('Formulário tem o campo novo "Dia do vencimento" (número), não mais a data única', await page.evaluate(() => {
    const el = document.getElementById('cf_diaVencimento');
    return !!el && el.tagName==='INPUT' && el.type==='number' && !document.getElementById('cf_dataVencimento');
  }));
  await page.evaluate(() => Modal.closeCustom());

  /* ============ (2) Custo fixo já migrado mostra "Todo dia D" + badge ============ */
  const textoListaAntes = await page.locator('#viewRoot').innerText();
  check('Custo fixo migrado mostra "Todo dia D" na listagem', await page.evaluate((dia) => document.getElementById('cardCustosFixos').innerHTML.includes(`Todo dia ${dia}`), await page.evaluate(()=>window.__diaDaquiA3)));
  check('Custo fixo migrado (vencendo em 3 dias) mostra o badge de aviso', /em 3d|vence hoje/i.test(textoListaAntes));

  /* ============ (4) Custo fixo NÃO migrado continua mostrando a data única ============ */
  check('Custo fixo ainda não migrado continua mostrando aviso pela data única (não "Todo dia")', await page.evaluate(() => {
    const html = document.getElementById('cardCustosFixos').innerHTML;
    // A linha do Aluguel (legado) não deve conter "Todo dia" — só a linha
    // da Água (migrada) deve.
    const linhas = [...document.querySelectorAll('#cardCustosFixos tbody tr')];
    const linhaAluguel = linhas.find(tr=>tr.textContent.includes('Aluguel'));
    return linhaAluguel && !linhaAluguel.innerHTML.includes('Todo dia');
  }));

  /* ============ (3) Migração ao editar o custo fixo antigo ============ */
  await page.evaluate(() => abrirFormCustoFixo('cf-aluguel-legado'));
  await page.waitForTimeout(100);
  const diaPreenchido = await page.evaluate(() => document.getElementById('cf_diaVencimento').value);
  const diaEsperado = await page.evaluate(() => String(window.__diaDaDataAntiga));
  check('Ao editar o custo fixo antigo, "Dia do vencimento" já vem pré-preenchido com o dia extraído da data antiga', diaPreenchido === diaEsperado);

  // Salva sem mudar mais nada — deve migrar o registro (diaVencimento passa a existir).
  await page.evaluate(() => salvarCustoFixo('cf-aluguel-legado'));
  await page.waitForTimeout(150);
  check('Depois de salvar (sem mudar nada), o custo fixo antigo migrou — diaVencimento agora existe de verdade', await page.evaluate((diaEsp) => {
    const c = Store.get().custosFixos.find(c=>c.id==='cf-aluguel-legado');
    return c.diaVencimento === Number(diaEsp);
  }, diaEsperado));

  const textoListaDepois = await page.locator('#viewRoot').innerText();
  check('Depois de migrado, o Aluguel agora aparece com "Todo dia" na listagem também', await page.evaluate(() => {
    const linhas = [...document.querySelectorAll('#cardCustosFixos tbody tr')];
    const linhaAluguel = linhas.find(tr=>tr.textContent.includes('Aluguel'));
    return linhaAluguel && linhaAluguel.innerHTML.includes('Todo dia');
  }));

  /* ============ (5) Validação — dia fora de 1-31 não deixa salvar ============ */
  await page.evaluate(() => abrirFormCustoFixo());
  await page.waitForTimeout(100);
  await page.selectOption('#cf_categoriaSelect', { index: 0 }).catch(()=>{}); // pode já estar em "+ Nova categoria" se não houver categorias
  const precisaNovaCategoria = await page.evaluate(() => document.getElementById('cf_categoriaSelect').value === '__nova__');
  if(precisaNovaCategoria){ await page.fill('#cf_categoriaNova', 'Diversos'); }
  await page.fill('#cf_valor', '50');
  await page.fill('#cf_diaVencimento', '45');
  const qtdAntesTentativaInvalida = await page.evaluate(() => Store.get().custosFixos.length);
  await page.evaluate(() => salvarCustoFixo(null));
  await page.waitForTimeout(150);
  const qtdDepoisTentativaInvalida = await page.evaluate(() => Store.get().custosFixos.length);
  check('Dia de vencimento inválido (45, fora de 1-31) não deixa salvar o custo fixo', qtdAntesTentativaInvalida === qtdDepoisTentativaInvalida);
  await page.evaluate(() => Modal.closeCustom());

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Custo Fixo — dia fixo do mês, Fase 4 parte 43 — Tela) ===');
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
