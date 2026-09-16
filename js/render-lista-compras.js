/* =====================================================================
   FLYNOW GESTÃO — Tela: Lista de Compras
   ---------------------------------------------------------------------
   Ajuste pós-7.2, parte 3 — aba "Lista de Compras" da planilha da
   usuária: para cada Insumo e cada Produto de REVENDA com estoque
   máximo cadastrado, calcula quanto comprar para voltar ao máximo
   (estoque máximo − estoque atual, nunca negativo) e o valor estimado
   dessa compra (quantidade a comprar x custo unitário), com o total
   geral no topo — igual à planilha dela.

   Produtos do tipo FABRICADO não entram aqui: ninguém "compra" um
   produto fabricado pronto — o que se compra são os insumos que o
   compõem, que já aparecem na lista.

   Pedido original da usuária (ponto 5 da lista de ajustes): "puxar uma
   lista de compras de tudo que estiver abaixo do estoque máximo com as
   quantidades certas para bater com o estoque máximo" — mostramos
   TODOS os itens com estoque máximo configurado (igual à planilha dela,
   que também lista tudo), com "Comprar" = 0 para quem já está no máximo
   ou acima, para nada ficar escondido.
   ===================================================================== */
function _itensParaListaCompras(){
  const state = Store.get();
  const produtosRevenda = state.fichas
    .filter(f=>f.tipoProduto==='revenda' && f.estoqueQtd!=null && f.estoqueMaximo!=null)
    .map(f=>({ tipo:'ficha', id:f.id, nome:f.nome, categoria:f.categoria, estoqueQtd:f.estoqueQtd, estoqueMaximo:f.estoqueMaximo, custoUnitario: f.precoCompra ?? null }));
  const insumos = state.insumos
    .filter(i=>i.estoqueQtd!=null && i.estoqueMaximo!=null)
    .map(i=>({ tipo:'insumo', id:i.id, nome:i.nome, categoria:i.categoria, estoqueQtd:i.estoqueQtd, estoqueMaximo:i.estoqueMaximo, custoUnitario: Calc.custoPorUnidadeCompra(i) }));
  return [...produtosRevenda, ...insumos].sort((a,b)=>a.nome.localeCompare(b.nome));
}

window._buscaListaCompras = window._buscaListaCompras || '';

function _linhasListaCompras(){
  return _itensParaListaCompras().map(it=>{
    const comprar = Calc.quantidadeParaComprar(it) ?? 0;
    const valorCompra = it.custoUnitario!=null ? comprar * it.custoUnitario : null;
    return { ...it, comprar, valorCompra };
  });
}

function renderListaCompras(root){
  window._buscaListaCompras = '';
  const itens = _itensParaListaCompras();

  if(itens.length===0){
    root.innerHTML = `<div class="empty-state"><div class="ic">🛒</div><h3>Nenhum item com estoque máximo cadastrado ainda</h3><p class="small-muted">Cadastre o "Estoque máximo" em pelo menos um Produto de revenda ou Insumo (em Estoque → Produtos/Insumos) para a lista de compras aparecer aqui.</p></div>`;
    return;
  }

  // KPIs sempre refletem TODOS os itens, independente do texto de busca
  // (a busca só filtra as linhas mostradas na tabela abaixo).
  const linhasCompletas = _linhasListaCompras();
  const totalValorCompra = linhasCompletas.reduce((s,l)=>s+(l.valorCompra||0), 0);
  const precisamComprar = linhasCompletas.filter(l=>l.comprar>0).length;

  root.innerHTML = `
    <div class="toolbar-row">
      <div class="kpi-grid" style="margin:0;">
        <div class="kpi-tile highlight"><div class="lbl">Valor total estimado da compra</div><div class="val">${fmtBRL(totalValorCompra)}</div></div>
        <div class="kpi-tile ${precisamComprar>0?'warn':''}"><div class="lbl">Itens precisando comprar</div><div class="val">${precisamComprar}</div></div>
      </div>
      <div class="actions">
        <button class="btn btn-secondary btn-sm" onclick="gerarPDFListaCompras()">⬇️ Exportar PDF</button>
        <button class="btn btn-secondary btn-sm" onclick="gerarExcelListaCompras()">📊 Exportar Excel</button>
      </div>
    </div>
    <div class="field" style="max-width:320px;margin:12px 0;">
      <input type="text" id="lc_busca" placeholder="🔎 Buscar item pelo nome..." value="${escapeHtml(window._buscaListaCompras)}" oninput="mudarBuscaListaCompras(this.value)">
    </div>
    <div class="card" id="cardListaComprasTabela"></div>
  `;
  renderTabelaListaCompras();
}

function mudarBuscaListaCompras(valor){
  window._buscaListaCompras = valor || '';
  renderTabelaListaCompras();
}

function renderTabelaListaCompras(){
  const card = document.getElementById('cardListaComprasTabela');
  if(!card) return;
  const linhas = filtrarOrdenarPorNome(_linhasListaCompras(), window._buscaListaCompras, 'nome');
  if(linhas.length===0){
    card.innerHTML = `<p class="small-muted">Nenhum item encontrado para "${escapeHtml(window._buscaListaCompras)}".</p>`;
    return;
  }
  card.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Produto</th><th>Categoria</th><th class="num">Estoque atual</th><th class="num">Estoque máximo</th><th class="num">Comprar</th><th class="num">Valor de compra</th></tr></thead>
      <tbody>
        ${linhas.map(l=>`
          <tr>
            <td data-label="Produto"><b>${escapeHtml(l.nome)}</b></td>
            <td data-label="Categoria">${escapeHtml(l.categoria)||'—'}</td>
            <td data-label="Estoque atual" class="num">${fmtNum(l.estoqueQtd, l.estoqueQtd%1?2:0)}</td>
            <td data-label="Estoque máximo" class="num">${fmtNum(l.estoqueMaximo, l.estoqueMaximo%1?2:0)}</td>
            <td data-label="Comprar" class="num">${l.comprar>0?`<b>${fmtNum(l.comprar, l.comprar%1?2:0)}</b>`:'0'}</td>
            <td data-label="Valor de compra" class="num">${l.valorCompra!=null?fmtBRL(l.valorCompra):'<span class="small-muted">—</span>'}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}
