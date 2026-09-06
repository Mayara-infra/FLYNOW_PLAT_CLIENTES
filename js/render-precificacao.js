/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Precificação
   ===================================================================== */
function renderPrecificacao(root){
  const state = Store.get();
  const precificacoes = obterPrecificacoesTodasFichas();

  if(state.fichas.length===0){
    root.innerHTML = `<div class="card"><div class="empty-state"><div class="ic">💰</div><h3>Nenhuma ficha técnica cadastrada</h3><p class="small-muted">Crie uma ficha técnica para ver a precificação sugerida.</p><button class="btn btn-primary" onclick="App.navigate('fichas')">Ir para Fichas Técnicas</button></div></div>`;
    return;
  }

  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Precificação por produto</h2><p>Clique em um produto para ver o detalhamento completo.</p></div>
      <table class="data-table">
        <thead><tr><th>Produto</th><th class="num">Custo total</th><th class="num">Preço atual</th><th class="num">Preço sugerido</th><th class="num">Margem</th><th class="num">Lucro</th><th></th></tr></thead>
        <tbody>
          ${precificacoes.map(({ficha, resultado})=>{
            if(resultado.erro){
              return `<tr style="cursor:pointer;" onclick="App.navigate('precificacao','${ficha.id}')">
                <td data-label="Produto"><b>${escapeHtml(ficha.nome)}</b></td>
                <td colspan="5" data-label="Situação"><span class="badge badge-erro">${escapeHtml(resultado.mensagem)}</span></td>
                <td></td>
              </tr>`;
            }
            const abaixo = resultado.comparacaoPrecoAtual && resultado.comparacaoPrecoAtual.diferencaRS>0;
            const margemPct = resultado.margemPct;
            return `
            <tr style="cursor:pointer;" onclick="App.navigate('precificacao','${ficha.id}')">
              <td data-label="Produto"><b>${escapeHtml(ficha.nome)}</b> ${abaixo?'<span class="badge badge-alerta">abaixo do sugerido</span>':''}</td>
              <td data-label="Custo total" class="num">${fmtBRL(resultado.custoTotalUnitario)}</td>
              <td data-label="Preço atual" class="num">${ficha.precoAtual?fmtBRL(ficha.precoAtual):'—'}</td>
              <td data-label="Preço sugerido" class="num"><b>${fmtBRL(resultado.preco)}</b></td>
              <td data-label="Margem" class="num">${fmtPct(margemPct)}</td>
              <td data-label="Lucro" class="num">${fmtBRL(resultado.lucroUnit)}</td>
              <td data-label="" style="text-align:right;"><button class="btn btn-secondary btn-sm">Detalhes</button></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderPrecificacaoDetalhe(root, id){
  const ficha = Store.getFicha(id);
  if(!ficha){
    root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Produto não encontrado.</span></div>`;
    return;
  }
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const custosFixosTotal = Calc.totalCustosFixos(state.custosFixos);
  const resultado = Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state.taxas, custosFixosTotal);
  // Ajuste 19, ponto 5 — indicação (provisória) de quanto do custo fixo
  // cabe a este produto, rateado pelo volume vendido mensal.
  const rateioFixo = Calc.custoFixoSugeridoPorUnidade(state.fichas, custosFixosTotal);

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('precificacao')">← Voltar para precificação</div>
    <div class="card">
      <div class="card-header">
        <div><h2>${escapeHtml(ficha.nome)}</h2><p>${escapeHtml(ficha.categoria)}</p></div>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('fichas','${ficha.id}')">📋 Editar ficha técnica</button>
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('simulador','${ficha.id}')">🎛️ Simular</button>
        </div>
      </div>

      <div class="form-grid">
        <div class="field">
          <label>Margem de lucro desejada</label>
          <div class="suffix-wrap"><input type="number" min="0" step="0.5" id="pf_margem" value="${ficha.margemDesejadaPct}" onchange="atualizarMargemFicha('${ficha.id}', this.value)"><span class="suffix">%</span></div>
          <span class="help">Percentual sobre o custo estimado deste produto (custo dos insumos + custos adicionais).</span>
        </div>
        <div class="field">
          <label>Preço de venda <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pf_precoatual" value="${ficha.precoAtual??''}" onchange="atualizarPrecoAtualFicha('${ficha.id}', this.value)"></div>
          <span class="help">É o mesmo campo "Preço de venda" da tela de Produtos — muda em um lugar, atualiza no outro.</span>
        </div>
      </div>

      ${resultado.erro ? `<div class="note-box error"><span class="icon">⚠️</span><span>${resultado.mensagem}</span></div>` : `

      <div class="sentence-box">Este produto custa aproximadamente <b>${fmtBRL(resultado.custoTotalUnitario)}</b> para ser produzido/entregue.</div>
      <div class="sentence-box">Com a margem informada, o preço sugerido é <b>${fmtBRL(resultado.preco)}</b>.</div>
      <div class="sentence-box">O lucro estimado por unidade é <b>${fmtBRL(resultado.lucroUnit)}</b>.</div>

      <div class="result-grid" style="margin-top:14px;">
        <div class="kpi-tile"><div class="lbl">Custo dos insumos</div><div class="val">${fmtBRL(resultado.custoInsumos)}</div></div>
        <div class="kpi-tile"><div class="lbl">Custos adicionais</div><div class="val">${fmtBRL(resultado.custoAdicionais)}</div></div>
        <div class="kpi-tile"><div class="lbl">Custo variável (insumos+adicionais)</div><div class="val">${fmtBRL(resultado.custoVariavelUnitario)}</div></div>
        <div class="kpi-tile"><div class="lbl">Impostos/taxas/comissões</div><div class="val">${fmtPct(resultado.percentuaisSoma)}</div><div class="sub">${fmtBRL(resultado.valorPercentuaisRS)} no preço sugerido</div></div>
        <div class="kpi-tile"><div class="lbl">Custo total por unidade</div><div class="val">${fmtBRL(resultado.custoTotalUnitario)}</div></div>
        <div class="kpi-tile highlight"><div class="lbl">Preço sugerido</div><div class="val">${fmtBRL(resultado.preco)}</div></div>
        <div class="kpi-tile"><div class="lbl">Lucro estimado</div><div class="val">${fmtBRL(resultado.lucroUnit)}</div></div>
        <div class="kpi-tile"><div class="lbl">Margem de lucro</div><div class="val">${fmtPct(resultado.margemPct)}</div><div class="sub">sobre o custo</div></div>
        <div class="kpi-tile"><div class="lbl">Margem de contribuição</div><div class="val">${fmtBRL(resultado.margemContribuicaoUnit)}</div></div>
      </div>

      ${resultado.pontoEquilibrioUnidades ? `<div class="note-box" style="margin-top:14px;"><span class="icon">ℹ️</span><span>Ponto de equilíbrio: considerando os custos fixos cadastrados, seriam necessárias aproximadamente <b>${Math.ceil(resultado.pontoEquilibrioUnidades)} unidades/mês</b> (≈ ${fmtBRL(resultado.pontoEquilibrioReceita)}) só deste produto para cobrir os custos fixos, caso ele fosse o único vendido.</span></div>` : ''}

      ${resultado.comparacaoPrecoAtual ? `
        <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Preço atual x preço sugerido</h2></div>
        <div class="result-grid">
          <div class="kpi-tile"><div class="lbl">Preço atual</div><div class="val">${fmtBRL(resultado.comparacaoPrecoAtual.precoAtual)}</div><div class="sub">margem estimada ${fmtPct(resultado.comparacaoPrecoAtual.margemAtualPct)}</div></div>
          <div class="kpi-tile"><div class="lbl">Preço sugerido</div><div class="val">${fmtBRL(resultado.preco)}</div><div class="sub">margem ${fmtPct(resultado.margemPct)}</div></div>
          <div class="kpi-tile">
            <div class="lbl">Diferença</div>
            <!-- Ajuste — pedido da usuária: a cor deste card comparava "preço
                 sugerido - preço atual" (diferencaRS), o que ficava vermelho
                 sempre que ela cobrava MAIS que o sugerido — mesmo isso sendo
                 bom pra ela (mais lucro, não menos). A cor agora reflete o que
                 realmente importa: se mantendo o preço atual o lucro estimado
                 é positivo (verde) ou ela estaria vendendo no prejuízo/abaixo
                 do custo (vermelho de verdade). O valor numérico da diferença
                 continua o mesmo, só a cor mudou de critério. -->
            <div class="val" style="color:${resultado.comparacaoPrecoAtual.lucroAtualEstimado>=0?'var(--verde-600)':'var(--erro)'};">${resultado.comparacaoPrecoAtual.diferencaRS>=0?'+':''}${fmtBRL(resultado.comparacaoPrecoAtual.diferencaRS)}</div>
            <div class="sub">${resultado.comparacaoPrecoAtual.diferencaPct>=0?'+':''}${fmtPct(resultado.comparacaoPrecoAtual.diferencaPct)} · lucro atual estimado ${fmtBRL(resultado.comparacaoPrecoAtual.lucroAtualEstimado)}</div>
          </div>
        </div>
      ` : `<div class="note-box" style="margin-top:16px;"><span class="icon">ℹ️</span><span>Informe o "Preço de venda" para comparar com o preço sugerido.</span></div>`}

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Custo fixo por produto <span class="badge badge-neutro" title="A FLYNOW ainda não validou uma metodologia oficial de rateio de custos fixos — este valor é só uma indicação, calculado à parte, e nunca altera o preço sugerido nem o Ponto de Equilíbrio acima.">⚠️ indicação provisória</span></h2></div>
      ${!rateioFixo ? `<div class="note-box info"><span class="icon">ℹ️</span><span>Para ver quanto do seu custo fixo cabe a este produto, cadastre custos fixos (em Custos Fixos) e preencha "Volume vendido por mês" em pelo menos um produto (em "Editar dados do produto").</span></div>`
        : (ficha.volumeVendidoMensal==null ? `<div class="note-box info"><span class="icon">ℹ️</span><span>Preencha "Volume vendido por mês" em "Editar dados do produto" para ver esta indicação para "${escapeHtml(ficha.nome)}" (${rateioFixo.produtosConsiderados} produto(s) já têm o volume preenchido).</span></div>`
        : `
      <div class="result-grid">
        <div class="kpi-tile"><div class="lbl">Custo fixo sugerido por unidade</div><div class="val">${fmtBRL(rateioFixo.taxaPorUnidade)}</div><div class="sub">mesmo valor para todo produto com volume informado</div></div>
        <div class="kpi-tile"><div class="lbl">Custo total por unidade (com o fixo)</div><div class="val">${fmtBRL(resultado.custoTotalUnitario + rateioFixo.taxaPorUnidade)}</div></div>
        <div class="kpi-tile ${(resultado.lucroUnit - rateioFixo.taxaPorUnidade)<0?'warn':''}"><div class="lbl">Lucro por unidade (com o fixo)</div><div class="val">${fmtBRL(resultado.lucroUnit - rateioFixo.taxaPorUnidade)}</div></div>
      </div>
      <p class="small-muted" style="margin-top:6px;">Rateio proporcional ao volume: o custo fixo total (${fmtBRL(custosFixosTotal)}) dividido pela soma do volume vendido mensal de todos os produtos com esse dado preenchido (${fmtNum(rateioFixo.somaVolumes, rateioFixo.somaVolumes%1?2:0)} unidades/mês) — cada unidade vendida, de qualquer produto, absorve a mesma fatia. Não muda o preço sugerido nem o cálculo do Ponto de Equilíbrio.</p>
      `)}

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Análise FLYNOW</h2></div>
      ${Analise.analisarFicha(ficha, resultado).map(f=>`<div class="sentence-box">${escapeHtml(f)}</div>`).join('')}
      `}
    </div>
  `;
}

function atualizarMargemFicha(id, valor){
  const v = parseFloat(valor);
  Store.updateFicha(id, { margemDesejadaPct: isNaN(v) ? 0 : v });
  App.rerender();
}
function atualizarPrecoAtualFicha(id, valor){
  const v = valor==='' ? null : parseFloat(valor);
  Store.updateFicha(id, { precoAtual: (v==null || isNaN(v)) ? null : v });
  App.rerender();
}
