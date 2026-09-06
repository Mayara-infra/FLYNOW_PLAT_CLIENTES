/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Relatórios
   ===================================================================== */
function renderRelatorios(root, fichaId){
  const state = Store.get();
  if(state.fichas.length===0){
    root.innerHTML = `<div class="card"><div class="empty-state"><div class="ic">📄</div><h3>Nenhuma ficha técnica cadastrada</h3><p class="small-muted">Crie uma ficha técnica para gerar o relatório.</p><button class="btn btn-primary" onclick="App.navigate('fichas')">Ir para Fichas Técnicas</button></div></div>`;
    return;
  }
  if(!fichaId || !Store.getFicha(fichaId)){
    root.innerHTML = `
      <div class="card">
        <div class="card-header"><h2>Escolha um produto para gerar o relatório</h2></div>
        <div class="pill-select">${state.fichas.map(f=>`<button onclick="App.navigate('relatorios','${f.id}')">${escapeHtml(f.nome)}</button>`).join('')}</div>
      </div>
      <div class="card">
        <div class="card-header"><h2>Exportação completa (Excel)</h2><p>Baixa todos os dados do sistema — insumos, fichas técnicas, custos fixos, taxas, precificação e simulações — em uma única planilha com fórmulas.</p></div>
        <button class="btn btn-primary" onclick="gerarExcelCompleto()">📊 Baixar Excel completo</button>
      </div>
    `;
    return;
  }

  const ficha = Store.getFicha(fichaId);
  const state2 = Store.get();
  const insumosPorId = Object.fromEntries(state2.insumos.map(i=>[i.id,i]));
  const custosFixosTotal = Calc.totalCustosFixos(state2.custosFixos);
  const resultado = Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state2.taxas, custosFixosTotal, state2.fichas);
  const analise = resultado.erro ? [resultado.mensagem] : Analise.analisarFicha(ficha, resultado);
  const alertasProduto = Alertas.gerar(obterPrecificacoesTodasFichas(), state2).filter(a=>a.fichaId===fichaId);

  root.innerHTML = `
    <div class="link-back no-print" onclick="App.navigate('relatorios')">← Trocar produto</div>
    <div class="toolbar-row no-print">
      <p class="small-muted" style="margin:0;">Relatório pronto para apresentar ao empresário ou compartilhar com o cliente.</p>
      <div class="actions">
        <button class="btn btn-secondary btn-sm" onclick="window.print()">🖨️ Imprimir</button>
        <button class="btn btn-secondary btn-sm" onclick="gerarExcelCompleto()">📊 Baixar Excel completo</button>
        <button class="btn btn-primary btn-sm" onclick="gerarPDFRelatorio('${fichaId}')">⬇️ Baixar PDF deste produto</button>
      </div>
    </div>

    <div id="relatorio-print" class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid var(--azul-900);padding-bottom:14px;margin-bottom:18px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <img src="${FLYNOW_LOGO_BASE64}" alt="FLYNOW Consultoria de Negócios" style="height:30px;width:auto;">
          <div>
            <div style="font-family:'Poppins',sans-serif;font-weight:700;color:var(--azul-900);font-size:14px;">FLYNOW GESTÃO</div>
            <div class="small-muted">Relatório de Precificação</div>
          </div>
        </div>
        <div class="small-muted" style="text-align:right;">${fmtData(new Date().toISOString())}</div>
      </div>

      <table class="resumo-tabela-relatorio" style="width:100%;border-collapse:collapse;margin-bottom:16px;">
        <tbody>
          <tr><td class="rl-label">Empresa</td><td class="rl-val">${escapeHtml(state2.meta.empresa)||'—'}</td></tr>
          <tr><td class="rl-label">Produto</td><td class="rl-val">${escapeHtml(ficha.nome)}</td></tr>
          <tr><td class="rl-label">Data</td><td class="rl-val">${fmtData(new Date().toISOString())}</td></tr>
          ${!resultado.erro ? `
          <tr><td class="rl-label">Custo dos insumos</td><td class="rl-val">${fmtBRL(resultado.custoInsumos)}</td></tr>
          <tr><td class="rl-label">Custos adicionais</td><td class="rl-val">${fmtBRL(resultado.custoAdicionais)}</td></tr>
          <tr><td class="rl-label">Custo total</td><td class="rl-val">${fmtBRL(resultado.custoTotalUnitario)}</td></tr>
          <tr><td class="rl-label">Preço atual</td><td class="rl-val">${ficha.precoAtual?fmtBRL(ficha.precoAtual):'não informado'}</td></tr>
          <tr><td class="rl-label">Preço sugerido</td><td class="rl-val">${fmtBRL(resultado.preco)}</td></tr>
          <tr><td class="rl-label">Margem</td><td class="rl-val">${fmtPct(ficha.margemDesejadaPct)}</td></tr>
          <tr><td class="rl-label">Lucro estimado</td><td class="rl-val">${fmtBRL(resultado.lucroUnit)}</td></tr>
          ` : `<tr><td colspan="2" class="rl-val" style="color:var(--erro);">${escapeHtml(resultado.mensagem)}</td></tr>`}
        </tbody>
      </table>

      <div style="font-weight:700;color:var(--azul-900);margin-bottom:6px;">Análise FLYNOW</div>
      ${analise.map(f=>`<div class="sentence-box">${escapeHtml(f)}</div>`).join('')}

      ${alertasProduto.length>0 ? `
        <div style="font-weight:700;color:var(--azul-900);margin:14px 0 6px;">Principais alertas</div>
        ${alertasProduto.map(a=>`<div class="alert-card nivel-${a.nivel}"><div class="alert-titulo">${a.titulo}</div><div class="alert-msg">${escapeHtml(a.mensagem)}</div></div>`).join('')}
      ` : ''}

      <div style="margin-top:20px;text-align:center;font-size:11px;color:var(--texto-fraco);border-top:1px solid var(--borda);padding-top:10px;">
        FLYNOW GESTÃO · FLYNOW Consultoria de Negócios · cálculo baseado em fórmula provisória, sujeita a validação pela metodologia oficial FLYNOW.
      </div>
    </div>
  `;
}

