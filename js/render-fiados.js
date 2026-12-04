/* =====================================================================
   TELA DE FIADOS — pedido original da Mayara: "eu quero um botão aqui
   [...] um local FIADOS, onde fica consolidado todos os fiados
   cadastrados, em status, em aberto, concluido, vencido. e que eu
   consiga filtrar" (README 113, virou um modal/janela a partir do KPI
   "🧾 Fiados" da tela de Entradas).
   Pedido novo, depois de ver em produção: "quero que quando clique, abra
   uma tela grande e não uma janela" — esta tela ("fiados", registrada em
   App.navigate) SUBSTITUI aquele modal (abrirConsolidadoFiados/
   _fiados_renderModalHtml, que existiam em render-entradas.js, foram
   removidas de lá). O KPI "🧾 Fiados" agora chama App.navigate('fiados')
   em vez de abrir modal.
   Motor de dados o mesmo de sempre: Calc.listarFiados (nunca recalcula
   nada por fora — mesmos Store.valorPagoVenda/saldoDevedorVenda do resto
   do sistema). A edição de cada fiado (cliente/valor via produtos/notas)
   e o histórico de alterações continuam no mesmo modal "Ver venda" de
   sempre (abrirDetalheVenda, em render-vendas.js — agora com campos
   editáveis e uma seção de histórico, ver lá), aberto a partir do botão
   👁️ de cada linha desta tela.
   ===================================================================== */
window._filtroFiados = window._filtroFiados || { status:'todos', busca:'' };

function renderFiados(root){
  const state = Store.get();
  const { status, busca } = window._filtroFiados;
  const fiados = Calc.listarFiados(state, status, busca);
  const todos = Calc.listarFiados(state); // sem filtro, só pra contar por status no resumo acima da tabela
  const contagem = {
    aberto: todos.filter(f=>f.status==='aberto').length,
    vencido: todos.filter(f=>f.status==='vencido').length,
    concluido: todos.filter(f=>f.status==='concluido').length
  };
  const totalPendenteFiltrado = fiados.filter(f=>f.status!=='concluido').reduce((s,f)=>s+f.saldoDevedor, 0);

  const badgeStatus = (s)=>{
    if(s==='vencido') return `<span class="badge badge-alerta">⚠️ Vencido</span>`;
    if(s==='concluido') return `<span class="badge badge-verde">✅ Concluído</span>`;
    return `<span class="badge badge-info">🕐 Em aberto</span>`;
  };

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('entradas')">← Voltar para Entradas</div>
    <div class="card">
      <p class="small-muted" style="margin-top:0;">Todas as vendas já registradas como fiado, de qualquer período — ${contagem.aberto} em aberto, ${contagem.vencido} vencido(s), ${contagem.concluido} concluído(s). Clique no 👁️ de qualquer linha pra ver, editar (cliente, produtos, notas) e ver o histórico de alterações.</p>

      <div class="form-grid" style="margin-bottom:10px;">
        <div class="field" style="margin:0;">
          <label>Status</label>
          <select id="fiados_filtroStatus" onchange="_fiados_mudarFiltro()">
            <option value="todos" ${status==='todos'?'selected':''}>Todos</option>
            <option value="aberto" ${status==='aberto'?'selected':''}>Em aberto</option>
            <option value="vencido" ${status==='vencido'?'selected':''}>Vencido</option>
            <option value="concluido" ${status==='concluido'?'selected':''}>Concluído</option>
          </select>
        </div>
        <div class="field" style="margin:0;">
          <label>Buscar por cliente</label>
          <input type="text" id="fiados_filtroBusca" value="${escapeHtml(busca||'')}" placeholder="Nome do cliente..." oninput="_fiados_mudarFiltro()">
        </div>
      </div>

      ${fiados.length===0 ? `<p class="small-muted">Nenhum fiado encontrado com esse filtro.</p>` : `
      <div style="overflow-x:auto;">
      <table class="data-table">
        <thead><tr><th>Data</th><th>Cliente</th><th class="num">Valor total</th><th class="num">Pago</th><th class="num">Saldo</th><th>Vence em</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${fiados.map(f=>{
            const v = f.venda;
            return `
            <tr>
              <td data-label="Data">${fmtData(v.data+'T00:00:00')}</td>
              <td data-label="Cliente">${f.nomeCliente?escapeHtml(f.nomeCliente):'<span class="small-muted">—</span>'}</td>
              <td data-label="Valor total" class="num">${fmtBRL(v.valorTotal)}</td>
              <td data-label="Pago" class="num">${f.valorPago>0?fmtBRL(f.valorPago):'—'}</td>
              <td data-label="Saldo" class="num">${f.status==='concluido'?'—':fmtBRL(f.saldoDevedor)}</td>
              <td data-label="Vence em">${f.status==='concluido' ? '<span class="small-muted">Quitado</span>' : _ent_badgeVencimentoFiado(v.dataPrevistaPagamento)}</td>
              <td data-label="Status">${badgeStatus(f.status)}</td>
              <td data-label="" style="text-align:right;white-space:nowrap;">
                <button class="btn-icon" onclick="abrirDetalheVenda('${v.id}')" title="Ver e editar">👁️</button>
                ${f.status!=='concluido' ? `
                  <button class="btn btn-secondary btn-sm" onclick="abrirRegistrarPagamentoParcial('${v.id}')">Registrar pagamento</button>
                  <button class="btn btn-secondary btn-sm" onclick="confirmarRecebimentoVenda('${v.id}')">Marcar recebido</button>
                ` : ''}
              </td>
            </tr>
          `;}).join('')}
        </tbody>
      </table>
      </div>
      ${totalPendenteFiltrado>0 ? `<p class="small-muted" style="margin-top:10px;">Total ainda em aberto/vencido nesta lista filtrada: <b>${fmtBRL(totalPendenteFiltrado)}</b></p>` : ''}
      `}
    </div>
  `;
}

/** Re-renderiza a tela com o filtro atualizado — lido direto dos campos
 * (preserva foco/cursor do campo de busca, já que é chamado a cada tecla
 * digitada via oninput; sem isso o campo perderia o foco a cada letra). */
function _fiados_mudarFiltro(){
  const selStatus = document.getElementById('fiados_filtroStatus');
  const inpBusca = document.getElementById('fiados_filtroBusca');
  window._filtroFiados = {
    status: selStatus ? selStatus.value : 'todos',
    busca: inpBusca ? inpBusca.value : ''
  };
  const tinhaFocoBusca = document.activeElement && document.activeElement.id==='fiados_filtroBusca';
  const posicaoCursor = tinhaFocoBusca ? document.activeElement.selectionStart : null;
  App.rerender();
  if(tinhaFocoBusca){
    const campo = document.getElementById('fiados_filtroBusca');
    if(campo){ campo.focus(); if(posicaoCursor!=null) campo.setSelectionRange(posicaoCursor, posicaoCursor); }
  }
}
