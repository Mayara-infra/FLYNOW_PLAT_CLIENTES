/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Tela: Custos Fixos
   ---------------------------------------------------------------------
   Fase 4/parte 42 — pedido da usuária: "quero que quando eu cadastre os
   custos fixos nas categorias, já puxe em planejado x realizado em lista
   suspensa, para não digitar novamente e também nos custos fixos para
   colocar só o valor." Até aqui, o campo "Categoria" era um texto livre
   (com sugestões fixas em CATEGORIAS_CUSTO_FIXO_SUGESTOES, sem nenhuma
   relação com o resto do sistema) — cadastrar "Aluguel" aqui e "Aluguel"
   de novo em Planejado x Realizado eram duas coisas completamente
   desligadas, obrigando a digitar/redigitar o mesmo valor duas vezes.
   Agora o campo é uma lista suspensa de verdade com as categorias de
   SAÍDA já cadastradas (Store.obterOuCriarCategoriaSaidaPorNome cria uma
   nova na hora, se for preciso) — e o valor mensal de cada custo fixo
   passa a somar automaticamente no "Planejado" da categoria vinculada,
   em Planejado x Realizado, sem precisar definir esse valor de novo lá
   (ver Calc.custosFixosPorCategoria e Calc.planejadoXRealizado).
   ===================================================================== */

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
  // Fase 4/parte 43 — pedido da usuária: "PRECISO QUE ESSA DATA SEJA UM DIA
  // FIXO NO MES E SEJA ALERTADO MENSALMENTE." Quem já migrou (diaVencimento
  // preenchido) mostra "Todo dia D" + o badge calculado a partir da PRÓXIMA
  // ocorrência (Calc.diasParaProximoVencimentoDiaFixo — nunca "atrasado",
  // já rola pro mês seguinte sozinho). Quem ainda não migrou continua vendo
  // a data única antiga, no mesmo formato de sempre (incluindo "atrasado").
  const infoVencimento = (c)=>{
    if(c.diaVencimento){
      const diffDias = Calc.diasParaProximoVencimentoDiaFixo(c.diaVencimento);
      const perto = diffDias!=null && diffDias<=7;
      const texto = diffDias===0 ? 'vence hoje' : `em ${diffDias}d`;
      return `Todo dia ${c.diaVencimento}${perto ? ` <span class="badge badge-alerta" title="Lembrete de pagamento">${texto}</span>` : ''}`;
    }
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
  const state = Store.get();
  const item = id ? state.custosFixos.find(c=>c.id===id) : null;
  const categoriasSaida = state.categorias.filter(c=>c.tipo==='saida' && !c.transferencia).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  // Ficha já vinculada a uma categoria de verdade (categoriaId) usa ela
  // direto. Custo fixo cadastrado ANTES desta entrega só tem o texto livre
  // "categoria" — tenta achar uma categoria de saída já existente com o
  // mesmo nome (sem diferenciar maiúsculas/acentos de caixa); se achar,
  // pré-seleciona ela (e ao salvar de novo, mesmo sem mudar nada, o
  // vínculo passa a existir); se não achar, cai em "+ Nova categoria" com
  // o texto antigo já preenchido, pronto pra criar/ligar ao salvar.
  let categoriaIdAtual = item ? item.categoriaId : null;
  if(item && !categoriaIdAtual && item.categoria){
    const achada = categoriasSaida.find(c=>c.nome.trim().toLowerCase()===item.categoria.trim().toLowerCase());
    if(achada) categoriaIdAtual = achada.id;
  }
  // Fase 4/parte 43 — mesma lógica de migração-ao-editar da categoria acima,
  // agora pro vencimento: custo fixo cadastrado ANTES desta entrega só tem
  // a data única antiga (dataVencimento). Ao abrir pra editar, extrai o dia
  // do mês dessa data antiga e já pré-preenche o novo campo "Dia do
  // vencimento" com ele — ao salvar (mesmo sem mexer em mais nada), o
  // registro migra sozinho pro dia fixo, sem precisar digitar de novo.
  let diaVencimentoAtual = item ? item.diaVencimento : null;
  if(item && !diaVencimentoAtual && item.dataVencimento){
    diaVencimentoAtual = new Date(item.dataVencimento+'T00:00:00').getDate();
  }
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>${item?'Editar':'Novo'} custo fixo</h3>
    <div class="form-grid single">
      <div class="field">
        <label>Categoria</label>
        <select id="cf_categoriaSelect" onchange="_cfToggleNovaCategoria()">
          ${categoriasSaida.map(c=>`<option value="${c.id}" ${categoriaIdAtual===c.id?'selected':''}>${escapeHtml(c.nome)}</option>`).join('')}
          <option value="__nova__" ${!categoriaIdAtual?'selected':''}>+ Nova categoria de saída...</option>
        </select>
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">Mesma lista de categorias de saída de Planejado x Realizado — o valor mensal deste custo fixo passa a somar automaticamente no planejado dela, sem digitar de novo lá.</span></span>
      </div>
      <div class="field" id="cf_novaCategoriaWrap" style="${categoriaIdAtual?'display:none;':''}">
        <label>Nome da nova categoria de saída</label>
        <input type="text" id="cf_categoriaNova" value="${item && !categoriaIdAtual ? escapeHtml(item.categoria) : ''}" placeholder="Ex: Aluguel">
        <span class="error-msg">Informe o nome da categoria.</span>
      </div>
      <div class="field"><label>Descrição</label><input type="text" id="cf_descricao" value="${item?escapeHtml(item.descricao):''}" placeholder="Opcional"></div>
      <div class="field">
        <label>Valor mensal <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="cf_valor" value="${item?item.valorMensal:''}" placeholder="0,00"></div>
        <span class="error-msg">Informe um valor válido (maior ou igual a zero).</span>
      </div>
      <div class="field">
        <label>Dia do vencimento <span style="font-weight:400;color:var(--texto-fraco)">(opcional)</span></label>
        <input type="number" min="1" max="31" step="1" id="cf_diaVencimento" value="${diaVencimentoAtual!=null?diaVencimentoAtual:''}" placeholder="Ex: 10">
        <span class="campo-ajuda" tabindex="0"><span class="campo-ajuda-icone" aria-hidden="true">?</span><span class="campo-ajuda-texto" role="tooltip">O dia do mês em que este custo fixo normalmente vence (1 a 31) — todo mês. Você recebe um lembrete quando faltar 7 dias ou menos para o próximo vencimento (em Análise Gerencial e no Dashboard). O sistema calcula sozinho a próxima data a cada mês; não precisa mais atualizar nada depois de pagar.</span></span>
        <span class="error-msg">Informe um dia válido, de 1 a 31.</span>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarCustoFixo(${item?`'${item.id}'`:'null'})">Salvar</button>
    </div>
  `;
  Modal.openCustom(html);
}
/** Mostra/esconde o campo de texto pra criar uma categoria de saída nova, conforme o seletor de Categoria. */
function _cfToggleNovaCategoria(){
  const sel = document.getElementById('cf_categoriaSelect');
  const wrap = document.getElementById('cf_novaCategoriaWrap');
  if(wrap) wrap.style.display = (sel && sel.value==='__nova__') ? '' : 'none';
}
function salvarCustoFixo(id){
  const valor = numInput('cf_valor');
  if(valor<0 || document.getElementById('cf_valor').value===''){ setErro('cf_valor', true); showToast('Informe um valor válido.', 'erro'); return; }
  const selecionado = document.getElementById('cf_categoriaSelect').value;
  let categoriaObj;
  if(selecionado==='__nova__'){
    const nomeNovo = txtInput('cf_categoriaNova');
    if(!nomeNovo){ setErro('cf_categoriaNova', true); showToast('Informe o nome da categoria.', 'erro'); return; }
    categoriaObj = Store.obterOuCriarCategoriaSaidaPorNome(nomeNovo);
  }else{
    categoriaObj = Store.getCategoria(selecionado);
  }
  if(!categoriaObj){ showToast('Escolha ou crie uma categoria.', 'erro'); return; }
  // Fase 4/parte 43 — "Dia do vencimento" (1-31) substitui a antiga data
  // única no formulário. Não mexe no campo antigo (dataVencimento) do
  // registro — se ainda existir, fica só como histórico, sem efeito, já
  // que diaVencimento passa a valer em tudo (lista e alertas) assim que
  // preenchido.
  const diaVencimentoRaw = txtInput('cf_diaVencimento');
  let diaVencimento = null;
  if(diaVencimentoRaw !== ''){
    diaVencimento = parseInt(diaVencimentoRaw, 10);
    if(!Number.isInteger(diaVencimento) || diaVencimento<1 || diaVencimento>31){
      setErro('cf_diaVencimento', true); showToast('Informe um dia válido, de 1 a 31.', 'erro'); return;
    }
  }
  const dados = { categoria: categoriaObj.nome, categoriaId: categoriaObj.id, descricao: txtInput('cf_descricao'), valorMensal: valor, diaVencimento };
  if(id) Store.updateCustoFixo(id, dados); else Store.addCustoFixo(dados);
  Modal.closeCustom();
  App.rerender();
  showToast('Custo fixo salvo — o valor já aparece automaticamente em Planejado x Realizado.');
}
function excluirCustoFixo(id){
  if(!confirmar('Excluir este custo fixo?')) return;
  Store.removeCustoFixo(id);
  App.rerender();
}
