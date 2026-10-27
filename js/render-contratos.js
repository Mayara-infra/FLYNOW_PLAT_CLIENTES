/* =====================================================================
   FLYNOW GESTÃO — Tela: Contratos (Etapa 5)
   ---------------------------------------------------------------------
   Um contrato tem uma ou mais parcelas. O valor total do contrato é
   sempre CALCULADO como a soma das parcelas (nunca digitado separado —
   mesmo princípio do valorTotal de uma venda). Cada parcela marcada como
   "recebida" gera automaticamente uma Entrada financeira vinculada —
   exatamente o mesmo padrão já usado em Vendas (venda fiado → recebida
   → entrada). Excluir um contrato nunca apaga as entradas já geradas por
   ele. Uma parcela já paga pode ser EDITADA (pedido da usuária — corrige
   também a Entrada financeira gerada por ela, ver Store.updateParcelaContrato)
   e também REMOVIDA (outro pedido da usuária — remove junto a Entrada
   financeira gerada por ela, ver Store.removeParcelaContrato). Esse
   vínculo com a Entrada (entradas.parcela_contrato_id) só existe para
   parcelas recebidas a partir do ajuste que criou essa coluna — editar ou
   remover uma parcela recebida antes disso ainda funciona, mas avisa que
   não achou a Entrada pra sincronizar/apagar junto.
   ===================================================================== */
const STATUS_CONTRATO = {
  ativo: { label: 'Ativo', badge: 'badge-verde' },
  encerrado: { label: 'Encerrado', badge: 'badge-neutro' },
  cancelado: { label: 'Cancelado', badge: 'badge-erro' },
  inadimplente: { label: 'Inadimplente / atrasado', badge: 'badge-alerta' }
};

function renderContratos(root){
  const state = Store.get();
  const anosDisponiveis = [...new Set(state.contratos.map(c=>new Date(c.data+'T00:00:00').getFullYear()))].sort((a,b)=>b-a);
  const anoFiltro = window._filtroContratosAno || null; // null/undefined = "Todos"
  const contratos = anoFiltro ? state.contratos.filter(c=>new Date(c.data+'T00:00:00').getFullYear()===anoFiltro) : state.contratos;
  const atrasados = Calc.contratosComParcelaAtrasada(contratos);
  const valorTotal = contratos.reduce((s,c)=>s+(Number(c.valor)||0), 0);
  const valorRecebido = contratos.reduce((s,c)=>s+Calc.contratoResumo(c).valorRecebido, 0);
  const valorPendente = contratos.reduce((s,c)=>s+Calc.contratoResumo(c).valorPendente, 0);
  const contratosAtivos = contratos.filter(c=>c.status==='ativo').length;

  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Contratos com parcelas — cada parcela marcada como recebida gera automaticamente uma entrada financeira (o mesmo vínculo que já existe entre Vendas e Entradas).</p>
      <div class="field" style="margin:0;max-width:140px;">
        <label>Ano</label>
        <select id="ctr_filtroAno" onchange="mudarFiltroContratosAno()">
          <option value="">Todos</option>
          ${anosDisponiveis.map(a=>`<option value="${a}" ${anoFiltro===a?'selected':''}>${a}</option>`).join('')}
        </select>
      </div>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormContrato()">+ Novo contrato</button></div>
    </div>

    ${atrasados.length>0 ? `<div class="note-box warn"><span class="icon">⚠️</span><span>${atrasados.length} contrato(s) com parcela(s) vencida(s) e ainda não recebida(s). Confira em "Ver parcelas".</span></div>` : ''}

    <div class="kpi-grid">
      <div class="kpi-tile highlight"><div class="lbl">Valor total contratado</div><div class="val">${fmtBRL(valorTotal)}</div></div>
      <div class="kpi-tile"><div class="lbl">Já recebido</div><div class="val">${fmtBRL(valorRecebido)}</div></div>
      <div class="kpi-tile ${valorPendente>0?'warn':''}"><div class="lbl">A receber</div><div class="val">${fmtBRL(valorPendente)}</div></div>
      <div class="kpi-tile"><div class="lbl">Contratos ativos</div><div class="val">${contratosAtivos}</div></div>
      <div class="kpi-tile"><div class="lbl">Nº de contratos${anoFiltro?` (${anoFiltro})`:' (geral)'}</div><div class="val">${contratos.length}</div></div>
    </div>

    <div class="card" id="cardContratos"></div>
  `;
  renderListaContratos(contratos);
}

function mudarFiltroContratosAno(){
  const valor = document.getElementById('ctr_filtroAno').value;
  window._filtroContratosAno = valor ? parseInt(valor, 10) : null;
  App.rerender();
}

function renderListaContratos(contratosFiltrados){
  const state = Store.get();
  const card = document.getElementById('cardContratos');
  if(!card) return;
  const contratos = [...(contratosFiltrados || state.contratos)].sort((a,b)=>b.data.localeCompare(a.data));
  if(contratos.length===0){
    const temOutros = state.contratos.length>0;
    card.innerHTML = `<div class="empty-state"><div class="ic">📄</div><h3>${temOutros ? 'Nenhum contrato neste ano' : 'Nenhum contrato cadastrado'}</h3><button class="btn btn-primary" onclick="abrirFormContrato()">+ Novo contrato</button></div>`;
    return;
  }
  card.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Data</th><th>Cliente</th><th class="num">Valor</th><th class="num">Recebido</th><th class="num">Falta receber</th><th>Status</th><th>Início</th><th>Fim</th><th>Parcelas</th><th></th></tr></thead>
      <tbody>
        ${contratos.map(c=>{
          const cliente = c.clienteId ? state.clientes.find(cl=>cl.id===c.clienteId) : null;
          const resumo = Calc.contratoResumo(c);
          const info = STATUS_CONTRATO[c.status] || STATUS_CONTRATO.ativo;
          return `
          <tr>
            <td data-label="Data">${fmtData(c.data+'T00:00:00')}</td>
            <td data-label="Cliente">${cliente?escapeHtml(cliente.nome):'<span class="small-muted">—</span>'}</td>
            <td data-label="Valor" class="num"><b>${fmtBRL(c.valor)}</b></td>
            <td data-label="Recebido" class="num">${fmtBRL(resumo.valorRecebido)}</td>
            <td data-label="Falta receber" class="num">${resumo.valorPendente>0 ? `<span style="color:var(--alerta);font-weight:600;">${fmtBRL(resumo.valorPendente)}</span>` : fmtBRL(0)}</td>
            <td data-label="Status"><span class="badge ${info.badge}">${info.label}</span></td>
            <td data-label="Início">${c.dataInicio?fmtData(c.dataInicio+'T00:00:00'):'—'}</td>
            <td data-label="Fim">${c.dataFim?fmtData(c.dataFim+'T00:00:00'):'—'}</td>
            <td data-label="Parcelas">${resumo.pagas}/${resumo.totalParcelas} pagas${resumo.atrasadas>0?` <span class="badge badge-alerta">⚠️ ${resumo.atrasadas} atrasada(s)</span>`:''}</td>
            <td data-label="" style="text-align:right;">
              <button class="btn btn-secondary btn-sm" onclick="abrirParcelasContrato('${c.id}')">Ver parcelas</button>
              <button class="btn-icon" title="Relatório de pagamento (PDF, pra mandar pro cliente)" onclick="gerarPDFRelatorioContrato('${c.id}')">📄</button>
              <button class="btn-icon" onclick="abrirFormContrato('${c.id}')">✏️</button>
              <button class="btn-icon" onclick="excluirContrato('${c.id}')">🗑️</button>
            </td>
          </tr>
        `;}).join('')}
      </tbody>
    </table>
  `;
}

/* ---------------------------- FORMULÁRIO DE CONTRATO (cabeçalho) ---------------------------- */
function abrirFormContrato(id){
  const item = id ? Store.getContrato(id) : null;
  const state = Store.get();
  if(!item){
    window._contratoParcelas = [_contrato_linhaPadrao(1)];
  }
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} contrato</h3>
    <div class="form-grid">
      <div class="field"><label>Data <span class="req">*</span></label><input type="date" id="ctr_data" value="${item?item.data:new Date().toISOString().substring(0,10)}"></div>
      <div class="field">
        <label>Cliente <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <select id="ctr_cliente">
          <option value="">Sem cliente identificado</option>
          ${state.clientes.map(c=>`<option value="${c.id}" ${item&&item.clienteId===c.id?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Status</label>
        <select id="ctr_status">
          ${Object.entries(STATUS_CONTRATO).map(([v,info])=>`<option value="${v}" ${(item?item.status===v:v==='ativo')?'selected':''}>${info.label}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>Data de início</label><input type="date" id="ctr_dataInicio" value="${item&&item.dataInicio?item.dataInicio:''}"></div>
      <div class="field"><label>Data de fim</label><input type="date" id="ctr_dataFim" value="${item&&item.dataFim?item.dataFim:''}"></div>
      <div class="field single"><label>Observações</label><input type="text" id="ctr_observacoes" value="${item?escapeHtml(item.observacoes):''}" placeholder="Opcional"></div>
    </div>

    ${!item ? `
    <div class="card-header" style="margin-top:14px;"><h2 style="font-size:15px;">Parcelas</h2><div class="actions"><button class="btn btn-secondary btn-sm" onclick="_contrato_addParcela()">+ Adicionar parcela</button></div></div>
    <div id="contratoParcelasContainer"></div>
    <div class="kpi-tile highlight" style="max-width:260px;margin-top:10px;"><div class="lbl">Valor total do contrato</div><div class="val" id="contratoTotalDisplay">${fmtBRL(0)}</div></div>
    ` : `<div class="note-box info" style="margin-top:14px;"><span class="icon">ℹ️</span><span>As parcelas deste contrato são gerenciadas em "Ver parcelas", na listagem — aqui você só edita os dados gerais do contrato.</span></div>`}

    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarContrato(${item?`'${item.id}'`:'null'})">${item?'Salvar':'Registrar contrato'}</button>
    </div>
  `;
  Modal.openCustom(html);
  if(!item) _contrato_rerenderParcelas();
}

function salvarContrato(id){
  const data = document.getElementById('ctr_data').value;
  if(!data){ showToast('Informe a data do contrato.', 'erro'); return; }
  const dados = {
    data,
    clienteId: document.getElementById('ctr_cliente').value || null,
    status: document.getElementById('ctr_status').value,
    dataInicio: document.getElementById('ctr_dataInicio').value || null,
    dataFim: document.getElementById('ctr_dataFim').value || null,
    observacoes: txtInput('ctr_observacoes')
  };
  if(id){
    Store.updateContrato(id, dados);
  }else{
    const parcelasValidas = (window._contratoParcelas||[]).filter(p=>p.valor>0 && p.dataPrevista);
    if(parcelasValidas.length===0){ showToast('Adicione pelo menos uma parcela com valor maior que zero e data prevista.', 'erro'); return; }
    dados.parcelas = parcelasValidas;
    Store.addContrato(dados);
  }
  Modal.closeCustom();
  App.rerender();
  showToast('Contrato salvo.');
}

function excluirContrato(id){
  if(!confirmar('Excluir este contrato? As entradas financeiras já geradas pelas parcelas recebidas não são apagadas automaticamente — você pode removê-las separadamente em Entradas, se quiser.')) return;
  Store.removeContrato(id);
  App.rerender();
}

/* ---------------------------- LINHAS DINÂMICAS DE PARCELA (contrato novo) ---------------------------- */
function _contrato_linhaPadrao(numero){
  return { numero, valor: 0, dataPrevista: new Date().toISOString().substring(0,10) };
}
function _contrato_addParcela(){
  window._contratoParcelas.push(_contrato_linhaPadrao(window._contratoParcelas.length+1));
  _contrato_rerenderParcelas();
}
function _contrato_removerParcela(idx){
  window._contratoParcelas.splice(idx, 1);
  window._contratoParcelas.forEach((p,i)=>{ p.numero = i+1; });
  _contrato_rerenderParcelas();
}
function _contrato_setCampo(idx, campo, valor){
  const linha = window._contratoParcelas[idx];
  if(!linha) return;
  if(campo==='valor'){ linha.valor = parseFloat(valor) || 0; }
  else{ linha[campo] = valor; }
  _contrato_atualizarTotal();
}
function _contrato_atualizarTotal(){
  const total = (window._contratoParcelas||[]).reduce((s,p)=>s+(Number(p.valor)||0), 0);
  const el = document.getElementById('contratoTotalDisplay');
  if(el) el.textContent = fmtBRL(total);
}
function _contrato_rerenderParcelas(){
  const container = document.getElementById('contratoParcelasContainer');
  if(!container) return;
  container.innerHTML = window._contratoParcelas.map((p, idx)=>`
    <div class="item-row" style="grid-template-columns:0.6fr 1fr 1fr auto;flex-wrap:wrap;">
      <div class="small-muted" style="align-self:center;">Parcela ${p.numero}</div>
      <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" value="${p.valor}" oninput="_contrato_setCampo(${idx},'valor',this.value)"></div>
      <input type="date" value="${p.dataPrevista}" onchange="_contrato_setCampo(${idx},'dataPrevista',this.value)">
      <button class="btn-icon" onclick="_contrato_removerParcela(${idx})" ${window._contratoParcelas.length<=1?'disabled':''}>🗑️</button>
    </div>
  `).join('');
  _contrato_atualizarTotal();
}

/* ---------------------------- PARCELAS DE UM CONTRATO JÁ EXISTENTE ---------------------------- */
// Pedido da usuária: editar valor/data de uma parcela sem precisar excluir e
// recriar. `window._parcelaEditandoId` guarda a parcela em edição inline (ou
// null); reseta sozinho ao abrir as parcelas de um contrato DIFERENTE, mas
// se preserva entre os re-renders do mesmo contrato (editar/salvar/cancelar
// chamam abrirParcelasContrato de novo, para o modal recarregar refletindo
// o estado atual).
window._parcelaEditandoId = window._parcelaEditandoId || null;
window._parcelaEditandoContratoId = window._parcelaEditandoContratoId || null;

function abrirParcelasContrato(contratoId){
  const contrato = Store.getContrato(contratoId);
  if(!contrato) return;
  if(window._parcelaEditandoContratoId !== contratoId){ window._parcelaEditandoId = null; }
  window._parcelaEditandoContratoId = contratoId;
  const state = Store.get();
  const cliente = contrato.clienteId ? state.clientes.find(c=>c.id===contrato.clienteId) : null;
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Parcelas do contrato${cliente?` — ${escapeHtml(cliente.nome)}`:''}</h3>
    <table class="data-table">
      <thead><tr><th>Nº</th><th class="num">Valor</th><th>Data prevista</th><th>Status</th><th>Recebida em</th><th></th></tr></thead>
      <tbody>
        ${contrato.parcelas.slice().sort((a,b)=>a.numero-b.numero).map(p=>{
          const atrasada = p.status!=='pago' && p.dataPrevista && new Date(p.dataPrevista+'T00:00:00')<hoje;
          if(window._parcelaEditandoId === p.id){
            // Pedido da usuária — parcela já recebida edita valor + data de
            // RECEBIMENTO (a "data prevista" já perdeu o sentido depois de
            // paga); parcela pendente continua editando valor + data prevista.
            if(p.status==='pago'){
              return `
              <tr>
                <td data-label="Nº">${p.numero}</td>
                <td data-label="Valor" class="num"><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="edtParcelaValor_${p.id}" value="${p.valor}" style="width:100px;"></div></td>
                <td data-label="Data prevista">${p.dataPrevista?fmtData(p.dataPrevista+'T00:00:00'):'—'}</td>
                <td data-label="Status"><span class="badge badge-verde">Recebida</span></td>
                <td data-label="Recebida em"><input type="date" id="edtParcelaDataRecebimento_${p.id}" value="${p.dataRecebimento||''}" style="width:135px;"></td>
                <td data-label="" style="text-align:right;">
                  <button class="btn btn-primary btn-sm" onclick="salvarEdicaoParcela('${contratoId}','${p.id}')">Salvar</button>
                  <button class="btn btn-secondary btn-sm" onclick="cancelarEdicaoParcela('${contratoId}')">Cancelar</button>
                  <div class="small-muted" style="font-size:11px;margin-top:4px;">Corrige também a entrada financeira gerada por ela.</div>
                </td>
              </tr>`;
            }
            return `
            <tr>
              <td data-label="Nº">${p.numero}</td>
              <td data-label="Valor" class="num"><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="edtParcelaValor_${p.id}" value="${p.valor}" style="width:100px;"></div></td>
              <td data-label="Data prevista" colspan="2"><input type="date" id="edtParcelaData_${p.id}" value="${p.dataPrevista||''}"></td>
              <td data-label="" colspan="2" style="text-align:right;">
                <button class="btn btn-primary btn-sm" onclick="salvarEdicaoParcela('${contratoId}','${p.id}')">Salvar</button>
                <button class="btn btn-secondary btn-sm" onclick="cancelarEdicaoParcela('${contratoId}')">Cancelar</button>
              </td>
            </tr>`;
          }
          return `
          <tr>
            <td data-label="Nº">${p.numero}</td>
            <td data-label="Valor" class="num">${fmtBRL(p.valor)}</td>
            <td data-label="Data prevista">${p.dataPrevista?fmtData(p.dataPrevista+'T00:00:00'):'—'}</td>
            <td data-label="Status"><span class="badge ${p.status==='pago'?'badge-verde':(atrasada?'badge-alerta':'badge-neutro')}">${p.status==='pago'?'Recebida':(atrasada?'Atrasada':'Pendente')}</span></td>
            <td data-label="Recebida em">${p.dataRecebimento?fmtData(p.dataRecebimento+'T00:00:00'):'—'}</td>
            <td data-label="" style="text-align:right;">
              ${p.status!=='pago' ? `
                <div style="display:flex;gap:4px;align-items:center;justify-content:flex-end;flex-wrap:wrap;">
                  <input type="date" id="dataRecebParcela_${p.id}" value="${new Date().toISOString().substring(0,10)}" style="width:135px;" title="Data em que a parcela foi recebida (nem sempre é hoje)">
                  <button class="btn btn-secondary btn-sm" onclick="confirmarRecebimentoParcela('${contratoId}','${p.id}')">Marcar recebida</button>
                  <button class="btn-icon" title="Editar parcela" onclick="editarParcelaContrato('${contratoId}','${p.id}')">✏️</button>
                  <button class="btn-icon" title="Excluir parcela" onclick="removerParcelaContrato('${contratoId}','${p.id}')">🗑️</button>
                </div>
              ` : `
                <button class="btn-icon" title="Editar parcela recebida (corrige também a entrada financeira gerada por ela)" onclick="editarParcelaContrato('${contratoId}','${p.id}')">✏️</button>
                <button class="btn-icon" title="Excluir parcela recebida (exclui também a entrada financeira gerada por ela)" onclick="removerParcelaContrato('${contratoId}','${p.id}')">🗑️</button>
              `}
            </td>
          </tr>
        `;}).join('')}
      </tbody>
    </table>
    <div class="card-header" style="margin-top:10px;"><h2 style="font-size:14px;">Adicionar nova parcela</h2></div>
    <div class="item-row" style="grid-template-columns:1fr 1fr auto;flex-wrap:wrap;">
      <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="ctrNovaParcelaValor" placeholder="Valor"></div>
      <input type="date" id="ctrNovaParcelaData" value="${new Date().toISOString().substring(0,10)}">
      <button class="btn btn-secondary btn-sm" onclick="adicionarParcelaContrato('${contratoId}')">+ Adicionar</button>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="gerarPDFRelatorioContrato('${contratoId}')">📄 Relatório de pagamento</button>
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Fechar</button>
    </div>
  `;
  Modal.openCustom(html);
}

function editarParcelaContrato(contratoId, parcelaId){
  window._parcelaEditandoId = parcelaId;
  abrirParcelasContrato(contratoId);
}
function cancelarEdicaoParcela(contratoId){
  window._parcelaEditandoId = null;
  abrirParcelasContrato(contratoId);
}
function salvarEdicaoParcela(contratoId, parcelaId){
  const valor = numInput('edtParcelaValor_'+parcelaId);
  const dataPrevistaEl = document.getElementById('edtParcelaData_'+parcelaId);
  const dataRecebimentoEl = document.getElementById('edtParcelaDataRecebimento_'+parcelaId);
  const dados = { valor };
  if(dataPrevistaEl) dados.dataPrevista = dataPrevistaEl.value;
  if(dataRecebimentoEl) dados.dataRecebimento = dataRecebimentoEl.value;
  const dataInformada = dataPrevistaEl ? dados.dataPrevista : (dataRecebimentoEl ? dados.dataRecebimento : '');
  if(!(valor>0) || !dataInformada){ showToast('Informe um valor válido e a data.', 'erro'); return; }
  const r = Store.updateParcelaContrato(contratoId, parcelaId, dados);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  window._parcelaEditandoId = null;
  App.rerender();
  abrirParcelasContrato(contratoId);
  // Pedido da usuária — editar uma parcela já recebida também corrige a
  // entrada financeira gerada por ela; avisa quando isso NÃO foi possível
  // (parcela recebida antes deste ajuste, sem o vínculo salvo na época).
  if(r.eraPago && !r.entradaAtualizada){
    showToast('Parcela atualizada. Não encontrei a entrada financeira gerada por ela (foi recebida antes desta atualização) — se precisar, corrija o valor/data dela manualmente em Entradas.', 'erro');
  }else if(r.eraPago){
    showToast('Parcela e a entrada financeira vinculada foram atualizadas.');
  }else{
    showToast('Parcela atualizada.');
  }
}

function confirmarRecebimentoParcela(contratoId, parcelaId){
  const inputData = document.getElementById('dataRecebParcela_'+parcelaId);
  const dataRecebimento = inputData ? inputData.value : '';
  if(!dataRecebimento){ showToast('Informe a data de recebimento.', 'erro'); return; }
  if(!confirmar(`Confirmar recebimento desta parcela em ${fmtData(dataRecebimento+'T00:00:00')}? Isso vai gerar a entrada financeira correspondente com essa data.`)) return;
  Store.marcarParcelaRecebida(contratoId, parcelaId, dataRecebimento);
  App.rerender();
  abrirParcelasContrato(contratoId);
  showToast('Recebimento confirmado.');
}

function removerParcelaContrato(contratoId, parcelaId){
  // Pedido da usuária — excluir também tem que funcionar numa parcela já
  // recebida (antes só editar tinha sido liberado). Como isso apaga
  // também a entrada financeira gerada por ela, o texto de confirmação
  // avisa disso especificamente quando a parcela já está paga.
  const contrato = Store.getContrato(contratoId);
  const parcela = contrato ? contrato.parcelas.find(p=>p.id===parcelaId) : null;
  const eraPago = !!(parcela && parcela.status === 'pago');
  const msg = eraPago
    ? 'Esta parcela já foi recebida. Remover ela também vai excluir a entrada financeira gerada automaticamente por ela em Entradas (se ainda existir). Remover mesmo assim?'
    : 'Remover esta parcela do contrato?';
  if(!confirmar(msg)) return;
  const r = Store.removeParcelaContrato(contratoId, parcelaId);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  abrirParcelasContrato(contratoId);
  // Mesmo padrão de aviso usado em salvarEdicaoParcela — avisa quando a
  // entrada vinculada não foi encontrada (parcela recebida antes do ajuste
  // que criou esse vínculo, ver sql/024).
  if(r.eraPago && !r.entradaRemovida){
    showToast('Parcela removida. Não encontrei a entrada financeira gerada por ela (foi recebida antes desta atualização) — se ela existir, exclua manualmente em Entradas.', 'erro');
  }else if(r.eraPago){
    showToast('Parcela e a entrada financeira vinculada foram removidas.');
  }else{
    showToast('Parcela removida.');
  }
}

function adicionarParcelaContrato(contratoId){
  const valor = numInput('ctrNovaParcelaValor');
  const dataPrevista = document.getElementById('ctrNovaParcelaData').value;
  if(!(valor>0) || !dataPrevista){ showToast('Informe um valor válido e a data prevista da parcela.', 'erro'); return; }
  Store.addParcelaContrato(contratoId, { valor, dataPrevista });
  App.rerender();
  abrirParcelasContrato(contratoId);
  showToast('Parcela adicionada.');
}
