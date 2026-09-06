/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Simulador
   ===================================================================== */
let _simChart = null;
let _simCenario = 'recomendado';

function renderSimulador(root, fichaId){
  const state = Store.get();
  if(state.fichas.length===0){
    root.innerHTML = `<div class="card"><div class="empty-state"><div class="ic">🎛️</div><h3>Nenhuma ficha técnica cadastrada</h3><p class="small-muted">Crie uma ficha técnica para simular cenários de preço.</p><button class="btn btn-primary" onclick="App.navigate('fichas')">Ir para Fichas Técnicas</button></div></div>`;
    return;
  }
  if(!fichaId || !Store.getFicha(fichaId)){
    root.innerHTML = `
      <div class="card">
        <div class="card-header"><h2>Escolha um produto para simular</h2></div>
        <div class="pill-select">
          ${state.fichas.map(f=>`<button onclick="App.navigate('simulador','${f.id}')">${escapeHtml(f.nome)}</button>`).join('')}
        </div>
      </div>`;
    return;
  }
  const ficha = Store.getFicha(fichaId);
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const custosFixosTotal = Calc.totalCustosFixos(state.custosFixos);
  const resultado = Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state.taxas, custosFixosTotal, state.fichas);

  if(resultado.erro){
    root.innerHTML = `
      <div class="link-back" onclick="App.navigate('simulador')">← Trocar produto</div>
      <div class="note-box error"><span class="icon">⚠️</span><span>${resultado.mensagem} Ajuste a ficha técnica ou a margem antes de simular.</span></div>
    `;
    return;
  }

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('simulador')">← Trocar produto</div>
    <div class="card">
      <div class="card-header"><h2>Simulando: ${escapeHtml(ficha.nome)}</h2><p>Altere os valores abaixo para simular cenários. Isso não muda os dados cadastrados.</p></div>

      <div class="pill-select" style="margin-bottom:16px;">
        <button id="cenBtn_atual" onclick="aplicarCenario('${fichaId}','atual')">Cenário atual</button>
        <button id="cenBtn_recomendado" onclick="aplicarCenario('${fichaId}','recomendado')">Cenário recomendado</button>
        <button id="cenBtn_personalizado" onclick="aplicarCenario('${fichaId}','personalizado')">Personalizado</button>
      </div>

      <div class="form-grid">
        <div class="sim-control" style="grid-column:1/-1;">
          <label>Preço de venda <span class="sim-val" id="simPrecoLabel"></span></label>
          <input type="range" id="simPreco" min="0" step="0.1">
        </div>
        <div class="sim-control">
          <label>Margem desejada <span class="sim-val" id="simMargemLabel"></span></label>
          <input type="range" id="simMargem" min="0" max="90" step="1">
        </div>
        <div class="sim-control">
          <label>Quantidade vendida / mês <span class="sim-val" id="simQtdLabel"></span></label>
          <input type="range" id="simQtd" min="0" max="3000" step="5">
        </div>
      </div>

      <div class="result-grid">
        <div class="kpi-tile highlight"><div class="lbl">Faturamento mensal</div><div class="val" id="simFaturamento"></div></div>
        <div class="kpi-tile"><div class="lbl">Lucro por unidade</div><div class="val" id="simLucroUnit"></div></div>
        <div class="kpi-tile"><div class="lbl">Margem</div><div class="val" id="simMargemResult"></div></div>
        <div class="kpi-tile"><div class="lbl">Resultado mensal estimado</div><div class="val" id="simResultadoMensal"></div><div class="sub">faturamento − custos variáveis − custos fixos</div></div>
      </div>
      <div class="chart-wrap" style="margin-top:16px;"><canvas id="chartSimulador" height="220"></canvas></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Meta de faturamento</h2><p>Quanto você quer faturar por mês com este produto (usando o preço simulado acima)?</p></div>
      <div class="form-grid">
        <div class="field">
          <label>Meta de faturamento mensal</label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="simMeta" placeholder="Ex: 20000" oninput="atualizarMeta()"></div>
        </div>
        <div class="field">
          <label>Dias de venda por mês</label>
          <input type="number" min="1" max="31" step="1" id="simDias" value="26" oninput="atualizarMeta()">
        </div>
      </div>
      <div class="result-grid">
        <div class="kpi-tile"><div class="lbl">Unidades necessárias/mês</div><div class="val" id="metaUnidades">—</div></div>
        <div class="kpi-tile"><div class="lbl">Vendas por dia</div><div class="val" id="metaPorDia">—</div></div>
        <div class="kpi-tile"><div class="lbl">Faturamento estimado</div><div class="val" id="metaFaturamento">—</div></div>
        <div class="kpi-tile"><div class="lbl">Resultado estimado</div><div class="val" id="metaResultado">—</div></div>
      </div>
      <p class="small-muted" id="metaExplicacao"></p>
    </div>
  `;

  window._simFicha = ficha; window._simResultado = resultado; window._simCustosFixos = custosFixosTotal;
  const simPreco = document.getElementById('simPreco');
  simPreco.max = Math.max(50, Math.ceil(resultado.preco*3));
  document.getElementById('simQtd').value = ficha.volumeVendidoMensal || 100;
  aplicarCenario(fichaId, 'recomendado');
  ['simPreco','simMargem','simQtd'].forEach(id=>document.getElementById(id).addEventListener('input', ()=>{ _simCenario='personalizado'; atualizarBotoesCenario(); atualizarSimulacao(); }));
}

function atualizarBotoesCenario(){
  ['atual','recomendado','personalizado'].forEach(c=>{
    const b = document.getElementById('cenBtn_'+c);
    if(b) b.classList.toggle('active', c===_simCenario);
  });
}

function aplicarCenario(fichaId, cenario){
  const ficha = window._simFicha, resultado = window._simResultado;
  _simCenario = cenario;
  atualizarBotoesCenario();
  if(cenario==='atual' && ficha.precoAtual){
    document.getElementById('simPreco').value = ficha.precoAtual;
    document.getElementById('simMargem').value = ficha.margemDesejadaPct;
  } else if(cenario==='recomendado'){
    document.getElementById('simPreco').value = resultado.preco.toFixed(2);
    document.getElementById('simMargem').value = ficha.margemDesejadaPct;
  }
  atualizarSimulacao();
}

function atualizarSimulacao(){
  const resultado = window._simResultado, custosFixosTotal = window._simCustosFixos;
  const preco = parseFloat(document.getElementById('simPreco').value)||0;
  const margem = parseFloat(document.getElementById('simMargem').value)||0;
  const qtd = parseFloat(document.getElementById('simQtd').value)||0;

  document.getElementById('simPrecoLabel').textContent = fmtBRL(preco);
  document.getElementById('simMargemLabel').textContent = fmtPct(margem,0);
  document.getElementById('simQtdLabel').textContent = fmtNum(qtd);

  const sim = Calc.simularCenario({
    custoVariavelUnitario: resultado.custoVariavelUnitario,
    percentuaisSobrePrecoPct: resultado.percentuaisSoma,
    preco, quantidade: qtd, custosFixosMensaisTotal: custosFixosTotal
  });

  document.getElementById('simFaturamento').textContent = fmtBRL(sim.faturamento);
  document.getElementById('simLucroUnit').textContent = fmtBRL(sim.lucroUnit);
  document.getElementById('simMargemResult').textContent = fmtPct(sim.margemPct);
  document.getElementById('simResultadoMensal').textContent = fmtBRL(sim.resultadoMensal);

  const ctx = document.getElementById('chartSimulador');
  const dataVals = [sim.faturamento, Math.max(sim.lucroUnit*qtd,0), custosFixosTotal];
  if(_simChart){ _simChart.data.datasets[0].data = dataVals; _simChart.update(); }
  else if(window.Chart){
    _simChart = new Chart(ctx, {
      type:'bar',
      data:{ labels:['Faturamento','Lucro total','Custos fixos'], datasets:[{data:dataVals, backgroundColor:['#423F58','#6E74B0','#D64545']}] },
      options:{ plugins:{legend:{display:false}}, scales:{ y:{ beginAtZero:true, ticks:{ callback:(v)=>fmtBRL(v) } } } }
    });
  }
  atualizarMeta();
}

function atualizarMeta(){
  const resultado = window._simResultado, custosFixosTotal = window._simCustosFixos;
  const preco = parseFloat(document.getElementById('simPreco').value)||0;
  const margem = parseFloat(document.getElementById('simMargem').value)||0;
  const meta = numInput('simMeta');
  const dias = numInput('simDias')||26;
  const sim = Calc.simularCenario({ custoVariavelUnitario: resultado.custoVariavelUnitario, percentuaisSobrePrecoPct: resultado.percentuaisSoma, preco, quantidade:0, custosFixosMensaisTotal: custosFixosTotal });
  const r = Calc.calcularMetaFaturamento({ metaRS: meta, preco, lucroUnit: sim.lucroUnit, custosFixosMensaisTotal: custosFixosTotal, diasVenda: dias });
  const elU=document.getElementById('metaUnidades'), elD=document.getElementById('metaPorDia'), elF=document.getElementById('metaFaturamento'), elR=document.getElementById('metaResultado'), elExp=document.getElementById('metaExplicacao');
  if(!r){ elU.textContent=elD.textContent=elF.textContent=elR.textContent='—'; elExp.textContent=''; return; }
  elU.textContent = Math.ceil(r.unidades).toLocaleString('pt-BR');
  elD.textContent = r.porDia.toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1});
  elF.textContent = fmtBRL(r.faturamentoEstimado);
  elR.textContent = fmtBRL(r.resultadoEstimado);
  elExp.textContent = `Para faturar ${fmtBRL(meta)} por mês vendendo a ${fmtBRL(preco)}, seriam necessárias cerca de ${Math.ceil(r.unidades)} unidades no mês (~${r.porDia.toFixed(1)} por dia, considerando ${dias} dias de venda).`;
}
