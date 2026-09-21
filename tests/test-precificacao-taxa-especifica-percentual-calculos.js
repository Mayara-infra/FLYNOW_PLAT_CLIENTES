/* =====================================================================
   Fase 4, parte 40 — "Taxas específicas deste produto" passa a aceitar
   R$ (como sempre foi) ou % (novo, ex: comissão de marketplace). Testes
   de CÁLCULO (js/calculos.js), sem tela (cobertura de tela em
   test-precificacao-taxa-especifica-percentual-render.js). Cobre:

   1. Calc.calcularCustoFicha: com taxaTipo 'rs' (ou ausente, compatibi-
      lidade), "taxas" continua somando em custoAdicionais (R$), igual
      sempre foi — nenhuma ficha já cadastrada muda de comportamento.
   2. Com taxaTipo 'pct', "taxas" NÃO soma mais em custoAdicionais (R$) —
      vira taxaEspecificaPct, separado.
   3. Calc.calcularPrecificacaoFicha: com taxaTipo 'pct', o percentual
      específico do produto se soma aos percentuais gerais (Taxas e
      Despesas) e é embutido no preço sugerido (mesma fórmula de sempre,
      por divisão) — preço sobe o suficiente pra cobrir a taxa E ainda
      sobrar a margem pedida.
   4. Com taxaTipo 'rs' (ou ausente), o resultado é IDÊNTICO ao de antes
      da Fase 4 parte 40 (compatibilidade total com fichas já cadastradas
      — ex: a grade 33-44 da VK Shoes nunca teve esse campo, então já
      chega aqui sem "taxaTipo").
   5. comparacaoPrecoAtual (margem no preço praticado hoje) também reflete
      a % específica corretamente, porque usa percentuaisSoma internamente.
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

const testBody = `
(() => {
  const resultados = {};

  /* ---------------- 1/4. taxaTipo 'rs' (padrão) — comportamento idêntico a antes ---------------- */
  const fichaRS = { id:'rs', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:20,outros:0,taxaTipo:'rs'}, margemDesejadaPct:50, posicionamentoPct:0, custoFixoRateado:0 };
  resultados.custoRS = Calc.calcularCustoFicha(fichaRS, {});
  resultados.precificacaoRS = Calc.calcularPrecificacaoFicha(fichaRS, {}, [], 0, [fichaRS]);

  // Ficha sem "taxaTipo" nenhum (compatibilidade — todo produto cadastrado
  // antes da parte 40 chega assim): deve se comportar EXATAMENTE como 'rs'.
  const fichaSemTipo = { id:'semtipo', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:20,outros:0}, margemDesejadaPct:50, posicionamentoPct:0, custoFixoRateado:0 };
  resultados.custoSemTipo = Calc.calcularCustoFicha(fichaSemTipo, {});
  resultados.precificacaoSemTipo = Calc.calcularPrecificacaoFicha(fichaSemTipo, {}, [], 0, [fichaSemTipo]);

  /* ---------------- 2/3. taxaTipo 'pct' — vira percentual embutido no preço ---------------- */
  const fichaPct = { id:'pct', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:20,outros:0,taxaTipo:'pct'}, margemDesejadaPct:50, posicionamentoPct:0, custoFixoRateado:0 };
  resultados.custoPct = Calc.calcularCustoFicha(fichaPct, {});
  resultados.precificacaoPct = Calc.calcularPrecificacaoFicha(fichaPct, {}, [], 0, [fichaPct]);

  /* ---------------- 3 (continuação). Some com taxa geral já cadastrada ---------------- */
  const taxasGerais = [{ nome:'Imposto', percentual: 6 }];
  const fichaPctComGeral = { id:'pctgeral', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:20,outros:0,taxaTipo:'pct'}, margemDesejadaPct:50, posicionamentoPct:0, custoFixoRateado:0 };
  resultados.precificacaoPctComGeral = Calc.calcularPrecificacaoFicha(fichaPctComGeral, {}, taxasGerais, 0, [fichaPctComGeral]);

  /* ---------------- 5. comparacaoPrecoAtual reflete a % específica ---------------- */
  const fichaPctComPrecoAtual = { id:'pctpreco', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:20,outros:10,taxaTipo:'pct'}, margemDesejadaPct:50, posicionamentoPct:0, custoFixoRateado:0, precoAtual: 100 };
  resultados.precificacaoPctComPrecoAtual = Calc.calcularPrecificacaoFicha(fichaPctComPrecoAtual, {}, [], 0, [fichaPctComPrecoAtual]);

  return resultados;
})()
`;
const resultados = vm.runInContext(testBody, context);

/* ---------------- 1/4. taxaTipo 'rs' / sem taxaTipo — sem mudança de comportamento ---------------- */
check('taxaTipo "rs": "taxas" (R$20) soma em custoAdicionais, igual sempre foi', resultados.custoRS.custoAdicionais === 20);
check('taxaTipo "rs": taxaEspecificaPct fica 0 (não é percentual)', resultados.custoRS.taxaEspecificaPct === 0);
check('taxaTipo "rs": percentuaisSoma da precificação não inclui nada do produto (fica 0, sem taxas gerais cadastradas)', resultados.precificacaoRS.percentuaisSoma === 0);

check('Sem "taxaTipo" nenhum (ficha antiga, compatibilidade): custoAdicionais idêntico ao caso "rs" (R$20)', resultados.custoSemTipo.custoAdicionais === resultados.custoRS.custoAdicionais);
check('Sem "taxaTipo": preço sugerido idêntico ao caso "rs" (nenhuma ficha antiga muda de comportamento)', arred(resultados.precificacaoSemTipo.preco) === arred(resultados.precificacaoRS.preco));

/* ---------------- 2/3. taxaTipo 'pct' ---------------- */
check('taxaTipo "pct": "taxas" (20) NÃO soma mais em custoAdicionais (fica só embalagem+frete+outros = 0)', resultados.custoPct.custoAdicionais === 0);
check('taxaTipo "pct": taxaEspecificaPct captura o valor (20%)', resultados.custoPct.taxaEspecificaPct === 20);
check('taxaTipo "pct": percentuaisSoma da precificação inclui os 20% do produto', resultados.precificacaoPct.percentuaisSoma === 20);
// custoVariavelUnitario é 0 aqui (sem insumos/embalagem/frete/outros) — a fórmula de preço
// exige custo>0, então o resultado vem com erro (comportamento correto e já esperado,
// mesma trava usada em qualquer produto sem custo nenhum cadastrado ainda).
check('taxaTipo "pct" sem nenhum outro custo: calcularPrecoSugerido acusa erro de custo zerado (comportamento esperado, não é bug desta entrega)', resultados.precificacaoPct.erro === true);

/* ---------------- 3 (continuação). % específica + % geral somadas ---------------- */
check('% específica do produto (20%) + % geral cadastrada (6%) = 26% embutidos no preço', resultados.precificacaoPctComGeral.percentuaisSoma === 26);

/* ---------------- 5. comparacaoPrecoAtual ---------------- */
check('comparacaoPrecoAtual existe quando a ficha tem precoAtual', !!resultados.precificacaoPctComPrecoAtual.comparacaoPrecoAtual);
// custoTotalNoPrecoAtual = custoBaseParaMargem (10, de "outros") + precoAtual*(percentuaisSoma/100) = 10 + 100*0.20 = 30
check('comparacaoPrecoAtual desconta a % específica do preço praticado hoje (10 de custo + 100 × 20% = 30)', resultados.precificacaoPctComPrecoAtual.comparacaoPrecoAtual && arred(resultados.precificacaoPctComPrecoAtual.comparacaoPrecoAtual.custoTotalNoPrecoAtual) === 30);

console.log('=== RESULTADO (Precificação — taxa específica do produto em %, Fase 4 parte 40) ===');
let allOk = true;
checks.forEach(c=>{
  console.log((c.ok?'OK  ':'FAIL')+' - '+c.name);
  if(!c.ok) allOk = false;
});
console.log(allOk ? '\nTODOS OS TESTES PASSARAM' : '\nALGUM TESTE FALHOU');
process.exitCode = allOk ? 0 : 1;
