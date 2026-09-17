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
  // Preferir sempre o preço de venda ATUAL cadastrado no produto — é o preço
  // que a empresa realmente cobra do cliente na ponta. O preço calculado
  // pela fórmula de precificação (margem desejada) só entra como estimativa
  // quando ainda não há preço de venda informado. Ajuste ligado à correção
  // do custo de produtos de revenda (ver Calc.calcularCustoFicha): antes,
  // produtos de revenda "por acidente" caíam sempre neste fallback (o
  // cálculo dava erro por falta de custo); agora que o custo deles é
  // calculado corretamente, o preço de venda atual precisa continuar sendo
  // priorizado explicitamente, para não sugerir aqui um preço-alvo teórico
  // no lugar do preço que já é praticado.
  if(ficha.precoAtual!=null && ficha.precoAtual>0) return ficha.precoAtual;
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const r = Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state.taxas, Calc.totalCustosFixos(state.custosFixos), state.fichas);
  return r.erro ? 0 : Calc.arredonda(r.preco);
}

/** Monta uma linha de item padrão: prefere produto se houver, senão serviço. */
function _venda_linhaPadrao(){
  const state = Store.get();
  if(state.fichas.length>0){
    return { tipo:'produto', fichaId: state.fichas[0].id, servicoId: null, quantidade: 1, precoUnitario: _precoSugeridoOuAtual(state.fichas[0]), tamanho: null };
  }
  return { tipo:'servico', fichaId: null, servicoId: state.servicos[0].id, quantidade: 1, precoUnitario: state.servicos[0].valor, tamanho: null };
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
  }else if(campo==='tamanho'){
    linha.tamanho = valor==='' ? null : Number(valor);
    _venda_rerenderRows();
    return;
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
  linha.tamanho = null;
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
    // Catálogo Online (piloto VK Shoes) — Etapa B: trocar de produto reseta
    // o tamanho escolhido (os tamanhos disponíveis mudam de um produto pro
    // outro; nunca reaproveita um tamanho do produto anterior).
    linha.tamanho = null;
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
    let seletorTamanho = '';
    if(fichaSelecionada && fichaSelecionada.temVariacao){
      // Catálogo Online (piloto VK Shoes) — Etapa B: exige escolher o
      // tamanho vendido; o aviso de estoque passa a ser sobre esse tamanho.
      seletorTamanho = `
        <select onchange="_venda_setCampo(${idx},'tamanho',this.value)" style="grid-column:1/-1;max-width:220px;">
          <option value="">Escolha o tamanho... *</option>
          ${(fichaSelecionada.variacoes||[]).slice().sort((a,b)=>a.tamanho-b.tamanho).map(v=>
            `<option value="${v.tamanho}" ${it.tamanho===v.tamanho?'selected':''}>Tam. ${v.tamanho} — ${v.estoqueQtd>0?`estoque: ${fmtNum(v.estoqueQtd, v.estoqueQtd%1?2:0)}`:'esgotado'}</option>`
          ).join('')}
        </select>`;
      if(it.tamanho!=null){
        const variacao = (fichaSelecionada.variacoes||[]).find(v=>v.tamanho===it.tamanho);
        if(variacao){
          const restante = variacao.estoqueQtd - (Number(it.quantidade)||0);
          const semEstoque = restante<0;
          avisoEstoque = `<div class="small-muted" style="grid-column:1/-1;${semEstoque?'color:var(--alerta,#b45309);':''}">Estoque do tamanho ${it.tamanho} atual: ${fmtNum(variacao.estoqueQtd, variacao.estoqueQtd%1?2:0)} · após esta venda: ${fmtNum(restante, restante%1?2:0)}${semEstoque?' — vai ficar negativo':''}</div>`;
        }
      }
    }else if(fichaSelecionada && fichaSelecionada.estoqueQtd!=null){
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
      ${seletorTamanho}
      ${avisoEstoque}
    </div>
  `;}).join('');
  _venda_atualizarTotal();
}

function salvarVenda(){
  const state = Store.get();
  const data = document.getElementById('ven_data').value;
  if(!data){ showToast('Informe a data da venda.', 'erro'); return; }
  const itensValidos = window._vendaItens.filter(it=>(it.fichaId || it.servicoId) && it.quantidade>0 && it.precoUnitario>=0);
  if(itensValidos.length===0){ showToast('Adicione pelo menos um item válido (quantidade maior que zero).', 'erro'); return; }
  // Catálogo Online (piloto VK Shoes) — Etapa B: todo item de produto com
  // variação de tamanho precisa ter um tamanho escolhido antes de salvar.
  const faltaTamanho = itensValidos.some(it=>{
    if(it.tipo!=='produto' || !it.fichaId) return false;
    const ficha = state.fichas.find(f=>f.id===it.fichaId);
    return ficha && ficha.temVariacao && it.tamanho==null;
  });
  if(faltaTamanho){ showToast('Escolha o tamanho vendido em todos os produtos com variação de tamanho.', 'erro'); return; }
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

/* =====================================================================
   AJUSTE PÓS-7.2 — "NOVA ENTRADA" ÚNICA
   ---------------------------------------------------------------------
   A usuária pediu (ponto 10 dos ajustes) uma única forma de lançar uma
   entrada, com data automática (mas editável), semana automática,
   categoria, item (automático dos produtos cadastrados, mas opcional),
   quantidade, cliente, descrição, valor automático (preço de venda x
   quantidade, editável), forma de pagamento, taxas (opcional) e
   desconto (opcional) — substituindo os antigos botões separados
   "Nova venda" e "Nova entrada simples" na tela de Entradas.

   Quando um item é escolhido: vira uma Venda de um item só (Store.
   addVenda) — assim o estoque é baixado automaticamente e os KPIs de
   vendas continuam corretos, exatamente como já acontecia. Quando
   nenhum item é escolhido: vira uma Entrada simples (Store.addEntrada),
   sem efeito nenhum sobre estoque — para recebimentos que não são
   venda de produto (ex: um aporte, um reembolso).

   "Taxas" é só informativo (não muda o valor lançado). "Desconto" já
   deve estar refletido no campo Valor (que é sempre o valor final) —
   fica guardado à parte só para lembrar depois que houve desconto.

   As funções abrirFormVenda/salvarVenda (multi-item) continuam
   existindo por trás — não são mais alcançadas por nenhum botão do
   menu, mas Store.addVenda (que ambas usam) é o mesmo motor.
   ===================================================================== */
/**
 * Monta as <option> do seletor "O que foi vendido" para o tipo escolhido
 * (produto = fichas técnicas, serviço = state.servicos) — usado tanto na
 * montagem inicial do formulário quanto ao trocar o tipo (_lanc_mudarTipoItem).
 */
function _lanc_htmlOpcoesItem(tipo, state){
  const lista = tipo==='servico' ? state.servicos : state.fichas;
  const rotuloVazio = tipo==='servico' ? '— Nenhum serviço específico —' : '— Nenhum produto específico —';
  return `<option value="">${rotuloVazio}</option>` +
    lista.map(x=>`<option value="${x.id}" data-busca="${escapeHtml(x.nome.toLowerCase())}">${escapeHtml(x.nome)}</option>`).join('');
}
function abrirFormLancamento(){
  const state = Store.get();
  const categorias = state.categorias.filter(c=>c.tipo==='entrada');
  const hoje = new Date().toISOString().substring(0,10);
  // Tipo inicial do item: produto se houver produto cadastrado, senão serviço.
  window._lancTipoItem = state.fichas.length>0 ? 'produto' : 'servico';
  const temAmbosTipos = state.fichas.length>0 && state.servicos.length>0;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Nova entrada</h3>
    <div class="form-grid">
      <div class="field"><label>Data <span class="req">*</span></label><input type="date" id="lc_data" value="${hoje}" onchange="_lanc_atualizarSemana()"></div>
      <div class="field"><label>Semana</label><input type="text" id="lc_semana" value="${Calc.semanaDoAno(hoje) ?? ''}" disabled></div>
      <div class="field">
        <label>Categoria</label>
        <select id="lc_categoria" onchange="_lanc_categoriaEscolhidaManualmente()">
          <option value="">Sem categoria</option>
          ${categorias.map(c=>`<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="grid-column:1/-1;">
        <label>O que foi vendido <span style="font-weight:400;color:var(--texto-fraco)">(opcional — deixe em branco para um recebimento sem produto/serviço vinculado)</span></label>
        ${temAmbosTipos ? `
        <select id="lc_tipoItem" onchange="_lanc_mudarTipoItem(this.value)" style="max-width:170px;margin-bottom:6px;">
          <option value="produto" selected>Produto</option>
          <option value="servico">Serviço</option>
        </select>` : ''}
        <input type="text" class="busca-mini" id="lc_buscaItem" placeholder="Buscar..." oninput="filtrarSelectPorTexto(this,'lc_item')" style="width:100%;margin-bottom:4px;font-size:12.5px;padding:4px 8px;">
        <select id="lc_item" onchange="_lanc_mudarItem()">
          ${_lanc_htmlOpcoesItem(window._lancTipoItem, state)}
        </select>
      </div>
      <div class="field" id="lc_qtdWrap" style="display:none;"><label>Quantidade</label><input type="number" min="0.01" step="0.01" id="lc_quantidade" value="1" oninput="_lanc_recalcularValor()"></div>
      <div class="field" id="lc_tamanhoWrap" style="display:none;">
        <label>Tamanho vendido <span class="req">*</span></label>
        <select id="lc_tamanho" onchange="_lanc_recalcularValor()"></select>
      </div>
      <div class="field">
        <label>Cliente <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <select id="lc_clienteId">
          <option value="">Sem cliente identificado</option>
          ${state.clientes.map(c=>`<option value="${c.id}">${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="grid-column:1/-1;"><label>Descrição <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><input type="text" id="lc_descricao" placeholder="Opcional"></div>
      <div class="field">
        <label>Valor <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="lc_valor" value="0.00" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor válido (maior ou igual a zero).</span>
      </div>
      <div class="field">
        <label>Forma de pagamento</label>
        <select id="lc_formaPagamento">
          <option value="">Não informado</option>
          ${FORMAS_PAGAMENTO.map(f=>`<option value="${f}">${f}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>Taxas <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="lc_taxas" placeholder="0,00"></div></div>
      <div class="field"><label>Desconto <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="lc_desconto" placeholder="0,00" oninput="_lanc_recalcularValor()"></div></div>
      <div class="field" id="lc_statusWrap" style="display:none;">
        <label>Status</label>
        <select id="lc_status">
          <option value="pago">Pago (gera a entrada agora)</option>
          <option value="fiado">Fiado / a receber (só gera a entrada quando for recebido)</option>
        </select>
      </div>
    </div>
    <div id="lc_avisoEstoque"></div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarLancamento()">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
/** Troca entre listar produtos (fichas) ou serviços em "O que foi vendido" — reseta a busca e o item escolhido. */
function _lanc_mudarTipoItem(tipo){
  window._lancTipoItem = tipo==='servico' ? 'servico' : 'produto';
  const state = Store.get();
  const select = document.getElementById('lc_item');
  if(select) select.innerHTML = _lanc_htmlOpcoesItem(window._lancTipoItem, state);
  const busca = document.getElementById('lc_buscaItem');
  if(busca) busca.value = '';
  _lanc_mudarItem();
}
function _lanc_atualizarSemana(){
  const data = document.getElementById('lc_data').value;
  const el = document.getElementById('lc_semana');
  if(el) el.value = Calc.semanaDoAno(data) ?? '';
}
/**
 * Catálogo Online (piloto VK Shoes) — Etapa B: monta as <option> do seletor
 * de tamanho a partir das variações já cadastradas no produto (ver Etapa A),
 * mostrando o estoque de cada tamanho pra ajudar a escolher (e deixando claro
 * quando um tamanho está esgotado, sem impedir a venda — ver Store.addVenda).
 */
function _lanc_htmlOpcoesTamanho(ficha){
  return `<option value="">Escolha o tamanho...</option>` +
    (ficha.variacoes||[]).slice().sort((a,b)=>a.tamanho-b.tamanho).map(v=>
      `<option value="${v.tamanho}">Tam. ${v.tamanho} — ${v.estoqueQtd>0?`estoque: ${fmtNum(v.estoqueQtd, v.estoqueQtd%1?2:0)}`:'esgotado'}</option>`
    ).join('');
}
/** Mostra/esconde os campos que só fazem sentido quando um produto/serviço foi escolhido (quantidade, status fiado, tamanho) e recalcula o valor sugerido. */
function _lanc_mudarItem(){
  const state = Store.get();
  const itemId = document.getElementById('lc_item').value;
  const wrapQtd = document.getElementById('lc_qtdWrap');
  const wrapStatus = document.getElementById('lc_statusWrap');
  const wrapTamanho = document.getElementById('lc_tamanhoWrap');
  const selectTamanho = document.getElementById('lc_tamanho');
  if(wrapQtd) wrapQtd.style.display = itemId ? '' : 'none';
  if(wrapStatus) wrapStatus.style.display = itemId ? '' : 'none';
  // Catálogo Online (piloto VK Shoes) — Etapa B: produto com variação de
  // tamanho passa a exigir escolher o tamanho vendido, pra descontar do
  // tamanho certo (nunca do "estoque atual" genérico, que aqui é só a soma
  // de todos os tamanhos — ver sql/025).
  const ficha = (itemId && window._lancTipoItem!=='servico') ? state.fichas.find(f=>f.id===itemId) : null;
  if(ficha && ficha.temVariacao){
    if(wrapTamanho) wrapTamanho.style.display = '';
    if(selectTamanho) selectTamanho.innerHTML = _lanc_htmlOpcoesTamanho(ficha);
  }else{
    if(wrapTamanho) wrapTamanho.style.display = 'none';
    if(selectTamanho) selectTamanho.innerHTML = '';
  }
  // Puxar categoria automática pelo cadastro só existe para produtos (fichas
  // técnicas têm um campo "categoria" próprio; serviços não têm equivalente).
  if(window._lancTipoItem!=='servico') _lanc_puxarCategoriaDoProduto(itemId);
  _lanc_recalcularValor();
}
/**
 * Ajuste pós-7.3 — "puxa a categoria de entrada de acordo com o cadastro":
 * ao escolher um produto, a categoria financeira do lançamento passa a
 * seguir automaticamente a categoria já cadastrada nesse produto (ficha.
 * categoria — ex: "Espetinho", "Bebidas"), criando a categoria financeira
 * correspondente na hora se ainda não existir. NUNCA sobrescreve uma
 * categoria que a própria usuária já escolheu manualmente no select (só
 * substitui um valor deixado pelo preenchimento automático de um produto
 * anterior) — ver _lanc_categoriaEscolhidaManualmente().
 */
function _lanc_categoriaEscolhidaManualmente(){
  const select = document.getElementById('lc_categoria');
  if(select) select.dataset.manual = '1';
}
function _lanc_puxarCategoriaDoProduto(fichaId){
  const selectCategoria = document.getElementById('lc_categoria');
  if(!fichaId || !selectCategoria) return;
  if(selectCategoria.value && selectCategoria.dataset.manual==='1') return;
  const state = Store.get();
  const ficha = state.fichas.find(f=>f.id===fichaId);
  if(!ficha || !ficha.categoria) return;
  const categoria = Store.obterOuCriarCategoriaEntradaPorNome(ficha.categoria);
  if(!categoria) return;
  const jaExisteOption = [...selectCategoria.options].some(op=>op.value===categoria.id);
  if(!jaExisteOption){
    selectCategoria.insertAdjacentHTML('beforeend', `<option value="${categoria.id}">${escapeHtml(categoria.nome)}</option>`);
  }
  selectCategoria.value = categoria.id;
}
/** Valor sugerido = preço de venda do item x quantidade, menos o desconto informado — sempre editável depois. */
function _lanc_recalcularValor(){
  const state = Store.get();
  const itemId = document.getElementById('lc_item').value;
  const avisoEl = document.getElementById('lc_avisoEstoque');
  if(!itemId){
    if(avisoEl) avisoEl.innerHTML = '';
    return;
  }
  const ehServico = window._lancTipoItem==='servico';
  const ficha = ehServico ? null : state.fichas.find(f=>f.id===itemId);
  const servico = ehServico ? state.servicos.find(s=>s.id===itemId) : null;
  const qtd = parseFloat(document.getElementById('lc_quantidade').value) || 0;
  const desconto = parseFloat(document.getElementById('lc_desconto').value) || 0;
  const precoUnit = ficha ? _precoSugeridoOuAtual(ficha) : (servico ? Number(servico.valor)||0 : 0);
  const sugerido = Math.max(0, (precoUnit*qtd) - desconto);
  const valorEl = document.getElementById('lc_valor');
  if(valorEl) valorEl.value = sugerido.toFixed(2);
  // Aviso de estoque só se aplica a produtos — serviços não têm estoque.
  if(avisoEl){
    if(ficha && ficha.temVariacao){
      // Catálogo Online (piloto VK Shoes) — Etapa B: aviso é sobre o
      // TAMANHO escolhido, não sobre o "estoque atual" genérico da ficha
      // (que é só a soma de todos os tamanhos).
      const tamanhoSel = document.getElementById('lc_tamanho');
      const tamanho = tamanhoSel && tamanhoSel.value ? Number(tamanhoSel.value) : null;
      const variacao = tamanho!=null ? (ficha.variacoes||[]).find(v=>v.tamanho===tamanho) : null;
      if(variacao){
        const restante = variacao.estoqueQtd - qtd;
        const semEstoque = restante<0;
        avisoEl.innerHTML = `<div class="small-muted" style="margin-top:4px;${semEstoque?'color:var(--alerta,#b45309);':''}">Estoque do tamanho ${tamanho} atual: ${fmtNum(variacao.estoqueQtd, variacao.estoqueQtd%1?2:0)} · após esta venda: ${fmtNum(restante, restante%1?2:0)}${semEstoque?' — vai ficar negativo (sem estoque desse tamanho)':''}</div>`;
      }else{
        avisoEl.innerHTML = '';
      }
    }else if(ficha && ficha.estoqueQtd!=null){
      const restante = ficha.estoqueQtd - qtd;
      const minimo = ficha.estoqueMinimo ?? ficha.estoqueReporEm;
      const baixo = minimo!=null && restante<=minimo;
      avisoEl.innerHTML = `<div class="small-muted" style="margin-top:4px;${baixo?'color:var(--alerta,#b45309);':''}">Estoque atual: ${fmtNum(ficha.estoqueQtd, ficha.estoqueQtd%1?2:0)} · após esta entrada: ${fmtNum(restante, restante%1?2:0)}${baixo?' — vai ficar no mínimo ou abaixo':''}</div>`;
    }else{
      avisoEl.innerHTML = '';
    }
  }
}
function salvarLancamento(){
  const state = Store.get();
  const data = document.getElementById('lc_data').value;
  const valor = numInput('lc_valor');
  const dataInvalida = !data;
  const valorInvalido = valor<0 || document.getElementById('lc_valor').value==='';
  setErro('lc_data', dataInvalida);
  setErro('lc_valor', valorInvalido);
  if(dataInvalida || valorInvalido){ showToast('Verifique os campos destacados.', 'erro'); return; }

  const itemId = document.getElementById('lc_item').value || null;
  const ehServico = window._lancTipoItem==='servico';
  const categoriaId = document.getElementById('lc_categoria').value || null;
  const clienteId = document.getElementById('lc_clienteId').value || null;
  const clienteSelecionado = clienteId ? state.clientes.find(c=>c.id===clienteId) : null;
  const descricao = txtInput('lc_descricao');
  const formaPagamento = document.getElementById('lc_formaPagamento').value;
  const taxasVal = document.getElementById('lc_taxas').value;
  const descontoVal = document.getElementById('lc_desconto').value;
  const taxas = taxasVal==='' ? null : (parseFloat(taxasVal)||0);
  const desconto = descontoVal==='' ? null : (parseFloat(descontoVal)||0);

  if(itemId){
    const ficha = ehServico ? null : state.fichas.find(f=>f.id===itemId);
    const servico = ehServico ? state.servicos.find(s=>s.id===itemId) : null;
    const nomeItem = ficha ? ficha.nome : (servico ? servico.nome : '');
    const quantidade = parseFloat(document.getElementById('lc_quantidade').value) || 0;
    if(quantidade<=0){ showToast('Informe uma quantidade maior que zero.', 'erro'); return; }
    // Catálogo Online (piloto VK Shoes) — Etapa B: produto com variação de
    // tamanho passa a EXIGIR o tamanho vendido (sem ele não dá pra saber de
    // qual tamanho descontar o estoque). Estoque zerado não bloqueia a venda
    // — só avisa — decisão confirmada com a usuária.
    let tamanho = null;
    let avisoEstoqueTamanho = false;
    if(ficha && ficha.temVariacao){
      const tamanhoVal = document.getElementById('lc_tamanho').value;
      if(!tamanhoVal){ showToast('Escolha o tamanho vendido.', 'erro'); return; }
      tamanho = Number(tamanhoVal);
      const variacao = (ficha.variacoes||[]).find(v=>v.tamanho===tamanho);
      if(variacao && (variacao.estoqueQtd - quantidade) < 0) avisoEstoqueTamanho = true;
    }
    const status = document.getElementById('lc_status').value;
    // O valor final (já com desconto/edição manual considerados) é sempre respeitado —
    // por isso reconstruímos o preço unitário efetivo a partir dele, em vez de aplicar
    // o desconto uma segunda vez dentro de Store.addVenda.
    const precoUnitarioEfetivo = quantidade>0 ? valor/quantidade : 0;
    Store.addVenda({
      data, clienteId, clienteNome: clienteSelecionado ? clienteSelecionado.nome : '', categoriaId, descricao: descricao || nomeItem, formaPagamento, status,
      taxas, desconto,
      itens: [ehServico
        ? { tipo:'servico', servicoId: itemId, quantidade, precoUnitario: precoUnitarioEfetivo }
        : { tipo:'produto', fichaId: itemId, quantidade, precoUnitario: precoUnitarioEfetivo, tamanho }]
    });
    Modal.closeCustom();
    App.rerender();
    if(avisoEstoqueTamanho){
      showToast(`Registrado — atenção: o tamanho ${tamanho} ficou sem estoque (ou negativo).`, 'erro');
    }else{
      showToast(status==='pago' ? 'Entrada registrada' + (ehServico?'.':' e estoque atualizado.') : 'Registrado como fiado (a receber).');
    }
  }else{
    Store.addEntrada({ data, valor, categoriaId, formaPagamento, clienteId, clienteNome: clienteSelecionado ? clienteSelecionado.nome : '', descricao, taxas, desconto });
    Modal.closeCustom();
    App.rerender();
    showToast('Entrada salva.');
  }
}
