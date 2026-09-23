/* =====================================================================
   FLYNOW GESTÃO — Tela: Montar combos (Produtos)
   ---------------------------------------------------------------------
   Pedido pontual da cliente Surreal Doces, que monta pacotes de coffee
   break: selecionar produtos já cadastrados, informar a quantidade de
   cada um, um campo "para quantas pessoas" (só informativo — não
   multiplica a quantidade dos itens automaticamente, ela é digitada
   item a item), ver o custo/lucro do combo e emitir um PDF de proposta
   comercial para enviar ao cliente (sem custo/lucro — só dados de venda).

   Combos ficam salvos como CADASTRO reutilizável (Store.combos, ver
   sql/021) — igual a Produtos/Serviços — e não um cálculo avulso.

   Custo e preço nunca são congelados: cada produto do combo usa sempre
   o custo/preço ATUAL da ficha técnica (mesma filosofia "ao vivo" de
   fichas técnicas/serviços em todo o sistema) — se o preço de um
   produto mudar depois, o combo reflete a mudança automaticamente.
   ===================================================================== */
window._buscaCombos = window._buscaCombos || '';

function renderCombos(root){
  const state = Store.get();
  window._buscaCombos = '';
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Monte pacotes com produtos já cadastrados (ex: coffee break) — informe a quantidade de cada item, veja o custo e o lucro calculados na hora, e emita um PDF de proposta para enviar ao cliente.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormCombo()">+ Novo combo</button></div>
    </div>
    <div class="field" style="max-width:320px;margin-bottom:12px;">
      <input type="text" id="cmb_busca" placeholder="🔎 Buscar combo pelo nome..." value="${escapeHtml(window._buscaCombos)}" oninput="mudarBuscaCombos(this.value)">
    </div>
    <div class="card" id="cardCombos"></div>
  `;
  renderListaCombos();
}

function mudarBuscaCombos(valor){
  window._buscaCombos = valor || '';
  renderListaCombos();
}

function renderListaCombos(){
  const state = Store.get();
  const card = document.getElementById('cardCombos');
  if(!card) return;
  if(state.combos.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">🎁</div><h3>Nenhum combo montado ainda</h3><button class="btn btn-primary" onclick="abrirFormCombo()">+ Novo combo</button></div>`;
    return;
  }
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const combosFiltrados = filtrarOrdenarPorNome(state.combos, window._buscaCombos, 'nome');
  if(combosFiltrados.length===0){
    card.innerHTML = `<p class="small-muted">Nenhum combo encontrado para "${escapeHtml(window._buscaCombos)}".</p>`;
    return;
  }
  card.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Combo</th><th class="num">Pessoas</th><th class="num">Itens</th><th class="num">Custo</th><th class="num">Preço de venda</th><th class="num">Lucro</th><th></th></tr></thead>
      <tbody>
        ${combosFiltrados.map(c=>{
          const t = Calc.calcularTotaisCombo(c, state.fichas, insumosPorId);
          return `
          <tr style="cursor:pointer;" onclick="App.navigate('combos','${c.id}')">
            <td data-label="Combo"><b>${escapeHtml(c.nome)}</b></td>
            <td data-label="Pessoas" class="num">${c.pessoas!=null?fmtNum(c.pessoas,0):'—'}</td>
            <td data-label="Itens" class="num">${c.itens.length}</td>
            <td data-label="Custo" class="num">${fmtBRL(t.custoTotal)}</td>
            <td data-label="Preço de venda" class="num">${t.precoVendaEfetivo!=null?fmtBRL(t.precoVendaEfetivo):'<span class="small-muted">—</span>'}</td>
            <td data-label="Lucro" class="num">${t.precoVendaEfetivo!=null?fmtBRL(t.lucro):'<span class="small-muted">—</span>'}</td>
            <td data-label="" style="text-align:right;" onclick="event.stopPropagation();">
              <button class="btn-icon" title="Excluir" onclick="excluirCombo('${c.id}')">🗑️</button>
            </td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  `;
}

function abrirFormCombo(id){
  const item = id ? Store.getCombo(id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} combo</h3>
    <div class="form-grid single">
      <div class="field"><label>Nome do combo <span class="req">*</span></label><input type="text" id="cmb_nome" value="${item?escapeHtml(item.nome):''}" placeholder="Ex: Coffee break completo"></div>
      <div class="field">
        <label>Para quantas pessoas <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="number" min="0" step="1" id="cmb_pessoas" value="${item&&item.pessoas!=null?item.pessoas:''}" placeholder="Ex: 20">
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Informativo — mostra o custo e o preço por pessoa. A quantidade de cada produto do combo continua sendo escolhida item a item, não é multiplicada automaticamente por este número.</span></span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarCombo(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarCombo(id){
  const nome = txtInput('cmb_nome');
  if(!nome){ setErro('cmb_nome', true); showToast('Informe o nome do combo.', 'erro'); return; }
  const pessoasStr = document.getElementById('cmb_pessoas').value;
  const dados = { nome, pessoas: pessoasStr==='' ? null : parseFloat(pessoasStr) };
  let combo;
  if(id){ combo = Store.updateCombo(id, dados); } else { combo = Store.addCombo(dados); }
  Modal.closeCustom();
  if(id){ App.rerender(); showToast('Combo salvo.'); }
  else { App.navigate('combos', combo.id); showToast('Combo criado — agora adicione os produtos.'); }
}
function excluirCombo(id){
  const combo = Store.getCombo(id);
  if(!combo) return;
  if(!confirmar(`Excluir o combo "${combo.nome}"? Esta ação não pode ser desfeita.`)) return;
  Store.removeCombo(id);
  showToast('Combo excluído.');
  App.rerender();
}

/* ---------------------------- DETALHE DO COMBO ---------------------------- */
function renderComboDetalhe(root, id){
  const combo = Store.getCombo(id);
  if(!combo){
    root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Combo não encontrado.</span></div><button class="btn btn-secondary" onclick="App.navigate('combos')">Voltar</button>`;
    return;
  }
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const t = Calc.calcularTotaisCombo(combo, state.fichas, insumosPorId);

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('combos')">← Voltar para combos</div>
    <div class="card">
      <div class="card-header">
        <div>
          <h2 style="display:flex;align-items:center;gap:8px;">${escapeHtml(combo.nome)} <button class="btn-icon" title="Editar combo" onclick="abrirFormCombo('${combo.id}')">✏️</button></h2>
          <p>${combo.pessoas!=null?`Para ${fmtNum(combo.pessoas,0)} pessoa(s)`:'Quantidade de pessoas não informada'}</p>
        </div>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="gerarPDFCombo('${combo.id}')">📄 Emitir PDF (proposta)</button>
        </div>
      </div>

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Produtos deste combo</h2><div class="actions"><button class="btn btn-primary btn-sm" onclick="abrirAdicionarProdutoCombo('${combo.id}')">+ Adicionar produto</button></div></div>
      ${t.itens.length===0 ? `<p class="small-muted">Nenhum produto adicionado ainda.</p>` : `
        <div class="item-row header"><div>Produto</div><div>Quantidade</div><div class="num">Preço de venda</div><div class="num">Custo</div><div></div></div>
        ${t.itens.map(it=>`
          <div class="item-row">
            <div>${it.ficha?escapeHtml(it.ficha.nome):'<span style="color:var(--erro)">Produto removido</span>'}</div>
            <div><input type="number" min="0" step="0.001" value="${it.quantidade}" style="width:80px;" onchange="atualizarQuantidadeItemCombo('${combo.id}','${it.id}', this.value)"></div>
            <div class="num">${it.ficha?fmtBRL(it.subtotalPreco):'—'}</div>
            <div class="num">${it.ficha?fmtBRL(it.subtotalCusto):'—'}</div>
            <div style="text-align:right;"><button class="btn-icon" onclick="removerItemCombo('${combo.id}','${it.id}')">🗑️</button></div>
          </div>
        `).join('')}
      `}

      <div class="result-grid" style="margin-top:16px;">
        <div class="kpi-tile"><div class="lbl">Custo total do combo</div><div class="val">${fmtBRL(t.custoTotal)}</div></div>
        <div class="kpi-tile"><div class="lbl">Preço de venda somado dos itens</div><div class="val">${fmtBRL(t.precoVendaSugerido)}</div><div class="sub">soma do preço de venda de cada produto na quantidade informada</div></div>
        ${combo.pessoas ? `
        <div class="kpi-tile"><div class="lbl">Custo por pessoa</div><div class="val">${fmtBRL(t.custoTotal/combo.pessoas)}</div></div>
        ` : ''}
      </div>

      <div class="form-grid" style="margin-top:16px;">
        <div class="field">
          <label>Preço de venda do combo <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="cmb_precovenda" value="${combo.precoVenda??''}" placeholder="${fmtNum(t.precoVendaSugerido,2)}" onchange="atualizarPrecoVendaCombo('${combo.id}', this.value)"></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Deixe em branco para usar a soma do preço de venda dos itens (${fmtBRL(t.precoVendaSugerido)}), ou informe um valor próprio (ex: com desconto por fechar o pacote todo).</span></span>
        </div>
      </div>

      ${t.precoVendaEfetivo!=null ? `
      <div class="result-grid" style="margin-top:8px;">
        <div class="kpi-tile highlight"><div class="lbl">Preço de venda do combo</div><div class="val">${fmtBRL(t.precoVendaEfetivo)}</div>${combo.pessoas?`<div class="sub">${fmtBRL(t.precoVendaEfetivo/combo.pessoas)} por pessoa</div>`:''}</div>
        <div class="kpi-tile"><div class="lbl">Lucro estimado</div><div class="val" style="color:${t.lucro>=0?'var(--verde-600)':'var(--erro)'};">${fmtBRL(t.lucro)}</div></div>
        <div class="kpi-tile"><div class="lbl">Margem</div><div class="val">${t.custoTotal>0?fmtPct((t.lucro/t.custoTotal)*100):'—'}</div><div class="sub">sobre o custo</div></div>
      </div>
      ` : ''}

      <hr class="divider">
      <div class="actions" style="flex-wrap:wrap;">
        <button class="btn btn-ghost" onclick="excluirCombo('${combo.id}')">Excluir este combo</button>
      </div>
    </div>
  `;
}

function atualizarQuantidadeItemCombo(comboId, itemId, valor){
  const v = parseFloat(valor);
  Store.updateItemCombo(comboId, itemId, isNaN(v)||v<0 ? 0 : v);
  App.rerender();
}
function removerItemCombo(comboId, itemId){
  Store.removeItemCombo(comboId, itemId);
  App.rerender();
}
function atualizarPrecoVendaCombo(id, valor){
  const v = valor==='' ? null : parseFloat(valor);
  Store.updateCombo(id, { precoVenda: (v==null || isNaN(v)) ? null : v });
  App.rerender();
}

/**
 * Modal "Adicionar produto" — mesmo padrão de "Adicionar insumo"
 * (abrirAdicionarInsumoFicha, em render-fichas.js): fica aberto para
 * adicionar vários produtos seguidos, com busca por nome.
 */
function abrirAdicionarProdutoCombo(comboId){
  const state = Store.get();
  if(state.fichas.length===0){
    Modal.openCustom(`
      <button class="modal-close" onclick="Modal.closeCustom()">×</button>
      <h3>Nenhum produto cadastrado</h3>
      <p class="small-muted">Cadastre produtos em "Produtos" antes de montar o combo.</p>
      <div class="modal-actions"><button class="btn btn-primary" onclick="Modal.closeCustom();App.navigate('fichas');">Ir para Produtos</button></div>
    `);
    return;
  }
  const combo = Store.getCombo(comboId);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom();App.rerender();">×</button>
    <h3>Adicionar produto${combo?` — ${escapeHtml(combo.nome)}`:''}</h3>
    <p class="small-muted" style="margin-top:-6px;">Adicione quantos produtos precisar, um de cada vez — o modal continua aberto para o próximo. Quando terminar, clique em "Concluir".</p>
    <div class="form-grid single">
      <div class="field">
        <label>Produto <span class="req">*</span></label>
        <input type="text" id="acp_busca" placeholder="Buscar produto..." oninput="filtrarSelectProdutoCombo()">
        <select id="acp_ficha" size="6">
          ${state.fichas.map(f=>`<option value="${f.id}" data-nome="${escapeHtml(f.nome.toLowerCase())}">${escapeHtml(f.nome)}${f.precoAtual!=null?` — ${fmtBRL(f.precoAtual)}`:''}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Quantidade <span class="req">*</span></label>
        <input type="number" min="0" step="0.001" id="acp_qtd" placeholder="Ex: 1" value="1">
      </div>
    </div>
    <div class="actions" style="margin-top:8px;"><button class="btn btn-secondary btn-sm" onclick="confirmarAdicionarProdutoCombo('${comboId}')">+ Adicionar à lista</button></div>
    <div class="modal-actions">
      <button class="btn btn-primary" onclick="Modal.closeCustom();App.rerender();">Concluir</button>
    </div>
  `;
  Modal.openCustom(html);
}
function filtrarSelectProdutoCombo(){
  const termo = txtInput('acp_busca').toLowerCase();
  document.querySelectorAll('#acp_ficha option').forEach(op=>{
    op.style.display = op.dataset.nome.includes(termo) ? '' : 'none';
  });
}
function confirmarAdicionarProdutoCombo(comboId){
  const fichaId = document.getElementById('acp_ficha').value;
  const qtd = numInput('acp_qtd');
  if(!fichaId || !(qtd>0)){ showToast('Selecione um produto e informe uma quantidade maior que zero.', 'erro'); return; }
  Store.addItemCombo(comboId, { fichaId, quantidade: qtd });
  showToast('Produto adicionado ao combo.');
  abrirAdicionarProdutoCombo(comboId);
}
