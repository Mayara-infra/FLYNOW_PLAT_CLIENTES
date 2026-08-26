/* =====================================================================
   FLYNOW GESTÃO — Tela: Serviços (Etapa 4)
   ---------------------------------------------------------------------
   Cadastro separado das Fichas Técnicas: um serviço não tem insumo nem
   estoque, só nome e valor. Pode ser vendido junto com produtos na
   mesma venda (Etapa 3/4) — gera Entrada normalmente, mas nunca mexe
   em estoque.
   ===================================================================== */
function renderServicos(root){
  const state = Store.get();
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Cadastre serviços vendidos pela sua empresa — sem insumo, sem estoque. Podem ser vendidos junto com produtos na tela de Vendas.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormServico()">+ Novo serviço</button></div>
    </div>
    <div class="card" id="cardServicos"></div>
  `;
  renderListaServicos();
}

function renderListaServicos(){
  const state = Store.get();
  const card = document.getElementById('cardServicos');
  if(!card) return;
  if(state.servicos.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">🛠️</div><h3>Nenhum serviço cadastrado</h3><button class="btn btn-primary" onclick="abrirFormServico()">+ Novo serviço</button></div>`;
    return;
  }
  card.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Nome</th><th class="num">Valor</th><th></th></tr></thead>
      <tbody>
        ${state.servicos.map(s=>`
          <tr>
            <td data-label="Nome"><b>${escapeHtml(s.nome)}</b></td>
            <td data-label="Valor" class="num">${fmtBRL(s.valor)}</td>
            <td data-label="" style="text-align:right;">
              <button class="btn-icon" onclick="abrirFormServico('${s.id}')">✏️</button>
              <button class="btn-icon" onclick="excluirServico('${s.id}')">🗑️</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function abrirFormServico(id){
  const item = id ? Store.getServico(id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} serviço</h3>
    <div class="form-grid single">
      <div class="field"><label>Nome <span class="req">*</span></label><input type="text" id="srv_nome" value="${item?escapeHtml(item.nome):''}" placeholder="Ex: Entrega, Instalação, Consultoria"></div>
      <div class="field"><label>Valor <span class="req">*</span></label><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="srv_valor" value="${item?item.valor:''}"></div></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarServico(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarServico(id){
  const nome = txtInput('srv_nome');
  if(!nome){ setErro('srv_nome', true); showToast('Informe o nome do serviço.', 'erro'); return; }
  const valor = numInput('srv_valor');
  if(id) Store.updateServico(id, { nome, valor }); else Store.addServico({ nome, valor });
  Modal.closeCustom();
  App.rerender();
  showToast('Serviço salvo.');
}
function excluirServico(id){
  if(!confirmar('Excluir este serviço?')) return;
  const r = Store.removeServico(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
}
