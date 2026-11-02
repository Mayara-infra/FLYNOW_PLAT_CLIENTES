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

  // Pedido da usuária: um resumo no topo com o total de Entrada e Saída,
  // planejado x realizado, pra não precisar somar linha por linha na
  // tabela de baixo. "estimado" vem null quando a categoria não tem
  // nenhum valor planejado/previsto definido — tratamos como 0 na soma
  // (categoria sem planejamento simplesmente não entra no total
  // planejado, mas continua contando no realizado).
  const linhasEntrada = linhas.filter(l=>l.categoria.tipo==='entrada');
  const linhasSaida = linhas.filter(l=>l.categoria.tipo==='saida');
  const totalEntradaPlanejado = linhasEntrada.reduce((s,l)=>s+(l.estimado!=null?l.estimado:0), 0);
  const totalEntradaRealizado = linhasEntrada.reduce((s,l)=>s+l.realizado, 0);
  const totalSaidaPlanejado = linhasSaida.reduce((s,l)=>s+(l.estimado!=null?l.estimado:0), 0);
  const totalSaidaRealizado = linhasSaida.reduce((s,l)=>s+l.realizado, 0);

  root.innerHTML = `
    <div class="card">
      <div class="card-header"><h2>Resumo do período</h2><p>Total de entradas e saídas, planejado x realizado, somando todas as categorias de ${NOMES_MESES[mes-1]}/${ano}.</p></div>
      <div class="kpi-grid">
        <div class="kpi-tile highlight"><div class="lbl">Entradas planejadas</div><div class="val">${fmtBRL(totalEntradaPlanejado)}</div></div>
        <div class="kpi-tile"><div class="lbl">Entradas realizadas</div><div class="val">${fmtBRL(totalEntradaRealizado)}</div><div class="sub">${totalEntradaRealizado>=totalEntradaPlanejado?'dentro ou acima do planejado':`${fmtBRL(totalEntradaPlanejado-totalEntradaRealizado)} abaixo do planejado`}</div></div>
        <div class="kpi-tile ${totalSaidaRealizado>totalSaidaPlanejado?'warn':''}"><div class="lbl">Saídas planejadas</div><div class="val">${fmtBRL(totalSaidaPlanejado)}</div></div>
        <div class="kpi-tile ${totalSaidaRealizado>totalSaidaPlanejado?'warn':''}"><div class="lbl">Saídas realizadas</div><div class="val">${fmtBRL(totalSaidaRealizado)}</div><div class="sub">${totalSaidaRealizado>totalSaidaPlanejado?`${fmtBRL(totalSaidaRealizado-totalSaidaPlanejado)} acima do planejado`:'dentro do planejado'}</div></div>
      </div>
    </div>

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
      ${linhas.length===0 ? `<div class="empty-state"><div class="ic">📊</div><h3>Nenhuma categoria cadastrada</h3><p class="small-muted">Cadastre categorias em <a href="#" onclick="App.navigate('categorias');return false;">Categorias</a> para começar a comparar planejado e realizado.</p></div>` : `
      <table class="data-table">
        <thead><tr><th>Categoria</th><th>Tipo</th><th>Fixo/Variável</th><th class="num">Planejado</th><th class="num">Realizado</th><th class="num">Diferença</th><th></th></tr></thead>
        <tbody>
          ${linhas.map(l=>`
            <tr>
              <td data-label="Categoria"><b>${escapeHtml(l.categoria.nome)}</b></td>
              <td data-label="Tipo"><span class="badge ${l.categoria.tipo==='entrada'?'badge-verde':'badge-erro'}">${l.categoria.tipo==='entrada'?'Entrada':'Saída'}</span></td>
              <td data-label="Fixo/Variável">${_pxrGrupoHtml(l.categoria)}</td>
              <td data-label="Planejado" class="num">${l.estimado!=null ? `${fmtBRL(l.estimado)}${(l.previstoCartao>0||l.previstoCustoFixo>0)?`<div class="small-muted" style="font-size:11px;font-weight:400;">${l.estimadoManual?`${fmtBRL(l.estimadoManual)} manual + `:''}${[l.previstoCustoFixo>0?`${fmtBRL(l.previstoCustoFixo)} de custo fixo`:null, l.previstoCartao>0?`${fmtBRL(l.previstoCartao)} de cartão`:null].filter(Boolean).join(' + ')}</div>`:''}${(l.estimadoManual!=null && l.previstoCustoFixo>0)?`<div class="small-muted" style="font-size:11px;color:var(--erro);" title="Esta categoria tem um valor manual definido aqui E um Custo Fixo vinculado — os dois são somados. Se o valor manual já era o mesmo custo fixo digitado à mão, edite/apague o valor manual pra não contar em dobro.">⚠️ confira se não é contagem em dobro</div>`:''}` : '<span class="small-muted">não definido</span>'}</td>
              <td data-label="Realizado" class="num"><b>${fmtBRL(l.realizado)}</b></td>
              <td data-label="Diferença" class="num">${l.diferenca!=null ? `<span style="color:${_corDiferenca(l)};font-weight:700;">${l.diferenca>=0?'+':''}${fmtBRL(l.diferenca)}${l.diferencaPct!=null?` (${l.diferencaPct>=0?'+':''}${fmtPct(l.diferencaPct)})`:''}</span>` : '—'}</td>
              <td data-label="" style="text-align:right;"><button class="btn-icon" title="Editar valor planejado" onclick="abrirFormPlanejado('${l.categoria.id}')">✏️</button></td>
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

    ${renderCardComprasCartaoHtml(state, mes, ano)}
  `;
}

/**
 * Pedido da usuária — "Compras no cartão": registra uma compra parcelada
 * feita num cartão de crédito (item, fornecedor, valor total, quantas
 * parcelas, dia de pagamento) e o valor de cada parcela já entra como
 * PREVISÃO na categoria escolhida, no mês certo, na tabela acima (ver
 * Calc.planejadoXRealizado + Calc.parcelasCompraCartao). Nunca gera uma
 * Saída sozinha — isso continua sendo lançado manualmente quando a
 * fatura do cartão é paga de verdade.
 */
function renderCardComprasCartaoHtml(state, mes, ano){
  // Fase 4, parte 90 — arquivada some da lista ativa (mesmo padrão de
  // Produtos/Orçamentos, ver renderListaFichas/renderListaOrcamentos) —
  // tem seção própria, recolhida por padrão, logo abaixo.
  const compras = (state.comprasCartao || []).filter(c=>!c.arquivado);
  const todasCompras = state.comprasCartao || [];
  return `
    <div class="card" id="cardComprasCartao">
      <div class="card-header">
        <h2>Compras no cartão de crédito</h2>
        <p>Uma compra parcelada aqui já divide o valor mês a mês e soma automaticamente no "Planejado" da categoria escolhida, no mês de cada parcela — nunca lança uma Saída sozinha; isso você continua fazendo manualmente ao pagar a fatura.</p>
        <div class="actions"><button class="btn btn-secondary btn-sm" onclick="abrirFormCompraCartao()">+ Nova compra no cartão</button></div>
      </div>
      ${state.cartoes.length===0 ? `<div class="note-box info"><span class="icon">ℹ️</span><span>Cadastre pelo menos um cartão em <a href="#" onclick="App.navigate('cartoes');return false;">Cartões</a> antes de lançar uma compra.</span></div>` : ''}
      ${todasCompras.length===0 ? `<p class="small-muted">Nenhuma compra no cartão cadastrada.</p>` : (compras.length===0 ? `<p class="small-muted">Nenhuma compra ativa no momento.</p>` : `
      <div style="overflow-x:auto;">
      <table class="data-table">
        <thead><tr><th>Cartão</th><th>Item</th><th>Fornecedor</th><th>Categoria</th><th class="num">Valor total</th><th>Parcelas</th><th>Pagas</th><th class="num">Parcela em ${NOMES_MESES[mes-1]}/${ano}</th><th></th></tr></thead>
        <tbody>
          ${[...compras].sort((a,b)=>b.dataCompra.localeCompare(a.dataCompra)).map(c=>{
            const cartao = c.cartaoId ? state.cartoes.find(ct=>ct.id===c.cartaoId) : null;
            const categoria = c.categoriaId ? state.categorias.find(cat=>cat.id===c.categoriaId) : null;
            const todasParcelas = Calc.parcelasCompraCartao(c);
            const parcelaDoMes = todasParcelas.find(p=>p.mes===mes && p.ano===ano);
            const progresso = Calc.parcelasPagasCompraCartao(c);
            return `
            <tr>
              <td data-label="Cartão">${cartao?escapeHtml(cartao.nome):'<span class="small-muted">—</span>'}</td>
              <td data-label="Item">${escapeHtml(c.item)}</td>
              <td data-label="Fornecedor">${escapeHtml(c.fornecedor)||'<span class="small-muted">—</span>'}</td>
              <td data-label="Categoria">${categoria?escapeHtml(categoria.nome):'<span class="small-muted" title="Sem categoria, não aparece no comparativo acima">não definida</span>'}</td>
              <td data-label="Valor total" class="num">${fmtBRL(c.valorTotal)}</td>
              <td data-label="Parcelas">${c.parcelas}x de ${fmtBRL(c.valorTotal/c.parcelas)} <button class="btn-icon" title="Ver todas as parcelas" onclick="verParcelasCompraCartao('${c.id}')">👁️</button></td>
              <td data-label="Pagas">${_progressoParcelasCartaoHtml(progresso)}</td>
              <td data-label="Parcela em ${NOMES_MESES[mes-1]}/${ano}" class="num">${parcelaDoMes ? `<b>${fmtBRL(parcelaDoMes.valor)}</b>` : '<span class="small-muted">—</span>'}</td>
              <td data-label="" style="text-align:right;white-space:nowrap;">
                ${progresso.finalizado ? `<button class="btn-icon" title="Arquivar (já finalizada)" onclick="arquivarCompraCartao('${c.id}')">📦</button>` : ''}
                <button class="btn-icon" onclick="abrirFormCompraCartao('${c.id}')">✏️</button>
                <button class="btn-icon" onclick="excluirCompraCartao('${c.id}')">🗑️</button>
              </td>
            </tr>
          `;}).join('')}
        </tbody>
      </table>
      </div>`)}
    </div>
    ${renderCardComprasCartaoArquivadasHtml(state)}
  `;
}

/**
 * Fase 4, parte 89 — pedido da usuária: "quero uma coluna de quantas
 * parcelas eu já paguei, tipo 2/5, 5/12, e tambem me avisar quando for a
 * ultima parcela colocar um emogi comemorando que ja esta acabando".
 * Mostra "X/Y" (quantas parcelas já venceram até hoje, do total) e, quando
 * só falta 1 parcela pra terminar, acrescenta um 🎉.
 *
 * Fase 4, parte 90 — pedido da usuária: "colocar um sinal de finalizado"
 * quando TODAS as parcelas já venceram — mostra um selo "✅ Finalizado"
 * em vez do 🎉 (nesse ponto já não "está acabando", já acabou) — ver
 * Calc.parcelasPagasCompraCartao.
 */
function _progressoParcelasCartaoHtml(progresso){
  const { pagas, total, faltamUltima, finalizado } = progresso;
  const texto = `${pagas}/${total}`;
  if(finalizado) return `${texto} <span class="badge badge-verde" title="Todas as parcelas já venceram — pode arquivar.">✅ Finalizado</span>`;
  if(faltamUltima) return `${texto} <span title="Só falta a última parcela!">🎉</span>`;
  return texto;
}

/**
 * Fase 4, parte 90 — pedido da usuária: "a opção de arquivar depois de
 * finalizado". Seção separada (card próprio, recolhida por padrão), só
 * com as compras já finalizadas que foram arquivadas — mesmo padrão já
 * usado em Produtos (renderListaFichasArquivadas) e Orçamentos
 * (renderListaOrcamentosArquivados). Fica escondida por completo quando
 * não há nenhuma compra arquivada.
 */
function _comprasCartaoArquivadasColapsada(){
  try{ return localStorage.getItem('flynow_compras_cartao_arquivadas_colapsada') !== '0'; }
  catch(e){ return true; }
}
function toggleComprasCartaoArquivadasColapsada(){
  const novoColapsada = !_comprasCartaoArquivadasColapsada();
  try{ localStorage.setItem('flynow_compras_cartao_arquivadas_colapsada', novoColapsada ? '1' : '0'); }
  catch(e){ /* ignora */ }
  App.rerender();
}
function renderCardComprasCartaoArquivadasHtml(state){
  const arquivadas = (state.comprasCartao||[]).filter(c=>c.arquivado).sort((a,b)=>b.dataCompra.localeCompare(a.dataCompra));
  if(arquivadas.length===0) return '';
  const colapsada = _comprasCartaoArquivadasColapsada();
  return `
    <div class="card" id="cardComprasCartaoArquivadas" style="margin-top:14px;">
      <div class="card-header card-header-colapsavel" onclick="toggleComprasCartaoArquivadasColapsada()">
        <div>
          <h2>Compras no cartão arquivadas <span class="badge badge-neutro">${arquivadas.length}</span> <span class="card-header-chevron">${colapsada ? '▸' : '▾'}</span></h2>
          <p>Compras já finalizadas e tiradas da lista principal — nada foi apagado. Desarquive a qualquer momento.</p>
        </div>
      </div>
      ${colapsada ? '' : `
      <div style="overflow-x:auto;">
      <table class="data-table">
        <thead><tr><th>Item</th><th>Fornecedor</th><th class="num">Valor total</th><th>Parcelas</th><th></th></tr></thead>
        <tbody>
          ${arquivadas.map(c=>`
            <tr>
              <td data-label="Item">${escapeHtml(c.item)}</td>
              <td data-label="Fornecedor">${escapeHtml(c.fornecedor)||'<span class="small-muted">—</span>'}</td>
              <td data-label="Valor total" class="num">${fmtBRL(c.valorTotal)}</td>
              <td data-label="Parcelas">${c.parcelas}x de ${fmtBRL(c.valorTotal/c.parcelas)} <span class="badge badge-verde" title="Todas as parcelas já venceram">✅ Finalizado</span></td>
              <td data-label="" style="text-align:right;white-space:nowrap;">
                <button class="btn btn-secondary btn-sm" onclick="desarquivarCompraCartao('${c.id}')">📤 Desarquivar</button>
                <button class="btn-icon" title="Excluir" onclick="excluirCompraCartao('${c.id}')">🗑️</button>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      </div>
      `}
    </div>
  `;
}

/**
 * Pedido da usuária: mostrar, em cada linha, se a categoria é um custo
 * Fixo ou Variável — mesma classificação já cadastrada em Categorias
 * (`categoria.grupo`, ver render-categorias.js/GRUPOS_CUSTO), nunca uma
 * segunda classificação duplicada aqui. Só existe pra categorias de
 * SAÍDA (Fixo/Variável é um conceito de despesa, não de faturamento) —
 * uma categoria de entrada mostra "não se aplica", igual já acontece na
 * tela de Categorias.
 */
function _pxrGrupoHtml(categoria){
  if(categoria.tipo!=='saida') return '<span class="small-muted">não se aplica</span>';
  if(!categoria.grupo) return '<span class="small-muted">não classificado</span>';
  return `<span class="badge badge-neutro">${GRUPOS_CUSTO[categoria.grupo]||categoria.grupo}</span>`;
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
        <select id="pxr_categoria" ${categoriaId?'disabled':''} onchange="_pxrAtualizarNotaAutomatico()">
          ${state.categorias.filter(c=>!c.transferencia).map(c=>`<option value="${c.id}" ${categoriaId===c.id?'selected':''}>${escapeHtml(c.nome)} (${c.tipo==='entrada'?'entrada':'saída'})</option>`).join('')}
        </select>
        <!-- Ajuste 19, ponto 2 — "Transferência entre contas" não aparece
             aqui: planejar uma transferência não faz sentido, já que ela
             nunca conta como faturamento nem despesa. -->

      </div>
      <div class="field">
        <label>Valor planejado (manual) <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pxr_valor" value="${atual?atual.valorEstimado:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor válido (maior ou igual a zero).</span>
        <span class="campo-ajuda" id="pxr_notaAutomatico_wrap" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip" id="pxr_notaAutomatico"></span></span>
      </div>
    </div>
    <div class="modal-actions">
      ${atual ? `<button class="btn btn-secondary" onclick="removerPlanejadoManual('${categoriaId}')" title="Volta a usar só o que já vem automático de Custo Fixo/compras no cartão pra esta categoria, sem nenhum valor manual somado em cima">Remover valor manual</button>` : ''}
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarPlanejado()">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
  _pxrAtualizarNotaAutomatico();
}

/**
 * Fase 4, parte 81 — pedido da Mayara: "como retirar esse erro [aviso de
 * contagem em dobro] e tirar o duplicado?", depois de ver categorias onde
 * o valor manual era o MESMO número já cadastrado em Custo Fixo (os dois
 * somados, dobrando o planejado). Remove o registro manual inteiro (ver
 * Store.removerPlanejado) — diferente de só editar pra 0, que deixava o
 * aviso preso pra sempre (um valor "0 definido" ainda contava como manual
 * presente). Sem valor manual nenhum, o planejado da categoria passa a
 * usar só o automático (Custo Fixo/cartão, se houver).
 */
function removerPlanejadoManual(categoriaId){
  if(!confirmar('Remover o valor manual desta categoria neste mês? O planejado passa a usar só o que já vem automático de Custo Fixo/compras no cartão (se houver) — sem duplicar nada.')) return;
  const { mes, ano } = window._filtroPlanejado;
  Store.removerPlanejado(categoriaId, mes, ano);
  Modal.closeCustom();
  App.rerender();
  showToast('Valor manual removido.');
}

/**
 * Fase 4/parte 42 — mostra, dentro do formulário de "Definir valor
 * planejado", quanto já vem automaticamente de Custo Fixo/Compras no
 * cartão pra categoria escolhida, pra deixar claro que o valor manual
 * digitado aqui SOMA em cima disso (evita duplicar o mesmo número que já
 * foi cadastrado em Custos Fixos).
 */
function _pxrAtualizarNotaAutomatico(){
  const state = Store.get();
  const { mes, ano } = window._filtroPlanejado;
  const categoriaEl = document.getElementById('pxr_categoria');
  const nota = document.getElementById('pxr_notaAutomatico');
  // Parte 45.1 — desde que o texto de ajuda virou um ícone "?" (ver
  // css/styles.css, .campo-ajuda), este aviso específico (só existe quando
  // já tem valor previsto de Custo Fixo/cartão pra categoria escolhida)
  // precisa também esconder o próprio ícone quando não há nada a avisar —
  // senão sobraria um "?" sem nenhum texto dentro, ao passar o mouse.
  const wrap = document.getElementById('pxr_notaAutomatico_wrap');
  if(!categoriaEl || !nota) return;
  const categoriaId = categoriaEl.value;
  const previstoCartao = Calc.parcelasCartaoNoMes(state.comprasCartao, mes, ano)
    .filter(({compra})=>compra.categoriaId===categoriaId)
    .reduce((s,{parcela})=>s+(Number(parcela.valor)||0), 0);
  const previstoCustoFixo = Calc.custosFixosPorCategoria(state.custosFixos, categoriaId);
  const partes = [];
  if(previstoCustoFixo>0) partes.push(`${fmtBRL(previstoCustoFixo)} de Custo Fixo`);
  if(previstoCartao>0) partes.push(`${fmtBRL(previstoCartao)} de cartão`);
  nota.textContent = partes.length
    ? `Este valor é somado automaticamente a ${partes.join(' + ')} já vinculado(s) a esta categoria — deixe em 0 se o planejado dela já vem só disso.`
    : '';
  if(wrap) wrap.style.display = partes.length ? '' : 'none';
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

/* =====================================================================
   COMPRAS NO CARTÃO DE CRÉDITO (pedido da usuária, ver sql/023)
   ===================================================================== */
function abrirFormCompraCartao(id){
  const state = Store.get();
  const item = id ? Store.getCompraCartao(id) : null;
  const categoriasSaida = state.categorias.filter(c=>c.tipo==='saida' && !c.transferencia);
  const dataPadrao = item ? item.dataCompra : new Date().toISOString().substring(0,10);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Nova'} compra no cartão</h3>
    <div class="form-grid">
      <div class="field">
        <label>Cartão <span class="req">*</span></label>
        <select id="cc_cartaoId">
          <option value="">Selecione...</option>
          ${state.cartoes.map(c=>`<option value="${c.id}" ${item&&item.cartaoId===c.id?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label>Categoria (saída) <span class="req">*</span></label>
        <select id="cc_categoriaId">
          <option value="">Selecione...</option>
          ${categoriasSaida.map(c=>`<option value="${c.id}" ${item&&item.categoriaId===c.id?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>Item <span class="req">*</span></label><input type="text" id="cc_item" value="${item?escapeHtml(item.item):''}" placeholder="Ex: Notebook novo"></div>
      <div class="field"><label>Fornecedor</label><input type="text" id="cc_fornecedor" value="${item?escapeHtml(item.fornecedor):''}" placeholder="Opcional"></div>
      <div class="field">
        <label>Valor total <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="cc_valorTotal" value="${item?item.valorTotal:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor válido (maior que zero).</span>
      </div>
      <div class="field">
        <label>Quantas vezes (parcelas) <span class="req">*</span></label>
        <input type="number" min="1" step="1" id="cc_parcelas" value="${item?item.parcelas:'1'}">
      </div>
      <div class="field">
        <label>Dia de pagamento <span class="req">*</span></label>
        <input type="number" min="1" max="31" step="1" id="cc_diaPagamento" value="${item?item.diaPagamento:''}" placeholder="Ex: 10">
        <span class="small-muted" style="font-size:11.5px;">Dia do mês em que a fatura costuma vencer.</span>
      </div>
      <div class="field"><label>Data da compra <span class="req">*</span></label><input type="date" id="cc_dataCompra" value="${dataPadrao}"></div>
    </div>
    <p class="small-muted" style="margin-top:2px;">O valor total é dividido igualmente pelas parcelas (o arredondamento, se houver, fica na última). A 1ª parcela cai no mês da compra se o dia de pagamento ainda não tiver passado; senão, no mês seguinte.</p>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarCompraCartao(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarCompraCartao(id){
  const cartaoId = document.getElementById('cc_cartaoId').value || null;
  const categoriaId = document.getElementById('cc_categoriaId').value || null;
  const item = txtInput('cc_item');
  const valorTotal = numInput('cc_valorTotal');
  const parcelas = parseInt(document.getElementById('cc_parcelas').value, 10) || 0;
  const diaPagamento = parseInt(document.getElementById('cc_diaPagamento').value, 10) || 0;
  const dataCompra = document.getElementById('cc_dataCompra').value;

  const cartaoInvalido = !cartaoId;
  const categoriaInvalida = !categoriaId;
  const itemInvalido = !item;
  const valorInvalido = !(valorTotal>0);
  const parcelasInvalidas = !(parcelas>=1);
  const diaInvalido = !(diaPagamento>=1 && diaPagamento<=31);
  const dataInvalida = !dataCompra;
  setErro('cc_cartaoId', cartaoInvalido);
  setErro('cc_categoriaId', categoriaInvalida);
  setErro('cc_item', itemInvalido);
  setErro('cc_valorTotal', valorInvalido);
  setErro('cc_parcelas', parcelasInvalidas);
  setErro('cc_diaPagamento', diaInvalido);
  setErro('cc_dataCompra', dataInvalida);
  if(cartaoInvalido || categoriaInvalida || itemInvalido || valorInvalido || parcelasInvalidas || diaInvalido || dataInvalida){
    showToast('Verifique os campos destacados.', 'erro');
    return;
  }
  const dados = { cartaoId, categoriaId, item, fornecedor: txtInput('cc_fornecedor'), valorTotal, parcelas, diaPagamento, dataCompra };
  if(id) Store.updateCompraCartao(id, dados); else Store.addCompraCartao(dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Compra no cartão salva.');
}
function excluirCompraCartao(id){
  if(!confirmar('Excluir esta compra no cartão? As parcelas previstas dela somem do Planejado — isso não mexe em nenhuma Saída já lançada.')) return;
  Store.removeCompraCartao(id);
  App.rerender();
}
/**
 * Fase 4, parte 90 — pedido da usuária: "a opção de arquivar depois de
 * finalizado". Store.arquivarCompraCartao já bloqueia (com mensagem
 * clara) se a compra ainda não terminou de parcelar — aqui só confirma e
 * mostra o retorno.
 */
function arquivarCompraCartao(id){
  const compra = Store.getCompraCartao(id);
  if(!compra) return;
  if(!confirmar(`Arquivar "${compra.item}"? Ela some da lista principal de Compras no cartão, mas continua existindo inteira — pode desarquivar a qualquer momento.`)) return;
  const r = Store.arquivarCompraCartao(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Compra no cartão arquivada.');
  App.rerender();
}
function desarquivarCompraCartao(id){
  const compra = Store.getCompraCartao(id);
  if(!compra) return;
  const r = Store.desarquivarCompraCartao(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  showToast('Compra no cartão desarquivada — já aparece de novo na lista.');
  App.rerender();
}
function verParcelasCompraCartao(id){
  const state = Store.get();
  const compra = Store.getCompraCartao(id);
  if(!compra) return;
  const cartao = compra.cartaoId ? state.cartoes.find(c=>c.id===compra.cartaoId) : null;
  const parcelas = Calc.parcelasCompraCartao(compra);
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Parcelas — ${escapeHtml(compra.item)}</h3>
    <p class="small-muted">${cartao?escapeHtml(cartao.nome):'Sem cartão'} · ${fmtBRL(compra.valorTotal)} em ${compra.parcelas}x</p>
    <table class="data-table">
      <thead><tr><th>Parcela</th><th>Mês previsto</th><th class="num">Valor</th></tr></thead>
      <tbody>
        ${parcelas.map(p=>`
          <tr>
            <td data-label="Parcela">${p.numero}/${compra.parcelas}</td>
            <td data-label="Mês previsto">${NOMES_MESES[p.mes-1]}/${p.ano}</td>
            <td data-label="Valor" class="num">${fmtBRL(p.valor)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    <p class="small-muted" style="margin-top:10px;">Só previsão — nenhuma dessas parcelas vira Saída sozinha. Para editar valores/datas, edite a compra inteira (ela recalcula esta lista automaticamente).</p>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Fechar</button>
    </div>
  `;
  Modal.openCustom(html);
}
