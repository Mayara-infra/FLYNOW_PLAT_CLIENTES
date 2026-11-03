/* =====================================================================
   Fase 4, parte 96 — "Valor em caixa" vira ponto de partida.
   ---------------------------------------------------------------------
   Pedido da Mayara, com print do Dashboard (card "Valor em caixa", R$
   3.218,77 cadastrado, "atualizado por você em 26/10/2026 · não muda com
   o filtro de período"):

   "eu fiz uma saida agora e o valor de caixa não atualizou"

   Contexto: na entrega #92 ela tinha pedido o oposto — que o card SÓ
   mudasse quando ela voltasse em Configurações e atualizasse o valor,
   porque a versão anterior estava somando (dobrando) lançamentos já
   contados no número que ela digitava. A versão 100% congelada da #92
   resolveu aquele bug, mas criou este problema novo: nenhuma Saída/
   Entrada nova refletia no card. Perguntada como preferia, escolheu a
   opção "vira ponto de partida": o valor cadastrado é uma base numa
   data, e dali pra frente novas Entradas/Saídas atualizam o número
   sozinhas — sem contar de novo o que já estava incluído antes (ou no
   mesmo dia) da data cadastrada.

   Cobre: Calc.valorEmCaixaAtual com a nova regra já é testado a fundo em
   tests/test-store-mock.js — aqui confirmamos (a) o texto novo do KPI no
   Dashboard, (b) que digitar um novo "Valor em caixa" em Configurações
   carimba a data de hoje automaticamente (pra nunca mais ficar com uma
   data velha apontando pro cálculo, reintroduzindo o bug de duplicidade),
   e (c) o fluxo completo ponta a ponta: cadastra valor, lança uma Saída
   depois da data, o Dashboard reflete a subtração sozinho.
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

    Store._state = {
      meta:{ empresa:'Flynow Consultoria de negocios', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null, saldoInicialCaixa:null, saldoInicialData:null, cnpj:'', enderecoCep:'', enderecoRua:'', enderecoNumero:'', enderecoComplemento:'', enderecoBairro:'', enderecoCidade:'', enderecoEstado:'', whatsappCatalogo:'', logoSistemaUrl:null, abasOcultas:[] },
      insumos:[], fichas:[], custosFixos:[], taxas:[], notificacoes:[], fretes:[],
      categorias:[], saidas:[], planejado:[], comprasCartao:[], cartoes:[],
      // Uma entrada "neutra" só pra tirar o Dashboard do estado vazio
      // ("Vamos começar!", que esconde o grid de KPIs inteiro) — não entra
      // em nenhuma conta deste teste porque é de um ano bem anterior.
      entradas:[ { id:'ent-neutra', data:'2020-01-01', valor:1, categoriaId:null, formaPagamento:'PIX', clienteNome:'', clienteId:null, vendaId:null, contratoId:null, taxas:null, desconto:null, criadoEm:new Date().toISOString() } ],
      clientes:[], vendas:[], orcamentos:[], servicos:[], metas:[], reservas:[], combos:[], movimentosEstoque:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[],
      usuariosEmpresa:[{ id:'user-1', nome:'Mayara', email:'mayara@flynow.com', papel:'company_admin', funcao:'', criadoEm:new Date().toISOString(), ultimoAcesso:null }]
    };
    Store._companyId = 'comp-flynow';
    Auth.state = { session:{}, userId:'user-1', nome:'Mayara', email:'mayara@flynow.com', papel:'company_admin', companyId:'comp-flynow', empresaNome:'Flynow Consultoria de negocios' };
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
  });

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  /* ---------------- (1) Configurações: digitar o valor carimba a data de hoje sozinho ---------------- */
  await page.evaluate(() => { location.hash = '#/config'; });
  await page.waitForTimeout(200);
  await page.fill('#cfg_saldoInicialCaixa', '3218.77');
  await page.dispatchEvent('#cfg_saldoInicialCaixa', 'change');
  await page.waitForTimeout(150);
  const hojeISO = await page.evaluate(() => {
    const h = new Date();
    return `${h.getFullYear()}-${String(h.getMonth()+1).padStart(2,'0')}-${String(h.getDate()).padStart(2,'0')}`;
  });
  const metaDepoisDigitar = await page.evaluate(() => ({ valor: Store.get().meta.saldoInicialCaixa, data: Store.get().meta.saldoInicialData, atualizadoEm: Store.get().meta.saldoInicialAtualizadoEm }));
  check('Digitar um novo "Valor em caixa" grava o valor certo', Math.abs(metaDepoisDigitar.valor - 3218.77) < 0.001);
  check('Digitar um novo "Valor em caixa" carimba a DATA DE HOJE sozinho (evita reintroduzir o bug de duplicidade por data velha esquecida)', metaDepoisDigitar.data === hojeISO);
  const inputDataNaTela = await page.evaluate(() => document.getElementById('cfg_saldoInicialData').value);
  check('O campo "Data do valor em caixa" na tela também mostra a data de hoje, já re-renderizado', inputDataNaTela === hojeISO);
  // Fase 4, parte 98 — além da data, carimba também o HORÁRIO exato (usado
  // pra desempatar lançamentos do mesmo dia — ver seção (4) abaixo).
  check('Digitar um novo "Valor em caixa" também carimba o HORÁRIO exato (saldoInicialAtualizadoEm), não só a data', !!metaDepoisDigitar.atualizadoEm && !isNaN(new Date(metaDepoisDigitar.atualizadoEm).getTime()));

  /* ---------------- (2) Limpar o valor também limpa a data ---------------- */
  await page.fill('#cfg_saldoInicialCaixa', '');
  await page.dispatchEvent('#cfg_saldoInicialCaixa', 'change');
  await page.waitForTimeout(150);
  const metaDepoisLimpar = await page.evaluate(() => ({ valor: Store.get().meta.saldoInicialCaixa, data: Store.get().meta.saldoInicialData, atualizadoEm: Store.get().meta.saldoInicialAtualizadoEm }));
  check('Limpar o "Valor em caixa" zera o valor', metaDepoisLimpar.valor === null);
  check('Limpar o "Valor em caixa" também zera a data (não deixa uma data órfã)', metaDepoisLimpar.data === null);
  check('Limpar o "Valor em caixa" também zera o horário carimbado', metaDepoisLimpar.atualizadoEm === null);

  /* ---------------- (3) Fluxo completo: valor manual numa data passada + Saída lançada depois → Dashboard reflete sozinho ---------------- */
  await page.evaluate(() => {
    Store.updateMeta({ saldoInicialCaixa: 1000, saldoInicialData: '2026-10-20' });
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(200);
  const kpiAntes = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.kpi-tile'));
    const tile = tiles.find(t => /valor em caixa/i.test(t.textContent));
    return tile ? { valor: tile.querySelector('.val').textContent.trim(), sub: tile.querySelector('.sub').textContent.trim() } : null;
  });
  check('KPI "Valor em caixa" mostra o valor manual (1.000,00) antes de qualquer lançamento novo', kpiAntes && /1\.?000,00/.test(kpiAntes.valor));
  check('Subtítulo do KPI fala em "ponto de partida" e cita a data cadastrada (20/10/2026)', kpiAntes && /ponto de partida/i.test(kpiAntes.sub) && /20\/10\/2026/.test(kpiAntes.sub));
  check('Subtítulo do KPI ainda deixa claro que atualiza sozinho com novas entradas/saídas', kpiAntes && /atualiza sozinho/i.test(kpiAntes.sub));

  // Lança uma Saída DEPOIS da data do valor manual (cenário exato do print da Mayara).
  // Store.addSaida sozinho não re-renderiza a tela (quem faz isso é o
  // handler do formulário na UI) — chamamos App.rerender() explicitamente
  // pra simular o que acontece depois que ela salva o lançamento de verdade.
  await page.evaluate(() => {
    Store.addSaida({ data:'2026-10-30', valor: 150, descricao:'Saída de teste — deve refletir sozinha no Valor em caixa' });
    App.rerender();
  });
  await page.waitForTimeout(200);
  const kpiDepoisSaida = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.kpi-tile'));
    const tile = tiles.find(t => /valor em caixa/i.test(t.textContent));
    return tile ? tile.querySelector('.val').textContent.trim() : null;
  });
  check('Depois de lançar uma Saída com data DEPOIS do valor manual, o KPI já reflete a subtração sozinho (1.000 - 150 = 850,00)', /850,00/.test(kpiDepoisSaida||''));

  // Uma Entrada com data ANTES (ou no mesmo dia) do valor manual não deve alterar o KPI.
  await page.evaluate(() => {
    Store.addEntrada({ data:'2026-10-20', valor: 999, descricao:'Entrada de teste — MESMO DIA do valor manual, não deve contar' });
    App.rerender();
  });
  await page.waitForTimeout(200);
  const kpiDepoisEntradaMesmoDia = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.kpi-tile'));
    const tile = tiles.find(t => /valor em caixa/i.test(t.textContent));
    return tile ? tile.querySelector('.val').textContent.trim() : null;
  });
  check('Uma Entrada no MESMO DIA da data do valor manual não altera o KPI (continua 850,00 — evita duplicar o que já tinha sido contado)', /850,00/.test(kpiDepoisEntradaMesmoDia||''));

  /* ---------------- (4) Fase 4, parte 98 — o cenário exato que ela reportou de volta:
     "dei uma saida e nao atualizou o caixa", com o ponto de partida E a
     saída no MESMO dia. Simula a ordem real: ela salva o "Valor em caixa"
     em Configurações (carimbando o horário) e só DEPOIS lança a Saída
     (que nasce com criadoEm = agora, naturalmente depois do horário salvo). ---------------- */
  await page.evaluate(() => { location.hash = '#/config'; });
  await page.waitForTimeout(150);
  await page.fill('#cfg_saldoInicialCaixa', '2000');
  await page.dispatchEvent('#cfg_saldoInicialCaixa', 'change');
  await page.waitForTimeout(150);
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(150);
  const kpiLogoAposSalvar = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.kpi-tile'));
    const tile = tiles.find(t => /valor em caixa/i.test(t.textContent));
    return tile ? tile.querySelector('.val').textContent.trim() : null;
  });
  check('Logo depois de salvar o "Valor em caixa" (2.000,00), o KPI já mostra esse valor', /2\.000,00/.test(kpiLogoAposSalvar||''));

  // Lança a Saída DEPOIS de salvar o valor, NO MESMO DIA (cenário real
  // relatado: "o ponto de partida foi hoje e o lançamento hoje").
  await page.evaluate(() => {
    Store.addSaida({ data: new Date().toISOString().substring(0,10), valor: 120, descricao:'Saída de teste — MESMO DIA, lançada DEPOIS de salvar o valor em caixa' });
    App.rerender();
  });
  await page.waitForTimeout(200);
  const kpiDepoisSaidaMesmoDia = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.kpi-tile'));
    const tile = tiles.find(t => /valor em caixa/i.test(t.textContent));
    return tile ? tile.querySelector('.val').textContent.trim() : null;
  });
  check('Uma Saída lançada no MESMO DIA do ponto de partida, mas DEPOIS de salvar o valor, já reflete sozinha no KPI (2.000 - 120 = 1.880,00) — é exatamente o caso que a Mayara reportou', /1\.880,00/.test(kpiDepoisSaidaMesmoDia||''));

  // Agora o caso oposto: um lançamento que já EXISTIA antes de ela salvar o
  // valor (mesmo dia) — continua de fora, senão reabre o bug da #92.
  await page.evaluate(() => {
    Store._state.saidas.push({ id:'saida-anterior-ao-valor', data: new Date().toISOString().substring(0,10), valor: 300, categoriaId:null, descricao:'Saída já existente ANTES de salvar o valor em caixa', criadoEm: new Date(Date.now() - 60*60*1000).toISOString() });
  });
  await page.evaluate(() => { location.hash = '#/config'; });
  await page.waitForTimeout(150);
  await page.fill('#cfg_saldoInicialCaixa', '');
  await page.dispatchEvent('#cfg_saldoInicialCaixa', 'change');
  await page.waitForTimeout(100);
  await page.fill('#cfg_saldoInicialCaixa', '5000');
  await page.dispatchEvent('#cfg_saldoInicialCaixa', 'change');
  await page.waitForTimeout(150);
  await page.evaluate(() => { location.hash = '#/dashboard'; });
  await page.waitForTimeout(150);
  const kpiComSaidaAnterior = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.kpi-tile'));
    const tile = tiles.find(t => /valor em caixa/i.test(t.textContent));
    return tile ? tile.querySelector('.val').textContent.trim() : null;
  });
  check('Uma Saída que já existia ANTES de ela salvar o valor (mesmo dia, criadoEm no passado) continua de fora — não subtrai de novo (mostra só o valor digitado, 5.000,00)', /5\.000,00/.test(kpiComSaidaAnterior||''));

  /* ---------------- (5) Editar a "Data do valor em caixa" manualmente volta ao modo conservador ---------------- */
  await page.evaluate(() => { location.hash = '#/config'; });
  await page.waitForTimeout(150);
  const temHorarioAntes = await page.evaluate(() => !!Store.get().meta.saldoInicialAtualizadoEm);
  check('Antes de editar a data manualmente, o horário carimbado ainda está presente', temHorarioAntes);
  await page.fill('#cfg_saldoInicialData', '2026-10-01');
  await page.dispatchEvent('#cfg_saldoInicialData', 'change');
  await page.waitForTimeout(150);
  const horarioDepoisEditarData = await page.evaluate(() => Store.get().meta.saldoInicialAtualizadoEm);
  check('Editar a "Data do valor em caixa" manualmente LIMPA o horário carimbado (volta a excluir tudo do mesmo dia, pra ficar seguro)', horarioDepoisEditarData === null);

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO ("Valor em caixa" vira ponto de partida — Fase 4 parte 96) ===');
  if(pageErrors.length) console.log('Erros JS:', pageErrors);
  let allOk = true;
  checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
  console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');

  await browser.close();
  process.exit(allOk?0:1);
})();
