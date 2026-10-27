/* =====================================================================
   Correção — 4 Caixinhas: botão de excluir lançamento ficava inacessível
   "por conta da formatação".

   Histórico: a usuária mandou 2 prints mostrando a coluna "Descrição"
   cortada na borda direita de cada card (texto como "Divisão da semana
   2026-W34 (2026-08-17 a 2026-08-23)" bem comprido) e disse: "EU NÃO
   CONSIGO EXCLUIR OS ITENS DA CAIXINHA, POR CONTA DDA FORMATAÇÃO". A
   1ª correção envolveu a tabela num wrapper `overflow-x:auto` + quebra
   de linha na Descrição — resolvia o botão ficar inalcançável, mas o
   texto da descrição continuava espremido numa coluna estreita demais
   (cada linha só cabia 1-2 caracteres), e ela reportou de volta que
   ainda precisava "arrastar" pra conseguir ler o detalhamento.

   Fase 4, parte 94 — correção definitiva: a tabela foi trocada por uma
   lista empilhada (`.cx-lancamentos`/`.cx-lancamento-item`, ver
   js/render-caixinhas.js) — data/tipo/valor/excluir numa linha
   compacta, e a Descrição em largura CHEIA do card, logo abaixo,
   quebrando linha normalmente. Não existe mais nenhuma coluna estreita
   pra espremer texto, então nunca mais precisa rolar/arrastar pra nada
   dentro do card, por mais comprida que a descrição seja.

   Este teste usa de propósito uma descrição BEM comprida (o mesmo texto
   real gerado por "Dividir a semana", que foi o caso original
   reportado) dentro de um card estreito, e confirma tanto que o botão
   de excluir continua clicável e funcional quanto que nada no card
   precisa de rolagem horizontal pra ser lido.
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

    // Mesmo texto de descrição real (comprido) gerado por "Dividir a semana" — o caso reportado pela usuária.
    const descricaoLonga = 'Divisão da semana 2026-W34 (2026-08-17 a 2026-08-23)';
    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[], saidas:[{ id:'sai-1', data:'2026-08-20', valor:1000, categoriaId:null, descricao:'Retirada da caixinha Operacional', formaPagamento:'Pix', caixinhaLancamentoId:'cx-2', criadoEm:new Date().toISOString() }], planejado:[],
      clientes:[], vendas:[], servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[
        { tipo:'operacional', percentual:50 },
        { tipo:'investimento', percentual:10 },
        { tipo:'reserva_emergencia', percentual:10 },
        { tipo:'pro_labore', percentual:30 }
      ],
      caixinhasLancamentos:[
        { id:'cx-1', caixinhaTipo:'operacional', tipo:'entrada', valor:1780.16, data:'2026-08-20', descricao:descricaoLonga, semanaOrigem:'2026-W34', criadoEm:new Date().toISOString() },
        { id:'cx-2', caixinhaTipo:'operacional', tipo:'saida', valor:1000, data:'2026-08-20', descricao:'', semanaOrigem:null, criadoEm:new Date().toISOString() }
      ]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._semanaCaixinhas = '2026-W34';
  });
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.evaluate(() => { location.hash = '#/caixinhas'; });
  await page.waitForTimeout(250);

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  check('Existe exatamente 1 lista de lançamentos na tela (só a caixinha Operacional tem lançamento nesta massa de teste)', await page.evaluate(() => document.querySelectorAll('#viewRoot .cx-lancamentos').length === 1));
  check('A lista tem os 2 lançamentos da caixinha Operacional (não é mais uma tabela larga)', await page.evaluate(() => document.querySelectorAll('#viewRoot .cx-lancamento-item').length === 2));
  check('O card da caixinha não precisa de rolagem horizontal pra nada (nunca mais arrastar pros lados) — Fase 4, parte 94', await page.evaluate(() => {
    const item = document.querySelector('#viewRoot .cx-lancamento-item');
    const card = item && item.closest('.card');
    return !!card && card.scrollWidth <= card.clientWidth + 1;
  }));

  check('O texto comprido da Descrição aparece na tela, em largura cheia (não foi cortado silenciosamente)', await page.evaluate(() => {
    return document.querySelector('#viewRoot').innerText.includes('Divisão da semana 2026-W34');
  }));

  const btnExcluir = page.locator('button.btn-icon[onclick*="cx-1"]');
  check('O botão de excluir (🗑️) do lançamento existe no DOM', await btnExcluir.count() === 1);

  const box = await btnExcluir.boundingBox();
  check('O botão de excluir tem uma posição/tamanho visível na tela (não é width/height 0, não ficou fora da área renderizada)', !!box && box.width > 0 && box.height > 0);

  // O teste central do bug relatado: o botão precisa estar de fato CLICÁVEL
  // (o Playwright já garante visibilidade+não-obstrução antes de clicar;
  // se a formatação ainda escondesse/cortasse o botão, este clique falharia
  // com timeout, do mesmo jeito que a usuária não conseguia clicar nele).
  await btnExcluir.click({ timeout: 5000 });
  await page.waitForTimeout(200);

  check('O lançamento "cx-1" (o de descrição comprida) foi removido do Store ao clicar em excluir', await page.evaluate(() => {
    return !Store.get().caixinhasLancamentos.some(l => l.id === 'cx-1');
  }));
  check('O outro lançamento ("cx-2", retirada) continua intacto — exclusão não afetou o resto', await page.evaluate(() => {
    return Store.get().caixinhasLancamentos.some(l => l.id === 'cx-2');
  }));
  check('A Saída real gerada pela retirada (cx-2) não foi tocada por excluir OUTRO lançamento', await page.evaluate(() => {
    const s = Store.get().saidas.find(s => s.id === 'sai-1');
    return !!s && s.caixinhaLancamentoId === 'cx-2';
  }));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (4 Caixinhas — excluir lançamento acessível mesmo com descrição longa) ===');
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
