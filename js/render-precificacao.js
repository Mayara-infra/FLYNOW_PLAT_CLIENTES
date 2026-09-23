/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Precificação
   ---------------------------------------------------------------------
   Ajuste de metodologia (ver sql/020 e a metodologia oficial FLYNOW — "O
   que forma um preço?" / "Precificação de Serviços/Produtos"): o custo
   fixo rateado passou a entrar automaticamente no cálculo do preço
   sugerido (antes era só uma indicação separada, provisória), agora
   editável por produto/serviço; ganhou um campo de Posicionamento (%,
   livre) que ajusta o preço já com margem; e uma seção de Análise de
   mercado (preço mínimo/máximo da concorrência), só para referência —
   nunca entra na fórmula. Serviços ganharam sua própria precificação
   (antes não existia nenhum cálculo de custo para eles), reaproveitando
   a mesma tela — roteada com o prefixo "srv-" no id.
   ===================================================================== */
/** Ajuste — pedido da usuária: busca + ordem alfabética nas duas listas
 * desta tela (produtos e serviços), mesmo padrão de render-fichas.js/
 * render-insumos.js (busca ignora acentos, ordena pt-BR). Cada lista
 * mantém seu próprio texto de busca, e só a área da tabela é repintada a
 * cada tecla — o input de busca (fora do container repintado) nunca
 * perde o foco. */
window._buscaPrecifProdutos = window._buscaPrecifProdutos || '';
window._buscaPrecifServicos = window._buscaPrecifServicos || '';

function renderPrecificacao(root){
  const state = Store.get();
  window._buscaPrecifProdutos = '';
  window._buscaPrecifServicos = '';

  if(state.fichas.length===0 && state.servicos.length===0){
    root.innerHTML = `<div class="card"><div class="empty-state"><div class="ic">💰</div><h3>Nenhum produto ou serviço cadastrado</h3><p class="small-muted">Crie uma ficha técnica ou um serviço para ver a precificação sugerida.</p><button class="btn btn-primary" onclick="App.navigate('fichas')">Ir para Fichas Técnicas</button></div></div>`;
    return;
  }

  root.innerHTML = `
    ${state.fichas.length===0 ? '' : `
    <div class="card">
      <div class="card-header"><h2>Precificação por produto</h2><p>Clique em um produto para ver o detalhamento completo.</p></div>
      <div class="field" style="max-width:320px;margin-bottom:12px;">
        <input type="text" id="pp_busca" placeholder="🔎 Buscar produto pelo nome..." value="${escapeHtml(window._buscaPrecifProdutos)}" oninput="mudarBuscaPrecifProdutos(this.value)">
      </div>
      <div id="areaPrecifProdutos"></div>
    </div>`}
    ${state.servicos.length===0 ? '' : `
    <div class="card" style="margin-top:16px;">
      <div class="card-header"><h2>Precificação por serviço</h2><p>Clique em um serviço para ver o detalhamento completo.</p></div>
      <div class="field" style="max-width:320px;margin-bottom:12px;">
        <input type="text" id="ps_busca" placeholder="🔎 Buscar serviço pelo nome..." value="${escapeHtml(window._buscaPrecifServicos)}" oninput="mudarBuscaPrecifServicos(this.value)">
      </div>
      <div id="areaPrecifServicos"></div>
    </div>`}
  `;
  renderTabelaPrecifProdutos();
  renderTabelaPrecifServicos();
}

function mudarBuscaPrecifProdutos(valor){
  window._buscaPrecifProdutos = valor || '';
  renderTabelaPrecifProdutos();
}
function mudarBuscaPrecifServicos(valor){
  window._buscaPrecifServicos = valor || '';
  renderTabelaPrecifServicos();
}

function renderTabelaPrecifProdutos(){
  const area = document.getElementById('areaPrecifProdutos');
  if(!area) return;
  const precificacoes = filtrarOrdenarPorNome(obterPrecificacoesTodasFichas(), window._buscaPrecifProdutos, p=>p.ficha.nome);
  if(precificacoes.length===0){
    area.innerHTML = `<p class="small-muted">Nenhum produto encontrado para "${escapeHtml(window._buscaPrecifProdutos)}".</p>`;
    return;
  }
  area.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Produto</th><th class="num">Custo total</th><th class="num">Preço atual</th><th class="num">Preço sugerido</th><th class="num">Margem</th><th class="num">Lucro</th><th></th></tr></thead>
      <tbody>
        ${precificacoes.map(({ficha, resultado})=>{
          if(resultado.erro){
            return `<tr style="cursor:pointer;" onclick="App.navigate('precificacao','${ficha.id}')">
              <td data-label="Produto"><b>${escapeHtml(ficha.nome)}</b></td>
              <td colspan="5" data-label="Situação"><span class="badge badge-erro">${escapeHtml(resultado.mensagem)}</span></td>
              <td></td>
            </tr>`;
          }
          const abaixo = resultado.comparacaoPrecoAtual && resultado.comparacaoPrecoAtual.diferencaRS>0;
          const margemPct = resultado.margemPct;
          return `
          <tr style="cursor:pointer;" onclick="App.navigate('precificacao','${ficha.id}')">
            <td data-label="Produto"><b>${escapeHtml(ficha.nome)}</b> ${abaixo?'<span class="badge badge-alerta">abaixo do sugerido</span>':''}</td>
            <td data-label="Custo total" class="num">${fmtBRL(resultado.custoTotalUnitario)}</td>
            <td data-label="Preço atual" class="num">${ficha.precoAtual?fmtBRL(ficha.precoAtual):'—'}</td>
            <td data-label="Preço sugerido" class="num"><b>${fmtBRL(resultado.preco)}</b></td>
            <td data-label="Margem" class="num">${fmtPct(margemPct)}</td>
            <td data-label="Lucro" class="num">${fmtBRL(resultado.lucroUnit)}</td>
            <td data-label="" style="text-align:right;"><button class="btn btn-secondary btn-sm">Detalhes</button></td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  `;
}

function renderTabelaPrecifServicos(){
  const area = document.getElementById('areaPrecifServicos');
  if(!area) return;
  const precificacoesServicos = filtrarOrdenarPorNome(obterPrecificacoesTodosServicos(), window._buscaPrecifServicos, p=>p.servico.nome);
  if(precificacoesServicos.length===0){
    area.innerHTML = `<p class="small-muted">Nenhum serviço encontrado para "${escapeHtml(window._buscaPrecifServicos)}".</p>`;
    return;
  }
  area.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Serviço</th><th class="num">Custo total</th><th class="num">Preço atual</th><th class="num">Preço sugerido</th><th class="num">Margem</th><th class="num">Lucro</th><th></th></tr></thead>
      <tbody>
        ${precificacoesServicos.map(({servico, resultado})=>{
          if(resultado.erro){
            return `<tr style="cursor:pointer;" onclick="App.navigate('precificacao','srv-${servico.id}')">
              <td data-label="Serviço"><b>${escapeHtml(servico.nome)}</b></td>
              <td colspan="5" data-label="Situação"><span class="badge badge-erro">${escapeHtml(resultado.mensagem)}</span></td>
              <td></td>
            </tr>`;
          }
          const abaixo = resultado.comparacaoPrecoAtual && resultado.comparacaoPrecoAtual.diferencaRS>0;
          return `
          <tr style="cursor:pointer;" onclick="App.navigate('precificacao','srv-${servico.id}')">
            <td data-label="Serviço"><b>${escapeHtml(servico.nome)}</b> ${abaixo?'<span class="badge badge-alerta">abaixo do sugerido</span>':''}</td>
            <td data-label="Custo total" class="num">${fmtBRL(resultado.custoTotalUnitario)}</td>
            <td data-label="Preço atual" class="num">${servico.valor?fmtBRL(servico.valor):'—'}</td>
            <td data-label="Preço sugerido" class="num"><b>${fmtBRL(resultado.preco)}</b></td>
            <td data-label="Margem" class="num">${fmtPct(resultado.margemPct)}</td>
            <td data-label="Lucro" class="num">${fmtBRL(resultado.lucroUnit)}</td>
            <td data-label="" style="text-align:right;"><button class="btn btn-secondary btn-sm">Detalhes</button></td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  `;
}

/** Frase de comparação do preço sugerido com a faixa de mercado informada
 * (Análise de mercado) — nunca entra no cálculo, é só para leitura. */
function _fraseAnaliseMercadoPreco(preco, min, max){
  if(min!=null && max!=null){
    if(preco<min) return `Seu preço sugerido (${fmtBRL(preco)}) está abaixo da faixa de mercado informada (${fmtBRL(min)} a ${fmtBRL(max)}).`;
    if(preco>max) return `Seu preço sugerido (${fmtBRL(preco)}) está acima da faixa de mercado informada (${fmtBRL(min)} a ${fmtBRL(max)}).`;
    return `Seu preço sugerido (${fmtBRL(preco)}) está dentro da faixa de mercado informada (${fmtBRL(min)} a ${fmtBRL(max)}).`;
  }
  if(min!=null){
    return preco<min
      ? `Seu preço sugerido (${fmtBRL(preco)}) está abaixo do menor preço de mercado informado (${fmtBRL(min)}).`
      : `Seu preço sugerido (${fmtBRL(preco)}) está igual ou acima do menor preço de mercado informado (${fmtBRL(min)}).`;
  }
  return preco>max
    ? `Seu preço sugerido (${fmtBRL(preco)}) está acima do maior preço de mercado informado (${fmtBRL(max)}).`
    : `Seu preço sugerido (${fmtBRL(preco)}) está igual ou abaixo do maior preço de mercado informado (${fmtBRL(max)}).`;
}

function renderPrecificacaoDetalhe(root, id){
  // Ajuste de metodologia — Precificação de Serviços (ver sql/020): ids de
  // serviço chegam aqui com o prefixo "srv-" (ver App.navigate nas tabelas
  // acima e em render-servicos.js), pra não precisar mexer no roteador.
  if(typeof id==='string' && id.startsWith('srv-')){
    renderPrecificacaoDetalheServico(root, id.slice(4));
    return;
  }
  const ficha = Store.getFicha(id);
  if(!ficha){
    root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Produto não encontrado.</span></div>`;
    return;
  }
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const custosFixosTotal = Calc.totalCustosFixos(state.custosFixos);
  const resultado = Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state.taxas, custosFixosTotal, state.fichas);
  // Rateio automático por FATURAMENTO ESPERADO (ajuste de metodologia 2 —
  // substitui o rateio por volume de unidades, ver Calc.custoFixoRateadoPorFaturamento)
  // — usado tanto para preencher resultado.custoFixoRateadoEfetivo (quando
  // ficha.custoFixoRateado é null) quanto para mostrar de onde veio o
  // número no placeholder/texto de ajuda do campo editável abaixo. Cada
  // produto tem sua PRÓPRIA taxa (proporcional ao seu preço), por isso
  // calculamos a taxa espeficamente para esta ficha.
  const itensParaRateio = state.fichas.map(f=>({ volumeVendidoMensal: f.volumeVendidoMensal, precoReferencia: f.precoAtual }));
  const rateioFixo = Calc.custoFixoRateadoPorFaturamento(itensParaRateio, custosFixosTotal);
  const taxaAutomaticaDesteProduto = rateioFixo ? rateioFixo.taxaPorUnidade({ volumeVendidoMensal: ficha.volumeVendidoMensal, precoReferencia: ficha.precoAtual }) : null;

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('precificacao')">← Voltar para precificação</div>
    <div class="card">
      <div class="card-header">
        <div><h2>${escapeHtml(ficha.nome)}</h2><p>${escapeHtml(ficha.categoria)}</p></div>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('fichas','${ficha.id}')">📋 Editar ficha técnica</button>
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('simulador','${ficha.id}')">🎛️ Simular</button>
        </div>
      </div>

      <div class="form-grid">
        <div class="field">
          <label>Margem de lucro desejada</label>
          <div class="suffix-wrap"><input type="number" min="0" step="0.5" id="pf_margem" value="${ficha.margemDesejadaPct}" onchange="atualizarMargemFicha('${ficha.id}', this.value)"><span class="suffix">%</span></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Percentual sobre o custo estimado deste produto (insumos + custos adicionais + custo fixo rateado, abaixo).</span></span>
        </div>
        <div class="field">
          <label>Preço de venda <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pf_precoatual" value="${ficha.precoAtual??''}" onchange="atualizarPrecoAtualFicha('${ficha.id}', this.value)"></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">É o mesmo campo "Preço de venda" da tela de Produtos — muda em um lugar, atualiza no outro.</span></span>
        </div>
        <div class="field">
          <label>Custo fixo rateado <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pf_custofixo" value="${ficha.custoFixoRateado??''}" placeholder="${taxaAutomaticaDesteProduto!=null?fmtNum(taxaAutomaticaDesteProduto,2):'automático'}" onchange="atualizarCustoFixoRateadoFicha('${ficha.id}', this.value)"></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">
            ${taxaAutomaticaDesteProduto!=null
              ? `Automático: ${fmtBRL(taxaAutomaticaDesteProduto)} por unidade (custo fixo total rateado proporcionalmente ao faturamento esperado deste produto — preço de venda × volume vendido mensal — em relação ao faturamento esperado de todos os produtos com esses dados preenchidos). Preencha para usar um valor próprio deste produto.`
              : rateioFixo
                ? 'Preencha o preço de venda e o volume vendido mensal deste produto (em "Editar dados do produto") para calcular automaticamente o rateio proporcional ao faturamento esperado, ou informe um valor aqui.'
                : 'Cadastre custos fixos (em Custos Fixos) e o preço de venda e volume vendido mensal de ao menos um produto (em "Editar dados do produto") para calcular automaticamente, ou informe um valor aqui.'}
          </span></span>
          <!-- Parte 45.1: este link precisa continuar sempre clicável (não só
               ao passar o mouse no ícone de ajuda) — por isso fica fora do
               balão de ajuda, como texto pequeno sempre visível, só quando
               existe um valor manual pra voltar atrás. -->
          ${ficha.custoFixoRateado!=null ? `<a href="#" class="small-muted" style="display:inline-block;margin-top:2px;" onclick="atualizarCustoFixoRateadoFicha('${ficha.id}','');return false;">voltar a usar o automático</a>` : ''}
        </div>
        <div class="field">
          <label>Posicionamento <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="suffix-wrap"><input type="number" step="1" id="pf_posicionamento" value="${ficha.posicionamentoPct||0}" onchange="atualizarPosicionamentoFicha('${ficha.id}', this.value)"><span class="suffix">%</span></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Ajusta o preço já com a margem: positivo para posicionamento premium, negativo para econômico. Deixe 0 para não ajustar.</span></span>
        </div>
      </div>

      ${resultado.erro ? `<div class="note-box error"><span class="icon">⚠️</span><span>${resultado.mensagem}</span></div>` : `

      <div class="sentence-box">Este produto custa aproximadamente <b>${fmtBRL(resultado.custoTotalUnitario)}</b> para ser produzido/entregue (já com o custo fixo rateado).</div>
      <div class="sentence-box">Com a margem e o posicionamento informados, o preço sugerido é <b>${fmtBRL(resultado.preco)}</b>.</div>
      <div class="sentence-box">O lucro estimado por unidade é <b>${fmtBRL(resultado.lucroUnit)}</b>.</div>

      <div class="result-grid" style="margin-top:14px;">
        <div class="kpi-tile"><div class="lbl">Custo dos insumos</div><div class="val">${fmtBRL(resultado.custoInsumos)}</div></div>
        <div class="kpi-tile"><div class="lbl">Custos adicionais</div><div class="val">${fmtBRL(resultado.custoAdicionais)}</div></div>
        <div class="kpi-tile"><div class="lbl">Custo variável (insumos+adicionais)</div><div class="val">${fmtBRL(resultado.custoVariavelUnitario)}</div></div>
        <div class="kpi-tile"><div class="lbl">Custo fixo rateado</div><div class="val">${fmtBRL(resultado.custoFixoRateadoEfetivo)}</div><div class="sub">${ficha.custoFixoRateado!=null?'valor informado por você':(resultado.custoFixoRateadoEfetivo>0?'calculado automaticamente':'sem base para calcular ainda')}</div></div>
        <div class="kpi-tile"><div class="lbl">Impostos/taxas/comissões</div><div class="val">${fmtPct(resultado.percentuaisSoma)}</div><div class="sub">${fmtBRL(resultado.valorPercentuaisRS)} no preço sugerido${resultado.taxaEspecificaPct>0?` (inclui ${fmtPct(resultado.taxaEspecificaPct)} específico deste produto)`:''}</div></div>
        <div class="kpi-tile"><div class="lbl">Custo total por unidade</div><div class="val">${fmtBRL(resultado.custoTotalUnitario)}</div><div class="sub">variável + fixo rateado + impostos</div></div>
        <div class="kpi-tile highlight"><div class="lbl">Preço sugerido</div><div class="val">${fmtBRL(resultado.preco)}</div>${ficha.posicionamentoPct?`<div class="sub">inclui posicionamento de ${fmtPct(ficha.posicionamentoPct)}</div>`:''}</div>
        <div class="kpi-tile"><div class="lbl">Lucro estimado</div><div class="val">${fmtBRL(resultado.lucroUnit)}</div></div>
        <div class="kpi-tile"><div class="lbl">Margem de lucro</div><div class="val">${fmtPct(resultado.margemPct)}</div><div class="sub">sobre o custo (já com o fixo)</div></div>
        <div class="kpi-tile"><div class="lbl">Margem sobre o preço de venda</div><div class="val">${fmtPct(resultado.margemSobrePrecoPct)}</div><div class="sub">sobre o preço sugerido (${fmtBRL(resultado.preco)})</div></div>
        <div class="kpi-tile"><div class="lbl">Margem de contribuição</div><div class="val">${fmtBRL(resultado.margemContribuicaoUnit)}</div></div>
      </div>

      ${resultado.pontoEquilibrioUnidades ? `<div class="note-box" style="margin-top:14px;"><span class="icon">ℹ️</span><span>Ponto de equilíbrio: considerando os custos fixos cadastrados, seriam necessárias aproximadamente <b>${Math.ceil(resultado.pontoEquilibrioUnidades)} unidades/mês</b> (≈ ${fmtBRL(resultado.pontoEquilibrioReceita)}) só deste produto para cobrir os custos fixos, caso ele fosse o único vendido.</span></div>` : ''}

      ${resultado.comparacaoPrecoAtual ? `
        <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Preço atual x preço sugerido</h2></div>
        <div class="result-grid">
          <div class="kpi-tile"><div class="lbl">Preço atual</div><div class="val">${fmtBRL(resultado.comparacaoPrecoAtual.precoAtual)}</div><div class="sub">margem ${fmtPct(resultado.comparacaoPrecoAtual.margemAtualPct)} sobre o custo · ${fmtPct(resultado.comparacaoPrecoAtual.margemAtualSobrePrecoPct)} sobre o preço</div></div>
          <div class="kpi-tile"><div class="lbl">Preço sugerido</div><div class="val">${fmtBRL(resultado.preco)}</div><div class="sub">margem ${fmtPct(resultado.margemPct)} sobre o custo · ${fmtPct(resultado.margemSobrePrecoPct)} sobre o preço</div></div>
          <div class="kpi-tile">
            <div class="lbl">Diferença</div>
            <!-- Ajuste — pedido da usuária: a cor deste card comparava "preço
                 sugerido - preço atual" (diferencaRS), o que ficava vermelho
                 sempre que ela cobrava MAIS que o sugerido — mesmo isso sendo
                 bom pra ela (mais lucro, não menos). A cor agora reflete o que
                 realmente importa: se mantendo o preço atual o lucro estimado
                 é positivo (verde) ou ela estaria vendendo no prejuízo/abaixo
                 do custo (vermelho de verdade). O valor numérico da diferença
                 continua o mesmo, só a cor mudou de critério. -->
            <div class="val" style="color:${resultado.comparacaoPrecoAtual.lucroAtualEstimado>=0?'var(--verde-600)':'var(--erro)'};">${resultado.comparacaoPrecoAtual.diferencaRS>=0?'+':''}${fmtBRL(resultado.comparacaoPrecoAtual.diferencaRS)}</div>
            <div class="sub">${resultado.comparacaoPrecoAtual.diferencaPct>=0?'+':''}${fmtPct(resultado.comparacaoPrecoAtual.diferencaPct)} · lucro atual estimado ${fmtBRL(resultado.comparacaoPrecoAtual.lucroAtualEstimado)}</div>
          </div>
        </div>
      ` : `<div class="note-box" style="margin-top:16px;"><span class="icon">ℹ️</span><span>Informe o "Preço de venda" para comparar com o preço sugerido.</span></div>`}

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Análise de mercado <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></h2></div>
      <p class="small-muted" style="margin-top:-6px;">Preço mínimo e máximo encontrados na concorrência — só para comparação visual, nunca entra no cálculo do preço sugerido.</p>
      <div class="form-grid">
        <div class="field">
          <label>Menor preço da concorrência</label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pf_precomercadomin" value="${ficha.precoMercadoMin??''}" onchange="atualizarPrecoMercadoFicha('${ficha.id}','Min', this.value)"></div>
        </div>
        <div class="field">
          <label>Maior preço da concorrência</label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pf_precomercadomax" value="${ficha.precoMercadoMax??''}" onchange="atualizarPrecoMercadoFicha('${ficha.id}','Max', this.value)"></div>
        </div>
      </div>
      ${(ficha.precoMercadoMin!=null || ficha.precoMercadoMax!=null) ? `<div class="note-box info"><span class="icon">ℹ️</span><span>${_fraseAnaliseMercadoPreco(resultado.preco, ficha.precoMercadoMin, ficha.precoMercadoMax)}</span></div>` : ''}

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Análise FLYNOW</h2></div>
      ${Analise.analisarFicha(ficha, resultado).map(f=>`<div class="sentence-box">${escapeHtml(f)}</div>`).join('')}
      `}
    </div>
  `;
}

function atualizarMargemFicha(id, valor){
  const v = parseFloat(valor);
  Store.updateFicha(id, { margemDesejadaPct: isNaN(v) ? 0 : v });
  App.rerender();
}
function atualizarPrecoAtualFicha(id, valor){
  const v = valor==='' ? null : parseFloat(valor);
  Store.updateFicha(id, { precoAtual: (v==null || isNaN(v)) ? null : v });
  App.rerender();
}
/** Ajuste de metodologia — custo fixo oficial (ver sql/020). Campo vazio
 * (valor==='') volta a usar o rateio automático (null no banco). */
function atualizarCustoFixoRateadoFicha(id, valor){
  const v = (valor===''||valor==null) ? null : parseFloat(valor);
  Store.updateFicha(id, { custoFixoRateado: (v==null || isNaN(v)) ? null : v });
  App.rerender();
}
function atualizarPosicionamentoFicha(id, valor){
  const v = parseFloat(valor);
  Store.updateFicha(id, { posicionamentoPct: isNaN(v) ? 0 : v });
  App.rerender();
}
/** campo: 'Min' ou 'Max' — atualiza precoMercadoMin/precoMercadoMax. */
function atualizarPrecoMercadoFicha(id, campo, valor){
  const v = valor==='' ? null : parseFloat(valor);
  const dados = {};
  dados['precoMercado'+campo] = (v==null || isNaN(v)) ? null : v;
  Store.updateFicha(id, dados);
  App.rerender();
}
