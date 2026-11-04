/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Base de Insumos
   ===================================================================== */
// Ajuste pós-7.2, parte 3 — lista ampliada com as categorias que a usuária
// usa na própria planilha (Perecíveis, Carnes, Verduras), além das que já
// existiam. Continua sendo só uma SUGESTÃO (datalist) — o campo aceita
// qualquer texto digitado, nunca trava numa lista fechada.
const CATEGORIAS_INSUMO = ['Perecíveis','Carnes','Verduras','Bebidas','Descartáveis','Limpeza','Embalagens','Alimentos','Outros'];

// Pedido da usuária: "Produtos e insumos, quero que fique em ordem alfabetica
// e tenha um campus para procurar o produto" — texto digitado no campo de
// busca (filtra pelo nome; vazio = mostra todos). Reiniciado a cada visita à
// tela, mesmo padrão dos outros filtros (window._filtroTipoProduto etc.).
window._buscaInsumos = window._buscaInsumos || '';

function renderInsumos(root){
  const state = Store.get();
  window._buscaInsumos = '';

  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Cadastre cada insumo uma única vez. Depois é só usá-lo em quantas fichas técnicas quiser — se o preço mudar, tudo é recalculado automaticamente.</p>
      <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="abrirFormInsumo()">+ Novo insumo</button>
        <button class="btn btn-secondary" onclick="abrirImportarInsumos()" title="Importar um relatório de insumos por planilha (Excel ou CSV)">⬆️ Importar relatório</button>
      </div>
    </div>
    <div class="field" style="max-width:320px;margin-bottom:12px;">
      <input type="text" id="ins_busca" placeholder="🔎 Buscar insumo pelo nome..." value="${escapeHtml(window._buscaInsumos)}" oninput="mudarBuscaInsumos(this.value)">
    </div>
    <div class="card" id="cardListaInsumos"></div>
  `;
  renderListaInsumos();
}

/** Filtra a lista pelo texto digitado (busca por nome) — pedido da usuária: "tenha um campus para procurar o produto". */
function mudarBuscaInsumos(valor){
  window._buscaInsumos = valor || '';
  renderListaInsumos();
}

function renderListaInsumos(){
  const state = Store.get();
  const card = document.getElementById('cardListaInsumos');
  if(!card) return;

  if(state.insumos.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">🧺</div><h3>Nenhum insumo cadastrado ainda</h3><p class="small-muted">Comece cadastrando o primeiro insumo que você compra (ex: farinha, embalagem, frango).</p><button class="btn btn-primary" onclick="abrirFormInsumo()">+ Novo insumo</button></div>`;
    return;
  }

  // Ordem alfabética pelo nome (ordenação sensível a acento/maiúscula do
  // português) + filtro pelo texto de busca, se houver — pedido da usuária:
  // "quero que fique em ordem alfabetica e tenha um campus para procurar".
  // Busca ignora acento/maiúscula (ex: "cafe" encontra "Café").
  const _semAcento = (t) => (t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
  const busca = _semAcento(window._buscaInsumos);
  const insumosOrdenados = [...state.insumos]
    .filter(i => !busca || _semAcento(i.nome).includes(busca))
    .sort((a,b)=>a.nome.localeCompare(b.nome, 'pt-BR', {sensitivity:'base'}));

  const baixoEstoque = Calc.insumosComEstoqueBaixo(state.insumos);
  // Ajuste 19, ponto 3 — "alerta quando tiver com 15 dias próximo do
  // vencimento" (mesmo princípio já usado acima para estoque baixo).
  const vencimentoProximo = Calc.insumosComVencimentoProximo(state.insumos);
  card.innerHTML = `
    ${baixoEstoque.length>0 ? `<div class="note-box warn"><span class="icon">⚠️</span><span>${baixoEstoque.length} insumo(s) no estoque mínimo ou abaixo dele: ${baixoEstoque.map(i=>escapeHtml(i.nome)).join(', ')}.</span></div>` : ''}
    ${vencimentoProximo.length>0 ? `<div class="note-box warn"><span class="icon">⏰</span><span>${vencimentoProximo.length} insumo(s) perto do vencimento (ou já vencido): ${vencimentoProximo.map(i=>escapeHtml(i.nome)).join(', ')}.</span></div>` : ''}
    ${insumosOrdenados.length===0 ? `<p class="small-muted">Nenhum insumo encontrado para "${escapeHtml(window._buscaInsumos)}".</p>` : `
    <table class="data-table">
      <thead><tr><th>Nome</th><th>Categoria</th><th>Compra</th><th class="num">Custo unitário</th><th class="num">Estoque</th><th>Vencimento</th><th>Fornecedor</th><th></th></tr></thead>
      <tbody>
        ${insumosOrdenados.map(i=>{
          const custo = Calc.custoPorUnidadeCompra(i);
          const emUso = state.fichas.some(f=>f.itens.some(it=>it.insumoId===i.id));
          const estoqueBaixo = i.estoqueQtd!=null && i.estoqueMinimo!=null && i.estoqueQtd<=i.estoqueMinimo;
          const ehPreparado = i.tipoOrigem==='preparado';
          const diasVenc = Calc.diasParaVencer(i.dataVencimento);
          const vencPerto = diasVenc!=null && diasVenc<=15;
          return `
          <tr>
            <td data-label="Nome"><b>${escapeHtml(i.nome)}</b> ${ehPreparado?'<span class="badge badge-neutro" title="Preparo interno — receita própria feita por vocês, não é comprado pronto">🔁 Preparado</span>':''}</td>
            <td data-label="Categoria"><span class="badge badge-neutro">${escapeHtml(i.categoria)}</span></td>
            <td data-label="Compra">${ehPreparado ? `rende ${fmtNum(i.qtdComprada,3)} ${i.unidadeCompra}` : `${fmtNum(i.qtdComprada,3)} ${i.unidadeCompra} por ${fmtBRL(i.valorPago)}`}</td>
            <td data-label="Custo unitário" class="num"><b>${fmtBRL(custo)}</b> /${i.unidadeCompra}</td>
            <td data-label="Estoque" class="num">${i.estoqueQtd!=null ? `${fmtNum(i.estoqueQtd,i.estoqueQtd%1?2:0)} ${estoqueBaixo?'<span class=\"badge badge-alerta\" title=\"No estoque mínimo ou abaixo\">baixo</span>':''}` : '<span class="small-muted">não controlado</span>'}</td>
            <td data-label="Vencimento">${i.dataVencimento ? `${fmtData(i.dataVencimento+'T00:00:00')} ${vencPerto?`<span class="badge ${diasVenc<0?'badge-erro':'badge-alerta'}" title="Alerta de vencimento">${diasVenc<0?'vencido':'perto'}</span>`:''}` : '<span class="small-muted">—</span>'}</td>
            <td data-label="Fornecedor">${ehPreparado ? '<span class="small-muted">—</span>' : (escapeHtml(i.fornecedor)||'—')}</td>
            <td data-label="Ações" style="text-align:right;white-space:nowrap;">
              <button class="btn-icon" title="Histórico de preços" onclick="abrirHistoricoInsumo('${i.id}')">📈</button>
              <button class="btn-icon" title="Editar" onclick="abrirFormInsumo('${i.id}')">✏️</button>
              <button class="btn-icon" title="Excluir" onclick="excluirInsumo('${i.id}')">🗑️</button>
            </td>
          </tr>
          ${emUso ? '' : ''}
        `;
        }).join('')}
      </tbody>
    </table>
    `}
  `;
}

function abrirFormInsumo(id){
  const insumo = id ? Store.getInsumo(id) : null;
  const ehPreparado = insumo ? insumo.tipoOrigem==='preparado' : null; // null = ainda não escolhido (novo insumo)
  const state = Store.get();
  // Ajuste de UX (Produtos > Adicionar insumo > "+ Cadastrar novo insumo"):
  // se chegamos aqui com essa flag marcada, é porque o usuário estava no
  // meio do cadastro de uma ficha técnica e precisou cadastrar um insumo
  // novo sem perder o lugar. Só vale para um insumo NOVO (id vazio) — ao
  // cancelar ou fechar este modal, a flag precisa ser limpa também, senão
  // um cadastro de insumo futuro e sem relação nenhuma acabaria voltando
  // para essa ficha por engano.
  // Ajuste de metodologia (Precificação de Serviços — ver sql/020): o mesmo
  // atalho "+ Cadastrar novo insumo" agora também é usado a partir de
  // Serviços, com uma flag irmã (_servicoAguardandoInsumo) — nunca as duas
  // marcadas ao mesmo tempo, mas checamos as duas por segurança.
  const fichaAguardando = (!insumo && (window._fichaAguardandoInsumo || window._servicoAguardandoInsumo))
    ? (window._fichaAguardandoInsumo || window._servicoAguardandoInsumo) : null;
  const fecharModalJs = fichaAguardando ? "window._fichaAguardandoInsumo=null;window._servicoAguardandoInsumo=null;Modal.closeCustom();" : "Modal.closeCustom();";
  // Ingredientes que NÃO podem ser escolhidos na receita deste preparo: o
  // próprio insumo (não pode se referenciar) e qualquer outro preparado que
  // já usa este insumo como ingrediente direto (evita criar um ciclo de 1
  // nível na hora — o Store também protege contra ciclos mais profundos).
  const idsExcluidosPreparo = insumo ? new Set([
    insumo.id,
    ...state.insumos.filter(i=>i.tipoOrigem==='preparado' && (i.itensPreparo||[]).some(it=>it.insumoBaseId===insumo.id)).map(i=>i.id)
  ]) : new Set();
  const ingredientesDisponiveis = state.insumos.filter(i=>!idsExcluidosPreparo.has(i.id));

  const html = `
    <button class="modal-close" onclick="${fecharModalJs}">×</button>
    <h3>${insumo ? 'Editar insumo' : 'Novo insumo'}</h3>
    ${fichaAguardando ? `<div class="note-box info"><span class="icon">ℹ️</span><span>Depois de salvar, você volta direto para ${window._servicoAguardandoInsumo ? 'o serviço' : 'o produto'} de onde saiu, com este insumo já selecionado.</span></div>` : ''}
    <p class="small-muted">Informe quanto você comprou e quanto pagou. O sistema calcula o custo por unidade automaticamente.</p>
    <div class="form-grid">
      ${insumo ? `
      <div class="field" style="grid-column:1/-1;">
        <label>Tipo de origem</label>
        <p style="margin:4px 0;">${ehPreparado ? '<span class="badge badge-neutro">🔁 Preparo interno (receita própria)</span>' : '<span class="badge badge-neutro">🛒 Comprado pronto</span>'}</p>
      </div>
      ` : `
      <div class="field" style="grid-column:1/-1;">
        <label>Tipo de origem</label>
        <select id="fi_tipoOrigem" onchange="_fiToggleTipoOrigem()">
          <option value="comprado">🛒 Comprado pronto (você compra de um fornecedor)</option>
          <option value="preparado">🔁 Preparo interno (uma receita/sub-receita feita por vocês — ex: massa, molho, frango desfiado)</option>
        </select>
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Depois de criado, o tipo não pode ser alterado.</span></span>
      </div>
      `}
      <div class="field" style="grid-column:1/-1;">
        <label>Nome do insumo <span class="req">*</span></label>
        <input type="text" id="fi_nome" value="${insumo?escapeHtml(insumo.nome):''}" placeholder="Ex: Farinha de trigo">
        <span class="error-msg">Informe o nome do insumo.</span>
      </div>
      <div class="field">
        <label>Categoria</label>
        <input type="text" id="fi_categoria" list="listaCategorias" value="${insumo?escapeHtml(insumo.categoria):'Alimentos'}">
        <datalist id="listaCategorias">${CATEGORIAS_INSUMO.map(c=>`<option value="${c}">`).join('')}</datalist>
      </div>
      <div class="field" id="fi_campo_fornecedor" style="${ehPreparado?'display:none;':''}">
        <label>Fornecedor</label>
        <input type="text" id="fi_fornecedor" value="${insumo?escapeHtml(insumo.fornecedor):''}" placeholder="Opcional">
      </div>
      <div class="field">
        <label id="fi_lbl_qtd">${ehPreparado ? 'Quantidade que a receita rende' : 'Quantidade comprada'} <span class="req">*</span></label>
        <input type="number" min="0" step="0.001" id="fi_qtd" value="${insumo?insumo.qtdComprada:''}" placeholder="Ex: 1">
        <span class="error-msg">Informe uma quantidade maior que zero.</span>
      </div>
      <div class="field">
        <label id="fi_lbl_unidade">${ehPreparado ? 'Unidade de rendimento' : 'Unidade de compra'}</label>
        <select id="fi_unidade">${Calc.UNIDADES_DISPONIVEIS.map(u=>`<option value="${u.valor}" ${insumo&&insumo.unidadeCompra===u.valor?'selected':''}>${u.label}</option>`).join('')}</select>
      </div>
      <div class="field" id="fi_campo_valor" style="${ehPreparado?'display:none;':''}">
        <label>Valor total pago <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="fi_valor" value="${insumo?insumo.valorPago:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor pago maior que zero.</span>
      </div>
      <div class="field" id="fi_campo_data" style="${ehPreparado?'display:none;':''}">
        <label>Data da compra</label>
        <input type="date" id="fi_data" value="${insumo&&insumo.dataCompra?insumo.dataCompra.substring(0,10):''}">
      </div>
      <div class="field" style="grid-column:1/-1;">
        <label>Observações</label>
        <textarea id="fi_obs" rows="2" placeholder="Opcional">${insumo?escapeHtml(insumo.observacoes):''}</textarea>
      </div>
    </div>
    <div class="card-header" style="margin-top:14px;"><h2 style="font-size:14px;">Estoque <span style="font-weight:400;color:var(--texto-fraco)">(opcional — deixe em branco para não controlar estoque deste insumo)</span></h2></div>
    <div class="form-grid">
      <div class="field">
        <label>Estoque atual</label>
        <input type="number" step="0.001" id="fi_estoqueQtd" value="${insumo&&insumo.estoqueQtd!=null?insumo.estoqueQtd:''}" placeholder="Ex: 20">
      </div>
      <div class="field">
        <label>Estoque mínimo</label>
        <input type="number" min="0" step="0.001" id="fi_estoqueMinimo" value="${insumo&&insumo.estoqueMinimo!=null?insumo.estoqueMinimo:''}" placeholder="Ex: 5">
      </div>
      <div class="field">
        <label>Estoque máximo</label>
        <input type="number" min="0" step="0.001" id="fi_estoqueMaximo" value="${insumo&&insumo.estoqueMaximo!=null?insumo.estoqueMaximo:''}" placeholder="Ex: 50">
      </div>
      <div class="field">
        <label>Data de vencimento <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="date" id="fi_dataVencimento" value="${insumo&&insumo.dataVencimento?insumo.dataVencimento:''}">
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Avisa quando faltar 15 dias ou menos. Sem controle de lote: também dá pra atualizar registrando uma entrada em Movimentações.</span></span>
      </div>
    </div>
    <div class="note-box" id="fi_preview" style="margin-top:6px;">Preencha quantidade e valor para ver o custo calculado.</div>
    ${insumo && ehPreparado ? `
    <div class="card-header" style="margin-top:14px;"><h2 style="font-size:14px;">Receita deste preparo</h2></div>
    <p class="small-muted" style="margin-top:-6px;">Receita que rende ${fmtNum(insumo.qtdComprada,3)} ${escapeHtml(insumo.unidadeCompra)}. O custo deste insumo é a soma dos ingredientes abaixo dividida pelo rendimento — recalculado sozinho sempre que um ingrediente mudar de preço.</p>
    <div id="fi_listaPreparo">${_htmlListaItensPreparo(insumo)}</div>
    ${ingredientesDisponiveis.length===0 ? `
    <p class="small-muted" style="margin-top:8px;">Cadastre outros insumos primeiro para poder usá-los como ingredientes aqui.</p>
    ` : `
    <div class="card-header" style="margin-top:10px;"><h2 style="font-size:13px;">Adicionar ingrediente</h2></div>
    <div class="form-grid single">
      <div class="field">
        <label>Ingrediente</label>
        <input type="text" id="pi_busca" placeholder="Buscar insumo..." oninput="_piFiltrarSelect()">
        <select id="pi_insumo" size="5" onchange="_piAtualizarUnidades('${insumo.id}')">
          ${ingredientesDisponiveis.map(i=>`<option value="${i.id}" data-nome="${escapeHtml(i.nome.toLowerCase())}">${escapeHtml(i.nome)} — ${fmtBRL(Calc.custoPorUnidadeCompra(i))}/${i.unidadeCompra}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Quantidade usada</label>
        <div style="display:flex;gap:8px;">
          <input type="number" min="0" step="0.001" id="pi_qtd" placeholder="Ex: 500" style="flex:1;">
          <select id="pi_unidade" style="width:110px;"></select>
        </div>
        <span class="campo-ajuda" id="pi_help_wrap" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip" id="pi_help">Selecione um ingrediente para ver as unidades disponíveis.</span></span>
      </div>
    </div>
    <div class="note-box" id="pi_preview">Selecione um ingrediente e informe a quantidade.</div>
    <div class="actions" style="margin-top:8px;"><button class="btn btn-secondary btn-sm" onclick="_piConfirmarAdicionar('${insumo.id}')">+ Adicionar ingrediente</button></div>
    `}
    ` : ''}
    ${!insumo ? `<div class="note-box info" id="fi_novoPreparadoNota" style="margin-top:6px;display:none;">Depois de salvar, esta mesma tela reabre para você adicionar os ingredientes da receita.</div>` : ''}
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="${fecharModalJs}">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarInsumo(${insumo?`'${insumo.id}'`:'null'})">Salvar insumo</button>
    </div>
  `;
  Modal.openCustom(html);

  const atualizarPreview = ()=>{
    const tipoAtual = insumo ? insumo.tipoOrigem : (document.getElementById('fi_tipoOrigem') ? document.getElementById('fi_tipoOrigem').value : 'comprado');
    const un = document.getElementById('fi_unidade').value;
    const box = document.getElementById('fi_preview');
    if(tipoAtual==='preparado'){
      box.className = 'note-box';
      box.textContent = insumo
        ? `Custo por ${un}: ${fmtBRL(Calc.custoPorUnidadeCompra(insumo))} (calculado automaticamente pela soma dos ingredientes da receita, veja abaixo).`
        : 'Depois de criar, adicione os ingredientes da receita — o custo é calculado automaticamente.';
      return;
    }
    const qtd = numInput('fi_qtd'), valor = numInput('fi_valor');
    if(qtd>0){
      box.className = 'note-box';
      box.textContent = `Custo por unidade: ${fmtBRL(valor/qtd)} / ${un}`;
    } else {
      box.className = 'note-box';
      box.textContent = 'Preencha quantidade e valor para ver o custo calculado.';
    }
  };
  ['fi_qtd','fi_valor','fi_unidade'].forEach(elId=>{
    const el = document.getElementById(elId);
    if(el) el.addEventListener('input', atualizarPreview);
  });
  document.getElementById('fi_unidade').addEventListener('change', atualizarPreview);
  atualizarPreview();

  if(insumo && ehPreparado && ingredientesDisponiveis.length>0){
    _piAtualizarUnidades(insumo.id);
    document.getElementById('pi_qtd').addEventListener('input', _piAtualizarPreview);
    document.getElementById('pi_unidade').addEventListener('change', _piAtualizarPreview);
  }
}

/** Mostra/esconde os campos de compra (fornecedor/valor/data) e troca os
 * rótulos de quantidade/unidade conforme o tipo de origem escolhido — só
 * roda no formulário de um insumo NOVO (o tipo não é editável depois). */
function _fiToggleTipoOrigem(){
  const tipo = document.getElementById('fi_tipoOrigem').value;
  const preparado = tipo === 'preparado';
  document.getElementById('fi_campo_fornecedor').style.display = preparado ? 'none' : '';
  document.getElementById('fi_campo_valor').style.display = preparado ? 'none' : '';
  document.getElementById('fi_campo_data').style.display = preparado ? 'none' : '';
  document.getElementById('fi_lbl_qtd').innerHTML = (preparado ? 'Quantidade que a receita rende' : 'Quantidade comprada') + ' <span class="req">*</span>';
  document.getElementById('fi_lbl_unidade').textContent = preparado ? 'Unidade de rendimento' : 'Unidade de compra';
  const nota = document.getElementById('fi_novoPreparadoNota');
  if(nota) nota.style.display = preparado ? '' : 'none';
  const box = document.getElementById('fi_preview');
  if(preparado){
    box.className = 'note-box';
    box.textContent = 'Depois de criar, adicione os ingredientes da receita — o custo é calculado automaticamente.';
  } else {
    const qtd = numInput('fi_qtd'), valor = numInput('fi_valor'), un = document.getElementById('fi_unidade').value;
    box.className = 'note-box';
    box.textContent = qtd>0 ? `Custo por unidade: ${fmtBRL(valor/qtd)} / ${un}` : 'Preencha quantidade e valor para ver o custo calculado.';
  }
}

/** HTML da lista de ingredientes já adicionados à receita de um insumo preparado. */
function _htmlListaItensPreparo(insumo){
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const { itens } = Calc.calcularCustoPreparo(insumo.itensPreparo, insumosPorId);
  if(itens.length===0) return '<p class="small-muted">Nenhum ingrediente adicionado ainda.</p>';
  return `
    <div class="item-row header"><div>Ingrediente</div><div>Quantidade</div><div class="num">Custo</div><div></div><div></div></div>
    ${itens.map(({item, insumo:ing, custo, erro, compativel})=>`
      <div class="item-row">
        <div>${ing?escapeHtml(ing.nome):'<span style="color:var(--erro)">Insumo removido</span>'}</div>
        <div>${fmtNum(item.qtdUtilizada,3)} ${item.unidadeUso}</div>
        <div class="num">${erro?'—':fmtBRL(custo)}</div>
        <div>${!compativel?'<span class="badge badge-alerta" title="Unidades incompatíveis, verifique">⚠ unidade</span>':''}</div>
        <div style="text-align:right;"><button class="btn-icon" onclick="_piRemoverItem('${insumo.id}','${item.id}')">🗑️</button></div>
      </div>
    `).join('')}
  `;
}

function _piFiltrarSelect(){
  const termo = txtInput('pi_busca').toLowerCase();
  document.querySelectorAll('#pi_insumo option').forEach(op=>{
    op.style.display = op.dataset.nome.includes(termo) ? '' : 'none';
  });
}

function _piAtualizarUnidades(insumoPreparadoId){
  const state = Store.get();
  const select = document.getElementById('pi_insumo');
  const ingrediente = state.insumos.find(i=>i.id===select.value);
  if(!ingrediente) return;
  const familia = Calc.FAMILIAS_UNIDADE[ingrediente.unidadeCompra];
  const opcoes = familia==='fechada'
    ? [ingrediente.unidadeCompra]
    : Calc.UNIDADES_DISPONIVEIS.map(u=>u.valor).filter(u=>Calc.FAMILIAS_UNIDADE[u]===familia);
  const selUnidade = document.getElementById('pi_unidade');
  selUnidade.innerHTML = opcoes.map(u=>`<option value="${u}">${u}</option>`).join('');
  document.getElementById('pi_help').textContent = familia==='fechada'
    ? `Este ingrediente foi comprado em "${ingrediente.unidadeCompra}" — use a mesma unidade aqui.`
    : `Você pode usar qualquer unidade de ${familia==='peso'?'peso':familia==='volume'?'volume':familia==='comprimento'?'comprimento':'contagem'} — a conversão é automática.`;
  _piAtualizarPreview();
}

function _piAtualizarPreview(){
  const state = Store.get();
  const ingrediente = state.insumos.find(i=>i.id===document.getElementById('pi_insumo').value);
  const qtd = numInput('pi_qtd');
  const unidadeUso = document.getElementById('pi_unidade').value;
  const box = document.getElementById('pi_preview');
  if(!ingrediente || qtd<=0){ box.textContent = 'Selecione um ingrediente e informe a quantidade.'; return; }
  const r = Calc.calcularItemFicha({qtdUtilizada:qtd, unidadeUso}, ingrediente);
  box.textContent = `Custo calculado: ${fmtBRL(r.custo)}`;
}

function _piConfirmarAdicionar(insumoPreparadoId){
  const insumoBaseId = document.getElementById('pi_insumo').value;
  const qtd = numInput('pi_qtd');
  const unidadeUso = document.getElementById('pi_unidade').value;
  if(!insumoBaseId || qtd<=0){ showToast('Selecione um ingrediente e informe uma quantidade maior que zero.', 'erro'); return; }
  Store.addItemPreparo(insumoPreparadoId, { insumoBaseId, qtdUtilizada: qtd, unidadeUso });
  showToast('Ingrediente adicionado à receita.');
  // Reabre o mesmo modal (já atualizado) em vez de fechar — mesmo padrão de
  // "sempre propagar" usado no restante do app: o usuário costuma adicionar
  // vários ingredientes seguidos, e fechar a cada um seria mais cliques.
  abrirFormInsumo(insumoPreparadoId);
}

function _piRemoverItem(insumoPreparadoId, itemId){
  Store.removeItemPreparo(insumoPreparadoId, itemId);
  abrirFormInsumo(insumoPreparadoId);
}

function salvarInsumo(id){
  const insumoExistente = id ? Store.getInsumo(id) : null;
  // O tipo não é editável depois de criado — para edição, vem do próprio
  // insumo; para um insumo novo, vem do seletor "Tipo de origem".
  const tipoOrigem = insumoExistente ? insumoExistente.tipoOrigem : (document.getElementById('fi_tipoOrigem') ? document.getElementById('fi_tipoOrigem').value : 'comprado');
  const ehPreparado = tipoOrigem==='preparado';

  const nome = txtInput('fi_nome');
  const qtd = numInput('fi_qtd');
  const valor = ehPreparado ? null : numInput('fi_valor');
  let ok = true;
  setErro('fi_nome', !nome); if(!nome) ok=false;
  setErro('fi_qtd', qtd<=0); if(qtd<=0) ok=false;
  if(!ehPreparado){ setErro('fi_valor', valor<=0); if(valor<=0) ok=false; }
  if(!ok){ showToast('Verifique os campos destacados.', 'erro'); return; }

  const estoqueQtd = document.getElementById('fi_estoqueQtd').value;
  const estoqueMinimo = document.getElementById('fi_estoqueMinimo').value;
  const estoqueMaximo = document.getElementById('fi_estoqueMaximo').value;
  const dados = {
    nome,
    categoria: txtInput('fi_categoria') || 'Outros',
    qtdComprada: qtd,
    unidadeCompra: document.getElementById('fi_unidade').value,
    observacoes: txtInput('fi_obs'),
    estoqueQtd: estoqueQtd==='' ? null : parseFloat(estoqueQtd),
    estoqueMinimo: estoqueMinimo==='' ? null : parseFloat(estoqueMinimo),
    estoqueMaximo: estoqueMaximo==='' ? null : parseFloat(estoqueMaximo),
    dataVencimento: document.getElementById('fi_dataVencimento').value || null
  };
  // Fornecedor/valor pago/data da compra só existem para "comprado" — num
  // preparado eles não fazem sentido (valorPago é sempre calculado a partir
  // dos ingredientes, nunca digitado) e, na EDIÇÃO, nem podem entrar em
  // "dados" aqui: updateInsumo faz Object.assign direto, então incluir
  // valorPago sobrescreveria o custo calculado automaticamente.
  if(!ehPreparado){
    dados.fornecedor = txtInput('fi_fornecedor');
    dados.valorPago = valor;
    dados.dataCompra = document.getElementById('fi_data').value || null;
  }

  if(id){
    Store.updateInsumo(id, dados);
    showToast('Insumo atualizado.');
    Modal.closeCustom();
    App.rerender();
  } else {
    dados.tipoOrigem = tipoOrigem;
    const novo = Store.addInsumo(dados);
    App.rerender();
    if(ehPreparado){
      // Preparo novo: reabre o mesmo modal, já no novo insumo, para o
      // usuário adicionar os ingredientes da receita sem precisar reabrir
      // manualmente pela lista. Fora do escopo (por ora) voltar direto para
      // a ficha técnica/serviço neste caso — o foco passa a ser montar a
      // receita do preparo, então as flags são limpas em vez de usadas.
      window._fichaAguardandoInsumo = null;
      window._servicoAguardandoInsumo = null;
      showToast('Insumo cadastrado. Agora adicione os ingredientes da receita.');
      abrirFormInsumo(novo.id);
    } else if(window._fichaAguardandoInsumo || window._servicoAguardandoInsumo){
      // Veio do botão "+ Cadastrar novo insumo" dentro de Produtos ou
      // Serviços > Adicionar insumo — volta para lá com este insumo já
      // selecionado (ver _tipoInsumoConfig em render-fichas.js).
      const tipo = window._servicoAguardandoInsumo ? 'servico' : 'ficha';
      const itemId = window._fichaAguardandoInsumo || window._servicoAguardandoInsumo;
      window._fichaAguardandoInsumo = null;
      window._servicoAguardandoInsumo = null;
      showToast('Insumo cadastrado.');
      abrirAdicionarInsumoFicha(itemId, novo.id, tipo);
    } else {
      showToast('Insumo cadastrado.');
      Modal.closeCustom();
    }
  }
}

function setErro(id, hasError){
  const el = document.getElementById(id);
  if(!el) return;
  const field = el.closest('.field');
  if(field) field.classList.toggle('has-error', hasError);
}

function excluirInsumo(id){
  const insumo = Store.getInsumo(id);
  if(!insumo) return;
  if(!confirmar(`Excluir o insumo "${insumo.nome}"? Esta ação não pode ser desfeita.`)) return;
  const r = Store.removeInsumo(id);
  if(r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Insumo excluído.');
  App.rerender();
}

function abrirHistoricoInsumo(id){
  const insumo = Store.getInsumo(id);
  if(!insumo) return;
  const hist = [...insumo.historico].reverse();
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Histórico de preços — ${escapeHtml(insumo.nome)}</h3>
    <table class="data-table">
      <thead><tr><th>Data</th><th class="num">Custo por unidade</th><th class="num">Variação</th><th>Fornecedor</th></tr></thead>
      <tbody>
        ${hist.map(h=>`
          <tr>
            <td data-label="Data">${fmtData(h.data)}</td>
            <td data-label="Custo" class="num">${fmtBRL(h.custoPorUnidadeCompra)} /${h.unidadeCompra}</td>
            <td data-label="Variação" class="num">${h.variacaoPct==null ? '—' : `<span class="badge ${h.variacaoPct>0?'badge-alerta':'badge-verde'}">${h.variacaoPct>=0?'+':''}${h.variacaoPct.toFixed(1)}%</span>`}</td>
            <td data-label="Fornecedor">${escapeHtml(h.fornecedor)||'—'}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    ${hist.length>=2 ? '<div class="chart-wrap" style="margin-top:16px;"><canvas id="chartHistoricoInsumo" height="200"></canvas></div>' : '<p class="small-muted">O gráfico de evolução aparece a partir de 2 registros de preço.</p>'}
    <div class="modal-actions"><button class="btn btn-secondary" onclick="Modal.closeCustom()">Fechar</button></div>
  `;
  Modal.openCustom(html);
  if(hist.length>=2 && window.Chart){
    const ordemCronologica = [...hist].reverse();
    new Chart(document.getElementById('chartHistoricoInsumo'), {
      type:'line',
      data:{ labels: ordemCronologica.map(h=>fmtData(h.data)), datasets:[{ label:'Custo por unidade', data: ordemCronologica.map(h=>h.custoPorUnidadeCompra), borderColor:'#6E74B0', backgroundColor:'rgba(110,116,176,.15)', tension:.25, fill:true }] },
      options:{ plugins:{legend:{display:false}}, scales:{ y:{ beginAtZero:false, ticks:{ callback:(v)=>fmtBRL(v) } } } }
    });
  }
}
