/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Dashboard
   ---------------------------------------------------------------------
   Etapa 4, parte 2: filtro de mês, gráficos (Chart.js, já vendorizado
   localmente) e KPIs financeiros do mês (Saldo Inicial, Faturamento,
   Gastos, Lucro, Meta, Reservas). "Faturamento" e "Gastos" aqui são os
   MESMOS números de Entradas/Saídas da Etapa 2 (não um cálculo paralelo
   e divergente) — só apresentados de outra forma. Meta e Reserva são
   sempre valores digitados pelo usuário, nunca calculados ou sugeridos
   pelo sistema.
   ===================================================================== */
let _dashChartEstimadoReal = null;
let _dashChartVendasDia = null;
let _dashChartDistribuicao = null;
let _dashChartItensMaisVendidos = null;
let _dashChartMetaFaturamento = null;
let _dashChartRelatorioAnualProdutos = null;

/* ---------------------------------------------------------------
   PLUGIN DE DATA LABELS (Chart.js) — desenha o valor de cada
   barra/ponto/fatia diretamente no gráfico, além do tooltip ao
   passar o mouse. Escrito à mão (sem vendorizar biblioteca nova) e
   registrado globalmente uma única vez.

   IMPORTANTE: o formatter de cada gráfico é guardado em
   `window._flynowChartFormatters[canvasId]` — DELIBERADAMENTE fora de
   `chart.options` — porque o Chart.js v4 envolve `chart.options` num
   Proxy que resolve qualquer valor "function" como "scriptable option"
   e o CHAMA sozinho com o contexto interno dele antes de a gente
   conseguir usar o valor (isso quebrava fmtBRL, que recebia um objeto
   de contexto do Chart.js em vez do número real). Guardando o
   formatter fora de `options` evitamos esse comportamento.
--------------------------------------------------------------- */
function _registrarPluginDataLabels(){
  if(window._flynowDataLabelsRegistered || !window.Chart) return;
  window._flynowChartFormatters = window._flynowChartFormatters || {};
  Chart.register({
    id: 'flynowDataLabels',
    afterDatasetsDraw(chart){
      const canvasId = chart.canvas && chart.canvas.id;
      const formatter = canvasId && window._flynowChartFormatters ? window._flynowChartFormatters[canvasId] : null;
      if(!formatter) return;
      const ctx = chart.ctx;
      chart.data.datasets.forEach((dataset, di)=>{
        const meta = chart.getDatasetMeta(di);
        if(!meta || meta.hidden) return;
        meta.data.forEach((element, i)=>{
          const raw = dataset.data[i];
          if(raw===null || raw===undefined) return;
          const texto = formatter(raw, dataset, i);
          if(texto===null || texto===undefined || texto==='') return;
          const pos = (element && element.tooltipPosition) ? element.tooltipPosition() : {x: element.x, y: element.y};
          if(!pos) return;
          ctx.save();
          ctx.fillStyle = '#2F2D40';
          ctx.font = '600 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(String(texto), pos.x, pos.y - 4);
          ctx.restore();
        });
      });
    }
  });
  window._flynowDataLabelsRegistered = true;
}

/**
 * Badge de variação % (▲ verde quando sobe, ▼ vermelho quando cai, "—"
 * quando não dá pra calcular — ex: semana anterior com valor zero) usado
 * no card "Comparativo semanal" do Dashboard.
 */
function _variacaoBadgeHtml(pct){
  if(pct===null || pct===undefined || !isFinite(pct)) return '<span class="small-muted">—</span>';
  const arredondado = Math.round(pct*10)/10;
  if(arredondado===0) return '<span class="small-muted">sem variação</span>';
  const subiu = arredondado > 0;
  return `<span style="color:${subiu?'#1E8E5A':'#C0392B'};font-weight:600;">${subiu?'▲':'▼'} ${fmtPct(Math.abs(arredondado))}</span>`;
}

function renderDashboard(root){
  if(!window._filtroDashboard) window._filtroDashboard = _mesAnoAtual();
  if(!window._semanaDashboard) window._semanaDashboard = Calc.semanaAtualISO();
  if(!window._modoPeriodoDashboard) window._modoPeriodoDashboard = 'mes';
  const state = Store.get();
  const { mes, ano } = window._filtroDashboard;
  const semanaDash = window._semanaDashboard;
  const intervaloSemanaDash = Calc.semanaISOParaIntervalo(semanaDash);
  const resumoSemanaDash = intervaloSemanaDash ? Calc.resumoSemana(state.entradas, state.saidas, intervaloSemanaDash.inicio, intervaloSemanaDash.fim) : null;
  const comparativoDash = Calc.comparativoSemanal(state, semanaDash);

  const precificacoes = obterPrecificacoesTodasFichas();
  const validos = precificacoes.filter(p=>!p.resultado.erro);
  const custoFixoTotal = Calc.totalCustosFixos(state.custosFixos);

  const margemMedia = validos.length
    ? validos.reduce((s,p)=>s + p.resultado.margemPct, 0) / validos.length
    : null;
  const abaixoRecomendado = validos.filter(p=>p.resultado.comparacaoPrecoAtual && p.resultado.comparacaoPrecoAtual.diferencaRS>0);
  const alertas = Alertas.gerar(precificacoes, state);
  let maiorMargem=null, menorMargem=null;
  if(validos.length){
    const ordenado = [...validos].sort((a,b)=>b.resultado.margemPct-a.resultado.margemPct);
    maiorMargem = ordenado[0]; menorMargem = ordenado[ordenado.length-1];
  }

  const semNadaAinda = !state.insumos.length && !state.fichas.length && !state.entradas.length && !state.saidas.length && !state.vendas.length;
  if(semNadaAinda){
    root.innerHTML = `
      <div class="card">
        <div class="empty-state">
          <div class="ic">👋</div>
          <h3>Vamos começar!</h3>
          <p class="small-muted" style="max-width:440px;margin:0 auto 16px;">Registre suas entradas e saídas, cadastre seus insumos, monte suas fichas técnicas — o FLYNOW GESTÃO organiza tudo e calcula os números automaticamente.</p>
          <button class="btn btn-primary" onclick="App.navigate('entradas')">Registrar minha primeira entrada</button>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><h2>Como funciona</h2></div>
        <div class="sentence-box">1. Registre suas entradas e saídas do dia a dia</div>
        <div class="sentence-box">2. Cadastre seus insumos (uma única vez)</div>
        <div class="sentence-box">3. Monte sua ficha técnica</div>
        <div class="sentence-box">4. Informe seus custos fixos e taxas</div>
        <div class="sentence-box">5. Defina sua margem e veja seu preço sugerido</div>
        <div class="sentence-box">6. Analise o resultado e exporte o relatório</div>
      </div>
    `;
    return;
  }

  // ---------------- Dados do mês selecionado ----------------
  const vendasMes = Calc.filtrarVendasPorMes(state.vendas, mes, ano);
  const resumoMovMes = Calc.resumoMovimentacaoMes(state.entradas, state.saidas, mes, ano);
  const ticketMedioMes = Calc.ticketMedio(vendasMes);
  // Ajuste "Valor em caixa" (Fase 4, parte 92, revisado na parte 96) —
  // valor informado manualmente em Configurações vira um PONTO DE
  // PARTIDA a partir da data cadastrada: Entradas/Saídas lançadas DEPOIS
  // dessa data atualizam o número sozinhas; lançamentos no mesmo dia ou
  // antes não entram (presume-se já contados no valor digitado). Sem
  // valor cadastrado, mantém a soma automática de tudo lançado desde o
  // início (ver Calc.valorEmCaixaAtual). Calculado UMA vez aqui, fora do
  // filtro de mês/ano do Dashboard — esse card não muda com o filtro,
  // diferente de Faturamento/Gastos.
  // Fase 4, parte 98 — `atualizadoEm` precisa vir junto aqui: é o horário
  // exato que Calc.valorEmCaixaAtual usa pra desempatar lançamentos do
  // MESMO DIA do ponto de partida (ver docstring da função).
  const saldoManual = state.meta.saldoInicialCaixa!=null ? { valor: state.meta.saldoInicialCaixa, data: state.meta.saldoInicialData, atualizadoEm: state.meta.saldoInicialAtualizadoEm } : null;
  const valorEmCaixaAtual = Calc.valorEmCaixaAtual(state.entradas, state.saidas, saldoManual);
  const recebidosFiadoMes = Calc.recebidosFiadoNoMes(state.entradas, mes, ano);
  const metaMes = Store.getMeta(mes, ano);
  const reservaMes = Store.getReserva(mes, ano);
  const reservaValor = reservaMes ? Number(reservaMes.valor)||0 : 0;
  const grupos = Calc.custosPorGrupo(state, mes, ano);
  const temPlanejadoSaida = (state.planejado||[]).some(p=>p.mes===mes && p.ano===ano && (state.categorias||[]).some(c=>c.id===p.categoriaId && c.tipo==='saida'));
  const gastosEstimadoTotal = temPlanejadoSaida ? (grupos.fixos.estimado + grupos.variaveis.estimado + grupos.naoClassificados.estimado) : null;

  const faturamentoReal = resumoMovMes.totalEntradas;
  const gastosReal = resumoMovMes.totalSaidas;
  const lucroReal = resumoMovMes.saldo - reservaValor;
  const lucroEstimado = (metaMes!=null && gastosEstimadoTotal!=null) ? (Number(metaMes.valor) - gastosEstimadoTotal - reservaValor) : null;

  const diaria = Calc.movimentacaoDiaria(state, mes, ano);
  const itensMaisVendidosMes = Calc.itensMaisVendidos(vendasMes, state.fichas, state.servicos).slice(0,7);
  const analiseFlynow = Analise.analiseFlynowMes(state, mes, ano, { faturamentoReal, gastosReal, lucroReal, metaMes });

  // ---------------- Visão por período (Mês / Ano inteiro) ----------------
  // Conjunto PARALELO de variáveis (prefixo "p"), usado no restante do
  // Dashboard (KPIs, resumo geral, gráficos, movimentação, resumo de
  // gastos, top clientes, meta x faturamento, ponto de equilíbrio).
  // As variáveis acima (faturamentoReal, gastosReal, lucroReal, metaMes...)
  // continuam intocadas e seguem alimentando SÓ a Análise FLYNOW, que
  // continua sempre mensal — o filtro Mês/Ano abaixo não a afeta.
  const modoPeriodo = window._modoPeriodoDashboard === 'ano' ? 'ano' : 'mes';
  let pVendas, pEntradas, pFaturamento, pGastos, pLucro, pSaldoInicial, pRecebidosFiado,
      pMetaValor, pMetaLabelExtra, pReservaValor, pReservaLabelExtra, pGrupos,
      pGastosEstimadoTotal, pLucroEstimado, pMovimentacao, pItensMaisVendidos;

  if(modoPeriodo==='ano'){
    const resumoAno = Calc.resumoMovimentacaoAno(state.entradas, state.saidas, ano);
    pVendas = Calc.filtrarVendasPorAno(state.vendas, ano);
    pEntradas = resumoAno.entradasAno;
    pFaturamento = resumoAno.totalEntradas;
    pGastos = resumoAno.totalSaidas;
    pSaldoInicial = valorEmCaixaAtual;
    pRecebidosFiado = Calc.recebidosFiadoNoAno(state.entradas, ano);
    const metaAnualObj = Calc.metaAnual(state.metas, ano);
    pMetaValor = metaAnualObj ? metaAnualObj.valor : null;
    pMetaLabelExtra = metaAnualObj ? `soma de ${metaAnualObj.mesesDefinidos} mês(es) com meta definida` : null;
    const reservaAnualObj = Calc.reservaAnual(state.reservas, ano);
    pReservaValor = reservaAnualObj ? reservaAnualObj.valor : 0;
    pReservaLabelExtra = reservaAnualObj ? `soma de ${reservaAnualObj.mesesDefinidos} mês(es) com reserva definida` : null;
    pGrupos = Calc.custosPorGrupoAno(state, ano);
    const temPlanejadoAno = (state.planejado||[]).some(p=>p.ano===ano && (state.categorias||[]).some(c=>c.id===p.categoriaId && c.tipo==='saida'));
    pGastosEstimadoTotal = temPlanejadoAno ? (pGrupos.fixos.estimado + pGrupos.variaveis.estimado + pGrupos.naoClassificados.estimado) : null;
    pLucro = resumoAno.saldo - pReservaValor;
    pLucroEstimado = (pMetaValor!=null && pGastosEstimadoTotal!=null) ? (pMetaValor - pGastosEstimadoTotal - pReservaValor) : null;
    pMovimentacao = Calc.movimentacaoMensal(state, ano);
    pItensMaisVendidos = Calc.itensMaisVendidos(pVendas, state.fichas, state.servicos).slice(0,7);
  } else {
    pVendas = vendasMes;
    pEntradas = resumoMovMes.entradasMes;
    pFaturamento = faturamentoReal;
    pGastos = gastosReal;
    pSaldoInicial = valorEmCaixaAtual;
    pRecebidosFiado = recebidosFiadoMes;
    pMetaValor = metaMes ? Number(metaMes.valor) : null;
    pMetaLabelExtra = null;
    pReservaValor = reservaValor;
    pReservaLabelExtra = null;
    pGrupos = grupos;
    pGastosEstimadoTotal = gastosEstimadoTotal;
    pLucro = lucroReal;
    pLucroEstimado = lucroEstimado;
    pMovimentacao = diaria;
    pItensMaisVendidos = itensMaisVendidosMes;
  }
  const pTicketMedio = Calc.ticketMedio(pVendas);
  const pTopClientes = Calc.topClientesPeriodo(pVendas, state.clientes, 3, pEntradas);
  const pPontoEquilibrio = Calc.pontoEquilibrioNegocio(pFaturamento, pGrupos.variaveis.real, pGrupos.fixos.real);
  // Pedido da usuária: no card "Resumo dos seus gastos", além do Fixo x
  // Variável, mostrar os itens (categorias) que mais pesam no gasto e
  // pontos de melhoria — ambos calculados em cima do MESMO pGrupos já
  // usado no resto do card, nunca um número novo e divergente.
  const pRankingGastos = Calc.rankingGastosPorCategoria(pGrupos);
  const pPontosMelhoriaGastos = Analise.pontosDeMelhoriaGastos(pRankingGastos, pGrupos);
  const pMetaPct = (pMetaValor!=null && pMetaValor>0) ? (pFaturamento/pMetaValor)*100 : null;
  const pTituloPeriodo = modoPeriodo==='ano' ? `${ano} (ano inteiro)` : `${NOMES_MESES[mes-1]}`;

  root.innerHTML = `
    <div class="toolbar-row">
      <div class="field" style="margin:0;min-width:220px;">
        <label>Mês</label>
        <select id="dash_filtroMes" onchange="mudarFiltroDashboard()">
          ${NOMES_MESES.map((n,i)=>`<option value="${i+1}" ${mes===i+1?'selected':''}>${n}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin:0;max-width:120px;">
        <label>Ano</label>
        <input type="number" id="dash_filtroAno" value="${ano}" onchange="mudarFiltroDashboard()">
      </div>
      <div class="field" style="margin:0;">
        <label>Período do dashboard</label>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm ${modoPeriodo==='mes'?'btn-primary':'btn-secondary'}" onclick="mudarModoPeriodoDashboard('mes')">Mês</button>
          <button type="button" class="btn btn-sm ${modoPeriodo==='ano'?'btn-primary':'btn-secondary'}" onclick="mudarModoPeriodoDashboard('ano')">Ano inteiro</button>
        </div>
      </div>
      <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;align-self:flex-end;">
        <button class="btn btn-secondary" onclick="abrirEmitirRelatorioFluxoCaixa(${mes}, ${ano})" title="Baixar em PDF as entradas e saídas já cadastradas, escolhendo o dia ou o período">📄 Emitir relatório</button>
      </div>
    </div>

    ${modoPeriodo==='ano' ? renderRelatorioAnualCard(ano, { pFaturamento, pGastos, pLucro, pVendas, pReservaValor, pMovimentacao, pItensMaisVendidos, pRankingGastos }) : ''}

    <div class="kpi-grid">
      <div class="kpi-tile"><div class="lbl">Valor em caixa</div><div class="val">${fmtBRL(pSaldoInicial)}</div><div class="sub">${saldoManual?(saldoManual.data?`ponto de partida em ${fmtData(saldoManual.data)} · atualiza sozinho com novas entradas/saídas`:'valor fixo cadastrado em Configurações'):'soma automática de tudo lançado (sem valor cadastrado em Configurações)'} · não muda com o filtro de período</div></div>
      <div class="kpi-tile highlight"><div class="lbl">Faturamento</div><div class="val">${fmtBRL(pFaturamento)}</div></div>
      <div class="kpi-tile"><div class="lbl">Vendas</div><div class="val">${pVendas.length}</div><div class="sub">${pTicketMedio!=null?`ticket médio ${fmtBRL(pTicketMedio)}`:'sem venda no período'}</div></div>
      <div class="kpi-tile ${pGastos>pFaturamento?'warn':''}"><div class="lbl">Gastos</div><div class="val">${fmtBRL(pGastos)}</div></div>
      <div class="kpi-tile ${pLucro<0?'warn':''}"><div class="lbl">Lucro</div><div class="val">${fmtBRL(pLucro)}</div>${pReservaValor>0?`<div class="sub">já descontada a reserva</div>`:''}</div>
      <div class="kpi-tile"><div class="lbl">Meta</div><div class="val">${pMetaValor!=null ? fmtBRL(pMetaValor) : '—'}</div>
        ${modoPeriodo==='mes'
          ? `<div class="sub"><a href="#" onclick="abrirEditarMeta();return false;">${metaMes?'editar':'definir'} meta</a></div>`
          : `<div class="sub">${pMetaLabelExtra ? pMetaLabelExtra : 'nenhuma meta definida no ano'}</div>`}
      </div>
      <div class="kpi-tile"><div class="lbl">Reservas</div><div class="val">${pReservaValor>0 ? fmtBRL(pReservaValor) : '—'}</div>
        ${modoPeriodo==='mes'
          ? `<div class="sub"><a href="#" onclick="abrirEditarReserva();return false;">${reservaMes?'editar':'definir'} reserva</a></div>`
          : `<div class="sub">${pReservaLabelExtra ? pReservaLabelExtra : 'nenhuma reserva definida no ano'}</div>`}
      </div>
    </div>

    <div class="card" id="cardResumoSemana" style="margin-top:18px;">
      <div class="card-header"><h2>Resumo da semana</h2><p>Separado do filtro de mês acima — escolha a semana do ano.</p></div>
      <div class="field" style="max-width:220px;">
        <label>Semana</label>
        <input type="week" id="dash_filtroSemana" value="${semanaDash}" onchange="mudarFiltroSemanaDashboard()">
      </div>
      ${intervaloSemanaDash ? `<p class="small-muted" style="margin-top:6px;">Período: ${fmtData(intervaloSemanaDash.inicio+'T00:00:00')} a ${fmtData(intervaloSemanaDash.fim+'T00:00:00')}</p>` : ''}
      <div class="kpi-grid" style="margin-top:10px;">
        <div class="kpi-tile highlight"><div class="lbl">Entradas da semana</div><div class="val">${fmtBRL(resumoSemanaDash?resumoSemanaDash.totalEntradas:0)}</div></div>
        <div class="kpi-tile"><div class="lbl">Saídas da semana</div><div class="val">${fmtBRL(resumoSemanaDash?resumoSemanaDash.totalSaidas:0)}</div></div>
        <div class="kpi-tile ${resumoSemanaDash && resumoSemanaDash.saldo<0?'warn':''}"><div class="lbl">Sobrou na semana</div><div class="val">${fmtBRL(resumoSemanaDash?resumoSemanaDash.saldo:0)}</div></div>
      </div>
    </div>

    <div class="card" id="cardComparativoSemanal" style="margin-top:18px;">
      <div class="card-header"><h2>Comparativo semanal</h2><p>Semana selecionada acima × semana anterior (${comparativoDash ? fmtData(comparativoDash.intervaloAnterior.inicio+'T00:00:00')+' a '+fmtData(comparativoDash.intervaloAnterior.fim+'T00:00:00') : '—'}).</p></div>
      ${!comparativoDash ? `<p class="small-muted">Escolha uma semana válida no filtro acima para ver o comparativo.</p>` : `
        <div class="kpi-grid">
          <div class="kpi-tile"><div class="lbl">Entradas</div><div class="val">${fmtBRL(comparativoDash.atual.totalEntradas)}</div><div class="sub">era ${fmtBRL(comparativoDash.anterior.totalEntradas)} · ${_variacaoBadgeHtml(comparativoDash.variacao.entradas)}</div></div>
          <div class="kpi-tile"><div class="lbl">Saídas</div><div class="val">${fmtBRL(comparativoDash.atual.totalSaidas)}</div><div class="sub">era ${fmtBRL(comparativoDash.anterior.totalSaidas)} · ${_variacaoBadgeHtml(comparativoDash.variacao.saidas)}</div></div>
          <div class="kpi-tile"><div class="lbl">Número de vendas</div><div class="val">${comparativoDash.atual.numeroVendas}</div><div class="sub">era ${comparativoDash.anterior.numeroVendas} · ${_variacaoBadgeHtml(comparativoDash.variacao.numeroVendas)}</div></div>
          <div class="kpi-tile"><div class="lbl">Ticket médio (preço)</div><div class="val">${comparativoDash.atual.ticketMedio!=null ? fmtBRL(comparativoDash.atual.ticketMedio) : '—'}</div><div class="sub">era ${comparativoDash.anterior.ticketMedio!=null ? fmtBRL(comparativoDash.anterior.ticketMedio) : '—'} · ${_variacaoBadgeHtml(comparativoDash.variacao.ticketMedio)}</div></div>
        </div>
        <table class="data-table" style="margin-top:14px;">
          <thead><tr><th>Produto/serviço</th><th class="num">Vendido nesta semana</th><th class="num">Vendido na semana anterior</th><th class="num">Variação</th></tr></thead>
          <tbody>
            ${comparativoDash.produtosComparados.length===0
              ? `<tr><td colspan="4" class="small-muted">Nenhuma venda registrada nas duas semanas ainda.</td></tr>`
              : comparativoDash.produtosComparados.slice(0,10).map(p=>`
                <tr>
                  <td data-label="Produto/serviço">${escapeHtml(p.nome)}</td>
                  <td data-label="Vendido nesta semana" class="num">${p.quantidadeAtual}</td>
                  <td data-label="Vendido na semana anterior" class="num">${p.quantidadeAnterior}</td>
                  <td data-label="Variação" class="num">${_variacaoBadgeHtml(p.quantidadeAnterior>0 ? ((p.quantidadeAtual-p.quantidadeAnterior)/p.quantidadeAnterior)*100 : (p.quantidadeAtual>0?100:null))}</td>
                </tr>
              `).join('')}
          </tbody>
        </table>
        <p class="small-muted" style="margin-top:8px;">Compara sempre a semana escolhida no filtro acima com os 7 dias imediatamente anteriores a ela — nunca uma média ou estimativa, só o que já foi registrado nas duas semanas.</p>
      `}
    </div>

    <div class="card" style="margin-top:18px;">
      <div class="card-header"><h2>Resumo geral de ${pTituloPeriodo}</h2></div>
      <table class="data-table">
        <thead><tr><th>Nome</th><th class="num">Estimado</th><th class="num">Real</th></tr></thead>
        <tbody>
          <tr><td data-label="Nome">Faturamento do período</td><td data-label="Estimado" class="num">${pMetaValor!=null?fmtBRL(pMetaValor):'—'}</td><td data-label="Real" class="num"><b>${fmtBRL(pFaturamento)}</b></td></tr>
          <tr><td data-label="Nome">Recebidos de vendas no fiado</td><td data-label="Estimado" class="num">—</td><td data-label="Real" class="num">${fmtBRL(pRecebidosFiado)}</td></tr>
          <tr><td data-label="Nome">Gastos totais</td><td data-label="Estimado" class="num">${pGastosEstimadoTotal!=null?fmtBRL(pGastosEstimadoTotal):'—'}</td><td data-label="Real" class="num">${fmtBRL(pGastos)}</td></tr>
          <tr><td data-label="Nome">Reservas</td><td data-label="Estimado" class="num">—</td><td data-label="Real" class="num">${pReservaValor>0?fmtBRL(pReservaValor):'—'}</td></tr>
          <tr><td data-label="Nome"><b>Saldo restante</b></td><td data-label="Estimado" class="num"><b>${pLucroEstimado!=null?fmtBRL(pLucroEstimado):'—'}</b></td><td data-label="Real" class="num"><b>${fmtBRL(pLucro)}</b></td></tr>
        </tbody>
      </table>
      <p class="small-muted" style="margin-top:8px;">Estimado usa a Meta de faturamento e o total planejado nas categorias de saída do período (quando definidos). "—" significa que ainda não há um valor estimado cadastrado para essa linha — nunca um valor inventado pelo sistema.</p>
    </div>

    <div class="card" id="cardTopClientes" style="margin-top:18px;">
      <div class="card-header"><h2>🏆 Top 3 clientes de ${pTituloPeriodo}</h2><p>Ranking por valor comprado em vendas neste período (não conta valor de contratos).</p></div>
      ${pTopClientes.length===0
        ? `<p class="small-muted">Nenhuma venda com cliente identificado neste período ainda.</p>`
        : `
        <table class="data-table">
          <thead><tr><th></th><th>Cliente</th><th class="num">Valor comprado</th><th class="num">Vendas</th></tr></thead>
          <tbody>
            ${pTopClientes.map((c,i)=>`
              <tr>
                <td data-label="">${['🥇','🥈','🥉'][i]||''}</td>
                <td data-label="Cliente">${escapeHtml(c.nome)}</td>
                <td data-label="Valor comprado" class="num">${fmtBRL(c.valor)}</td>
                <td data-label="Vendas" class="num">${c.quantidade}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `}
    </div>

    <div class="charts-grid">
      <div class="card">
        <div class="card-header"><h2 style="font-size:14.5px;">Estimado x Real</h2></div>
        <canvas id="chartDashEstimadoReal" height="220"></canvas>
      </div>
      <div class="card">
        <div class="card-header"><h2 style="font-size:14.5px;">Vendas ao longo ${modoPeriodo==='ano'?'dos meses':'dos dias'}</h2></div>
        <canvas id="chartDashVendasDia" height="220"></canvas>
      </div>
      <div class="card">
        <div class="card-header"><h2 style="font-size:14.5px;">Distribuição do fluxo de caixa</h2></div>
        <div id="dashDistribuicaoWrap"><canvas id="chartDashDistribuicao" height="220"></canvas></div>
      </div>
      <div class="card">
        <div class="card-header"><h2 style="font-size:14.5px;">7 itens mais vendidos do período</h2></div>
        <div id="dashItensMaisVendidosWrap">
          ${pItensMaisVendidos.length===0
            ? `<p class="small-muted" style="padding:20px 0;">Nenhuma venda registrada neste período ainda.</p>`
            : `<canvas id="chartDashItensMaisVendidos" height="220"></canvas>`}
        </div>
      </div>
      <div class="card">
        <div class="card-header">
          <h2 style="font-size:14.5px;">Meta x Faturamento</h2>
          ${pMetaValor!=null ? `<p style="font-weight:700;font-size:16px;margin-top:4px;color:${pMetaPct>=100?'#3D9E6E':(pMetaPct>=70?'#E8A33D':'#D64545')};">${fmtPct(pMetaPct)} da meta</p>` : `<p class="small-muted">Defina uma meta para ver o comparativo.</p>`}
        </div>
        ${pMetaValor!=null
          ? `<canvas id="chartDashMetaFaturamento" height="220"></canvas>`
          : `<p class="small-muted" style="padding:20px 0;">Sem meta definida ${modoPeriodo==='ano'?`para ${ano}`:`para ${NOMES_MESES[mes-1]}/${ano}`} ainda.</p>`}
      </div>
    </div>

    <div class="card" id="cardAnaliseFlynow">
      <div class="card-header"><h2>📊 Análise FLYNOW</h2><p>Como foi ${NOMES_MESES[mes-1]}/${ano} e o que pode melhorar</p></div>
      ${analiseFlynow.frases.map(f=>`<p class="sentence-box">${escapeHtml(f)}</p>`).join('')}
      ${analiseFlynow.metaSugerida!=null ? `
        <div class="actions" style="margin-top:6px;">
          <button class="btn btn-secondary btn-sm" onclick="abrirEditarMetaMes(${analiseFlynow.proximoMes.mes}, ${analiseFlynow.proximoMes.ano}, ${analiseFlynow.metaSugerida})">Usar sugestão como meta de ${NOMES_MESES[analiseFlynow.proximoMes.mes-1]}</button>
        </div>
      ` : ''}
    </div>

    <div class="card">
      <div class="card-header"><h2>Movimentação ${modoPeriodo==='ano'?'mensal':'diária'} de ${pTituloPeriodo}</h2></div>
      <table class="data-table" id="tabelaMovimentacaoDiaria">
        <thead><tr><th>${modoPeriodo==='ano'?'Mês':'Data'}</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Lucro</th><th class="num">Vendas</th></tr></thead>
        <tbody>
          ${pMovimentacao.map(l=>{
            const semMovimento = l.entradas===0 && l.saidas===0;
            const classeLinha = semMovimento ? '' : (l.lucro>=0 ? 'linha-lucro-positivo' : 'linha-lucro-negativo');
            return `
            <tr class="${classeLinha}">
              <td data-label="${modoPeriodo==='ano'?'Mês':'Data'}">${l.label}</td>
              <td data-label="Entradas" class="num">${fmtBRL(l.entradas)}</td>
              <td data-label="Saídas" class="num">${fmtBRL(l.saidas)}</td>
              <td data-label="Lucro" class="num">${fmtBRL(l.lucro)}</td>
              <td data-label="Vendas" class="num">${l.vendas}</td>
            </tr>
          `;}).join('')}
        </tbody>
      </table>
    </div>

    <div class="card">
      <div class="card-header"><h2>Resumo dos seus gastos</h2><p>Classifique suas categorias de saída como Fixo ou Variável em <a href="#" onclick="App.navigate('categorias');return false;">Categorias</a> para elas aparecerem aqui.</p></div>
      ${renderBlocoCustosGrupo('Gastos fixos', pGrupos.fixos)}
      ${renderBlocoCustosGrupo('Gastos variáveis', pGrupos.variaveis)}
      ${pGrupos.naoClassificados.linhas.length>0 ? `
        <div class="note-box info" style="margin-top:10px;"><span class="icon">ℹ️</span><span>${pGrupos.naoClassificados.linhas.length} categoria(s) de saída ainda não classificada(s) como Fixo ou Variável: ${pGrupos.naoClassificados.linhas.map(l=>escapeHtml(l.categoria.nome)).join(', ')}. Real do período: ${fmtBRL(pGrupos.naoClassificados.real)}.</span></div>
      ` : ''}
      ${pRankingGastos.length>0 ? `
        <div style="margin-top:16px;">
          <b style="font-size:13px;">🔝 Itens que mais pesam no seu gasto</b>
          <table class="data-table" style="margin-top:6px;">
            <thead><tr><th></th><th>Categoria</th><th class="num">Valor real</th><th class="num">% do total gasto</th></tr></thead>
            <tbody>
              ${pRankingGastos.slice(0,5).map((l,i)=>`
                <tr>
                  <td data-label="">${i+1}º</td>
                  <td data-label="Categoria">${escapeHtml(l.categoria.nome)}</td>
                  <td data-label="Valor real" class="num"><b>${fmtBRL(l.realizado)}</b></td>
                  <td data-label="% do total gasto" class="num">${fmtPct(l.percentual)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <p class="small-muted" style="margin-top:6px;">Junta Fixo, Variável e não classificado — ranking por valor Real do período, da categoria que mais gastou para a que menos gastou.</p>
        </div>
      ` : ''}
      ${pPontosMelhoriaGastos.length>0 ? `
        <div style="margin-top:16px;">
          <b style="font-size:13px;">💡 Pontos de melhoria</b>
          ${pPontosMelhoriaGastos.map(f=>`<p class="sentence-box">${escapeHtml(f)}</p>`).join('')}
        </div>
      ` : ''}
    </div>

    <div class="card" id="cardPontoEquilibrio">
      <div class="card-header"><h2>⚖️ Ponto de equilíbrio do negócio</h2><p>Faturamento mínimo do período para cobrir os custos fixos e variáveis reais — cálculo provisório (ver nota abaixo).</p></div>
      ${pPontoEquilibrio.erro
        ? `<p class="small-muted">${escapeHtml(pPontoEquilibrio.mensagem)}</p>`
        : `
        <div class="kpi-grid">
          <div class="kpi-tile highlight"><div class="lbl">Ponto de equilíbrio</div><div class="val">${fmtBRL(pPontoEquilibrio.pontoEquilibrioReceita)}</div></div>
          <div class="kpi-tile"><div class="lbl">Margem de contribuição</div><div class="val">${fmtPct(pPontoEquilibrio.margemContribuicaoPct)}</div></div>
          <div class="kpi-tile ${pFaturamento>=pPontoEquilibrio.pontoEquilibrioReceita?'':'warn'}"><div class="lbl">Faturamento do período</div><div class="val">${fmtBRL(pFaturamento)}</div><div class="sub">${pFaturamento>=pPontoEquilibrio.pontoEquilibrioReceita?'acima do ponto de equilíbrio':'ainda abaixo do ponto de equilíbrio'}</div></div>
        </div>
      `}
      <p class="small-muted" style="margin-top:8px;">⚠️ Regra provisória: Custos fixos reais ÷ Margem de contribuição (Faturamento − Gastos variáveis reais, ÷ Faturamento), usando os gastos já classificados em Categorias. Quanto mais categorias você classificar como Fixo/Variável, mais preciso fica este número.</p>
    </div>

    <div class="kpi-grid" style="margin-top:12px;">
      <div class="kpi-tile"><div class="lbl">Insumos cadastrados</div><div class="val">${state.insumos.length}</div></div>
      <div class="kpi-tile"><div class="lbl">Fichas técnicas / produtos</div><div class="val">${state.fichas.length}</div></div>
      <div class="kpi-tile"><div class="lbl">Custo fixo mensal (precificação)</div><div class="val">${fmtBRL(custoFixoTotal)}</div></div>
      <div class="kpi-tile"><div class="lbl">Faturamento médio mensal</div><div class="val">${state.meta.faturamentoMedioMensal ? fmtBRL(state.meta.faturamentoMedioMensal) : '—'}</div>
        ${!state.meta.faturamentoMedioMensal ? `<div class="sub"><a href="#" onclick="App.navigate('config');return false;">informar em Configurações</a></div>`:''}
      </div>
      <div class="kpi-tile ${margemMedia!=null && margemMedia<15 ? 'warn':''}"><div class="lbl">Margem média</div><div class="val">${margemMedia!=null ? fmtPct(margemMedia) : '—'}</div></div>
      <div class="kpi-tile ${abaixoRecomendado.length>0?'warn':''}"><div class="lbl">Produtos em atenção</div><div class="val">${abaixoRecomendado.length}</div><div class="sub">preço abaixo do sugerido</div></div>
      <div class="kpi-tile"><div class="lbl">Produto com maior margem</div><div class="val" style="font-size:15px;">${maiorMargem ? escapeHtml(maiorMargem.ficha.nome) : '—'}</div>${maiorMargem?`<div class="sub">${fmtPct(maiorMargem.resultado.margemPct)}</div>`:''}</div>
      <div class="kpi-tile"><div class="lbl">Produto com menor margem</div><div class="val" style="font-size:15px;">${menorMargem ? escapeHtml(menorMargem.ficha.nome) : '—'}</div>${menorMargem?`<div class="sub">${fmtPct(menorMargem.resultado.margemPct)}</div>`:''}</div>
    </div>

    <div class="card" style="margin-top:18px;">
      <div class="card-header">
        <h2>Principais alertas</h2>
        <p>${alertas.length} alerta(s) com base nos dados cadastrados</p>
      </div>
      ${alertas.length===0
        ? `<p class="small-muted">Nenhum alerta no momento. Assim que houver dados suficientes (preço atual, volume de vendas, alterações de insumo), os alertas aparecem aqui.</p>`
        : alertas.slice(0,6).map(a=>`
          <div class="alert-card nivel-${a.nivel}">
            <div class="alert-titulo">${a.titulo}</div>
            <div class="alert-msg">${escapeHtml(a.mensagem)}</div>
          </div>
        `).join('')
      }
      ${alertas.length>6 ? `<a href="#" onclick="App.navigate('analise');return false;" style="font-size:13px;">Ver todos os alertas em Análise Gerencial →</a>` : ''}
    </div>

    <div class="card">
      <div class="card-header"><h2>Próximos passos</h2></div>
      <div class="form-grid">
        <div class="sentence-box" style="cursor:pointer;" onclick="App.navigate('entradas')">💵 Registrar uma entrada</div>
        <div class="sentence-box" style="cursor:pointer;" onclick="App.navigate('saidas')">💸 Registrar uma saída</div>
        <div class="sentence-box" style="cursor:pointer;" onclick="abrirFormLancamento()">🧾 Registrar uma venda</div>
        <div class="sentence-box" style="cursor:pointer;" onclick="App.navigate('insumos')">🧺 Cadastrar ou revisar insumos</div>
        <div class="sentence-box" style="cursor:pointer;" onclick="App.navigate('fichas')">📋 Criar ou editar fichas técnicas</div>
        <div class="sentence-box" style="cursor:pointer;" onclick="App.navigate('precificacao')">💰 Ver precificação sugerida</div>
        <div class="sentence-box" style="cursor:pointer;" onclick="App.navigate('relatorios')">📄 Gerar relatório para um cliente</div>
      </div>
    </div>
  `;

  _renderGraficosDashboard({
    modoPeriodo, mes, ano,
    pGastosEstimadoTotal, pMetaValor, pRecebidosFiado, pReservaValor,
    pFaturamento, pGastos, pLucro, pLucroEstimado, pMovimentacao, pItensMaisVendidos
  });
}

/**
 * Pedido da Mayara: "eu quero criar um dashboard anual. quando eu criar no
 * ano inteiro eu tenha o comparativo mensal tambem igual dessa planilha.
 * com todos os dados do ano" — um bloco só, destacado, no formato de
 * relatório (igual à planilha "Relatório Anual" que ela usava por fora):
 * KPIs do ano, tabela "Movimentação Geral" mês a mês, gráfico de produtos
 * mais vendidos e ranking dos 5 maiores gastos. Aparece só no modo "Ano
 * inteiro" — no modo "Mês" o Dashboard continua exatamente como sempre foi.
 * Nenhum número novo é calculado aqui: tudo vem dos mesmos `p*` já
 * calculados em renderDashboard (mesmo princípio de sempre — nunca um
 * segundo cálculo divergente do resto da tela).
 */
function renderRelatorioAnualCard(ano, d){
  const top5Gastos = (d.pRankingGastos||[]).slice(0,5);
  return `
    <div class="card" id="cardRelatorioAnual" style="margin-top:18px;border:1.5px solid var(--acento-600);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin:-20px -20px 16px;padding:16px 20px;background:var(--azul-900);border-radius:var(--raio) var(--raio) 0 0;">
        <div>
          <h2 style="color:#fff;margin:0;">📊 Relatório Anual — ${ano}</h2>
          <p style="color:var(--acento-500);margin:2px 0 0;font-size:12.5px;">Todos os dados de ${ano}, mês a mês</p>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="gerarPDFRelatorioAnual(${ano})">📄 Baixar relatório anual em PDF</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-tile highlight"><div class="lbl">Faturamento total</div><div class="val">${fmtBRL(d.pFaturamento)}</div></div>
        <div class="kpi-tile"><div class="lbl">Total de custos</div><div class="val">${fmtBRL(d.pGastos)}</div></div>
        <div class="kpi-tile ${d.pLucro<0?'warn':''}"><div class="lbl">Lucro líquido</div><div class="val">${fmtBRL(d.pLucro)}</div></div>
        <div class="kpi-tile"><div class="lbl">Total de vendas</div><div class="val">${d.pVendas.length}</div></div>
        <div class="kpi-tile"><div class="lbl">Reservas acumuladas</div><div class="val">${d.pReservaValor>0 ? fmtBRL(d.pReservaValor) : '—'}</div></div>
      </div>

      <div style="margin-top:18px;">
        <b style="font-size:13px;">Movimentação Geral</b>
        <table class="data-table" style="margin-top:6px;">
          <thead><tr><th>Mês</th><th class="num">Entrada</th><th class="num">Saída</th><th class="num">Lucro</th><th class="num">Vendas</th></tr></thead>
          <tbody>
            ${d.pMovimentacao.map(l=>{
              const semMovimento = l.entradas===0 && l.saidas===0;
              const classeLinha = semMovimento ? '' : (l.lucro>=0 ? 'linha-lucro-positivo' : 'linha-lucro-negativo');
              return `
              <tr class="${classeLinha}">
                <td data-label="Mês">${l.label}</td>
                <td data-label="Entrada" class="num">${fmtBRL(l.entradas)}</td>
                <td data-label="Saída" class="num">${fmtBRL(l.saidas)}</td>
                <td data-label="Lucro" class="num">${fmtBRL(l.lucro)}</td>
                <td data-label="Vendas" class="num">${l.vendas}</td>
              </tr>
            `;}).join('')}
          </tbody>
        </table>
      </div>

      <div class="charts-grid" style="margin-top:18px;">
        <div>
          <b style="font-size:13px;">Resumo dos produtos mais vendidos</b>
          <div id="wrapRelatorioAnualProdutos" style="margin-top:6px;">
            ${d.pItensMaisVendidos.length===0
              ? `<p class="small-muted" style="padding:20px 0;">Nenhuma venda registrada em ${ano} ainda.</p>`
              : `<canvas id="chartRelatorioAnualProdutos" height="220"></canvas>`}
          </div>
        </div>
        <div>
          <b style="font-size:13px;">🔝 Top 5 maiores gastos</b>
          ${top5Gastos.length===0
            ? `<p class="small-muted" style="margin-top:6px;">Nenhum gasto registrado em ${ano} ainda.</p>`
            : `
            <table class="data-table" style="margin-top:6px;">
              <thead><tr><th></th><th>Categoria</th><th class="num">Valor</th><th class="num">%</th></tr></thead>
              <tbody>
                ${top5Gastos.map((l,i)=>`
                  <tr>
                    <td data-label="">${i+1}º</td>
                    <td data-label="Categoria">${escapeHtml(l.categoria.nome)}</td>
                    <td data-label="Valor" class="num"><b>${fmtBRL(l.realizado)}</b></td>
                    <td data-label="%" class="num">${fmtPct(l.percentual)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>
      </div>
    </div>
  `;
}

// Paleta fixa para o pontinho colorido de cada categoria em "Resumo dos seus
// gastos" — só identidade visual (facilita bater o olho e achar a categoria),
// não tem nenhum significado de fixo/variável nem entra em cálculo nenhum.
// Repete em ciclo se houver mais categorias do que cores.
const _CORES_RESUMO_GASTOS = ['#2F6FED','#E8734A','#3D9E6E','#B9770E','#8B5CF6','#DB4C77','#0EA5A5','#C2410C','#4C6EF5','#0D9488'];
function _corResumoGastos(indice){
  return _CORES_RESUMO_GASTOS[indice % _CORES_RESUMO_GASTOS.length];
}
function renderBlocoCustosGrupo(titulo, grupo){
  if(grupo.linhas.length===0){
    return `<div style="margin-top:10px;"><b style="font-size:13px;">${titulo}</b><p class="small-muted">Nenhuma categoria classificada aqui ainda.</p></div>`;
  }
  // "Real" ganha cor: verde quando está dentro do estimado, vermelho (+ ⚠️) quando
  // estourou — só quando existe um Estimado cadastrado pra comparar (sem Planejado,
  // fica na cor neutra, não dá pra dizer se estourou ou não).
  const corReal = (l)=>{
    if(l.estimado==null) return 'var(--azul-900)';
    return l.realizado>l.estimado ? 'var(--erro)' : 'var(--ok)';
  };
  return `
    <div style="margin-top:10px;">
      <b style="font-size:13px;">${titulo}</b>
      <table class="data-table">
        <thead><tr><th>Categoria</th><th class="num">Estimado</th><th class="num">Real</th></tr></thead>
        <tbody>
          ${grupo.linhas.map((l,i)=>{
            const estourou = l.estimado!=null && l.realizado>l.estimado;
            return `
            <tr>
              <td data-label="Categoria"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${_corResumoGastos(i)};margin-right:8px;vertical-align:middle;"></span>${escapeHtml(l.categoria.nome)}</td>
              <td data-label="Estimado" class="num">${l.estimado!=null?fmtBRL(l.estimado):'—'}</td>
              <td data-label="Real" class="num" style="color:${corReal(l)};font-weight:${estourou?'700':'600'};">${fmtBRL(l.realizado)}${estourou?' ⚠️':''}</td>
            </tr>
          `;}).join('')}
          ${(()=>{
            // grupo.estimado nunca é null (soma trata linha sem Planejado como 0) —
            // por isso, pro Total, só comparamos/coloramos quando pelo menos uma
            // categoria do grupo tem Estimado de verdade cadastrado.
            const totalTemEstimado = grupo.linhas.some(l=>l.estimado!=null);
            const corTotal = totalTemEstimado ? (grupo.real>grupo.estimado ? 'var(--erro)' : 'var(--ok)') : 'var(--azul-900)';
            return `
          <tr style="background:var(--info-bg);">
            <td data-label="Categoria"><b>Total</b></td>
            <td data-label="Estimado" class="num"><b>${fmtBRL(grupo.estimado)}</b></td>
            <td data-label="Real" class="num"><b style="color:${corTotal};">${fmtBRL(grupo.real)}</b></td>
          </tr>`;
          })()}
        </tbody>
      </table>
    </div>
  `;
}

function mudarFiltroDashboard(){
  const mes = parseInt(document.getElementById('dash_filtroMes').value, 10);
  const ano = parseInt(document.getElementById('dash_filtroAno').value, 10) || new Date().getFullYear();
  window._filtroDashboard = { mes, ano };
  App.rerender();
}

function mudarFiltroSemanaDashboard(){
  const v = document.getElementById('dash_filtroSemana').value;
  if(v) window._semanaDashboard = v;
  App.rerender();
}

/** Alterna o Dashboard entre visão "Mês" e "Ano inteiro" — não afeta o card semanal nem a Análise FLYNOW, que continuam sempre com seus próprios filtros. */
function mudarModoPeriodoDashboard(modo){
  window._modoPeriodoDashboard = (modo==='ano') ? 'ano' : 'mes';
  App.rerender();
}

/* ---------------------------- GRÁFICOS (Chart.js) ---------------------------- */
function _renderGraficosDashboard(d){
  if(!window.Chart) return;
  _registrarPluginDataLabels();
  const fmtLabelMoeda = (v)=> (v===null || v===undefined) ? '' : fmtBRL(v);
  const fmtLabelInteiro = (v)=> (v===null || v===undefined || v===0) ? '' : String(v);

  if(_dashChartEstimadoReal) _dashChartEstimadoReal.destroy();
  const elEstReal = document.getElementById('chartDashEstimadoReal');
  if(elEstReal){
    window._flynowChartFormatters['chartDashEstimadoReal'] = fmtLabelMoeda;
    _dashChartEstimadoReal = new Chart(elEstReal, {
      type:'bar',
      data:{
        labels:['Faturamento','Recebido fiado','Gastos totais','Reservas','Saldo restante'],
        datasets:[
          { label:'Estimado', backgroundColor:'#98A0D0', data:[
            d.pMetaValor,
            null,
            d.pGastosEstimadoTotal,
            null,
            d.pLucroEstimado
          ]},
          { label:'Real', backgroundColor:'#2F2D40', data:[
            d.pFaturamento, d.pRecebidosFiado, d.pGastos,
            d.pReservaValor>0 ? d.pReservaValor : null, d.pLucro
          ]}
        ]
      },
      options:{
        plugins:{ legend:{display:true, position:'bottom'} },
        scales:{ y:{ beginAtZero:true, ticks:{ callback:(v)=>fmtBRL(v) } } }
      }
    });
  }

  if(_dashChartVendasDia) _dashChartVendasDia.destroy();
  const elVendasDia = document.getElementById('chartDashVendasDia');
  if(elVendasDia){
    window._flynowChartFormatters['chartDashVendasDia'] = fmtLabelInteiro;
    _dashChartVendasDia = new Chart(elVendasDia, {
      type:'line',
      data:{
        labels: d.pMovimentacao.map(l=>l.label),
        datasets:[{ label:'Nº de vendas', data: d.pMovimentacao.map(l=>l.vendas), borderColor:'#6E74B0', backgroundColor:'rgba(110,116,176,.15)', tension:.25, fill:true, stepped:false }]
      },
      options:{
        plugins:{ legend:{display:false} },
        scales:{ y:{ beginAtZero:true, ticks:{ precision:0 } } }
      }
    });
  }

  const wrap = document.getElementById('dashDistribuicaoWrap');
  if(_dashChartDistribuicao){ _dashChartDistribuicao.destroy(); _dashChartDistribuicao=null; }
  if(d.pFaturamento<=0){
    if(wrap) wrap.innerHTML = `<p class="small-muted" style="padding:20px 0;">Sem faturamento registrado neste período ainda — o gráfico aparece assim que houver entradas.</p>`;
  }else if(d.pLucro<0){
    if(wrap) wrap.innerHTML = `<p class="small-muted" style="padding:20px 0;">Os gastos superaram o faturamento neste período — sem saldo restante para distribuir no gráfico.</p>`;
  }else{
    if(wrap && !document.getElementById('chartDashDistribuicao')){
      wrap.innerHTML = `<canvas id="chartDashDistribuicao" height="220"></canvas>`;
    }
    const elDist = document.getElementById('chartDashDistribuicao');
    if(elDist){
      window._flynowChartFormatters['chartDashDistribuicao'] = fmtLabelMoeda;
      _dashChartDistribuicao = new Chart(elDist, {
        type:'doughnut',
        data:{
          labels:['Gastos', 'Saldo restante'],
          datasets:[{ data:[d.pGastos, d.pLucro], backgroundColor:['#D64545','#6E74B0'] }]
        },
        options:{ plugins:{ legend:{position:'bottom'} } }
      });
    }
  }

  if(_dashChartItensMaisVendidos){ _dashChartItensMaisVendidos.destroy(); _dashChartItensMaisVendidos=null; }
  const elItens = document.getElementById('chartDashItensMaisVendidos');
  if(elItens && d.pItensMaisVendidos && d.pItensMaisVendidos.length>0){
    const CORES_ITENS = ['#6E74B0','#98A0D0','#2F2D40','#D64545','#E8A33D','#3D9E6E','#4E9BD6'];
    window._flynowChartFormatters['chartDashItensMaisVendidos'] = fmtLabelInteiro;
    _dashChartItensMaisVendidos = new Chart(elItens, {
      type:'pie',
      data:{
        labels: d.pItensMaisVendidos.map(p=>p.nome),
        datasets:[{ data: d.pItensMaisVendidos.map(p=>p.quantidade), backgroundColor: CORES_ITENS }]
      },
      options:{
        plugins:{ legend:{position:'bottom', labels:{boxWidth:11, font:{size:11}}} }
      }
    });
  }

  // Doughnut "Resumo dos produtos mais vendidos" do bloco Relatório Anual —
  // só existe quando o Dashboard está no modo "Ano inteiro" (a canvas só é
  // desenhada nesse modo, ver renderRelatorioAnualCard).
  if(_dashChartRelatorioAnualProdutos){ _dashChartRelatorioAnualProdutos.destroy(); _dashChartRelatorioAnualProdutos=null; }
  const elProdutosAnual = document.getElementById('chartRelatorioAnualProdutos');
  if(elProdutosAnual && d.pItensMaisVendidos && d.pItensMaisVendidos.length>0){
    const CORES_ITENS_ANUAL = ['#6E74B0','#98A0D0','#2F2D40','#D64545','#E8A33D','#3D9E6E','#4E9BD6'];
    window._flynowChartFormatters['chartRelatorioAnualProdutos'] = fmtLabelInteiro;
    _dashChartRelatorioAnualProdutos = new Chart(elProdutosAnual, {
      type:'doughnut',
      data:{
        labels: d.pItensMaisVendidos.map(p=>p.nome),
        datasets:[{ data: d.pItensMaisVendidos.map(p=>p.quantidade), backgroundColor: CORES_ITENS_ANUAL }]
      },
      options:{
        plugins:{ legend:{position:'bottom', labels:{boxWidth:11, font:{size:11}}} }
      }
    });
  }

  if(_dashChartMetaFaturamento){ _dashChartMetaFaturamento.destroy(); _dashChartMetaFaturamento=null; }
  const elMetaFat = document.getElementById('chartDashMetaFaturamento');
  if(elMetaFat && d.pMetaValor!=null){
    window._flynowChartFormatters['chartDashMetaFaturamento'] = fmtLabelMoeda;
    _dashChartMetaFaturamento = new Chart(elMetaFat, {
      type:'bar',
      data:{
        labels:['Meta','Faturamento real'],
        datasets:[{
          label:'Valor',
          backgroundColor:['#98A0D0', d.pFaturamento>=d.pMetaValor ? '#3D9E6E' : '#6E74B0'],
          data:[d.pMetaValor, d.pFaturamento]
        }]
      },
      options:{
        indexAxis:'y',
        plugins:{ legend:{display:false} },
        scales:{ x:{ beginAtZero:true, ticks:{ callback:(v)=>fmtBRL(v) } } }
      }
    });
  }
}

/* ---------------------------- META / RESERVA ---------------------------- */
function abrirEditarMeta(){
  const { mes, ano } = window._filtroDashboard;
  abrirEditarMetaMes(mes, ano);
}
/**
 * Abre o editor de Meta para um mês/ano específico. `valorSugerido` (opcional)
 * pré-preenche o campo quando ainda não existe meta salva para o mês — usado
 * pelo botão "Usar sugestão como meta" da Análise FLYNOW. O valor só é
 * gravado se o usuário clicar em Salvar; nada muda sozinho.
 */
function abrirEditarMetaMes(mes, ano, valorSugerido){
  window._metaModalAlvo = { mes, ano };
  const atual = Store.getMeta(mes, ano);
  const valorInicial = atual ? atual.valor : (valorSugerido!=null ? valorSugerido : '');
  Modal.openCustom(`
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Meta de faturamento — ${NOMES_MESES[mes-1]}/${ano}</h3>
    <div class="form-grid single">
      <div class="field">
        <label>Meta de faturamento do mês</label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="dm_valor" value="${valorInicial}" placeholder="Ex: 6000"></div>
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Você decide esse valor — mesmo quando o campo já aparece preenchido com uma sugestão da Análise FLYNOW, nada é salvo até você clicar em Salvar.</span></span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarMeta()">Salvar</button>
    </div>
  `);
}
function salvarMeta(){
  const { mes, ano } = window._metaModalAlvo || window._filtroDashboard;
  const valor = numInput('dm_valor');
  Store.definirMeta(mes, ano, valor);
  window._metaModalAlvo = null;
  Modal.closeCustom();
  App.rerender();
  showToast('Meta salva.');
}

function abrirEditarReserva(){
  const { mes, ano } = window._filtroDashboard;
  const atual = Store.getReserva(mes, ano);
  Modal.openCustom(`
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Reserva do mês — ${NOMES_MESES[mes-1]}/${ano}</h3>
    <div class="form-grid single">
      <div class="field">
        <label>Quanto você quer separar do saldo deste mês</label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="dr_valor" value="${atual?atual.valor:''}" placeholder="Ex: 300"></div>
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Sempre uma decisão sua — o sistema apenas desconta esse valor do Lucro/Saldo restante do mês, nunca calcula ou sugere quanto reservar.</span></span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarReserva()">Salvar</button>
    </div>
  `);
}
function salvarReserva(){
  const { mes, ano } = window._filtroDashboard;
  const valor = numInput('dr_valor');
  Store.definirReserva(mes, ano, valor);
  Modal.closeCustom();
  App.rerender();
  showToast('Reserva salva.');
}
