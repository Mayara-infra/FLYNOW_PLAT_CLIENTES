/* =====================================================================
   FLYNOW GESTÃO — Tela: Cartões (cadastro)
   ---------------------------------------------------------------------
   Cadastro simples de cartões de crédito da empresa — usado só para
   identificar em qual cartão uma "Compra no cartão" foi feita (tela
   Planejado x Realizado, ver js/render-planejado.js). Não guarda
   limite, bandeira nem nada financeiro do próprio cartão: é só um
   nome pra escolher numa lista, igual Categorias/Clientes.
   ===================================================================== */
function renderCartoes(root){
  const state = Store.get();
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Cadastro simples de cartões de crédito — usado para escolher em qual cartão foi feita uma compra parcelada, em Planejado x Realizado.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormCartao()">+ Novo cartão</button></div>
    </div>
    <div class="card">
      ${state.cartoes.length===0 ? `<div class="empty-state"><div class="ic">💳</div><h3>Nenhum cartão cadastrado</h3><button class="btn btn-primary" onclick="abrirFormCartao()">+ Novo cartão</button></div>` : `
      <table class="data-table">
        <thead><tr><th>Nome</th><th class="num">Compras lançadas</th><th></th></tr></thead>
        <tbody>
          ${[...state.cartoes].sort((a,b)=>a.nome.localeCompare(b.nome)).map(c=>{
            const qtdCompras = state.comprasCartao.filter(cc=>cc.cartaoId===c.id).length;
            return `
            <tr>
              <td data-label="Nome"><b>${escapeHtml(c.nome)}</b></td>
              <td data-label="Compras lançadas" class="num">${qtdCompras}</td>
              <td data-label="" style="text-align:right;">
                <button class="btn-icon" onclick="abrirFormCartao('${c.id}')">✏️</button>
                <button class="btn-icon" onclick="excluirCartao('${c.id}')">🗑️</button>
              </td>
            </tr>
          `;}).join('')}
        </tbody>
      </table>`}
    </div>
  `;
}

function abrirFormCartao(id){
  const item = id ? Store.getCartao(id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} cartão</h3>
    <div class="form-grid single">
      <div class="field"><label>Nome do cartão <span class="req">*</span></label><input type="text" id="cart_nome" value="${item?escapeHtml(item.nome):''}" placeholder="Ex: Nubank PJ"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarCartao(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarCartao(id){
  const nome = txtInput('cart_nome');
  if(!nome){ setErro('cart_nome', true); showToast('Informe o nome do cartão.', 'erro'); return; }
  if(id) Store.updateCartao(id, { nome }); else Store.addCartao({ nome });
  Modal.closeCustom();
  App.rerender();
  showToast('Cartão salvo.');
}
function excluirCartao(id){
  if(!confirmar('Excluir este cartão? As compras já lançadas nele continuam no histórico, só perdem a referência ao cartão.')) return;
  Store.removeCartao(id);
  App.rerender();
}
