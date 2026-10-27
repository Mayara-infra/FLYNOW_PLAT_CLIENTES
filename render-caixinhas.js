/* =====================================================================
   FLYNOW GESTÃO — Tela: 4 Caixinhas (Etapa 5, Ajuste 6)
   ---------------------------------------------------------------------
   ⚠️ IMPORTANTE (metodologia FLYNOW — Documento 03 / Metodologia de
   Crescimento): "o assistente não deve inventar percentuais ou regras
   para as quatro caixinhas". A estrutura oficial (nomes, percentuais,
   critérios) ainda não foi formalmente documentada pela FLYNOW. Por
   isso, nesta tela:
     - Os 4 nomes fixos (Operacional, Investimento, Reserva de
       Emergência, Pró-labore) foram pedidos diretamente pela usuária —
       não foram sugeridos pelo sistema.
     - O percentual de cada caixinha começa em branco e NUNCA tem valor
       padrão ou sugestão automática — é sempre digitado e salvo pelo
       próprio usuário, igual já acontece com Meta e Reserva.
     - Salvar os percentuais é bloqueado até que os 4 somem exatamente
       100% (regra escolhida explicitamente pela usuária).
     - O "valor da semana" a dividir vem automaticamente da soma das
       Entradas reais já cadastradas na semana selecionada
       (Calc.resumoSemana) — esse continua sendo o valor sugerido/padrão,
       pra nunca divergir do que está em Entradas sem o usuário perceber.
       Desde a Fase 4/parte 41, esse valor é EDITÁVEL: a usuária pode
       ajustar o número antes de dividir (ex: já sabe que uma entrada
       ainda não foi lançada, ou quer dividir só uma parte). A edição é
       só daquela sessão/tela (não é salva em lugar nenhum) — muda de
       semana ou recarrega a página e volta a vir automático. Um aviso
       na tela deixa claro quando o valor foi alterado manualmente, com
       um link pra voltar ao automático a qualquer momento.
     - Os lançamentos de caixinha são um controle interno de ALOCAÇÃO do
       dinheiro que já entrou — eles NUNCA criam nem duplicam registros
       nas tabelas reais de Entradas/Saídas.
   ===================================================================== */
const CAIXINHAS_DEF = [
  { tipo:'operacional', nome:'Operacional', ic:'⚙️' },
  { tipo:'investimento', nome:'Investimento', ic:'📈' },
  { tipo:'reserva_emergencia', nome:'Reserva de Emergência', ic:'🛟' },
  { tipo:'pro_labore', nome:'Pró-labore', ic:'👤' }
];

function renderCaixinhas(root){
  const state = Store.get();
  if(!window._semanaCaixinhas) window._semanaCaixinhas = Calc.semanaAtualISO();
  const semana = window._semanaCaixinhas;
  const intervalo = Calc.semanaISOParaIntervalo(semana);
  const resumoSemana = intervalo ? Calc.resumoSemana(state.entradas, state.saidas, intervalo.inicio, intervalo.fim) : null;
  const valorSemanaAuto = resumoSemana ? resumoSemana.totalEntradas : 0;
  // Fase 4/parte 41: valor editável — se a usuária alterou o número pra
  // esta mesma semana (sessão atual, nunca salvo), usa o valor dela;
  // senão, usa o automático (soma das Entradas reais). Ver comentário no
  // topo do arquivo.
  const temOverride = window._cxValorSemanaOverride && window._cxValorSemanaOverride.semana === semana;
  const valorSemana = temOverride ? window._cxValorSemanaOverride.valor : valorSemanaAuto;

  const percentuais = {};
  CAIXINHAS_DEF.forEach(c=>{
    const item = Store.getCaixinha(c.tipo);
    percentuais[c.tipo] = item ? item.percentual : null;
  });
  const somaPct = CAIXINHAS_DEF.reduce((s,c)=> s + (percentuais[c.tipo]||0), 0);
  const percentuaisCompletos = CAIXINHAS_DEF.every(c=>percentuais[c.tipo]!=null);
  const somaValida = percentuaisCompletos && Math.abs(somaPct-100) < 0.01;
  const jaDividida = Store.semanaJaDividida(semana);

  root.innerHTML = `
    <div class="note-box info">
      <span class="icon">ℹ️</span>
      <span>A metodologia oficial das 4 caixinhas (percentuais, regras de uso) ainda não foi formalizada pela FLYNOW — por isso o sistema nunca sugere ou preenche percentuais sozinho. Os percentuais abaixo são sempre os que você digitou e salvou. A divisão da semana entre as caixinhas é só uma forma de organizar o dinheiro que já entrou — <b>não duplica</b> suas Entradas. Já uma retirada (saída) de qualquer caixinha <b>gera automaticamente uma Saída real</b>, para aparecer no seu fluxo de caixa.</span>
    </div>

    <div class="card">
      <div class="card-header"><h2>Percentuais de cada caixinha</h2><p>Os 4 percentuais precisam somar exatamente 100% para poder salvar.</p></div>
      <div class="form-grid">
        ${CAIXINHAS_DEF.map(c=>`
          <div class="field">
            <label>${c.ic} ${c.nome} (%)</label>
            <input type="number" min="0" max="100" step="0.01" id="cx_pct_${c.tipo}" value="${percentuais[c.tipo]??''}" placeholder="0" oninput="_cxAtualizarSoma()">
          </div>
        `).join('')}
      </div>
      <p style="margin-top:8px;font-size:13.5px;">Soma atual: <b id="cx_somaPct">${fmtPct(somaPct,2)}</b> <span id="cx_somaAviso" style="color:var(--erro);margin-left:8px;${somaValida?'display:none;':''}">precisa somar exatamente 100% para salvar</span></p>
      <div class="actions" style="margin-top:8px;">
        <button class="btn btn-primary" id="cx_btnSalvarPct" onclick="salvarPercentuaisCaixinhas()" ${somaValida?'':'disabled'}>Salvar percentuais</button>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2>Dividir a semana entre as caixinhas</h2><p>O valor da semana vem automaticamente da soma das suas Entradas reais no período, mas pode ser ajustado antes de dividir.</p></div>
      <div class="field" style="max-width:220px;">
        <label>Semana</label>
        <input type="week" id="cx_semana" value="${semana}" onchange="mudarSemanaCaixinhas()">
      </div>
      ${intervalo ? `<p class="small-muted" style="margin-top:6px;">Período: ${fmtData(intervalo.inicio+'T00:00:00')} a ${fmtData(intervalo.fim+'T00:00:00')}</p>` : ''}
      <div class="field" style="max-width:220px;margin-top:10px;">
        <label>Entradas da semana (valor a dividir)</label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0" step="0.01" id="cx_valorSemana" value="${valorSemana.toFixed(2)}" onchange="alterarValorSemanaCaixinha(this.value)"></div>
      </div>
      ${temOverride
        ? `<p class="small-muted" style="margin-top:6px;">Valor alterado manualmente (o automático, pela soma das Entradas reais, é ${fmtBRL(valorSemanaAuto)}). <a href="#" onclick="restaurarValorSemanaAutomatico();return false;">Usar o valor automático</a></p>`
        : `<p class="small-muted" style="margin-top:6px;">Sugerido automaticamente a partir das Entradas reais desta semana — edite se precisar.</p>`}
      ${jaDividida ? `<div class="note-box warn" style="margin-top:10px;"><span class="icon">⚠️</span><span>Esta semana já teve uma divisão registrada antes. Dividir de novo gera novos lançamentos somados aos anteriores (não substitui).</span></div>` : ''}
      <div class="actions" style="margin-top:10px;">
        <button class="btn btn-primary" onclick="dividirSemanaCaixinhas()" ${(!somaValida || valorSemana<=0)?'disabled':''}>Dividir esta semana entre as caixinhas</button>
      </div>
      ${!somaValida ? `<p class="small-muted" style="margin-top:6px;">Defina e salve os percentuais (somando 100%) antes de dividir.</p>` : ''}
      ${somaValida && valorSemana<=0 ? `<p class="small-muted" style="margin-top:6px;">${temOverride ? 'Informe um valor maior que zero para dividir.' : 'Nenhuma Entrada registrada nesta semana ainda — pode digitar um valor acima se quiser dividir mesmo assim.'}</p>` : ''}
    </div>

    <!-- Fase 4, parte 94 — pedido da usuária: "quero que as caixinhas fiquem
         melhor distribuídas na tela, para eu possa ver o detalhamento sem
         arrastar". Cada card da caixinha ficava estreito demais (grid de 4
         colunas) pra caber uma tabela de 5 colunas (Data/Tipo/Valor/
         Descrição/Excluir), e a Descrição — o campo mais importante pra
         entender o lançamento — acabava cortada, exigindo rolagem
         horizontal (overflow-x:auto) pra ler. Trocado por uma lista
         empilhada (.cx-lancamentos): data/tipo/valor/excluir numa linha
         compacta, e a descrição embaixo, em largura cheia do card,
         quebrando linha normalmente — nunca precisa arrastar pros lados
         pra ler, não importa o quão estreito o card fique. -->
    <div class="charts-grid">
      ${CAIXINHAS_DEF.map(c=>{
        const resumo = Calc.saldoCaixinha(state.caixinhasLancamentos, c.tipo);
        return `
        <div class="card">
          <div class="card-header"><h2 style="font-size:14.5px;">${c.ic} ${c.nome}</h2><p>${percentuais[c.tipo]!=null?fmtPct(percentuais[c.tipo],2):'percentual ainda não definido'}</p></div>
          <div class="kpi-tile highlight" style="margin-bottom:10px;"><div class="lbl">Saldo acumulado</div><div class="val">${fmtBRL(resumo.saldo)}</div></div>
          <div class="small-muted" style="margin-bottom:8px;">Entradas: ${fmtBRL(resumo.totalEntradas)} · Saídas: ${fmtBRL(resumo.totalSaidas)}</div>
          <button class="btn btn-secondary btn-sm" onclick="abrirRetiradaCaixinha('${c.tipo}')">− Registrar retirada</button>
          ${resumo.lancamentos.length===0 ? `<p class="small-muted" style="margin-top:10px;">Nenhum lançamento ainda.</p>` : `
          <div class="cx-lancamentos">
            ${resumo.lancamentos.slice(0,10).map(l=>`
              <div class="cx-lancamento-item">
                <div class="cx-lancamento-topo">
                  <span class="badge ${l.tipo==='entrada'?'badge-verde':'badge-alerta'}">${l.tipo}</span>
                  <span class="cx-lancamento-data">${fmtData(l.data+'T00:00:00')}</span>
                  <span class="cx-lancamento-valor">${fmtBRL(l.valor)}</span>
                  <button class="btn-icon" onclick="excluirLancamentoCaixinha('${l.id}')" title="Excluir lançamento">🗑️</button>
                </div>
                <div class="cx-lancamento-desc">${escapeHtml(l.descricao)||'—'}</div>
              </div>
            `).join('')}
          </div>
          ${resumo.lancamentos.length>10 ? `<p class="small-muted" style="margin-top:6px;">Mostrando os 10 mais recentes de ${resumo.lancamentos.length}.</p>` : ''}
          `}
        </div>
      `;}).join('')}
    </div>
  `;
}

function _cxAtualizarSoma(){
  let soma = 0;
  const valores = {};
  CAIXINHAS_DEF.forEach(c=>{
    const el = document.getElementById(`cx_pct_${c.tipo}`);
    const v = el ? parseFloat(el.value) : NaN;
    valores[c.tipo] = isNaN(v) ? null : v;
    soma += isNaN(v) ? 0 : v;
  });
  const spanSoma = document.getElementById('cx_somaPct');
  if(spanSoma) spanSoma.textContent = fmtPct(soma,2);
  const valida = CAIXINHAS_DEF.every(c=>valores[c.tipo]!=null) && Math.abs(soma-100)<0.01;
  const aviso = document.getElementById('cx_somaAviso');
  if(aviso) aviso.style.display = valida ? 'none' : '';
  const btn = document.getElementById('cx_btnSalvarPct');
  if(btn) btn.disabled = !valida;
}

function salvarPercentuaisCaixinhas(){
  const percentuais = {};
  let soma = 0;
  let completos = true;
  CAIXINHAS_DEF.forEach(c=>{
    const v = parseFloat(document.getElementById(`cx_pct_${c.tipo}`).value);
    if(isNaN(v)){ completos = false; percentuais[c.tipo] = null; }
    else{ percentuais[c.tipo] = v; soma += v; }
  });
  if(!completos || Math.abs(soma-100) >= 0.01){
    showToast('Os 4 percentuais precisam ser preenchidos e somar exatamente 100%.', 'erro');
    return;
  }
  Store.salvarPercentuaisCaixinhas(percentuais);
  App.rerender();
  showToast('Percentuais salvos.');
}

function mudarSemanaCaixinhas(){
  const v = document.getElementById('cx_semana').value;
  if(v) window._semanaCaixinhas = v;
  // Trocar de semana sempre volta a mostrar o valor automático — a edição
  // manual vale só pra semana em que foi feita.
  window._cxValorSemanaOverride = null;
  App.rerender();
}

/** Fase 4/parte 41: usuária pode digitar um valor diferente do automático
 * pra semana atual (ex: sabe que falta lançar uma Entrada, ou quer dividir
 * só parte do valor). Não é salvo em lugar nenhum — só nesta tela/sessão;
 * mudar de semana ou recarregar a página volta ao automático. */
function alterarValorSemanaCaixinha(valorStr){
  const semana = window._semanaCaixinhas;
  const v = parseFloat(String(valorStr).replace(',', '.'));
  window._cxValorSemanaOverride = { semana, valor: isNaN(v) || v<0 ? 0 : v };
  App.rerender();
}

function restaurarValorSemanaAutomatico(){
  window._cxValorSemanaOverride = null;
  App.rerender();
  showToast('Valor voltou a vir automaticamente da soma das Entradas da semana.');
}

function dividirSemanaCaixinhas(){
  const state = Store.get();
  const semana = window._semanaCaixinhas;
  const intervalo = Calc.semanaISOParaIntervalo(semana);
  if(!intervalo) return;
  const resumo = Calc.resumoSemana(state.entradas, state.saidas, intervalo.inicio, intervalo.fim);
  const valorSemanaAuto = resumo.totalEntradas;
  const temOverride = window._cxValorSemanaOverride && window._cxValorSemanaOverride.semana === semana;
  const valorSemana = temOverride ? window._cxValorSemanaOverride.valor : valorSemanaAuto;
  if(valorSemana<=0){ showToast('Informe um valor maior que zero para dividir.', 'erro'); return; }

  const completos = CAIXINHAS_DEF.every(c=>{ const it=Store.getCaixinha(c.tipo); return it && it.percentual!=null; });
  const somaPct = Calc.somaPercentuaisCaixinhas(state.caixinhas);
  if(!completos || Math.abs(somaPct-100)>=0.01){
    showToast('Salve os percentuais das 4 caixinhas (somando 100%) antes de dividir.', 'erro');
    return;
  }

  if(Store.semanaJaDividida(semana)){
    if(!confirmar(`A semana ${semana} já teve uma divisão registrada antes. Dividir de novo vai somar novos lançamentos aos que já existem (não substitui). Continuar?`)) return;
  }

  const hoje = new Date().toISOString().substring(0,10);
  // Fase 4/parte 41: se o valor foi ajustado manualmente (diferente do
  // automático), fica registrado na descrição do lançamento, pra nunca
  // ficar confuso depois porque o total das caixinhas não bate com a
  // soma das Entradas da semana.
  const notaAjuste = temOverride ? ` — valor ajustado manualmente para ${fmtBRL(valorSemana)} (automático seria ${fmtBRL(valorSemanaAuto)})` : '';
  CAIXINHAS_DEF.forEach(c=>{
    const item = Store.getCaixinha(c.tipo);
    const valorCaixinha = Calc.arredonda(valorSemana * (Number(item.percentual)/100));
    if(valorCaixinha<=0) return;
    Store.addLancamentoCaixinha({
      caixinhaTipo: c.tipo, tipo:'entrada', valor: valorCaixinha, data: hoje,
      descricao: `Divisão da semana ${semana} (${intervalo.inicio} a ${intervalo.fim})${notaAjuste}`,
      semanaOrigem: semana
    });
  });
  App.rerender();
  showToast('Semana dividida entre as 4 caixinhas.');
}

function abrirRetiradaCaixinha(tipo){
  const def = CAIXINHAS_DEF.find(c=>c.tipo===tipo);
  const hoje = new Date().toISOString().substring(0,10);
  Modal.openCustom(`
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Retirada — ${def.nome}</h3>
    <div class="form-grid single">
      <div class="field"><label>Data <span class="req">*</span></label><input type="date" id="cxr_data" value="${hoje}"></div>
      <div class="field">
        <label>Valor <span class="req">*</span></label>
        <div class="prefix-wrap"><span class="prefix">R$</span><input type="number" min="0.01" step="0.01" id="cxr_valor" placeholder="0,00"></div>
      </div>
      <div class="field"><label>Descrição</label><input type="text" id="cxr_descricao" placeholder="Opcional"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="salvarRetiradaCaixinha('${tipo}')">Salvar</button>
    </div>
  `);
}

function salvarRetiradaCaixinha(tipo){
  const def = CAIXINHAS_DEF.find(c=>c.tipo===tipo);
  const data = document.getElementById('cxr_data').value;
  const valor = numInput('cxr_valor');
  const dataInvalida = !data;
  const valorInvalido = valor<=0;
  setErro('cxr_data', dataInvalida);
  setErro('cxr_valor', valorInvalido);
  if(dataInvalida || valorInvalido){ showToast('Verifique os campos destacados.', 'erro'); return; }
  Store.addLancamentoCaixinha({
    caixinhaTipo: tipo, tipo:'saida', valor, data,
    descricao: txtInput('cxr_descricao'),
    caixinhaNome: def ? def.nome : tipo
  });
  Modal.closeCustom();
  App.rerender();
  showToast('Retirada registrada — uma Saída real também foi criada em Saídas.');
}

function excluirLancamentoCaixinha(id){
  if(!confirmar('Excluir este lançamento da caixinha? A Saída real gerada por ele (se houver) NÃO é apagada — fica só sem o vínculo com a caixinha, para nunca sumir dinheiro do seu fluxo de caixa sem você decidir isso em Saídas.')) return;
  Store.removeLancamentoCaixinha(id);
  App.rerender();
}
