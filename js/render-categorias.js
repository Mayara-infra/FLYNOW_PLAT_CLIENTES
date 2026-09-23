/* =====================================================================
   FLYNOW GESTÃO — Tela: Categorias (Etapa 2)
   ---------------------------------------------------------------------
   Cada empresa cadastra suas próprias categorias de entrada e de saída
   — a FLYNOW não impõe uma lista fixa, porque isso varia de negócio
   para negócio (Documento 03: "quais gastos possuem maior peso" só faz
   sentido se as categorias forem as do próprio empresário).
   ===================================================================== */
window._buscaCategoriasEntrada = window._buscaCategoriasEntrada || '';
window._buscaCategoriasSaida = window._buscaCategoriasSaida || '';
window._buscaCategoriasProduto = window._buscaCategoriasProduto || '';

function renderCategorias(root){
  const state = Store.get();
  window._buscaCategoriasEntrada = '';
  window._buscaCategoriasSaida = '';
  window._buscaCategoriasProduto = '';

  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Organize suas entradas e saídas em categorias — isso é o que permite analisar "quais gastos pesam mais" e comparar planejado x realizado.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormCategoria()">+ Nova categoria</button></div>
    </div>
    <div class="note-box info"><span class="icon">🔒</span><span>A categoria <b>"Transferência entre contas"</b> já vem criada automaticamente (uma de entrada, uma de saída) — use-a quando mover dinheiro entre suas próprias contas. Lançamentos com essa categoria ficam registrados normalmente, mas nunca contam em nenhum total financeiro do sistema (nem entrada, nem saída, nem faturamento).</span></div>

    <div class="card">
      <div class="card-header"><h2>Categorias de entrada</h2></div>
      <div class="field" style="max-width:320px;margin-bottom:12px;">
        <input type="text" id="cate_busca" placeholder="🔎 Buscar categoria..." value="${escapeHtml(window._buscaCategoriasEntrada)}" oninput="mudarBuscaCategoriasEntrada(this.value)">
      </div>
      <div id="areaCategoriasEntrada"></div>
    </div>
    <div class="card">
      <div class="card-header"><h2>Categorias de saída</h2><p>Classifique cada uma como Fixo ou Variável para aparecer separado no Dashboard.</p></div>
      <div class="field" style="max-width:320px;margin-bottom:12px;">
        <input type="text" id="cats_busca" placeholder="🔎 Buscar categoria..." value="${escapeHtml(window._buscaCategoriasSaida)}" oninput="mudarBuscaCategoriasSaida(this.value)">
      </div>
      <div id="areaCategoriasSaida"></div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Categorias de produto</h2><p>Usadas na lista suspensa "Categoria" ao cadastrar um produto em Fichas Técnicas (ex: "Espetinhos", "Bebidas").</p><div class="actions"><button class="btn btn-secondary btn-sm" onclick="abrirFormCategoriaProduto()">+ Nova categoria de produto</button></div></div>
      <div class="field" style="max-width:320px;margin-bottom:12px;">
        <input type="text" id="catp_busca" placeholder="🔎 Buscar categoria de produto..." value="${escapeHtml(window._buscaCategoriasProduto)}" oninput="mudarBuscaCategoriasProduto(this.value)">
      </div>
      <div id="areaCategoriasProduto"></div>
    </div>
  `;
  renderListaCategoriasEntrada();
  renderListaCategoriasSaida();
  renderListaCategoriasProduto();
}

function mudarBuscaCategoriasEntrada(valor){
  window._buscaCategoriasEntrada = valor || '';
  renderListaCategoriasEntrada();
}
function mudarBuscaCategoriasSaida(valor){
  window._buscaCategoriasSaida = valor || '';
  renderListaCategoriasSaida();
}
function mudarBuscaCategoriasProduto(valor){
  window._buscaCategoriasProduto = valor || '';
  renderListaCategoriasProduto();
}

function renderListaCategoriasEntrada(){
  const state = Store.get();
  const area = document.getElementById('areaCategoriasEntrada');
  if(!area) return;
  const lista = filtrarOrdenarPorNome(state.categorias.filter(c=>c.tipo==='entrada'), window._buscaCategoriasEntrada, 'nome');
  area.innerHTML = renderListaCategoriasHtml(lista, 'badge-verde', false, window._buscaCategoriasEntrada);
}
function renderListaCategoriasSaida(){
  const state = Store.get();
  const area = document.getElementById('areaCategoriasSaida');
  if(!area) return;
  const lista = filtrarOrdenarPorNome(state.categorias.filter(c=>c.tipo==='saida'), window._buscaCategoriasSaida, 'nome');
  area.innerHTML = renderListaCategoriasHtml(lista, 'badge-erro', true, window._buscaCategoriasSaida);
}
function renderListaCategoriasProduto(){
  const state = Store.get();
  const area = document.getElementById('areaCategoriasProduto');
  if(!area) return;
  const lista = filtrarOrdenarPorNome(state.categoriasProduto, window._buscaCategoriasProduto, 'nome');
  area.innerHTML = renderListaCategoriasProdutoHtml(lista, window._buscaCategoriasProduto);
}

function renderListaCategoriasProdutoHtml(lista, busca){
  if(lista.length===0){
    return busca
      ? `<p class="small-muted">Nenhuma categoria de produto encontrada para "${escapeHtml(busca)}".</p>`
      : `<p class="small-muted">Nenhuma categoria de produto cadastrada ainda.</p>`;
  }
  return `
    <table class="data-table">
      <thead><tr><th>Nome</th><th></th></tr></thead>
      <tbody>
        ${lista.map(c=>`
          <tr>
            <td data-label="Nome"><span class="badge badge-neutro">${escapeHtml(c.nome)}</span></td>
            <td data-label="" style="text-align:right;"><button class="btn-icon" onclick="excluirCategoriaProduto('${c.id}')">🗑️</button></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function abrirFormCategoriaProduto(){
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Nova categoria de produto</h3>
    <div class="form-grid single">
      <div class="field"><label>Nome <span class="req">*</span></label><input type="text" id="catp_nome" placeholder="Ex: Espetinhos, Bebidas, Sobremesas"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarCategoriaProduto()">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarCategoriaProduto(){
  const nome = txtInput('catp_nome');
  if(!nome){ setErro('catp_nome', true); showToast('Informe o nome da categoria.', 'erro'); return; }
  Store.addCategoriaProduto(nome);
  Modal.closeCustom();
  App.rerender();
  showToast('Categoria de produto salva.');
}
function excluirCategoriaProduto(id){
  if(!confirmar('Excluir esta categoria de produto?')) return;
  const r = Store.removeCategoriaProduto(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
}

const GRUPOS_CUSTO = { fixo: 'Fixo', variavel: 'Variável' };

function renderListaCategoriasHtml(lista, corBadge, mostrarGrupo, busca){
  if(lista.length===0){
    return busca
      ? `<p class="small-muted">Nenhuma categoria encontrada para "${escapeHtml(busca)}".</p>`
      : `<p class="small-muted">Nenhuma categoria cadastrada ainda.</p>`;
  }
  return `
    <table class="data-table">
      <thead><tr><th>Nome</th>${mostrarGrupo?'<th>Grupo</th>':''}<th></th></tr></thead>
      <tbody>
        ${lista.map(c=>`
          <tr>
            <td data-label="Nome"><span class="badge ${corBadge}">${escapeHtml(c.nome)}</span>${c.transferencia?' <span class="badge badge-neutro" title="Categoria criada automaticamente pelo sistema — lançamentos com ela não contam em nenhum total financeiro">🔒 especial do sistema</span>':''}</td>
            ${mostrarGrupo ? `<td data-label="Grupo">${c.transferencia ? '<span class="small-muted">não se aplica</span>' : (c.grupo ? `<span class="badge badge-neutro">${GRUPOS_CUSTO[c.grupo]||c.grupo}</span>` : '<span class="small-muted">não classificado</span>')}</td>` : ''}
            <td data-label="" style="text-align:right;">
              ${c.transferencia ? '<span class="small-muted" title="Categoria de sistema — nome fixo, não pode ser excluída">—</span>' : `
              <button class="btn-icon" onclick="abrirFormCategoria('${c.id}')">✏️</button>
              <button class="btn-icon" onclick="excluirCategoria('${c.id}')">🗑️</button>
              `}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function abrirFormCategoria(id){
  const item = id ? Store.getCategoria(id) : null;
  const tipoInicial = item ? item.tipo : 'entrada';
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Nova'} categoria</h3>
    <div class="form-grid single">
      <div class="field"><label>Nome <span class="req">*</span></label><input type="text" id="cat_nome" value="${item?escapeHtml(item.nome):''}" placeholder="Ex: Vendas balcão, Aluguel, Fornecedores"></div>
      <div class="field">
        <label>Tipo</label>
        <select id="cat_tipo" ${item?'disabled':''} onchange="_categoria_toggleGrupo()">
          <option value="entrada" ${tipoInicial==='entrada'?'selected':''}>Entrada</option>
          <option value="saida" ${tipoInicial==='saida'?'selected':''}>Saída</option>
        </select>
        ${item?'<span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">O tipo não pode ser alterado depois de criada (crie uma nova categoria se precisar mudar).</span></span>':''}
      </div>
      <div class="field" id="cat_campoGrupo" style="display:${tipoInicial==='saida'?'':'none'};">
        <label>Grupo <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <select id="cat_grupo">
          <option value="">Não classificado</option>
          <option value="fixo" ${item&&item.grupo==='fixo'?'selected':''}>Fixo</option>
          <option value="variavel" ${item&&item.grupo==='variavel'?'selected':''}>Variável</option>
        </select>
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Usado no Dashboard para separar "Gastos Fixos" de "Gastos Variáveis".</span></span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarCategoria(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function _categoria_toggleGrupo(){
  const tipo = document.getElementById('cat_tipo').value;
  document.getElementById('cat_campoGrupo').style.display = tipo==='saida' ? '' : 'none';
}
function salvarCategoria(id){
  const nome = txtInput('cat_nome');
  if(!nome){ setErro('cat_nome', true); showToast('Informe o nome da categoria.', 'erro'); return; }
  const tipo = document.getElementById('cat_tipo').value;
  const grupoEl = document.getElementById('cat_grupo');
  const grupo = (tipo==='saida' && grupoEl && grupoEl.value) ? grupoEl.value : null;
  if(id){
    Store.updateCategoria(id, { nome, grupo });
  }else{
    Store.addCategoria({ nome, tipo, grupo });
  }
  Modal.closeCustom();
  App.rerender();
  showToast('Categoria salva.');
}
function excluirCategoria(id){
  if(!confirmar('Excluir esta categoria?')) return;
  const r = Store.removeCategoria(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
}
