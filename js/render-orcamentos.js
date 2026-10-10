/* =====================================================================
   FLYNOW GESTÃO — "Vendas" (Orçamentos), Fase 4, parte 85
   ---------------------------------------------------------------------
   Pedido da Mayara: "dentro do fluxo de caixa quero incluir uma aba
   vendas, porque tipo: se um cliente vem me comprar vários itens, eu
   abro tipo a venda, escolho vários produtos (fica tipo um orçamento,
   nome da empresa, nome do cliente e seus dados, os itens, quantidade +
   preço de cada um e preço total, e dai eu consiga imprimir um
   documento (orçamento) para enviar para o cliente, com data de
   validade, data de entrega, valor do frete)."

   Decidido com a Mayara (antes de construir): o orçamento tem status
   (rascunho → enviado → aprovado/recusado) e, ao ser aprovado, vira uma
   venda de verdade com 1 clique — reaproveitando Store.addVenda, que já
   desconta estoque e gera a Entrada financeira (ver Store.aprovarOrcamento
   em js/store.js). Esta tela NUNCA mexe em estoque/caixa sozinha antes
   da aprovação — é só um documento/rascunho até lá.

   Rota própria "orcamentos" (não "vendas" — esse nome já é um alias
   morto que só reaproveita a tela de Entradas, ver js/app.js), rotulada
   "Vendas" no menu, dentro do grupo "Fluxo de Caixa".
   ===================================================================== */

/* ---------------------------- LISTA ---------------------------- */
window._buscaOrcamentos = window._buscaOrcamentos || '';
window._filtroStatusOrcamentos = window._filtroStatusOrcamentos || 'todos';

const ORCAMENTO_STATUS_LABEL = {
  rascunho: 'Rascunho', enviado: 'Enviado', aprovado: 'Aprovado', recusado: 'Recusado'
};
const ORCAMENTO_STATUS_BADGE_CLASSE = {
  rascunho: 'badge-neutro', enviado: 'badge-info', aprovado: 'badge-verde', recusado: 'badge-erro'
};
function _orcamentoBadgeStatusHtml(status){
  const classe = ORCAMENTO_STATUS_BADGE_CLASSE[status] || 'badge-neutro';
  const label = ORCAMENTO_STATUS_LABEL[status] || status;
  return `<span class="badge ${classe}">${escapeHtml(label)}</span>`;
}
function _orcamentoTotal(o){
  return (o.itens||[]).reduce((s,it)=>s + (it.quantidade*it.precoUnitario), 0) + (o.frete||0);
}
function _orcamentoVencido(o){
  if(!o.dataValidade) return false;
  if(o.status!=='rascunho' && o.status!=='enviado') return false;
  return o.dataValidade < new Date().toISOString().substring(0,10);
}

function renderOrcamentos(root){
  window._buscaOrcamentos = '';
  window._filtroStatusOrcamentos = 'todos';
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Monte um orçamento com vários produtos para um cliente — imprima/gere o PDF pra enviar, e aprove quando ele fechar negócio: vira venda de verdade na hora (desconta estoque e já lança no Fluxo de Caixa).</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormOrcamento()">+ Novo orçamento</button></div>
    </div>
    <div class="toolbar-row" style="margin-bottom:12px;">
      <div class="field" style="margin:0;max-width:320px;flex:1;">
        <input type="text" id="orc_busca" placeholder="🔎 Buscar por cliente ou nº..." value="${escapeHtml(window._buscaOrcamentos)}" oninput="mudarBuscaOrcamentos(this.value)">
      </div>
      <div class="field" style="margin:0;min-width:190px;">
        <select id="orc_filtroStatus" onchange="mudarFiltroStatusOrcamentos(this.value)">
          <option value="todos">Todos os status</option>
          <option value="rascunho">Rascunho</option>
          <option value="enviado">Enviado</option>
          <option value="aprovado">Aprovado</option>
          <option value="recusado">Recusado</option>
        </select>
      </div>
    </div>
    <div class="card" id="cardOrcamentos"></div>
    <div class="card" id="cardOrcamentosArquivados" style="margin-top:14px;"></div>
  `;
  renderListaOrcamentos();
  renderListaOrcamentosArquivados();
}

function mudarBuscaOrcamentos(valor){
  window._buscaOrcamentos = valor || '';
  renderListaOrcamentos();
}
function mudarFiltroStatusOrcamentos(valor){
  window._filtroStatusOrcamentos = valor || 'todos';
  renderListaOrcamentos();
}

function renderListaOrcamentos(){
  const state = Store.get();
  const card = document.getElementById('cardOrcamentos');
  if(!card) return;
  if(state.orcamentos.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">🧾</div><h3>Nenhum orçamento criado ainda</h3><p class="small-muted">Monte um orçamento com vários produtos pra um cliente, imprima/gere o PDF pra enviar, e aprove quando ele fechar — vira venda de verdade na hora.</p><button class="btn btn-primary" onclick="abrirFormOrcamento()">+ Novo orçamento</button></div>`;
    return;
  }
  const clientesPorId = Object.fromEntries(state.clientes.map(c=>[c.id,c]));
  const filtroStatus = window._filtroStatusOrcamentos || 'todos';
  const busca = semAcento(window._buscaOrcamentos);
  // Fase 4, parte 88 — orçamento arquivado some desta lista ativa, igual ao
  // padrão já usado em Produtos (ver renderListaFichas); tem seção própria,
  // recolhida por padrão, logo abaixo (ver renderListaOrcamentosArquivados).
  const filtrados = state.orcamentos
    .filter(o => !o.arquivado)
    .filter(o => filtroStatus==='todos' || o.status===filtroStatus)
    .filter(o => {
      if(!busca) return true;
      const cliente = o.clienteId ? clientesPorId[o.clienteId] : null;
      const alvo = semAcento(`${o.numero} ${cliente?cliente.nome:''}`);
      return alvo.includes(busca);
    });
  if(filtrados.length===0){
    card.innerHTML = `<p class="small-muted">Nenhum orçamento encontrado${window._buscaOrcamentos?` para "${escapeHtml(window._buscaOrcamentos)}"`:''}.</p>`;
    return;
  }
  card.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Nº</th><th>Cliente</th><th>Emissão</th><th>Validade</th><th class="num">Total</th><th>Status</th><th></th></tr></thead>
      <tbody>
        ${filtrados.map(o=>{
          const cliente = o.clienteId ? clientesPorId[o.clienteId] : null;
          const vencido = _orcamentoVencido(o);
          return `
          <tr style="cursor:pointer;" onclick="App.navigate('orcamentos','${o.id}')">
            <td data-label="Nº"><b>${o.numero}</b></td>
            <td data-label="Cliente">${cliente?escapeHtml(cliente.nome):'<span class="small-muted">Sem cliente</span>'}</td>
            <td data-label="Emissão">${fmtData(o.dataEmissao)}</td>
            <td data-label="Validade">${o.dataValidade?fmtData(o.dataValidade):'<span class="small-muted">—</span>'}${vencido?' <span class="badge badge-alerta" title="Data de validade já passou">vencido</span>':''}</td>
            <td data-label="Total" class="num">${fmtBRL(_orcamentoTotal(o))}</td>
            <td data-label="Status">${_orcamentoBadgeStatusHtml(o.status)}</td>
            <td data-label="" style="text-align:right;white-space:nowrap;" onclick="event.stopPropagation();">
              <button class="btn-icon" title="Arquivar" onclick="arquivarOrcamento('${o.id}')">📦</button>
              <button class="btn-icon" title="Excluir" onclick="excluirOrcamento('${o.id}')">🗑️</button>
            </td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  `;
}

/** Cria o orçamento (só cabeçalho — itens são adicionados na tela de detalhe, mesmo padrão de Combos). */
function abrirFormOrcamento(){
  const state = Store.get();
  const hoje = new Date().toISOString().substring(0,10);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Novo orçamento</h3>
    <div class="form-grid single">
      <div class="field">
        <label>Cliente <span class="req">*</span></label>
        ${state.clientes.length===0 ? `
          <div class="note-box info"><span class="icon">ℹ️</span><span>Você ainda não tem clientes cadastrados. <a href="#" onclick="Modal.closeCustom();App.navigate('clientes');return false;">Cadastre um cliente</a> antes de montar o orçamento.</span></div>
        ` : `
          <select id="ofc_clienteId">
            <option value="">Selecione o cliente...</option>
            ${state.clientes.map(c=>`<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
          </select>
        `}
      </div>
      <div class="field">
        <label>Data de validade <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="date" id="ofc_dataValidade" min="${hoje}">
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Até quando os preços deste orçamento valem. Aparece no PDF — deixe em branco se não quiser mostrar prazo.</span></span>
      </div>
      <div class="field">
        <label>Data de entrega prevista <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="date" id="ofc_dataEntregaPrevista">
      </div>
      <div class="field">
        <label>Frete <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="ofc_frete" value="0,00" placeholder="0,00"></div>
      </div>
      <div class="field">
        <label>Observações <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <textarea id="ofc_observacoes" rows="2" placeholder="Ex: condições de pagamento, garantia..."></textarea>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarNovoOrcamento()">Criar orçamento</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarNovoOrcamento(){
  const clienteId = txtInput('ofc_clienteId');
  if(!clienteId){ showToast('Selecione o cliente.', 'erro'); return; }
  const dados = {
    clienteId,
    dataValidade: txtInput('ofc_dataValidade') || null,
    dataEntregaPrevista: txtInput('ofc_dataEntregaPrevista') || null,
    frete: numInput('ofc_frete'),
    observacoes: txtInput('ofc_observacoes'),
    itens: []
  };
  const orcamento = Store.addOrcamento(dados);
  Modal.closeCustom();
  App.navigate('orcamentos', orcamento.id);
  showToast(`Orçamento nº ${orcamento.numero} criado — agora adicione os produtos.`);
}

function excluirOrcamento(id){
  const orc = Store.getOrcamento(id);
  if(!orc) return;
  // Fase 4, parte 88 — pedido da Mayara: dá para excluir mesmo já aprovado.
  // Deixa bem claro no aviso que isso NÃO desfaz a venda/estoque/Entrada já
  // gerados (só remove o documento/proposta em si) — quem quiser desfazer a
  // venda de verdade precisa ir até Vendas/Entradas e remover ela lá.
  const aviso = orc.status==='aprovado'
    ? `Excluir o orçamento nº ${orc.numero}? Esta ação não pode ser desfeita. Este orçamento já virou uma venda de verdade — excluir aqui remove só o documento/proposta, a venda já gerada (estoque e Entrada) continua intacta em Vendas/Entradas.`
    : `Excluir o orçamento nº ${orc.numero}? Esta ação não pode ser desfeita.`;
  if(!confirmar(aviso)) return;
  const r = Store.removeOrcamento(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Orçamento excluído.');
  App.rerender();
}

/** "Arquivar" (Fase 4, parte 88) — mesmo princípio de Produtos (ver
 * arquivarFicha em js/render-fichas.js): some da lista ativa sem apagar
 * nada, funciona em qualquer status (inclusive aprovado — é o caso de uso
 * principal, orçamento antigo que já virou venda mas continua poluindo a
 * lista do dia a dia). */
function arquivarOrcamento(id){
  const orc = Store.getOrcamento(id);
  if(!orc) return;
  if(!confirmar(`Arquivar o orçamento nº ${orc.numero}? Ele some da lista principal de Vendas, mas continua existindo inteiro (inclusive o vínculo com a venda gerada, se já tiver sido aprovado). Dá para desarquivar a qualquer momento.`)) return;
  const r = Store.arquivarOrcamento(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Orçamento arquivado.');
  App.rerender();
}
function desarquivarOrcamento(id){
  const orc = Store.getOrcamento(id);
  if(!orc) return;
  const r = Store.desarquivarOrcamento(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Orçamento desarquivado — já aparece de novo na lista.');
  App.rerender();
}

/** Setinha retrátil da seção "Orçamentos arquivados" — mesmo padrão já usado
 * em Produtos/Catálogo (localStorage, recolhido por padrão). Chama só
 * renderListaOrcamentosArquivados() (não App.rerender()), pra não perder o
 * texto de busca/filtro digitado na lista ativa acima. */
function _orcamentosArquivadosColapsada(){
  try{ return localStorage.getItem('flynow_orcamentos_arquivados_colapsada') !== '0'; }
  catch(e){ return true; }
}
function toggleOrcamentosArquivadosColapsada(){
  const novoColapsada = !_orcamentosArquivadosColapsada();
  try{ localStorage.setItem('flynow_orcamentos_arquivados_colapsada', novoColapsada ? '1' : '0'); }
  catch(e){ /* ignora */ }
  renderListaOrcamentosArquivados();
}

/** Seção separada (card próprio), só com os orçamentos arquivados — não
 * participa dos filtros de status/busca da lista ativa acima. Fica
 * escondida por completo (nem o card aparece) quando não há nenhum
 * orçamento arquivado. */
function renderListaOrcamentosArquivados(){
  const state = Store.get();
  const card = document.getElementById('cardOrcamentosArquivados');
  if(!card) return;
  const clientesPorId = Object.fromEntries(state.clientes.map(c=>[c.id,c]));
  const arquivados = state.orcamentos.filter(o=>o.arquivado).sort((a,b)=>b.numero-a.numero);
  if(arquivados.length===0){
    card.innerHTML = '';
    card.style.display = 'none';
    return;
  }
  card.style.display = '';
  const colapsada = _orcamentosArquivadosColapsada();
  card.innerHTML = `
    <div class="card-header card-header-colapsavel" onclick="toggleOrcamentosArquivadosColapsada()">
      <div>
        <h2>Orçamentos arquivados <span class="badge badge-neutro">${arquivados.length}</span> <span class="card-header-chevron">${colapsada ? '▸' : '▾'}</span></h2>
        <p>Orçamentos tirados da lista principal — inclusive os que já viraram venda. Nada é apagado; desarquive a qualquer momento.</p>
      </div>
    </div>
    ${colapsada ? '' : `
    <div style="overflow-x:auto;">
    <table class="data-table">
      <thead><tr><th>Nº</th><th>Cliente</th><th class="num">Total</th><th>Status</th><th></th></tr></thead>
      <tbody>
        ${arquivados.map(o=>{
          const cliente = o.clienteId ? clientesPorId[o.clienteId] : null;
          return `
          <tr>
            <td data-label="Nº"><b>${o.numero}</b></td>
            <td data-label="Cliente">${cliente?escapeHtml(cliente.nome):'<span class="small-muted">Sem cliente</span>'}</td>
            <td data-label="Total" class="num">${fmtBRL(_orcamentoTotal(o))}</td>
            <td data-label="Status">${_orcamentoBadgeStatusHtml(o.status)}</td>
            <td data-label="" style="text-align:right;white-space:nowrap;">
              <button class="btn btn-secondary btn-sm" onclick="App.navigate('orcamentos','${o.id}')">Abrir</button>
              <button class="btn btn-secondary btn-sm" onclick="desarquivarOrcamento('${o.id}')">📤 Desarquivar</button>
              <button class="btn-icon" title="Excluir" onclick="excluirOrcamento('${o.id}')">🗑️</button>
            </td>
          </tr>
        `}).join('')}
      </tbody>
    </table>
    </div>
    `}
  `;
}

/* ---------------------------- DETALHE ---------------------------- */
function renderOrcamentoDetalhe(root, id){
  const orc = Store.getOrcamento(id);
  if(!orc){
    root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Orçamento não encontrado.</span></div><button class="btn btn-secondary" onclick="App.navigate('orcamentos')">Voltar</button>`;
    return;
  }
  const state = Store.get();
  const cliente = orc.clienteId ? Store.getCliente(orc.clienteId) : null;
  const vencido = _orcamentoVencido(orc);
  // Fase 4, parte 88 — pedido da Mayara: o cabeçalho (cliente, datas, frete,
  // observações) pode ser editado e o orçamento pode ser excluído mesmo já
  // aprovado; só os ITENS continuam travados depois de aprovado (a venda já
  // foi gerada com aquela composição exata — ver comentário em
  // Store.updateOrcamento). `podeEditar` (sem sufixo) manteve o nome antigo
  // só para os itens, pra não precisar renomear tudo abaixo.
  const podeEditar = orc.status!=='aprovado';
  const totalItens = (orc.itens||[]).reduce((s,it)=>s + (it.quantidade*it.precoUnitario), 0);
  const total = totalItens + (orc.frete||0);
  const vendaGerada = orc.vendaId ? Store.getVenda(orc.vendaId) : null;

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('orcamentos')">← Voltar para Vendas</div>
    <div class="card">
      <div class="card-header">
        <div>
          <h2 style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            Orçamento nº ${orc.numero}
            <button class="btn-icon" title="Editar dados do orçamento" onclick="abrirEditarOrcamento('${orc.id}')">✏️</button>
            ${_orcamentoBadgeStatusHtml(orc.status)}
            ${orc.arquivado ? `<span class="badge badge-neutro" title="Some da lista principal de Vendas">📦 Arquivado</span>` : ''}
            ${vencido ? `<span class="badge badge-alerta" title="Data de validade já passou">⚠️ validade vencida</span>` : ''}
          </h2>
          <p>${cliente?`Cliente: <b>${escapeHtml(cliente.nome)}</b>${cliente.telefone?` · ${escapeHtml(cliente.telefone)}`:''}`:'<span style="color:var(--erro)">Sem cliente selecionado</span>'} · Emitido em ${fmtData(orc.dataEmissao)}${(()=>{ const v = orc.criadoPor ? (state.usuariosEmpresa||[]).find(u=>u.id===orc.criadoPor) : null; return v ? ` · Vendedor: ${escapeHtml(v.nome)}` : ''; })()}</p>
          ${cliente && formatarEnderecoCliente(cliente) ? `<p class="small-muted" style="margin-top:2px;">📍 ${escapeHtml(formatarEnderecoCliente(cliente))}</p>` : ''}
        </div>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="gerarPDFOrcamento('${orc.id}')">📄 Gerar PDF</button>
        </div>
      </div>

      ${orc.dataValidade || orc.dataEntregaPrevista ? `
      <div class="result-grid" style="margin-top:4px;">
        ${orc.dataValidade ? `<div class="kpi-tile"><div class="lbl">Validade</div><div class="val" style="${vencido?'color:var(--erro)':''}">${fmtData(orc.dataValidade)}</div></div>` : ''}
        ${orc.dataEntregaPrevista ? `<div class="kpi-tile"><div class="lbl">Entrega prevista</div><div class="val">${fmtData(orc.dataEntregaPrevista)}</div></div>` : ''}
        ${orc.frete>0 ? `<div class="kpi-tile"><div class="lbl">Frete</div><div class="val">${fmtBRL(orc.frete)}</div></div>` : ''}
      </div>` : ''}
      ${orc.observacoes ? `<p class="small-muted" style="margin-top:10px;white-space:pre-wrap;">${escapeHtml(orc.observacoes)}</p>` : ''}

      <div class="card-header" style="margin-top:20px;">
        <h2 style="font-size:15px;">Produtos deste orçamento</h2>
        ${podeEditar ? `<div class="actions"><button class="btn btn-primary btn-sm" onclick="abrirAdicionarProdutoOrcamento('${orc.id}')">+ Adicionar produto</button></div>` : ''}
      </div>
      ${(orc.itens||[]).length===0 ? `<p class="small-muted">Nenhum produto adicionado ainda.</p>` : `
        <div style="overflow-x:auto;">
        <table class="data-table">
          <thead><tr><th>Produto</th><th class="num">Quantidade</th><th class="num">Preço unitário</th><th class="num">Subtotal</th>${podeEditar?'<th></th>':''}</tr></thead>
          <tbody>
            ${orc.itens.map(it=>{
              const ficha = state.fichas.find(f=>f.id===it.fichaId);
              return `
              <tr>
                <td data-label="Produto">${ficha?escapeHtml(ficha.nome):'<span style="color:var(--erro)">Produto removido</span>'}${it.corNome?` · ${escapeHtml(it.corNome)}`:''}${it.tamanho?` · Tam. ${escapeHtml(it.tamanho)}`:''}</td>
                <td data-label="Quantidade" class="num">${podeEditar ? `<input type="number" min="0.01" step="0.01" value="${it.quantidade}" style="width:80px;text-align:right;" onchange="atualizarItemOrcamento('${orc.id}','${it.id}','quantidade',this.value)">` : fmtNum(it.quantidade, it.quantidade%1?2:0)}</td>
                <td data-label="Preço unitário" class="num">${podeEditar ? `<div class="prefix-wrap" style="justify-content:flex-end;"><span class="prefix">R$</span><input type="number" min="0" step="0.01" value="${it.precoUnitario}" style="width:90px;text-align:right;" onchange="atualizarItemOrcamento('${orc.id}','${it.id}','precoUnitario',this.value)"></div>` : fmtBRL(it.precoUnitario)}</td>
                <td data-label="Subtotal" class="num"><b>${fmtBRL(it.quantidade*it.precoUnitario)}</b></td>
                ${podeEditar ? `<td data-label="" style="text-align:right;"><button class="btn-icon" title="Remover" onclick="removerItemOrcamento('${orc.id}','${it.id}')">🗑️</button></td>` : ''}
              </tr>`;
            }).join('')}
          </tbody>
        </table>
        </div>
      `}

      <div class="result-grid" style="margin-top:16px;">
        <div class="kpi-tile"><div class="lbl">Total dos itens</div><div class="val">${fmtBRL(totalItens)}</div></div>
        ${orc.frete>0 ? `<div class="kpi-tile"><div class="lbl">Frete</div><div class="val">${fmtBRL(orc.frete)}</div></div>` : ''}
        <div class="kpi-tile highlight"><div class="lbl">Total do orçamento</div><div class="val">${fmtBRL(total)}</div></div>
      </div>

      ${orc.status==='aprovado' ? `
      <div class="note-box" style="margin-top:16px;"><span class="icon">✅</span><span>Este orçamento foi aprovado e já virou uma venda de verdade — estoque descontado${vendaGerada&&vendaGerada.status==='pago'?' e lançado em Entradas' : ' (fiado, lança em Entradas quando for recebido)'}. <a href="#" onclick="App.navigate('entradas');return false;">Ver em Entradas</a></span></div>
      ` : ''}

      <hr class="divider">
      <div class="actions" style="flex-wrap:wrap;">
        ${orc.status==='rascunho' ? `
          <button class="btn btn-secondary" onclick="_orc_marcarEnviado('${orc.id}')">📤 Marcar como enviado</button>
          <button class="btn btn-primary" onclick="abrirAprovarOrcamento('${orc.id}')">✅ Aprovar e gerar venda</button>
        ` : ''}
        ${orc.status==='enviado' ? `
          <button class="btn btn-secondary" onclick="_orc_voltarRascunho('${orc.id}')">↺ Voltar para rascunho (editar)</button>
          <button class="btn btn-ghost" onclick="_orc_marcarRecusado('${orc.id}')">Marcar como recusado</button>
          <button class="btn btn-primary" onclick="abrirAprovarOrcamento('${orc.id}')">✅ Aprovar e gerar venda</button>
        ` : ''}
        ${orc.status==='recusado' ? `
          <button class="btn btn-secondary" onclick="_orc_voltarRascunho('${orc.id}')">↺ Reabrir como rascunho</button>
        ` : ''}
        ${orc.arquivado
          ? `<button class="btn btn-secondary" onclick="desarquivarOrcamento('${orc.id}')">📤 Desarquivar</button>`
          : `<button class="btn btn-secondary" onclick="arquivarOrcamento('${orc.id}')">📦 Arquivar</button>`}
        <button class="btn btn-ghost" onclick="excluirOrcamento('${orc.id}')">Excluir este orçamento</button>
      </div>
    </div>
  `;
}

/** Editar cabeçalho (cliente, datas, frete, observações) — só quando ainda não aprovado. */
function abrirEditarOrcamento(id){
  const orc = Store.getOrcamento(id);
  if(!orc) return;
  const state = Store.get();
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Editar orçamento nº ${orc.numero}</h3>
    <div class="form-grid single">
      <div class="field">
        <label>Cliente <span class="req">*</span></label>
        <select id="ofc_clienteId">
          <option value="">Selecione o cliente...</option>
          ${state.clientes.map(c=>`<option value="${c.id}" ${orc.clienteId===c.id?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Data de validade <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="date" id="ofc_dataValidade" value="${orc.dataValidade||''}">
      </div>
      <div class="field">
        <label>Data de entrega prevista <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="date" id="ofc_dataEntregaPrevista" value="${orc.dataEntregaPrevista||''}">
      </div>
      <div class="field">
        <label>Frete <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="ofc_frete" value="${orc.frete||0}"></div>
      </div>
      <div class="field">
        <label>Observações <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <textarea id="ofc_observacoes" rows="2">${escapeHtml(orc.observacoes||'')}</textarea>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarEditarOrcamento('${orc.id}')">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarEditarOrcamento(id){
  const clienteId = txtInput('ofc_clienteId');
  if(!clienteId){ showToast('Selecione o cliente.', 'erro'); return; }
  const r = Store.updateOrcamento(id, {
    clienteId,
    dataValidade: txtInput('ofc_dataValidade') || null,
    dataEntregaPrevista: txtInput('ofc_dataEntregaPrevista') || null,
    frete: numInput('ofc_frete'),
    observacoes: txtInput('ofc_observacoes')
  });
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  Modal.closeCustom();
  App.rerender();
  showToast('Orçamento salvo.');
}

/* ------------------- Adicionar/editar/remover PRODUTO ------------------- */
/**
 * Modal "Adicionar produto" — mesmo padrão de Combos
 * (abrirAdicionarProdutoCombo), com os mesmos campos de cor/tamanho já
 * usados em "Nova entrada" (ver _lanc_* em js/render-vendas.js): produto
 * com tem_cor exige escolher a cor antes do tamanho; produto com
 * temVariacao (sem cor) exige só o tamanho. Fica aberto pra adicionar
 * vários produtos seguidos.
 */
function abrirAdicionarProdutoOrcamento(orcamentoId){
  const state = Store.get();
  const ativos = state.fichas.filter(f=>!f.arquivado);
  if(ativos.length===0){
    Modal.openCustom(`
      <button class="modal-close" onclick="Modal.closeCustom()">×</button>
      <h3>Nenhum produto cadastrado</h3>
      <p class="small-muted">Cadastre produtos em "Produtos" antes de montar o orçamento.</p>
      <div class="modal-actions"><button class="btn btn-primary" onclick="Modal.closeCustom();App.navigate('fichas');">Ir para Produtos</button></div>
    `);
    return;
  }
  window._oitTipoAtual = null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom();App.rerender();">×</button>
    <h3>Adicionar produto</h3>
    <p class="small-muted" style="margin-top:-6px;">Adicione quantos produtos precisar, um de cada vez — o modal continua aberto para o próximo. Quando terminar, clique em "Concluir".</p>
    <div class="form-grid single">
      <div class="field">
        <label>Produto <span class="req">*</span></label>
        <input type="text" id="oit_busca" placeholder="Buscar produto..." oninput="filtrarSelectPorTexto(this,'oit_ficha')">
        <select id="oit_ficha" size="6" onchange="_oit_mudarItem()">
          ${ativos.map(f=>`<option value="${f.id}" data-busca="${escapeHtml(f.nome.toLowerCase())}">${escapeHtml(f.nome)}${f.precoAtual!=null?` — ${fmtBRL(f.precoAtual)}`:''}</option>`).join('')}
        </select>
      </div>
      <div class="field" id="oit_corWrap" style="display:none;">
        <label>Cor <span class="req">*</span></label>
        <select id="oit_cor" onchange="_oit_mudarCor()"></select>
      </div>
      <div class="field" id="oit_tamanhoWrap" style="display:none;">
        <label>Tamanho <span class="req">*</span></label>
        <select id="oit_tamanho"></select>
      </div>
      <div class="field">
        <label>Quantidade <span class="req">*</span></label>
        <input type="number" min="0.01" step="0.01" id="oit_qtd" value="1">
      </div>
      <div class="field">
        <label>Preço unitário <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="oit_precoUnit" value="0,00"></div>
      </div>
    </div>
    <div class="actions" style="margin-top:8px;"><button class="btn btn-secondary btn-sm" onclick="confirmarAdicionarProdutoOrcamento('${orcamentoId}')">+ Adicionar à lista</button></div>
    <div class="modal-actions">
      <button class="btn btn-primary" onclick="Modal.closeCustom();App.rerender();">Concluir</button>
    </div>
  `;
  Modal.openCustom(html);
}
function _oit_fichaEscolhida(){
  const state = Store.get();
  const fichaId = txtInput('oit_ficha');
  return fichaId ? state.fichas.find(f=>f.id===fichaId) : null;
}
function _oit_mudarItem(){
  const ficha = _oit_fichaEscolhida();
  const wrapCor = document.getElementById('oit_corWrap');
  const selectCor = document.getElementById('oit_cor');
  const wrapTamanho = document.getElementById('oit_tamanhoWrap');
  const selectTamanho = document.getElementById('oit_tamanho');
  if(ficha && ficha.temCor){
    wrapCor.style.display = '';
    selectCor.innerHTML = `<option value="">Escolha a cor...</option>` + (ficha.cores||[]).slice().sort((a,b)=>(a.ordem||0)-(b.ordem||0)).map(c=>`<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('');
    wrapTamanho.style.display = 'none';
    selectTamanho.innerHTML = '';
  }else{
    wrapCor.style.display = 'none';
    selectCor.innerHTML = '';
    if(ficha && ficha.temVariacao){
      wrapTamanho.style.display = '';
      selectTamanho.innerHTML = _oit_opcoesTamanho(ficha, null);
    }else{
      wrapTamanho.style.display = 'none';
      selectTamanho.innerHTML = '';
    }
  }
  const precoEl = document.getElementById('oit_precoUnit');
  if(precoEl) precoEl.value = ficha ? _precoSugeridoOuAtual(ficha).toFixed(2) : '0.00';
}
function _oit_mudarCor(){
  const ficha = _oit_fichaEscolhida();
  const corId = txtInput('oit_cor') || null;
  const wrapTamanho = document.getElementById('oit_tamanhoWrap');
  const selectTamanho = document.getElementById('oit_tamanho');
  if(ficha && ficha.temVariacao && corId){
    wrapTamanho.style.display = '';
    selectTamanho.innerHTML = _oit_opcoesTamanho(ficha, corId);
  }else{
    wrapTamanho.style.display = 'none';
    selectTamanho.innerHTML = '';
  }
}
function _oit_opcoesTamanho(ficha, corId){
  corId = corId || null;
  return `<option value="">Escolha o tamanho...</option>` + (ficha.variacoes||[]).filter(v=>(v.corId||null)===corId).slice().sort((a,b)=>(a.ordem||0)-(b.ordem||0)).map(v=>
    `<option value="${escapeHtml(v.tamanho)}">Tam. ${escapeHtml(v.tamanho)} — ${v.estoqueQtd>0?`estoque: ${fmtNum(v.estoqueQtd, v.estoqueQtd%1?2:0)}`:'esgotado'}</option>`
  ).join('');
}
function confirmarAdicionarProdutoOrcamento(orcamentoId){
  const orc = Store.getOrcamento(orcamentoId);
  if(!orc) return;
  const ficha = _oit_fichaEscolhida();
  const qtd = numInput('oit_qtd');
  const precoUnit = numInput('oit_precoUnit');
  if(!ficha){ showToast('Selecione um produto.', 'erro'); return; }
  if(!(qtd>0)){ showToast('Informe uma quantidade maior que zero.', 'erro'); return; }
  if(precoUnit<0){ showToast('Informe um preço unitário válido.', 'erro'); return; }
  let corId = null, corNome = null, tamanho = null;
  if(ficha.temCor){
    corId = txtInput('oit_cor');
    if(!corId){ showToast('Escolha a cor deste produto.', 'erro'); return; }
    const cor = (ficha.cores||[]).find(c=>c.id===corId);
    corNome = cor ? cor.nome : null;
    tamanho = txtInput('oit_tamanho') || null;
    if(ficha.temVariacao && !tamanho){ showToast('Escolha o tamanho desta cor.', 'erro'); return; }
  }else if(ficha.temVariacao){
    tamanho = txtInput('oit_tamanho');
    if(!tamanho){ showToast('Escolha o tamanho deste produto.', 'erro'); return; }
  }
  const novoItem = { fichaId: ficha.id, quantidade: qtd, precoUnitario: precoUnit, tamanho, corId, corNome };
  const r = Store.updateOrcamento(orcamentoId, { itens: [...orc.itens, novoItem] });
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Produto adicionado ao orçamento.');
  abrirAdicionarProdutoOrcamento(orcamentoId);
}
function removerItemOrcamento(orcamentoId, itemId){
  const orc = Store.getOrcamento(orcamentoId);
  if(!orc) return;
  const r = Store.updateOrcamento(orcamentoId, { itens: orc.itens.filter(it=>it.id!==itemId) });
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
}
/** Edita quantidade OU preço unitário de um item direto na tabela (mesmo padrão de atualizarQuantidadeItemCombo). */
function atualizarItemOrcamento(orcamentoId, itemId, campo, valor){
  const orc = Store.getOrcamento(orcamentoId);
  if(!orc) return;
  const v = parseFloat(valor);
  const novoValor = isNaN(v) || v<0 ? 0 : v;
  const itens = orc.itens.map(it => it.id===itemId ? { ...it, [campo]: novoValor } : it);
  const r = Store.updateOrcamento(orcamentoId, { itens });
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
}

/* ------------------- Status: enviado / recusado / rascunho ------------------- */
function _orc_marcarEnviado(id){
  const r = Store.marcarOrcamentoEnviado(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  showToast('Orçamento marcado como enviado.');
}
function _orc_marcarRecusado(id){
  if(!confirmar('Marcar este orçamento como recusado?')) return;
  const r = Store.marcarOrcamentoRecusado(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  showToast('Orçamento marcado como recusado.');
}
function _orc_voltarRascunho(id){
  const r = Store.voltarOrcamentoParaRascunho(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  showToast('Orçamento reaberto como rascunho — já pode editar.');
}

/* ------------------- Aprovar e gerar venda ------------------- */
function abrirAprovarOrcamento(id){
  const orc = Store.getOrcamento(id);
  if(!orc) return;
  if(!orc.itens || orc.itens.length===0){ showToast('Adicione ao menos um produto antes de aprovar.', 'erro'); return; }
  const state = Store.get();
  // Fase 4, parte 88 — pedido da Mayara: a Entrada gerada "vai incompleta...
  // quero que já vá com todas essas informações" — categoria escolhida aqui
  // (igual à tela de Entradas), pra Store.aprovarOrcamento já repassar pro
  // Store.addVenda/addEntrada (o cliente já vem sozinho, de orc.clienteId).
  const categorias = state.categorias.filter(c=>c.tipo==='entrada');
  const hoje = new Date().toISOString().substring(0,10);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Aprovar orçamento nº ${orc.numero}</h3>
    <p class="small-muted" style="margin-top:-6px;">Isso gera uma venda de verdade agora: desconta o estoque de cada produto e, se marcado como "Pago", já lança o valor total (${fmtBRL(_orcamentoTotal(orc))}) em Entradas — já com o cliente e a categoria abaixo.</p>
    <div class="form-grid single">
      <div class="field"><label>Data da venda</label><input type="date" id="oap_data" value="${hoje}"></div>
      <div class="field">
        <label>Categoria</label>
        <select id="oap_categoriaId">
          <option value="">Sem categoria</option>
          ${categorias.map(c=>`<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Forma de pagamento</label>
        <select id="oap_formaPagamento">
          <option value="">Não informado</option>
          ${FORMAS_PAGAMENTO.map(f=>`<option value="${f}">${f}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Status</label>
        <select id="oap_status">
          <option value="pago">Pago (gera a entrada agora)</option>
          <option value="fiado">Fiado / a receber (só gera a entrada quando for recebido)</option>
        </select>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="confirmarAprovarOrcamento('${orc.id}')">Aprovar e gerar venda</button>
    </div>
  `;
  Modal.openCustom(html);
}
async function confirmarAprovarOrcamento(id){
  const dadosVenda = {
    data: txtInput('oap_data') || new Date().toISOString().substring(0,10),
    categoriaId: txtInput('oap_categoriaId') || null,
    formaPagamento: txtInput('oap_formaPagamento'),
    status: txtInput('oap_status') || 'pago'
  };
  const r = Store.aprovarOrcamento(id, dadosVenda);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  Modal.closeCustom();
  // Espera a gravação terminar antes de confirmar — mesmo motivo de
  // salvarLancamento()/confirmarRecebimentoVenda (ver js/render-vendas.js).
  if(r.venda && r.venda._prontoEscrita) await r.venda._prontoEscrita;
  App.rerender();
  showToast('Orçamento aprovado — venda gerada com sucesso.');
}
