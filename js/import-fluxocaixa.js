/* =====================================================================
   FLYNOW GESTÃO — Importação de relatório de Fluxo de Caixa (Entradas/Saídas)
   ---------------------------------------------------------------------
   Pedido da usuária: "eu quero que algum botão no sistema de fluxo de
   caixa onde eu posso colocar o relatorio de entradas e saidas (que
   pode ser de outro sistema) e cadastrar automaticamente no nosso
   sistema, com todos os dados". Ela mandou um relatório real (PDF de
   vendas de outro sistema/POS usado pela Donana) e confirmou, quando
   perguntada:
     - Formatos aceitos: PDF, Excel e CSV.
     - Cada linha: analisar se é entrada ou saída (não assumir um tipo
       fixo pro arquivo inteiro), e cliente não identificado vira o
       texto "(não informado)".
     - Duplicidade: detectar pelo ID da linha e pular os repetidos.
     - O sistema de origem distingue Venda(entrada) e Saída.

   Decisão de projeto (avisada a ela na entrega): cada linha do
   relatório vira um lançamento financeiro simples (Entrada ou Saída),
   não uma "Venda" com produto — porque o relatório de origem não traz
   o detalhamento de itens/produto por linha, e inventar um produto pra
   encaixar seria arriscar dado que a usuária não confirmou (mesmo
   princípio de "nunca inventar/adulterar dado financeiro" já usado no
   resto do sistema — ver README, seção 17.4).

   FORMATOS SUPORTADOS:
     - PDF: por enquanto só o layout "Relatório de Vendas" já validado
       com um arquivo real da usuária (colunas ID, Data, Hora, Cliente,
       Forma de pagamento, Total, Itens, Status — extraído via pdf.js
       agrupando o texto por linha/coordenada Y). Layout diferente é
       recusado com uma mensagem clara pedindo um exemplo, em vez de
       tentar adivinhar e arriscar importar valor errado.
     - Excel/CSV: qualquer planilha, com uma tela de mapeamento de
       colunas (mesmo padrão de js/import-produtos.js) — a usuária
       confere/ajusta qual coluna é qual antes de importar.

   FLUXO (dentro do mesmo modal):
     1. Upload — escolhe o arquivo (PDF já vai direto pra conferência;
        Excel/CSV passa pelo mapeamento de colunas primeiro).
     2. Mapeamento (só Excel/CSV) — confere qual coluna é Data, Valor,
        Tipo, Forma de pagamento, Cliente/Fornecedor, Descrição, Status
        e Referência/ID externo.
     3. Conferência — uma linha por lançamento, com Tipo (Entrada/Saída)
        editável, uma caixinha "Importar" (desmarcada em linhas já
        importadas antes ou com status diferente de "Paga"/concluída) e
        um selo comparando o total lido no arquivo (quando o PDF traz
        essa informação) com a soma das linhas encontradas.
     4. Resultado — quantas entradas/saídas entraram, quantas foram
        puladas por duplicidade, quantas ficaram de fora por não
        estarem marcadas, e quantas linhas deram erro.

   Cada linha marcada passa por Store.importarLancamentosFluxoCaixa,
   que usa addEntrada/addSaida — as mesmas funções do cadastro manual —
   então nenhuma regra de negócio é duplicada aqui.

   Ajuste: a usuária relatou que um relatório "leu, mas não importou as
   saídas" — na real, as saídas TINHAM sido importadas certinho, só que
   (a) a tela sempre voltava pra Entradas ao clicar "Concluir", mesmo
   quando a importação foi aberta a partir de Saídas, e (b) o filtro de
   mês/ano de cada tela é independente e não acompanhava a data do
   relatório importado — então, se o relatório era de um dia/mês
   diferente do que a tela estava mostrando, os lançamentos existiam
   mas ficavam fora de vista. Corrigido: `abrirImportarFluxoCaixa`
   guarda de qual tela veio (`telaOrigem`), "Concluir" volta pra essa
   tela, e a confirmação da importação ajusta `window._filtroEntradas`/
   `window._filtroSaidas` pra já mostrar o período que acabou de entrar.
   ===================================================================== */

/** Campos que sabemos preencher a partir de uma planilha de fluxo de caixa. */
const CAMPOS_IMPORTACAO_FLUXOCAIXA = [
  { campo:'data', label:'Data', obrigatorio:true, keywords:['data'] },
  { campo:'valor', label:'Valor', obrigatorio:true, keywords:['valor total','total','valor'] },
  { campo:'tipo', label:'Tipo (Entrada/Saída)', keywords:['tipo de lancamento','tipo lancamento','tipo'] },
  { campo:'formaPagamento', label:'Forma de pagamento', keywords:['forma de pagamento','forma pagamento','pagamento'] },
  { campo:'nome', label:'Cliente / Fornecedor', keywords:['cliente','fornecedor','nome'] },
  { campo:'descricao', label:'Descrição', keywords:['descricao','item','itens','observacao','obs'] },
  { campo:'status', label:'Status', keywords:['status','situacao'] },
  { campo:'referenciaExterna', label:'ID / Referência externa', keywords:['id externo','referencia','codigo','id'] }
];

/** Tenta adivinhar, pra cada campo nosso, qual coluna da planilha corresponde. */
function _sugerirMapeamentoFluxoCaixa(headers){
  const normalizados = headers.map(_normalizarTextoImportacao);
  const usados = new Set();
  const mapeamento = {};
  CAMPOS_IMPORTACAO_FLUXOCAIXA.forEach(({campo, keywords})=>{
    let melhorIdx = -1;
    for(const kw of keywords){
      const idx = normalizados.findIndex((h,i)=> !usados.has(i) && h.includes(kw));
      if(idx!==-1){ melhorIdx = idx; break; }
    }
    mapeamento[campo] = melhorIdx;
    if(melhorIdx!==-1) usados.add(melhorIdx);
  });
  return mapeamento;
}

/** Interpreta o texto de uma coluna "Tipo" — null quando não dá pra saber (usa o padrão escolhido). */
function _classificarTipoFluxoCaixa(valor){
  const s = _normalizarTextoImportacao(valor);
  if(!s) return null;
  if(s.includes('saida') || s.includes('despesa') || s.includes('pagamento')) return 'saida';
  if(s.includes('venda') || s.includes('entrada') || s.includes('receb')) return 'entrada';
  return null;
}

/** Converte data de célula de planilha (Date, "dd/mm/yyyy", "yyyy-mm-dd" ou serial do Excel) pra "yyyy-mm-dd", ou null. */
function _parseDataFluxoCaixa(valor){
  if(valor==null || valor==='') return null;
  if(valor instanceof Date && !isNaN(valor)) return valor.toISOString().substring(0,10);
  const s = String(valor).trim();
  let m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if(m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(m) return `${m[1]}-${m[2]}-${m[3]}`;
  const n = Number(s);
  if(!isNaN(n) && n>20000 && n<80000){
    const d = new Date(Math.round((n-25569)*86400*1000));
    if(!isNaN(d)) return d.toISOString().substring(0,10);
  }
  return null;
}

function _dataBrParaIso(s){
  const m = String(s||'').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/**
 * Extrai as linhas de um PDF, reconhecendo dois layouts já validados com
 * arquivos reais da usuária (outros layouts são recusados com aviso, em
 * vez de arriscar adivinhar):
 *
 * 1. "Relatório de Vendas" — ID, Data, Hora, Cliente, Forma de pagamento,
 *    Total, Itens, Status. Só entradas (ou só saídas, se o título disser
 *    "Relatório de Saídas"/"de Despesas").
 * 2. "Entradas e Saídas Listagem" — um extrato do caixa do dia, com ID,
 *    Data+Hora, Referência (texto livre — "Venda", "Sangria", "Taxa
 *    delivery"...), Valor (pode vir NEGATIVO pra indicar saída — nesse
 *    layout o sinal do valor é quem manda, não o texto do Tipo) e Tipo.
 *    Linhas de controle de caixa (`aberturacaixa`/`fechamentocaixa`) não
 *    são lançamentos de verdade — são só marcadores de abertura/fechamento
 *    do caixa físico — e ficam de fora, contadas à parte pra nunca
 *    desaparecerem silenciosamente do resultado.
 *
 * Usa pdf.js pra pegar cada pedaço de texto com sua posição (x,y), agrupa
 * por linha (mesma altura Y) e junta em ordem da esquerda pra direita —
 * porque o PDF não guarda "linhas de tabela", só texto solto posicionado.
 */
async function _extrairLinhasPdfRelatorio(arrayBuffer){
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js?v=30';
  const doc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  const linhasTexto = [];
  let tituloTexto = '';
  for(let p=1; p<=doc.numPages; p++){
    const pg = await doc.getPage(p);
    const content = await pg.getTextContent();
    const items = content.items
      .map(it => ({ str: it.str, x: it.transform[4], y: it.transform[5] }))
      .filter(it => it.str.trim() !== '');
    if(p===1) tituloTexto = items.map(i=>i.str).join(' ');

    const porY = {};
    items.forEach(it=>{
      const chave = Math.round(it.y*2)/2; // agrupa em blocos de 0.5, tolera pequenas variações de posição
      (porY[chave] ||= []).push(it);
    });
    Object.keys(porY).map(Number).sort((a,b)=>b-a).forEach(y=>{
      const linhaItens = porY[y].sort((a,b)=>a.x-b.x);
      const texto = linhaItens.map(i=>i.str).join(' ').replace(/\s+/g,' ').trim();
      if(texto) linhasTexto.push(texto);
    });
  }

  if(/entradas\s+e\s+sa[ií]das\s+listagem/i.test(tituloTexto)){
    return _extrairLayoutListagemDiaria(linhasTexto);
  }
  return _extrairLayoutRelatorioVendas(linhasTexto, tituloTexto);
}

/** Layout 1: "Relatório de Vendas" (ID, Data, Hora, Cliente, Forma de pagamento, Total, Itens, Status). */
function _extrairLayoutRelatorioVendas(linhasTexto, tituloTexto){
  const rowRegex = /^(\d+)\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2})\s+(.+?)\s+(Dinheiro|PIX|Cart[aã]o de D[eé]bito|Cart[aã]o de Cr[eé]dito|Boleto|Transfer[eê]ncia|Fiado)\s+R\$\s*([\d.,]+)\s+(\d+)\s+(\w+)\s*$/;

  const linhas = [];
  let declaredTotal = null;

  linhasTexto.forEach(texto=>{
    const m = texto.match(rowRegex);
    if(m){
      const clienteBruto = m[4].trim();
      const nome = (!clienteBruto || /^n\.?i\.?$/i.test(clienteBruto)) ? '(não informado)' : clienteBruto;
      linhas.push({
        referenciaExterna: m[1],
        data: _dataBrParaIso(m[2]),
        horaDisplay: m[3],
        nome,
        formaPagamento: m[5],
        valor: _parseNumeroImportado(m[6]),
        status: m[8],
        tipo: 'entrada', // ajustado logo abaixo, conforme o título do relatório
        descricao: ''
      });
    }else{
      const tm = texto.match(/Total em Vendas:\s*R\$\s*([\d.,]+)/);
      if(tm) declaredTotal = _parseNumeroImportado(tm[1]);
    }
  });

  const formatoReconhecido = linhas.length > 0;
  let tipoPadrao = 'entrada';
  if(/relat[oó]rio de sa[ií]das/i.test(tituloTexto) || /relat[oó]rio de despesas/i.test(tituloTexto)) tipoPadrao = 'saida';
  linhas.forEach(l=>{ l.tipo = tipoPadrao; });

  return {
    formatoReconhecido, linhas, tipoPadrao, linhasIgnoradasControle: 0,
    declaredTotalEntrada: tipoPadrao==='entrada' ? declaredTotal : null,
    declaredTotalSaida: tipoPadrao==='saida' ? declaredTotal : null
  };
}

/**
 * Layout 2: "Entradas e Saídas Listagem" (extrato do dia). Pedido da
 * usuária ao ver esse relatório: "a saida ta como negativo, acho que no
 * nosso sistema tem entrar posivito pois fica separado" — aqui o TIPO de
 * cada linha vem do SINAL do valor (negativo = saída), não do texto da
 * coluna Tipo (que varia bastante: "venda", "Saída", e os dois marcadores
 * de controle abaixo) — e o valor final é sempre guardado positivo.
 */
function _extrairLayoutListagemDiaria(linhasTexto){
  const rowRegex = /^(\d+)\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{2}:\d{2})\s+(.+?)\s+R\$\s*(-?[\d.,]+)\s+(\S+)\s*$/;
  const TIPOS_DE_CONTROLE_DE_CAIXA = ['aberturacaixa', 'fechamentocaixa']; // não são lançamentos financeiros de verdade

  const linhas = [];
  let linhasIgnoradasControle = 0;
  let declaredTotalEntrada = null;
  let declaredTotalSaida = null;

  linhasTexto.forEach(texto=>{
    const m = texto.match(rowRegex);
    if(m){
      const tipoBruto = _normalizarTextoImportacao(m[6]);
      if(TIPOS_DE_CONTROLE_DE_CAIXA.includes(tipoBruto)){
        linhasIgnoradasControle++;
        return;
      }
      const valorComSinal = _parseNumeroImportado(m[5]);
      if(valorComSinal==null) return;
      linhas.push({
        referenciaExterna: m[1],
        data: _dataBrParaIso(m[2]),
        horaDisplay: m[3],
        nome: '(não informado)', // este layout não traz cliente/fornecedor por linha
        formaPagamento: '',
        valor: Math.abs(valorComSinal),
        status: '',
        tipo: valorComSinal < 0 ? 'saida' : 'entrada',
        descricao: m[4].trim() // "Venda", "Sangria", "Taxa delivery"... vira a descrição do lançamento
      });
    }else{
      const tEnt = texto.match(/Entradas:\s*R\$\s*(-?[\d.,]+)/);
      if(tEnt) declaredTotalEntrada = Math.abs(_parseNumeroImportado(tEnt[1]));
      const tSai = texto.match(/Sa[ií]das:\s*R\$\s*(-?[\d.,]+)/);
      if(tSai) declaredTotalSaida = Math.abs(_parseNumeroImportado(tSai[1]));
    }
  });

  return {
    formatoReconhecido: linhas.length > 0,
    linhas, tipoPadrao: null, linhasIgnoradasControle,
    declaredTotalEntrada, declaredTotalSaida
  };
}

/**
 * Decora as linhas normalizadas com `duplicado` (já existe essa referência no
 * cadastro?) e `incluir` (marcada por padrão?).
 *
 * Ajuste — "quando eu colocar relatorios ele não duplique, substitua": uma
 * linha `duplicado` (mesma referência externa já cadastrada) agora vem
 * MARCADA por padrão (igual a qualquer outra), porque confirmar a
 * importação vai ATUALIZAR o lançamento existente em vez de pulá-lo — ver
 * Store.importarLancamentosFluxoCaixa. O flag `duplicado` continua existindo
 * só pra mostrar o aviso "será atualizado" na tela de conferência.
 */
function _prepararLinhasParaConferencia(linhasBrutas){
  const state = Store.get();
  const refsEntrada = new Set(state.entradas.filter(e=>e.referenciaExterna).map(e=>e.referenciaExterna));
  const refsSaida = new Set(state.saidas.filter(s=>s.referenciaExterna).map(s=>s.referenciaExterna));
  return linhasBrutas.map((l, idx)=>{
    const duplicado = !!l.referenciaExterna && (l.tipo==='saida' ? refsSaida.has(l.referenciaExterna) : refsEntrada.has(l.referenciaExterna));
    const statusNorm = _normalizarTextoImportacao(l.status||'');
    const statusOk = !l.status || /paga|conclu|finaliz/.test(statusNorm);
    return { ...l, idx, duplicado, incluir: statusOk };
  });
}

/**
 * @param {string} [telaOrigem] 'entradas' ou 'saidas' — a tela de onde o botão
 * "⬆️ Importar relatório" foi clicado. Guardado pra, ao terminar (botão
 * "Concluir"), voltar pra ESSA tela em vez de sempre ir pra Entradas — um
 * relatório aberto a partir de Saídas que só trouxe saída não pode deixar a
 * usuária "presa" numa tela de Entradas vazia achando que nada foi importado.
 */
function abrirImportarFluxoCaixa(telaOrigem){
  window._importarFluxoCaixa = {
    etapa: 'upload', headers: [], linhas: [], linhasNormalizadas: [], linhasInvalidas: 0,
    mapeamento: {}, nomeArquivo: '', declaredTotalEntrada: null, declaredTotalSaida: null,
    linhasIgnoradasControle: 0, origem: null, telaOrigem: telaOrigem || 'entradas'
  };
  _renderModalImportarFluxoCaixa();
}

function _renderModalImportarFluxoCaixa(){
  const st = window._importarFluxoCaixa;
  let corpo = '';
  if(st.etapa==='upload') corpo = _htmlImportarFluxoCaixaUpload();
  else if(st.etapa==='mapeamento') corpo = _htmlImportarFluxoCaixaMapeamento();
  else if(st.etapa==='conferencia') corpo = _htmlImportarFluxoCaixaConferencia();
  else corpo = _htmlImportarFluxoCaixaResultado(st.resultado);
  Modal.openCustom(`
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Importar relatório de entradas/saídas</h3>
    ${corpo}
  `);
}

function _htmlImportarFluxoCaixaUpload(){
  return `
    <p class="small-muted">Envie o relatório de entradas/saídas de outro sistema (PDF, Excel ou CSV) e o FLYNOW GESTÃO cadastra os lançamentos automaticamente, sem duplicar.</p>
    <div class="note-box info">
      <span class="icon">ℹ️</span>
      <span><b>PDF:</b> por enquanto reconheço 2 layouts já testados com arquivos reais — o "Relatório de Vendas" (ID, Data, Cliente, Forma de pagamento, Total, Itens, Status) e a "Entradas e Saídas Listagem" (extrato do dia, com entrada e saída juntas). Se o seu PDF tiver outro formato, o sistema avisa e não tenta adivinhar — me manda um exemplo real que eu valido antes de liberar. <b>Excel/CSV:</b> qualquer planilha funciona — no próximo passo você confere/ajusta qual coluna é qual.</span>
    </div>
    <div class="form-grid single">
      <div class="field">
        <label>Arquivo</label>
        <input type="file" id="imp_fc_arquivo" accept=".pdf,.xlsx,.xls,.csv" onchange="_importarFluxoCaixa_lerArquivo(this)">
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
    </div>
  `;
}

async function _importarFluxoCaixa_lerArquivo(input){
  const file = input.files && input.files[0];
  if(!file) return;
  const st = window._importarFluxoCaixa;
  st.nomeArquivo = file.name || '';
  const ehPdf = /\.pdf$/i.test(file.name||'');
  const ehCsv = /\.csv$/i.test(file.name||'');

  if(ehPdf){
    try{
      const buf = await file.arrayBuffer();
      const extraido = await _extrairLinhasPdfRelatorio(buf);
      if(!extraido.formatoReconhecido){
        showToast('Não reconheci o formato deste PDF. Por enquanto só os layouts já testados funcionam ("Relatório de Vendas" e "Entradas e Saídas Listagem") — me manda um exemplo real que eu avalio antes de liberar esse formato.', 'erro');
        return;
      }
      st.linhasNormalizadas = _prepararLinhasParaConferencia(extraido.linhas);
      st.linhasInvalidas = 0;
      st.declaredTotalEntrada = extraido.declaredTotalEntrada;
      st.declaredTotalSaida = extraido.declaredTotalSaida;
      st.linhasIgnoradasControle = extraido.linhasIgnoradasControle || 0;
      st.origem = 'pdf';
      st.etapa = 'conferencia';
      _renderModalImportarFluxoCaixa();
    }catch(err){
      console.error('[importarFluxoCaixa] erro ao ler PDF', err);
      showToast('Não consegui ler esse PDF. Confira se o arquivo não está corrompido.', 'erro');
    }
    return;
  }

  const reader = new FileReader();
  reader.onerror = () => { showToast('Não foi possível ler o arquivo. Tente novamente.', 'erro'); };
  reader.onload = (e) => {
    try{
      // raw:true evita que o SheetJS "adivinhe" datas ambíguas em CSV — sem isso,
      // uma data em dd/mm/aaaa com dia <= 12 (ex.: "10/08/2026") é lida como se
      // fosse mm/dd/aaaa (americano) e vira um dia/mês TROCADO silenciosamente
      // (achado ao investigar o relato "não importou as saídas" — a causa real
      // foi outra, mas este bug de data também apareceu na investigação e podia
      // corromper datas de qualquer CSV/planilha importada sem nenhum aviso).
      const wb = ehCsv ? XLSX.read(e.target.result, {type:'string', raw:true}) : XLSX.read(e.target.result, {type:'array', raw:true});
      const primeiraAba = wb.SheetNames[0];
      if(!primeiraAba){ showToast('Não encontrei nenhuma aba/planilha nesse arquivo.', 'erro'); return; }
      const todasLinhas = XLSX.utils.sheet_to_json(wb.Sheets[primeiraAba], {header:1, defval:''});
      const linhasNaoVazias = todasLinhas.filter(l => Array.isArray(l) && l.some(c => String(c).trim()!==''));
      if(linhasNaoVazias.length < 2){
        showToast('Não encontrei dados suficientes nesse arquivo (precisa de uma linha de cabeçalho + pelo menos uma linha de lançamento).', 'erro');
        return;
      }
      st.headers = linhasNaoVazias[0].map(h=>String(h==null?'':h).trim());
      st.linhas = linhasNaoVazias.slice(1);
      st.mapeamento = _sugerirMapeamentoFluxoCaixa(st.headers);
      st.origem = ehCsv ? 'csv' : 'planilha';
      st.etapa = 'mapeamento';
      _renderModalImportarFluxoCaixa();
    }catch(err){
      console.error('[importarFluxoCaixa] erro ao ler arquivo', err);
      showToast('Não consegui ler esse arquivo. Confira se é um .xlsx, .xls ou .csv válido.', 'erro');
    }
  };
  if(ehCsv) reader.readAsText(file, 'utf-8'); else reader.readAsArrayBuffer(file);
}

function _htmlImportarFluxoCaixaMapeamento(){
  const st = window._importarFluxoCaixa;
  const opcoesHeader = (campoSelecionado)=> `
    <option value="-1" ${campoSelecionado===-1?'selected':''}>— Não importar —</option>
    ${st.headers.map((h,i)=>`<option value="${i}" ${campoSelecionado===i?'selected':''}>${escapeHtml(h||`(coluna ${i+1})`)}</option>`).join('')}
  `;
  const linhasPreview = st.linhas.slice(0,5);
  const temColunaTipo = st.mapeamento.tipo!=null && st.mapeamento.tipo!==-1;
  return `
    <p class="small-muted">Arquivo: <b>${escapeHtml(st.nomeArquivo)}</b> — ${st.linhas.length} linha(s) encontrada(s). Confira se cada campo abaixo está apontando para a coluna certa (o sistema já tenta adivinhar).</p>
    <div class="form-grid">
      ${CAMPOS_IMPORTACAO_FLUXOCAIXA.map(({campo,label,obrigatorio})=>`
        <div class="field">
          <label>${label}${obrigatorio?' <span class="req">*</span>':''}</label>
          <select id="imp_fc_map_${campo}" onchange="_importarFluxoCaixa_mudarMapeamento('${campo}', this.value)">
            ${opcoesHeader(st.mapeamento[campo])}
          </select>
        </div>
      `).join('')}
      <div class="field" id="imp_fc_campoTipoPadrao" style="${temColunaTipo?'display:none;':''}">
        <label>Sem coluna de Tipo: tratar as linhas como</label>
        <select id="imp_fc_tipoPadrao">
          <option value="entrada">Entrada (recebimento/venda)</option>
          <option value="saida">Saída (despesa/pagamento)</option>
        </select>
      </div>
    </div>
    <div class="note-box warn">
      <span class="icon">⚠️</span>
      <span>No próximo passo você confere e pode corrigir o Tipo (Entrada/Saída) linha por linha antes de confirmar — nada é importado sem revisão.</span>
    </div>
    <div style="overflow-x:auto;">
      <table class="data-table">
        <thead><tr>${st.headers.map(h=>`<th>${escapeHtml(h||'—')}</th>`).join('')}</tr></thead>
        <tbody>
          ${linhasPreview.map(l=>`<tr>${st.headers.map((h,i)=>`<td>${escapeHtml(String(l[i]==null?'':l[i]))}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="_importarFluxoCaixa_confirmarMapeamento()">Continuar</button>
    </div>
  `;
}

function _importarFluxoCaixa_mudarMapeamento(campo, valor){
  window._importarFluxoCaixa.mapeamento[campo] = parseInt(valor, 10);
  if(campo==='tipo'){
    const div = document.getElementById('imp_fc_campoTipoPadrao');
    if(div) div.style.display = (parseInt(valor,10)===-1) ? '' : 'none';
  }
}

function _importarFluxoCaixa_confirmarMapeamento(){
  const st = window._importarFluxoCaixa;
  if(st.mapeamento.data==null || st.mapeamento.data===-1){
    showToast('Selecione qual coluna tem a data.', 'erro');
    return;
  }
  if(st.mapeamento.valor==null || st.mapeamento.valor===-1){
    showToast('Selecione qual coluna tem o valor.', 'erro');
    return;
  }
  const tipoPadraoEl = document.getElementById('imp_fc_tipoPadrao');
  const tipoPadrao = tipoPadraoEl ? tipoPadraoEl.value : 'entrada';
  const valorDaColuna = (linha, campo) => { const idx = st.mapeamento[campo]; return (idx==null||idx===-1) ? null : linha[idx]; };
  const mapeado = (campo) => { const idx = st.mapeamento[campo]; return idx!=null && idx!==-1; };

  const linhasNormalizadas = [];
  st.linhas.forEach(linha=>{
    const dataIso = _parseDataFluxoCaixa(valorDaColuna(linha,'data'));
    const valor = _parseNumeroImportado(valorDaColuna(linha,'valor'));
    if(!dataIso || !(valor>0)) return; // sem data ou valor válido não dá pra registrar nada — a linha simplesmente não entra na conferência
    let tipo = tipoPadrao;
    if(mapeado('tipo')){
      const t = _classificarTipoFluxoCaixa(valorDaColuna(linha,'tipo'));
      if(t) tipo = t;
    }
    const nomeBruto = mapeado('nome') ? String(valorDaColuna(linha,'nome')||'').trim() : '';
    linhasNormalizadas.push({
      referenciaExterna: mapeado('referenciaExterna') ? (String(valorDaColuna(linha,'referenciaExterna')||'').trim() || null) : null,
      data: dataIso,
      horaDisplay: '',
      nome: nomeBruto || '(não informado)',
      formaPagamento: mapeado('formaPagamento') ? String(valorDaColuna(linha,'formaPagamento')||'').trim() : '',
      valor,
      status: mapeado('status') ? String(valorDaColuna(linha,'status')||'').trim() : '',
      tipo,
      descricao: mapeado('descricao') ? String(valorDaColuna(linha,'descricao')||'').trim() : ''
    });
  });

  if(linhasNormalizadas.length===0){
    showToast('Nenhuma linha válida encontrada (confira as colunas de Data e Valor mapeadas).', 'erro');
    return;
  }

  st.linhasInvalidas = st.linhas.length - linhasNormalizadas.length;
  st.linhasNormalizadas = _prepararLinhasParaConferencia(linhasNormalizadas);
  // planilha não traz um "total declarado" pra conferir checksum, só o PDF validado traz
  st.declaredTotalEntrada = null;
  st.declaredTotalSaida = null;
  st.linhasIgnoradasControle = 0;
  st.etapa = 'conferencia';
  _renderModalImportarFluxoCaixa();
}

function _importarFluxoCaixa_mudarTipoLinha(idx, valor){
  const l = window._importarFluxoCaixa.linhasNormalizadas[idx];
  if(l) l.tipo = valor;
}
function _importarFluxoCaixa_mudarIncluir(idx, checked){
  const l = window._importarFluxoCaixa.linhasNormalizadas[idx];
  if(l) l.incluir = checked;
}

function _htmlImportarFluxoCaixaConferencia(){
  const st = window._importarFluxoCaixa;
  const linhas = st.linhasNormalizadas;
  const somaEntradas = linhas.filter(l=>l.tipo==='entrada').reduce((s,l)=>s+l.valor, 0);
  const somaSaidas = linhas.filter(l=>l.tipo==='saida').reduce((s,l)=>s+l.valor, 0);
  const duplicados = linhas.filter(l=>l.duplicado).length;
  const naoPagas = linhas.filter(l=>l.status && !/paga|conclu|finaliz/.test(_normalizarTextoImportacao(l.status))).length;

  const bannerChecksum = (rotulo, declarado, calculado) => {
    if(declarado==null) return '';
    const bateu = Math.abs(calculado - declarado) < 0.01;
    return `
      <div class="note-box ${bateu?'info':'error'}">
        <span class="icon">${bateu?'✅':'⚠️'}</span>
        <span>Total de ${rotulo} declarado no arquivo: <b>${fmtBRL(declarado)}</b> — soma das linhas encontradas: <b>${fmtBRL(calculado)}</b>${bateu?' — os valores batem.':' — os valores NÃO batem, confira o arquivo antes de importar.'}</span>
      </div>
    `;
  };

  return `
    <p class="small-muted">${linhas.length} linha(s) encontrada(s)${st.linhasInvalidas?` (${st.linhasInvalidas} linha(s) sem data ou valor válido foram ignoradas)`:''}. Confira o Tipo de cada linha e desmarque "Importar" na(s) que não quiser trazer.</p>
    ${bannerChecksum('entradas', st.declaredTotalEntrada, somaEntradas)}
    ${bannerChecksum('saídas', st.declaredTotalSaida, somaSaidas)}
    ${st.linhasIgnoradasControle>0?`<div class="note-box info"><span class="icon">ℹ️</span><span><b>${st.linhasIgnoradasControle}</b> linha(s) de abertura/fechamento de caixa foram ignoradas — são só um marcador do caixa físico, não um lançamento financeiro.</span></div>`:''}
    ${duplicados>0?`<div class="note-box info"><span class="icon">🔄</span><span><b>${duplicados}</b> linha(s) já existem no sistema (mesmo ID/referência) — vêm marcadas e, ao confirmar, o lançamento existente é ATUALIZADO com os dados desta linha, sem criar um lançamento duplicado.</span></div>`:''}
    ${naoPagas>0?`<div class="note-box warn"><span class="icon">⚠️</span><span><b>${naoPagas}</b> linha(s) têm status diferente de "Paga"/concluída e vêm desmarcadas por padrão — marque manualmente se quiser importar mesmo assim.</span></div>`:''}
    <div style="overflow-x:auto;max-height:360px;overflow-y:auto;">
      <table class="data-table">
        <thead><tr><th>Importar</th><th>Data</th><th>Cliente/Fornecedor</th><th>Descrição</th><th>Forma pgto</th><th class="num">Valor</th><th>Tipo</th><th>Status</th><th>Ref.</th></tr></thead>
        <tbody>
          ${linhas.map(l=>`
            <tr>
              <td data-label="Importar"><input type="checkbox" ${l.incluir?'checked':''} onchange="_importarFluxoCaixa_mudarIncluir(${l.idx}, this.checked)"></td>
              <td data-label="Data">${fmtData(l.data+'T00:00:00')}</td>
              <td data-label="Cliente/Fornecedor">${escapeHtml(l.nome)}</td>
              <td data-label="Descrição">${escapeHtml(l.descricao)||'—'}</td>
              <td data-label="Forma pgto">${escapeHtml(l.formaPagamento)||'—'}</td>
              <td data-label="Valor" class="num">${fmtBRL(l.valor)}</td>
              <td data-label="Tipo">
                <select onchange="_importarFluxoCaixa_mudarTipoLinha(${l.idx}, this.value)">
                  <option value="entrada" ${l.tipo==='entrada'?'selected':''}>Entrada</option>
                  <option value="saida" ${l.tipo==='saida'?'selected':''}>Saída</option>
                </select>
              </td>
              <td data-label="Status">${l.status?escapeHtml(l.status):'<span class="small-muted">—</span>'}</td>
              <td data-label="Ref.">${l.referenciaExterna?escapeHtml(l.referenciaExterna):'—'}${l.duplicado?'<div><span class="badge badge-neutro" title="Já existe um lançamento com esta referência — será atualizado, não duplicado">🔄 será atualizado</span></div>':''}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="_importarFluxoCaixa_confirmarImportacao()">Importar linhas marcadas</button>
    </div>
  `;
}

function _importarFluxoCaixa_confirmarImportacao(){
  const st = window._importarFluxoCaixa;
  const selecionadas = st.linhasNormalizadas.filter(l=>l.incluir);
  const naoSelecionadas = st.linhasNormalizadas.length - selecionadas.length;
  const itens = selecionadas.map(l=>({
    referenciaExterna: l.referenciaExterna || null,
    data: l.data, valor: l.valor, tipo: l.tipo,
    formaPagamento: l.formaPagamento, clienteNome: l.nome, descricao: l.descricao
  }));
  const resultado = Store.importarLancamentosFluxoCaixa(itens);
  resultado.naoSelecionadas = naoSelecionadas;
  st.resultado = resultado;
  st.etapa = 'resultado';

  // Ajusta o filtro de mês/ano das telas de Entradas e Saídas pra já mostrar
  // o período importado — sem isso, um relatório de um dia/mês diferente do
  // que estava selecionado na tela fica "invisível" e parece que não importou
  // nada (ela relatou exatamente isso ao importar um relatório de um dia
  // diferente do mês que a tela de Saídas estava mostrando).
  const primeiraEntrada = selecionadas.find(l=>l.tipo==='entrada');
  const primeiraSaida = selecionadas.find(l=>l.tipo==='saida');
  if(primeiraEntrada){
    const [ano, mes] = primeiraEntrada.data.split('-').map(Number);
    window._filtroEntradas = { mes, ano };
  }
  if(primeiraSaida){
    const [ano, mes] = primeiraSaida.data.split('-').map(Number);
    window._filtroSaidas = { mes, ano };
  }

  _renderModalImportarFluxoCaixa();
  App.rerender();
}

function _htmlImportarFluxoCaixaResultado(r){
  const totalOk = r.importadosEntrada + r.importadosSaida;
  const totalAtualizados = (r.atualizadosEntrada||0) + (r.atualizadosSaida||0);
  // Volta pra tela de onde a importação foi aberta (Entradas ou Saídas) — nunca
  // sempre pra Entradas, senão um relatório importado a partir de Saídas (ou que
  // só trouxe saída) faz parecer que nada foi importado.
  const telaOrigem = (window._importarFluxoCaixa && window._importarFluxoCaixa.telaOrigem) || 'entradas';
  return `
    <div class="note-box ${(totalOk>0||totalAtualizados>0)?'info':'error'}">
      <span class="icon">${(totalOk>0||totalAtualizados>0)?'✅':'⚠️'}</span>
      <span>
        ${r.importadosEntrada>0?`<b>${r.importadosEntrada}</b> entrada(s) importada(s). `:''}
        ${r.importadosSaida>0?`<b>${r.importadosSaida}</b> saída(s) importada(s). `:''}
        ${r.atualizadosEntrada>0?`<b>${r.atualizadosEntrada}</b> entrada(s) já existente(s) foram ATUALIZADA(S) com os dados do relatório (mesma referência). `:''}
        ${r.atualizadosSaida>0?`<b>${r.atualizadosSaida}</b> saída(s) já existente(s) foram ATUALIZADA(S) com os dados do relatório (mesma referência). `:''}
        ${r.naoSelecionadas>0?`<b>${r.naoSelecionadas}</b> linha(s) ficaram de fora por não estarem marcadas para importar. `:''}
        ${r.erros && r.erros.length>0?`<b>${r.erros.length}</b> linha(s) com erro (data ou valor inválido) não foram importadas. `:''}
        ${totalOk===0 && totalAtualizados===0 ? 'Nenhum lançamento foi importado.' : ''}
      </span>
    </div>
    <div class="modal-actions">
      <button class="btn btn-primary" onclick="Modal.closeCustom();App.navigate('${telaOrigem}');">Concluir</button>
    </div>
  `;
}
