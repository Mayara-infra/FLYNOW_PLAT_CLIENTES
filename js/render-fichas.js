/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Fichas Técnicas
   ===================================================================== */
window._filtroTipoProduto = window._filtroTipoProduto || 'todos';
// Conjunto de ids selecionados para exclusão em massa (pedido da usuária:
// "opção de excluir vários de uma vez só"). Reiniciado sempre que a tela é
// aberta de novo ou o filtro muda, para nunca excluir por engano um
// produto que ficou selecionado de uma visita anterior à tela.
window._fichasSelecionadas = window._fichasSelecionadas || new Set();
// Pedido da usuária: "Produtos e insumos, quero que fique em ordem
// alfabetica e tenha um campus para procurar o produto" — texto digitado no
// campo de busca (filtra pelo nome; vazio = mostra todos).
window._buscaProdutos = window._buscaProdutos || '';

function renderFichas(root){
  const state = Store.get();
  window._fichasSelecionadas = new Set();
  window._buscaProdutos = '';
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Cada ficha técnica é um produto ou serviço. Adicione os insumos já cadastrados e o custo é calculado automaticamente.</p>
      <div class="actions">
        <div class="field" style="margin:0;min-width:170px;">
          <select id="fi_filtroTipo" onchange="mudarFiltroTipoProduto()">
            <option value="todos" ${window._filtroTipoProduto==='todos'?'selected':''}>Todos os tipos</option>
            <option value="fabricado" ${window._filtroTipoProduto==='fabricado'?'selected':''}>Fabricado</option>
            <option value="revenda" ${window._filtroTipoProduto==='revenda'?'selected':''}>Revenda</option>
          </select>
        </div>
        <button class="btn btn-secondary" onclick="abrirImportarProdutos()">⬆️ Importar produtos</button>
        <button class="btn btn-secondary" onclick="App.navigate('combos')">🎁 Montar combos</button>
        <button class="btn btn-primary" onclick="abrirFormNovaFicha()">+ Cadastre seu produto</button>
      </div>
    </div>
    <div class="field" style="max-width:320px;margin-bottom:12px;">
      <input type="text" id="fi_busca" placeholder="🔎 Buscar produto pelo nome..." value="${escapeHtml(window._buscaProdutos)}" oninput="mudarBuscaProdutos(this.value)">
    </div>
    <div class="card" id="cardListaFichas"></div>
  `;
  renderListaFichas();
}

function mudarFiltroTipoProduto(){
  window._filtroTipoProduto = document.getElementById('fi_filtroTipo').value;
  window._fichasSelecionadas = new Set();
  renderListaFichas();
}

/** Filtra a lista pelo texto digitado (busca por nome) — pedido da usuária: "tenha um campus para procurar o produto". */
function mudarBuscaProdutos(valor){
  window._buscaProdutos = valor || '';
  renderListaFichas();
}

function renderListaFichas(){
  const state = Store.get();
  const card = document.getElementById('cardListaFichas');
  if(!card) return;
  if(state.fichas.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">📋</div><h3>Nenhuma ficha técnica ainda</h3><p class="small-muted">${state.insumos.length===0 ? 'Cadastre primeiro alguns insumos, depois monte sua ficha técnica.' : 'Crie sua primeira ficha técnica e adicione os insumos já cadastrados.'}</p><div class="actions" style="justify-content:center;"><button class="btn btn-secondary" onclick="abrirImportarProdutos()">⬆️ Importar produtos</button><button class="btn btn-primary" onclick="abrirFormNovaFicha()">+ Cadastre seu produto</button></div></div>`;
    return;
  }
  const filtro = window._filtroTipoProduto || 'todos';
  const _semAcento = (t) => (t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
  const busca = _semAcento(window._buscaProdutos);
  // Ordem alfabética pelo nome (ordenação sensível a acento/maiúscula do
  // português) + filtro por tipo + filtro pelo texto de busca.
  const fichasFiltradas = (filtro==='todos' ? state.fichas : state.fichas.filter(f=>f.tipoProduto===filtro))
    .filter(f => !busca || _semAcento(f.nome).includes(busca))
    .sort((a,b)=>a.nome.localeCompare(b.nome, 'pt-BR', {sensitivity:'base'}));
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const baixoEstoque = Calc.produtosComEstoqueBaixo(state.fichas);
  // Ajuste 19, ponto 3 — "alerta quando tiver com 15 dias próximo do
  // vencimento" (mesmo princípio já usado acima para estoque baixo).
  const vencimentoProximo = Calc.produtosComVencimentoProximo(state.fichas);
  const selecionados = window._fichasSelecionadas;
  const badgeTipoProduto = (tipo)=> tipo==='revenda'
    ? '<span class="badge badge-neutro" title="Comprado pronto, sem receita">Revenda</span>'
    : '<span class="badge badge-neutro" title="Tem receita, usa insumos">Fabricado</span>';
  card.innerHTML = `
    ${baixoEstoque.length>0 ? `<div class="note-box warn"><span class="icon">⚠️</span><span>${baixoEstoque.length} produto(s) no estoque mínimo ou abaixo dele: ${baixoEstoque.map(f=>escapeHtml(f.nome)).join(', ')}.</span></div>` : ''}
    ${vencimentoProximo.length>0 ? `<div class="note-box warn"><span class="icon">⏰</span><span>${vencimentoProximo.length} produto(s) perto do vencimento (ou já vencido): ${vencimentoProximo.map(f=>escapeHtml(f.nome)).join(', ')}.</span></div>` : ''}
    <div class="toolbar-row" id="fi_barraSelecao" style="display:${selecionados.size>0?'flex':'none'};align-items:center;justify-content:space-between;background:var(--info-bg);border-radius:10px;padding:8px 14px;margin-bottom:10px;">
      <span id="fi_contagemSelecao" class="small-muted">${selecionados.size} selecionado(s)</span>
      <div class="actions">
        <button class="btn btn-secondary btn-sm" onclick="_fi_limparSelecao()">Cancelar seleção</button>
        <button class="btn btn-ghost btn-sm" onclick="excluirFichasSelecionadas()">🗑️ Excluir selecionados</button>
      </div>
    </div>
    ${fichasFiltradas.length===0 ? `<p class="small-muted">${window._buscaProdutos ? `Nenhum produto encontrado para "${escapeHtml(window._buscaProdutos)}".` : 'Nenhum produto deste tipo encontrado.'}</p>` : `
    <div style="overflow-x:auto;">
    <table class="data-table">
      <thead><tr>
        <th style="width:36px;"><input type="checkbox" id="fi_checkTodas" onchange="_fi_toggleSelecaoTodas(this)" title="Selecionar todos"></th>
        <th>Produto</th><th>Tipo</th><th>Código</th><th>Categoria</th>
        <th class="num">Preço de custo</th><th class="num">Preço de venda</th><th class="num">Lucro</th>
        <th class="num">Estoque atual</th><th class="num">Estoque mínimo</th><th class="num">Estoque máximo</th><th>Vencimento</th>
        <th></th><th></th>
      </tr></thead>
      <tbody>
        ${fichasFiltradas.map(f=>{
          const c = Calc.calcularCustoFicha(f, insumosPorId);
          const minimo = f.estoqueMinimo ?? f.estoqueReporEm;
          const estoqueBaixo = f.estoqueQtd!=null && minimo!=null && f.estoqueQtd<=minimo;
          // c.custoVariavelUnitario já inclui o preço de compra para produtos
          // de revenda (ver Calc.calcularCustoFicha) — mesmo valor de f.precoCompra.
          const custoUnitario = c.custoVariavelUnitario;
          const lucro = Calc.lucroRevenda({precoCompra:custoUnitario, precoVenda:f.precoAtual});
          const cor = corCategoria(f.categoria);
          const diasVenc = Calc.diasParaVencer(f.dataVencimento);
          const vencPerto = diasVenc!=null && diasVenc<=15;
          return `
          <tr style="cursor:pointer;" onclick="App.navigate('fichas','${f.id}')">
            <td data-label="Selecionar" onclick="event.stopPropagation();"><input type="checkbox" class="fi-check-item" value="${f.id}" ${selecionados.has(f.id)?'checked':''} onchange="_fi_toggleSelecaoFicha('${f.id}', this.checked)"></td>
            <td data-label="Produto"><b>${escapeHtml(f.nome)}</b> ${f.avisoCustoAlterado?'<span class="badge badge-alerta">custo alterado</span>':''}${f.criadoPor?`<div class="small-muted" style="font-size:11.5px;">Cadastrado por: ${escapeHtml(Store.nomeUsuario(f.criadoPor))}</div>`:''}</td>
            <td data-label="Tipo">${badgeTipoProduto(f.tipoProduto)}</td>
            <td data-label="Código">${escapeHtml(f.codigo)||'<span class="small-muted">—</span>'}</td>
            <td data-label="Categoria"><span class="badge" style="background:${cor.bg};color:${cor.tx};">${escapeHtml(f.categoria)}</span></td>
            <td data-label="Preço de custo" class="num">${custoUnitario!=null ? fmtBRL(custoUnitario) : '<span class="small-muted">—</span>'}</td>
            <td data-label="Preço de venda" class="num">${f.precoAtual!=null ? fmtBRL(f.precoAtual) : '<span class="small-muted">—</span>'}</td>
            <td data-label="Lucro" class="num">${lucro.lucroRS==null ? '<span class="small-muted">—</span>' : `${fmtBRL(lucro.lucroRS)}${lucro.lucroPctSobreCusto!=null?` <span class="small-muted">(${fmtPct(lucro.lucroPctSobreCusto)})</span>`:''}`}</td>
            <td data-label="Estoque atual" class="num">${f.estoqueQtd!=null ? `${fmtNum(f.estoqueQtd,f.estoqueQtd%1?2:0)} ${estoqueBaixo?'<span class=\"badge badge-alerta\" title=\"No estoque mínimo ou abaixo\">baixo</span>':''}` : '<span class="small-muted">não controlado</span>'}</td>
            <td data-label="Estoque mínimo" class="num" style="background:var(--erro-bg);">${minimo!=null ? fmtNum(minimo, minimo%1?2:0) : '<span class="small-muted">—</span>'}</td>
            <td data-label="Estoque máximo" class="num" style="background:var(--ok-bg);">${f.estoqueMaximo!=null ? fmtNum(f.estoqueMaximo, f.estoqueMaximo%1?2:0) : '<span class="small-muted">—</span>'}</td>
            <td data-label="Vencimento">${f.dataVencimento ? `${fmtData(f.dataVencimento+'T00:00:00')} ${vencPerto?`<span class="badge ${diasVenc<0?'badge-erro':'badge-alerta'}" title="Alerta de vencimento">${diasVenc<0?'vencido':'perto'}</span>`:''}` : '<span class="small-muted">—</span>'}</td>
            <td data-label="" style="text-align:right;" onclick="event.stopPropagation();"><button class="btn btn-secondary btn-sm" onclick="App.navigate('fichas','${f.id}')">Abrir</button></td>
            <td data-label="" style="text-align:right;" onclick="event.stopPropagation();"><button class="btn-icon" title="Excluir" onclick="excluirFicha('${f.id}')">🗑️</button></td>
          </tr>
        `;}).join('')}
      </tbody>
    </table>
    </div>
    `}
  `;
}

/** Marca/desmarca uma ficha para exclusão em massa. */
function _fi_toggleSelecaoFicha(id, checked){
  if(checked) window._fichasSelecionadas.add(id); else window._fichasSelecionadas.delete(id);
  if(!checked){ const checkTodas = document.getElementById('fi_checkTodas'); if(checkTodas) checkTodas.checked = false; }
  _fi_atualizarBarraSelecao();
}

/** Marca/desmarca todas as fichas atualmente visíveis (respeitando o filtro de tipo aplicado). */
function _fi_toggleSelecaoTodas(checkboxTodas){
  const marcado = checkboxTodas.checked;
  document.querySelectorAll('.fi-check-item').forEach(el=>{
    el.checked = marcado;
    if(marcado) window._fichasSelecionadas.add(el.value); else window._fichasSelecionadas.delete(el.value);
  });
  _fi_atualizarBarraSelecao();
}

function _fi_limparSelecao(){
  window._fichasSelecionadas.clear();
  document.querySelectorAll('.fi-check-item').forEach(el=>{ el.checked = false; });
  const checkTodas = document.getElementById('fi_checkTodas');
  if(checkTodas) checkTodas.checked = false;
  _fi_atualizarBarraSelecao();
}

function _fi_atualizarBarraSelecao(){
  const n = window._fichasSelecionadas.size;
  const barra = document.getElementById('fi_barraSelecao');
  if(barra) barra.style.display = n>0 ? 'flex' : 'none';
  const contagem = document.getElementById('fi_contagemSelecao');
  if(contagem) contagem.textContent = `${n} selecionado(s)`;
}

/**
 * Exclui de uma vez todas as fichas marcadas (pedido da usuária: "opção de
 * excluir vários de uma vez só"). Mesma regra de segurança do excluirFicha
 * individual: um produto já vendido não pode ser excluído (a exclusão em
 * massa nunca ignora essa regra) — os que forem bloqueados são listados
 * no aviso final, e os demais são excluídos normalmente.
 */
function excluirFichasSelecionadas(){
  const ids = Array.from(window._fichasSelecionadas);
  if(ids.length===0) return;
  const nomes = ids.map(id=>{ const f=Store.getFicha(id); return f?f.nome:id; });
  const resumoNomes = nomes.slice(0,5).join(', ') + (nomes.length>5?` e mais ${nomes.length-5}`:'');
  if(!confirmar(`Excluir ${ids.length} produto(s) selecionado(s)? ${resumoNomes}. Esta ação não pode ser desfeita.`)) return;
  let excluidos = 0;
  const bloqueados = [];
  ids.forEach(id=>{
    const ficha = Store.getFicha(id);
    const r = Store.removeFicha(id);
    if(r && r.erro) bloqueados.push(ficha ? ficha.nome : id);
    else excluidos++;
  });
  window._fichasSelecionadas.clear();
  let msg = excluidos>0 ? `${excluidos} produto(s) excluído(s).` : '';
  if(bloqueados.length>0){
    msg += `${msg?' ':''}${bloqueados.length} não puderam ser excluídos porque já foram vendidos: ${bloqueados.slice(0,5).join(', ')}${bloqueados.length>5?` e mais ${bloqueados.length-5}`:''}.`;
  }
  showToast(msg || 'Nenhum produto foi excluído.', bloqueados.length>0 ? 'erro' : undefined);
  App.rerender();
}

/**
 * Ajuste pós-7.3 — "a categoria do produto na hora do cadastro seja uma
 * lista suspensa de acordo com os cadastros (que precisa adicionar
 * também)": a Categoria deixou de ser texto livre e passou a ser um
 * select alimentado por state.categoriasProduto (cadastradas na tela de
 * Categorias). Se o produto já tinha uma categoria (edição) que não bate
 * com nenhuma cadastrada, ela ainda aparece como opção — para nunca
 * trocar silenciosamente a categoria de um produto já existente.
 */
function _opcoesCategoriaProdutoHtml(valorAtual){
  const state = Store.get();
  const categorias = state.categoriasProduto;
  const valorNaoCadastrado = valorAtual && !categorias.some(c=>c.nome===valorAtual);
  return `
    ${categorias.map(c=>`<option value="${escapeHtml(c.nome)}" ${valorAtual===c.nome?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
    ${valorNaoCadastrado ? `<option value="${escapeHtml(valorAtual)}" selected>${escapeHtml(valorAtual)} (não cadastrada)</option>` : ''}
  `;
}

function abrirFormNovaFicha(){
  const state = Store.get();
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Cadastre seu produto</h3>
    <div class="form-grid single">
      <div class="field">
        <label>Nome do produto ou serviço <span class="req">*</span></label>
        <input type="text" id="nf_nome" placeholder="Ex: Salgado de frango">
        <span class="error-msg">Informe o nome do produto.</span>
      </div>
      <div class="field">
        <label>Categoria</label>
        ${state.categoriasProduto.length===0 ? `<div class="note-box info" style="margin-bottom:8px;"><span class="icon">ℹ️</span><span>Você ainda não tem categorias de produto cadastradas. <a href="#" onclick="Modal.closeCustom();App.navigate('categorias');return false;">Cadastre em Categorias</a> antes, ou deixe como "Outros" por enquanto.</span></div>` : ''}
        <select id="nf_categoria">
          ${_opcoesCategoriaProdutoHtml(state.categoriasProduto.length? state.categoriasProduto[0].nome : 'Outros')}
          ${(state.categoriasProduto.length>0 && !state.categoriasProduto.some(c=>c.nome==='Outros')) ? '<option value="Outros">Outros</option>' : ''}
        </select>
      </div>
      <div class="field">
        <label>Unidade de venda</label>
        <input type="text" id="nf_unidade" placeholder="Ex: 1 unidade" value="1 unidade">
        <span class="help">Como este produto é vendido (ex: "1 unidade", "300g", "porção") — não confundir com a unidade de compra dos insumos, usada só no cálculo do custo.</span>
      </div>
      <div class="field">
        <label>Tipo de produto</label>
        <select id="nf_tipoProduto" onchange="_nfToggleCamposRevenda()">
          <option value="fabricado">Fabricado (tem receita, usa insumos)</option>
          <option value="revenda">Revenda (comprado pronto, sem receita)</option>
        </select>
        <span class="help">Pode mudar depois em "Editar dados do produto".</span>
      </div>
    </div>
    <div class="form-grid" id="nf_camposRevenda" style="display:none;">
      <div class="field">
        <label>Preço de compra</label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="nf_precoCompra" placeholder="0,00"></div>
      </div>
      <div class="field">
        <label>Preço de venda</label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="nf_precoVenda" placeholder="0,00"></div>
        <span class="help">O lucro (venda − compra) é calculado automaticamente.</span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" id="nf_btnCriar" onclick="salvarNovaFicha()">Criar e adicionar insumos</button>
    </div>
  `;
  Modal.openCustom(html);
}
/** Mostra os campos de preço de compra/venda só quando o tipo é "revenda" — produto fabricado tem custo vindo da ficha técnica, não de um preço de compra.
 * Também troca o texto do botão principal: revenda não tem insumos para
 * adicionar depois (pedido da análise de UX: o botão "Criar e adicionar
 * insumos" confundia quem estava cadastrando um produto de revenda). */
function _nfToggleCamposRevenda(){
  const tipo = document.getElementById('nf_tipoProduto').value;
  const box = document.getElementById('nf_camposRevenda');
  if(box) box.style.display = tipo==='revenda' ? '' : 'none';
  const btn = document.getElementById('nf_btnCriar');
  if(btn) btn.textContent = tipo==='revenda' ? 'Criar produto' : 'Criar e adicionar insumos';
}
function salvarNovaFicha(){
  const nome = txtInput('nf_nome');
  if(!nome){ setErro('nf_nome', true); showToast('Informe o nome do produto.', 'erro'); return; }
  const tipoProduto = document.getElementById('nf_tipoProduto').value;
  const ficha = Store.addFicha({
    nome, categoria: txtInput('nf_categoria')||'Outros', unidadeVenda: txtInput('nf_unidade')||'1 unidade',
    tipoProduto,
    precoCompra: tipoProduto==='revenda' ? (numInput('nf_precoCompra') || null) : null,
    precoAtual: tipoProduto==='revenda' ? (numInput('nf_precoVenda') || null) : null
  });
  Modal.closeCustom();
  App.navigate('fichas', ficha.id);
}

function excluirFicha(id){
  const ficha = Store.getFicha(id);
  if(!ficha) return;
  if(!confirmar(`Excluir a ficha técnica "${ficha.nome}"? Esta ação não pode ser desfeita.`)) return;
  const r = Store.removeFicha(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Ficha técnica excluída.');
  App.rerender();
}

/* ---------------------------- DETALHE DA FICHA ---------------------------- */
function renderFichaDetalhe(root, id){
  const ficha = Store.getFicha(id);
  if(!ficha){
    root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Ficha técnica não encontrada.</span></div><button class="btn btn-secondary" onclick="App.navigate('fichas')">Voltar</button>`;
    return;
  }
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const custo = Calc.calcularCustoFicha(ficha, insumosPorId);
  // Catálogo Online (piloto VK Shoes) — fichas antigas (ou fixtures de teste
  // montadas direto em Store._state, sem passar por addFicha/_carregarDoSupabase)
  // podem não ter esses 2 arrays ainda; nunca quebra a tela por isso.
  const variacoesFicha = ficha.variacoes || [];
  const fotosFicha = ficha.fotos || [];

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('fichas')">← Voltar para fichas técnicas</div>
    <div class="card">
      <div class="card-header">
        <div>
          <h2 style="display:flex;align-items:center;gap:8px;">${escapeHtml(ficha.nome)} <button class="btn-icon" title="Editar dados do produto" onclick="abrirEditarFicha('${ficha.id}')">✏️</button> ${ficha.tipoProduto==='revenda' ? '<span class="badge badge-neutro">Revenda</span>' : '<span class="badge badge-neutro">Fabricado</span>'}</h2>
          <p>${escapeHtml(ficha.categoria)} · unidade de venda: ${escapeHtml(ficha.unidadeVenda)}${ficha.codigo?` · código: ${escapeHtml(ficha.codigo)}`:''}${ficha.fornecedor?` · fornecedor: ${escapeHtml(ficha.fornecedor)}`:''}</p>
        </div>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('precificacao','${ficha.id}')">💰 Precificação</button>
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('simulador','${ficha.id}')">🎛️ Simular</button>
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('relatorios','${ficha.id}')">📄 Relatório</button>
        </div>
      </div>

      ${ficha.avisoCustoAlterado ? `
        <div class="note-box warn">
          <span class="icon">⚠️</span>
          <span>O custo deste produto mudou devido à alteração no preço de um ou mais insumos. <button class="btn btn-secondary btn-sm" style="margin-left:8px;" onclick="Store.confirmarRevisaoCusto('${ficha.id}');App.rerender();">Marcar como revisado</button></span>
        </div>` : ''}

      ${ficha.tipoProduto==='revenda' ? (()=>{
        const lucro = Calc.lucroRevenda({precoCompra: ficha.precoCompra, precoVenda: ficha.precoAtual});
        return `
      <div class="card-header" style="margin-top:6px;"><h2 style="font-size:15px;">Compra e venda</h2></div>
      <div class="result-grid">
        <div class="kpi-tile"><div class="lbl">Preço de compra</div><div class="val">${ficha.precoCompra!=null?fmtBRL(ficha.precoCompra):'—'}</div></div>
        <div class="kpi-tile"><div class="lbl">Preço de venda</div><div class="val">${ficha.precoAtual!=null?fmtBRL(ficha.precoAtual):'—'}</div></div>
        <div class="kpi-tile highlight"><div class="lbl">Lucro (automático)</div><div class="val">${lucro.lucroRS!=null?fmtBRL(lucro.lucroRS):'—'}</div>${lucro.lucroPctSobreCusto!=null?`<div class="sub">${fmtPct(lucro.lucroPctSobreCusto)} sobre o custo</div>`:''}</div>
      </div>
      ${(ficha.precoCompra==null || ficha.precoAtual==null) ? `<p class="small-muted" style="margin-top:6px;">Preencha preço de compra e de venda em "Editar dados do produto" para ver o lucro calculado.</p>` : ''}
      `;})() : ''}

      ${ficha.tipoProduto==='revenda' ? `
      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Insumos deste produto</h2></div>
      <div class="note-box info"><span class="icon">ℹ️</span><span>Produtos de revenda não usam insumos — já são comprados prontos (o custo de compra está em "Compra e venda", acima). Se este produto na verdade for fabricado com receita, mude o tipo em "Editar dados do produto".</span></div>
      ` : `
      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Insumos deste produto</h2><div class="actions"><button class="btn btn-primary btn-sm" onclick="abrirAdicionarInsumoFicha('${ficha.id}')">+ Adicionar insumo</button></div></div>
      ${ficha.itens.length===0 ? `<p class="small-muted">Nenhum insumo adicionado ainda.</p>` : `
        <div class="item-row header"><div>Insumo</div><div>Quantidade</div><div class="num">Custo</div><div></div><div></div></div>
        ${custo.itens.map(({item, insumo, custo:c, erro, compativel})=>`
          <div class="item-row">
            <div>${insumo?escapeHtml(insumo.nome):'<span style="color:var(--erro)">Insumo removido</span>'}</div>
            <div>${fmtNum(item.qtdUtilizada,3)} ${item.unidadeUso}</div>
            <div class="num">${erro?'—':fmtBRL(c)}</div>
            <div>${!compativel?'<span class="badge badge-alerta" title="Unidades incompatíveis, verifique">⚠ unidade</span>':''}</div>
            <div style="text-align:right;"><button class="btn-icon" onclick="removerItemFicha('${ficha.id}','${item.id}')">🗑️</button></div>
          </div>
        `).join('')}
      `}
      `}

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Custos adicionais do produto</h2></div>
      ${ficha.tipoProduto==='revenda' ? `<p class="small-muted" style="margin-top:-4px;margin-bottom:10px;">Produto de revenda: só taxas específicas e outros custos eventuais (o custo de compra já está em "Compra e venda").</p>` : ''}
      <div class="form-grid cols-3">
        ${(ficha.tipoProduto==='revenda' ? ['taxas','outros'] : ['embalagem','frete','taxas','outros']).map(campo=>`
          <div class="field">
            <label>${{embalagem:'Embalagem',frete:'Frete',taxas:'Taxas específicas deste produto',outros:'Outros'}[campo]}</label>
            <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" value="${ficha.custosAdicionais[campo]||0}" onchange="atualizarCustoAdicional('${ficha.id}','${campo}',this.value)"></div>
            ${campo==='taxas' ? `<span class="help">Valor em R$ só deste produto (ex: uma taxa extra de um marketplace). Diferente das taxas em % aplicadas a todos os produtos, cadastradas em "Taxas e Despesas".</span>` : ''}
          </div>
        `).join('')}
      </div>

      <div class="result-grid" style="margin-top:16px;">
        <div class="kpi-tile"><div class="lbl">Custo dos insumos</div><div class="val">${fmtBRL(custo.custoInsumos)}</div></div>
        <div class="kpi-tile"><div class="lbl">Custos adicionais</div><div class="val">${fmtBRL(custo.custoAdicionais)}</div></div>
        <div class="kpi-tile highlight"><div class="lbl">Custo total (variável) por unidade</div><div class="val">${fmtBRL(custo.custoVariavelUnitario)}</div></div>
      </div>

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Estoque</h2></div>
      ${ficha.estoqueQtd==null ? `
        <p class="small-muted">Estoque não controlado para este produto. Você pode ativar em "Editar dados do produto".</p>
      ` : (()=>{
        const minimo = ficha.estoqueMinimo ?? ficha.estoqueReporEm;
        const baixo = minimo!=null && ficha.estoqueQtd<=minimo;
        const comprar = Calc.quantidadeParaComprar(ficha);
        return `
        <div class="result-grid">
          <div class="kpi-tile ${baixo?'warn':''}"><div class="lbl">Estoque atual</div><div class="val">${fmtNum(ficha.estoqueQtd, ficha.estoqueQtd%1?2:0)}</div></div>
          <div class="kpi-tile"><div class="lbl">Estoque mínimo</div><div class="val">${minimo!=null?fmtNum(minimo, minimo%1?2:0):'—'}</div></div>
          <div class="kpi-tile"><div class="lbl">Estoque máximo</div><div class="val">${ficha.estoqueMaximo!=null?fmtNum(ficha.estoqueMaximo, ficha.estoqueMaximo%1?2:0):'—'}</div></div>
        </div>
        ${baixo ? `<div class="note-box warn" style="margin-top:8px;"><span class="icon">⚠️</span><span>Estoque no mínimo ou abaixo dele${comprar!=null?` — sugestão: comprar ${fmtNum(comprar, comprar%1?2:0)} para chegar ao máximo`:''}.</span></div>` : ''}
        <p class="small-muted" style="margin-top:6px;">O estoque é descontado automaticamente a cada venda deste produto, e devolvido se a venda for excluída.</p>
      `;})()}
      ${(()=>{
        const diasVenc = Calc.diasParaVencer(ficha.dataVencimento);
        if(diasVenc==null) return '';
        const vencPerto = diasVenc<=15;
        return `<div class="note-box ${vencPerto?'warn':''}" style="margin-top:8px;"><span class="icon">${vencPerto?'⏰':'ℹ️'}</span><span>Vencimento cadastrado: ${fmtData(ficha.dataVencimento+'T00:00:00')}${vencPerto?` — ${diasVenc<0?`vencido há ${Math.abs(diasVenc)} dia(s)`:(diasVenc===0?'vence hoje':`vence em ${diasVenc} dia(s)`)}`:''}.</span></div>`;
      })()}

      ${ficha.temVariacao ? `
      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Estoque por tamanho</h2></div>
      <p class="small-muted" style="margin-top:-4px;">Catálogo Online (piloto VK Shoes) — o "Estoque atual" acima é sempre a soma dos tamanhos aqui embaixo, e é ele que alimenta a vitrine (disponível/esgotado por tamanho).</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px;">
        ${variacoesFicha.slice().sort((a,b)=>a.tamanho-b.tamanho).map(v=>`
          <div class="field" style="margin:0;">
            <label style="font-size:12px;">Tam. ${v.tamanho}</label>
            <input type="number" min="0" step="1" value="${v.estoqueQtd}" onchange="salvarEstoqueVariacao('${ficha.id}',${v.tamanho},this.value)">
          </div>
        `).join('')}
      </div>
      ` : ''}

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Fotos do produto</h2></div>
      <p class="small-muted" style="margin-top:-4px;">Catálogo Online (piloto VK Shoes) — fotos usadas na vitrine pública. A primeira foto adicionada vira a capa automaticamente; escolha outra a qualquer momento.</p>
      ${fotosFicha.length===0 ? `<p class="small-muted">Nenhuma foto adicionada ainda.</p>` : `
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        ${fotosFicha.slice().sort((a,b)=>a.ordem-b.ordem).map(f=>`
          <div style="position:relative;width:90px;height:90px;">
            <img src="${escapeHtml(f.url)}" alt="Foto do produto" style="width:90px;height:90px;object-fit:cover;border-radius:8px;border:2px solid ${f.capa?'var(--acao, #4E9BF0)':'transparent'};">
            ${f.capa
              ? `<span class="badge badge-verde" style="position:absolute;top:2px;left:2px;font-size:10px;padding:1px 5px;">Capa</span>`
              : `<button class="btn-icon" title="Definir como capa" style="position:absolute;top:2px;left:2px;background:#fff;border-radius:6px;" onclick="Store.definirFotoCapa('${ficha.id}','${f.id}');App.rerender();">⭐</button>`}
            <button class="btn-icon" title="Remover foto" style="position:absolute;top:2px;right:2px;background:#fff;border-radius:6px;" onclick="removerFotoProduto('${ficha.id}','${f.id}')">🗑️</button>
          </div>
        `).join('')}
      </div>
      `}
      <div class="field" style="max-width:320px;">
        <input type="file" id="fi_uploadFoto_${ficha.id}" accept="image/*" onchange="subirFotoProduto('${ficha.id}')">
        <span class="help">JPG ou PNG. Requer o bucket "produtos-fotos" configurado no Supabase (ver sql/025).</span>
      </div>

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Catálogo online</h2></div>
      <p class="small-muted" style="margin-top:-4px;">Catálogo Online (piloto VK Shoes) — controla se este produto aparece na vitrine pública (a vitrine em si ainda não existe nesta etapa; isto já deixa o cadastro pronto para quando ela for construída).</p>
      <div class="field">
        <label><input type="checkbox" ${ficha.visivelCatalogo?'checked':''} onchange="Store.updateFicha('${ficha.id}',{visivelCatalogo:this.checked});App.rerender();showToast('Salvo.');"> Mostrar este produto no catálogo online</label>
      </div>
      <div class="field">
        <label>Descrição para o catálogo <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <textarea id="fi_descCatalogo_${ficha.id}" rows="3" placeholder="Texto que o cliente final vê na vitrine..." onchange="Store.updateFicha('${ficha.id}',{descricaoCatalogo:this.value});showToast('Salvo.');">${escapeHtml(ficha.descricaoCatalogo||'')}</textarea>
        <span class="help">Pode ser diferente de qualquer descrição interna — este texto é voltado para o cliente final.</span>
      </div>

      <hr class="divider">
      <div class="actions" style="flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" onclick="abrirTransformarEmPreparado('${ficha.id}')">🔁 Transformar em insumo preparado</button>
        <button class="btn btn-ghost" onclick="excluirFicha('${ficha.id}')">Excluir esta ficha técnica</button>
      </div>
    </div>
  `;
}

/** Catálogo Online (piloto VK Shoes) — salva o estoque de um tamanho específico (33 a 44) e atualiza a tela. */
function salvarEstoqueVariacao(fichaId, tamanho, valor){
  const qtd = valor==='' ? 0 : parseFloat(valor);
  const r = Store.updateEstoqueVariacao(fichaId, tamanho, qtd<0?0:qtd);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('fichas', fichaId);
}

/** Catálogo Online (piloto VK Shoes) — envia a foto escolhida para o Storage (bucket "produtos-fotos") e registra no produto. */
async function subirFotoProduto(fichaId){
  const input = document.getElementById('fi_uploadFoto_'+fichaId);
  const file = input && input.files && input.files[0];
  if(!file) return;
  const r = await Store.uploadFotoProduto(fichaId, file);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('fichas', fichaId);
  showToast('Foto adicionada.');
}

/** Catálogo Online (piloto VK Shoes) — remove uma foto do produto (do cadastro e do Storage). */
function removerFotoProduto(fichaId, fotoId){
  if(!confirmar('Remover esta foto do produto?')) return;
  const r = Store.removeFotoProduto(fichaId, fotoId);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  App.navigate('fichas', fichaId);
}

/**
 * Modal de confirmação para transformar uma ficha técnica (produto) num
 * insumo PREPARADO — caso de um item que na verdade é um preparo interno
 * (ex: "Massa pronta de salgado") cadastrado por engano como se fosse um
 * produto vendável. Só pede o rendimento (o que uma ficha técnica não tem);
 * a receita (insumos e quantidades) é copiada automaticamente.
 */
function abrirTransformarEmPreparado(fichaId){
  const ficha = Store.getFicha(fichaId);
  if(!ficha) return;
  const custosAdicionaisSoma = Object.values(ficha.custosAdicionais||{}).reduce((s,v)=>s+(Number(v)||0),0);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Transformar "${escapeHtml(ficha.nome)}" em insumo preparado</h3>
    <p class="small-muted">Use isto quando este "produto" na verdade é um preparo interno feito para render várias porções ou ser usado como ingrediente de outras receitas (ex: uma massa, um molho, uma carne desfiada) — não algo vendido direto ao cliente. A receita atual (${ficha.itens.length} insumo(s)) é copiada automaticamente; só falta informar o rendimento total.</p>
    ${ficha.itens.length===0 ? `<div class="note-box warn"><span class="icon">⚠️</span><span>Esta ficha não tem nenhum insumo cadastrado ainda — o preparo será criado vazio, você pode adicionar os ingredientes depois.</span></div>` : ''}
    ${custosAdicionaisSoma>0 ? `<div class="note-box warn"><span class="icon">⚠️</span><span>Esta ficha tem ${fmtBRL(custosAdicionaisSoma)} em custos adicionais (embalagem/frete/taxas/outros) — um insumo preparado não tem esse conceito, então esse valor NÃO será levado para o novo insumo. Anote se precisar considerá-lo em outro lugar.</span></div>` : ''}
    <div class="form-grid">
      <div class="field">
        <label>Rendimento total da receita <span class="req">*</span></label>
        <input type="number" min="0" step="0.001" id="tp_qtdRendimento" placeholder="Ex: 8">
        <span class="error-msg">Informe quanto a receita rende.</span>
      </div>
      <div class="field">
        <label>Unidade do rendimento</label>
        <select id="tp_unidadeRendimento">${Calc.UNIDADES_DISPONIVEIS.map(u=>`<option value="${u.valor}">${u.label}</option>`).join('')}</select>
        <span class="help">Ex: "rende 8 unidades" (porções) ou "rende 1.600 g" (peso) — escolha o que fizer mais sentido para este preparo.</span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="confirmarTransformarEmPreparado('${fichaId}')">Transformar</button>
    </div>
  `;
  Modal.openCustom(html);
}

function confirmarTransformarEmPreparado(fichaId){
  const qtdRendimento = numInput('tp_qtdRendimento');
  if(qtdRendimento<=0){
    setErro('tp_qtdRendimento', true);
    showToast('Informe quanto a receita rende.', 'erro');
    return;
  }
  const unidadeRendimento = document.getElementById('tp_unidadeRendimento').value;
  const r = Store.converterFichaEmInsumoPreparado(fichaId, { qtdRendimento, unidadeRendimento });
  if(r.erro){ showToast(r.erro, 'erro'); return; }
  Modal.closeCustom();
  App.navigate('insumos');
  if(r.custosAdicionaisIgnorados>0){
    showToast(`Transformado em insumo preparado. Atenção: ${fmtBRL(r.custosAdicionaisIgnorados)} de custos adicionais NÃO foram levados (insumo preparado não tem esse conceito).`, 'erro');
  } else {
    showToast('Produto transformado em insumo preparado com sucesso.');
  }
}

function abrirEditarFicha(id){
  const ficha = Store.getFicha(id);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Editar produto</h3>
    <div class="form-grid single">
      <div class="field"><label>Nome do produto ou serviço <span class="req">*</span></label><input type="text" id="ef_nome" value="${escapeHtml(ficha.nome)}"></div>
      <div class="field">
        <label>Categoria</label>
        <select id="ef_categoria">${_opcoesCategoriaProdutoHtml(ficha.categoria)}</select>
      </div>
      <div class="field">
        <label>Unidade de venda</label>
        <input type="text" id="ef_unidade" value="${escapeHtml(ficha.unidadeVenda)}">
        <span class="help">Como este produto é vendido (ex: "1 unidade", "300g", "porção") — não confundir com a unidade de compra dos insumos, usada só no cálculo do custo.</span>
      </div>
      <div class="field">
        <label>Volume vendido por mês <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="number" min="0" step="1" id="ef_volume" value="${ficha.volumeVendidoMensal??''}" placeholder="Ex: 120">
        <span class="help">Usado na Análise Gerencial para identificar oportunidades (margem alta + baixo volume, por exemplo).</span>
      </div>
      <div class="field"><label>Código <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><input type="text" id="ef_codigo" value="${escapeHtml(ficha.codigo||'')}" placeholder="Ex: SKU-001"></div>
      <div class="field"><label>Fornecedor <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><input type="text" id="ef_fornecedor" value="${escapeHtml(ficha.fornecedor||'')}"></div>
      <div class="field">
        <label>Tipo de produto</label>
        <select id="ef_tipoProduto" onchange="_efToggleCamposRevenda()">
          <option value="fabricado" ${ficha.tipoProduto!=='revenda'?'selected':''}>Fabricado (tem receita, usa insumos)</option>
          <option value="revenda" ${ficha.tipoProduto==='revenda'?'selected':''}>Revenda (comprado pronto, sem receita)</option>
        </select>
      </div>
      <div class="field">
        <label style="display:flex;align-items:center;gap:8px;font-weight:400;">
          <input type="checkbox" id="ef_temVariacao" ${ficha.temVariacao?'checked':''} onchange="_efToggleCamposVariacao()">
          Tem variação de tamanho (calçado)?
        </label>
        <span class="help">Marque para produtos como calçados, com estoque separado por tamanho (33 a 44). O estoque total passa a ser calculado automaticamente pela soma dos tamanhos, editada na tela do produto.</span>
      </div>
    </div>
    <div class="form-grid" id="ef_camposRevenda" style="${ficha.tipoProduto==='revenda'?'':'display:none;'}">
      <div class="field">
        <label>Preço de compra</label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="ef_precoCompra" value="${ficha.precoCompra??''}" placeholder="0,00"></div>
      </div>
      <div class="field">
        <label>Preço de venda</label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="ef_precoVenda" value="${ficha.precoAtual??''}" placeholder="0,00"></div>
        <span class="help">O lucro (venda − compra) é calculado automaticamente.</span>
      </div>
    </div>
    <div class="form-grid">
      <div class="field" id="ef_campoEstoqueManual" style="${ficha.temVariacao?'display:none;':''}">
        <label>Estoque atual <span style="font-weight:400;color:var(--texto-fraco)">(opcional — deixe vazio para não controlar estoque)</span></label>
        <input type="number" step="0.01" id="ef_estoque" value="${ficha.estoqueQtd??''}" placeholder="Ex: 20">
      </div>
      <div class="field" id="ef_avisoEstoqueVariacao" style="${ficha.temVariacao?'':'display:none;'}">
        <label>Estoque atual</label>
        <span class="help">Este produto tem variação de tamanho — o estoque é a soma dos tamanhos, editada na tela do produto (seção "Estoque por tamanho") depois de salvar.</span>
      </div>
      <div class="field">
        <label>Estoque mínimo <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="number" min="0" step="0.01" id="ef_estoqueMinimo" value="${(ficha.estoqueMinimo??ficha.estoqueReporEm)??''}" placeholder="Ex: 5">
        <span class="help">Quando o estoque chegar nesse valor (ou abaixo), um alerta aparece na tela de Produtos e no Dashboard.</span>
      </div>
      <div class="field">
        <label>Estoque máximo <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="number" min="0" step="0.01" id="ef_estoqueMaximo" value="${ficha.estoqueMaximo??''}" placeholder="Ex: 50">
        <span class="help">Usado para calcular quanto comprar quando o estoque estiver baixo.</span>
      </div>
      <div class="field">
        <label>Data de vencimento <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="date" id="ef_dataVencimento" value="${ficha.dataVencimento||''}">
        <span class="help">Avisa quando faltar 15 dias ou menos. Sem controle de lote: também dá pra atualizar registrando uma entrada em Movimentações.</span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarEdicaoFicha('${id}')">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
/** Mostra os campos de preço de compra/venda só quando o tipo é "revenda" — mesma lógica do form de criação. */
function _efToggleCamposRevenda(){
  const tipo = document.getElementById('ef_tipoProduto').value;
  const box = document.getElementById('ef_camposRevenda');
  if(box) box.style.display = tipo==='revenda' ? '' : 'none';
}
/** Catálogo Online (piloto VK Shoes): alterna entre o campo manual de "Estoque atual" e o
 * aviso de que o estoque passa a ser controlado por tamanho — ver sql/025. */
function _efToggleCamposVariacao(){
  const temVariacao = document.getElementById('ef_temVariacao').checked;
  const campoManual = document.getElementById('ef_campoEstoqueManual');
  const aviso = document.getElementById('ef_avisoEstoqueVariacao');
  if(campoManual) campoManual.style.display = temVariacao ? 'none' : '';
  if(aviso) aviso.style.display = temVariacao ? '' : 'none';
}
function salvarEdicaoFicha(id){
  const nome = txtInput('ef_nome');
  if(!nome){ showToast('Informe o nome do produto.', 'erro'); return; }
  const volume = document.getElementById('ef_volume').value;
  const estoque = document.getElementById('ef_estoque').value;
  const estoqueMinimo = document.getElementById('ef_estoqueMinimo').value;
  const estoqueMaximo = document.getElementById('ef_estoqueMaximo').value;
  const precoCompra = document.getElementById('ef_precoCompra').value;
  const precoVenda = document.getElementById('ef_precoVenda').value;
  const temVariacao = document.getElementById('ef_temVariacao').checked;
  const dados = {
    nome, categoria: txtInput('ef_categoria')||'Outros', unidadeVenda: txtInput('ef_unidade')||'1 unidade',
    volumeVendidoMensal: volume==='' ? null : parseFloat(volume),
    codigo: txtInput('ef_codigo'), fornecedor: txtInput('ef_fornecedor'),
    tipoProduto: document.getElementById('ef_tipoProduto').value,
    estoqueMinimo: estoqueMinimo==='' ? null : parseFloat(estoqueMinimo),
    estoqueMaximo: estoqueMaximo==='' ? null : parseFloat(estoqueMaximo),
    dataVencimento: document.getElementById('ef_dataVencimento').value || null,
    precoCompra: precoCompra==='' ? null : parseFloat(precoCompra),
    precoAtual: precoVenda==='' ? null : parseFloat(precoVenda),
    temVariacao
  };
  // Com variação de tamanho, o estoque total é derivado (soma dos tamanhos) —
  // não manda estoqueQtd aqui pra não sobrescrever esse valor calculado.
  if(!temVariacao){
    dados.estoqueQtd = estoque==='' ? null : parseFloat(estoque);
  }
  Store.updateFicha(id, dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Produto atualizado.');
}

function atualizarCustoAdicional(fichaId, campo, valor){
  const ficha = Store.getFicha(fichaId);
  if(!ficha) return;
  const v = parseFloat(valor);
  ficha.custosAdicionais[campo] = isNaN(v) ? 0 : Math.max(0,v);
  Store.salvar();
  App.rerender();
}

/**
 * Ajuste de metodologia (Precificação de Serviços — ver sql/020): a usuária
 * pediu para reaproveitar a mesma interface de "Adicionar insumo" de
 * Produtos também em Serviços. Em vez de duplicar as funções abaixo,
 * generalizamos com um parâmetro `tipo` ('ficha', padrão, ou 'servico') que
 * escolhe as funções corretas do Store/Calc — o resto da interface é
 * idêntico. `window._fichaAguardandoInsumo` continua existindo do jeito
 * exato de antes (compatibilidade); Serviços usa a flag irmã
 * `window._servicoAguardandoInsumo`, tratada da mesma forma em
 * render-insumos.js.
 */
function _tipoInsumoConfig(tipo){
  return tipo==='servico' ? {
    getItem: (id)=>Store.getServico(id),
    calcularCusto: (item, insumosPorId)=>Calc.calcularCustoServico(item, insumosPorId),
    addItem: (id, dados)=>Store.addItemServico(id, dados),
    removeItem: (id, itemId)=>Store.removeItemServico(id, itemId),
    flagAguardando: '_servicoAguardandoInsumo',
    rotulo: 'serviço'
  } : {
    getItem: (id)=>Store.getFicha(id),
    calcularCusto: (item, insumosPorId)=>Calc.calcularCustoFicha(item, insumosPorId),
    addItem: (id, dados)=>Store.addItemFicha(id, dados),
    removeItem: (id, itemId)=>Store.removeItemFicha(id, itemId),
    flagAguardando: '_fichaAguardandoInsumo',
    rotulo: 'ficha técnica'
  };
}

/**
 * HTML da lista de insumos já adicionados a uma ficha técnica (ou serviço) —
 * mostrada no TOPO do modal "Adicionar insumo" (mesmo padrão de
 * _htmlListaItensPreparo, em render-insumos.js). Pedido da análise de UX:
 * dava para adicionar só um insumo por vez sem ver os que já tinham
 * entrado, sem fechar o modal e reabrir a ficha — agora a lista some junto
 * com o modal, sempre à vista.
 */
function _htmlListaItensFichaModal(itemId, tipo){
  tipo = tipo || 'ficha';
  const cfg = _tipoInsumoConfig(tipo);
  const dono = cfg.getItem(itemId);
  if(!dono) return '';
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const custo = cfg.calcularCusto(dono, insumosPorId);
  if(custo.itens.length===0) return '<p class="small-muted">Nenhum insumo adicionado ainda.</p>';
  return `
    <div class="item-row header"><div>Insumo</div><div>Quantidade</div><div class="num">Custo</div><div></div><div></div></div>
    ${custo.itens.map(({item, insumo, custo:c, erro, compativel})=>`
      <div class="item-row">
        <div>${insumo?escapeHtml(insumo.nome):'<span style="color:var(--erro)">Insumo removido</span>'}</div>
        <div>${fmtNum(item.qtdUtilizada,3)} ${item.unidadeUso}</div>
        <div class="num">${erro?'—':fmtBRL(c)}</div>
        <div>${!compativel?'<span class="badge badge-alerta" title="Unidades incompatíveis, verifique">⚠ unidade</span>':''}</div>
        <div style="text-align:right;"><button class="btn-icon" onclick="_aiRemoverItemModal('${itemId}','${item.id}','${tipo}')">🗑️</button></div>
      </div>
    `).join('')}
  `;
}

/**
 * Modal "Adicionar insumo" — pedido da análise de UX: reaproveita aqui o
 * mesmo comportamento já usado em Insumos > preparo (_piConfirmarAdicionar):
 * em vez de fechar a cada insumo adicionado, o modal permanece aberto (já
 * mostrando o item que acabou de entrar na lista do topo) para o usuário
 * seguir adicionando vários insumos seguidos sem reabrir manualmente. Quem
 * fecha de vez é o botão "Concluir" (ou o ×), que aí sim atualiza a tela por
 * trás com App.rerender() — evita deixar a ficha técnica (ou o serviço) com
 * dado desatualizado até a próxima navegação.
 *
 * preselectInsumoId (opcional): usado ao voltar de "+ Cadastrar novo
 * insumo" (ver salvarInsumo em render-insumos.js), para já vir com o insumo
 * recém-criado selecionado. `tipo`: 'ficha' (padrão, Produtos) ou 'servico'.
 */
function abrirAdicionarInsumoFicha(itemId, preselectInsumoId, tipo){
  tipo = tipo || 'ficha';
  const cfg = _tipoInsumoConfig(tipo);
  const state = Store.get();
  if(state.insumos.length===0){
    Modal.openCustom(`
      <button class="modal-close" onclick="Modal.closeCustom()">×</button>
      <h3>Nenhum insumo cadastrado</h3>
      <p class="small-muted">Cadastre insumos na Base de Insumos antes de montar a ${cfg.rotulo}.</p>
      <div class="modal-actions"><button class="btn btn-primary" onclick="Modal.closeCustom();App.navigate('insumos');">Ir para Insumos</button></div>
    `);
    return;
  }
  const dono = cfg.getItem(itemId);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom();App.rerender();">×</button>
    <h3>Adicionar insumo${dono?` — ${escapeHtml(dono.nome)}`:''}</h3>
    <p class="small-muted" style="margin-top:-6px;">Adicione quantos insumos precisar, um de cada vez — o modal continua aberto para o próximo. Quando terminar, clique em "Concluir".</p>
    <div id="ai_listaAdicionados">${_htmlListaItensFichaModal(itemId, tipo)}</div>
    <div class="card-header" style="margin-top:14px;"><h2 style="font-size:13px;">Adicionar insumo</h2></div>
    <div class="form-grid single">
      <div class="field">
        <label>Insumo <span class="req">*</span></label>
        <input type="text" id="ai_busca" placeholder="Buscar insumo..." oninput="filtrarSelectInsumo()">
        <select id="ai_insumo" size="6" onchange="atualizarUnidadesUso()">
          ${state.insumos.map(i=>`<option value="${i.id}" data-nome="${escapeHtml(i.nome.toLowerCase())}" ${preselectInsumoId===i.id?'selected':''}>${escapeHtml(i.nome)} — ${fmtBRL(Calc.custoPorUnidadeCompra(i))}/${i.unidadeCompra}</option>`).join('')}
        </select>
        <span class="help">Não encontrou o insumo? <a href="#" onclick="window.${cfg.flagAguardando}='${itemId}';Modal.closeCustom();abrirFormInsumo();return false;">+ Cadastrar novo insumo</a></span>
      </div>
      <div class="field">
        <label>Quantidade utilizada${tipo==='servico'?' no serviço':' na ficha'} <span class="req">*</span></label>
        <div style="display:flex;gap:8px;">
          <input type="number" min="0" step="0.001" id="ai_qtd" placeholder="Ex: 500" style="flex:1;">
          <select id="ai_unidade" style="width:110px;"></select>
        </div>
        <span class="help" id="ai_help">Selecione um insumo para ver as unidades disponíveis.</span>
      </div>
    </div>
    <div class="note-box" id="ai_preview">Selecione um insumo e informe a quantidade.</div>
    <div class="actions" style="margin-top:8px;"><button class="btn btn-secondary btn-sm" onclick="confirmarAdicionarInsumo('${itemId}','${tipo}')">+ Adicionar à lista</button></div>
    <div class="modal-actions">
      <button class="btn btn-primary" onclick="Modal.closeCustom();App.rerender();">Concluir</button>
    </div>
  `;
  Modal.openCustom(html);
  atualizarUnidadesUso();
  document.getElementById('ai_qtd').addEventListener('input', atualizarPreviewItemFicha);
  document.getElementById('ai_unidade').addEventListener('change', atualizarPreviewItemFicha);
}

function filtrarSelectInsumo(){
  const termo = txtInput('ai_busca').toLowerCase();
  document.querySelectorAll('#ai_insumo option').forEach(op=>{
    op.style.display = op.dataset.nome.includes(termo) ? '' : 'none';
  });
}

function atualizarUnidadesUso(){
  const state = Store.get();
  const select = document.getElementById('ai_insumo');
  const insumo = state.insumos.find(i=>i.id===select.value) || state.insumos[0];
  if(!insumo) return;
  select.value = insumo.id;
  const familia = Calc.FAMILIAS_UNIDADE[insumo.unidadeCompra];
  const opcoes = familia==='fechada'
    ? [insumo.unidadeCompra]
    : Calc.UNIDADES_DISPONIVEIS.map(u=>u.valor).filter(u=>Calc.FAMILIAS_UNIDADE[u]===familia);
  const selUnidade = document.getElementById('ai_unidade');
  selUnidade.innerHTML = opcoes.map(u=>`<option value="${u}">${u}</option>`).join('');
  document.getElementById('ai_help').textContent = familia==='fechada'
    ? `Este insumo foi comprado em "${insumo.unidadeCompra}" — use a mesma unidade na ficha técnica.`
    : `Você pode usar qualquer unidade de ${familia==='peso'?'peso':familia==='volume'?'volume':'contagem'} — a conversão é automática.`;
  atualizarPreviewItemFicha();
}

function atualizarPreviewItemFicha(){
  const state = Store.get();
  const insumo = state.insumos.find(i=>i.id===document.getElementById('ai_insumo').value);
  const qtd = numInput('ai_qtd');
  const unidadeUso = document.getElementById('ai_unidade').value;
  const box = document.getElementById('ai_preview');
  if(!insumo || qtd<=0){ box.textContent = 'Selecione um insumo e informe a quantidade.'; return; }
  const r = Calc.calcularItemFicha({qtdUtilizada:qtd, unidadeUso}, insumo);
  box.textContent = `Custo calculado: ${fmtBRL(r.custo)}`;
}

function confirmarAdicionarInsumo(itemId, tipo){
  tipo = tipo || 'ficha';
  const cfg = _tipoInsumoConfig(tipo);
  const insumoId = document.getElementById('ai_insumo').value;
  const qtd = numInput('ai_qtd');
  const unidadeUso = document.getElementById('ai_unidade').value;
  if(!insumoId || qtd<=0){ showToast('Selecione um insumo e informe uma quantidade maior que zero.', 'erro'); return; }
  cfg.addItem(itemId, { insumoId, qtdUtilizada: qtd, unidadeUso });
  showToast(tipo==='servico' ? 'Insumo adicionado ao serviço.' : 'Insumo adicionado à ficha técnica.');
  // Reabre o mesmo modal (já atualizado, com o item novo na lista do topo)
  // em vez de fechar — ver comentário em abrirAdicionarInsumoFicha.
  abrirAdicionarInsumoFicha(itemId, undefined, tipo);
}

/** Remove um insumo de dentro do próprio modal "Adicionar insumo", sem
 * fechá-lo (mesmo padrão de _piRemoverItem em render-insumos.js). Usado só
 * pela lista mostrada dentro do modal — as listas das páginas de detalhe
 * (produto/serviço) continuam usando removerItemFicha/removerItemServico
 * diretamente. */
function _aiRemoverItemModal(itemId, filhoId, tipo){
  tipo = tipo || 'ficha';
  _tipoInsumoConfig(tipo).removeItem(itemId, filhoId);
  abrirAdicionarInsumoFicha(itemId, undefined, tipo);
}

function removerItemFicha(fichaId, itemId){
  Store.removeItemFicha(fichaId, itemId);
  App.rerender();
}
