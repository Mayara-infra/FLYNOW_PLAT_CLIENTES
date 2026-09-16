/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Análise Gerencial
   ===================================================================== */
window._buscaAnaliseProdutos = window._buscaAnaliseProdutos || '';

function renderAnalise(root){
  const state = Store.get();
  window._buscaAnaliseProdutos = '';
  const precificacoes = obterPrecificacoesTodasFichas();
  const validos = precificacoes.filter(p=>!p.resultado.erro);

  if(state.fichas.length===0){
    root.innerHTML = `<div class="card"><div class="empty-state"><div class="ic">📊</div><h3>Nenhuma ficha técnica cadastrada</h3><p class="small-muted">Cadastre produtos para ver a análise comparativa.</p><button class="btn btn-primary" onclick="App.navigate('fichas')">Ir para Fichas Técnicas</button></div></div>`;
    return;
  }

  const alertas = Alertas.gerar(precificacoes, state);
  const destaque = (arr, fn, dir)=> arr.length ? [...arr].sort((a,b)=> dir==='desc' ? fn(b)-fn(a) : fn(a)-fn(b))[0] : null;
  // Ajuste pedido pela usuária: a análise (destaques, oportunidades, tabela)
  // passa a ser feita em cima da MARGEM REAL (comparacaoPrecoAtual.margemAtualPct
  // — calculada a partir do preço de venda hoje praticado), não mais da
  // margem desejada (o alvo do cadastro). Só entram no ranking de margem os
  // produtos que já têm preço de venda atual informado.
  const comMargemReal = validos.filter(p=>p.resultado.comparacaoPrecoAtual);
  const maiorMargem = destaque(comMargemReal, p=>p.resultado.comparacaoPrecoAtual.margemAtualPct, 'desc');
  const menorMargem = destaque(comMargemReal, p=>p.resultado.comparacaoPrecoAtual.margemAtualPct, 'asc');
  const maiorCusto = destaque(validos, p=>p.resultado.custoBaseParaMargem, 'desc');
  const maiorLucro = destaque(comMargemReal, p=>p.resultado.comparacaoPrecoAtual.lucroAtualEstimado, 'desc');
  const abaixoRecomendado = validos.filter(p=>p.resultado.comparacaoPrecoAtual && p.resultado.comparacaoPrecoAtual.diferencaRS>0);

  const comVolume = comMargemReal.filter(p=>p.ficha.volumeVendidoMensal!=null);
  let oportunidades = [];
  if(comVolume.length>=2){
    const margemMedia = comVolume.reduce((s,p)=>s+p.resultado.comparacaoPrecoAtual.margemAtualPct,0)/comVolume.length;
    const volumeMedio = comVolume.reduce((s,p)=>s+p.ficha.volumeVendidoMensal,0)/comVolume.length;
    oportunidades = comVolume.filter(p=>{
      const m = p.resultado.comparacaoPrecoAtual.margemAtualPct;
      return (m>margemMedia*1.15 && p.ficha.volumeVendidoMensal<volumeMedio*0.7) || (m<margemMedia*0.85 && p.ficha.volumeVendidoMensal>volumeMedio*1.3);
    });
  }

  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Comparação entre produtos</h2><p>Custo, preço e lucro pelo preço de venda atual — margem real calculada em cima do que é hoje praticado.</p></div>
      <div class="field" style="max-width:320px;margin-bottom:12px;">
        <input type="text" id="an_busca" placeholder="🔎 Buscar produto pelo nome..." value="${escapeHtml(window._buscaAnaliseProdutos)}" oninput="mudarBuscaAnaliseProdutos(this.value)">
      </div>
      <div id="areaComparacaoProdutos"></div>
    </div>

    ${oportunidades.length>0 ? `
    <div class="card">
      <div class="card-header"><h2>Oportunidades (margem real x volume)</h2></div>
      ${oportunidades.map(p=>{
        const m=p.resultado.comparacaoPrecoAtual.margemAtualPct;
        return `<div class="sentence-box">"${escapeHtml(p.ficha.nome)}" — margem real ${fmtPct(m)}, volume ${fmtNum(p.ficha.volumeVendidoMensal)}/mês. ${m>15?'Margem alta com volume relativamente baixo — pode ser interessante avaliar ações comerciais.':'Margem mais apertada com volume relativamente alto — vale avaliar espaço para revisão de preço ou custo.'}</div>`;
      }).join('')}
    </div>` : ''}

    <div class="card">
      <div class="card-header"><h2>Análise FLYNOW</h2></div>
      ${Analise.analisarCarteira(precificacoes).map(f=>`<div class="sentence-box">${escapeHtml(f)}</div>`).join('')}
    </div>

    ${state.vendas.length>0 ? `
    <div class="card">
      <div class="card-header"><h2>Produtos mais vendidos (todo o histórico)</h2><p>Ticket médio geral: ${Calc.ticketMedio(state.vendas)!=null?fmtBRL(Calc.ticketMedio(state.vendas)):'—'}</p></div>
      <table class="data-table">
        <thead><tr><th>Produto</th><th class="num">Quantidade</th><th class="num">Faturamento</th></tr></thead>
        <tbody>
          ${Calc.itensMaisVendidos(state.vendas, state.fichas, state.servicos).slice(0,10).map(p=>`
            <tr>
              <td data-label="Produto"><b>${escapeHtml(p.nome)}</b></td>
              <td data-label="Quantidade" class="num">${fmtNum(p.quantidade, p.quantidade%1?2:0)}</td>
              <td data-label="Faturamento" class="num">${fmtBRL(p.faturamento)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>` : ''}

    <div class="card">
      <div class="card-header"><h2>Todos os alertas</h2><p>${alertas.length} alerta(s)</p></div>
      ${alertas.length===0 ? `<p class="small-muted">Nenhum alerta no momento.</p>` : alertas.map(a=>`
        <div class="alert-card nivel-${a.nivel}">
          <div class="alert-titulo">${a.titulo}</div>
          <div class="alert-msg">${escapeHtml(a.mensagem)}</div>
          ${a.fichaId ? `<button class="btn btn-secondary btn-sm" style="margin-top:8px;" onclick="App.navigate('precificacao','${a.fichaId}')">Ver produto</button>` : ''}
          ${a.custoFixoId ? `<button class="btn btn-secondary btn-sm" style="margin-top:8px;" onclick="App.navigate('custos-fixos')">Ver custos fixos</button>` : ''}
        </div>
      `).join('')}
    </div>
  `;
  renderTabelaComparacaoProdutos();
}

function mudarBuscaAnaliseProdutos(valor){
  window._buscaAnaliseProdutos = valor || '';
  renderTabelaComparacaoProdutos();
}

function renderTabelaComparacaoProdutos(){
  const area = document.getElementById('areaComparacaoProdutos');
  if(!area) return;
  const precificacoes = obterPrecificacoesTodasFichas();
  const validos = precificacoes.filter(p=>!p.resultado.erro);
  const destaque = (arr, fn, dir)=> arr.length ? [...arr].sort((a,b)=> dir==='desc' ? fn(b)-fn(a) : fn(a)-fn(b))[0] : null;
  const comMargemReal = validos.filter(p=>p.resultado.comparacaoPrecoAtual);
  const maiorMargem = destaque(comMargemReal, p=>p.resultado.comparacaoPrecoAtual.margemAtualPct, 'desc');
  const menorMargem = destaque(comMargemReal, p=>p.resultado.comparacaoPrecoAtual.margemAtualPct, 'asc');
  const maiorCusto = destaque(validos, p=>p.resultado.custoBaseParaMargem, 'desc');
  const linhas = filtrarOrdenarPorNome(precificacoes, window._buscaAnaliseProdutos, p=>p.ficha.nome);

  if(linhas.length===0){
    area.innerHTML = `<p class="small-muted">Nenhum produto encontrado para "${escapeHtml(window._buscaAnaliseProdutos)}".</p>`;
    return;
  }

  area.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Produto</th><th class="num">Custo</th><th class="num">Preço</th><th class="num">Lucro</th><th class="num">Margem real</th><th class="num">Margem desejada</th><th class="num">Volume/mês</th></tr></thead>
      <tbody>
        ${linhas.map(({ficha,resultado})=>{
          const semCusto = resultado.erro;
          const custoUnit = semCusto ? null : resultado.custoBaseParaMargem;
          const cmp = !semCusto ? resultado.comparacaoPrecoAtual : null;
          return `<tr onclick="App.navigate('precificacao','${ficha.id}')" style="cursor:pointer;">
            <td data-label="Produto"><b>${escapeHtml(ficha.nome)}</b>
              ${maiorMargem&&maiorMargem.ficha.id===ficha.id?'<span class="badge badge-verde">maior margem real</span>':''}
              ${menorMargem&&menorMargem.ficha.id===ficha.id&&comMargemReal.length>1?'<span class="badge badge-alerta">menor margem real</span>':''}
              ${maiorCusto&&maiorCusto.ficha.id===ficha.id?'<span class="badge badge-info">maior custo</span>':''}
              ${semCusto?'<span class="badge badge-erro">sem custo cadastrado</span>':''}
            </td>
            <td data-label="Custo" class="num">${custoUnit!=null?fmtBRL(custoUnit):'<span class="small-muted">—</span>'}</td>
            <td data-label="Preço" class="num">${ficha.precoAtual!=null?fmtBRL(ficha.precoAtual):'<span class="small-muted">—</span>'}</td>
            <td data-label="Lucro" class="num">${cmp?fmtBRL(cmp.lucroAtualEstimado):'<span class="small-muted">—</span>'}</td>
            <td data-label="Margem real" class="num">${cmp?fmtPct(cmp.margemAtualPct):'<span class="small-muted">—</span>'}</td>
            <td data-label="Margem desejada" class="num">${ficha.margemDesejadaPct!=null?fmtPct(ficha.margemDesejadaPct):'<span class="small-muted">—</span>'}</td>
            <td data-label="Volume/mês" class="num">${ficha.volumeVendidoMensal!=null?fmtNum(ficha.volumeVendidoMensal):'—'}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  `;
}
