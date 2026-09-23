/* =====================================================================
   FLYNOW GESTÃO — Tela: Movimentações do Estoque
   ---------------------------------------------------------------------
   Ajuste pós-7.2, parte 3: a usuária mandou o print da própria planilha
   de controle de estoque (4 abas: Cadastro, Movimentações, Controle de
   Estoque, Lista de Compras) e pediu para separar tudo isso da tela de
   Precificação. Esta é a aba "Movimentações": um histórico de TODA
   entrada/saída/ajuste/transferência de estoque, de produto (ficha
   técnica) ou insumo.

   A tabela por trás (public.movimentos_estoque) já existia desde a
   Etapa 7.1 (preparada, mas nunca usada por nenhuma tela) — aqui ela
   finalmente ganha uma interface. Nunca é editada nem apagada: uma
   contagem errada se corrige com um novo movimento tipo "Ajuste", nunca
   reescrevendo o passado (mesmo princípio já usado na Auditoria).

   "Loja" é só um rótulo de rastreio (decisão confirmada pela usuária):
   o saldo de estoque continua sendo um número só por empresa, nunca
   separado por loja — "Transferência de loja" registra de onde saiu e
   para onde foi, sem mudar o total.
   ===================================================================== */
const ORIGENS_MOVIMENTO = [
  {valor:'compra', label:'Compra/reposição'},
  {valor:'perda', label:'Perda'},
  {valor:'avaria', label:'Avaria'},
  {valor:'uso_interno', label:'Uso interno'},
  {valor:'ajuste', label:'Ajuste de contagem'},
  {valor:'transferencia', label:'Transferência de loja'},
  {valor:'outros', label:'Outros'}
];
function _origemLabel(valor){
  const o = ORIGENS_MOVIMENTO.find(x=>x.valor===valor);
  return o ? o.label : (valor==='venda' ? 'Venda' : (valor||'—'));
}
/** Junta produtos com estoque controlado (estoqueQtd != null) + insumos com estoque controlado, num só array — mesmo conceito da "Controle de Estoque" e "Lista de Compras" da planilha da usuária ("materiais/produtos" juntos). */
function _itensComEstoqueControlado(){
  const state = Store.get();
  const produtos = state.fichas.filter(f=>f.estoqueQtd!=null).map(f=>({
    tipo:'ficha', id:f.id, nome:f.nome, categoria:f.categoria, estoqueQtd:f.estoqueQtd,
    estoqueMinimo: f.estoqueMinimo ?? f.estoqueReporEm, estoqueMaximo:f.estoqueMaximo,
    custoUnitario: f.tipoProduto==='revenda' ? (f.precoCompra ?? null) : null,
    // Pedido da usuária: "PRECISO QUE SE O PRODUTO TIVER VARIAÇÃO DE
    // TAMANHO, O CONTROLE DE ESTOQUE FIQUE POR TAMANHO TAMBEM" — carrega
    // a grade de tamanhos junto, pra js/render-controle-estoque.js poder
    // mostrar uma linha por tamanho embaixo da linha (total) do produto.
    temVariacao: !!f.temVariacao, variacoes: f.variacoes || []
  }));
  const insumos = state.insumos.filter(i=>i.estoqueQtd!=null).map(i=>({
    tipo:'insumo', id:i.id, nome:i.nome, categoria:i.categoria, estoqueQtd:i.estoqueQtd,
    estoqueMinimo:i.estoqueMinimo, estoqueMaximo:i.estoqueMaximo,
    custoUnitario: Calc.custoPorUnidadeCompra(i)
  }));
  return [...produtos, ...insumos].sort((a,b)=>a.nome.localeCompare(b.nome));
}
function _itemMovimento(m){
  const state = Store.get();
  if(m.fichaId) return state.fichas.find(f=>f.id===m.fichaId) || null;
  if(m.insumoId) return state.insumos.find(i=>i.id===m.insumoId) || null;
  return null;
}
function _nomeLoja(id){
  if(!id) return null;
  const l = Store.get().lojas.find(x=>x.id===id);
  return l ? l.nome : null;
}

window._filtroMovimentacoes = window._filtroMovimentacoes || _mesAnoAtual();

function renderMovimentacoesEstoque(root){
  const state = Store.get();
  const { mes, ano } = window._filtroMovimentacoes;
  const doMes = Calc.filtrarPorMes(state.movimentosEstoque, mes, ano).sort((a,b)=>b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm));

  root.innerHTML = `
    <div class="toolbar-row">
      <div class="field" style="margin:0;min-width:220px;">
        <label>Mês</label>
        <select id="mv_filtroMes" onchange="mudarFiltroMovimentacoes()">
          ${NOMES_MESES.map((n,i)=>`<option value="${i+1}" ${mes===i+1?'selected':''}>${n}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin:0;max-width:120px;">
        <label>Ano</label>
        <input type="number" id="mv_filtroAno" value="${ano}" onchange="mudarFiltroMovimentacoes()">
      </div>
      <div class="actions">
        <button class="btn btn-primary" onclick="abrirFormMovimento()">+ Novo movimento</button>
      </div>
    </div>

    <div class="card" id="cardLojas"></div>

    <div class="card" id="cardListaMovimentos"></div>
  `;
  renderCardLojas();
  renderListaMovimentos(doMes);
}

function renderCardLojas(){
  const state = Store.get();
  const card = document.getElementById('cardLojas');
  if(!card) return;
  card.innerHTML = `
    <div class="card-header"><h2>Suas lojas/unidades</h2><p>Só um rótulo de rastreio (para "de onde saiu" / "para onde foi" numa transferência) — o saldo de estoque continua um número só da empresa, não é dividido por loja.</p></div>
    ${state.lojas.length===0 ? `<p class="small-muted">Nenhuma loja cadastrada ainda.</p>` : `
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
      ${state.lojas.map(l=>`<span class="badge badge-neutro">${escapeHtml(l.nome)} <span style="cursor:pointer;margin-left:4px;" title="Remover loja" onclick="removerLoja('${l.id}')">✕</span></span>`).join('')}
    </div>`}
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;">
      <div class="field" style="margin:0;"><label>Nova loja</label><input type="text" id="mv_novaLoja" placeholder="Ex: Loja Centro"></div>
      <button class="btn btn-secondary" onclick="salvarNovaLoja()">+ Adicionar</button>
    </div>
  `;
}
function salvarNovaLoja(){
  const nome = txtInput('mv_novaLoja');
  if(!nome){ showToast('Digite o nome da loja.', 'erro'); return; }
  Store.addLoja({ nome });
  App.rerender();
  showToast('Loja adicionada.');
}
function removerLoja(id){
  if(!confirmar('Remover esta loja? Movimentos já registrados com ela continuam existindo, só perdem essa referência.')) return;
  Store.removeLoja(id);
  App.rerender();
}

function renderListaMovimentos(doMes){
  const state = Store.get();
  const card = document.getElementById('cardListaMovimentos');
  if(!card) return;
  if(doMes.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">🔄</div><h3>Nenhum movimento de estoque neste período</h3><button class="btn btn-primary" onclick="abrirFormMovimento()">+ Novo movimento</button></div>`;
    return;
  }
  card.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Data</th><th>Semana</th><th>Mês</th><th>Tipo</th><th>Item</th><th class="num">Qtd</th><th>Categoria</th><th>Loja</th><th>Observações</th></tr></thead>
      <tbody>
        ${doMes.map(m=>{
          const item = _itemMovimento(m);
          const tipoBadge = {
            entrada: '<span class="badge badge-verde">Entrada</span>',
            saida: '<span class="badge badge-alerta">Saída</span>',
            ajuste: '<span class="badge badge-info">Ajuste</span>',
            transferencia: '<span class="badge badge-neutro">Transferência</span>'
          }[m.tipoMovimento] || m.tipoMovimento;
          const lojaTexto = m.tipoMovimento==='transferencia'
            ? `${_nomeLoja(m.lojaId)||'—'} → ${_nomeLoja(m.lojaDestinoId)||'—'}`
            : (_nomeLoja(m.lojaId) || '—');
          return `
          <tr>
            <td data-label="Data">${fmtData(m.data+'T00:00:00')}</td>
            <td data-label="Semana">${Calc.semanaDoAno(m.data) ?? '—'}</td>
            <td data-label="Mês">${NOMES_MESES[(parseInt(m.data.substring(5,7),10)||1)-1]}</td>
            <td data-label="Tipo">${tipoBadge}</td>
            <td data-label="Item">${item?escapeHtml(item.nome):'<span class="small-muted">(excluído)</span>'}${m.origem?`<div class="small-muted" style="font-size:11.5px;">${escapeHtml(_origemLabel(m.origem))}</div>`:''}</td>
            <td data-label="Qtd" class="num">${fmtNum(m.quantidade, m.quantidade%1?2:0)}</td>
            <td data-label="Categoria">${item?escapeHtml(item.categoria):'—'}</td>
            <td data-label="Loja">${lojaTexto}</td>
            <td data-label="Observações">${escapeHtml(m.observacao)||'<span class="small-muted">—</span>'}</td>
          </tr>
        `;}).join('')}
      </tbody>
    </table>
  `;
}
function mudarFiltroMovimentacoes(){
  const mes = parseInt(document.getElementById('mv_filtroMes').value, 10);
  const ano = parseInt(document.getElementById('mv_filtroAno').value, 10) || new Date().getFullYear();
  window._filtroMovimentacoes = { mes, ano };
  App.rerender();
}

/* ---------------------------- FORM: NOVO MOVIMENTO ---------------------------- */
function abrirFormMovimento(){
  const state = Store.get();
  const itens = _itensComEstoqueControlado();
  if(itens.length===0){
    Modal.openCustom(`
      <button class="modal-close" onclick="Modal.closeCustom()">×</button>
      <h3>Nenhum produto/insumo com estoque controlado</h3>
      <p class="small-muted">Cadastre a quantidade atual de estoque em pelo menos um Produto ou Insumo (em Estoque → Produtos/Insumos) antes de registrar um movimento.</p>
      <div class="modal-actions"><button class="btn btn-primary" onclick="Modal.closeCustom()">Entendi</button></div>
    `);
    return;
  }
  const hoje = new Date().toISOString().substring(0,10);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Novo movimento de estoque</h3>
    <div class="form-grid">
      <div class="field"><label>Data <span class="req">*</span></label><input type="date" id="mv_data" value="${hoje}"></div>
      <div class="field">
        <label>Tipo de movimentação <span class="req">*</span></label>
        <select id="mv_tipo" onchange="_mv_mudarTipo()">
          <option value="entrada">Entrada</option>
          <option value="saida">Saída</option>
          <option value="ajuste">Ajuste de contagem</option>
          <option value="transferencia">Transferência de loja</option>
        </select>
      </div>
      <div class="field" style="grid-column:1/-1;">
        <label>Material / Produto <span class="req">*</span></label>
        <input type="text" class="busca-mini" placeholder="Buscar..." oninput="filtrarSelectPorTexto(this,'mv_item')" style="width:100%;margin-bottom:4px;font-size:12.5px;padding:4px 8px;">
        <select id="mv_item" onchange="_mv_mudarItem()">
          ${itens.map(it=>`<option value="${it.tipo}:${it.id}" data-busca="${escapeHtml(it.nome.toLowerCase())}">${escapeHtml(it.nome)} ${it.tipo==='ficha'?'📦':'🧺'}</option>`).join('')}
        </select>
      </div>
      <div class="field" id="mv_categoriaWrap"><label>Categoria</label><input type="text" id="mv_categoria" disabled></div>
      <div class="field" id="mv_qtdWrap"><label>Quantidade <span class="req">*</span></label><input type="number" min="0.01" step="0.01" id="mv_quantidade" value="1"></div>
      <div class="field" id="mv_novoValorWrap" style="display:none;"><label>Nova contagem (quantidade real ao contar fisicamente)</label><input type="number" min="0" step="0.01" id="mv_novoValor"></div>
      <div class="field" id="mv_dataVencimentoWrap" style="display:none;">
        <label>Data de vencimento <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="date" id="mv_dataVencimento">
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Atualiza o vencimento cadastrado no produto/insumo. Sem controle de lote: se já havia uma validade cadastrada, esta sobrepõe.</span></span>
      </div>
      <div class="field" id="mv_lojaWrap"><label>Loja</label><select id="mv_loja"><option value="">Não informado</option>${state.lojas.map(l=>`<option value="${l.id}">${escapeHtml(l.nome)}</option>`).join('')}</select></div>
      <div class="field" id="mv_lojaDestinoWrap" style="display:none;"><label>Loja de destino</label><select id="mv_lojaDestino"><option value="">Não informado</option>${state.lojas.map(l=>`<option value="${l.id}">${escapeHtml(l.nome)}</option>`).join('')}</select></div>
      <div class="field"><label>Motivo <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <select id="mv_origem">
          ${ORIGENS_MOVIMENTO.map(o=>`<option value="${o.valor}">${o.label}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="grid-column:1/-1;"><label>Observações</label><input type="text" id="mv_observacao" placeholder="Opcional"></div>
    </div>
    <div id="mv_estoqueAtualInfo" class="small-muted" style="margin-top:6px;"></div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarMovimento()">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
  _mv_mudarTipo();
  _mv_mudarItem();
}
function _itemPorChave(chave){
  const [tipo, id] = String(chave||'').split(':');
  return _itensComEstoqueControlado().find(it=>it.tipo===tipo && it.id===id) || null;
}
/** Mostra/esconde os campos certos conforme o tipo escolhido (Quantidade x Nova contagem, Loja única x Loja origem/destino) e ajusta o "Motivo" sugerido. */
function _mv_mudarTipo(){
  const tipo = document.getElementById('mv_tipo').value;
  const qtdWrap = document.getElementById('mv_qtdWrap');
  const novoValorWrap = document.getElementById('mv_novoValorWrap');
  const lojaWrap = document.getElementById('mv_lojaWrap');
  const lojaDestinoWrap = document.getElementById('mv_lojaDestinoWrap');
  const origemSel = document.getElementById('mv_origem');

  qtdWrap.style.display = tipo==='ajuste' ? 'none' : '';
  novoValorWrap.style.display = tipo==='ajuste' ? '' : 'none';
  lojaWrap.querySelector('label').textContent = tipo==='transferencia' ? 'Loja de origem' : 'Loja';
  lojaDestinoWrap.style.display = tipo==='transferencia' ? '' : 'none';
  // Ajuste 19, ponto 3 — "acho que isso se encaixa melhor na movimentação
  // do estoque": o campo de vencimento só faz sentido numa ENTRADA (é
  // quando chega estoque novo, possivelmente com validade diferente).
  const dataVencimentoWrap = document.getElementById('mv_dataVencimentoWrap');
  if(dataVencimentoWrap) dataVencimentoWrap.style.display = tipo==='entrada' ? '' : 'none';

  const sugestao = {entrada:'compra', saida:'uso_interno', ajuste:'ajuste', transferencia:'transferencia'}[tipo];
  if(sugestao) origemSel.value = sugestao;

  _mv_atualizarInfo();
}
function _mv_mudarItem(){
  document.getElementById('mv_categoria').value = '';
  const item = _itemPorChave(document.getElementById('mv_item').value);
  if(item) document.getElementById('mv_categoria').value = item.categoria || '';
  _mv_atualizarInfo();
}
function _mv_atualizarInfo(){
  const item = _itemPorChave(document.getElementById('mv_item').value);
  const el = document.getElementById('mv_estoqueAtualInfo');
  if(!el) return;
  el.textContent = item ? `Estoque atual: ${fmtNum(item.estoqueQtd, item.estoqueQtd%1?2:0)}` : '';
}
function salvarMovimento(){
  const data = document.getElementById('mv_data').value;
  const tipo = document.getElementById('mv_tipo').value;
  const item = _itemPorChave(document.getElementById('mv_item').value);
  const dataInvalida = !data;
  setErro('mv_data', dataInvalida);
  if(dataInvalida || !item){ showToast('Verifique os campos destacados.', 'erro'); return; }

  const lojaId = document.getElementById('mv_loja').value || null;
  const lojaDestinoId = document.getElementById('mv_lojaDestino').value || null;
  const origem = document.getElementById('mv_origem').value;
  const observacao = txtInput('mv_observacao');

  const dadosBase = {
    data, tipoMovimento: tipo, origem,
    fichaId: item.tipo==='ficha' ? item.id : null,
    insumoId: item.tipo==='insumo' ? item.id : null,
    lojaId, lojaDestinoId: tipo==='transferencia' ? lojaDestinoId : null,
    observacao
  };
  if(tipo==='entrada'){
    // Ajuste 19, ponto 3 — opcional: atualiza o vencimento do produto/insumo
    // junto com esta entrada de estoque (ver Store.addMovimentoEstoque).
    const dataVencimento = document.getElementById('mv_dataVencimento').value;
    if(dataVencimento) dadosBase.dataVencimento = dataVencimento;
  }

  if(tipo==='ajuste'){
    const novoValor = document.getElementById('mv_novoValor').value;
    if(novoValor===''){ showToast('Informe a nova contagem.', 'erro'); return; }
    dadosBase.novoValor = parseFloat(novoValor) || 0;
  }else{
    const quantidade = parseFloat(document.getElementById('mv_quantidade').value) || 0;
    if(quantidade<=0){ showToast('Informe uma quantidade maior que zero.', 'erro'); return; }
    dadosBase.quantidade = quantidade;
    if(tipo==='saida' && (item.estoqueQtd - quantidade) < 0){
      if(!confirmar(`Isso vai deixar o estoque de "${item.nome}" negativo (${fmtNum(item.estoqueQtd,2)} - ${fmtNum(quantidade,2)}). Continuar mesmo assim?`)) return;
    }
  }

  Store.addMovimentoEstoque(dadosBase);
  Modal.closeCustom();
  App.rerender();
  showToast('Movimento registrado.');
}
