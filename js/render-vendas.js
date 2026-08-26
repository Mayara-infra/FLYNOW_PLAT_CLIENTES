/* =====================================================================
   FLYNOW GESTÃO — Lógica de Vendas (Etapa 3, fundida com Entradas no Ajuste 7)
   ---------------------------------------------------------------------
   O catálogo de produtos vendáveis é a própria Ficha Técnica (não existe
   uma tabela "produtos" separada). Uma venda "paga" gera automaticamente
   uma Entrada (Etapa 2); uma venda "fiado" só vira Entrada quando for
   marcada como recebida — refletindo os indicadores "vendas no fiado" /
   "valores a receber" do Documento 03.

   NOTA (Ajuste 7): esta tela deixou de ter uma aba própria no menu — a
   usuária pediu para "Vendas" e "Entradas" virarem uma coisa só, já que
   toda venda paga é uma entrada. A tela de Entradas (js/render-entradas.js)
   agora mostra tudo (lançamentos, KPIs de venda, produtos mais vendidos,
   fiado pendente) numa única tela. Este arquivo continua existindo porque
   TODA a lógica de registrar uma venda com itens (produtos/serviços,
   desconto de estoque, ticket médio, ranking de produtos) mora aqui — a
   tela de Entradas só chama essas funções (abrirFormVenda, salvarVenda,
   confirmarRecebimentoVenda, excluirVenda, renderProdutosMaisVendidosHtml).
   Nada da lógica de dados mudou, só a apresentação virou uma tela só.
   ===================================================================== */

function renderProdutosMaisVendidosHtml(vendas, fichas, servicos){
  const ranking = Calc.itensMaisVendidos(vendas, fichas, servicos).slice(0,8);
  if(ranking.length===0) return '';
  return `
    <div class="card">
      <div class="card-header"><h2>Produtos mais vendidos no período</h2></div>
      <table class="data-table">
        <thead><tr><th>Produto</th><th class="num">Quantidade</th><th class="num">Faturamento</th></tr></thead>
        <tbody>
          ${ranking.map(p=>`
            <tr>
              <td data-label="Produto"><b>${escapeHtml(p.nome)}</b></td>
              <td data-label="Quantidade" class="num">${fmtNum(p.quantidade, p.quantidade%1?2:0)}</td>
              <td data-label="Faturamento" class="num">${fmtBRL(p.faturamento)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function mudarFiltroVendas(){
  const mes = parseInt(document.getElementById('ven_filtroMes').value, 10);
  const ano = parseInt(document.getElementById('ven_filtroAno').value, 10) || new Date().getFullYear();
  window._filtroVendas = { mes, ano };
  App.rerender();
}

/* ---------------------------- FORMULÁRIO DE NOVA VENDA ---------------------------- */
function abrirFormVenda(){
  const state = Store.get();
  if(state.fichas.length===0 && state.servicos.length===0){
    Modal.openCustom(`
      <button class="modal-close" onclick="Modal.closeCustom()">×</button>
      <h3>Nenhum produto ou serviço cadastrado</h3>
      <p class="small-muted">Cadastre pelo menos uma ficha técnica (produto) ou um serviço antes de registrar uma venda.</p>
      <div class="modal-actions">
        <button class="btn btn-secondary" onclick="Modal.closeCustom();App.navigate('servicos');">Ir para Serviços</button>
        <button class="btn btn-primary" onclick="Modal.closeCustom();App.navigate('fichas');">Ir para Fichas Técnicas</button>
      </div>
    `);
    return;
  }
  window._vendaItens = [_venda_linhaPadrao()];
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Nova venda</h3>
    <div class="form-grid">
      <div class="field"><label>Data <span class="req">*</span></label><input type="date" id="ven_data" value="${new Date().toISOString().substring(0,10)}"></div>
      <div class="field">
        <label>Cliente <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <select id="ven_cliente">
          <option value="">Sem cliente identificado</option>
          ${state.clientes.map(c=>`<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Forma de pagamento</label>
        <select id="ven_formaPagamento">
          <option value="">Não informado</option>
          ${FORMAS_PAGAMENTO.map(f=>`<option value="${f}">${f}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Status</label>
        <select id="ven_status">
          <option value="pago">Pago (gera entrada financeira automaticamente)</option>
          <option value="fiado">Fiado / a receber (não gera entrada ainda)</option>
        </select>
      </div>
    </div>

    <div class="card-header" style="margin-top:14px;"><h2 style="font-size:15px;">Produtos vendidos</h2><div class="actions"><button class="btn btn-secondary btn-sm" onclick="_venda_addLinha()">+ Adicionar item</button></div></div>
    <div id="vendaItensContainer"></div>
    <div class="kpi-tile highlight" style="max-width:260px;margin-top:10px;"><div class="lbl">Total da venda</div><div class="val" id="vendaTotalDisplay">${fmtBRL(0)}</div></div>

    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarVenda()">Registrar venda</button>
    </div>
  `;
  Modal.openCustom(html);
  _venda_rerenderRows();
}

function _precoSugeridoOuAtual(ficha){
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const r = Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state.taxas, Calc.totalCustosFixos(state.custosFixos));
  if(!r.erro) return Calc.arredonda(r.preco);
  return ficha.precoAtual || 0;
}

/** Monta uma linha de item padrão: prefere produto se houver, senão serviço. */
function _venda_linhaPadrao(){
  const state = Store.get();
  if(state.fichas.length>0){
    return { tipo:'produto', fichaId: state.fichas[0].id, servicoId: null, quantidade: 1, precoUnitario: _precoSugeridoOuAtual(state.fichas[0]) };
  }
  return { tipo:'servico', fichaId: null, servicoId: state.servicos[0].id, quantidade: 1, precoUnitario: state.servicos[0].valor };
}

function _venda_addLinha(){
  window._vendaItens.push(_venda_linhaPadrao());
  _venda_rerenderRows();
}
function _venda_removerLinha(idx){
  window._vendaItens.splice(idx, 1);
  _venda_rerenderRows();
}
function _venda_setCampo(idx, campo, valor){
  const linha = window._vendaItens[idx];
  if(!linha) return;
  if(campo==='quantidade' || campo==='precoUnitario'){
    linha[campo] = parseFloat(valor) || 0;
  }else{
    linha[campo] = valor;
  }
  _venda_atualizarTotal();
}
/** Troca o TIPO do item (produto/serviço) — reseta para o primeiro item disponível daquele tipo. */
function _venda_mudarTipo(idx, tipo){
  const state = Store.get();
  const linha = window._vendaItens[idx];
  if(!linha) return;
  linha.tipo = tipo;
  if(tipo==='servico'){
    const s = state.servicos[0];
    linha.fichaId = null; linha.servicoId = s ? s.id : null; linha.precoUnitario = s ? s.valor : 0;
  }else{
    const f = state.fichas[0];
    linha.servicoId = null; linha.fichaId = f ? f.id : null; linha.precoUnitario = f ? _precoSugeridoOuAtual(f) : 0;
  }
  _venda_rerenderRows();
}
/** Troca o produto OU serviço selecionado na linha (conforme o tipo atual). */
function _venda_mudarItem(idx, id){
  const state = Store.get();
  const linha = window._vendaItens[idx];
  if(!linha) return;
  if(linha.tipo==='servico'){
    const s = state.servicos.find(x=>x.id===id);
    linha.servicoId = id;
    linha.precoUnitario = s ? s.valor : 0;
  }else{
    const f = state.fichas.find(x=>x.id===id);
    linha.fichaId = id;
    linha.precoUnitario = f ? _precoSugeridoOuAtual(f) : 0;
  }
  _venda_rerenderRows();
}
function _venda_atualizarTotal(){
  const total = window._vendaItens.reduce((s,it)=>s + ((Number(it.quantidade)||0) * (Number(it.precoUnitario)||0)), 0);
  const el = document.getElementById('vendaTotalDisplay');
  if(el) el.textContent = fmtBRL(total);
}
function _venda_rerenderRows(){
  const state = Store.get();
  const container = document.getElementById('vendaItensContainer');
  if(!container) return;
  container.innerHTML = window._vendaItens.map((it, idx)=>{
    const temAmbos = state.fichas.length>0 && state.servicos.length>0;
    const fichaSelecionada = it.tipo==='produto' ? state.fichas.find(f=>f.id===it.fichaId) : null;
    let avisoEstoque = '';
    if(fichaSelecionada && fichaSelecionada.estoqueQtd!=null){
      const restante = fichaSelecionada.estoqueQtd - (Number(it.quantidade)||0);
      const minimo = fichaSelecionada.estoqueMinimo ?? fichaSelecionada.estoqueReporEm;
      const baixo = minimo!=null && restante<=minimo;
      avisoEstoque = `<div class="small-muted" style="grid-column:1/-1;${baixo?'color:var(--alerta,#b45309);':''}">Estoque atual: ${fmtNum(fichaSelecionada.estoqueQtd, fichaSelecionada.estoqueQtd%1?2:0)} · após esta venda: ${fmtNum(restante, restante%1?2:0)}${baixo?' — vai ficar no mínimo ou abaixo':''}</div>`;
    }
    return `
    <div class="item-row" style="grid-template-columns:${temAmbos?'0.8fr ':''}2fr 1fr 1fr auto;flex-wrap:wrap;">
      ${temAmbos ? `
      <select onchange="_venda_mudarTipo(${idx}, this.value)">
        <option value="produto" ${it.tipo==='produto'?'selected':''}>Produto</option>
        <option value="servico" ${it.tipo==='servico'?'selected':''}>Serviço</option>
      </select>` : ''}
      <div>
        <input type="text" class="busca-mini" placeholder="Buscar..." oninput="filtrarSelectPorTexto(this,'vendaSelectItem_${idx}')" style="width:100%;margin-bottom:4px;font-size:12.5px;padding:4px 8px;">
        <select id="vendaSelectItem_${idx}" onchange="_venda_mudarItem(${idx}, this.value)">
          ${it.tipo==='servico'
            ? state.servicos.map(s=>`<option value="${s.id}" data-busca="${escapeHtml(s.nome.toLowerCase())}" ${it.servicoId===s.id?'selected':''}>${escapeHtml(s.nome)} 🛠️</option>`).join('')
            : state.fichas.map(f=>`<option value="${f.id}" data-busca="${escapeHtml(f.nome.toLowerCase())}" ${it.fichaId===f.id?'selected':''}>${escapeHtml(f.nome)}</option>`).join('')
          }
        </select>
      </div>
      <input type="number" min="0.01" step="0.01" value="${it.quantidade}" oninput="_venda_setCampo(${idx},'quantidade',this.value)" placeholder="Qtd">
      <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" value="${it.precoUnitario}" oninput="_venda_setCampo(${idx},'precoUnitario',this.value)"></div>
      <button class="btn-icon" onclick="_venda_removerLinha(${idx})" ${window._vendaItens.length<=1?'disabled':''}>🗑️</button>
      ${avisoEstoque}
    </div>
  `;}).join('');
  _venda_atualizarTotal();
}

function salvarVenda(){
  const data = document.getElementById('ven_data').value;
  if(!data){ showToast('Informe a data da venda.', 'erro'); return; }
  const itensValidos = window._vendaItens.filter(it=>(it.fichaId || it.servicoId) && it.quantidade>0 && it.precoUnitario>=0);
  if(itensValidos.length===0){ showToast('Adicione pelo menos um item válido (quantidade maior que zero).', 'erro'); return; }
  const dados = {
    data,
    clienteId: document.getElementById('ven_cliente').value || null,
    formaPagamento: document.getElementById('ven_formaPagamento').value,
    status: document.getElementById('ven_status').value,
    itens: itensValidos
  };
  Store.addVenda(dados);
  Modal.closeCustom();
  App.rerender();
  showToast(dados.status==='pago' ? 'Venda registrada e entrada gerada automaticamente.' : 'Venda registrada como fiado (a receber).');
}

function confirmarRecebimentoVenda(id){
  if(!confirmar('Confirmar recebimento desta venda? Isso vai gerar a entrada financeira correspondente com a data de hoje.')) return;
  Store.marcarVendaRecebida(id);
  App.rerender();
  showToast('Recebimento confirmado.');
}

function excluirVenda(id){
  if(!confirmar('Excluir esta venda? A entrada financeira gerada por ela (se houver) não é apagada automaticamente — você pode removê-la separadamente em Entradas, se quiser.')) return;
  Store.removeVenda(id);
  App.rerender();
}
