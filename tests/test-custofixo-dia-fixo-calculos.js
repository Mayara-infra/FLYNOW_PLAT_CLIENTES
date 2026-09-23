/* =====================================================================
   Fase 4, parte 43 — pedido da usuária: "PRECISO QUE ESSA DATA SEJA UM
   DIA FIXO NO MES E SEJA ALERTADO MENSALMENTE." Testes de CÁLCULO puro
   (js/calculos.js), sem tela e sem Store — cobre Calc.proximoVencimentoDiaFixo
   e Calc.diasParaProximoVencimentoDiaFixo, incluindo os casos de borda
   (mês mais curto que o dia escolhido, virada de ano). Cobertura de
   Store/Alertas em tests/test-custofixo-dia-fixo-store.js e de tela em
   tests/test-custofixo-dia-fixo-render.js.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const checks = [];
function check(name, cond){ checks.push({name, ok: !!cond}); }

const sandbox = { console, Math };
const context = vm.createContext(sandbox);
const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'calculos.js'), 'utf8');
vm.runInContext(code, context, { filename: 'calculos.js' });

function toISO(d){ return d.toISOString().substring(0,10); }
function localDate(ano, mes, dia){ return new Date(ano, mes, dia); }

const testBody = `
(() => {
  const resultados = {};

  /* ---------------- diaVencimento vazio/nulo ---------------- */
  resultados.semDia = Calc.proximoVencimentoDiaFixo(null, '2026-09-10');
  resultados.diasSemDia = Calc.diasParaProximoVencimentoDiaFixo(null, '2026-09-10');

  /* ---------------- dia deste mês ainda não passou ---------------- */
  // hoje = 10/09/2026, dia escolhido = 15 → próxima ocorrência é 15/09/2026 (5 dias).
  resultados.aindaNaoPassou = Calc.proximoVencimentoDiaFixo(15, '2026-09-10');
  resultados.diasAindaNaoPassou = Calc.diasParaProximoVencimentoDiaFixo(15, '2026-09-10');

  /* ---------------- dia deste mês já passou → rola pro mês seguinte ---------------- */
  // hoje = 20/09/2026, dia escolhido = 10 → já passou este mês, próxima é 10/10/2026.
  resultados.jaPassou = Calc.proximoVencimentoDiaFixo(10, '2026-09-20');
  resultados.diasJaPassou = Calc.diasParaProximoVencimentoDiaFixo(10, '2026-09-20');

  /* ---------------- dia é HOJE ---------------- */
  resultados.eHoje = Calc.proximoVencimentoDiaFixo(10, '2026-09-10');
  resultados.diasEHoje = Calc.diasParaProximoVencimentoDiaFixo(10, '2026-09-10');

  /* ---------------- mês mais curto que o dia escolhido (dia 31 em Fev) ---------------- */
  // hoje = 05/02/2026 (fev/2026 tem 28 dias, não é bissexto) → clampa pro dia 28.
  resultados.fevereiroClamp = Calc.proximoVencimentoDiaFixo(31, '2026-02-05');
  // hoje = 01/02/2028 (bissexto) → clampa pro dia 29.
  resultados.fevereiroBissextoClamp = Calc.proximoVencimentoDiaFixo(31, '2028-02-01');
  // hoje = 15/04/2026 (abril tem só 30 dias), dia escolhido = 31 → clampa pro
  // último dia do mês (30), sem rolar pro mês seguinte (30 ainda não passou).
  resultados.abrilClamp = Calc.proximoVencimentoDiaFixo(31, '2026-04-15');

  /* ---------------- virada de ano ---------------- */
  // hoje = 20/12/2026, dia escolhido = 5 → já passou em dezembro → 05/01/2027.
  resultados.viradaDeAno = Calc.proximoVencimentoDiaFixo(5, '2026-12-20');

  /* ---------------- nunca fica negativo (sempre rola pra frente) ---------------- */
  resultados.diasNuncaNegativo = Calc.diasParaProximoVencimentoDiaFixo(1, '2026-09-30');

  __setResultados(resultados);
})();
`;

context.__setResultados = (r)=>{ context.__r = r; };
vm.runInContext(testBody, context, { filename: 'test-body.js' });
const r = context.__r;

check('proximoVencimentoDiaFixo(null) devolve null', r.semDia === null);
check('diasParaProximoVencimentoDiaFixo(null) devolve null', r.diasSemDia === null);

check('dia deste mês ainda não passou → próxima ocorrência é este mês, dia 15', toISO(r.aindaNaoPassou) === '2026-09-15');
check('dias até a ocorrência ainda não passada = 5', r.diasAindaNaoPassou === 5);

check('dia deste mês já passou → rola pro dia 10 do mês seguinte (outubro)', toISO(r.jaPassou) === '2026-10-10');
check('dias até o próximo mês (do dia 20/09 até 10/10) = 20', r.diasJaPassou === 20);

check('dia é hoje → próxima ocorrência é hoje mesmo (não rola pro mês seguinte)', toISO(r.eHoje) === '2026-09-10');
check('dias até "vence hoje" = 0', r.diasEHoje === 0);

check('dia 31 em fevereiro (não bissexto) clampa pro dia 28', toISO(r.fevereiroClamp) === '2026-02-28');
check('dia 31 em fevereiro bissexto (2028) clampa pro dia 29', toISO(r.fevereiroBissextoClamp) === '2028-02-29');
check('dia 31 pedido num mês de 30 dias (abril) clampa pro dia 30, sem rolar pro mês seguinte', toISO(r.abrilClamp) === '2026-04-30');

check('vencimento em dezembro já passado rola pra janeiro do ANO SEGUINTE (2027)', toISO(r.viradaDeAno) === '2027-01-05');

check('dias até a próxima ocorrência nunca é negativo', r.diasNuncaNegativo >= 0);

console.log('=== RESULTADO (Custo Fixo — dia fixo do mês, Fase 4 parte 43 — Cálculo) ===');
let falhas = 0;
checks.forEach(c=>{
  console.log((c.ok?'OK  ':'FALHOU') + ' - ' + c.name);
  if(!c.ok) falhas++;
});
if(falhas>0){
  console.log(`\n${falhas} de ${checks.length} teste(s) FALHARAM.`);
  process.exit(1);
}else{
  console.log(`\nTODOS OS ${checks.length} TESTES PASSARAM`);
}
