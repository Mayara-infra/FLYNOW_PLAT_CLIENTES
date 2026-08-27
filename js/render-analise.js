/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Análise Gerencial
   ===================================================================== */
function renderAnalise(root){
  const state = Store.get();
  const precificacoes = obterPrecificacoesTodasFichas();
  const validos = precificacoes.filter(p=>!p.resultado.erro);

  if(state.fichas.length===0){
    root.innerHTML = `<div class="card"><div class="empty-state"><div class="ic">📊</div><h3>Nenhuma ficha técnica cadastrada</h3><p class="small-muted">Cadastre produtos para ver a análise comparativa.</p><button class="btn btn-primary" onclick="App.navigate('fichas')">Ir para Fichas Técnicas</button></div></div>`;
    return;
  }

  const alertas = Alertas.gerar(precificacoes, state);
  const destaque = (arr, fn, dir)=> arr.length ? [...arr].sort((a,b)=> dir==='desc' ? fn(b)-fn(a) : fn(a)-fn(b))[0] : null;
  const maiorMargem = destaque(validos, p=>p.resultado.margemPct, 'desc');
  const menorMargem = destaque(validos, p=>p.resultado.margemPct, 'asc');
  const maiorCusto = destaque(validos, p=>p.resultado.custoTotalUnitario, 'desc');
  const maiorLucro = destaque(validos, p=>p.resultado.lucroUnit, 'desc');
  const abaixoRecomendado = validos.filter(p=>p.resultado.comparacaoPrecoAtual && p.resultado.comparacaoPrecoAtual.diferencaRS>0);

  const comVolume = validos.filter(p=>p.ficha.volumeVendidoMensal!=null);
  let oportunidades = [];
  if(comVolume.length>=2){
    const margemMedia = comVolume.reduce((s,p)=>s+p.resultado.margemPct,0)/comVolume.length;
    const volumeMedio = comVolume.reduce((s,p)=>s+p.ficha.volumeVendidoMensal,0)/comVolume.length;
    oportunidades = comVolume.filter(p=>{
      const m = p.resultado.margemPct;
      return (m>margemMedia*1.15 && p.ficha.volumeVendidoMensal<volumeMedio*0.7) || (m<margemMedia*0.85 && p.ficha.volumeVendidoMensal>volumeMedio*1.3);
    });
  }

  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Comparação entre produtos</h2></div>
      <table class="data-table">
        <thead><tr><th>Produto</th><th class="num">Custo</th><th class="num">Preço</th><th class="num">Lucro</th><th class="num">Margem</th><th class="num">Volume/mês</th></tr></thead>
        <tbody>
          ${precificacoes.map(({ficha,resultado})=>{
            if(resultado.erro) return `<tr><td data-label="Produto"><b>${escapeHtml(ficha.nome)}</b></td><td colspan="5"><span class="badge badge-erro">sem preço calculado</span></td></tr>`;
            const margemPct = resultado.margemPct;
            return `<tr onclick="App.navigate('precificacao','${ficha.id}')" style="cursor:pointer;">
              <td data-label="Produto"><b>${escapeHtml(ficha.nome)}</b>
                ${maiorMargem&&maiorMargem.ficha.id===ficha.id?'<span class="badge badge-verde">maior margem</span>':''}
                ${menorMargem&&menorMargem.ficha.id===ficha.id&&validos.length>1?'<span class="badge badge-alerta">menor margem</span>':''}
                ${maiorCusto&&maiorCusto.ficha.id===ficha.id?'<span class="badge badge-info">maior custo</span>':''}
              </td>
              <td data-label="Custo" class="num">${fmtBRL(resultado.custoTotalUnitario)}</td>
              <td data-label="Preço" class="num">${fmtBRL(resultado.preco)}</td>
              <td data-label="Lucro" class="num">${fmtBRL(resultado.lucroUnit)}</td>
              <td data-label="Margem" class="num">${fmtPct(margemPct)}</td>
              <td data-label="Volume/mês" class="num">${ficha.volumeVendidoMensal!=null?fmtNum(ficha.volumeVendidoMensal):'—'}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>

    ${oportunidades.length>0 ? `
    <div class="card">
      <div class="card-header"><h2>Oportunidades (margem x volume)</h2></div>
      ${oportunidades.map(p=>{
        const m=p.resultado.margemPct;
        return `<div class="sentence-box">"${escapeHtml(p.ficha.nome)}" — margem ${fmtPct(m)}, volume ${fmtNum(p.ficha.volumeVendidoMensal)}/mês. ${m>15?'Margem alta com volume relativamente baixo — pode ser interessante avaliar ações comerciais.':'Margem mais apertada com volume relativamente alto — vale avaliar espaço para revisão de preço ou custo.'}</div>`;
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
}
