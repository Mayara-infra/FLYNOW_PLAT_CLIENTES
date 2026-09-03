/* =====================================================================
   FLYNOW GESTÃO — Tela: Saídas (Etapa 2)
   ---------------------------------------------------------------------
   Registro do dinheiro que saiu da empresa — a outra metade da pergunta
   central do Encontro 3 da metodologia FLYNOW ("Controlar").
   ===================================================================== */
window._filtroSaidas = window._filtroSaidas || _mesAnoAtual();
// Conjunto de ids selecionados para exclusão em massa (pedido da usuária:
// "eu gostaria de ter a opção de apagar vários na entrada e saída"), mesmo
// padrão já usado em Produtos (js/render-fichas.js) e em Entradas.
// Reiniciado sempre que a tela é (re)renderizada — inclusive ao trocar o
// filtro de mês/ano — pra nunca excluir por engano uma saída que ficou
// marcada de antes.
window._saidasSelecionadas = window._saidasSelecionadas || new Set();

function renderSaidas(root){
  const state = Store.get();
  window._saidasSelecionadas = new Set();
  const { mes, ano } = window._filtroSaidas;
  const doMes = Calc.filtrarPorMes(state.saidas, mes, ano).sort((a,b)=>b.data.localeCompare(a.data));
  const total = Calc.somaLancamentos(doMes);
  const categorias = state.categorias.filter(c=>c.tipo==='saida');

  root.innerHTML = `
    <div class="toolbar-row">
      <div class="field" style="margin:0;min-width:220px;">
        <label>Mês</label>
        <select id="sai_filtroMes" onchange="mudarFiltroSaidas()">
          ${NOMES_MESES.map((n,i)=>`<option value="${i+1}" ${mes===i+1?'selected':''}>${n}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin:0;max-width:120px;">
        <label>Ano</label>
        <input type="number" id="sai_filtroAno" value="${ano}" onchange="mudarFiltroSaidas()">
      </div>
      <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="abrirFormSaida()">+ Nova saída</button>
        <button class="btn btn-secondary" onclick="abrirImportarFluxoCaixa('saidas')" title="Importar um relatório de entradas/saídas de outro sistema (PDF, Excel ou CSV)">⬆️ Importar relatório</button>
        <button class="btn btn-secondary" onclick="abrirEmitirRelatorioFluxoCaixa(${mes}, ${ano})" title="Baixar em PDF as entradas e saídas já cadastradas, escolhendo o dia ou o período">📄 Emitir relatório</button>
      </div>
    </div>

    <div class="kpi-tile ${total>0?'warn':''}" style="max-width:320px;margin-bottom:16px;"><div class="lbl">Total de saídas no período</div><div class="val">${fmtBRL(total)}</div>${doMes.some(s=>s.ehTransferencia)?'<div class="sub">não inclui transferência(s) entre contas</div>':''}</div>

    <div class="card">
      ${categorias.length===0 ? `<div class="note-box info"><span class="icon">ℹ️</span><span>Você ainda não tem categorias de saída cadastradas. <a href="#" onclick="App.navigate('categorias');return false;">Cadastre em Categorias</a> antes (ou cadastre a saída sem categoria e organize depois).</span></div>` : ''}
      ${doMes.length===0 ? `<div class="empty-state"><div class="ic">💸</div><h3>Nenhuma saída neste período</h3><button class="btn btn-primary" onclick="abrirFormSaida()">+ Nova saída</button></div>` : `
      <div class="toolbar-row" id="sai_barraSelecao" style="display:${window._saidasSelecionadas.size>0?'flex':'none'};align-items:center;justify-content:space-between;background:var(--info-bg);border-radius:10px;padding:8px 14px;margin-bottom:10px;">
        <span id="sai_contagemSelecao" class="small-muted">${window._saidasSelecionadas.size} selecionado(s)</span>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="_sai_limparSelecao()">Cancelar seleção</button>
          <button class="btn btn-ghost btn-sm" onclick="excluirSaidasSelecionadas()">🗑️ Excluir selecionados</button>
        </div>
      </div>
      <div style="overflow-x:auto;">
      <table class="data-table">
        <thead><tr>
          <th style="width:36px;"><input type="checkbox" id="sai_checkTodas" onchange="_sai_toggleSelecaoTodas(this)" title="Selecionar todas"></th>
          <th>Data</th><th>Categoria</th><th>Descrição</th><th>Forma de pagamento</th><th class="num">Valor</th><th></th></tr></thead>
        <tbody>
          ${doMes.map(s=>{
            const cat = state.categorias.find(c=>c.id===s.categoriaId);
            return `
            <tr>
              <td data-label="Selecionar"><input type="checkbox" class="sai-check-item" value="${s.id}" ${window._saidasSelecionadas.has(s.id)?'checked':''} onchange="_sai_toggleSelecaoSaida('${s.id}', this.checked)"></td>
              <td data-label="Data">${fmtData(s.data+'T00:00:00')}</td>
              <td data-label="Categoria">${cat?(cat.transferencia?`<span class="badge badge-neutro" title="Só registro — não conta no total de saídas">🔄 ${escapeHtml(cat.nome)}</span>`:`<span class="badge badge-erro">${escapeHtml(cat.nome)}</span>`):'<span class="small-muted">—</span>'}</td>
              <td data-label="Descrição">${escapeHtml(s.descricao)||'—'}${s.caixinhaLancamentoId?`<div style="margin-top:4px;"><span class="badge badge-info" style="cursor:pointer;" onclick="App.navigate('caixinhas')" title="Esta saída foi gerada por uma retirada de caixinha — ir para 4 Caixinhas">🧰 caixinha</span></div>`:''}${s.fornecedor?`<div class="small-muted" style="font-size:11.5px;">Fornecedor: ${escapeHtml(s.fornecedor)}</div>`:''}${s.criadoPor?`<div class="small-muted" style="font-size:11.5px;">Lançado por: ${escapeHtml(Store.nomeUsuario(s.criadoPor))}</div>`:''}</td>
              <td data-label="Forma de pagamento">${escapeHtml(s.formaPagamento)||'—'}</td>
              <td data-label="Valor" class="num"><b>${fmtBRL(s.valor)}</b></td>
              <td data-label="" style="text-align:right;">
                <button class="btn-icon" onclick="abrirFormSaida('${s.id}')">✏️</button>
                <button class="btn-icon" onclick="excluirSaida('${s.id}')">🗑️</button>
              </td>
            </tr>
          `;}).join('')}
        </tbody>
      </table>
      </div>`}
    </div>
  `;
}

function mudarFiltroSaidas(){
  const mes = parseInt(document.getElementById('sai_filtroMes').value, 10);
  const ano = parseInt(document.getElementById('sai_filtroAno').value, 10) || new Date().getFullYear();
  window._filtroSaidas = { mes, ano };
  App.rerender();
}

function abrirFormSaida(id){
  const item = id ? Store.getSaida(id) : null;
  const state = Store.get();
  const categorias = state.categorias.filter(c=>c.tipo==='saida');
  const dataPadrao = item ? item.data : new Date().toISOString().substring(0,10);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Nova'} saída</h3>
    <div class="form-grid">
      <div class="field"><label>Data <span class="req">*</span></label><input type="date" id="sai_data" value="${dataPadrao}"></div>
      <div class="field">
        <label>Valor <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="sai_valor" value="${item?item.valor:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor válido (maior ou igual a zero).</span>
      </div>
      <div class="field">
        <label>Categoria</label>
        <select id="sai_categoria">
          <option value="">Sem categoria</option>
          ${categorias.map(c=>`<option value="${c.id}" ${item&&item.categoriaId===c.id?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Forma de pagamento</label>
        <select id="sai_formaPagamento">
          <option value="">Não informado</option>
          ${FORMAS_PAGAMENTO.map(f=>`<option value="${f}" ${item&&item.formaPagamento===f?'selected':''}>${f}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>Fornecedor <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><input type="text" id="sai_fornecedor" value="${item?escapeHtml(item.fornecedor):''}"></div>
      <div class="field"><label>Descrição</label><input type="text" id="sai_descricao" value="${item?escapeHtml(item.descricao):''}" placeholder="Opcional"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarSaida(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarSaida(id){
  const data = document.getElementById('sai_data').value;
  const valor = numInput('sai_valor');
  const dataInvalida = !data;
  const valorInvalido = valor<0 || document.getElementById('sai_valor').value==='';
  setErro('sai_data', dataInvalida);
  setErro('sai_valor', valorInvalido);
  if(dataInvalida || valorInvalido){ showToast('Verifique os campos destacados.', 'erro'); return; }
  const dados = {
    data, valor,
    categoriaId: document.getElementById('sai_categoria').value || null,
    formaPagamento: document.getElementById('sai_formaPagamento').value,
    fornecedor: txtInput('sai_fornecedor'),
    descricao: txtInput('sai_descricao')
  };
  if(id) Store.updateSaida(id, dados); else Store.addSaida(dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Saída salva.');
}
function excluirSaida(id){
  if(!confirmar('Excluir esta saída?')) return;
  Store.removeSaida(id);
  App.rerender();
}

/** Marca/desmarca uma saída para exclusão em massa (mesmo padrão de Produtos, js/render-fichas.js). */
function _sai_toggleSelecaoSaida(id, checked){
  if(checked) window._saidasSelecionadas.add(id); else window._saidasSelecionadas.delete(id);
  if(!checked){ const checkTodas = document.getElementById('sai_checkTodas'); if(checkTodas) checkTodas.checked = false; }
  _sai_atualizarBarraSelecao();
}

/** Marca/desmarca todas as saídas atualmente visíveis (respeitando o filtro de mês/ano aplicado). */
function _sai_toggleSelecaoTodas(checkboxTodas){
  const marcado = checkboxTodas.checked;
  document.querySelectorAll('.sai-check-item').forEach(el=>{
    el.checked = marcado;
    if(marcado) window._saidasSelecionadas.add(el.value); else window._saidasSelecionadas.delete(el.value);
  });
  _sai_atualizarBarraSelecao();
}

function _sai_limparSelecao(){
  window._saidasSelecionadas.clear();
  document.querySelectorAll('.sai-check-item').forEach(el=>{ el.checked = false; });
  const checkTodas = document.getElementById('sai_checkTodas');
  if(checkTodas) checkTodas.checked = false;
  _sai_atualizarBarraSelecao();
}

function _sai_atualizarBarraSelecao(){
  const n = window._saidasSelecionadas.size;
  const barra = document.getElementById('sai_barraSelecao');
  if(barra) barra.style.display = n>0 ? 'flex' : 'none';
  const contagem = document.getElementById('sai_contagemSelecao');
  if(contagem) contagem.textContent = `${n} selecionado(s)`;
}

/** Exclui de uma vez todas as saídas marcadas (pedido da usuária: "opção de apagar vários na entrada e saída"). */
function excluirSaidasSelecionadas(){
  const ids = Array.from(window._saidasSelecionadas);
  if(ids.length===0) return;
  const resumo = ids.slice(0,5).map(id=>{ const s=Store.getSaida(id); return s?`${fmtData(s.data+'T00:00:00')} (${fmtBRL(s.valor)})`:id; }).join(', ') + (ids.length>5?` e mais ${ids.length-5}`:'');
  if(!confirmar(`Excluir ${ids.length} saída(s) selecionada(s)? ${resumo}. Esta ação não pode ser desfeita.`)) return;
  ids.forEach(id=>Store.removeSaida(id));
  window._saidasSelecionadas.clear();
  showToast(`${ids.length} saída(s) excluída(s).`);
  App.rerender();
}
