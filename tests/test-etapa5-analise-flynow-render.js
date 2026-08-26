/* =====================================================================
   Smoke test da "Análise FLYNOW" (Dashboard) e do campo "segmento do
   negócio" (Configurações), num navegador real: texto gerado por regras
   comparando o mês com o anterior, sugestão de meta baseada em
   histórico real (nunca inventada), botão "usar sugestão como meta", e
   dica de segmento só aparecendo depois de configurado.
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

    const catVendas = { id:'cat-vendas', nome:'Vendas balcão', tipo:'entrada', grupo:null, criadoEm:new Date().toISOString() };
    const catCompras = { id:'cat-compras', nome:'Compras', tipo:'saida', grupo:'variavel', criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[catVendas, catCompras],
      // Julho/2026: mês anterior, COM dados (usado na comparação e na sugestão de meta).
      entradas:[
        { id:'e-jul', data:'2026-07-10', valor:1000, categoriaId:catVendas.id, descricao:'Venda de julho', formaPagamento:'PIX', clienteNome:'', vendaId:null, criadoEm:new Date().toISOString() },
        { id:'e-ago', data:'2026-08-10', valor:1200, categoriaId:catVendas.id, descricao:'Venda de agosto', formaPagamento:'PIX', clienteNome:'', vendaId:null, criadoEm:new Date().toISOString() }
      ],
      saidas:[
        { id:'s-jul', data:'2026-07-05', valor:400, categoriaId:catCompras.id, descricao:'Compra de julho', formaPagamento:'PIX', fornecedor:'', criadoEm:new Date().toISOString() },
        { id:'s-ago', data:'2026-08-05', valor:500, categoriaId:catCompras.id, descricao:'Compra de agosto', formaPagamento:'PIX', fornecedor:'', criadoEm:new Date().toISOString() }
      ],
      planejado:[], clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroDashboard = { mes:8, ano:2026 };
    location.hash = '#/dashboard';
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.waitForTimeout(250);
  let texto = (await page.locator('#viewRoot').innerText());

  check('Card "Análise FLYNOW" aparece no Dashboard', texto.includes('Análise FLYNOW'));
  check('Análise FLYNOW menciona o crescimento do faturamento em relação a julho (1000 → 1200 = +20%)', texto.includes('20,0%') || texto.includes('20.0%'));
  check('Análise FLYNOW menciona que o lucro ficou maior que em julho (700 vs 600 = +100)', texto.includes('100,00') && texto.toUpperCase().includes('MAIOR'));
  check('Análise FLYNOW avisa que nenhuma meta foi definida para agosto', texto.toUpperCase().includes('NENHUMA META'));
  check('Análise FLYNOW sugere uma meta para setembro baseada na média de julho (1000 x 1.05 = 1050)', texto.includes('1.050,00') && texto.toUpperCase().includes('SETEMBRO'));
  check('Botão "Usar sugestão como meta" aparece', await page.evaluate(() => !!document.querySelector('#cardAnaliseFlynow button')));
  check('Análise FLYNOW ainda NÃO tem nenhuma dica de segmento (segmento não configurado)', !texto.includes('Dica geral para o segmento'));
  check('Nenhum valor de meta foi gravado sozinho no Store antes de eu clicar em Salvar', await page.evaluate(() => Store.getMeta(9,2026) == null));

  // ---------- Clicar em "Usar sugestão como meta" e salvar ----------
  await page.evaluate(() => { document.querySelector('#cardAnaliseFlynow button').click(); });
  await page.waitForTimeout(150);
  const valorPreenchido = await page.inputValue('#dm_valor');
  check('Modal de meta abre pré-preenchido com a sugestão (1050)', Number(valorPreenchido) === 1050);
  await page.evaluate(() => { salvarMeta(); });
  await page.waitForTimeout(150);
  check('Meta de setembro foi gravada só depois do clique em Salvar (1050)', await page.evaluate(() => { const m = Store.getMeta(9,2026); return m && Number(m.valor)===1050; }));

  // ---------- Mês sem nenhum lançamento ----------
  await page.selectOption('#dash_filtroMes', '10');
  await page.waitForTimeout(200);
  const textoOutubro = await page.locator('#viewRoot').innerText();
  check('Mês sem lançamentos mostra aviso em vez de comparação inventada', textoOutubro.toUpperCase().includes('AINDA NÃO HÁ ENTRADAS OU SAÍDAS'));
  check('Mês sem lançamentos NÃO mostra botão de meta sugerida (sem base pra sugerir)', await page.evaluate(() => !document.querySelector('#cardAnaliseFlynow button')));
  await page.selectOption('#dash_filtroMes', '8');
  await page.waitForTimeout(200);

  // ---------- Configurar segmento do negócio e conferir a dica no Dashboard ----------
  await page.evaluate(() => { location.hash = '#/config'; });
  await page.waitForTimeout(200);
  check('Configurações mostra o campo "Segmento do negócio"', (await page.locator('#viewRoot').innerText()).includes('Segmento do negócio'));
  await page.selectOption('#cfg_segmento', 'alimentacao');
  await page.waitForTimeout(150);
  check('Segmento gravado no Store', await page.evaluate(() => Store.get().meta.segmentoNegocio === 'alimentacao'));

  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(200);
  const textoComSegmento = await page.locator('#viewRoot').innerText();
  check('Depois de configurar o segmento, a Análise FLYNOW mostra a dica de "alimentação"', textoComSegmento.includes('Dica geral para o segmento') && textoComSegmento.toLowerCase().includes('alimentação'));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (smoke test da Análise FLYNOW + segmento do negócio) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
