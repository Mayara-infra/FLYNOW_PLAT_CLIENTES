/* =====================================================================
   Fase 4, parte 41 — 4 Caixinhas: "Entradas da semana (valor a dividir)"
   continua vindo automaticamente da soma das Entradas reais, mas agora
   é EDITÁVEL antes de dividir (pedido da usuária: "eu quero que o valor
   da semana que as caixinhas puxam, continue puxando mas que seja
   editavel"). Smoke test de tela, num navegador real. Cobre:

   1. Campo nasce com o valor automático (soma das Entradas reais da
      semana), pré-preenchido mas editável — sem mudança pra quem nunca
      mexer nele.
   2. Editar o valor NÃO é salvo em lugar nenhum (é só da tela/sessão) —
      aparece um aviso "valor alterado manualmente" com link para
      restaurar o automático.
   3. Dividir a semana com o valor editado usa o valor DIGITADO (não o
      automático) para calcular o valor de cada caixinha, e anota o
      ajuste na descrição do lançamento (auditabilidade).
   4. O link "Usar o valor automático" restaura o valor da soma real.
   5. Trocar de semana sempre reseta a edição — a semana nova volta a
      mostrar o valor automático dela, nunca o override da semana
      anterior.
   6. Recarregar a tela (App.rerender, sem trocar de semana) mantém o
      valor editado — é assim que dividirSemanaCaixinhas() consegue lê-lo.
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

    // Semana ISO 2026-W34 (17 a 23/08/2026): Entradas reais somam 1.000,00.
    const entradaSemana1 = { id:'ent-sem-1', data:'2026-08-18', valor:600, categoriaId:null, descricao:'', formaPagamento:'PIX', clienteNome:'', vendaId:null, contratoId:null, criadoEm:new Date().toISOString() };
    const entradaSemana2 = { id:'ent-sem-2', data:'2026-08-20', valor:400, categoriaId:null, descricao:'', formaPagamento:'Dinheiro', clienteNome:'', vendaId:null, contratoId:null, criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[entradaSemana1, entradaSemana2], saidas:[], planejado:[],
      clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[
        { tipo:'operacional', percentual:40 },
        { tipo:'investimento', percentual:20 },
        { tipo:'reserva_emergencia', percentual:20 },
        { tipo:'pro_labore', percentual:20 }
      ],
      caixinhasLancamentos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._semanaCaixinhas = '2026-W34';
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.evaluate(() => { location.hash = '#/caixinhas'; });
  await page.waitForTimeout(200);

  /* ============ (1) Campo nasce com o valor automático, editável ============ */
  check('Campo "Entradas da semana" existe e é um input number (editável)', await page.evaluate(() => {
    const el = document.getElementById('cx_valorSemana');
    return !!el && el.tagName === 'INPUT' && el.type === 'number';
  }));
  check('Campo nasce com o valor automático (1000.00 = 600+400)', await page.evaluate(() => document.getElementById('cx_valorSemana').value === '1000.00'));
  let texto = await page.locator('#viewRoot').innerText();
  check('Nenhum aviso de "alterado manualmente" aparece ainda', !/alterado manualmente/.test(texto));
  check('Texto explica que o valor é sugerido automaticamente e editável', /Sugerido automaticamente.*edite se precisar/.test(texto));

  /* ============ (2) Editar o valor não é salvo em lugar nenhum — só na tela ============ */
  await page.fill('#cx_valorSemana', '700');
  await page.evaluate(() => document.getElementById('cx_valorSemana').dispatchEvent(new Event('change')));
  await page.waitForTimeout(150);

  check('window._cxValorSemanaOverride guarda o valor digitado (700) pra esta semana', await page.evaluate(() => window._cxValorSemanaOverride && window._cxValorSemanaOverride.semana === '2026-W34' && window._cxValorSemanaOverride.valor === 700));
  check('Store NÃO foi tocado pela edição (nada de Entradas/Caixinhas persistido)', await page.evaluate(() => Store.get().caixinhasLancamentos.length === 0));
  texto = await page.locator('#viewRoot').innerText();
  check('Aviso "valor alterado manualmente" aparece, citando o automático (1.000,00)', /alterado manualmente/.test(texto) && /1.000,00/.test(texto));
  check('Campo mostra o valor editado (700.00)', await page.evaluate(() => document.getElementById('cx_valorSemana').value === '700.00'));

  /* ============ (3) Dividir com o valor editado usa 700, não 1.000 ============ */
  await page.evaluate(() => { dividirSemanaCaixinhas(); });
  await page.waitForTimeout(150);
  check('Dividir cria 4 lançamentos', await page.evaluate(() => Store.get().caixinhasLancamentos.length === 4));
  check('Caixinha Operacional recebe 40% de 700 (280,00), não de 1.000', await page.evaluate(() => Store.get().caixinhasLancamentos.find(l=>l.caixinhaTipo==='operacional').valor === 280));
  check('Caixinha Pró-labore recebe 20% de 700 (140,00)', await page.evaluate(() => Store.get().caixinhasLancamentos.find(l=>l.caixinhaTipo==='pro_labore').valor === 140));
  check('A divisão NÃO criou nenhuma Entrada real nova (continuam só as 2 originais)', await page.evaluate(() => Store.get().entradas.length === 2));
  check('Descrição do lançamento anota o ajuste manual (700,00 no lugar de 1.000,00), para auditabilidade', await page.evaluate(() => {
    const l = Store.get().caixinhasLancamentos.find(l=>l.caixinhaTipo==='operacional');
    return /ajustado manualmente/.test(l.descricao) && /700,00/.test(l.descricao) && /1.000,00/.test(l.descricao);
  }));

  /* ============ (4) Link "Usar o valor automático" restaura a soma real ============ */
  await page.evaluate(() => { restaurarValorSemanaAutomatico(); });
  await page.waitForTimeout(150);
  check('window._cxValorSemanaOverride foi limpo', await page.evaluate(() => window._cxValorSemanaOverride === null));
  check('Campo volta a mostrar o valor automático (1000.00)', await page.evaluate(() => document.getElementById('cx_valorSemana').value === '1000.00'));
  texto = await page.locator('#viewRoot').innerText();
  check('Aviso de "alterado manualmente" some depois de restaurar', !/alterado manualmente/.test(texto));

  /* ============ (5) Trocar de semana reseta a edição ============ */
  await page.fill('#cx_valorSemana', '250');
  await page.evaluate(() => document.getElementById('cx_valorSemana').dispatchEvent(new Event('change')));
  await page.waitForTimeout(150);
  check('Edição registrada antes de trocar de semana (250)', await page.evaluate(() => window._cxValorSemanaOverride && window._cxValorSemanaOverride.valor === 250));

  await page.evaluate(() => { document.getElementById('cx_semana').value = '2026-W40'; });
  await page.evaluate(() => { mudarSemanaCaixinhas(); });
  await page.waitForTimeout(150);
  check('Trocar de semana limpa o override', await page.evaluate(() => window._cxValorSemanaOverride === null));
  check('Semana nova (sem Entradas) mostra o valor automático dela (0.00), não o 250 da semana anterior', await page.evaluate(() => document.getElementById('cx_valorSemana').value === '0.00'));

  /* ============ (6) App.rerender() (sem trocar de semana) mantém o valor editado ============ */
  await page.evaluate(() => { document.getElementById('cx_semana').value = '2026-W34'; });
  await page.evaluate(() => { mudarSemanaCaixinhas(); });
  await page.waitForTimeout(120);
  await page.fill('#cx_valorSemana', '333');
  await page.evaluate(() => document.getElementById('cx_valorSemana').dispatchEvent(new Event('change')));
  await page.waitForTimeout(120);
  await page.evaluate(() => { App.rerender(); });
  await page.waitForTimeout(120);
  check('Um App.rerender() qualquer (ex: outra ação na tela) não perde o valor editado da mesma semana (333.00)', await page.evaluate(() => document.getElementById('cx_valorSemana').value === '333.00'));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (4 Caixinhas — valor da semana editável, Fase 4 parte 41) ===');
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
