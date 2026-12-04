/* =====================================================================
   FLYNOW GESTÃO — Tela: Entradas (Etapa 2, fundida com Vendas no Ajuste 7)
   ---------------------------------------------------------------------
   Registro do dinheiro que entrou na empresa. Segue o Encontro 3 da
   metodologia FLYNOW ("Controlar"): a pergunta central é "quanto entra,
   quanto sai e qual é o resultado" — aqui só cuidamos do "quanto entra".

   NOTA (Ajuste 7): a usuária notou que "toda entrada é uma venda" e pediu
   para Vendas e Entradas virarem uma coisa só. Esta tela passou a reunir
   tudo: os lançamentos financeiros reais (manuais + gerados por venda +
   gerados por contrato — como já era), os KPIs que só existiam em Vendas
   (nº de vendas, ticket médio, a receber fiado), o card de produtos mais
   vendidos, e um novo card de vendas fiado ainda não recebidas (mesmo
   princípio já usado para "parcelas previstas de contratos" — só
   lembrete visual, nunca contado no total real). A lógica de registrar
   uma venda com itens continua inteira em js/render-vendas.js — aqui só
   chamamos essas funções.
   ===================================================================== */
function _mesAnoAtual(){
  const hoje = new Date();
  return { mes: hoje.getMonth()+1, ano: hoje.getFullYear() };
}
window._filtroEntradas = window._filtroEntradas || _mesAnoAtual();
// Conjunto de ids selecionados para exclusão em massa (pedido da usuária:
// "eu gostaria de ter a opção de apagar vários na entrada e saída"), mesmo
// padrão já usado em Produtos (js/render-fichas.js). Reiniciado sempre que a
// tela é (re)renderizada — inclusive ao trocar o filtro de mês/ano — pra
// nunca excluir por engano uma entrada que ficou marcada de antes.
window._entradasSelecionadas = window._entradasSelecionadas || new Set();

function renderEntradas(root){
  const state = Store.get();
  window._entradasSelecionadas = new Set();
  const { mes, ano } = window._filtroEntradas;
  const doMes = Calc.filtrarPorMes(state.entradas, mes, ano).sort((a,b)=>b.data.localeCompare(a.data));
  const total = Calc.somaLancamentos(doMes);
  const categorias = state.categorias.filter(c=>c.tipo==='entrada');
  const previstas = Calc.parcelasPrevistasNoMes(state.contratos, mes, ano);
  const valorPrevisto = previstas.reduce((s,l)=>s+(Number(l.parcela.valor)||0), 0);

  const vendasMes = Calc.filtrarVendasPorMes(state.vendas, mes, ano);
  const resumoVendasMes = Calc.resumoVendas(vendasMes, state.entradas);
  const ticketMedioMes = Calc.ticketMedio(vendasMes);
  const vendasFiadoPendentes = vendasMes.filter(v=>v.status==='fiado').sort((a,b)=>b.data.localeCompare(a.data));

  // Pedido da usuária (continuação de "eu preciso que o sistema entenda se
  // eu apago uma entrada... ele suma de tudo", e depois "meus clientes estão
  // reclamando que registram uma entrada e depois... some das entradas"):
  // vendas sem nenhuma Entrada vinculada têm DUAS causas possíveis — (a)
  // debug antigo: a Entrada foi excluída antes de existir a exclusão em
  // cascata (ver Store.removeEntrada), ou (b) bug real e atual: a gravação
  // da Entrada se perdeu (ex: aba trocada/fechada logo após salvar, antes da
  // gravação terminar — ver Store.addVenda/_prontoEscrita). Não dá pra saber
  // qual dos dois casos é só olhando os dados, então a tela oferece as DUAS
  // ações lado a lado: recriar a Entrada que faltou (o caminho certo quando
  // o dinheiro foi recebido de verdade) ou excluir a venda (quando ela não
  // devia existir mesmo). Store.listarVendasOrfas não filtra por mês (o
  // problema pode estar em qualquer período, e ela precisa achar sem ter que
  // caçar mês a mês).
  const vendasOrfas = Store.listarVendasOrfas().sort((a,b)=>b.data.localeCompare(a.data));

  // Pedido da Mayara: "um local FIADOS, onde fica consolidado todos os
  // fiados cadastrados" — a caixinha de resumo (que abre o consolidado)
  // olha pra TODOS os fiados já cadastrados, de qualquer mês/ano (nunca
  // só o período filtrado acima nesta tela — ver Calc.listarFiados).
  const todosFiados = Calc.listarFiados(state);
  const fiadosQtdVencidos = todosFiados.filter(f=>f.status==='vencido').length;
  const fiadosQtdPendentes = todosFiados.filter(f=>f.status==='aberto' || f.status==='vencido').length;

  root.innerHTML = `
    ${vendasOrfas.length>0 ? `
    <div class="note-box warn" style="margin-bottom:16px;align-items:flex-start;">
      <span class="icon">⚠️</span>
      <div style="flex:1;">
        <strong>${vendasOrfas.length} venda(s) sem nenhuma entrada vinculada.</strong> Isso pode significar que o dinheiro foi recebido mas o registro da entrada se perdeu (ex: o celular saiu do app — WhatsApp, etc. — bem na hora de salvar). Se a venda foi paga de verdade, use "💾 Registrar a entrada que faltou" pra recuperar; só use "🗑️ Excluir venda" se ela não devia existir:
        <div style="margin-top:10px;display:flex;flex-direction:column;gap:6px;" id="ent_listaVendasOrfas">
          ${vendasOrfas.map(v=>`
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;background:#fff;border-radius:8px;padding:8px 10px;">
              <span>${fmtData(v.data+'T00:00:00')} — ${escapeHtml(_ent_resumoItensVenda(v, state))} — ${fmtBRL(v.valorTotal)}</span>
              <span style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-primary btn-sm" onclick="recuperarEntradaDeVendaOrfa('${v.id}')">💾 Registrar a entrada que faltou</button>
                <button class="btn btn-ghost btn-sm" onclick="excluirVendaOrfa('${v.id}')">🗑️ Excluir venda</button>
              </span>
            </div>
          `).join('')}
        </div>
        ${vendasOrfas.length>1 ? `<button class="btn btn-secondary btn-sm" style="margin-top:10px;" onclick="excluirTodasVendasOrfas()">Excluir todas (${vendasOrfas.length})</button>` : ''}
      </div>
    </div>` : ''}

    <div class="toolbar-row">
      <div class="field" style="margin:0;min-width:220px;">
        <label>Mês</label>
        <select id="ent_filtroMes" onchange="mudarFiltroEntradas()">
          ${NOMES_MESES.map((n,i)=>`<option value="${i+1}" ${mes===i+1?'selected':''}>${n}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin:0;max-width:120px;">
        <label>Ano</label>
        <input type="number" id="ent_filtroAno" value="${ano}" onchange="mudarFiltroEntradas()">
      </div>
      <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="abrirFormLancamento()">+ Nova entrada</button>
        <button class="btn btn-secondary" onclick="abrirImportarFluxoCaixa('entradas')" title="Importar um relatório de entradas/saídas de outro sistema (PDF, Excel ou CSV)">⬆️ Importar relatório</button>
        <button class="btn btn-secondary" onclick="abrirEmitirRelatorioFluxoCaixa(${mes}, ${ano})" title="Baixar em PDF as entradas e saídas já cadastradas, escolhendo o dia ou o período">📄 Emitir relatório</button>
      </div>
    </div>

    <div class="kpi-grid" style="margin-bottom:16px;">
      <div class="kpi-tile highlight"><div class="lbl">Total de entradas no período</div><div class="val">${fmtBRL(total)}</div>${doMes.some(e=>e.ehTransferencia)?'<div class="sub">não inclui transferência(s) entre contas</div>':''}</div>
      <div class="kpi-tile"><div class="lbl">Nº de vendas</div><div class="val">${resumoVendasMes.totalVendas}</div></div>
      <div class="kpi-tile"><div class="lbl">Ticket médio</div><div class="val">${ticketMedioMes!=null ? fmtBRL(ticketMedioMes) : '—'}</div></div>
      <div class="kpi-tile ${resumoVendasMes.quantidadeFiado>0?'warn':''}"><div class="lbl">A receber (fiado)</div><div class="val">${fmtBRL(resumoVendasMes.totalFiado)}</div><div class="sub">${resumoVendasMes.quantidadeFiado} venda(s) — não entra no total acima</div></div>
      <div class="kpi-tile"><div class="lbl">Valor previsto de recebimento do mês</div><div class="val">${fmtBRL(valorPrevisto)}</div><div class="sub">parcelas de contratos ainda não recebidas — não entra no total acima</div></div>
      <div class="kpi-tile ${fiadosQtdVencidos>0?'warn':''}" style="cursor:pointer;" onclick="abrirConsolidadoFiados()" title="Ver todos os fiados já cadastrados, de qualquer período">
        <div class="lbl">🧾 Fiados</div>
        <div class="val">${fiadosQtdPendentes}</div>
        <div class="sub">${fiadosQtdVencidos>0 ? `${fiadosQtdVencidos} vencido(s) · ` : ''}pendente(s) · ver todos →</div>
      </div>
    </div>

    <div class="card">
      ${categorias.length===0 ? `<div class="note-box info"><span class="icon">ℹ️</span><span>Você ainda não tem categorias de entrada cadastradas. <a href="#" onclick="App.navigate('categorias');return false;">Cadastre em Categorias</a> antes (ou cadastre a entrada sem categoria e organize depois).</span></div>` : ''}
      ${doMes.length===0 ? `<div class="empty-state"><div class="ic">💵</div><h3>Nenhuma entrada neste período</h3><button class="btn btn-primary" onclick="abrirFormLancamento()">+ Nova entrada</button></div>` : `
      <div class="toolbar-row" id="ent_barraSelecao" style="display:${window._entradasSelecionadas.size>0?'flex':'none'};align-items:center;justify-content:space-between;background:var(--info-bg);border-radius:10px;padding:8px 14px;margin-bottom:10px;">
        <span id="ent_contagemSelecao" class="small-muted">${window._entradasSelecionadas.size} selecionado(s)</span>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="_ent_limparSelecao()">Cancelar seleção</button>
          <button class="btn btn-ghost btn-sm" onclick="excluirEntradasSelecionadas()">🗑️ Excluir selecionados</button>
        </div>
      </div>
      <div style="overflow-x:auto;">
      <table class="data-table">
        <thead><tr>
          <th style="width:36px;"><input type="checkbox" id="ent_checkTodas" onchange="_ent_toggleSelecaoTodas(this)" title="Selecionar todas"></th>
          <th>Data</th><th>Semana</th><th>Categoria</th><th>Item</th><th class="num">Qtd</th><th>Cliente</th><th>Forma de pagamento</th><th class="num">Valor</th><th></th></tr></thead>
        <tbody>
          ${doMes.map(e=>{
            const cat = state.categorias.find(c=>c.id===e.categoriaId);
            // Se esta entrada veio de uma venda com um único item, mostramos qual produto foi
            // e a quantidade — do jeito que a usuária pediu para ver na listagem ("O que foi vendido").
            const venda = e.vendaId ? state.vendas.find(v=>v.id===e.vendaId) : null;
            const itemVenda = venda && venda.itens && venda.itens.length===1 ? venda.itens[0] : null;
            const fichaItem = itemVenda && itemVenda.tipo==='produto' ? state.fichas.find(f=>f.id===itemVenda.fichaId) : null;
            const servicoItem = itemVenda && itemVenda.tipo==='servico' ? state.servicos.find(s=>s.id===itemVenda.servicoId) : null;
            const nomeItem = fichaItem ? fichaItem.nome : (servicoItem ? servicoItem.nome : null);
            return `
            <tr>
              <td data-label="Selecionar"><input type="checkbox" class="ent-check-item" value="${e.id}" ${window._entradasSelecionadas.has(e.id)?'checked':''} onchange="_ent_toggleSelecaoEntrada('${e.id}', this.checked)"></td>
              <td data-label="Data">${fmtData(e.data+'T00:00:00')}</td>
              <td data-label="Semana">${Calc.semanaDoAno(e.data) ?? '—'}</td>
              <td data-label="Categoria">${cat?(cat.transferencia?`<span class="badge badge-neutro" title="Só registro — não conta no total de entradas">🔄 ${escapeHtml(cat.nome)}</span>`:`<span class="badge badge-verde">${escapeHtml(cat.nome)}</span>`):'<span class="small-muted">—</span>'}</td>
              <td data-label="Item">${nomeItem?escapeHtml(nomeItem):(escapeHtml(e.descricao)||'<span class="small-muted">—</span>')}${e.contratoId?`<div style="margin-top:4px;"><span class="badge badge-info" style="cursor:pointer;" onclick="App.navigate('contratos')" title="Esta entrada foi gerada por um contrato — ir para Contratos">📄 contrato</span></div>`:''}</td>
              <td data-label="Qtd" class="num">${itemVenda?fmtNum(itemVenda.quantidade, itemVenda.quantidade%1?2:0):'—'}</td>
              <td data-label="Cliente">${escapeHtml(e.clienteNome)||'<span class="small-muted">—</span>'}${e.clienteId?` <button class="btn-icon" style="padding:0 2px;" onclick="abrirHistoricoCliente('${e.clienteId}')" title="Ver tudo que este cliente já comprou">🕘</button>`:''}${e.criadoPor?`<div class="small-muted" style="font-size:11.5px;">Lançado por: ${escapeHtml(Store.nomeUsuario(e.criadoPor))}</div>`:''}</td>
              <td data-label="Forma de pagamento">${escapeHtml(e.formaPagamento)||'—'}${(e.formasPagamento && e.formasPagamento.length>0) ? `<div class="small-muted" style="font-size:11px;">${e.formasPagamento.map(f=>`${escapeHtml(f.forma)}: ${fmtBRL(f.valor)}`).join(' · ')}</div>` : ''}</td>
              <td data-label="Valor" class="num"><b>${fmtBRL(e.valor)}</b></td>
              <td data-label="" style="text-align:right;">
                ${venda?`<button class="btn-icon" onclick="abrirDetalheVenda('${venda.id}')" title="Ver venda">👁️</button>`:''}
                <button class="btn-icon" onclick="abrirFormEntrada('${e.id}')">✏️</button>
                <button class="btn-icon" onclick="excluirEntrada('${e.id}')">🗑️</button>
              </td>
            </tr>
          `;}).join('')}
        </tbody>
      </table>
      </div>`}
    </div>

    <div class="card" id="cardVendasFiadoPendentes">
      <div class="card-header"><h2>Vendas fiado ainda não recebidas</h2><p>Vendas registradas como fiado neste período — não contam no total de entradas nem no faturamento até serem marcadas como recebidas.</p></div>
      ${vendasFiadoPendentes.length===0 ? `<p class="small-muted">Nenhuma venda fiado pendente neste período.</p>` : `
      <table class="data-table">
        <thead><tr><th>Data</th><th>Cliente</th><th>Vence em</th><th class="num">Valor</th><th></th></tr></thead>
        <tbody>
          ${vendasFiadoPendentes.map(v=>{
            const cliente = v.clienteId ? state.clientes.find(c=>c.id===v.clienteId) : null;
            // Pedido da Mayara: "implementar a uma venda que é fiado, a
            // possibilidade de ir dando baixa... nem sempre ele paga tudo
            // de uma vez" — quando já tiver algum pagamento parcial
            // registrado (ver Store.valorPagoVenda), mostra "já pago" e o
            // saldo que ainda falta, pra não parecer que a venda ainda não
            // recebeu nada.
            const jaPago = Store.valorPagoVenda(v.id);
            return `
            <tr>
              <td data-label="Data">${fmtData(v.data+'T00:00:00')}</td>
              <td data-label="Cliente">${cliente?escapeHtml(cliente.nome):'<span class="small-muted">—</span>'}${v.clienteId?` <button class="btn-icon" style="padding:0 2px;" onclick="abrirHistoricoCliente('${v.clienteId}')" title="Ver tudo que este cliente já comprou">🕘</button>`:''}</td>
              <td data-label="Vence em">${_ent_badgeVencimentoFiado(v.dataPrevistaPagamento)}</td>
              <td data-label="Valor" class="num">${fmtBRL(v.valorTotal)}${jaPago>0 ? `<div class="small-muted">já pago: ${fmtBRL(jaPago)} · falta: ${fmtBRL(v.valorTotal-jaPago)}</div>` : ''}</td>
              <td data-label="" style="text-align:right;">
                <button class="btn-icon" onclick="abrirDetalheVenda('${v.id}')" title="Ver venda">👁️</button>
                <button class="btn btn-secondary btn-sm" onclick="abrirRegistrarPagamentoParcial('${v.id}')">Registrar pagamento</button>
                <button class="btn btn-secondary btn-sm" onclick="confirmarRecebimentoVenda('${v.id}')">Marcar recebido (tudo)</button>
              </td>
            </tr>
          `;}).join('')}
        </tbody>
      </table>`}
    </div>

    <div class="card" id="cardParcelasPrevistas">
      <div class="card-header">
        <h2>Parcelas previstas de contratos</h2>
        <p>Ainda não recebidas — não contam no total de entradas nem em nenhum outro cálculo financeiro, é só um lembrete do que está previsto para ${NOMES_MESES[mes-1]}/${ano}.</p>
        ${previstas.length>0 ? `<p style="margin-top:4px;"><b>Total previsto: ${fmtBRL(valorPrevisto)}</b></p>` : ''}
      </div>
      ${previstas.length===0 ? `<p class="small-muted">Nenhuma parcela de contrato prevista para este período.</p>` : `
      <table class="data-table">
        <thead><tr><th>Data prevista</th><th>Cliente</th><th class="num">Valor</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${previstas.map(({contrato:c, parcela:p, atrasada})=>{
            const cliente = c.clienteId ? state.clientes.find(cl=>cl.id===c.clienteId) : null;
            return `
            <tr>
              <td data-label="Data prevista">${fmtData(p.dataPrevista+'T00:00:00')}</td>
              <td data-label="Cliente">${cliente?escapeHtml(cliente.nome):'<span class="small-muted">—</span>'}</td>
              <td data-label="Valor" class="num">${fmtBRL(p.valor)}</td>
              <td data-label="Status"><span class="badge ${atrasada?'badge-alerta':'badge-neutro'}">${atrasada?'Atrasada':'Previsto'}</span></td>
              <td data-label="" style="text-align:right;"><span class="badge badge-info" style="cursor:pointer;" onclick="App.navigate('contratos')" title="Ir para Contratos para marcar como recebida">📄 ver em contratos</span></td>
            </tr>
          `;}).join('')}
        </tbody>
        <tfoot>
          <tr style="font-weight:700;border-top:2px solid var(--borda);">
            <td data-label=""></td>
            <td data-label="">TOTAL PREVISTO</td>
            <td data-label="Total previsto" class="num">${fmtBRL(valorPrevisto)}</td>
            <td data-label=""></td>
            <td data-label=""></td>
          </tr>
        </tfoot>
      </table>`}
    </div>

    ${resumoVendasMes.totalVendas>0 ? renderProdutosMaisVendidosHtml(vendasMes, state.fichas, state.servicos) : ''}
  `;
}

function mudarFiltroEntradas(){
  const mes = parseInt(document.getElementById('ent_filtroMes').value, 10);
  const ano = parseInt(document.getElementById('ent_filtroAno').value, 10) || new Date().getFullYear();
  window._filtroEntradas = { mes, ano };
  App.rerender();
}

function abrirFormEntrada(id){
  const item = id ? Store.getEntrada(id) : null;
  const state = Store.get();
  const categorias = state.categorias.filter(c=>c.tipo==='entrada');
  const dataPadrao = item ? item.data : new Date().toISOString().substring(0,10);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Nova'} entrada</h3>
    <div class="form-grid">
      <div class="field"><label>Data <span class="req">*</span></label><input type="date" id="ent_data" value="${dataPadrao}"></div>
      <div class="field">
        <label>Valor <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="ent_valor" value="${item?item.valor:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor válido (maior ou igual a zero).</span>
      </div>
      <div class="field">
        <label>Categoria</label>
        <select id="ent_categoria">
          <option value="">Sem categoria</option>
          ${categorias.map(c=>`<option value="${c.id}" ${item&&item.categoriaId===c.id?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Forma de pagamento</label>
        <select id="ent_formaPagamento">
          <option value="">Não informado</option>
          ${FORMAS_PAGAMENTO.map(f=>`<option value="${f}" ${item&&item.formaPagamento===f?'selected':''}>${f}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Cliente <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <select id="ent_clienteId">
          <option value="">Sem cliente identificado</option>
          ${state.clientes.map(c=>`<option value="${c.id}" ${item&&item.clienteId===c.id?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>Descrição</label><input type="text" id="ent_descricao" value="${item?escapeHtml(item.descricao):''}" placeholder="Opcional"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarEntrada(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarEntrada(id){
  const data = document.getElementById('ent_data').value;
  const valor = numInput('ent_valor');
  const dataInvalida = !data;
  const valorInvalido = valor<0 || document.getElementById('ent_valor').value==='';
  setErro('ent_data', dataInvalida);
  setErro('ent_valor', valorInvalido);
  if(dataInvalida || valorInvalido){ showToast('Verifique os campos destacados.', 'erro'); return; }
  const state = Store.get();
  const item = id ? Store.getEntrada(id) : null;
  const clienteId = document.getElementById('ent_clienteId').value || null;
  const clienteSelecionado = clienteId ? state.clientes.find(c=>c.id===clienteId) : null;
  const dados = {
    data, valor,
    categoriaId: document.getElementById('ent_categoria').value || null,
    formaPagamento: document.getElementById('ent_formaPagamento').value,
    clienteId,
    // Se um cliente foi selecionado no dropdown, o nome vem dele. Se nenhum
    // foi selecionado, preserva o nome livre que já existia (entradas
    // antigas/importadas, lançadas antes deste ajuste) em vez de apagá-lo.
    clienteNome: clienteSelecionado ? clienteSelecionado.nome : (item ? item.clienteNome : ''),
    descricao: txtInput('ent_descricao')
  };
  if(id) Store.updateEntrada(id, dados); else Store.addEntrada(dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Entrada salva.');
}
/**
 * Selo de vencimento de uma venda fiado — pedido da Mayara: "quero a opção
 * quando eu colocar fiado, tenha a opção de data prevista de pagamento, e
 * nas vendas fiados ainda não recebida me sinalizar quando tiver perto de
 * receber". Usa Calc.diasParaVencer, mesma função já usada pros avisos de
 * vencimento de Custo Fixo/produto/insumo (nunca um cálculo de dias próprio
 * e divergente). Sem data prevista informada (venda antiga, ou a usuária não
 * preencheu — o campo é opcional): mostra só "—", nunca inventa uma data.
 */
function _ent_badgeVencimentoFiado(dataPrevista){
  if(!dataPrevista) return '<span class="small-muted">—</span>';
  const dias = Calc.diasParaVencer(dataPrevista);
  const dataFmt = fmtData(dataPrevista+'T00:00:00');
  if(dias==null) return escapeHtml(dataFmt);
  if(dias<0) return `<span class="badge badge-alerta" title="Era esperado para ${escapeHtml(dataFmt)}">⚠️ Atrasada (${Math.abs(dias)}d)</span>`;
  // "Perto de receber": limiar de 3 dias escolhido agora (não existia um
  // padrão de "perto do vencimento" pra pagamento em nenhuma outra tela —
  // só esse número for curto/longo demais na prática, é só mudar aqui).
  // Nunca bloqueia nada, só chama atenção visualmente.
  if(dias<=3) return `<span class="badge badge-alerta" title="Previsto para ${escapeHtml(dataFmt)}">⏰ ${dias===0?'Vence hoje':dias===1?'Vence amanhã':`Vence em ${dias} dias`}</span>`;
  return escapeHtml(dataFmt);
}
/* =====================================================================
   CONSOLIDADO DE FIADOS — pedido da Mayara: "eu quero um botão aqui [...]
   um local FIADOS, onde fica consolidado todos os fiados cadastrados, em
   status, em aberto, concluido, vencido. e que eu consiga filtrar".
   Modal (não uma tela nova no menu — ela pediu "um botão aqui", no
   espaço vazio ao lado do KPI "Valor previsto..." da tela de Entradas)
   com TODOS os fiados já cadastrados, de qualquer mês/ano, com filtro de
   status e busca por cliente. Motor: Calc.listarFiados (nunca recalcula
   nada por fora — mesmos Store.valorPagoVenda/saldoDevedorVenda do resto
   do sistema).
   ===================================================================== */
window._filtroFiados = window._filtroFiados || { status:'todos', busca:'' };

function abrirConsolidadoFiados(){
  Modal.openCustom(_fiados_renderModalHtml(), { wide:true });
}

function _fiados_renderModalHtml(){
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

  return `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>🧾 Fiados</h3>
    <p class="small-muted" style="margin-top:-6px;">Todas as vendas já registradas como fiado, de qualquer período — ${contagem.aberto} em aberto, ${contagem.vencido} vencido(s), ${contagem.concluido} concluído(s).</p>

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
              <button class="btn-icon" onclick="abrirDetalheVenda('${v.id}')" title="Ver venda">👁️</button>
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

    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Fechar</button>
    </div>
  `;
}

/** Reabre o mesmo modal com o filtro atualizado — lido direto dos campos
 * (sem fechar/perder foco do campo de busca, já que é chamado a cada
 * tecla digitada via oninput). */
function _fiados_mudarFiltro(){
  const selStatus = document.getElementById('fiados_filtroStatus');
  const inpBusca = document.getElementById('fiados_filtroBusca');
  window._filtroFiados = {
    status: selStatus ? selStatus.value : 'todos',
    busca: inpBusca ? inpBusca.value : ''
  };
  // Preserva o foco/cursor do campo de busca ao re-renderizar a cada
  // tecla digitada — sem isso, o campo perderia o foco a cada letra.
  const tinhaFocoBusca = document.activeElement && document.activeElement.id==='fiados_filtroBusca';
  const posicaoCursor = tinhaFocoBusca ? document.activeElement.selectionStart : null;
  Modal.openCustom(_fiados_renderModalHtml(), { wide:true });
  if(tinhaFocoBusca){
    const campo = document.getElementById('fiados_filtroBusca');
    if(campo){ campo.focus(); if(posicaoCursor!=null) campo.setSelectionRange(posicaoCursor, posicaoCursor); }
  }
}

/** Descreve os itens de uma venda numa linha curta, para a lista de vendas
 * órfãs (ver Store.listarVendasOrfas) — ex: "1x Sapato Casual" ou
 * "Bolo de cenoura ×4, Torta de limão ×1". Produto/serviço já excluído
 * depois da venda mostra "(excluído)" em vez de travar a tela. */
function _ent_resumoItensVenda(venda, state){
  const itens = venda.itens || [];
  if(itens.length===0) return 'venda sem itens';
  return itens.map(it=>{
    const nome = it.tipo==='servico'
      ? (state.servicos.find(s=>s.id===it.servicoId)?.nome || '(excluído)')
      : (state.fichas.find(f=>f.id===it.fichaId)?.nome || '(excluído)');
    return `${nome} ×${it.quantidade}`;
  }).join(', ');
}

/**
 * "Puxar tudo que o cliente me comprou" — pedido da Mayara. Modal somente
 * leitura com a lista combinada de Calc.historicoComprasCliente (vendas, de
 * qualquer status, + entradas avulsas desse cliente), mais recente primeiro,
 * com um total geral no fim. Cada venda tem um 👁️ que abre o detalhe/PDF
 * dela (abrirDetalheVenda, js/render-vendas.js).
 */
function abrirHistoricoCliente(clienteId){
  const cliente = Store.getCliente(clienteId);
  if(!cliente){ showToast('Cliente não encontrado.', 'erro'); return; }
  const state = Store.get();
  const historico = Calc.historicoComprasCliente(clienteId, state.vendas, state.entradas);
  const total = historico.reduce((s,h)=>s+(Number(h.valor)||0), 0);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Histórico de compras — ${escapeHtml(cliente.nome)}</h3>
    ${historico.length===0 ? `<p class="small-muted">Este cliente ainda não tem nenhuma compra ou entrada registrada.</p>` : `
    <div style="overflow-x:auto;">
    <table class="data-table">
      <thead><tr><th>Data</th><th>O que foi</th><th>Status</th><th class="num">Valor</th><th></th></tr></thead>
      <tbody>
        ${historico.map(h=>{
          if(h.tipo==='venda'){
            const resumo = h.itens && h.itens.length>0 ? _ent_resumoItensVenda({itens:h.itens}, state) : (h.descricao || 'venda sem itens');
            const statusHtml = h.status==='fiado'
              ? `<span class="badge badge-alerta">Fiado</span>`
              : `<span class="badge badge-verde">Pago</span>`;
            return `<tr>
              <td data-label="Data">${fmtData(h.data+'T00:00:00')}</td>
              <td data-label="O que foi">${escapeHtml(resumo)}<div style="margin-top:4px;">${selectStatusEntregaVendaHtml(h.statusEntrega, `_ent_mudarStatusEntregaVendaHistorico('${h.id}','${clienteId}', this.value)`)}</div></td>
              <td data-label="Status">${statusHtml}</td>
              <td data-label="Valor" class="num">${fmtBRL(h.valor)}</td>
              <td data-label="" style="text-align:right;"><button class="btn-icon" onclick="abrirDetalheVenda('${h.id}')" title="Ver venda">👁️</button></td>
            </tr>`;
          }
          return `<tr>
            <td data-label="Data">${fmtData(h.data+'T00:00:00')}</td>
            <td data-label="O que foi">${escapeHtml(h.descricao)||'<span class="small-muted">Entrada avulsa</span>'}</td>
            <td data-label="Status"><span class="badge badge-verde">Pago</span></td>
            <td data-label="Valor" class="num">${fmtBRL(h.valor)}</td>
            <td data-label=""></td>
          </tr>`;
        }).join('')}
      </tbody>
      <tfoot>
        <tr style="font-weight:700;border-top:2px solid var(--borda);">
          <td data-label=""></td><td data-label="">TOTAL</td><td data-label=""></td>
          <td data-label="Total" class="num">${fmtBRL(total)}</td><td data-label=""></td>
        </tr>
      </tfoot>
    </table>
    </div>`}
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Fechar</button>
    </div>
  `;
  Modal.openCustom(html);
}
/** Pedido da Mayara: mudar o status de entrega direto no histórico do
 * cliente, sem precisar abrir o "Ver venda" separado. Reabre o mesmo
 * modal (abrirHistoricoCliente é idempotente) pra refletir o valor novo. */
function _ent_mudarStatusEntregaVendaHistorico(vendaId, clienteId, novoStatus){
  const r = Store.mudarStatusEntregaVenda(vendaId, novoStatus);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Status de entrega atualizado.');
  abrirHistoricoCliente(clienteId);
}

/** Exclui uma venda órfã (sem nenhuma Entrada vinculada) direto da tela de
 * Entradas — mesmo Store.removeVenda de sempre (devolve estoque, some do
 * histórico e de "Produtos mais vendidos"). */
/**
 * Recupera a Entrada que faltou pra uma venda órfã — usa os próprios dados
 * da venda (data, valor, forma de pagamento, cliente, categoria, descrição)
 * pra recriar a entrada exatamente como Store.addVenda teria criado no
 * momento em que a venda foi registrada. É a ação recomendada quando o
 * dinheiro FOI recebido de verdade (o caso mais comum reportado: "registro
 * uma entrada e depois... some das entradas").
 */
function recuperarEntradaDeVendaOrfa(id){
  const venda = Store.getVenda(id);
  if(!venda) return;
  if(!confirmar(`Registrar a entrada de ${fmtBRL(venda.valorTotal)} (${fmtData(venda.data+'T00:00:00')}) referente a esta venda? Use isso só se o dinheiro dela foi mesmo recebido — a entrada volta a contar nos totais de caixa.`)) return;
  const nova = Store.recuperarEntradaDeVenda(id);
  if(!nova){
    showToast('Esta venda já tem uma entrada vinculada — nada foi alterado.', 'erro');
    App.rerender();
    return;
  }
  App.rerender();
  showToast('Entrada registrada — a venda voltou a ter o dinheiro contado no caixa.');
}

function excluirVendaOrfa(id){
  const venda = Store.getVenda(id);
  if(!venda) return;
  if(!confirmar('Excluir esta venda? Ela não tem nenhuma entrada vinculada, então o dinheiro dela já não está sendo contado em nenhum total. Excluir devolve o estoque baixado por ela e some com ela do histórico e de "Produtos mais vendidos". Esta ação não pode ser desfeita.')) return;
  Store.removeVenda(id);
  App.rerender();
  showToast('Venda órfã excluída — estoque devolvido.');
}

/** Exclui de uma vez todas as vendas órfãs encontradas (mesmo padrão de excluirEntradasSelecionadas). */
function excluirTodasVendasOrfas(){
  const orfas = Store.listarVendasOrfas();
  if(orfas.length===0) return;
  if(!confirmar(`Excluir ${orfas.length} venda(s) sem nenhuma entrada vinculada? O estoque baixado por elas será devolvido. Esta ação não pode ser desfeita.`)) return;
  orfas.forEach(v=>Store.removeVenda(v.id));
  App.rerender();
  showToast(`${orfas.length} venda(s) órfã(s) excluída(s) — estoque devolvido.`);
}

function excluirEntrada(id){
  // Pedido da usuária: quando a entrada foi gerada por uma venda,
  // Store.removeEntrada agora exclui a venda inteira junto (devolve
  // estoque, libera o produto de "já foi vendido") — avisamos isso ANTES
  // de excluir, pra não ser uma surpresa.
  const entrada = Store.getEntrada(id);
  const eDeVenda = !!(entrada && entrada.vendaId);
  const msg = eDeVenda
    ? 'Esta entrada foi gerada por uma venda. Excluir aqui também exclui a venda inteira (histórico e itens) e devolve o estoque baixado por ela. Continuar?'
    : 'Excluir esta entrada?';
  if(!confirmar(msg)) return;
  Store.removeEntrada(id);
  App.rerender();
  if(eDeVenda) showToast('Entrada e venda excluídas — o estoque baixado por ela foi devolvido.');
}

/** Marca/desmarca uma entrada para exclusão em massa (mesmo padrão de Produtos, js/render-fichas.js). */
function _ent_toggleSelecaoEntrada(id, checked){
  if(checked) window._entradasSelecionadas.add(id); else window._entradasSelecionadas.delete(id);
  if(!checked){ const checkTodas = document.getElementById('ent_checkTodas'); if(checkTodas) checkTodas.checked = false; }
  _ent_atualizarBarraSelecao();
}

/** Marca/desmarca todas as entradas atualmente visíveis (respeitando o filtro de mês/ano aplicado). */
function _ent_toggleSelecaoTodas(checkboxTodas){
  const marcado = checkboxTodas.checked;
  document.querySelectorAll('.ent-check-item').forEach(el=>{
    el.checked = marcado;
    if(marcado) window._entradasSelecionadas.add(el.value); else window._entradasSelecionadas.delete(el.value);
  });
  _ent_atualizarBarraSelecao();
}

function _ent_limparSelecao(){
  window._entradasSelecionadas.clear();
  document.querySelectorAll('.ent-check-item').forEach(el=>{ el.checked = false; });
  const checkTodas = document.getElementById('ent_checkTodas');
  if(checkTodas) checkTodas.checked = false;
  _ent_atualizarBarraSelecao();
}

function _ent_atualizarBarraSelecao(){
  const n = window._entradasSelecionadas.size;
  const barra = document.getElementById('ent_barraSelecao');
  if(barra) barra.style.display = n>0 ? 'flex' : 'none';
  const contagem = document.getElementById('ent_contagemSelecao');
  if(contagem) contagem.textContent = `${n} selecionado(s)`;
}

/** Exclui de uma vez todas as entradas marcadas (pedido da usuária: "opção de apagar vários na entrada e saída"). */
function excluirEntradasSelecionadas(){
  const ids = Array.from(window._entradasSelecionadas);
  if(ids.length===0) return;
  const resumo = ids.slice(0,5).map(id=>{ const e=Store.getEntrada(id); return e?`${fmtData(e.data+'T00:00:00')} (${fmtBRL(e.valor)})`:id; }).join(', ') + (ids.length>5?` e mais ${ids.length-5}`:'');
  // Mesmo aviso do exclusão individual (ver excluirEntrada) — quantas das
  // selecionadas vieram de uma venda, pra avisar que a venda também some.
  const qtdDeVenda = ids.filter(id=>{ const e=Store.getEntrada(id); return e && e.vendaId; }).length;
  const avisoVendas = qtdDeVenda>0 ? ` ${qtdDeVenda} delas foi(ram) gerada(s) por venda — a(s) venda(s) inteira(s) também será(ão) excluída(s) e o estoque baixado por ela(s) devolvido.` : '';
  if(!confirmar(`Excluir ${ids.length} entrada(s) selecionada(s)? ${resumo}.${avisoVendas} Esta ação não pode ser desfeita.`)) return;
  ids.forEach(id=>Store.removeEntrada(id));
  window._entradasSelecionadas.clear();
  showToast(`${ids.length} entrada(s) excluída(s).${qtdDeVenda>0?' Estoque das vendas excluídas foi devolvido.':''}`);
  App.rerender();
}
