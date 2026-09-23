/* =====================================================================
   Smoke test do Ajuste 6 da Etapa 5, num navegador real:
   (1) tela "4 Caixinhas" — percentuais bloqueados até somar 100%, valor
       da semana vindo automaticamente das Entradas reais e editável
       (Fase 4/parte 41 — ver test-caixinhas-valor-semana-editavel-render.js
       para a cobertura completa da edição), divisão gerando 1 lançamento
       por caixinha, aviso ao tentar dividir a mesma semana de novo, e
       retirada manual (saída) registrada e refletida no saldo;
   (2) card semanal do Dashboard (Entradas/Saídas/Sobra da semana) com
       filtro de semana do ano, separado do filtro de mês.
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

    // Entradas dentro da semana ISO 2026-W34 (17 a 23/08/2026): 1.000,00 no total.
    const entradaSemana1 = { id:'ent-sem-1', data:'2026-08-18', valor:600, categoriaId:null, descricao:'', formaPagamento:'PIX', clienteNome:'', vendaId:null, contratoId:null, criadoEm:new Date().toISOString() };
    const entradaSemana2 = { id:'ent-sem-2', data:'2026-08-20', valor:400, categoriaId:null, descricao:'', formaPagamento:'Dinheiro', clienteNome:'', vendaId:null, contratoId:null, criadoEm:new Date().toISOString() };
    // Entrada fora da semana (deve ficar de fora da soma).
    const entradaForaSemana = { id:'ent-fora', data:'2026-08-05', valor:9999, categoriaId:null, descricao:'', formaPagamento:'PIX', clienteNome:'', vendaId:null, contratoId:null, criadoEm:new Date().toISOString() };
    const saidaSemana = { id:'sai-sem-1', data:'2026-08-19', valor:150, categoriaId:null, descricao:'', formaPagamento:'PIX', fornecedor:'', criadoEm:new Date().toISOString() };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[],
      categorias:[], entradas:[entradaSemana1, entradaSemana2, entradaForaSemana], saidas:[saidaSemana], planejado:[],
      clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroDashboard = { mes:8, ano:2026 };
    window._semanaDashboard = '2026-W34';
    window._semanaCaixinhas = '2026-W34';
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ============ (1) Card semanal do Dashboard ============ */
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(200);
  check('Card "Resumo da semana" aparece no Dashboard', await page.evaluate(() => !!document.getElementById('cardResumoSemana')));
  const semanaTexto = await page.evaluate(() => document.getElementById('cardResumoSemana').innerText);
  check('Entradas da semana somam só o que está dentro do período (600+400=1.000,00)', semanaTexto.includes('1.000,00'));
  check('Entrada fora da semana (9.999,00) NÃO aparece no card semanal', !semanaTexto.includes('9.999,00'));
  check('Saídas da semana aparecem (150,00)', semanaTexto.includes('150,00'));
  check('Sobra da semana é calculada (1.000 - 150 = 850,00)', semanaTexto.includes('850,00'));
  check('Seletor de semana existe no Dashboard', await page.evaluate(() => !!document.getElementById('dash_filtroSemana')));

  // Trocar a semana no Dashboard deve refletir no filtro (semana sem nenhuma entrada = tudo zerado).
  await page.evaluate(() => { document.getElementById('dash_filtroSemana').value = '2026-W40'; });
  await page.evaluate(() => { mudarFiltroSemanaDashboard(); });
  await page.waitForTimeout(150);
  // Nota: fmtBRL usa toLocaleString('pt-BR'), que no Chromium separa "R$" do valor com um
  // espaço "não separável" (U+00A0), não um espaço comum — por isso o regex usa \s (que
  // casa os dois) em vez de comparar a string literal "R$ 0,00".
  const textoSemanaZerada = await page.evaluate(() => document.getElementById('cardResumoSemana').innerText);
  check('Trocar para uma semana sem entradas zera o card', (textoSemanaZerada.match(/R\$\s*0,00/g) || []).length === 3);
  check('window._semanaDashboard foi atualizado', await page.evaluate(() => window._semanaDashboard === '2026-W40'));

  /* ============ (2) Tela "4 Caixinhas" ============ */
  await page.evaluate(() => { location.hash = '#/caixinhas'; });
  await page.waitForTimeout(200);
  check('Menu lateral contém o item "4 Caixinhas"', await page.evaluate(() => [...document.querySelectorAll('.nav-item')].some(n=>n.dataset.rota==='caixinhas')));
  check('Botão "Salvar percentuais" começa desabilitado (nenhum percentual definido ainda)', await page.evaluate(() => document.getElementById('cx_btnSalvarPct').disabled === true));
  check('Botão "Dividir esta semana" começa desabilitado (sem percentuais salvos)', await page.evaluate(() => document.querySelector('button[onclick="dividirSemanaCaixinhas()"]').disabled === true));

  // Preenche percentuais que NÃO somam 100% — deve continuar bloqueado.
  await page.fill('#cx_pct_operacional', '50');
  await page.fill('#cx_pct_investimento', '10');
  await page.fill('#cx_pct_reserva_emergencia', '10');
  await page.fill('#cx_pct_pro_labore', '10');
  await page.waitForTimeout(80);
  check('Soma de 80% continua com o botão de salvar desabilitado', await page.evaluate(() => document.getElementById('cx_btnSalvarPct').disabled === true));

  // Ajusta para somar exatamente 100%.
  await page.fill('#cx_pct_operacional', '40');
  await page.fill('#cx_pct_investimento', '20');
  await page.fill('#cx_pct_reserva_emergencia', '20');
  await page.fill('#cx_pct_pro_labore', '20');
  await page.waitForTimeout(80);
  check('Soma de 100% habilita o botão de salvar', await page.evaluate(() => document.getElementById('cx_btnSalvarPct').disabled === false));

  await page.evaluate(() => { salvarPercentuaisCaixinhas(); });
  await page.waitForTimeout(150);
  check('Percentuais foram salvos no Store', await page.evaluate(() => Store.getCaixinha('operacional').percentual === 40 && Store.getCaixinha('pro_labore').percentual === 20));

  // Valor da semana vem automaticamente da soma das Entradas reais (1.000,00),
  // num campo que desde a Fase 4/parte 41 é editável (ver
  // test-caixinhas-valor-semana-editavel-render.js para a cobertura completa
  // da edição/override) — aqui só confere que nasce certo, sem mexer nele.
  check('Campo "Entradas da semana (valor a dividir)" nasce com 1000.00, calculado automaticamente', await page.evaluate(() => document.getElementById('cx_valorSemana').value === '1000.00'));
  check('Existem 5 campos number na tela (4 percentuais + o valor da semana, editável)', await page.evaluate(() => document.querySelectorAll('#viewRoot input[type="number"]').length === 5));

  await page.evaluate(() => { dividirSemanaCaixinhas(); });
  await page.waitForTimeout(150);
  check('Dividir a semana cria 4 lançamentos (1 por caixinha)', await page.evaluate(() => Store.get().caixinhasLancamentos.length === 4));
  check('Lançamento da caixinha Operacional é 40% de 1.000 (400,00)', await page.evaluate(() => Store.get().caixinhasLancamentos.find(l=>l.caixinhaTipo==='operacional').valor === 400));
  check('Lançamento da caixinha Pró-labore é 20% de 1.000 (200,00)', await page.evaluate(() => Store.get().caixinhasLancamentos.find(l=>l.caixinhaTipo==='pro_labore').valor === 200));
  check('Todos os lançamentos da divisão têm o mesmo semanaOrigem (2026-W34)', await page.evaluate(() => Store.get().caixinhasLancamentos.every(l=>l.semanaOrigem==='2026-W34')));
  check('A divisão NÃO criou nenhuma Entrada real nova (continuam só as 3 originais)', await page.evaluate(() => Store.get().entradas.length === 3));

  await page.waitForTimeout(100);
  const textoAposDivisao = await page.locator('#viewRoot').innerText();
  check('Saldo acumulado da caixinha Operacional aparece (400,00)', textoAposDivisao.includes('400,00'));

  // Tentar dividir a mesma semana de novo deve mostrar um aviso na tela.
  await page.evaluate(() => { App.rerender(); });
  await page.waitForTimeout(100);
  check('Aviso de semana já dividida aparece ao reabrir a tela', (await page.locator('#viewRoot').innerText()).includes('já teve uma divisão registrada'));

  // Registrar uma retirada (saída) manual na caixinha Operacional.
  await page.evaluate(() => { abrirRetiradaCaixinha('operacional'); });
  await page.waitForTimeout(120);
  await page.fill('#cxr_valor', '150');
  await page.fill('#cxr_descricao', 'Compra de insumos');
  await page.evaluate(() => { salvarRetiradaCaixinha('operacional'); });
  await page.waitForTimeout(150);
  check('Retirada registrada como saída na caixinha certa', await page.evaluate(() => Store.get().caixinhasLancamentos.some(l=>l.caixinhaTipo==='operacional' && l.tipo==='saida' && l.valor===150)));
  const textoAposRetirada = await page.locator('#viewRoot').innerText();
  check('Saldo da caixinha Operacional desconta a retirada (400-150=250,00)', textoAposRetirada.includes('250,00'));
  // Ajuste pós-7.3 (ponto 6 da lista de ajustes) — a usuária pediu que toda
  // retirada de caixinha também gere uma Saída real (antes, por design da
  // Etapa 5/Ajuste 6, os lançamentos de caixinha nunca tocavam nas
  // Entradas/Saídas reais). A divisão da semana (entrada) continua sem
  // duplicar Entradas — só a retirada (saída) passou a gerar uma Saída.
  check('A divisão da semana NÃO criou nenhuma Entrada real nova (continuam só as 3 originais)', await page.evaluate(() => Store.get().entradas.length === 3));
  check('A retirada GEROU uma Saída real vinculada (1 original + 1 da retirada = 2)', await page.evaluate(() => Store.get().saidas.length === 2));
  check('A Saída gerada pela retirada tem o valor certo e o vínculo com o lançamento de caixinha', await page.evaluate(() => {
    const lanc = Store.get().caixinhasLancamentos.find(l=>l.caixinhaTipo==='operacional' && l.tipo==='saida' && l.valor===150);
    const saida = Store.get().saidas.find(s=>s.caixinhaLancamentoId===lanc.id);
    return !!saida && saida.valor===150 && /Retirada da caixinha Operacional/.test(saida.descricao);
  }));

  check('Nenhum erro de JS durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (smoke test do Ajuste 6 — 4 Caixinhas + card semanal do Dashboard) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
