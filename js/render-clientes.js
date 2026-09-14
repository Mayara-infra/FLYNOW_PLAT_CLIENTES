/* =====================================================================
   FLYNOW GESTÃO — Tela: Clientes (Etapa 3)
   ===================================================================== */
function renderClientes(root){
  const state = Store.get();
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Cadastro simples de clientes — usado para identificar quem comprou em cada venda.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormCliente()">+ Novo cliente</button></div>
    </div>
    <div class="card" id="cardClientes"></div>
  `;
  renderListaClientes();
}

function renderListaClientes(){
  const state = Store.get();
  const card = document.getElementById('cardClientes');
  if(!card) return;
  if(state.clientes.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">🧑‍🤝‍🧑</div><h3>Nenhum cliente cadastrado</h3><button class="btn btn-primary" onclick="abrirFormCliente()">+ Novo cliente</button></div>`;
    return;
  }
  const clientesOrdenados = [...state.clientes].sort((a,b)=>
    Calc.faturamentoPorCliente(b.id, state.vendas, state.contratos, state.entradas) - Calc.faturamentoPorCliente(a.id, state.vendas, state.contratos, state.entradas)
  );

  card.innerHTML = `
    <p class="small-muted" style="margin-bottom:10px;">"Valor faturado" é o total histórico vendido/contratado/recebido com o cliente (soma de todas as vendas + valor total dos contratos vinculados a ele + entradas avulsas lançadas com ele selecionado) — inclui vendas fiado ainda não recebidas e parcelas de contrato ainda pendentes, então não é o mesmo que "dinheiro já em caixa".</p>
    <table class="data-table">
      <thead><tr><th>Nome</th><th>Telefone</th><th>Observações</th><th class="num">Valor faturado</th><th></th></tr></thead>
      <tbody>
        ${clientesOrdenados.map(c=>{
          const faturado = Calc.faturamentoPorCliente(c.id, state.vendas, state.contratos, state.entradas);
          return `
          <tr>
            <td data-label="Nome"><b>${escapeHtml(c.nome)}</b></td>
            <td data-label="Telefone">${escapeHtml(c.telefone)||'—'}</td>
            <td data-label="Observações">${escapeHtml(c.observacoes)||'—'}</td>
            <td data-label="Valor faturado" class="num">${faturado>0 ? fmtBRL(faturado) : '<span class="small-muted">—</span>'}</td>
            <td data-label="" style="text-align:right;">
              <button class="btn-icon" onclick="abrirFormCliente('${c.id}')">✏️</button>
              <button class="btn-icon" onclick="excluirCliente('${c.id}')">🗑️</button>
            </td>
          </tr>
        `;}).join('')}
      </tbody>
    </table>
  `;
}

function abrirFormCliente(id){
  const item = id ? Store.getCliente(id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} cliente</h3>
    <div class="form-grid single">
      <div class="field"><label>Nome <span class="req">*</span></label><input type="text" id="cli_nome" value="${item?escapeHtml(item.nome):''}"></div>
      <div class="field"><label>Telefone</label><input type="text" id="cli_telefone" value="${item?escapeHtml(item.telefone):''}" placeholder="Opcional"></div>
      <div class="field"><label>Observações</label><input type="text" id="cli_observacoes" value="${item?escapeHtml(item.observacoes):''}" placeholder="Opcional"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarCliente(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarCliente(id){
  const nome = txtInput('cli_nome');
  if(!nome){ setErro('cli_nome', true); showToast('Informe o nome do cliente.', 'erro'); return; }
  const dados = { nome, telefone: txtInput('cli_telefone'), observacoes: txtInput('cli_observacoes') };
  if(id) Store.updateCliente(id, dados); else Store.addCliente(dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Cliente salvo.');
}
function excluirCliente(id){
  if(!confirmar('Excluir este cliente? As vendas já registradas para ele continuam no histórico, só perdem a referência ao cliente.')) return;
  Store.removeCliente(id);
  App.rerender();
}
