/* =====================================================================
   Fase 4, parte 89 — "Compras no cartão" (Planejado x Realizado) ganha
   uma coluna de progresso das parcelas. Pedido da Mayara, com 1 print da
   tela de "Planejado x Realizado":

   "QUERO UMA COLUNA DE QUANTAS PARECLAS EU JA PAGUEI, TIPO 2/5, 5/12, E
   TAMBEM ME AVISAR QUANDO FOR A ULTIMA PARCELA COLOCAR UM EMOGI
   COMEMORANDO QUE JA ESTA ACABANDO"

   Cobre:
   (1) Calc.parcelasPagasCompraCartao — contagem "pagas/total" por data
       (dataPrevista <= hoje), com `hojeStr` controlado (determinístico).
   (2) A tabela "Compras no cartão" ganhou a coluna "Pagas" mostrando
       "X/Y" pra cada compra.
   (3) Quando só falta a última parcela (ou já pagou todas), aparece o
       emoji 🎉 — e NÃO aparece quando ainda está no meio do caminho.
   Pra (2)/(3), a data "de hoje" usada pela tela de verdade (sem
   `hojeStr`) é congelada via um `window.Date` falso, já que
   `renderCardComprasCartaoHtml`/`_progressoParcelasCartaoHtml` chamam
   `Calc.parcelasPagasCompraCartao` sem passar a data — pega sempre a
   data real do sistema.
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

  const checks = [];
  function check(name, cond){ checks.push({name, ok: !!cond}); }

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  await page.evaluate(() => {
    // Congela "hoje" em 10/10/2026 pra tela (sem isso, Calc.parcelasPagasCompraCartao
    // usaria a data real do sistema, tornando o teste não-determinístico).
    const AGORA_FIXO = new (Function.prototype.bind.call(Date, null, 2026, 9, 10, 12, 0, 0))().getTime();
    const RealDate = Date;
    class DataFalsa extends RealDate {
      constructor(...args){
        if(args.length === 0) return new RealDate(AGORA_FIXO);
        return new RealDate(...args);
      }
      static now(){ return AGORA_FIXO; }
    }
    window.Date = DataFalsa;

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

    const catMateriais = { id:'cat-materiais', nome:'Materiais de trabalho', tipo:'saida', grupo:null, transferencia:false, criadoEm:new Date().toISOString() };
    const cartao1 = { id:'cartao-1', nome:'Nubank Itálo', criadoEm:new Date().toISOString() };

    // (hoje congelado = 2026-10-10)
    // Compra "no meio do caminho": 1ª parcela em 2026-09-05 (dia 20 da
    // compra já tinha passado o dia de pagamento 5), parcelas seguintes
    // mês a mês — só a de set/26 (05) e out/26 (05) já venceram até hoje
    // (10/10), a de nov/26 (05) ainda não. pagas=2, total=9.
    const compraMeio = {
      id:'cc-meio', cartaoId:'cartao-1', categoriaId:'cat-materiais', item:'Capsulas de café',
      fornecedor:'SHOPEE', valorTotal:900, parcelas:9, diaPagamento:5, dataCompra:'2026-08-20', criadoEm:new Date().toISOString()
    };
    // Compra "quase acabando": 1ª parcela em 2026-06-15 (dia 10 da compra,
    // antes do dia de pagamento 15, cai no mesmo mês), parcelas em
    // 06,07,08,09,10/2026 (dia 15) — até hoje (10/10) só a de 10/26 (dia
    // 15) ainda não venceu. pagas=4, total=5 — falta só a última.
    const compraQuaseFim = {
      id:'cc-quase-fim', cartaoId:'cartao-1', categoriaId:'cat-materiais', item:'Movel escritorio',
      fornecedor:'SHOPEE', valorTotal:500, parcelas:5, diaPagamento:15, dataCompra:'2026-06-10', criadoEm:new Date().toISOString()
    };
    // Compra "totalmente quitada": todas as 3 parcelas (jan/fev/mar 2026)
    // já venceram há muito tempo. pagas=3, total=3.
    const compraQuitada = {
      id:'cc-quitada', cartaoId:'cartao-1', categoriaId:'cat-materiais', item:'Kit escritorio',
      fornecedor:'SHOPEE', valorTotal:300, parcelas:3, diaPagamento:1, dataCompra:'2026-01-01', criadoEm:new Date().toISOString()
    };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], categoriasProduto:[],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[ catMateriais ],
      entradas:[], saidas:[], planejado:[],
      comprasCartao:[ compraMeio, compraQuaseFim, compraQuitada ],
      cartoes:[ cartao1 ],
      clientes:[], vendas:[],
      servicos:[], metas:[], reservas:[], contratos:[],
      caixinhas:[], caixinhasLancamentos:[]
    };
    Store._companyId = 'company-teste';
    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appShell').style.display = 'flex';
    App.wireStaticUI();
    App.montarMenu();
    window._filtroPlanejado = { mes:10, ano:2026 };
  });

  /* ---------------- (1) Calc.parcelasPagasCompraCartao — determinístico, com hojeStr explícito ---------------- */
  const calcMeio = await page.evaluate(() => Calc.parcelasPagasCompraCartao(Store.getCompraCartao('cc-meio'), '2026-10-10'));
  check('Calc.parcelasPagasCompraCartao conta certo no meio do caminho (2/9)', calcMeio.pagas===2 && calcMeio.total===9);
  check('Calc.parcelasPagasCompraCartao: no meio do caminho NÃO marca "falta a última"', calcMeio.faltamUltima===false);

  const calcQuaseFim = await page.evaluate(() => Calc.parcelasPagasCompraCartao(Store.getCompraCartao('cc-quase-fim'), '2026-10-10'));
  check('Calc.parcelasPagasCompraCartao conta certo quase no fim (4/5)', calcQuaseFim.pagas===4 && calcQuaseFim.total===5);
  check('Calc.parcelasPagasCompraCartao marca "falta a última" quando só resta 1 parcela', calcQuaseFim.faltamUltima===true);

  const calcQuitada = await page.evaluate(() => Calc.parcelasPagasCompraCartao(Store.getCompraCartao('cc-quitada'), '2026-10-10'));
  check('Calc.parcelasPagasCompraCartao conta certo quando já quitou tudo (3/3)', calcQuitada.pagas===3 && calcQuitada.total===3);
  check('Calc.parcelasPagasCompraCartao marca "falta a última" (0, já quitada) também', calcQuitada.faltamUltima===true);

  const calcSemHojeExplicito = await page.evaluate(() => Calc.parcelasPagasCompraCartao(Store.getCompraCartao('cc-quitada')));
  check('Calc.parcelasPagasCompraCartao funciona sem passar hojeStr (usa a data real/congelada)', calcSemHojeExplicito.pagas===3 && calcSemHojeExplicito.total===3);

  /* ---------------- (2)/(3) Tabela "Compras no cartão" mostra a coluna "Pagas" com o progresso certo ---------------- */
  await page.evaluate(() => { App.navigate('planejado'); });
  await page.waitForTimeout(200);

  check('A tabela de Compras no cartão tem a coluna "Pagas" no cabeçalho', await page.evaluate(() => {
    const ths = [...document.querySelectorAll('#cardComprasCartao table thead th')].map(th=>th.textContent.trim());
    return ths.includes('Pagas');
  }));

  const textoLinhaMeio = await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardComprasCartao tbody tr')].find(tr=>tr.textContent.includes('Capsulas de café'));
    return tr ? tr.querySelector('td[data-label="Pagas"]').textContent.trim() : null;
  });
  check('Linha "no meio do caminho" mostra "2/9"', textoLinhaMeio && textoLinhaMeio.includes('2/9'));
  check('Linha "no meio do caminho" NÃO mostra o emoji de comemoração', !!textoLinhaMeio && !textoLinhaMeio.includes('🎉'));

  const htmlLinhaQuaseFim = await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardComprasCartao tbody tr')].find(tr=>tr.textContent.includes('Movel escritorio'));
    return tr ? tr.querySelector('td[data-label="Pagas"]').innerHTML : null;
  });
  check('Linha "quase acabando" mostra "4/5"', !!htmlLinhaQuaseFim && htmlLinhaQuaseFim.includes('4/5'));
  check('Linha "quase acabando" mostra o emoji 🎉 (só falta a última parcela)', !!htmlLinhaQuaseFim && htmlLinhaQuaseFim.includes('🎉'));

  const htmlLinhaQuitada = await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardComprasCartao tbody tr')].find(tr=>tr.textContent.includes('Kit escritorio'));
    return tr ? tr.querySelector('td[data-label="Pagas"]').innerHTML : null;
  });
  check('Linha "totalmente quitada" mostra "3/3"', !!htmlLinhaQuitada && htmlLinhaQuitada.includes('3/3'));
  check('Linha "totalmente quitada" também mostra o emoji 🎉 (já terminou)', !!htmlLinhaQuitada && htmlLinhaQuitada.includes('🎉'));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Progresso de parcelas — "Compras no cartão", Fase 4 parte 89) ===');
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
})();
