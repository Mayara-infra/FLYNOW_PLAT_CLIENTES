/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Custos Fixos
   ===================================================================== */
const CATEGORIAS_CUSTO_FIXO = ['Aluguel','Salários','Pró-labore','Energia','Internet','Contabilidade','Sistemas','Telefone','Água','Outros'];

window._buscaCustosFixos = window._buscaCustosFixos || '';

function renderCustosFixos(root){
  window._buscaCustosFixos = '';
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Custos que normalmente não mudam com o volume de vendas — aluguel, salários, internet, entre outros.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormCustoFixo()">+ Novo custo fixo</button></div>
    </div>
    <div class="field" style="max-width:320px;margin-bottom:12px;">
      <input type="text" id="cf_busca" placeholder="🔎 Buscar por categoria ou descrição..." value="${escapeHtml(window._buscaCustosFixos)}" oninput="mudarBuscaCustosFixos(this.value)">
    </div>
    <div class="card" id="cardCustosFixos"></div>
  `;
  renderListaCustosFixos();
}

function mudarBuscaCustosFixos(valor){
  window._buscaCustosFixos = valor || '';
  renderListaCustosFixos();
}

function renderListaCustosFixos(){
  const state = Store.get();
  const card = document.getElementById('cardCustosFixos');
  if(!card) return;
  const total = Calc.totalCustosFixos(state.custosFixos);
  if(state.custosFixos.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">🏢</div><h3>Nenhum custo fixo cadastrado</h3><button class="btn btn-primary" onclick="abrirFormCustoFixo()">+ Novo custo fixo</button></div>`;
    return;
  }
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const infoVencimento = (c)=>{
    if(!c.dataVencimento) return '<span class="small-muted">—</span>';
    const venc = new Date(c.dataVencimento+'T00:00:00');
    const diffDias = Math.round((venc - hoje) / 86400000);
    const perto = diffDias <= 7;
    const atrasado = diffDias < 0;
    const texto = atrasado ? `atrasado há ${Math.abs(diffDias)}d` : (diffDias===0 ? 'vence hoje' : `em ${diffDias}d`);
    return `${fmtData(c.dataVencimento+'T00:00:00')}${perto ? ` <span class="badge ${atrasado?'badge-erro':'badge-alerta'}" title="Lembrete de pagamento">${texto}</span>` : ''}`;
  };
  // Sem um único campo "nome" (a linha é identificada por categoria +
  // descrição) — a busca/ordenação usa os dois campos juntos.
  const custosFiltrados = filtrarOrdenarPorNome(state.custosFixos, window._buscaCustosFixos, c=>`${c.categoria||''} ${c.descricao||''}`);
  if(custosFiltrados.length===0){
    card.innerHTML = `<p class="small-muted">Nenhum custo fixo encontrado para "${escapeHtml(window._buscaCustosFixos)}".</p>`;
    return;
  }
  card.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Categoria</th><th>Descrição</th><th class="num">Valor mensal</th><th>Vencimento</th><th></th></tr></thead>
      <tbody>
        ${custosFiltrados.map(c=>`
          <tr>
            <td data-label="Categoria"><span class="badge badge-neutro">${escapeHtml(c.categoria)}</span></td>
            <td data-label="Descrição">${escapeHtml(c.descricao)||'—'}</td>
            <td data-label="Valor mensal" class="num"><b>${fmtBRL(c.valorMensal)}</b></td>
            <td data-label="Vencimento">${infoVencimento(c)}</td>
            <td data-label="" style="text-align:right;">
              <button class="btn-icon" onclick="abrirFormCustoFixo('${c.id}')">✏️</button>
              <button class="btn-icon" onclick="excluirCustoFixo('${c.id}')">🗑️</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    <div class="kpi-tile highlight" style="margin-top:10px;max-width:320px;"><div class="lbl">Total de custos fixos mensais</div><div class="val">${fmtBRL(total)}</div></div>
  `;
}

function abrirFormCustoFixo(id){
  const item = id ? Store.get().custosFixos.find(c=>c.id===id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} custo fixo</h3>
    <div class="form-grid single">
      <div class="field">
        <label>Categoria</label>
        <input type="text" id="cf_categoria" list="listaCategoriasFixo" value="${item?escapeHtml(item.categoria):'Aluguel'}">
        <datalist id="listaCategoriasFixo">${CATEGORIAS_CUSTO_FIXO.map(c=>`<option value="${c}">`).join('')}</datalist>
      </div>
      <div class="field"><label>Descrição</label><input type="text" id="cf_descricao" value="${item?escapeHtml(item.descricao):''}" placeholder="Opcional"></div>
      <div class="field">
        <label>Valor mensal <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="cf_valor" value="${item?item.valorMensal:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor válido (maior ou igual a zero).</span>
      </div>
      <div class="field">
        <label>Data de vencimento <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="date" id="cf_dataVencimento" value="${item&&item.dataVencimento?item.dataVencimento:''}">
        <span class="help">Você recebe um lembrete quando faltar 7 dias ou menos para esta data (em Análise Gerencial e no Dashboard). Depois de pagar, atualize aqui para o próximo vencimento.</span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarCustoFixo(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarCustoFixo(id){
  const valor = numInput('cf_valor');
  if(valor<0 || document.getElementById('cf_valor').value===''){ setErro('cf_valor', true); showToast('Informe um valor válido.', 'erro'); return; }
  const dataVencimento = document.getElementById('cf_dataVencimento').value || null;
  const dados = { categoria: txtInput('cf_categoria')||'Outros', descricao: txtInput('cf_descricao'), valorMensal: valor, dataVencimento };
  if(id) Store.updateCustoFixo(id, dados); else Store.addCustoFixo(dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Custo fixo salvo.');
}
function excluirCustoFixo(id){
  if(!confirmar('Excluir este custo fixo?')) return;
  Store.removeCustoFixo(id);
  App.rerender();
}
