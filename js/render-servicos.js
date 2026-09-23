/* =====================================================================
   FLYNOW GESTÃO — Tela: Serviços (Etapa 4)
   ---------------------------------------------------------------------
   Cadastro separado das Fichas Técnicas: um serviço não tem controle de
   ESTOQUE (isso não muda). Pode ser vendido junto com produtos na mesma
   venda (Etapa 3/4) — gera Entrada normalmente, mas nunca mexe em estoque.

   Ajuste de metodologia — Precificação de Serviços (ver sql/020): antes,
   um serviço só tinha nome e valor, sem custo nem insumo — não dava pra
   calcular nenhum preço sugerido. A usuária pediu para incluir um método
   de precificação: insumos usados (mesma interface de "Adicionar insumo"
   de Produtos, reaproveitada via o parâmetro `tipo` em
   abrirAdicionarInsumoFicha, ver render-fichas.js), tempo estimado de
   execução × valor da hora (por serviço, não um valor único da empresa —
   decisão explícita dela), deslocamento (valor fixo em R$ por execução),
   custo fixo rateado (pool PRÓPRIO de serviços, nunca somado ao de
   produtos) e margem/posicionamento (mesmos conceitos de Produtos). O
   cálculo em si vive em Calc.calcularCustoServico/calcularPrecificacaoServico
   (js/calculos.js); esta tela só monta a interface.
   ===================================================================== */
window._buscaServicos = window._buscaServicos || '';

function renderServicos(root){
  const state = Store.get();
  window._buscaServicos = '';
  root.innerHTML = `
    <div class="toolbar-row">
      <p class="small-muted" style="margin:0;">Cadastre serviços vendidos pela sua empresa — sem controle de estoque. Podem usar insumos e ter seu próprio preço sugerido (veja em "Precificação"), e podem ser vendidos junto com produtos na tela de Vendas.</p>
      <div class="actions"><button class="btn btn-primary" onclick="abrirFormServico()">+ Novo serviço</button></div>
    </div>
    <div class="field" style="max-width:320px;margin-bottom:12px;">
      <input type="text" id="srv_busca" placeholder="🔎 Buscar serviço pelo nome..." value="${escapeHtml(window._buscaServicos)}" oninput="mudarBuscaServicos(this.value)">
    </div>
    <div class="card" id="cardServicos"></div>
  `;
  renderListaServicos();
}

function mudarBuscaServicos(valor){
  window._buscaServicos = valor || '';
  renderListaServicos();
}

function renderListaServicos(){
  const state = Store.get();
  const card = document.getElementById('cardServicos');
  if(!card) return;
  if(state.servicos.length===0){
    card.innerHTML = `<div class="empty-state"><div class="ic">🛠️</div><h3>Nenhum serviço cadastrado</h3><button class="btn btn-primary" onclick="abrirFormServico()">+ Novo serviço</button></div>`;
    return;
  }
  const servicosFiltrados = filtrarOrdenarPorNome(state.servicos, window._buscaServicos, 'nome');
  if(servicosFiltrados.length===0){
    card.innerHTML = `<p class="small-muted">Nenhum serviço encontrado para "${escapeHtml(window._buscaServicos)}".</p>`;
    return;
  }
  card.innerHTML = `
    <table class="data-table">
      <thead><tr><th>Nome</th><th class="num">Valor</th><th></th><th></th></tr></thead>
      <tbody>
        ${servicosFiltrados.map(s=>`
          <tr style="cursor:pointer;" onclick="App.navigate('servicos','${s.id}')">
            <td data-label="Nome"><b>${escapeHtml(s.nome)}</b></td>
            <td data-label="Valor" class="num">${fmtBRL(s.valor)}</td>
            <td data-label="" style="text-align:right;" onclick="event.stopPropagation();"><button class="btn btn-secondary btn-sm" onclick="App.navigate('precificacao','srv-${s.id}')">💰 Precificação</button></td>
            <td data-label="" style="text-align:right;" onclick="event.stopPropagation();">
              <button class="btn-icon" title="Editar" onclick="abrirFormServico('${s.id}')">✏️</button>
              <button class="btn-icon" title="Excluir" onclick="excluirServico('${s.id}')">🗑️</button>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function abrirFormServico(id){
  const item = id ? Store.getServico(id) : null;
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} serviço</h3>
    <div class="form-grid single">
      <div class="field"><label>Nome <span class="req">*</span></label><input type="text" id="srv_nome" value="${item?escapeHtml(item.nome):''}" placeholder="Ex: Entrega, Instalação, Consultoria"></div>
      <div class="field">
        <label>Valor <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="srv_valor" value="${item?item.valor:''}"></div>
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Preço de venda atual deste serviço — usado nas Vendas e comparado com o preço sugerido em "Precificação".</span></span>
      </div>
    </div>
    <div class="card-header" style="margin-top:10px;"><h2 style="font-size:13px;">Precificação <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></h2></div>
    <p class="small-muted" style="margin-top:-6px;">Preencha para calcular um preço sugerido em "Precificação" — sem isso, o serviço continua funcionando normalmente nas Vendas, só sem preço sugerido.</p>
    <div class="form-grid">
      <div class="field">
        <label>Tempo estimado de execução</label>
        <div class="suffix-wrap"><input type="number" min="0" step="0.25" id="srv_tempo" value="${item&&item.tempoEstimadoHoras!=null?item.tempoEstimadoHoras:''}" placeholder="Ex: 2"><span class="suffix">horas</span></div>
      </div>
      <div class="field">
        <label>Valor da hora deste serviço</label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="srv_valorhora" value="${item&&item.valorHora!=null?item.valorHora:''}" placeholder="Ex: 25,00"></div>
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Tempo × valor da hora = custo de mão de obra deste serviço. Pode ser diferente para cada serviço.</span></span>
      </div>
      <div class="field">
        <label>Deslocamento <span style="font-weight:400;color:var(--texto-fraco)">(se tiver)</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="srv_deslocamento" value="${item&&item.custoDeslocamento?item.custoDeslocamento:0}"></div>
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Valor fixo em R$ por execução (ex: combustível, passagem). Deixe 0 se não tiver.</span></span>
      </div>
      <div class="field">
        <label>Volume vendido por mês <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="number" min="0" step="1" id="srv_volume" value="${item&&item.volumeVendidoMensal!=null?item.volumeVendidoMensal:''}" placeholder="Ex: 10">
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Usado para ratear o custo fixo entre os serviços (rateio próprio de serviços, separado do de produtos).</span></span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarServico(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
function salvarServico(id){
  const nome = txtInput('srv_nome');
  if(!nome){ setErro('srv_nome', true); showToast('Informe o nome do serviço.', 'erro'); return; }
  const valor = numInput('srv_valor');
  const tempo = document.getElementById('srv_tempo').value;
  const valorHora = document.getElementById('srv_valorhora').value;
  const deslocamento = numInput('srv_deslocamento')||0;
  const volume = document.getElementById('srv_volume').value;
  const dados = {
    nome, valor,
    tempoEstimadoHoras: tempo==='' ? null : parseFloat(tempo),
    valorHora: valorHora==='' ? null : parseFloat(valorHora),
    custoDeslocamento: deslocamento,
    volumeVendidoMensal: volume==='' ? null : parseFloat(volume)
  };
  if(id) Store.updateServico(id, dados); else Store.addServico(dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Serviço salvo.');
}
function excluirServico(id){
  if(!confirmar('Excluir este serviço?')) return;
  const r = Store.removeServico(id);
  if(r && r.erro){ showToast(r.erro, 'erro'); return; }
  App.rerender();
}

/* ---------------------------- DETALHE DO SERVIÇO ---------------------------- */
/**
 * Página de detalhe do serviço — pedido implícito pelo ajuste de
 * metodologia: gerenciar os insumos de um serviço (lista + adicionar/
 * remover) precisa de mais espaço do que cabe no modal simples de
 * "Editar serviço", por isso ganhou esta página própria (mesmo padrão de
 * renderFichaDetalhe, em render-fichas.js, só que sem as seções de
 * estoque/custos adicionais que não existem para serviço).
 */
function renderServicoDetalhe(root, id){
  const servico = Store.getServico(id);
  if(!servico){
    root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Serviço não encontrado.</span></div><button class="btn btn-secondary" onclick="App.navigate('servicos')">Voltar</button>`;
    return;
  }
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const custo = Calc.calcularCustoServico(servico, insumosPorId);

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('servicos')">← Voltar para serviços</div>
    <div class="card">
      <div class="card-header">
        <div>
          <h2 style="display:flex;align-items:center;gap:8px;">${escapeHtml(servico.nome)} <button class="btn-icon" title="Editar serviço" onclick="abrirFormServico('${servico.id}')">✏️</button></h2>
          <p>Valor de venda: ${fmtBRL(servico.valor)}${servico.tempoEstimadoHoras?` · ${fmtNum(servico.tempoEstimadoHoras,2)}h estimadas`:''}${servico.custoDeslocamento?` · deslocamento ${fmtBRL(servico.custoDeslocamento)}`:''}</p>
        </div>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('precificacao','srv-${servico.id}')">💰 Precificação</button>
        </div>
      </div>

      <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Insumos deste serviço</h2><div class="actions"><button class="btn btn-primary btn-sm" onclick="abrirAdicionarInsumoFicha('${servico.id}', undefined, 'servico')">+ Adicionar insumo</button></div></div>
      ${servico.itens.length===0 ? `<p class="small-muted">Nenhum insumo adicionado ainda — opcional, use se este serviço consome algum material (ex: peças, produtos de limpeza).</p>` : `
        <div class="item-row header"><div>Insumo</div><div>Quantidade</div><div class="num">Custo</div><div></div><div></div></div>
        ${custo.itens.map(({item, insumo, custo:c, erro, compativel})=>`
          <div class="item-row">
            <div>${insumo?escapeHtml(insumo.nome):'<span style="color:var(--erro)">Insumo removido</span>'}</div>
            <div>${fmtNum(item.qtdUtilizada,3)} ${item.unidadeUso}</div>
            <div class="num">${erro?'—':fmtBRL(c)}</div>
            <div>${!compativel?'<span class="badge badge-alerta" title="Unidades incompatíveis, verifique">⚠ unidade</span>':''}</div>
            <div style="text-align:right;"><button class="btn-icon" onclick="removerItemServico('${servico.id}','${item.id}')">🗑️</button></div>
          </div>
        `).join('')}
      `}

      <div class="result-grid" style="margin-top:16px;">
        <div class="kpi-tile"><div class="lbl">Custo dos insumos</div><div class="val">${fmtBRL(custo.custoInsumos)}</div></div>
        <div class="kpi-tile"><div class="lbl">Mão de obra (tempo × valor da hora)</div><div class="val">${fmtBRL(custo.custoMaoDeObra)}</div></div>
        <div class="kpi-tile"><div class="lbl">Deslocamento</div><div class="val">${fmtBRL(custo.custoDeslocamento)}</div></div>
        <div class="kpi-tile highlight"><div class="lbl">Custo total (variável) por execução</div><div class="val">${fmtBRL(custo.custoVariavelUnitario)}</div></div>
      </div>
      <p class="small-muted" style="margin-top:8px;">Veja o preço sugerido, margem e lucro completos (com custo fixo rateado e posicionamento) em "Precificação".</p>

      <hr class="divider">
      <div class="actions" style="flex-wrap:wrap;">
        <button class="btn btn-ghost" onclick="excluirServico('${servico.id}')">Excluir este serviço</button>
      </div>
    </div>
  `;
}

function removerItemServico(servicoId, itemId){
  Store.removeItemServico(servicoId, itemId);
  App.rerender();
}

/* ---------------------------- PRECIFICAÇÃO DO SERVIÇO ---------------------------- */
/**
 * Mesma estrutura de renderPrecificacaoDetalhe (produtos, em
 * render-precificacao.js), só que a partir de Calc.calcularPrecificacaoServico
 * e Store.updateServico. Chamada por renderPrecificacaoDetalhe quando o id
 * vem com o prefixo "srv-" (ver App.navigate nas tabelas de Precificação e
 * nesta tela).
 */
function renderPrecificacaoDetalheServico(root, id){
  const servico = Store.getServico(id);
  if(!servico){
    root.innerHTML = `<div class="note-box error"><span class="icon">⚠️</span><span>Serviço não encontrado.</span></div>`;
    return;
  }
  const state = Store.get();
  const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
  const custosFixosTotal = Calc.totalCustosFixos(state.custosFixos);
  const resultado = Calc.calcularPrecificacaoServico(servico, insumosPorId, state.taxas, custosFixosTotal, state.servicos);
  // Rateio automático por FATURAMENTO ESPERADO — pool PRÓPRIO de serviços
  // (nunca inclui produtos), por decisão explícita da usuária. Ver
  // comentário em Calc.custoFixoRateadoPorFaturamento. Cada serviço tem
  // sua PRÓPRIA taxa (proporcional ao seu valor), por isso calculamos a
  // taxa especificamente para este serviço.
  const itensParaRateioServico = state.servicos.map(s=>({ volumeVendidoMensal: s.volumeVendidoMensal, precoReferencia: s.valor }));
  const rateioFixo = Calc.custoFixoRateadoPorFaturamento(itensParaRateioServico, custosFixosTotal);
  const taxaAutomaticaDesteServico = rateioFixo ? rateioFixo.taxaPorUnidade({ volumeVendidoMensal: servico.volumeVendidoMensal, precoReferencia: servico.valor }) : null;

  root.innerHTML = `
    <div class="link-back" onclick="App.navigate('precificacao')">← Voltar para precificação</div>
    <div class="card">
      <div class="card-header">
        <div><h2>${escapeHtml(servico.nome)}</h2><p>Serviço</p></div>
        <div class="actions">
          <button class="btn btn-secondary btn-sm" onclick="App.navigate('servicos','${servico.id}')">🛠️ Ver serviço</button>
        </div>
      </div>

      <div class="form-grid">
        <div class="field">
          <label>Margem de lucro desejada</label>
          <div class="suffix-wrap"><input type="number" min="0" step="0.5" id="pfs_margem" value="${servico.margemDesejadaPct}" onchange="atualizarMargemServico('${servico.id}', this.value)"><span class="suffix">%</span></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Percentual sobre o custo estimado deste serviço (insumos + mão de obra + deslocamento + custo fixo rateado).</span></span>
        </div>
        <div class="field">
          <label>Preço de venda <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pfs_precoatual" value="${servico.valor??''}" onchange="atualizarPrecoAtualServico('${servico.id}', this.value)"></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">É o mesmo campo "Valor" da tela de Serviços — muda em um lugar, atualiza no outro.</span></span>
        </div>
        <div class="field">
          <label>Custo fixo rateado <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pfs_custofixo" value="${servico.custoFixoRateado??''}" placeholder="${taxaAutomaticaDesteServico!=null?fmtNum(taxaAutomaticaDesteServico,2):'automático'}" onchange="atualizarCustoFixoRateadoServico('${servico.id}', this.value)"></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">
            ${taxaAutomaticaDesteServico!=null
              ? `Automático: ${fmtBRL(taxaAutomaticaDesteServico)} por execução (custo fixo total rateado proporcionalmente ao faturamento esperado deste serviço — valor cobrado × volume vendido mensal — em relação ao faturamento esperado de todos os serviços com esses dados preenchidos — pool próprio de serviços, separado do de produtos). Preencha para usar um valor próprio.`
              : rateioFixo
                ? 'Preencha o valor cobrado e o volume vendido mensal deste serviço (em "Editar serviço") para calcular automaticamente o rateio proporcional ao faturamento esperado, ou informe um valor aqui.'
                : 'Cadastre custos fixos (em Custos Fixos) e o valor cobrado e volume vendido mensal de ao menos um serviço (em "Editar serviço") para calcular automaticamente, ou informe um valor aqui.'}
          </span></span>
          <!-- Parte 45.1: mesmo caso de render-precificacao.js — este link
               fica fora do balão de ajuda pra continuar sempre clicável. -->
          ${servico.custoFixoRateado!=null ? `<a href="#" class="small-muted" style="display:inline-block;margin-top:2px;" onclick="atualizarCustoFixoRateadoServico('${servico.id}','');return false;">voltar a usar o automático</a>` : ''}
        </div>
        <div class="field">
          <label>Posicionamento <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
          <div class="suffix-wrap"><input type="number" step="1" id="pfs_posicionamento" value="${servico.posicionamentoPct||0}" onchange="atualizarPosicionamentoServico('${servico.id}', this.value)"><span class="suffix">%</span></div>
          <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Ajusta o preço já com a margem: positivo para posicionamento premium, negativo para econômico. Deixe 0 para não ajustar.</span></span>
        </div>
      </div>

      ${resultado.erro ? `<div class="note-box error"><span class="icon">⚠️</span><span>${resultado.mensagem}</span></div>` : `

      <div class="sentence-box">Este serviço custa aproximadamente <b>${fmtBRL(resultado.custoTotalUnitario)}</b> para ser executado (já com o custo fixo rateado).</div>
      <div class="sentence-box">Com a margem e o posicionamento informados, o preço sugerido é <b>${fmtBRL(resultado.preco)}</b>.</div>
      <div class="sentence-box">O lucro estimado por execução é <b>${fmtBRL(resultado.lucroUnit)}</b>.</div>

      <div class="result-grid" style="margin-top:14px;">
        <div class="kpi-tile"><div class="lbl">Custo dos insumos</div><div class="val">${fmtBRL(resultado.custoInsumos)}</div></div>
        <div class="kpi-tile"><div class="lbl">Mão de obra</div><div class="val">${fmtBRL(resultado.custoMaoDeObra)}</div></div>
        <div class="kpi-tile"><div class="lbl">Deslocamento</div><div class="val">${fmtBRL(resultado.custoDeslocamento)}</div></div>
        <div class="kpi-tile"><div class="lbl">Custo variável (insumos+mão de obra+deslocamento)</div><div class="val">${fmtBRL(resultado.custoVariavelUnitario)}</div></div>
        <div class="kpi-tile"><div class="lbl">Custo fixo rateado</div><div class="val">${fmtBRL(resultado.custoFixoRateadoEfetivo)}</div><div class="sub">${servico.custoFixoRateado!=null?'valor informado por você':(resultado.custoFixoRateadoEfetivo>0?'calculado automaticamente':'sem base para calcular ainda')}</div></div>
        <div class="kpi-tile"><div class="lbl">Impostos/taxas/comissões</div><div class="val">${fmtPct(resultado.percentuaisSoma)}</div><div class="sub">${fmtBRL(resultado.valorPercentuaisRS)} no preço sugerido</div></div>
        <div class="kpi-tile"><div class="lbl">Custo total por execução</div><div class="val">${fmtBRL(resultado.custoTotalUnitario)}</div><div class="sub">variável + fixo rateado + impostos</div></div>
        <div class="kpi-tile highlight"><div class="lbl">Preço sugerido</div><div class="val">${fmtBRL(resultado.preco)}</div>${servico.posicionamentoPct?`<div class="sub">inclui posicionamento de ${fmtPct(servico.posicionamentoPct)}</div>`:''}</div>
        <div class="kpi-tile"><div class="lbl">Lucro estimado</div><div class="val">${fmtBRL(resultado.lucroUnit)}</div></div>
        <div class="kpi-tile"><div class="lbl">Margem de lucro</div><div class="val">${fmtPct(resultado.margemPct)}</div><div class="sub">sobre o custo (já com o fixo)</div></div>
        <div class="kpi-tile"><div class="lbl">Margem sobre o preço de venda</div><div class="val">${fmtPct(resultado.margemSobrePrecoPct)}</div><div class="sub">sobre o preço sugerido (${fmtBRL(resultado.preco)})</div></div>
        <div class="kpi-tile"><div class="lbl">Margem de contribuição</div><div class="val">${fmtBRL(resultado.margemContribuicaoUnit)}</div></div>
      </div>

      ${resultado.pontoEquilibrioUnidades ? `<div class="note-box" style="margin-top:14px;"><span class="icon">ℹ️</span><span>Ponto de equilíbrio: considerando os custos fixos cadastrados, seriam necessárias aproximadamente <b>${Math.ceil(resultado.pontoEquilibrioUnidades)} execuções/mês</b> (≈ ${fmtBRL(resultado.pontoEquilibrioReceita)}) só deste serviço para cobrir os custos fixos, caso ele fosse o único vendido.</span></div>` : ''}

      ${resultado.comparacaoPrecoAtual ? `
        <div class="card-header" style="margin-top:20px;"><h2 style="font-size:15px;">Preço atual x preço sugerido</h2></div>
        <div class="result-grid">
          <div class="kpi-tile"><div class="lbl">Preço atual</div><div class="val">${fmtBRL(resultado.comparacaoPrecoAtual.precoAtual)}</div><div class="sub">margem ${fmtPct(resultado.comparacaoPrecoAtual.margemAtualPct)} sobre o custo · ${fmtPct(resultado.comparacaoPrecoAtual.margemAtualSobrePrecoPct)} sobre o preço</div></div>
          <div class="kpi-tile"><div class="lbl">Preço sugerido</div><div class="val">${fmtBRL(resultado.preco)}</div><div class="sub">margem ${fmtPct(resultado.margemPct)} sobre o custo · ${fmtPct(resultado.margemSobrePrecoPct)} sobre o preço</div></div>
          <div class="kpi-tile">
            <div class="lbl">Diferença</div>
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
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pfs_precomercadomin" value="${servico.precoMercadoMin??''}" onchange="atualizarPrecoMercadoServico('${servico.id}','Min', this.value)"></div>
        </div>
        <div class="field">
          <label>Maior preço da concorrência</label>
          <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="pfs_precomercadomax" value="${servico.precoMercadoMax??''}" onchange="atualizarPrecoMercadoServico('${servico.id}','Max', this.value)"></div>
        </div>
      </div>
      ${(servico.precoMercadoMin!=null || servico.precoMercadoMax!=null) ? `<div class="note-box info"><span class="icon">ℹ️</span><span>${_fraseAnaliseMercadoPreco(resultado.preco, servico.precoMercadoMin, servico.precoMercadoMax)}</span></div>` : ''}
      `}
    </div>
  `;
}

function atualizarMargemServico(id, valor){
  const v = parseFloat(valor);
  Store.updateServico(id, { margemDesejadaPct: isNaN(v) ? 0 : v });
  App.rerender();
}
function atualizarPrecoAtualServico(id, valor){
  const v = valor==='' ? null : parseFloat(valor);
  Store.updateServico(id, { valor: (v==null || isNaN(v)) ? 0 : v });
  App.rerender();
}
/** Ajuste de metodologia — custo fixo oficial (ver sql/020). Campo vazio
 * (valor==='') volta a usar o rateio automático (null no banco). */
function atualizarCustoFixoRateadoServico(id, valor){
  const v = (valor===''||valor==null) ? null : parseFloat(valor);
  Store.updateServico(id, { custoFixoRateado: (v==null || isNaN(v)) ? null : v });
  App.rerender();
}
function atualizarPosicionamentoServico(id, valor){
  const v = parseFloat(valor);
  Store.updateServico(id, { posicionamentoPct: isNaN(v) ? 0 : v });
  App.rerender();
}
/** campo: 'Min' ou 'Max' — atualiza precoMercadoMin/precoMercadoMax. */
function atualizarPrecoMercadoServico(id, campo, valor){
  const v = valor==='' ? null : parseFloat(valor);
  const dados = {};
  dados['precoMercado'+campo] = (v==null || isNaN(v)) ? null : v;
  Store.updateServico(id, dados);
  App.rerender();
}
