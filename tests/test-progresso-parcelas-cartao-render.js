/* =====================================================================
   Fase 4, partes 89 e 90 — "Compras no cartão" (Planejado x Realizado)
   ganha uma coluna de progresso das parcelas, um selo de "Finalizado" e
   a opção de arquivar depois de finalizado. Pedido da Mayara, em 2
   mensagens (a 2ª seguindo direto da 1ª, com 1 print da tela):

   "QUERO UMA COLUNA DE QUANTAS PARECLAS EU JA PAGUEI, TIPO 2/5, 5/12, E
   TAMBEM ME AVISAR QUANDO FOR A ULTIMA PARCELA COLOCAR UM EMOGI
   COMEMORANDO QUE JA ESTA ACABANDO" (parte 89)

   "E TAMBEM COLOCAR UM SINAL DE FINALIZADO E A OPÇÃO DE ARQUIVAR DEPOIS
   DE FINALIZADO" (parte 90)

   Cobre:
   (1) Calc.parcelasPagasCompraCartao — contagem "pagas/total" por data
       (dataPrevista <= hoje), com `hojeStr` controlado (determinístico);
       campos `faltamUltima` (só quando falta EXATAMENTE 1, ainda não
       finalizado) e `finalizado` (quando TODAS já venceram).
   (2) A tabela "Compras no cartão" ganhou a coluna "Pagas" mostrando
       "X/Y" pra cada compra.
   (3) Quando só falta a última parcela, aparece o emoji 🎉; quando já
       finalizou (todas as parcelas venceram), aparece o selo "✅
       Finalizado" (não mais o emoji) — e nenhum dos dois aparece no meio
       do caminho.
   (4) Arquivar só é permitido quando a compra está finalizada
       (Store.arquivarCompraCartao bloqueia, com mensagem clara, uma
       compra que ainda está parcelando); o botão de arquivar na tabela
       só aparece nas linhas finalizadas; arquivar tira da lista ativa e
       joga numa seção própria "Compras no cartão arquivadas" (recolhida
       por padrão); desarquivar traz de volta.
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
    // Fase 4, parte 91 — pedido da usuária: "essas faturas ainda vou pagar
    // dia 15, mas ele entende que eu ja paguei a ultima". Compra "vence
    // hoje mesmo": diaPagamento=10, dataCompra='2026-09-10' (dia da compra
    // == dia de pagamento, não empurra pro mês seguinte) → 1ª parcela em
    // 2026-09-10 (já passou, antes de hoje) e a 2ª (ÚLTIMA) EXATAMENTE em
    // 2026-10-10 — o mesmo dia do "hoje" congelado deste teste. Essa
    // última NÃO pode contar como paga ainda (ela só "vence hoje", a
    // usuária disse que ainda vai pagar) — pagas deve ficar em 1/2, nunca
    // 2/2.
    const compraVenceHoje = {
      id:'cc-vence-hoje', cartaoId:'cartao-1', categoriaId:'cat-materiais', item:'Carimbos',
      fornecedor:'SHOPEE', valorTotal:90.58, parcelas:2, diaPagamento:10, dataCompra:'2026-09-10', criadoEm:new Date().toISOString()
    };

    Store._state = {
      meta:{ empresa:'Empresa Teste', faturamentoMedioMensal:null, segmentoNegocio:null, atualizadoEm:null },
      insumos:[], fichas:[], categoriasProduto:[],
      custosFixos:[], taxas:[], notificacoes:[],
      categorias:[ catMateriais ],
      entradas:[], saidas:[], planejado:[],
      comprasCartao:[ compraMeio, compraQuaseFim, compraQuitada, compraVenceHoje ],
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
  check('Calc.parcelasPagasCompraCartao: quase no fim ainda NÃO é "finalizado"', calcQuaseFim.finalizado===false);

  const calcQuitada = await page.evaluate(() => Calc.parcelasPagasCompraCartao(Store.getCompraCartao('cc-quitada'), '2026-10-10'));
  check('Calc.parcelasPagasCompraCartao conta certo quando já quitou tudo (3/3)', calcQuitada.pagas===3 && calcQuitada.total===3);
  // Fase 4, parte 90 — "falta a última" e "finalizado" agora são
  // mutuamente exclusivos: quando JÁ terminou (pagas===total), vira
  // `finalizado`, não mais `faltamUltima` (esse é só pro "falta 1 e ainda
  // não venceu").
  check('Calc.parcelasPagasCompraCartao: já quitada NÃO marca mais "falta a última" (virou "finalizado")', calcQuitada.faltamUltima===false);
  check('Calc.parcelasPagasCompraCartao marca "finalizado" quando todas as parcelas já venceram', calcQuitada.finalizado===true);

  const calcSemHojeExplicito = await page.evaluate(() => Calc.parcelasPagasCompraCartao(Store.getCompraCartao('cc-quitada')));
  check('Calc.parcelasPagasCompraCartao funciona sem passar hojeStr (usa a data real/congelada)', calcSemHojeExplicito.pagas===3 && calcSemHojeExplicito.total===3);

  /* ---------------- (1b) Fase 4, parte 91 — correção do erro relatado: "essas faturas ainda vou pagar dia 15, mas ele entende que eu ja paguei a ultima" ---------------- */
  const calcVenceHoje = await page.evaluate(() => Calc.parcelasPagasCompraCartao(Store.getCompraCartao('cc-vence-hoje'), '2026-10-10'));
  check('Calc.parcelasPagasCompraCartao NÃO conta a parcela que vence hoje mesmo como já paga (1/2, não 2/2)', calcVenceHoje.pagas===1 && calcVenceHoje.total===2);
  check('Parcela que vence hoje: NÃO fica "finalizado" ainda (a última só vence hoje, ainda não passou)', calcVenceHoje.finalizado===false);
  check('Parcela que vence hoje: marca "falta a última" (só resta a de hoje)', calcVenceHoje.faltamUltima===true);
  // No dia seguinte (2026-10-11), aí sim a parcela de hoje já é considerada vencida/paga.
  const calcDiaSeguinte = await page.evaluate(() => Calc.parcelasPagasCompraCartao(Store.getCompraCartao('cc-vence-hoje'), '2026-10-11'));
  check('No dia seguinte ao vencimento, a parcela passa a contar como paga (2/2)', calcDiaSeguinte.pagas===2 && calcDiaSeguinte.finalizado===true);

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

  const htmlLinhaVenceHoje = await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardComprasCartao tbody tr')].find(tr=>tr.textContent.includes('Carimbos'));
    return tr ? tr.querySelector('td[data-label="Pagas"]').innerHTML : null;
  });
  check('Fase 4, parte 91 — linha cuja última parcela vence HOJE mostra "1/2" (não 2/2)', !!htmlLinhaVenceHoje && htmlLinhaVenceHoje.includes('1/2'));
  check('Fase 4, parte 91 — essa linha mostra o emoji 🎉 de "falta a última", NÃO o selo "Finalizado"', !!htmlLinhaVenceHoje && htmlLinhaVenceHoje.includes('🎉') && !htmlLinhaVenceHoje.includes('Finalizado'));
  check('Fase 4, parte 91 — botão de arquivar NÃO aparece nessa linha (ainda não finalizou)', await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardComprasCartao tbody tr')].find(tr=>tr.textContent.includes('Carimbos'));
    return !tr.querySelector('button[onclick^="arquivarCompraCartao"]');
  }));

  const htmlLinhaQuitada = await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardComprasCartao tbody tr')].find(tr=>tr.textContent.includes('Kit escritorio'));
    return tr ? tr.querySelector('td[data-label="Pagas"]').innerHTML : null;
  });
  check('Linha "totalmente quitada" mostra "3/3"', !!htmlLinhaQuitada && htmlLinhaQuitada.includes('3/3'));
  // Fase 4, parte 90 — "sinal de finalizado": a linha já terminada mostra o
  // selo "✅ Finalizado", não mais o emoji 🎉 (esse é só pra "está acabando").
  check('Linha "totalmente quitada" mostra o selo "Finalizado" (não mais o emoji 🎉)', !!htmlLinhaQuitada && htmlLinhaQuitada.includes('Finalizado') && !htmlLinhaQuitada.includes('🎉'));

  /* ---------------- (4) Arquivar só depois de finalizado ---------------- */
  const rArquivarMeio = await page.evaluate(() => Store.arquivarCompraCartao('cc-meio'));
  check('Store.arquivarCompraCartao BLOQUEIA uma compra que ainda está no meio do parcelamento', !!(rArquivarMeio && rArquivarMeio.erro));
  const rArquivarQuaseFim = await page.evaluate(() => Store.arquivarCompraCartao('cc-quase-fim'));
  check('Store.arquivarCompraCartao BLOQUEIA uma compra "quase acabando" (ainda falta 1 parcela)', !!(rArquivarQuaseFim && rArquivarQuaseFim.erro));
  check('Compra bloqueada continua sem arquivado=true', await page.evaluate(() => Store.getCompraCartao('cc-meio').arquivado !== true));

  check('Botão de arquivar NÃO aparece nas linhas ainda não finalizadas', await page.evaluate(() => {
    const trMeio = [...document.querySelectorAll('#cardComprasCartao tbody tr')].find(tr=>tr.textContent.includes('Capsulas de café'));
    const trQuase = [...document.querySelectorAll('#cardComprasCartao tbody tr')].find(tr=>tr.textContent.includes('Movel escritorio'));
    return !trMeio.querySelector('button[onclick^="arquivarCompraCartao"]') && !trQuase.querySelector('button[onclick^="arquivarCompraCartao"]');
  }));
  check('Botão de arquivar aparece na linha já finalizada (Kit escritorio)', await page.evaluate(() => {
    const tr = [...document.querySelectorAll('#cardComprasCartao tbody tr')].find(tr=>tr.textContent.includes('Kit escritorio'));
    return !!tr.querySelector('button[onclick^="arquivarCompraCartao"]');
  }));

  const rArquivarQuitada = await page.evaluate(() => Store.arquivarCompraCartao('cc-quitada'));
  check('Store.arquivarCompraCartao funciona numa compra já finalizada', !!(rArquivarQuitada && rArquivarQuitada.ok));
  check('A compra arquivada fica com arquivado=true', await page.evaluate(() => Store.getCompraCartao('cc-quitada').arquivado === true));

  // App.navigate('planejado') de novo é um no-op aqui (já estamos nessa
  // rota — só muda location.hash, que já é o mesmo, então não dispara
  // hashchange nenhum) — App.rerender() força o redesenho da tela.
  await page.evaluate(() => { App.rerender(); });
  await page.waitForTimeout(200);
  check('Compra arquivada some da tabela principal de Compras no cartão', await page.evaluate(() => {
    return ![...document.querySelectorAll('#cardComprasCartao tbody tr')].some(tr=>tr.textContent.includes('Kit escritorio'));
  }));
  check('As outras 2 compras (não arquivadas) continuam na tabela principal', await page.evaluate(() => {
    const textos = [...document.querySelectorAll('#cardComprasCartao tbody tr')].map(tr=>tr.textContent);
    return textos.some(t=>t.includes('Capsulas de café')) && textos.some(t=>t.includes('Movel escritorio'));
  }));
  check('Seção "Compras no cartão arquivadas" aparece (recolhida por padrão, com a contagem certa)', await page.evaluate(() => {
    const card = document.getElementById('cardComprasCartaoArquivadas');
    return !!card && /Compras no cartão arquivadas/.test(card.textContent) && card.textContent.includes('1');
  }));
  // Abre a seção (mesmo padrão retrátil de Produtos/Orçamentos arquivados) pra conferir que a compra está mesmo lá dentro.
  await page.evaluate(() => { toggleComprasCartaoArquivadasColapsada(); });
  await page.waitForTimeout(150);
  check('Abrindo a seção, a compra arquivada aparece listada dentro dela', await page.evaluate(() => {
    const card = document.getElementById('cardComprasCartaoArquivadas');
    return !!card && card.textContent.includes('Kit escritorio');
  }));

  const rDesarquivar = await page.evaluate(() => Store.desarquivarCompraCartao('cc-quitada'));
  check('Store.desarquivarCompraCartao funciona', !!(rDesarquivar && rDesarquivar.ok));
  await page.evaluate(() => { App.rerender(); });
  await page.waitForTimeout(200);
  check('Depois de desarquivar, a compra volta a aparecer na tabela principal', await page.evaluate(() => {
    return [...document.querySelectorAll('#cardComprasCartao tbody tr')].some(tr=>tr.textContent.includes('Kit escritorio'));
  }));

  check('Nenhum erro de JS disparado durante todo o teste', pageErrors.length === 0);

  console.log('=== RESULTADO (Progresso de parcelas + Finalizado/Arquivar — "Compras no cartão", Fase 4 partes 89/90) ===');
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
