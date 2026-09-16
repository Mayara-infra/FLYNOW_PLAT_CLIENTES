/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Taxas e Despesas
   ===================================================================== */
const TIPOS_TAXA = [
  {valor:'imposto', label:'Imposto'},
  {valor:'cartao', label:'Taxa de cartão'},
  {valor:'delivery', label:'Taxa de delivery'},
  {valor:'comissao', label:'Comissão'},
  {valor:'marketplace', label:'Marketplace'},
  {valor:'outra', label:'Outra'}
];

window._buscaTaxas = window._buscaTaxas || '';

function renderTaxas(root){
  window._buscaTaxas = '';
  root.innerHTML = `
    <div class="note-box info"><span class="icon">ℹ️</span><span>Nesta versão, as taxas e percentuais cadastrados aqui incidem sobre o preço de venda de <b>todos os produtos</b>. Cadastre apenas o que realmente se aplica ao seu negócio.</span></div>
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Impostos, taxa de cartão, delivery, comissões e marketplace.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormTaxa()">+ Nova taxa</button></div>
    </div>
    <div class="field" style="max-width:320px;margin-bottom:12px;">
      <input type="text" id="tx_busca" placeholder="🔎 Buscar taxa pelo nome..." value="${escapeHtml(window._buscaTaxas)}" oninput="mudarBuscaTaxas(this.value)">
    </div>
    <div class="card" id="cardTaxas"></div>
  `;
  renderListaTaxas();
}

function mudarBuscaTaxas(valor){
  window._buscaTaxas = valor || '';
  renderListaTaxas();
}

function renderListaTaxas(){
  const state = Store.get();
  const card = document.getElementById('cardTaxas');
  if(!card) return;
  const soma = Calc.somaPercentuaisTaxas(state.taxas);
  if(state.taxas.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">٪</div><h3>Nenhuma taxa cadastrada</h3><button class="btn btn-primary" onclick="abrirFormTaxa()">+ Nova taxa</button></div>`;
    return;
  }
  const taxasFiltradas = filtrarOrdenarPorNome(state.taxas, window._buscaTaxas, 'nome');
  card.innerHTML = `
    ${taxasFiltradas.length===0 ? `<p class="small-muted">Nenhuma taxa encontrada para "${escapeHtml(window._buscaTaxas)}".</p>` : `
    <table class="data-table">
      <thead><tr><th>Nome</th><th>Tipo</th><th class="num">Percentual</th><th></th></tr></thead>
      <tbody>
        ${taxasFiltradas.map(t=>`
          <tr>
            <td data-label="Nome"><b>${escapeHtml(t.nome)}</b></td>
            <td data-label="Tipo"><span class="badge badge-neutro">${TIPOS_TAXA.find(x=>x.valor===t.tipo)?.label||t.tipo}</span></td>
            <td data-label="Percentual" class="num"><b>${fmtPct(t.percentual)}</b></td>
            <td data-label="" style="text-align:right;">
              <button class="btn-icon" onclick="abrirFormTaxa('${t.id}')">✏️</button>
              <button class="btn-icon" onclick="excluirTaxa('${t.id}')">🗑️</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    `}
    <div class="kpi-tile ${soma>=95?'warn':''} highlight" style="margin-top:10px;max-width:320px;"><div class="lbl">Soma dos percentuais</div><div class="val">${fmtPct(soma)}</div></div>
    ${soma>=95 ? `<div class="note-box warn" style="margin-top:10px;"><span class="icon">⚠️</span><span>A soma dos percentuais está muito alta. Somada à margem desejada de um produto, pode ultrapassar 100% e impedir o cálculo do preço sugerido.</span></div>` : ''}
  `;
}

function abrirFormTaxa(id){
  const item = id ? Store.get().taxas.find(t=>t.id===id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Nova'} taxa/despesa</h3>
    <div class="form-grid single">
      <div class="field"><label>Nome <span class="req">*</span></label><input type="text" id="tx_nome" value="${item?escapeHtml(item.nome):''}" placeholder="Ex: Simples Nacional"></div>
      <div class="field"><label>Tipo</label><select id="tx_tipo">${TIPOS_TAXA.map(t=>`<option value="${t.valor}" ${item&&item.tipo===t.valor?'selected':''}>${t.label}</option>`).join('')}</select></div>
      <div class="field">
        <label>Percentual sobre o preço de venda <span class="req">*</span></label>
        <div class="suffix-wrap"><input type="number" min="0" max="95" step="0.1" id="tx_percentual" value="${item?item.percentual:''}" placeholder="0"><span class="suffix">%</span></div>
        <span class="error-msg">Informe um percentual entre 0 e 95%.</span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarTaxa(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarTaxa(id){
  const nome = txtInput('tx_nome');
  const pct = numInput('tx_percentual');
  const pctInvalido = document.getElementById('tx_percentual').value==='' || pct<0 || pct>95;
  setErro('tx_percentual', pctInvalido);
  if(!nome || pctInvalido){ showToast('Verifique os campos destacados.', 'erro'); return; }
  const dados = { nome, tipo: document.getElementById('tx_tipo').value, percentual: pct };
  if(id) Store.updateTaxa(id, dados); else Store.addTaxa(dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Taxa salva.');
}
function excluirTaxa(id){
  if(!confirmar('Excluir esta taxa?')) return;
  Store.removeTaxa(id);
  App.rerender();
}
