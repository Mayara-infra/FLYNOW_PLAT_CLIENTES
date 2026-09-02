/* =====================================================================
   FLYNOW GESTÃO — Tela: Saídas (Etapa 2)
   ---------------------------------------------------------------------
   Registro do dinheiro que saiu da empresa — a outra metade da pergunta
   central do Encontro 3 da metodologia FLYNOW ("Controlar").
   ===================================================================== */
window._filtroSaidas = window._filtroSaidas || _mesAnoAtual();

function renderSaidas(root){
  const state = Store.get();
  const { mes, ano } = window._filtroSaidas;
  const doMes = Calc.filtrarPorMes(state.saidas, mes, ano).sort((a,b)=>b.data.localeCompare(a.data));
  const total = Calc.somaLancamentos(doMes);
  const categorias = state.categorias.filter(c=>c.tipo==='saida');

  root.innerHTML = `
    <div class="toolbar-row">
      <div class="field" style="margin:0;min-width:220px;">
        <label>Mês</label>
        <select id="sai_filtroMes" onchange="mudarFiltroSaidas()">
          ${NOMES_MESES.map((n,i)=>`<option value="${i+1}" ${mes===i+1?'selected':''}>${n}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin:0;max-width:120px;">
        <label>Ano</label>
        <input type="number" id="sai_filtroAno" value="${ano}" onchange="mudarFiltroSaidas()">
      </div>
      <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="abrirFormSaida()">+ Nova saída</button>
        <button class="btn btn-secondary" onclick="abrirImportarFluxoCaixa()" title="Importar um relatório de entradas/saídas de outro sistema (PDF, Excel ou CSV)">⬆️ Importar relatório</button>
        <button class="btn btn-secondary" onclick="baixarRelatorioFluxoCaixaDia()" title="Baixar em PDF as entradas e saídas cadastradas hoje">📄 Relatório do dia</button>
        <button class="btn btn-secondary" onclick="baixarRelatorioFluxoCaixaMes(${mes}, ${ano})" title="Baixar em PDF as entradas e saídas de ${NOMES_MESES[mes-1]}/${ano}">📄 Relatório do mês</button>
      </div>
    </div>

    <div class="kpi-tile ${total>0?'warn':''}" style="max-width:320px;margin-bottom:16px;"><div class="lbl">Total de saídas no período</div><div class="val">${fmtBRL(total)}</div></div>

    <div class="card">
      ${categorias.length===0 ? `<div class="note-box info"><span class="icon">ℹ️</span><span>Você ainda não tem categorias de saída cadastradas. <a href="#" onclick="App.navigate('categorias');return false;">Cadastre em Categorias</a> antes (ou cadastre a saída sem categoria e organize depois).</span></div>` : ''}
      ${doMes.length===0 ? `<div class="empty-state"><div class="ic">💸</div><h3>Nenhuma saída neste período</h3><button class="btn btn-primary" onclick="abrirFormSaida()">+ Nova saída</button></div>` : `
      <table class="data-table">
        <thead><tr><th>Data</th><th>Categoria</th><th>Descrição</th><th>Forma de pagamento</th><th class="num">Valor</th><th></th></tr></thead>
        <tbody>
          ${doMes.map(s=>{
            const cat = state.categorias.find(c=>c.id===s.categoriaId);
            return `
            <tr>
              <td data-label="Data">${fmtData(s.data+'T00:00:00')}</td>
              <td data-label="Categoria">${cat?`<span class="badge badge-erro">${escapeHtml(cat.nome)}</span>`:'<span class="small-muted">—</span>'}</td>
              <td data-label="Descrição">${escapeHtml(s.descricao)||'—'}${s.caixinhaLancamentoId?`<div style="margin-top:4px;"><span class="badge badge-info" style="cursor:pointer;" onclick="App.navigate('caixinhas')" title="Esta saída foi gerada por uma retirada de caixinha — ir para 4 Caixinhas">🧰 caixinha</span></div>`:''}${s.fornecedor?`<div class="small-muted" style="font-size:11.5px;">Fornecedor: ${escapeHtml(s.fornecedor)}</div>`:''}${s.criadoPor?`<div class="small-muted" style="font-size:11.5px;">Lançado por: ${escapeHtml(Store.nomeUsuario(s.criadoPor))}</div>`:''}</td>
              <td data-label="Forma de pagamento">${escapeHtml(s.formaPagamento)||'—'}</td>
              <td data-label="Valor" class="num"><b>${fmtBRL(s.valor)}</b></td>
              <td data-label="" style="text-align:right;">
                <button class="btn-icon" onclick="abrirFormSaida('${s.id}')">✏️</button>
                <button class="btn-icon" onclick="excluirSaida('${s.id}')">🗑️</button>
              </td>
            </tr>
          `;}).join('')}
        </tbody>
      </table>`}
    </div>
  `;
}

function mudarFiltroSaidas(){
  const mes = parseInt(document.getElementById('sai_filtroMes').value, 10);
  const ano = parseInt(document.getElementById('sai_filtroAno').value, 10) || new Date().getFullYear();
  window._filtroSaidas = { mes, ano };
  App.rerender();
}

function abrirFormSaida(id){
  const item = id ? Store.getSaida(id) : null;
  const state = Store.get();
  const categorias = state.categorias.filter(c=>c.tipo==='saida');
  const dataPadrao = item ? item.data : new Date().toISOString().substring(0,10);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Nova'} saída</h3>
    <div class="form-grid">
      <div class="field"><label>Data <span class="req">*</span></label><input type="date" id="sai_data" value="${dataPadrao}"></div>
      <div class="field">
        <label>Valor <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="sai_valor" value="${item?item.valor:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor válido (maior ou igual a zero).</span>
      </div>
      <div class="field">
        <label>Categoria</label>
        <select id="sai_categoria">
          <option value="">Sem categoria</option>
          ${categorias.map(c=>`<option value="${c.id}" ${item&&item.categoriaId===c.id?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Forma de pagamento</label>
        <select id="sai_formaPagamento">
          <option value="">Não informado</option>
          ${FORMAS_PAGAMENTO.map(f=>`<option value="${f}" ${item&&item.formaPagamento===f?'selected':''}>${f}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>Fornecedor <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label><input type="text" id="sai_fornecedor" value="${item?escapeHtml(item.fornecedor):''}"></div>
      <div class="field"><label>Descrição</label><input type="text" id="sai_descricao" value="${item?escapeHtml(item.descricao):''}" placeholder="Opcional"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarSaida(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarSaida(id){
  const data = document.getElementById('sai_data').value;
  const valor = numInput('sai_valor');
  const dataInvalida = !data;
  const valorInvalido = valor<0 || document.getElementById('sai_valor').value==='';
  setErro('sai_data', dataInvalida);
  setErro('sai_valor', valorInvalido);
  if(dataInvalida || valorInvalido){ showToast('Verifique os campos destacados.', 'erro'); return; }
  const dados = {
    data, valor,
    categoriaId: document.getElementById('sai_categoria').value || null,
    formaPagamento: document.getElementById('sai_formaPagamento').value,
    fornecedor: txtInput('sai_fornecedor'),
    descricao: txtInput('sai_descricao')
  };
  if(id) Store.updateSaida(id, dados); else Store.addSaida(dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Saída salva.');
}
function excluirSaida(id){
  if(!confirmar('Excluir esta saída?')) return;
  Store.removeSaida(id);
  App.rerender();
}
