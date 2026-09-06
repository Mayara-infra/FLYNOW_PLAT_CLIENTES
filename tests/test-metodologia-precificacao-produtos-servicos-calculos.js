/* =====================================================================
   Ajuste de metodologia FLYNOW ("O que forma um preço?" / "Precificação
   de Serviços/Produtos") — testes de CÁLCULO (js/calculos.js), sem tela
   (cobertura de tela em
   test-metodologia-precificacao-produtos-servicos-render.js). Cobre:

   PRODUTOS
   1. Calc.calcularPrecoSugerido aceita posicionamentoPct (novo) e
      continua funcionando sem ele (compatibilidade com chamadas antigas).
   2. Calc.calcularPrecificacaoFicha passa a somar automaticamente o
      custo fixo rateado — desde o ajuste de metodologia 2, via
      Calc.custoFixoRateadoPorFaturamento (rateio proporcional ao
      faturamento esperado: preço de venda × volume vendido mensal — não
      mais por volume de unidades), usando o 5º parâmetro `todasFichas` —
      ao custo-base da margem — editável por produto (ficha.custoFixoRateado
      sobrescreve o automático).
   3. ficha.posicionamentoPct ajusta o preço final (por cima da margem).
   4. Sem `todasFichas` (chamada antiga) e sem custoFixoRateado definido,
      o resultado é IDÊNTICO ao da fórmula anterior (compatibilidade).
   5. margemContribuicaoUnit/pontoEquilibrioUnidades continuam baseados
      só no custo VARIÁVEL (sem o fixo rateado) — não pode contar o custo
      fixo em dobro (ele já está embutido no preço via a margem).
   6. Análise de mercado (precoMercadoMin/Max) nunca entra na fórmula.

   SERVIÇOS (módulo novo — antes não existia nenhum cálculo de custo)
   7. Calc.calcularCustoServico soma insumos + mão de obra (tempo × valor
      da hora) + deslocamento.
   8. Calc.calcularPrecificacaoServico reproduz o exemplo numérico
      validado com a usuária: insumos R$10 + mão de obra 2h×R$25/h=R$50 +
      deslocamento R$15 + custo fixo rateado R$8 = custo total R$83 →
      margem 40% → R$116,20 → posicionamento +20% → R$139,44.
   9. O pool de rateio de custo fixo de Serviços é SEPARADO do de
      Produtos (custoFixoSugeridoPorUnidade chamado com state.servicos,
      nunca misturado com state.fichas) — decisão explícita da usuária
      ("cada um calcula separado"), mesmo contando o custo fixo da
      empresa duas vezes no total.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }
const arred = v => Math.round((v + Number.EPSILON) * 100) / 100;

const sandbox = { console, Math };
const context = vm.createContext(sandbox);
const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'calculos.js'), 'utf8');
vm.runInContext(code, context, { filename: 'calculos.js' });

// Calc é declarado com "const" em calculos.js — roda no mesmo contexto vm
// (mesmo padrão de test-ajuste8-precificacao-caixinhas-store.js), devolvendo
// os resultados via callback.
const testBody = `
(() => {
  const resultados = {};

  /* ---------------- 1. posicionamentoPct em calcularPrecoSugerido ---------------- */
  resultados.semPosicionamento = Calc.calcularPrecoSugerido({ custoVariavelUnitario: 100, margemDesejadaPct: 50, percentuaisSobrePrecoPct: 0 });
  resultados.posicionamentoPositivo = Calc.calcularPrecoSugerido({ custoVariavelUnitario: 100, margemDesejadaPct: 50, percentuaisSobrePrecoPct: 0, posicionamentoPct: 20 });
  resultados.posicionamentoNegativo = Calc.calcularPrecoSugerido({ custoVariavelUnitario: 100, margemDesejadaPct: 50, percentuaisSobrePrecoPct: 0, posicionamentoPct: -10 });

  /* ---------------- 2/3/5. calcularPrecificacaoFicha com rateio automático ---------------- */
  // Ajuste de metodologia 2: rateio por FATURAMENTO ESPERADO (preço × volume),
  // não mais por volume de unidades — por isso cada ficha precisa de preçoAtual
  // além do volumeVendidoMensal para entrar na conta.
  const fichaA = { id:'fa', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:50, posicionamentoPct:0, custoFixoRateado:null, volumeVendidoMensal:100, precoAtual:30 };
  const fichaB = { id:'fb', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:50, posicionamentoPct:0, custoFixoRateado:null, volumeVendidoMensal:400, precoAtual:5 };
  // custoVariavelUnitario de fichaA = 8 (sem insumos, custosAdicionais.outros usado abaixo)
  fichaA.custosAdicionais.outros = 8;
  const insumosPorId = {};
  // faturamento fichaA = 30×100=3000; faturamento fichaB = 5×400=2000; soma=5000.
  // fatia de fichaA = 1000×(3000/5000)=600; taxa = 600/100 = 6 por unidade.
  const custosFixosMensaisTotal = 1000;
  const todasFichas = [fichaA, fichaB];

  resultados.precificacaoAutomatica = Calc.calcularPrecificacaoFicha(fichaA, insumosPorId, [], custosFixosMensaisTotal, todasFichas);

  const fichaAManual = { ...fichaA, custoFixoRateado: 5 };
  resultados.precificacaoManual = Calc.calcularPrecificacaoFicha(fichaAManual, insumosPorId, [], custosFixosMensaisTotal, todasFichas);

  // Sem todasFichas (chamada "antiga") e sem custoFixoRateado => idêntico à fórmula anterior.
  resultados.precificacaoSemTodasFichas = Calc.calcularPrecificacaoFicha(fichaA, insumosPorId, [], custosFixosMensaisTotal);

  // Produto SEM preço de venda/volume próprios: desde o ajuste de metodologia 2,
  // não recebe NENHUM valor automático (mesmo estando na lista todasFichas) —
  // diferença deliberada em relação ao método antigo (que dava a mesma taxa
  // pra todo mundo). Também não deve afetar a taxa dos outros (fica de fora
  // da soma do faturamento).
  const fichaSemDados = { id:'fc', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:3}, margemDesejadaPct:50, posicionamentoPct:0, custoFixoRateado:null, volumeVendidoMensal:null, precoAtual:null };
  const todasFichasComSemDados = [fichaA, fichaB, fichaSemDados];
  resultados.precificacaoSemDadosProprios = Calc.calcularPrecificacaoFicha(fichaSemDados, insumosPorId, [], custosFixosMensaisTotal, todasFichasComSemDados);
  resultados.precificacaoAutomaticaComSemDadosNaLista = Calc.calcularPrecificacaoFicha(fichaA, insumosPorId, [], custosFixosMensaisTotal, todasFichasComSemDados);

  /* ---------------- 3. posicionamento na ficha ---------------- */
  const fichaPosicionamento = { ...fichaA, posicionamentoPct: 20 };
  resultados.precificacaoComPosicionamento = Calc.calcularPrecificacaoFicha(fichaPosicionamento, insumosPorId, [], custosFixosMensaisTotal, todasFichas);

  /* ---------------- 7/8. Serviços ---------------- */
  const insumoMaterial = { id:'ins-material', nome:'Material', unidadeCompra:'un', qtdComprada:1, valorPago:10, itensPreparo:[] };
  const insumosPorIdServ = { 'ins-material': insumoMaterial };
  const servico = {
    id:'srv-1', itens:[ { id:'it1', insumoId:'ins-material', qtdUtilizada:1, unidadeUso:'un' } ],
    tempoEstimadoHoras: 2, valorHora: 25, custoDeslocamento: 15,
    custoFixoRateado: 8, margemDesejadaPct: 40, posicionamentoPct: 20,
    volumeVendidoMensal: null, valor: null
  };
  resultados.custoServico = Calc.calcularCustoServico(servico, insumosPorIdServ);
  resultados.precificacaoServico = Calc.calcularPrecificacaoServico(servico, insumosPorIdServ, [], 0, []);

  /* ---------------- 9. Pool separado de rateio (produtos x serviços) ---------------- */
  // valor precisa estar preenchido (além do volume) para entrar na conta do
  // rateio por faturamento — mas como é o ÚNICO serviço no pool, sua fatia do
  // faturamento é sempre 100%, então o valor exato do preço não muda o
  // resultado: custo fixo total 1000, só ESTE serviço com dado completo (volume
  // 100 e valor 50) => rateio de serviços = 1000/100 = 10 (pool próprio, NUNCA
  // misturado com fichaA/fichaB acima).
  const servicoComVolume = { id:'srv-vol', itens:[], tempoEstimadoHoras:null, valorHora:null, custoDeslocamento:0, custoFixoRateado:null, margemDesejadaPct:50, posicionamentoPct:0, volumeVendidoMensal:100, valor:50 };
  resultados.precificacaoServicoComPool = Calc.calcularPrecificacaoServico(servicoComVolume, {}, [], 1000, [servicoComVolume]);
  // rateio automático de PRODUTOS não deve enxergar o serviço (chamando com todasFichas de novo, mesma conta de antes).
  resultados.rateioSoProdutos = Calc.custoFixoSugeridoPorUnidade(todasFichas, custosFixosMensaisTotal);
  resultados.rateioSoServicos = Calc.custoFixoSugeridoPorUnidade([servicoComVolume], 1000);

  __setResultados(resultados);
})();
`;

sandbox.__setResultados = (r) => { global.__resultadosTeste = r; };
vm.runInContext(testBody, context, { filename: 'test-body-metodologia.js' });
const r = global.__resultadosTeste;

/* ---------------------- 1. posicionamentoPct ---------------------- */
check('Sem posicionamento: 100 * 1,5 = 150 (fórmula de sempre)', arred(r.semPosicionamento.preco) === 150);
check('Posicionamento +20%: 150 * 1,2 = 180', arred(r.posicionamentoPositivo.preco) === 180);
check('Posicionamento -10%: 150 * 0,9 = 135', arred(r.posicionamentoNegativo.preco) === 135);
check('precoComMargem exposto separadamente (antes do posicionamento)', arred(r.posicionamentoPositivo.precoComMargem) === 150);

/* ---------------------- 2. Rateio automático embutido na margem (por faturamento esperado) ---------------------- */
check('Rateio automático calculado certo (faturamento: 1000×(3000/5000)/100 = 6)', arred(r.precificacaoAutomatica.custoFixoRateadoAutomatico) === 6);
check('custoFixoRateadoEfetivo usa o automático quando ficha.custoFixoRateado é null', arred(r.precificacaoAutomatica.custoFixoRateadoEfetivo) === 6);
check('custoBaseParaMargem = custo variável (8) + fixo rateado (6) = 14', arred(r.precificacaoAutomatica.custoBaseParaMargem) === 14);
check('Preço sugerido = 14 * 1,5 = 21 (margem 50% sobre o custo JÁ com o fixo embutido)', arred(r.precificacaoAutomatica.preco) === 21);
check('margemPct calculado bate com a margem configurada (50%) — confirma que a base usada é custoBaseParaMargem', arred(r.precificacaoAutomatica.margemPct) === 50);
check('custoTotalUnitario agora inclui o fixo rateado (14, sem percentuais)', arred(r.precificacaoAutomatica.custoTotalUnitario) === 14);
check('lucroUnit = preco(21) - custoTotalUnitario(14) = 7', arred(r.precificacaoAutomatica.lucroUnit) === 7);

/* ---------------------- Produto sem preço/volume próprios não recebe rateio automático ---------------------- */
check('Produto SEM preço de venda/volume próprios: rateio automático é 0 (não inventa valor)', arred(r.precificacaoSemDadosProprios.custoFixoRateadoAutomatico) === 0);
check('Produto SEM preço de venda/volume próprios: custoFixoRateadoEfetivo também é 0', arred(r.precificacaoSemDadosProprios.custoFixoRateadoEfetivo) === 0);
check('Um produto sem dados próprios na lista NÃO muda a taxa dos outros produtos (fichaA continua com automático = 6)', arred(r.precificacaoAutomaticaComSemDadosNaLista.custoFixoRateadoAutomatico) === 6);

/* ---------------------- ficha.custoFixoRateado sobrescreve o automático ---------------------- */
check('Valor manual (5) sobrescreve o automático (6)', arred(r.precificacaoManual.custoFixoRateadoEfetivo) === 5);
check('custoBaseParaMargem com valor manual = 8 + 5 = 13', arred(r.precificacaoManual.custoBaseParaMargem) === 13);
check('Preço sugerido com custo fixo manual = 13 * 1,5 = 19,5', arred(r.precificacaoManual.preco) === 19.5);

/* ---------------------- Compatibilidade: sem todasFichas, sem custoFixoRateado ---------------------- */
check('Sem todasFichas (chamada antiga) o rateio automático é 0 (nunca inventa um valor)', arred(r.precificacaoSemTodasFichas.custoFixoRateadoEfetivo) === 0);
check('Sem todasFichas, o preço é IDÊNTICO ao da fórmula anterior (8 * 1,5 = 12)', arred(r.precificacaoSemTodasFichas.preco) === 12);

/* ---------------------- 3. Posicionamento na ficha ---------------------- */
check('Posicionamento de +20% na ficha: preço sugerido 21 * 1,2 = 25,2', arred(r.precificacaoComPosicionamento.preco) === 25.2);

/* ---------------------- 5. margem de contribuição/ponto de equilíbrio sem contar o fixo em dobro ---------------------- */
check('margemContribuicaoUnit usa só o custo VARIÁVEL (preco 21 - variável 8 = 13), não o custo-base com o fixo', arred(r.precificacaoAutomatica.margemContribuicaoUnit) === 13);
check('pontoEquilibrioUnidades = custosFixosMensaisTotal(1000) / margemContribuicaoUnit(13), sem contar o fixo 2x', arred(r.precificacaoAutomatica.pontoEquilibrioUnidades) === arred(1000/13));

/* ---------------------- 7. calcularCustoServico ---------------------- */
check('Custo dos insumos do serviço = R$10', arred(r.custoServico.custoInsumos) === 10);
check('Mão de obra = 2h × R$25 = R$50', arred(r.custoServico.custoMaoDeObra) === 50);
check('Deslocamento = R$15', arred(r.custoServico.custoDeslocamento) === 15);
check('custoVariavelUnitario do serviço = 10+50+15 = 75', arred(r.custoServico.custoVariavelUnitario) === 75);

/* ---------------------- 8. calcularPrecificacaoServico — exemplo validado com a usuária ---------------------- */
check('custoFixoRateadoEfetivo do serviço usa o valor manual informado (R$8)', arred(r.precificacaoServico.custoFixoRateadoEfetivo) === 8);
check('custoBaseParaMargem do serviço = 75 + 8 = 83', arred(r.precificacaoServico.custoBaseParaMargem) === 83);
// calcularPrecificacaoServico não expõe o "preço com margem" intermediário
// (só o final, já com posicionamento) — conferimos revertendo o
// posicionamento por fora: 139,44 / 1,2 deve bater com 83 * 1,4 = 116,20.
check('Preço com margem de 40% (revertendo o posicionamento) = 83 * 1,4 = 116,20', arred(r.precificacaoServico.preco / 1.2) === 116.2);
check('Preço final com posicionamento +20% = 116,20 * 1,2 = 139,44 (exemplo validado com a usuária)', arred(r.precificacaoServico.preco) === 139.44);

/* ---------------------- 9. Pool de rateio SEPARADO (produtos x serviços) ---------------------- */
check('Rateio de serviços (pool próprio): custo fixo 1000 / volume 100 = 10', arred(r.rateioSoServicos.taxaPorUnidade) === 10);
check('Rateio de produtos continua 2 (não foi afetado pelo pool de serviços)', arred(r.rateioSoProdutos.taxaPorUnidade) === 2);
check('Precificação de serviço com pool próprio usa a taxa de serviços (10), não a de produtos (2)', arred(r.precificacaoServicoComPool.custoFixoRateadoEfetivo) === 10);

console.log('=== RESULTADO (Ajuste de metodologia — Precificação: Produtos + Serviços — Cálculo) ===');
let allOk = true;
checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
process.exit(allOk ? 0 : 1);
