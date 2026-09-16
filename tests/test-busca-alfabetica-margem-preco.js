/* =====================================================================
   Ajuste — pedido da usuária: (1) busca + ordem alfabética em todas as
   telas com listas grandes (Produtos, Insumos, Análise, Precificação,
   Serviços, Taxas, Combos, Custos Fixos, Clientes, Categorias, Lista de
   Compras, Controle de Estoque); (2) além da margem sugerida (sobre o
   custo), calcular automaticamente a margem sobre o PREÇO DE VENDA
   sugerido, em Produtos e Serviços.

   Este teste cobre a parte de CÁLCULO/LÓGICA pura (sem tela):
   - js/utils.js: semAcento (ignora acentos/maiúsculas) e
     filtrarOrdenarPorNome (busca + ordenação alfabética pt-BR),
     incluindo o caso de campo composto (função em vez de string, usado
     por Custos Fixos: categoria + descrição).
   - js/calculos.js: margemSobrePrecoPct (Produtos e Serviços) e
     margemAtualSobrePrecoPct (na comparação preço atual x sugerido),
     sempre ao lado de margemPct/margemAtualPct (sobre o custo) — nunca
     substituindo-as.

   A cobertura de tela (inputs de busca aparecendo/filtrando cada lista)
   fica para verificação manual — estas telas usam DOM real (innerHTML
   com oninput), fora do escopo dos testes em Node com `vm` já usados
   neste projeto para telas sem jsdom.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }
const arred = v => Math.round((v + Number.EPSILON) * 100) / 100;

const sandbox = { console, Math, window: {} };
const context = vm.createContext(sandbox);
const codeUtils = fs.readFileSync(path.join(__dirname, '..', 'js', 'utils.js'), 'utf8');
const codeCalc = fs.readFileSync(path.join(__dirname, '..', 'js', 'calculos.js'), 'utf8');
vm.runInContext(codeUtils, context, { filename: 'utils.js' });
vm.runInContext(codeCalc, context, { filename: 'calculos.js' });

/* ---------------------- semAcento / filtrarOrdenarPorNome ---------------------- */
check('semAcento ignora acentos e caixa', context.semAcento('MARACUJÁ') === context.semAcento('maracuja'));
check('semAcento trata null/undefined como string vazia', context.semAcento(null) === '' && context.semAcento(undefined) === '');

const listaNomes = [
  { nome: 'Suco de Maracujá' },
  { nome: 'Água com gás' },
  { nome: 'Espetinho de carne' },
  { nome: 'Brigadeiro' },
];
const ordenada = context.filtrarOrdenarPorNome(listaNomes, '', 'nome').map(i=>i.nome);
check('Ordena alfabeticamente (pt-BR), ignorando acento na ordenação de "Água"', JSON.stringify(ordenada) === JSON.stringify(['Água com gás','Brigadeiro','Espetinho de carne','Suco de Maracujá']));

const filtradaComAcento = context.filtrarOrdenarPorNome(listaNomes, 'maracuja', 'nome').map(i=>i.nome);
check('Busca sem acento encontra item COM acento no nome ("maracuja" acha "Maracujá")', JSON.stringify(filtradaComAcento) === JSON.stringify(['Suco de Maracujá']));

const filtradaVazia = context.filtrarOrdenarPorNome(listaNomes, 'xyz-nao-existe', 'nome');
check('Busca sem resultado devolve lista vazia (nunca inventa item)', Array.isArray(filtradaVazia) && filtradaVazia.length===0);

check('Busca vazia/undefined devolve a lista inteira (só ordenada)', context.filtrarOrdenarPorNome(listaNomes, undefined, 'nome').length === listaNomes.length);

// Campo composto (função) — caso de Custos Fixos (categoria + descrição, sem um único "nome").
const custosFixos = [
  { categoria:'Aluguel', descricao:'Loja centro' },
  { categoria:'Internet', descricao:'Plano empresarial' },
  { categoria:'Água', descricao:'Conta mensal' },
];
const buscaPorCampoFuncao = context.filtrarOrdenarPorNome(custosFixos, 'internet', c=>`${c.categoria} ${c.descricao}`);
check('filtrarOrdenarPorNome aceita função de campo (categoria+descrição) e encontra por qualquer um dos dois', buscaPorCampoFuncao.length===1 && buscaPorCampoFuncao[0].categoria==='Internet');
const ordenadaPorCampoFuncao = context.filtrarOrdenarPorNome(custosFixos, '', c=>`${c.categoria} ${c.descricao}`).map(c=>c.categoria);
check('Ordena pelo campo composto (categoria à frente)', JSON.stringify(ordenadaPorCampoFuncao) === JSON.stringify(['Água','Aluguel','Internet']));

/* ---------------------- margemSobrePrecoPct / margemAtualSobrePrecoPct ----------------------
   Calc é declarado com "const" em calculos.js — em vm.createContext isso não
   vira propriedade do sandbox (diferente de "var"), por isso o cálculo roda
   DENTRO do mesmo contexto (mesmo padrão já usado em
   test-metodologia-precificacao-produtos-servicos-calculos.js), devolvendo
   os resultados via callback. */
const testBody = `
(() => {
  const resultados = {};

  const ficha = {
    id:'f1', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0},
    margemDesejadaPct:100, posicionamentoPct:0, custoFixoRateado:0, precoAtual:25
  };
  ficha.custosAdicionais.outros = 10; // custo variável = 10
  // margemDesejadaPct=100% sobre custo 10 => precoComMargem=20; sem percentuais/posicionamento => preco=20.
  resultados.rFicha = Calc.calcularPrecificacaoFicha(ficha, {}, [], 0, [ficha]);

  const servico = {
    id:'s1', itens:[], tempoEstimadoHoras:0, valorHora:0, custoDeslocamento:10,
    margemDesejadaPct:100, posicionamentoPct:0, custoFixoRateado:0, valor:30
  };
  // custo variável do serviço = 10 (só deslocamento); margem 100% => preco = 20.
  resultados.rServico = Calc.calcularPrecificacaoServico(servico, {}, [], 0, [servico]);

  const fichaSemCusto = { id:'f2', itens:[], custosAdicionais:{embalagem:0,frete:0,taxas:0,outros:0}, margemDesejadaPct:50, posicionamentoPct:0, custoFixoRateado:0 };
  resultados.rSemCusto = Calc.calcularPrecificacaoFicha(fichaSemCusto, {}, [], 0, [fichaSemCusto]);

  __setResultados(resultados);
})();
`;
context.__setResultados = (r) => { global.__resultadosBuscaMargem = r; };
vm.runInContext(testBody, context, { filename: 'test-body-busca-margem.js' });
const r = global.__resultadosBuscaMargem;

check('margemPct (sobre custo) continua 100% — comportamento antigo intacto', arred(r.rFicha.margemPct) === 100);
check('margemSobrePrecoPct (novo, sobre o preço) = lucro(10)/preco(20)*100 = 50%', arred(r.rFicha.margemSobrePrecoPct) === 50);
check('comparacaoPrecoAtual.margemAtualPct (sobre custo) continua calculado como antes', r.rFicha.comparacaoPrecoAtual && typeof r.rFicha.comparacaoPrecoAtual.margemAtualPct === 'number');
check('comparacaoPrecoAtual.margemAtualSobrePrecoPct (novo) = lucroAtualEstimado/precoAtual(25)*100', arred(r.rFicha.comparacaoPrecoAtual.margemAtualSobrePrecoPct) === arred((r.rFicha.comparacaoPrecoAtual.lucroAtualEstimado/25)*100));

check('Serviço: margemPct (sobre custo) continua 100% — comportamento antigo intacto', arred(r.rServico.margemPct) === 100);
check('Serviço: margemSobrePrecoPct (novo) = lucro(10)/preco(20)*100 = 50%', arred(r.rServico.margemSobrePrecoPct) === 50);
check('Serviço: comparacaoPrecoAtual.margemAtualSobrePrecoPct (novo) = lucroAtualEstimado/valor(30)*100', arred(r.rServico.comparacaoPrecoAtual.margemAtualSobrePrecoPct) === arred((r.rServico.comparacaoPrecoAtual.lucroAtualEstimado/30)*100));

check('Sem custo (erro no cálculo de preço), a função devolve erro:true e não quebra', r.rSemCusto.erro === true);

console.log('=== RESULTADO (Busca alfabética + Margem sobre o preço de venda) ===');
let allOk = true;
checks.forEach(c=>{ console.log((c.ok?'OK  ':'FAIL')+' - '+c.name); if(!c.ok) allOk=false; });
console.log(allOk ? `\nTODOS OS ${checks.length} TESTES PASSARAM` : '\nALGUM TESTE FALHOU — veja acima.');
process.exit(allOk ? 0 : 1);
