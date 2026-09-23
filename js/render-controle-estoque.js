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
window._buscaControleEstoque = window._buscaControleEstoque || '';
// Fase 4, parte 51 — pedido da usuária: os tamanhos de um produto (antes
// sempre visíveis, uma linha por tamanho embaixo do produto) viram uma
// "barra suspensa" — clicável, fechada por padrão, só abre quem quiser ver
// o detalhe por tamanho. Estado em memória (não precisa sobreviver a um
// F5 nem por empresa/aparelho — é só o "modo de leitura" da tabela nesta
// visita à tela), reiniciado sempre que a tela é aberta de novo, mas
// preservado durante a digitação na busca (a busca só filtra linhas, não
// remonta a tela toda).
window._controleEstoqueExpandido = {};

function _linhasControleEstoque(){
  return _itensComEstoqueControlado().map(it=>{
    const custoUnitario = it.custoUnitario;
    const custoEstoque = custoUnitario!=null ? it.estoqueQtd * custoUnitario : null;
    const minimo = it.estoqueMinimo;
    const status = minimo==null ? null : (it.estoqueQtd<=minimo ? 'repor' : 'ok');
    return { ...it, custoEstoque, status };
  });
}

function renderControleEstoque(root){
  window._buscaControleEstoque = '';
  window._controleEstoqueExpandido = {};
  const itens = _itensComEstoqueControlado();

  if(itens.length===0){
    root.innerHTML = `<div class="empty-state"><div class="ic">📋</div><h3>Nenhum produto/insumo com estoque controlado ainda</h3><p class="small-muted">Cadastre a quantidade atual de estoque em Produtos ou Insumos para eles aparecerem aqui.</p></div>`;
    return;
  }

  // KPIs sempre refletem TODOS os itens controlados, independente do texto
  // de busca (a busca só filtra as linhas mostradas na tabela abaixo).
  const linhasCompletas = _linhasControleEstoque();
  const totalCustoEstoque = linhasCompletas.reduce((s,l)=>s+(l.custoEstoque||0), 0);

  root.innerHTML = `
    <div class="kpi-grid" style="margin-bottom:16px;">
      <div class="kpi-tile highlight"><div class="lbl">Custo total do estoque parado</div><div class="val">${fmtBRL(totalCustoEstoque)}</div></div>
      <div class="kpi-tile"><div class="lbl">Itens controlados</div><div class="val">${linhasCompletas.length}</div></div>
      <div class="kpi-tile ${linhasCompletas.some(l=>l.status==='repor')?'warn':''}"><div class="lbl">Precisando repor</div><div class="val">${linhasCompletas.filter(l=>l.status==='repor').length}</div></div>
    </div>
    <div class="field" style="max-width:320px;margin-bottom:12px;">
      <input type="text" id="ce_busca" placeholder="🔎 Buscar item pelo nome..." value="${escapeHtml(window._buscaControleEstoque)}" oninput="mudarBuscaControleEstoque(this.value)">
    </div>
    <div class="card" id="cardControleEstoqueTabela"></div>
  `;
  renderTabelaControleEstoque();
}

function mudarBuscaControleEstoque(valor){
  window._buscaControleEstoque = valor || '';
  renderTabelaControleEstoque();
}

function renderTabelaControleEstoque(){
  const card = document.getElementById('cardControleEstoqueTabela');
  if(!card) return;
  const linhas = filtrarOrdenarPorNome(_linhasControleEstoque(), window._buscaControleEstoque, 'nome');
  if(linhas.length===0){
    card.innerHTML = `<p class="small-muted">Nenhum item encontrado para "${escapeHtml(window._buscaControleEstoque)}".</p>`;
    return;
  }
  card.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Nome</th><th>Tipo</th><th>Categoria</th><th class="num">Quantidade atual</th><th>Status</th><th class="num">Custo do estoque</th></tr></thead>
      <tbody>
        ${linhas.map(l=>_linhaControleEstoqueHtml(l)).join('')}
      </tbody>
    </table>
  `;
}

/**
 * Pedido da usuária: "PRECISO QUE SE O PRODUTO TIVER VARIAÇÃO DE TAMANHO,
 * O CONTROLE DE ESTOQUE FIQUE POR TAMANHO TAMBEM" — até aqui, um produto
 * com grade de tamanhos só aparecia com o total (soma de todos os
 * tamanhos), sem dar pra ver qual tamanho específico estava zerado ou
 * precisando repor. Agora, além da linha de sempre (total do produto,
 * igual antes — nenhuma mudança pra quem não usa tamanhos), um produto
 * com `temVariacao` e grade já criada ganha uma linha extra POR TAMANHO
 * logo abaixo, indentada, com a quantidade e o custo daquele tamanho
 * específico. Não existe um "mínimo/máximo" por tamanho cadastrado no
 * sistema (só no produto como um todo) — por isso a linha de tamanho não
 * tem coluna de Status "precisa repor", só um aviso "Esgotado" quando a
 * quantidade daquele tamanho está zerada, que já é a informação mais
 * acionável (saber exatamente qual tamanho comprar).
 *
 * Fase 4, parte 51 — pedido da usuária: essas linhas de tamanho (podem ser
 * bastante, ex: 33 a 44) viravam uma lista comprida sempre visível embaixo
 * de CADA produto com variação, poluindo a tabela inteira. Agora ficam
 * escondidas atrás de uma "barra suspensa" — um botão "Tamanhos ▸/▾" ao
 * lado do nome do produto — fechada por padrão; só aparecem quando alguém
 * clica pra abrir.
 */
function _linhaControleEstoqueHtml(l){
  const temTamanhos = l.tipo==='ficha' && l.temVariacao && l.variacoes && l.variacoes.length>0;
  const expandido = temTamanhos && !!window._controleEstoqueExpandido[l.id];
  const linhaPrincipal = `
    <tr>
      <td data-label="Nome">
        <b>${escapeHtml(l.nome)}</b>
        ${temTamanhos ? `<button type="button" class="ce-tamanhos-toggle" onclick="toggleControleEstoqueTamanhos('${l.id}')">Tamanhos <span class="ce-tamanhos-chevron">${expandido?'▾':'▸'}</span></button>` : ''}
      </td>
      <td data-label="Tipo">${l.tipo==='ficha'?'Produto':'Insumo'}</td>
      <td data-label="Categoria">${escapeHtml(l.categoria)||'—'}</td>
      <td data-label="Quantidade atual" class="num">${fmtNum(l.estoqueQtd, l.estoqueQtd%1?2:0)}</td>
      <td data-label="Status">${l.status==null?'<span class="small-muted">Não configurado</span>':(l.status==='repor'?'<span class="badge badge-alerta">⚠️ Precisa repor</span>':'<span class="badge badge-verde">✅ Estoque ok</span>')}</td>
      <td data-label="Custo do estoque" class="num">${l.custoEstoque!=null?fmtBRL(l.custoEstoque):'<span class="small-muted">—</span>'}</td>
    </tr>`;
  if(!temTamanhos || !expandido) return linhaPrincipal;
  const linhasTamanho = l.variacoes.slice().sort((a,b)=>(a.ordem||0)-(b.ordem||0)).map(v=>{
    const custoTamanho = l.custoUnitario!=null ? v.estoqueQtd*l.custoUnitario : null;
    return `
    <tr class="linha-tamanho-controle-estoque">
      <td data-label="Nome" class="small-muted" style="padding-left:28px;">↳ Tamanho ${escapeHtml(v.tamanho)}</td>
      <td data-label="Tipo"></td>
      <td data-label="Categoria"></td>
      <td data-label="Quantidade atual" class="num">${fmtNum(v.estoqueQtd, v.estoqueQtd%1?2:0)}</td>
      <td data-label="Status">${v.estoqueQtd<=0?'<span class="badge badge-alerta">⚠️ Esgotado</span>':''}</td>
      <td data-label="Custo do estoque" class="num">${custoTamanho!=null?fmtBRL(custoTamanho):'<span class="small-muted">—</span>'}</td>
    </tr>`;
  }).join('');
  return linhaPrincipal + linhasTamanho;
}

/** Abre/fecha a "barra suspensa" de tamanhos de um produto (Fase 4, parte
 * 51). Só re-renderiza a TABELA (não a tela toda), pra não perder o texto
 * já digitado na busca nem reiniciar o estado de outros produtos abertos. */
function toggleControleEstoqueTamanhos(fichaId){
  window._controleEstoqueExpandido[fichaId] = !window._controleEstoqueExpandido[fichaId];
  renderTabelaControleEstoque();
}
