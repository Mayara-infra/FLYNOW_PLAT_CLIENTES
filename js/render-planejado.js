/* =====================================================================
   FLYNOW GESTÃO — Tela: Planejado x Realizado (Etapa 2)
   ---------------------------------------------------------------------
   Compara, por categoria, o valor estimado (planejado) com o valor real
   somado das entradas/saídas do mês. Segue o item 20 do Documento 03:
   a análise deve ajudar a entender POR QUE o realizado ficou diferente
   do planejado — não apenas apontar a diferença.
   ===================================================================== */
window._filtroPlanejado = window._filtroPlanejado || _mesAnoAtual();

function renderPlanejadoXRealizado(root){
  const state = Store.get();
  const { mes, ano } = window._filtroPlanejado;
  const linhas = Calc.planejadoXRealizado(state, mes, ano);
  const temCategorias = state.categorias.length>0;

  root.innerHTML = `
    <div class="toolbar-row">
      <div class="field" style="margin:0;min-width:220px;">
        <label>Mês</label>
        <select id="pxr_filtroMes" onchange="mudarFiltroPlanejado()">
          ${NOMES_MESES.map((n,i)=>`<option value="${i+1}" ${mes===i+1?'selected':''}>${n}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin:0;max-width:120px;">
        <label>Ano</label>
        <input type="number" id="pxr_filtroAno" value="${ano}" onchange="mudarFiltroPlanejado()">
      </div>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormPlanejado()">+ Definir valor planejado</button></div>
    </div>

    ${!temCategorias ? `<div class="note-box info"><span class="icon">ℹ️</span><span>Cadastre categorias em <a href="#" onclick="App.navigate('categorias');return false;">Categorias</a> antes de definir valores planejados.</span></div>` : ''}

    <div class="card">
      ${linhas.length===0 ? `<div class="empty-state"><div class="ic">📊</div><h3>Nada planejado ou lançado neste período</h3><p class="small-muted">Defina um valor planejado por categoria, ou cadastre entradas/saídas neste mês, para ver a comparação aqui.</p></div>` : `
      <table class="data-table">
        <thead><tr><th>Categoria</th><th>Tipo</th><th class="num">Planejado</th><th class="num">Realizado</th><th class="num">Diferença</th><th></th></tr></thead>
        <tbody>
          ${linhas.map(l=>`
            <tr>
              <td data-label="Categoria"><b>${escapeHtml(l.categoria.nome)}</b></td>
              <td data-label="Tipo"><span class="badge ${l.categoria.tipo==='entrada'?'badge-verde':'badge-erro'}">${l.categoria.tipo==='entrada'?'Entrada':'Saída'}</span></td>
              <td data-label="Planejado" class="num">${l.estimado!=null ? fmtBRL(l.estimado) : '<span class="small-muted">não definido</span>'}</td>
              <td data-label="Realizado" class="num"><b>${fmtBRL(l.realizado)}</b></td>
              <td data-label="Diferença" class="num">${l.diferenca!=null ? `<span style="color:${_corDiferenca(l)};font-weight:700;">${l.diferenca>=0?'+':''}${fmtBRL(l.diferenca)}${l.diferencaPct!=null?` (${l.diferencaPct>=0?'+':''}${fmtPct(l.diferencaPct)})`:''}</span>` : '—'}</td>
              <td data-label="" style="text-align:right;"><button class="btn-icon" onclick="abrirFormPlanejado('${l.categoria.id}')">✏️</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>`}
    </div>

    ${linhas.some(l=>l.diferenca!=null) ? `
    <div class="card">
      <div class="card-header"><h2>Leitura dos desvios</h2></div>
      ${linhas.filter(l=>l.diferenca!=null && Math.abs(l.diferencaPct)>=15).map(l=>`
        <div class="sentence-box">${_fraseDesvio(l)}</div>
      `).join('') || `<p class="small-muted">Nenhuma categoria com desvio relevante (acima de 15%) neste período.</p>`}
    </div>` : ''}
  `;
}

function _corDiferenca(l){
  // Para entradas, realizado maior que planejado é bom (verde); para saídas, é o contrário.
  const positivo = l.categoria.tipo==='entrada' ? l.diferenca>=0 : l.diferenca<=0;
  return positivo ? 'var(--ok)' : 'var(--erro)';
}
function _fraseDesvio(l){
  const dir = l.diferenca>=0 ? 'acima' : 'abaixo';
  const base = `"${l.categoria.nome}" ficou ${fmtPct(Math.abs(l.diferencaPct))} ${dir} do planejado neste mês (${fmtBRL(l.realizado)} realizado vs. ${fmtBRL(l.estimado)} planejado).`;
  return base + (l.categoria.tipo==='saida' && l.diferenca>0
    ? ' Vale entender o que causou esse aumento antes de ajustar o planejamento do próximo mês.'
    : (l.categoria.tipo==='entrada' && l.diferenca<0 ? ' Vale entender o que impactou esse resultado abaixo do esperado.' : ''));
}

function mudarFiltroPlanejado(){
  const mes = parseInt(document.getElementById('pxr_filtroMes').value, 10);
  const ano = parseInt(document.getElementById('pxr_filtroAno').value, 10) || new Date().getFullYear();
  window._filtroPlanejado = { mes, ano };
  App.rerender();
}

function abrirFormPlanejado(categoriaId){
  const state = Store.get();
  const { mes, ano } = window._filtroPlanejado;
  const atual = categoriaId ? Store.getPlanejado(categoriaId, mes, ano) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Definir valor planejado — ${NOMES_MESES[mes-1]}/${ano}</h3>
    <div class="form-grid single">
      <div class="field">
        <label>Categoria</label>
        <select id="pxr_categoria" ${categoriaId?'disabled':''}>
          ${state.categorias.filter(c=>!c.transferencia).map(c=>`<option value="${c.id}" ${categoriaId===c.id?'selected':''}>${escapeHtml(c.nome)} (${c.tipo==='entrada'?'entrada':'saída'})</option>`).join('')}
        </select>
        <!-- Ajuste 19, ponto 2 — "Transferência entre contas" não aparece
             aqui: planejar uma transferência não faz sentido, já que ela
             nunca conta como faturamento nem despesa. -->

      </div>
      <div class="field">
        <label>Valor planejado <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pxr_valor" value="${atual?atual.valorEstimado:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor válido (maior ou igual a zero).</span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarPlanejado()">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarPlanejado(){
  const categoriaId = document.getElementById('pxr_categoria').value;
  const valor = numInput('pxr_valor');
  const valorInvalido = valor<0 || document.getElementById('pxr_valor').value==='';
  setErro('pxr_valor', valorInvalido);
  if(!categoriaId || valorInvalido){ showToast('Verifique os campos destacados.', 'erro'); return; }
  const { mes, ano } = window._filtroPlanejado;
  Store.definirPlanejado(categoriaId, mes, ano, valor);
  Modal.closeCustom();
  App.rerender();
  showToast('Valor planejado salvo.');
}
