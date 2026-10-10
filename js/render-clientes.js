/* =====================================================================
   FLYNOW GESTÃO — Tela: Clientes (Etapa 3)
   ===================================================================== */
window._buscaClientes = window._buscaClientes || '';

function renderClientes(root){
  const state = Store.get();
  window._buscaClientes = '';
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Cadastro simples de clientes — usado para identificar quem comprou em cada venda.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormCliente()">+ Novo cliente</button></div>
    </div>
    <div class="field" style="max-width:320px;margin-bottom:12px;">
      <input type="text" id="cli_busca" placeholder="🔎 Buscar cliente pelo nome..." value="${escapeHtml(window._buscaClientes)}" oninput="mudarBuscaClientes(this.value)">
    </div>
    <div class="card" id="cardClientes"></div>
  `;
  renderListaClientes();
}

function mudarBuscaClientes(valor){
  window._buscaClientes = valor || '';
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
  // Ajuste — a lista de Clientes continua ordenada por valor faturado
  // (recurso de ranking já existente e confirmado antes) mesmo depois do
  // pedido de ordem alfabética nas demais telas; a busca por nome entra
  // por cima desse ranking, sem substituí-lo.
  const clientesOrdenados = [...state.clientes].sort((a,b)=>
    Calc.faturamentoPorCliente(b.id, state.vendas, state.contratos, state.entradas) - Calc.faturamentoPorCliente(a.id, state.vendas, state.contratos, state.entradas)
  );
  const busca = semAcento(window._buscaClientes);
  const clientesFiltrados = busca ? clientesOrdenados.filter(c=>semAcento(c.nome).includes(busca)) : clientesOrdenados;

  if(clientesFiltrados.length===0){
    card.innerHTML = `<p class="small-muted">Nenhum cliente encontrado para "${escapeHtml(window._buscaClientes)}".</p>`;
    return;
  }

  card.innerHTML = `
    <p class="small-muted" style="margin-bottom:10px;">"Valor faturado" é o total de Entradas já recebidas desse cliente (vendas pagas, parcelas de contrato já recebidas e entradas avulsas lançadas com ele selecionado) — NÃO inclui vendas fiado ainda não recebidas nem parcelas de contrato ainda pendentes, já que esse dinheiro ainda não entrou.</p>
    <table class="data-table">
      <thead><tr><th>Nome</th><th>Telefone</th><th>Observações</th><th class="num">Valor faturado</th><th></th></tr></thead>
      <tbody>
        ${clientesFiltrados.map(c=>{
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
    <h4 style="margin:18px 0 10px;">Endereço (opcional — aparece no orçamento/PDF)</h4>
    <div class="form-grid">
      <div class="field" style="grid-column:1/-1;"><label>Rua / Logradouro</label><input type="text" id="cli_enderecoRua" value="${item?escapeHtml(item.enderecoRua):''}"></div>
      <div class="field"><label>Número</label><input type="text" id="cli_enderecoNumero" value="${item?escapeHtml(item.enderecoNumero):''}"></div>
      <div class="field"><label>Complemento</label><input type="text" id="cli_enderecoComplemento" value="${item?escapeHtml(item.enderecoComplemento):''}" placeholder="Apto, bloco, etc."></div>
      <div class="field"><label>Bairro</label><input type="text" id="cli_enderecoBairro" value="${item?escapeHtml(item.enderecoBairro):''}"></div>
      <div class="field"><label>Cidade</label><input type="text" id="cli_enderecoCidade" value="${item?escapeHtml(item.enderecoCidade):''}"></div>
      <div class="field"><label>Estado (UF)</label><input type="text" id="cli_enderecoEstado" maxlength="2" style="text-transform:uppercase;" value="${item?escapeHtml(item.enderecoEstado):''}" placeholder="Ex: SP"></div>
      <div class="field"><label>CEP</label><input type="text" id="cli_enderecoCep" value="${item?escapeHtml(item.enderecoCep):''}"></div>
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
  const dados = {
    nome, telefone: txtInput('cli_telefone'), observacoes: txtInput('cli_observacoes'),
    enderecoRua: txtInput('cli_enderecoRua'), enderecoNumero: txtInput('cli_enderecoNumero'),
    enderecoComplemento: txtInput('cli_enderecoComplemento'), enderecoBairro: txtInput('cli_enderecoBairro'),
    enderecoCidade: txtInput('cli_enderecoCidade'), enderecoEstado: (txtInput('cli_enderecoEstado')||'').toUpperCase(),
    enderecoCep: txtInput('cli_enderecoCep')
  };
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
