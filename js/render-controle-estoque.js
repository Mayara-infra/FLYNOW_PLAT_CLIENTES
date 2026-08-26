/* =====================================================================
   FLYNOW GESTÃO — Tela: Controle de Estoque
   ---------------------------------------------------------------------
   Ajuste pós-7.2, parte 3 — aba "Controle de Estoque" da planilha da
   usuária: uma visão única (Produtos de revenda + Insumos, tudo com
   estoque controlado) mostrando quantidade atual, se está OK ou
   precisando repor, e o custo do estoque parado (quantidade x custo
   unitário), com o total geral no topo — igual à planilha dela.

   Produtos do tipo FABRICADO aparecem na lista (para você ver a
   quantidade), mas sem "custo do estoque" próprio — o custo deles já
   está contado nos insumos que os compõem; contar os dois juntos
   duplicaria o valor.
   ===================================================================== */
function renderControleEstoque(root){
  const itens = _itensComEstoqueControlado();

  if(itens.length===0){
    root.innerHTML = `<div class="empty-state"><div class="ic">📋</div><h3>Nenhum produto/insumo com estoque controlado ainda</h3><p class="small-muted">Cadastre a quantidade atual de estoque em Produtos ou Insumos para eles aparecerem aqui.</p></div>`;
    return;
  }

  const linhas = itens.map(it=>{
    const custoUnitario = it.custoUnitario;
    const custoEstoque = custoUnitario!=null ? it.estoqueQtd * custoUnitario : null;
    const minimo = it.estoqueMinimo;
    const status = minimo==null ? null : (it.estoqueQtd<=minimo ? 'repor' : 'ok');
    return { ...it, custoEstoque, status };
  });
  const totalCustoEstoque = linhas.reduce((s,l)=>s+(l.custoEstoque||0), 0);

  root.innerHTML = `
    <div class="kpi-grid" style="margin-bottom:16px;">
      <div class="kpi-tile highlight"><div class="lbl">Custo total do estoque parado</div><div class="val">${fmtBRL(totalCustoEstoque)}</div></div>
      <div class="kpi-tile"><div class="lbl">Itens controlados</div><div class="val">${linhas.length}</div></div>
      <div class="kpi-tile ${linhas.some(l=>l.status==='repor')?'warn':''}"><div class="lbl">Precisando repor</div><div class="val">${linhas.filter(l=>l.status==='repor').length}</div></div>
    </div>
    <div class="card">
      <table class="data-table">
        <thead><tr><th>Nome</th><th>Tipo</th><th>Categoria</th><th class="num">Quantidade atual</th><th>Status</th><th class="num">Custo do estoque</th></tr></thead>
        <tbody>
          ${linhas.map(l=>`
            <tr>
              <td data-label="Nome"><b>${escapeHtml(l.nome)}</b></td>
              <td data-label="Tipo">${l.tipo==='ficha'?'Produto':'Insumo'}</td>
              <td data-label="Categoria">${escapeHtml(l.categoria)||'—'}</td>
              <td data-label="Quantidade atual" class="num">${fmtNum(l.estoqueQtd, l.estoqueQtd%1?2:0)}</td>
              <td data-label="Status">${l.status==null?'<span class="small-muted">Não configurado</span>':(l.status==='repor'?'<span class="badge badge-alerta">⚠️ Precisa repor</span>':'<span class="badge badge-verde">✅ Estoque ok</span>')}</td>
              <td data-label="Custo do estoque" class="num">${l.custoEstoque!=null?fmtBRL(l.custoEstoque):'<span class="small-muted">—</span>'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}
