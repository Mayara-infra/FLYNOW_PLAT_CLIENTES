/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Base de Insumos
   ===================================================================== */
// Ajuste pós-7.2, parte 3 — lista ampliada com as categorias que a usuária
// usa na própria planilha (Perecíveis, Carnes, Verduras), além das que já
// existiam. Continua sendo só uma SUGESTÃO (datalist) — o campo aceita
// qualquer texto digitado, nunca trava numa lista fechada.
const CATEGORIAS_INSUMO = ['Perecíveis','Carnes','Verduras','Bebidas','Descartáveis','Limpeza','Embalagens','Alimentos','Outros'];

function renderInsumos(root){
  const state = Store.get();

  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Cadastre cada insumo uma única vez. Depois é só usá-lo em quantas fichas técnicas quiser — se o preço mudar, tudo é recalculado automaticamente.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormInsumo()">+ Novo insumo</button></div>
    </div>
    <div class="card" id="cardListaInsumos"></div>
  `;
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

  const baixoEstoque = Calc.insumosComEstoqueBaixo(state.insumos);
  card.innerHTML = `
    ${baixoEstoque.length>0 ? `<div class="note-box warn"><span class="icon">⚠️</span><span>${baixoEstoque.length} insumo(s) no estoque mínimo ou abaixo dele: ${baixoEstoque.map(i=>escapeHtml(i.nome)).join(', ')}.</span></div>` : ''}
    <table class="data-table">
      <thead><tr><th>Nome</th><th>Categoria</th><th>Compra</th><th class="num">Custo unitário</th><th class="num">Estoque</th><th>Fornecedor</th><th></th></tr></thead>
      <tbody>
        ${state.insumos.map(i=>{
          const custo = Calc.custoPorUnidadeCompra(i);
          const emUso = state.fichas.some(f=>f.itens.some(it=>it.insumoId===i.id));
          const estoqueBaixo = i.estoqueQtd!=null && i.estoqueMinimo!=null && i.estoqueQtd<=i.estoqueMinimo;
          return `
          <tr>
            <td data-label="Nome"><b>${escapeHtml(i.nome)}</b></td>
            <td data-label="Categoria"><span class="badge badge-neutro">${escapeHtml(i.categoria)}</span></td>
            <td data-label="Compra">${fmtNum(i.qtdComprada,3)} ${i.unidadeCompra} por ${fmtBRL(i.valorPago)}</td>
            <td data-label="Custo unitário" class="num"><b>${fmtBRL(custo)}</b> /${i.unidadeCompra}</td>
            <td data-label="Estoque" class="num">${i.estoqueQtd!=null ? `${fmtNum(i.estoqueQtd,i.estoqueQtd%1?2:0)} ${estoqueBaixo?'<span class=\"badge badge-alerta\" title=\"No estoque mínimo ou abaixo\">baixo</span>':''}` : '<span class="small-muted">não controlado</span>'}</td>
            <td data-label="Fornecedor">${escapeHtml(i.fornecedor)||'—'}</td>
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
  `;
}

function abrirFormInsumo(id){
  const insumo = id ? Store.getInsumo(id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${insumo ? 'Editar insumo' : 'Novo insumo'}</h3>
    <p class="small-muted">Informe quanto você comprou e quanto pagou. O sistema calcula o custo por unidade automaticamente.</p>
    <div class="form-grid">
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
      <div class="field">
        <label>Fornecedor</label>
        <input type="text" id="fi_fornecedor" value="${insumo?escapeHtml(insumo.fornecedor):''}" placeholder="Opcional">
      </div>
      <div class="field">
        <label>Quantidade comprada <span class="req">*</span></label>
        <input type="number" min="0" step="0.001" id="fi_qtd" value="${insumo?insumo.qtdComprada:''}" placeholder="Ex: 1">
        <span class="error-msg">Informe uma quantidade maior que zero.</span>
      </div>
      <div class="field">
        <label>Unidade de compra</label>
        <select id="fi_unidade">${Calc.UNIDADES_DISPONIVEIS.map(u=>`<option value="${u.valor}" ${insumo&&insumo.unidadeCompra===u.valor?'selected':''}>${u.label}</option>`).join('')}</select>
      </div>
      <div class="field">
        <label>Valor total pago <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="fi_valor" value="${insumo?insumo.valorPago:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor pago maior que zero.</span>
      </div>
      <div class="field">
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
    </div>
    <div class="note-box" id="fi_preview" style="margin-top:6px;">Preencha quantidade e valor para ver o custo calculado.</div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarInsumo(${insumo?`'${insumo.id}'`:'null'})">Salvar insumo</button>
    </div>
  `;
  Modal.openCustom(html);
  const atualizarPreview = ()=>{
    const qtd = numInput('fi_qtd'), valor = numInput('fi_valor'), un = document.getElementById('fi_unidade').value;
    const box = document.getElementById('fi_preview');
    if(qtd>0){
      box.className = 'note-box';
      box.textContent = `Custo por unidade: ${fmtBRL(valor/qtd)} / ${un}`;
    } else {
      box.className = 'note-box';
      box.textContent = 'Preencha quantidade e valor para ver o custo calculado.';
    }
  };
  ['fi_qtd','fi_valor','fi_unidade'].forEach(id=>document.getElementById(id).addEventListener('input', atualizarPreview));
  document.getElementById('fi_unidade').addEventListener('change', atualizarPreview);
  atualizarPreview();
}

function salvarInsumo(id){
  const nome = txtInput('fi_nome');
  const qtd = numInput('fi_qtd');
  const valor = numInput('fi_valor');
  let ok = true;
  setErro('fi_nome', !nome); if(!nome) ok=false;
  setErro('fi_qtd', qtd<=0); if(qtd<=0) ok=false;
  setErro('fi_valor', valor<=0); if(valor<=0) ok=false;
  if(!ok){ showToast('Verifique os campos destacados.', 'erro'); return; }

  const estoqueQtd = document.getElementById('fi_estoqueQtd').value;
  const estoqueMinimo = document.getElementById('fi_estoqueMinimo').value;
  const estoqueMaximo = document.getElementById('fi_estoqueMaximo').value;
  const dados = {
    nome,
    categoria: txtInput('fi_categoria') || 'Outros',
    fornecedor: txtInput('fi_fornecedor'),
    qtdComprada: qtd,
    unidadeCompra: document.getElementById('fi_unidade').value,
    valorPago: valor,
    dataCompra: document.getElementById('fi_data').value || null,
    observacoes: txtInput('fi_obs'),
    estoqueQtd: estoqueQtd==='' ? null : parseFloat(estoqueQtd),
    estoqueMinimo: estoqueMinimo==='' ? null : parseFloat(estoqueMinimo),
    estoqueMaximo: estoqueMaximo==='' ? null : parseFloat(estoqueMaximo)
  };

  if(id){
    Store.updateInsumo(id, dados);
    showToast('Insumo atualizado.');
  } else {
    Store.addInsumo(dados);
    showToast('Insumo cadastrado.');
  }
  Modal.closeCustom();
  App.rerender();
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
