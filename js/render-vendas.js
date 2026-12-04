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
   parte da lógica de registrar uma venda mora aqui — a tela de Entradas
   chama abrirFormLancamento, confirmarRecebimentoVenda e
   renderProdutosMaisVendidosHtml (a lógica de "Nova entrada"/"Nova venda"
   única, mais abaixo neste arquivo).

   LIMPEZA (Parte 45.2, pedido da usuária — "achando algumas funções
   redundantes e confusa"): este arquivo tinha uma segunda implementação
   inteira de "Nova venda", com carrinho de vários itens numa lista
   (abrirFormVenda/salvarVenda/excluirVenda/mudarFiltroVendas e a família
   _venda_*), de antes do Ajuste pós-7.2 ter criado o formulário único de
   "Nova entrada" (abrirFormLancamento, mais abaixo). Essa implementação
   antiga nunca foi removida quando o botão que a abria saiu do menu — ela
   ficou no código sem nenhum botão/link chamando-a (confirmado por busca
   em todo o js/: nenhuma delas aparece fora deste próprio arquivo), então
   foi removida agora. A única função que esse bloco antigo usava e que
   também é usada pelo formulário atual (_precoSugeridoOuAtual) foi mantida.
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

async function confirmarRecebimentoVenda(id){
  if(!confirmar('Confirmar recebimento desta venda? Isso vai gerar a entrada financeira correspondente com a data de hoje.')) return;
  const venda = Store.marcarVendaRecebida(id);
  // Espera a gravação de verdade terminar antes de avisar "confirmado" —
  // mesmo motivo do salvarLancamento() em Nova entrada (ver comentário lá):
  // reduz o risco de a pessoa trocar de aba logo depois de confirmar e a
  // Entrada gerada se perder no meio do caminho.
  if(venda && venda._prontoEscrita) await venda._prontoEscrita;
  App.rerender();
  showToast('Recebimento confirmado.');
}

/* =====================================================================
   PAGAMENTO PARCIAL DE VENDA FIADO — pedido da Mayara: "implementar a uma
   venda que é fiado, a possibilidade de ir dando baixa de acordo com o
   valor que o cliente for pagando, nem sempre ele paga tudo de uma vez".
   Mini-modal simples (mesmo padrão de abrirAdicionarItemVenda acima) —
   aberto a partir do botão "Registrar pagamento" no card "Vendas fiado
   ainda não recebidas" (js/render-entradas.js), conforme ela escolheu.
   Motor: Store.registrarPagamentoParcialVenda (js/store.js) — cada
   pagamento parcial vira uma Entrada própria, e a venda vira "pago"
   sozinha quando a soma dos pagamentos bater com o valor total.
   ===================================================================== */
function abrirRegistrarPagamentoParcial(vendaId){
  const venda = Store.getVenda(vendaId);
  if(!venda){ showToast('Venda não encontrada.', 'erro'); return; }
  if(venda.status!=='fiado'){ showToast('Esta venda já foi totalmente recebida.', 'erro'); return; }
  const saldoDevedor = Store.saldoDevedorVenda(vendaId);
  const jaPago = Store.valorPagoVenda(vendaId);
  const hoje = new Date().toISOString().substring(0,10);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Registrar pagamento parcial</h3>
    <p class="small-muted" style="margin-top:-6px;">
      Valor total da venda: <b>${fmtBRL(venda.valorTotal)}</b>
      ${jaPago>0 ? ` · já pago: <b>${fmtBRL(jaPago)}</b>` : ''}
      · saldo devedor: <b>${fmtBRL(saldoDevedor)}</b>
    </p>
    <div class="form-grid single">
      <div class="field">
        <label>Valor pago agora <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0.01" step="0.01" max="${saldoDevedor}" id="pp_valor" value="${saldoDevedor.toFixed(2)}"></div>
        <span class="small-muted">Deixe o valor cheio pra quitar tudo de uma vez, ou diminua pra registrar só uma parte.</span>
      </div>
      <div class="field"><label>Data do pagamento</label><input type="date" id="pp_data" value="${hoje}"></div>
      <div class="field">
        <label>Forma de pagamento</label>
        <select id="pp_formaPagamento">
          ${FORMAS_PAGAMENTO.map(f=>`<option value="${f}" ${venda.formaPagamento===f?'selected':''}>${f}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" id="pp_btnSalvar" onclick="confirmarRegistrarPagamentoParcial('${vendaId}')">Registrar</button>
    </div>
  `;
  Modal.openCustom(html);
}
async function confirmarRegistrarPagamentoParcial(vendaId){
  const valor = parseFloat(document.getElementById('pp_valor').value);
  if(isNaN(valor) || valor<=0){ showToast('Informe um valor de pagamento maior que zero.', 'erro'); return; }
  const data = document.getElementById('pp_data').value || new Date().toISOString().substring(0,10);
  const formaPagamento = document.getElementById('pp_formaPagamento').value;
  const r = Store.registrarPagamentoParcialVenda(vendaId, { valor, data, formaPagamento });
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  const btn = document.getElementById('pp_btnSalvar');
  if(btn) btn.disabled = true;
  // Mesmo motivo de sempre (ver confirmarRecebimentoVenda/salvarLancamento):
  // só fecha/confirma sucesso depois da gravação de verdade terminar.
  if(r.entrada && r.entrada._prontoEscrita) await r.entrada._prontoEscrita;
  Modal.closeCustom();
  App.rerender();
  showToast(r.quitada ? 'Pagamento registrado — venda totalmente quitada.' : `Pagamento parcial registrado. Saldo restante: ${fmtBRL(r.saldoDevedor)}.`);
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

   A antiga implementação "Nova venda" com carrinho de vários itens
   (abrirFormVenda/salvarVenda) que existia por trás disso foi removida na
   Parte 45.2 — não era mais alcançada por nenhum botão do menu. O motor
   continua o mesmo: Store.addVenda, chamado por salvarLancamento abaixo.
   ===================================================================== */
/**
 * Monta as <option> do seletor "O que foi vendido" para o tipo escolhido
 * (produto = fichas técnicas, serviço = state.servicos) — usado tanto na
 * montagem inicial do formulário quanto ao trocar o tipo (_lanc_mudarTipoItem).
 */
function _lanc_htmlOpcoesItem(tipo, state){
  const lista = tipo==='servico' ? state.servicos : state.fichas;
  const rotuloVazio = tipo==='servico' ? '— Nenhum serviço específico —' : '— Nenhum produto específico —';
  // Pedido da Mayara: a lista vinha na ordem em que os produtos/serviços
  // foram cadastrados — com o catálogo crescendo, ficava difícil achar um
  // item específico rolando a lista toda. Agora sempre em ordem alfabética
  // (mesmo padrão de acentuação/maiúscula já usado em outras listas do
  // sistema, ex.: Fichas Técnicas e Insumos).
  const listaOrdenada = lista.slice().sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR',{sensitivity:'base'}));
  // Pedido da Mayara: "nas vendas e entradas, ao escolher o produto, já
  // veja o preço" — cada opção do <select> agora mostra o preço ao lado
  // do nome, sem precisar escolher pra só então ver o preço aparecer no
  // campo "Preço unitário" (mesmo padrão já usado no "Adicionar produto"
  // do Orçamento). Produto usa o mesmo preço que já era sugerido ao
  // escolher (_precoSugeridoOuAtual — preço de venda atual, ou a
  // estimativa da precificação quando ainda não há preço cadastrado);
  // serviço usa o valor cadastrado dele.
  return `<option value="">${rotuloVazio}</option>` +
    listaOrdenada.map(x=>{
      const preco = tipo==='servico' ? (Number(x.valor)||0) : _precoSugeridoOuAtual(x);
      return `<option value="${x.id}" data-busca="${escapeHtml(x.nome.toLowerCase())}">${escapeHtml(x.nome)} — ${fmtBRL(preco)}</option>`;
    }).join('');
}
function abrirFormLancamento(){
  const state = Store.get();
  const categorias = state.categorias.filter(c=>c.tipo==='entrada');
  const hoje = new Date().toISOString().substring(0,10);
  // Tipo inicial do item: produto se houver produto cadastrado, senão serviço.
  window._lancTipoItem = state.fichas.length>0 ? 'produto' : 'servico';
  const temAmbosTipos = state.fichas.length>0 && state.servicos.length>0;
  _pagDividido_reset('lc');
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
      <div class="field" id="lc_itemDescricaoWrap" style="display:none;grid-column:1/-1;">
        <label>Descrição do produto <span style="font-weight:400;color:var(--texto-fraco)">(opcional) — detalhe pro cliente</span></label>
        <textarea id="lc_itemDescricao" rows="2" placeholder="Ex: cor combinada, medida, modelo..."></textarea>
      </div>
      <div class="field" id="lc_qtdWrap" style="display:none;"><label>Quantidade</label><input type="number" min="0.01" step="0.01" id="lc_quantidade" value="1" oninput="_lanc_recalcularValor()"></div>
      <div class="field" id="lc_corWrap" style="display:none;">
        <label>Cor vendida <span class="req">*</span></label>
        <select id="lc_cor" onchange="_lanc_mudarCor()"></select>
      </div>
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
      ${pagamentoDivididoHtml('lc')}
      <div class="field"><label>Taxas <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="lc_taxas" placeholder="0,00"></div></div>
      <div class="field"><label>Desconto <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="lc_desconto" placeholder="0,00" oninput="_lanc_recalcularValor()"></div></div>
      <div class="field" id="lc_statusWrap" style="display:none;">
        <label>Status</label>
        <select id="lc_status" onchange="_lanc_mudarStatus()">
          <option value="pago">Pago (gera a entrada agora)</option>
          <option value="fiado">Fiado / a receber (só gera a entrada quando for recebido)</option>
        </select>
      </div>
      <div class="field" id="lc_dataPrevistaWrap" style="display:none;">
        <label>Data prevista de pagamento <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="date" id="lc_dataPrevista">
      </div>
      <div class="field" id="lc_statusEntregaWrap" style="display:none;">
        <label>Status de entrega</label>
        <select id="lc_statusEntrega">
          <option value="programada" selected>Programada</option>
          <option value="entregue">Entregue</option>
          <option value="concluida">Finalizada</option>
        </select>
      </div>
    </div>
    <div id="lc_avisoEstoque"></div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" id="lc_btnSalvar" onclick="salvarLancamento()">Salvar</button>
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
 * Catálogo Online — Etapa B: monta as <option> do seletor
 * de tamanho a partir das variações já cadastradas no produto (ver Etapa A),
 * mostrando o estoque de cada tamanho pra ajudar a escolher (e deixando claro
 * quando um tamanho está esgotado, sem impedir a venda — ver Store.addVenda).
 */
function _lanc_htmlOpcoesTamanho(ficha, corId){
  corId = corId || null;
  return `<option value="">Escolha o tamanho...</option>` +
    (ficha.variacoes||[]).filter(v=>(v.corId||null)===corId).slice().sort((a,b)=>(a.ordem||0)-(b.ordem||0)).map(v=>
      `<option value="${escapeHtml(v.tamanho)}">Tam. ${escapeHtml(v.tamanho)} — ${v.estoqueQtd>0?`estoque: ${fmtNum(v.estoqueQtd, v.estoqueQtd%1?2:0)}`:'esgotado'}</option>`
    ).join('');
}
/**
 * Cores por produto (Fase 4, parte 76, ver sql/039) — monta as <option> do
 * seletor de cor a partir das cores já cadastradas no produto (cada uma com
 * sua própria grade de tamanhos/estoque, escolhida a seguir em
 * _lanc_htmlOpcoesTamanho). Sem bolinha aqui (é um <select> nativo) — só o
 * nome, pra ficar simples de escolher rápido numa venda.
 */
function _lanc_htmlOpcoesCor(ficha){
  return `<option value="">Escolha a cor...</option>` +
    (ficha.cores||[]).slice().sort((a,b)=>(a.ordem||0)-(b.ordem||0)).map(c=>
      `<option value="${c.id}">${escapeHtml(c.nome)}</option>`
    ).join('');
}
/** Cores por produto: ao escolher a cor, a grade de tamanho passa a ser SÓ da cor escolhida (estoque independente por cor — ver sql/039). */
function _lanc_mudarCor(){
  const state = Store.get();
  const itemId = document.getElementById('lc_item').value;
  const ficha = (itemId && window._lancTipoItem!=='servico') ? state.fichas.find(f=>f.id===itemId) : null;
  const corId = document.getElementById('lc_cor').value || null;
  const wrapTamanho = document.getElementById('lc_tamanhoWrap');
  const selectTamanho = document.getElementById('lc_tamanho');
  if(ficha && ficha.temVariacao && corId){
    if(wrapTamanho) wrapTamanho.style.display = '';
    if(selectTamanho) selectTamanho.innerHTML = _lanc_htmlOpcoesTamanho(ficha, corId);
  }else{
    if(wrapTamanho) wrapTamanho.style.display = 'none';
    if(selectTamanho) selectTamanho.innerHTML = '';
  }
  _lanc_recalcularValor();
}
/** Mostra/esconde os campos que só fazem sentido quando um produto/serviço foi escolhido (quantidade, status fiado, tamanho) e recalcula o valor sugerido. */
function _lanc_mudarItem(){
  const state = Store.get();
  const itemId = document.getElementById('lc_item').value;
  const wrapQtd = document.getElementById('lc_qtdWrap');
  const wrapStatus = document.getElementById('lc_statusWrap');
  const wrapStatusEntrega = document.getElementById('lc_statusEntregaWrap');
  const wrapCor = document.getElementById('lc_corWrap');
  const selectCor = document.getElementById('lc_cor');
  const wrapTamanho = document.getElementById('lc_tamanhoWrap');
  const selectTamanho = document.getElementById('lc_tamanho');
  const wrapItemDescricao = document.getElementById('lc_itemDescricaoWrap');
  const itemDescricao = document.getElementById('lc_itemDescricao');
  if(wrapQtd) wrapQtd.style.display = itemId ? '' : 'none';
  // Descrição do produto (generalização de orcamentos_itens.descricao, ver
  // sql/054) — só faz sentido junto com um item escolhido; some (e limpa) o
  // texto se a pessoa tirar o item depois de já ter digitado algo.
  if(wrapItemDescricao) wrapItemDescricao.style.display = itemId ? '' : 'none';
  if(!itemId && itemDescricao) itemDescricao.value = '';
  if(wrapStatus) wrapStatus.style.display = itemId ? '' : 'none';
  // Status de entrega (pedido da Mayara: Programada/Entregue/Concluída) só
  // faz sentido quando a entrada é mesmo uma venda de produto/serviço — sem
  // item escolhido não existe "entrega" nenhuma, só um recebimento solto.
  if(wrapStatusEntrega) wrapStatusEntrega.style.display = itemId ? '' : 'none';
  // Catálogo Online — Etapa B: produto com variação de
  // tamanho passa a exigir escolher o tamanho vendido, pra descontar do
  // tamanho certo (nunca do "estoque atual" genérico, que aqui é só a soma
  // de todos os tamanhos — ver sql/025).
  const ficha = (itemId && window._lancTipoItem!=='servico') ? state.fichas.find(f=>f.id===itemId) : null;
  // Cores por produto (Fase 4, parte 76, ver sql/039): produto com
  // tem_cor=true exige escolher a COR antes do tamanho — a grade de tamanho
  // exibida depende de qual cor foi escolhida (cada cor tem seu próprio
  // estoque por tamanho, totalmente independente).
  if(ficha && ficha.temCor){
    if(wrapCor) wrapCor.style.display = '';
    if(selectCor) selectCor.innerHTML = _lanc_htmlOpcoesCor(ficha);
    if(wrapTamanho) wrapTamanho.style.display = 'none';
    if(selectTamanho) selectTamanho.innerHTML = '';
  }else{
    if(wrapCor) wrapCor.style.display = 'none';
    if(selectCor) selectCor.innerHTML = '';
    if(ficha && ficha.temVariacao){
      if(wrapTamanho) wrapTamanho.style.display = '';
      if(selectTamanho) selectTamanho.innerHTML = _lanc_htmlOpcoesTamanho(ficha, null);
    }else{
      if(wrapTamanho) wrapTamanho.style.display = 'none';
      if(selectTamanho) selectTamanho.innerHTML = '';
    }
  }
  // Puxar categoria automática pelo cadastro só existe para produtos (fichas
  // técnicas têm um campo "categoria" próprio; serviços não têm equivalente).
  if(window._lancTipoItem!=='servico') _lanc_puxarCategoriaDoProduto(itemId);
  _lanc_recalcularValor();
  // Status (e, dentro dele, "Data prevista de pagamento") some junto quando
  // nenhum item está escolhido — ver _lanc_mudarStatus().
  _lanc_mudarStatus();
}
/**
 * Pedido da Mayara: "quero a opção quando eu colocar fiado, tenha a opção de
 * data prevista de pagamento". O campo "Data prevista de pagamento" só
 * aparece quando o Status está visível (um item foi escolhido) E o valor
 * escolhido é "fiado" — nunca quando não há item nenhum vinculado (campo
 * Status nem aparece nesse caso, ver _lanc_mudarItem) nem quando é "pago"
 * (data de recebimento aí é sempre a data da entrada, não faz sentido
 * perguntar "quando vai pagar" de algo que já foi pago).
 */
function _lanc_mudarStatus(){
  const wrapStatus = document.getElementById('lc_statusWrap');
  const wrapData = document.getElementById('lc_dataPrevistaWrap');
  const statusVisivel = wrapStatus && wrapStatus.style.display !== 'none';
  const status = document.getElementById('lc_status') ? document.getElementById('lc_status').value : 'pago';
  if(wrapData) wrapData.style.display = (statusVisivel && status==='fiado') ? '' : 'none';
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
      // Catálogo Online — Etapa B: aviso é sobre o
      // TAMANHO escolhido, não sobre o "estoque atual" genérico da ficha
      // (que é só a soma de todos os tamanhos).
      const tamanhoSel = document.getElementById('lc_tamanho');
      // Texto livre desde a Fase 4/parte 39 (sql/031) — nunca mais Number().
      const tamanho = tamanhoSel && tamanhoSel.value ? tamanhoSel.value : null;
      // Cores por produto (Fase 4, parte 76): a variação certa é a da COR
      // escolhida (mesmo tamanho pode existir em cores diferentes, com
      // estoques independentes — ver sql/039).
      const corSel = document.getElementById('lc_cor');
      const corId = ficha.temCor ? (corSel && corSel.value ? corSel.value : null) : null;
      const variacao = tamanho!=null ? (ficha.variacoes||[]).find(v=>v.tamanho===tamanho && (v.corId||null)===corId) : null;
      if(variacao){
        const restante = variacao.estoqueQtd - qtd;
        const semEstoque = restante<0;
        avisoEl.innerHTML = `<div class="small-muted" style="margin-top:4px;${semEstoque?'color:var(--alerta,#b45309);':''}">Estoque do tamanho ${escapeHtml(tamanho)} atual: ${fmtNum(variacao.estoqueQtd, variacao.estoqueQtd%1?2:0)} · após esta venda: ${fmtNum(restante, restante%1?2:0)}${semEstoque?' — vai ficar negativo (sem estoque desse tamanho)':''}</div>`;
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
async function salvarLancamento(){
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
  // Pedido da Mayara: "as vezes o cliente paga em duas ou mais formas de
  // pagamento" — ver bloco "PAGAMENTO DIVIDIDO" em js/utils.js. null =
  // opção não marcada (segue com a forma única de sempre); false = marcada
  // mas inválida (toast já mostrado, só sai sem salvar).
  const splitPagamento = _pagDividido_lerEValidar('lc', valor);
  if(splitPagamento === false) return;
  const formaPagamentoFinal = splitPagamento ? splitPagamento.formaPagamentoResumo : formaPagamento;
  const formasPagamento = splitPagamento ? splitPagamento.formasPagamento : null;

  if(itemId){
    const ficha = ehServico ? null : state.fichas.find(f=>f.id===itemId);
    const servico = ehServico ? state.servicos.find(s=>s.id===itemId) : null;
    const nomeItem = ficha ? ficha.nome : (servico ? servico.nome : '');
    const quantidade = parseFloat(document.getElementById('lc_quantidade').value) || 0;
    if(quantidade<=0){ showToast('Informe uma quantidade maior que zero.', 'erro'); return; }
    // Catálogo Online — Etapa B: produto com variação de
    // tamanho passa a EXIGIR o tamanho vendido (sem ele não dá pra saber de
    // qual tamanho descontar o estoque). Estoque zerado não bloqueia a venda
    // — só avisa — decisão confirmada com a usuária.
    let tamanho = null;
    let corId = null;
    let corNome = null;
    let avisoEstoqueTamanho = false;
    // Cores por produto (Fase 4, parte 76, ver sql/039): produto com
    // tem_cor=true exige escolher a cor ANTES do tamanho — sem ela não dá
    // pra saber de qual grade (estoque independente por cor) descontar.
    if(ficha && ficha.temCor){
      const corVal = document.getElementById('lc_cor').value;
      if(!corVal){ showToast('Escolha a cor vendida.', 'erro'); return; }
      corId = corVal;
      const cor = (ficha.cores||[]).find(c=>c.id===corId);
      corNome = cor ? cor.nome : null;
    }
    if(ficha && ficha.temVariacao){
      const tamanhoVal = document.getElementById('lc_tamanho').value;
      if(!tamanhoVal){ showToast('Escolha o tamanho vendido.', 'erro'); return; }
      // Texto livre desde a Fase 4/parte 39 (sql/031) — nunca mais Number().
      tamanho = tamanhoVal;
      const variacao = (ficha.variacoes||[]).find(v=>v.tamanho===tamanho && (v.corId||null)===corId);
      if(variacao && (variacao.estoqueQtd - quantidade) < 0) avisoEstoqueTamanho = true;
    }
    const status = document.getElementById('lc_status').value;
    // Pedido da Mayara: "quando eu colocar fiado, tenha a opção de data
    // prevista de pagamento" — só faz sentido (e só é enviada) quando o
    // status é mesmo "fiado"; em "pago" o campo nem aparece na tela.
    const dataPrevistaPagamento = status==='fiado' ? (document.getElementById('lc_dataPrevista').value || null) : null;
    // Pedido da Mayara: "quero que os status adicione: venda programada,
    // venda entregue, venda concluída" — escolhido uma única vez aqui, no
    // momento da criação (sem fluxo de edição depois, por decisão explícita
    // da Mayara).
    const statusEntregaEl = document.getElementById('lc_statusEntrega');
    const statusEntrega = statusEntregaEl ? statusEntregaEl.value : 'programada';
    // Descrição do produto (generalização de orcamentos_itens.descricao,
    // ver sql/054) — pedido da Mayara: até aqui esse campo só existia na
    // tela de Orçamentos; agora também em "Nova entrada".
    const itemDescricaoEl = document.getElementById('lc_itemDescricao');
    const itemDescricao = itemDescricaoEl ? txtInput('lc_itemDescricao') : '';
    // O valor final (já com desconto/edição manual considerados) é sempre respeitado —
    // por isso reconstruímos o preço unitário efetivo a partir dele, em vez de aplicar
    // o desconto uma segunda vez dentro de Store.addVenda.
    const precoUnitarioEfetivo = quantidade>0 ? valor/quantidade : 0;
    const venda = Store.addVenda({
      data, clienteId, clienteNome: clienteSelecionado ? clienteSelecionado.nome : '', categoriaId, descricao: descricao || nomeItem, formaPagamento: formaPagamentoFinal, formasPagamento, status,
      taxas, desconto, dataPrevistaPagamento, statusEntrega,
      itens: [ehServico
        ? { tipo:'servico', servicoId: itemId, quantidade, precoUnitario: precoUnitarioEfetivo, descricao: itemDescricao }
        : { tipo:'produto', fichaId: itemId, quantidade, precoUnitario: precoUnitarioEfetivo, tamanho, corId, corNome, descricao: itemDescricao }]
    });
    // A venda (e a entrada vinculada, quando status='pago') já foi lançada
    // no estado local — mas SÓ fechamos o formulário/confirmamos sucesso
    // depois que a gravação de verdade no banco terminar (_prontoEscrita).
    // Bug reportado pela usuária: sem esperar isso, o formulário fechava na
    // hora e a pessoa trocava de aba (WhatsApp, etc.) antes da gravação da
    // Entrada terminar de verdade — a entrada se perdia, sobrando uma
    // "venda sem entrada" (ver Store.listarVendasOrfas). Esperar aqui não
    // trava nada perceptível (é sempre rápido) e reduz bastante o risco.
    _lancDesativarBotaoSalvar(true);
    await venda._prontoEscrita;
    Modal.closeCustom();
    App.rerender();
    if(avisoEstoqueTamanho){
      showToast(`Registrado — atenção: o tamanho ${tamanho} ficou sem estoque (ou negativo).`, 'erro');
    }else{
      showToast(status==='pago' ? 'Entrada registrada' + (ehServico?'.':' e estoque atualizado.') : 'Registrado como fiado (a receber).');
    }
  }else{
    const entrada = Store.addEntrada({ data, valor, categoriaId, formaPagamento: formaPagamentoFinal, formasPagamento, clienteId, clienteNome: clienteSelecionado ? clienteSelecionado.nome : '', descricao, taxas, desconto });
    _lancDesativarBotaoSalvar(true);
    await entrada._prontoEscrita;
    Modal.closeCustom();
    App.rerender();
    showToast('Entrada salva.');
  }
}

/** Desabilita o botão "Salvar" do formulário de Nova entrada enquanto espera
 * a gravação de verdade terminar no banco — evita clique duplo criando duas
 * vendas/entradas enquanto a primeira ainda está sendo salva. Ignora
 * silenciosamente se o botão não existir mais na tela (ex: modal já foi
 * fechado por outro caminho). */
function _lancDesativarBotaoSalvar(desativado){
  const btn = document.getElementById('lc_btnSalvar');
  if(btn) btn.disabled = !!desativado;
}

/* =====================================================================
   "VER VENDA" (detalhe + PDF) — pedido da Mayara: "que nas entradas eu
   consiga ver e imprimir em PDF a venda também igual do orçamento."
   Modal somente leitura (a venda em si não tem tela de edição — mesmo
   princípio já valendo pro status de entrega: escolhido uma vez na
   criação, nunca editado depois). Chamado pela tela de Entradas
   (js/render-entradas.js), tanto na tabela principal quanto no card
   "Vendas fiado ainda não recebidas" — qualquer linha vinculada a uma
   venda (e.vendaId, ou a própria venda no card de fiado).
   ===================================================================== */
function abrirDetalheVenda(vendaId){
  const venda = Store.getVenda(vendaId);
  if(!venda){ showToast('Venda não encontrada.', 'erro'); return; }
  const state = Store.get();
  const cliente = venda.clienteId ? Store.getCliente(venda.clienteId) : null;
  // Pedido da Mayara: "depois que eu vendi eu quero editar ou adicionar mais
  // um item mesmo depois que finalizado" — usado só pra avisar, no texto
  // abaixo da tabela, que editar também atualiza a Entrada já lançada.
  const entradaDaVenda = state.entradas.find(e=>e.vendaId===venda.id) || null;
  const totalItens = venda.itens.reduce((s,it)=>s + (it.quantidade*it.precoUnitario), 0);
  // Pedido da Mayara: "ir dando baixa de acordo com o valor que o cliente
  // for pagando" — quando já tem pagamento parcial registrado, mostra
  // quanto falta aqui também (o botão pra registrar fica na lista de
  // Entradas, mas o saldo é útil de ver direto no "Ver venda").
  const jaPagoDetalhe = venda.status==='fiado' ? Store.valorPagoVenda(venda.id) : 0;
  const statusPagamentoHtml = venda.status==='fiado'
    ? `<span class="badge badge-alerta">Fiado</span>${venda.dataPrevistaPagamento ? ` <span class="small-muted">previsto p/ ${fmtData(venda.dataPrevistaPagamento)}</span>` : ''}${jaPagoDetalhe>0 ? `<div class="small-muted">já pago: ${fmtBRL(jaPagoDetalhe)} · falta: ${fmtBRL(venda.valorTotal-jaPagoDetalhe)}</div>` : ''}`
    : `<span class="badge badge-verde">Pago</span>`;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Venda de ${fmtData(venda.data)}</h3>
    <div class="form-grid single" style="margin-bottom:10px;">
      <div class="field"><label>Cliente</label><div>${(()=>{
        // Correção (relato da Mayara: cliente cadastrado mas some no "Ver
        // venda") — última tentativa, quando a venda em si não tem nome
        // resolvido (venda antiga, gravada antes da correção em
        // Store.addVenda): a Entrada vinculada já mostrou, nesse mesmo
        // caso, ter o nome certo — pede emprestado dela como fallback.
        const nomeFallback = venda.clienteNome || (entradaDaVenda ? entradaDaVenda.clienteNome : '');
        // Pedido da Mayara (tela de Fiados): "eu consiga editar os fiados,
        // nomes [...] tudo". Quando a venda está vinculada a um cadastro
        // de Clientes, o nome mostrado vem DO CADASTRO (cliente.nome) —
        // um campo editável aqui não refletiria nada na tela (o cadastro
        // sempre tem prioridade), então mostra o nome do cadastro + um
        // lápis que abre a edição de verdade (Clientes), pra nunca ficar
        // os dois dessincronizados. Sem cadastro vinculado, edita livre.
        if(cliente){
          return `${escapeHtml(cliente.nome)} <button class="btn-icon" style="padding:0 2px;" onclick="abrirFormCliente('${cliente.id}')" title="Editar nome no cadastro de Clientes">✏️</button>`;
        }
        return `<input type="text" value="${escapeHtml(nomeFallback)}" placeholder="Nome do cliente" style="max-width:260px;" onchange="atualizarClienteNomeVenda('${venda.id}', this.value)">`;
      })()}</div></div>
      <div class="field" style="display:flex;gap:18px;">
        <div><label>Status de pagamento</label><div>${statusPagamentoHtml}</div></div>
        <div><label>Status de entrega</label><div>${selectStatusEntregaVendaHtml(venda.statusEntrega, `_venda_mudarStatusEntregaDetalhe('${venda.id}', this.value)`)}</div></div>
      </div>
      ${venda.formaPagamento ? `<div class="field"><label>Forma de pagamento</label><div>${escapeHtml(venda.formaPagamento)}</div>
        ${(venda.formasPagamento && venda.formasPagamento.length>0) ? `<div class="small-muted" style="margin-top:2px;">${venda.formasPagamento.map(f=>`${escapeHtml(f.forma)}: ${fmtBRL(f.valor)}`).join(' · ')}</div>` : ''}
      </div>` : ''}
    </div>
    <div style="overflow-x:auto;">
    <table class="data-table">
      <thead><tr><th>Item</th><th class="num">Qtd.</th><th class="num">Preço unit.</th><th class="num">Subtotal</th><th></th></tr></thead>
      <tbody>
        ${venda.itens.map(it=>{
          const ehServico = it.tipo==='servico';
          const ficha = ehServico ? null : state.fichas.find(f=>f.id===it.fichaId);
          const servico = ehServico ? state.servicos.find(s=>s.id===it.servicoId) : null;
          let nome = ficha ? ficha.nome : (servico ? servico.nome : (ehServico ? 'Serviço removido' : 'Produto removido'));
          if(it.corNome) nome += ` — ${it.corNome}`;
          if(it.tamanho) nome += ` (Tam. ${it.tamanho})`;
          return `<tr>
            <td data-label="Item">${escapeHtml(nome)}
              <textarea rows="2" placeholder="Descrição (opcional) — detalhe pro cliente" style="margin-top:4px;width:100%;min-width:170px;font-size:12.5px;" onchange="atualizarDescricaoItemVenda('${venda.id}','${it.id}',this.value)">${escapeHtml(it.descricao||'')}</textarea>
            </td>
            <td data-label="Qtd." class="num"><input type="number" min="0.01" step="0.01" value="${it.quantidade}" style="width:80px;text-align:right;" onchange="atualizarItemVenda('${venda.id}','${it.id}','quantidade',this.value)"></td>
            <td data-label="Preço unit." class="num"><div class="prefix-wrap" style="justify-content:flex-end;"><span class="prefix">R$</span><input type="number" min="0" step="0.01" value="${it.precoUnitario}" style="width:90px;text-align:right;" onchange="atualizarItemVenda('${venda.id}','${it.id}','precoUnitario',this.value)"></div></td>
            <td data-label="Subtotal" class="num"><b>${fmtBRL(it.quantidade*it.precoUnitario)}</b></td>
            <td data-label="" style="text-align:right;"><button class="btn-icon" title="Remover" onclick="removerItemVenda('${venda.id}','${it.id}')">🗑️</button></td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
    </div>
    <div class="actions" style="margin-top:8px;">
      <button class="btn btn-secondary btn-sm" onclick="abrirAdicionarItemVenda('${venda.id}')">+ Adicionar item</button>
    </div>
    <p class="small-muted" style="margin-top:6px;">Editar quantidade/preço, adicionar ou remover um item ajusta o estoque automaticamente${entradaDaVenda ? ' e atualiza o valor já lançado em Entradas' : ''}.</p>
    <div style="text-align:right;margin-top:10px;font-size:13px;">
      <div class="small-muted">Total dos itens: ${fmtBRL(totalItens)}</div>
      ${venda.frete>0 ? `<div class="small-muted">Frete: ${fmtBRL(venda.frete)}</div>` : ''}
      ${venda.desconto>0 ? `<div class="small-muted">Desconto (informativo): -${fmtBRL(venda.desconto)}</div>` : ''}
      <div style="font-weight:700;font-size:16px;margin-top:4px;">Valor total: ${fmtBRL(venda.valorTotal)}</div>
    </div>
    <div class="field" style="margin-top:12px;">
      <label>Notas <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
      <textarea rows="2" placeholder="Observação sobre esta venda..." onchange="atualizarDescricaoVenda('${venda.id}', this.value)">${escapeHtml(venda.descricao||'')}</textarea>
    </div>
    ${_venda_htmlHistoricoAlteracoes(venda.id)}
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Fechar</button>
      <button class="btn btn-primary" onclick="gerarPDFVenda('${venda.id}')">📄 Gerar PDF</button>
    </div>
  `;
  Modal.openCustom(html);
}
/** Edita o nome do cliente direto no "Ver venda" — só aparece como campo
 * editável quando a venda NÃO está vinculada a um cadastro de Clientes
 * (ver abrirDetalheVenda acima); vinculada, o lápis abre o cadastro em
 * vez. Pedido da Mayara (tela de Fiados): "eu consiga editar os fiados,
 * nomes [...] tudo". */
function atualizarClienteNomeVenda(vendaId, valor){
  const r = Store.updateVenda(vendaId, { clienteNome: valor });
  if(r && r.erro){ showToast(r.erro, 'erro'); abrirDetalheVenda(vendaId); return; }
  App.rerender();
  abrirDetalheVenda(vendaId);
}
/** Edita as notas/descrição da venda direto no "Ver venda" — campo livre.
 * Pedido da Mayara (tela de Fiados): "[...] notas [...] tudo". */
function atualizarDescricaoVenda(vendaId, valor){
  const r = Store.updateVenda(vendaId, { descricao: valor });
  if(r && r.erro){ showToast(r.erro, 'erro'); abrirDetalheVenda(vendaId); return; }
  abrirDetalheVenda(vendaId);
}
/** Pedido da Mayara (tela de Fiados): "que fique registrado as
 * alterações" — lista tudo que já foi mudado nesta venda (cliente/notas/
 * produtos/valor), mais recente primeiro. Usa a trilha genérica
 * Store.listarAuditoriaRegistro/Store._registrarAuditoria (tabela
 * "auditoria", já existia desde a Etapa 1, nunca usada até agora — ver
 * js/store.js). */
function _venda_htmlHistoricoAlteracoes(vendaId){
  const historico = Store.listarAuditoriaRegistro('vendas', vendaId);
  const rotulos = { cliente:'Cliente', notas:'Notas', produtos:'Produtos', valorTotal:'Valor total' };
  return `
    <div style="margin-top:16px;">
      <label>📜 Histórico de alterações${historico.length>0 ? ` (${historico.length})` : ''}</label>
      ${historico.length===0 ? `<p class="small-muted">Nenhuma alteração registrada ainda.</p>` : `
      <div style="max-height:170px;overflow-y:auto;border:1px solid var(--borda);border-radius:8px;padding:8px 10px;">
        ${historico.map(h=>{
          const quando = (()=>{ try{ return new Date(h.criadoEm).toLocaleString('pt-BR', {dateStyle:'short', timeStyle:'short'}); }catch(e){ return '—'; } })();
          const quem = Store.nomeUsuario(h.userId);
          const antes = h.dadosAntes || {}, depois = h.dadosDepois || {};
          const mudancas = Object.keys(depois).map(campo=>{
            const rotulo = rotulos[campo] || campo;
            if(campo==='valorTotal') return `${rotulo}: ${fmtBRL(antes[campo]||0)} → ${fmtBRL(depois[campo]||0)}`;
            return `${rotulo}: "${antes[campo]||'—'}" → "${depois[campo]||'—'}"`;
          }).join(' · ');
          return `<div class="small-muted" style="padding:5px 0;border-bottom:1px solid var(--borda);">
            <b>${escapeHtml(quando)}</b> — ${escapeHtml(quem)}<br>${escapeHtml(mudancas)}
          </div>`;
        }).join('')}
      </div>
      `}
    </div>
  `;
}
/** Pedido da Mayara: mudar o status de entrega direto neste modal "Ver
 * venda", sem precisar fechar e abrir outra tela — mesmo campo de
 * Store.mudarStatusEntregaVenda usado na listagem de Vendas. Reabre o
 * mesmo modal (abrirDetalheVenda é idempotente) pra refletir o valor
 * novo no próprio select. */
function _venda_mudarStatusEntregaDetalhe(vendaId, novoStatus){
  const r = Store.mudarStatusEntregaVenda(vendaId, novoStatus);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Status de entrega atualizado.');
  abrirDetalheVenda(vendaId);
}

/* =====================================================================
   EDITAR ITENS DE UMA VENDA JÁ REGISTRADA — pedido da Mayara: "depois
   que eu vendi eu quero editar ou adicionar mais um item mesmo depois
   que finalizado". Confirmado com ela (duas perguntas — ver
   Store.updateVenda): editar quantidade/preço ou adicionar/remover um
   item AJUSTA O ESTOQUE automaticamente, e se a venda já tiver uma
   Entrada financeira vinculada (já paga), o VALOR dela é atualizado
   junto. Tudo isso funciona independente do status de entrega — vale
   até numa venda já "Finalizada".
   ===================================================================== */
/** Edita quantidade OU preço unitário de um item direto na tabela do modal "Ver venda" (mesmo padrão de atualizarItemOrcamento). */
function atualizarItemVenda(vendaId, itemId, campo, valor){
  const venda = Store.getVenda(vendaId);
  if(!venda) return;
  const v = parseFloat(valor);
  if(isNaN(v) || v<0 || (campo==='quantidade' && v<=0)){
    showToast(campo==='quantidade' ? 'Informe uma quantidade maior que zero.' : 'Informe um preço válido.', 'erro');
    abrirDetalheVenda(vendaId); // reabre com o valor de antes (desfaz o que ficou digitado no campo)
    return;
  }
  const itens = venda.itens.map(it => it.id===itemId ? { ...it, [campo]: v } : it);
  const r = Store.updateVenda(vendaId, { itens });
  if(r && r.erro){ showToast(r.erro, 'erro'); abrirDetalheVenda(vendaId); return; }
  App.rerender();
  abrirDetalheVenda(vendaId);
}
/** Edita a descrição (texto livre) de um item direto na tabela do modal "Ver venda" — mesmo padrão de atualizarDescricaoItemOrcamento (js/render-orcamentos.js), generalizado pra venda (ver sql/054). */
function atualizarDescricaoItemVenda(vendaId, itemId, valor){
  const venda = Store.getVenda(vendaId);
  if(!venda) return;
  const descricao = (valor||'').trim() || null;
  const itens = venda.itens.map(it => it.id===itemId ? { ...it, descricao } : it);
  const r = Store.updateVenda(vendaId, { itens });
  if(r && r.erro){ showToast(r.erro, 'erro'); abrirDetalheVenda(vendaId); return; }
  abrirDetalheVenda(vendaId);
}
/** Remove um item da venda — mesma regra de sempre: a venda precisa ficar com ao menos 1 item (pra remover tudo, exclui a venda inteira). */
function removerItemVenda(vendaId, itemId){
  const venda = Store.getVenda(vendaId);
  if(!venda) return;
  if(venda.itens.length<=1){ showToast('A venda precisa ter ao menos um item — pra remover tudo, exclua a venda inteira.', 'erro'); return; }
  const r = Store.updateVenda(vendaId, { itens: venda.itens.filter(it=>it.id!==itemId) });
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  abrirDetalheVenda(vendaId);
  showToast('Item removido — estoque e valor já atualizados.');
}
/** Abre, dentro do mesmo modal "Ver venda", o mini-formulário pra escolher um novo produto/serviço e adicionar à venda. Mesmo princípio de _vd_* (Nova venda) e _oit_* (item de orçamento) — reaproveita _lanc_htmlOpcoesItem/_lanc_htmlOpcoesCor/_lanc_htmlOpcoesTamanho/_precoSugeridoOuAtual (já globais, definidos mais acima neste mesmo arquivo). */
function abrirAdicionarItemVenda(vendaId){
  const venda = Store.getVenda(vendaId);
  if(!venda) return;
  const state = Store.get();
  window._veiTipoItem = state.fichas.length>0 ? 'produto' : 'servico';
  const temAmbosTipos = state.fichas.length>0 && state.servicos.length>0;
  const html = `
    <button class="modal-close" onclick="abrirDetalheVenda('${vendaId}')">×</button>
    <h3>Adicionar item à venda</h3>
    <div class="form-grid single">
      ${temAmbosTipos ? `
      <div class="field">
        <select id="vei_tipoItem" onchange="_vei_mudarTipoItem(this.value)" style="max-width:170px;">
          <option value="produto" selected>Produto</option>
          <option value="servico">Serviço</option>
        </select>
      </div>` : ''}
      <div class="field">
        <label id="vei_itemLabel">${window._veiTipoItem==='servico'?'Serviço':'Produto'} <span class="req">*</span></label>
        <input type="text" class="busca-mini" id="vei_busca" placeholder="Buscar..." oninput="filtrarSelectPorTexto(this,'vei_item')" style="margin-bottom:4px;">
        <select id="vei_item" onchange="_vei_mudarItem()">
          ${_lanc_htmlOpcoesItem(window._veiTipoItem, state)}
        </select>
      </div>
      <div class="field" id="vei_corWrap" style="display:none;">
        <label>Cor <span class="req">*</span></label>
        <select id="vei_cor" onchange="_vei_mudarCor()"></select>
      </div>
      <div class="field" id="vei_tamanhoWrap" style="display:none;">
        <label>Tamanho <span class="req">*</span></label>
        <select id="vei_tamanho"></select>
      </div>
      <div class="field" style="display:flex;gap:10px;">
        <div style="flex:1;"><label>Quantidade</label><input type="number" min="0.01" step="0.01" id="vei_qtd" value="1"></div>
        <div style="flex:1;"><label>Preço unitário</label><div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="vei_precoUnit" value="0.00"></div></div>
      </div>
      <div class="field">
        <label>Descrição do produto <span style="font-weight:400;color:var(--texto-fraco)">(opcional) — detalhe pro cliente</span></label>
        <textarea id="vei_descricao" rows="2" placeholder="Ex: cor combinada, medida, modelo..."></textarea>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="abrirDetalheVenda('${vendaId}')">Cancelar</button>
      <button class="btn btn-primary" onclick="confirmarAdicionarItemVenda('${vendaId}')">Adicionar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function _vei_mudarTipoItem(tipo){
  window._veiTipoItem = tipo==='servico' ? 'servico' : 'produto';
  const state = Store.get();
  const select = document.getElementById('vei_item');
  if(select) select.innerHTML = _lanc_htmlOpcoesItem(window._veiTipoItem, state);
  const busca = document.getElementById('vei_busca');
  if(busca) busca.value = '';
  const label = document.getElementById('vei_itemLabel');
  if(label) label.innerHTML = `${window._veiTipoItem==='servico'?'Serviço':'Produto'} <span class="req">*</span>`;
  _vei_mudarItem();
}
function _vei_mudarItem(){
  const state = Store.get();
  const itemId = document.getElementById('vei_item').value;
  const ehServico = window._veiTipoItem==='servico';
  const ficha = (itemId && !ehServico) ? state.fichas.find(f=>f.id===itemId) : null;
  const servico = (itemId && ehServico) ? state.servicos.find(s=>s.id===itemId) : null;
  const wrapCor = document.getElementById('vei_corWrap');
  const selectCor = document.getElementById('vei_cor');
  const wrapTamanho = document.getElementById('vei_tamanhoWrap');
  const selectTamanho = document.getElementById('vei_tamanho');
  if(ficha && ficha.temCor){
    wrapCor.style.display = '';
    selectCor.innerHTML = _lanc_htmlOpcoesCor(ficha);
    wrapTamanho.style.display = 'none';
    selectTamanho.innerHTML = '';
  }else{
    wrapCor.style.display = 'none';
    selectCor.innerHTML = '';
    if(ficha && ficha.temVariacao){
      wrapTamanho.style.display = '';
      selectTamanho.innerHTML = _lanc_htmlOpcoesTamanho(ficha, null);
    }else{
      wrapTamanho.style.display = 'none';
      selectTamanho.innerHTML = '';
    }
  }
  const precoEl = document.getElementById('vei_precoUnit');
  if(precoEl) precoEl.value = ficha ? _precoSugeridoOuAtual(ficha).toFixed(2) : (servico ? (Number(servico.valor)||0).toFixed(2) : '0.00');
}
function _vei_mudarCor(){
  const state = Store.get();
  const itemId = document.getElementById('vei_item').value;
  const ficha = (itemId && window._veiTipoItem!=='servico') ? state.fichas.find(f=>f.id===itemId) : null;
  const corId = document.getElementById('vei_cor').value || null;
  const wrapTamanho = document.getElementById('vei_tamanhoWrap');
  const selectTamanho = document.getElementById('vei_tamanho');
  if(ficha && ficha.temVariacao && corId){
    wrapTamanho.style.display = '';
    selectTamanho.innerHTML = _lanc_htmlOpcoesTamanho(ficha, corId);
  }else{
    wrapTamanho.style.display = 'none';
    selectTamanho.innerHTML = '';
  }
}
function confirmarAdicionarItemVenda(vendaId){
  const venda = Store.getVenda(vendaId);
  if(!venda) return;
  const state = Store.get();
  const itemId = document.getElementById('vei_item').value;
  if(!itemId){ showToast('Selecione um produto ou serviço.', 'erro'); return; }
  const ehServico = window._veiTipoItem==='servico';
  const ficha = ehServico ? null : state.fichas.find(f=>f.id===itemId);
  const servico = ehServico ? state.servicos.find(s=>s.id===itemId) : null;
  const nomeItem = ficha ? ficha.nome : (servico ? servico.nome : '');
  const qtd = parseFloat(document.getElementById('vei_qtd').value) || 0;
  if(qtd<=0){ showToast('Informe uma quantidade maior que zero.', 'erro'); return; }
  const precoUnit = parseFloat(document.getElementById('vei_precoUnit').value);
  if(isNaN(precoUnit) || precoUnit<0){ showToast('Informe um preço unitário válido.', 'erro'); return; }
  let tamanho=null, corId=null, corNome=null;
  if(ficha && ficha.temCor){
    corId = document.getElementById('vei_cor').value;
    if(!corId){ showToast('Escolha a cor deste produto.', 'erro'); return; }
    const cor = (ficha.cores||[]).find(c=>c.id===corId);
    corNome = cor ? cor.nome : null;
    tamanho = document.getElementById('vei_tamanho').value || null;
    if(ficha.temVariacao && !tamanho){ showToast('Escolha o tamanho desta cor.', 'erro'); return; }
  }else if(ficha && ficha.temVariacao){
    tamanho = document.getElementById('vei_tamanho').value;
    if(!tamanho){ showToast('Escolha o tamanho deste produto.', 'erro'); return; }
  }
  const descricao = txtInput('vei_descricao');
  const novoItem = { tipo: ehServico?'servico':'produto', fichaId: ehServico?null:itemId, servicoId: ehServico?itemId:null, quantidade: qtd, precoUnitario: precoUnit, tamanho, corId, corNome, descricao };
  const r = Store.updateVenda(vendaId, { itens: [...venda.itens, novoItem] });
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
  abrirDetalheVenda(vendaId);
  showToast(`${nomeItem} adicionado à venda — estoque e valor já atualizados.`);
}
