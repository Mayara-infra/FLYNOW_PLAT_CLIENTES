/* =====================================================================
   Fase 4, parte 40 — Smoke test de tela: "Taxas específicas deste
   produto" passa a aceitar R$ (como sempre foi) ou % (novo, ex: comissão
   de marketplace), num navegador real. Cobertura de cálculo em
   test-precificacao-taxa-especifica-percentual-calculos.js. Cobre:

   1. Campo nasce com o seletor "R$" (padrão) — nenhuma mudança visual
      pra quem nunca mexeu nisso.
   2. Editar o valor em R$ PERSISTE DE VERDADE no banco (correção de um
      bug pré-existente encontrado nesta entrega: js/render-fichas.js
      atualizarCustoAdicional() mutava a ficha em memória e chamava
      Store.salvar() — que, desde a virada para "write-through
      otimista", é só compatibilidade e não grava nada; a edição de
      Embalagem/Frete/Taxas/Outros nunca persistia de verdade,
      desaparecendo ao recarregar a página).
   3. Trocar o seletor para "%" também persiste (taxa_extra_tipo).
   4. Com "%", o valor some de "Custos adicionais" (R$) e passa a ser
      embutido no preço sugerido (tela de Precificação), junto com as
      taxas gerais.
   5. Voltar para "R$" volta a somar como custo, com o número intacto.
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
    // Registra toda chamada de update() feita ao Supabase falso — é assim
    // que provamos que a edição desta tela persiste de verdade agora
    // (antes desta entrega, editar Embalagem/Frete/Taxas/Outros não
    // chamava update() NENHUMA vez — só mutava a ficha em memória).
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

    const fichaBolo = {
      id:'ficha-bolo', nome:'Bolo de aniversário', categoria:'Doces', unidadeVenda:'1 unidade', tipoProduto:'fabricado',
      itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:8,taxaTipo:'rs'}, precoAtual:null, precoCompra:null,
      margemDesejadaPct:50, volumeVendidoMensal:null, custoFixoRateado:0, posicionamentoPct:0, precoMercadoMin:null, precoMercadoMax:null,
      avisoCustoAlterado:false, codigo:'', fornecedor:'', estoqueQtd:null, temVariacao:false, visivelCatalogo:false, descricaoCatalogo:'', variacoes:[], fotos:[],
      criadoPor:null, criadoEm:new Date().toISOString()
    };
    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, atualizadoEm:null },
      insumos:[], fichas:[fichaBolo],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[], planejado:[],
      clientes:[], vendas:[],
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

  /* ============ (1) Campo nasce com "R$" — sem mudança pra quem nunca mexeu ============ */
  await page.evaluate(() => { location.hash = '#/fichas/ficha-bolo'; });
  await page.waitForTimeout(200);

  let textoProduto = await page.locator('#viewRoot').innerText();
  check('Tela mostra "Taxas específicas deste produto"', /Taxas específicas deste produto/.test(textoProduto));
  check('Seletor de tipo nasce em "R$" (compatibilidade — ficha sem taxaTipo nenhum antes de qualquer edição)', await page.evaluate(() => {
    const selects = [...document.querySelectorAll('.form-grid.cols-3 select')];
    return selects.length === 1 && selects[0].value === 'rs';
  }));

  /* ============ (2) Editar o valor em R$ persiste de verdade (correção do bug) ============ */
  const taxasInput = await page.evaluate(() => {
    const campo = [...document.querySelectorAll('.form-grid.cols-3 .field')].find(f=>f.querySelector('label').textContent==='Taxas específicas deste produto');
    return campo ? true : false;
  });
  check('Campo "Taxas específicas deste produto" encontrado', taxasInput);

  await page.fill('.form-grid.cols-3 select', '').catch(()=>{}); // no-op de segurança, será sobrescrito abaixo
  const inputTaxasSel = await page.evaluateHandle(() => {
    const campo = [...document.querySelectorAll('.form-grid.cols-3 .field')].find(f=>f.querySelector('label').textContent==='Taxas específicas deste produto');
    return campo.querySelector('input');
  });
  await inputTaxasSel.asElement().fill('15');
  await inputTaxasSel.asElement().dispatchEvent('change');
  await page.waitForTimeout(150);

  check('Store: taxas (R$15) foi salva na ficha', await page.evaluate(() => Store.getFicha('ficha-bolo').custosAdicionais.taxas === 15));
  check('CORREÇÃO DE BUG: editar o valor agora chama update() de verdade no Supabase (antes desta entrega, NUNCA chamava)', await page.evaluate(() => window.__updatesRegistrados.some(u => u.table==='fichas_tecnicas' && u.patch && u.patch.taxas_extra === 15)));

  textoProduto = await page.locator('#viewRoot').innerText();
  // custoAdicionais = 15 (taxas, ainda R$) + 8 (outros) = 23.
  check('"Custos adicionais" reflete R$23,00 (15 de taxas + 8 de outros) enquanto o tipo é R$', /23,00/.test(textoProduto));

  /* ============ (3) Trocar o seletor para "%" também persiste ============ */
  await page.selectOption('.form-grid.cols-3 select', 'pct');
  await page.waitForTimeout(150);

  check('Store: taxaTipo virou "pct"', await page.evaluate(() => Store.getFicha('ficha-bolo').custosAdicionais.taxaTipo === 'pct'));
  check('CORREÇÃO DE BUG: trocar o seletor também chama update() de verdade (taxa_extra_tipo)', await page.evaluate(() => window.__updatesRegistrados.some(u => u.table==='fichas_tecnicas' && u.patch && u.patch.taxa_extra_tipo === 'pct')));
  check('o valor digitado (15) não se perde nem é recalculado ao trocar de tipo', await page.evaluate(() => Store.getFicha('ficha-bolo').custosAdicionais.taxas === 15));

  // Parte 45.1: o texto de ajuda virou um ícone "?" com tooltip (escondido
  // por padrão) — textContent enxerga texto escondido por CSS, diferente
  // de innerText, então voltamos a usá-lo aqui pra continuar checando o
  // conteúdo sem precisar simular hover.
  textoProduto = await page.evaluate(() => document.getElementById('viewRoot').textContent);
  check('O prefixo do campo muda de "R$" para "%"', await page.evaluate(() => {
    const campo = [...document.querySelectorAll('.form-grid.cols-3 .field')].find(f=>f.querySelector('label').textContent==='Taxas específicas deste produto');
    return campo.querySelector('.prefix').textContent === '%';
  }));
  check('Texto de ajuda muda para explicar que é embutido no preço (comissão de marketplace)', /embutida automaticamente no preço sugerido/.test(textoProduto));

  /* ============ (4) Com "%", some de "Custos adicionais" (R$) e vira % no preço ============ */
  check('"Custos adicionais" (R$) volta a mostrar só 8,00 (só "outros" — o valor em % não conta mais como custo)', await page.evaluate(() => Calc.calcularCustoFicha(Store.getFicha('ficha-bolo'), {}).custoAdicionais === 8));
  check('Nota explicando que a taxa de 15,0% não está em "Custos adicionais" aparece na tela', /não inclui a taxa de 15,0%/.test(textoProduto));

  await page.evaluate(() => { location.hash = '#/precificacao/ficha-bolo'; });
  await page.waitForTimeout(200);
  let textoPrecificacao = await page.locator('#viewRoot').innerText();
  check('Tela de Precificação mostra 15,0% em "Impostos/taxas/comissões"', /15,0%/.test(textoPrecificacao));
  check('Nota indica que os 15% são específicos deste produto', /específico deste produto/.test(textoPrecificacao));
  // custoBase = 8 (outros); precoComMargem = 8*1.5=12; preço = 12/(1-0.15) = 14,117...  ≈ R$14,12
  check('Preço sugerido embute a taxa de 15% corretamente (R$14,12)', /14,12/.test(textoPrecificacao));

  /* ============ (5) Voltar para "R$" volta a somar como custo, valor intacto ============ */
  await page.evaluate(() => { location.hash = '#/fichas/ficha-bolo'; });
  await page.waitForTimeout(200);
  await page.selectOption('.form-grid.cols-3 select', 'rs');
  await page.waitForTimeout(150);

  check('Store: taxaTipo voltou pra "rs"', await page.evaluate(() => Store.getFicha('ficha-bolo').custosAdicionais.taxaTipo === 'rs'));
  check('o mesmo valor (15) volta a somar como custo (Custos adicionais = 15+8=23)', await page.evaluate(() => Calc.calcularCustoFicha(Store.getFicha('ficha-bolo'), {}).custoAdicionais === 23));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Precificação — taxa específica do produto em %, Fase 4 parte 40) ===');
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
