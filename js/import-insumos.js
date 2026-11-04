/* =====================================================================
   FLYNOW GESTÃO — Importação de Insumos por planilha (Excel/CSV)
   ---------------------------------------------------------------------
   Pedido da usuária: "na aba insumos eu consiga colocar relatório
   também" — pra "puxar automático os itens" em vez de cadastrar um por
   um. Perguntado antes de programar: que tipo de relatório seria — ela
   respondeu de forma livre, confirmando que quer mesmo é o cadastro
   automático dos itens a partir de um arquivo (o mesmo espírito de
   "Importar produtos", que já existe em js/import-produtos.js).

   Por enquanto cobre Excel/CSV (mesma biblioteca SheetJS, vendor/xlsx.
   mini.min.js, já usada nas outras duas importações do sistema). PDF
   ficou de fora desta entrega: ela confirmou que vai mandar um arquivo
   real de exemplo (tanto de Produtos quanto de Insumos) — sem isso,
   tentar adivinhar um layout de PDF arriscaria importar quantidade ou
   valor pago errado, o que aqui é ainda mais sensível do que em
   Produtos: o custo de um insumo se propaga automaticamente pra toda
   ficha técnica que o usa (a "regra de ouro" — ver js/store.js,
   updateInsumo/_propagarMudancaCustoInsumo). Assim que ela mandar os
   PDFs reais, dá pra validar a extração e liberar o mesmo suporte já
   feito para o Fluxo de Caixa (js/import-fluxocaixa.js).

   FLUXO (dentro do mesmo modal, em 3 telas — mesmo padrão de
   js/import-produtos.js e js/import-fluxocaixa.js):
     1. Upload — escolhe o arquivo.
     2. Mapeamento — a primeira linha da planilha vira as opções de
        cada campo nosso (Nome, Categoria, Fornecedor, Data da compra,
        Quantidade comprada, Unidade de compra, Valor pago, Estoque
        atual/mínimo/máximo, Observações); o sistema tenta ADIVINHAR o
        mapeamento pelo nome das colunas, a usuária pode corrigir antes
        de confirmar. Sem coluna de Unidade, ela escolhe uma unidade
        padrão pra aplicar a todas as linhas (mesmo padrão já usado no
        "tipo padrão" da importação de Fluxo de Caixa quando falta a
        coluna de Tipo).
     3. Resultado — quantos insumos novos entraram, quantos já
        cadastrados foram atualizados (sobrepostos, a pedido dela — o
        mesmo comportamento já usado na importação de Produtos), quantos
        ficaram de fora por já existir um insumo PREPARADO com esse nome
        (o custo de um preparado é sempre calculado a partir da receita,
        nunca pode vir de fora) e quantas linhas deram erro por faltar
        nome, quantidade ou valor pago válidos.

   Cada insumo novo passa por Store.addInsumo e cada insumo já existente
   por Store.updateInsumo — exatamente as mesmas funções do cadastro/
   edição manual (então a "regra de ouro" de propagação de custo
   dispara normalmente quando o valor importado muda o custo de um
   insumo já em uso).

   Regra de sobreposição por nome (mesma decisão já tomada e comunicada
   na importação de Produtos): quando o nome do insumo da planilha já
   existe no cadastro (sem diferenciar maiúsculas/acentos), o insumo
   existente é ATUALIZADO em vez de virar um segundo insumo. Só os
   campos que a planilha realmente traz (colunas mapeadas) são
   sobrescritos. Duas linhas com o mesmo nome dentro do próprio arquivo
   também se sobrepõem entre si (a última linha do arquivo prevalece).

   Validação mais rígida que a de Produtos, de propósito: aqui Nome,
   Quantidade comprada e Valor pago são OBRIGATÓRIOS (mesma exigência
   já aplicada no formulário manual de "+ Novo insumo" — nunca deixa
   salvar um insumo comprado sem quantidade/valor > 0). Uma linha sem
   um desses três vira erro reportado, nunca um insumo fantasma com
   custo zerado — porque um custo errado aqui contamina silenciosamente
   a margem de toda ficha técnica que usa esse insumo.
   ===================================================================== */

/** Campos que sabemos preencher a partir de uma planilha de insumos, em ordem de prioridade de reconhecimento. */
const CAMPOS_IMPORTACAO_INSUMOS = [
  { campo:'nome', label:'Nome do insumo', obrigatorio:true, keywords:['nome do insumo','nome','insumo','item','descricao','produto'] },
  { campo:'categoria', label:'Categoria', keywords:['categoria'] },
  { campo:'fornecedor', label:'Fornecedor', keywords:['fornecedor'] },
  { campo:'dataCompra', label:'Data da compra', keywords:['data da compra','data compra','data'] },
  { campo:'qtdComprada', label:'Quantidade comprada', obrigatorio:true, keywords:['quantidade comprada','qtd comprada','quantidade','qtd'] },
  { campo:'unidadeCompra', label:'Unidade de compra', keywords:['unidade de compra','unidade','un'] },
  { campo:'valorPago', label:'Valor total pago', obrigatorio:true, keywords:['valor total pago','valor pago','valor total','valor unitario','valor','preco'] },
  { campo:'estoqueMinimo', label:'Estoque mínimo', keywords:['estoque minimo','minimo'] },
  { campo:'estoqueMaximo', label:'Estoque máximo', keywords:['estoque maximo','maximo'] },
  { campo:'estoqueQtd', label:'Estoque atual', keywords:['estoque atual','saldo em estoque','saldo','estoque'] },
  { campo:'observacoes', label:'Observações', keywords:['observacoes','obs'] }
];

/** Sinônimos comuns -> códigos de unidade que o sistema já reconhece (Calc.UNIDADES_DISPONIVEIS). Não reconhecido -> 'outra' (nunca inventa kg/un sem base). */
function _parseUnidadeImportada(valor){
  const s = _normalizarTextoImportacaoInsumos(valor);
  if(!s) return null;
  if(/^kg|quilo/.test(s)) return 'kg';
  if(/^g$|grama/.test(s)) return 'g';
  if(/^l$|litro/.test(s)) return 'l';
  if(/^ml|mililitro/.test(s)) return 'ml';
  if(/^cm|centimetro/.test(s)) return 'cm';
  if(/^m$|metro/.test(s)) return 'm';
  if(/^un|unidade|peca|pc$/.test(s)) return 'un';
  if(/^dz|duzia/.test(s)) return 'dz';
  if(/^cx|caixa/.test(s)) return 'cx';
  if(/pacote|fardo|pct/.test(s)) return 'pacote';
  return 'outra';
}

function _normalizarTextoImportacaoInsumos(s){
  return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
}

/** Converte um valor de célula (número, texto "12,50", "R$ 12,50", "12.50"...) num número, ou null se vazio/inválido. */
function _parseNumeroImportadoInsumos(valor){
  if(valor==null || valor==='') return null;
  if(typeof valor === 'number') return isFinite(valor) ? valor : null;
  let s = String(valor).trim().replace(/R\$\s*/i, '');
  if(s==='') return null;
  if(s.includes(',') && s.includes('.')){
    s = s.replace(/\./g, '').replace(',', '.');
  }else if(s.includes(',')){
    s = s.replace(',', '.');
  }
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

/** Converte data de célula de planilha (Date, "dd/mm/yyyy", "yyyy-mm-dd" ou serial do Excel) pra "yyyy-mm-dd", ou null. */
function _parseDataImportadaInsumos(valor){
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

/** Tenta adivinhar, para cada campo nosso, qual coluna da planilha corresponde — nunca reaproveita a mesma coluna para dois campos. */
function _sugerirMapeamentoImportacaoInsumos(headers){
  const normalizados = headers.map(_normalizarTextoImportacaoInsumos);
  const usados = new Set();
  const mapeamento = {};
  CAMPOS_IMPORTACAO_INSUMOS.forEach(({campo, keywords})=>{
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

function abrirImportarInsumos(){
  window._importarInsumos = { etapa:'upload', headers:[], linhas:[], mapeamento:{}, nomeArquivo:'' };
  _renderModalImportarInsumos();
}

function _renderModalImportarInsumos(){
  const st = window._importarInsumos;
  let corpo = '';
  if(st.etapa==='upload') corpo = _htmlImportarInsumosUpload();
  else if(st.etapa==='mapeamento') corpo = _htmlImportarInsumosMapeamento();
  else corpo = _htmlImportarInsumosResultado(st.resultado);
  Modal.openCustom(`
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Importar relatório de insumos</h3>
    ${corpo}
  `);
}

function _htmlImportarInsumosUpload(){
  return `
    <p class="small-muted">Envie uma planilha (.xlsx, .xls ou .csv) com uma linha por insumo. A primeira linha precisa ter os nomes das colunas — no próximo passo você confere/ajusta qual coluna é qual.</p>
    <div class="note-box info">
      <span class="icon">ℹ️</span>
      <span>Por enquanto a importação funciona com planilhas (Excel/CSV). Se seu relatório for um PDF, me manda um exemplo real que eu avalio o formato antes de liberar aqui — assim nenhuma quantidade ou valor entra errado sem você perceber (o custo de um insumo é usado em todas as fichas técnicas que dependem dele).</span>
    </div>
    <div class="form-grid single">
      <div class="field">
        <label>Arquivo</label>
        <input type="file" id="imp_ins_arquivo" accept=".xlsx,.xls,.csv" onchange="_importarInsumos_lerArquivo(this)">
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
    </div>
  `;
}

function _importarInsumos_lerArquivo(input){
  const file = input.files && input.files[0];
  if(!file) return;
  const ehCsv = /\.csv$/i.test(file.name||'');
  const reader = new FileReader();
  reader.onerror = () => { showToast('Não foi possível ler o arquivo. Tente novamente.', 'erro'); };
  reader.onload = (e) => {
    try{
      // raw:true evita que o SheetJS "adivinhe" datas ambíguas em CSV (ex.:
      // "10/08/2026" virando 8 de outubro em vez de 10 de agosto) — mesmo
      // ajuste já aplicado em js/import-fluxocaixa.js depois desse bug ter
      // aparecido lá.
      const wb = ehCsv ? XLSX.read(e.target.result, {type:'string', raw:true}) : XLSX.read(e.target.result, {type:'array', raw:true});
      const primeiraAba = wb.SheetNames[0];
      if(!primeiraAba){ showToast('Não encontrei nenhuma aba/planilha nesse arquivo.', 'erro'); return; }
      const todasLinhas = XLSX.utils.sheet_to_json(wb.Sheets[primeiraAba], {header:1, defval:''});
      const linhasNaoVazias = todasLinhas.filter(l => Array.isArray(l) && l.some(c => String(c).trim()!==''));
      if(linhasNaoVazias.length < 2){
        showToast('Não encontrei dados suficientes nesse arquivo (precisa de uma linha de cabeçalho + pelo menos uma linha de insumo).', 'erro');
        return;
      }
      const st = window._importarInsumos;
      st.nomeArquivo = file.name || '';
      st.headers = linhasNaoVazias[0].map(h=>String(h==null?'':h).trim());
      st.linhas = linhasNaoVazias.slice(1);
      st.mapeamento = _sugerirMapeamentoImportacaoInsumos(st.headers);
      st.etapa = 'mapeamento';
      _renderModalImportarInsumos();
    }catch(err){
      console.error('[importarInsumos] erro ao ler arquivo', err);
      showToast('Não consegui ler esse arquivo. Confira se é um .xlsx, .xls ou .csv válido.', 'erro');
    }
  };
  if(ehCsv) reader.readAsText(file, 'utf-8'); else reader.readAsArrayBuffer(file);
}

function _htmlImportarInsumosMapeamento(){
  const st = window._importarInsumos;
  const opcoesHeader = (campoSelecionado)=> `
    <option value="-1" ${campoSelecionado===-1?'selected':''}>— Não importar —</option>
    ${st.headers.map((h,i)=>`<option value="${i}" ${campoSelecionado===i?'selected':''}>${escapeHtml(h||`(coluna ${i+1})`)}</option>`).join('')}
  `;
  const linhasPreview = st.linhas.slice(0,5);
  const temColunaUnidade = st.mapeamento.unidadeCompra!=null && st.mapeamento.unidadeCompra!==-1;
  return `
    <p class="small-muted">Arquivo: <b>${escapeHtml(st.nomeArquivo)}</b> — ${st.linhas.length} linha(s) de insumo encontrada(s). Confira se cada campo abaixo está apontando para a coluna certa (o sistema já tenta adivinhar).</p>
    <div class="note-box warn">
      <span class="icon">⚠️</span>
      <span>Insumo com nome igual a um que você já cadastrou será <b>atualizado</b> (os dados da planilha sobrescrevem os do cadastro) em vez de virar um insumo novo. Se o custo dele mudar, tudo que usa esse insumo é recalculado automaticamente, do mesmo jeito que uma edição manual.</span>
    </div>
    <div class="form-grid">
      ${CAMPOS_IMPORTACAO_INSUMOS.map(({campo,label,obrigatorio})=>`
        <div class="field">
          <label>${label}${obrigatorio?' <span class="req">*</span>':''}</label>
          <select id="imp_ins_map_${campo}" onchange="_importarInsumos_mudarMapeamento('${campo}', this.value)">
            ${opcoesHeader(st.mapeamento[campo])}
          </select>
        </div>
      `).join('')}
      <div class="field" id="imp_ins_campoUnidadePadrao" style="${temColunaUnidade?'display:none;':''}">
        <label>Sem coluna de Unidade: usar como padrão</label>
        <select id="imp_ins_unidadePadrao">
          ${Calc.UNIDADES_DISPONIVEIS.map(u=>`<option value="${u.valor}">${u.label}</option>`).join('')}
        </select>
      </div>
    </div>
    <div class="card-header" style="margin-top:14px;"><h2 style="font-size:14px;">Prévia (primeiras ${linhasPreview.length} linhas do arquivo)</h2></div>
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
      <button class="btn btn-primary" onclick="_importarInsumos_confirmar()">Importar ${st.linhas.length} insumo(s)</button>
    </div>
  `;
}

function _importarInsumos_mudarMapeamento(campo, valor){
  window._importarInsumos.mapeamento[campo] = parseInt(valor, 10);
  if(campo==='unidadeCompra'){
    const div = document.getElementById('imp_ins_campoUnidadePadrao');
    if(div) div.style.display = (parseInt(valor,10)===-1) ? '' : 'none';
  }
}

function _importarInsumos_confirmar(){
  const st = window._importarInsumos;
  if(st.mapeamento.nome==null || st.mapeamento.nome===-1){
    showToast('Selecione qual coluna tem o nome do insumo — esse campo é obrigatório.', 'erro');
    return;
  }
  if(st.mapeamento.qtdComprada==null || st.mapeamento.qtdComprada===-1){
    showToast('Selecione qual coluna tem a quantidade comprada — esse campo é obrigatório.', 'erro');
    return;
  }
  if(st.mapeamento.valorPago==null || st.mapeamento.valorPago===-1){
    showToast('Selecione qual coluna tem o valor pago — esse campo é obrigatório.', 'erro');
    return;
  }
  const unidadePadraoEl = document.getElementById('imp_ins_unidadePadrao');
  const unidadePadrao = unidadePadraoEl ? unidadePadraoEl.value : 'kg';
  const valorDaColuna = (linha, campo) => {
    const idx = st.mapeamento[campo];
    return (idx==null || idx===-1) ? null : linha[idx];
  };
  const mapeado = (campo) => { const idx = st.mapeamento[campo]; return idx!=null && idx!==-1; };

  // Nome (normalizado) -> id do insumo, para decidir "criar" vs. "sobrepor".
  // Atualizado a cada linha, para que duas linhas com o mesmo nome DENTRO
  // do próprio arquivo também se sobreponham entre si (a última vence).
  const idsPorNome = new Map();
  Store.get().insumos.forEach(i => idsPorNome.set(_normalizarTextoImportacaoInsumos(i.nome), i.id));

  let importados = 0;
  let atualizados = 0;
  let ignoradosPreparado = 0;
  const erros = [];

  st.linhas.forEach((linha, i)=>{
    const nome = String(valorDaColuna(linha,'nome') ?? '').trim();
    const qtdComprada = _parseNumeroImportadoInsumos(valorDaColuna(linha,'qtdComprada'));
    const valorPago = _parseNumeroImportadoInsumos(valorDaColuna(linha,'valorPago'));
    if(!nome || !(qtdComprada>0) || !(valorPago>0)){
      erros.push({ linha: i+1, motivo: 'Nome, quantidade comprada ou valor pago inválido.' });
      return;
    }

    const chave = _normalizarTextoImportacaoInsumos(nome);
    const idExistente = idsPorNome.get(chave);
    const existente = idExistente ? Store.getInsumo(idExistente) : null;
    if(existente && existente.tipoOrigem==='preparado'){
      // Um insumo PREPARADO tem o custo calculado a partir da própria receita
      // (ver _recalcularCustoPreparo) — nunca pode vir de um relatório externo,
      // senão o valor calculado seria sobrescrito por um número sem relação
      // com os ingredientes de verdade.
      ignoradosPreparado++;
      return;
    }

    // Só entram no objeto os campos cuja coluna foi de fato mapeada — assim,
    // ao SOBREPOR um insumo existente, uma coluna deixada em "— Não importar —"
    // nunca apaga um dado que já estava cadastrado.
    const dadosCampos = { qtdComprada, valorPago };
    if(mapeado('categoria')){ const v = valorDaColuna(linha,'categoria'); dadosCampos.categoria = v ? String(v).trim() : 'Alimentos'; }
    if(mapeado('fornecedor')){ const v = valorDaColuna(linha,'fornecedor'); dadosCampos.fornecedor = v ? String(v).trim() : ''; }
    if(mapeado('dataCompra')) dadosCampos.dataCompra = _parseDataImportadaInsumos(valorDaColuna(linha,'dataCompra'));
    if(mapeado('unidadeCompra')){
      dadosCampos.unidadeCompra = _parseUnidadeImportada(valorDaColuna(linha,'unidadeCompra')) || unidadePadrao;
    }else{
      dadosCampos.unidadeCompra = unidadePadrao;
    }
    if(mapeado('estoqueQtd')) dadosCampos.estoqueQtd = _parseNumeroImportadoInsumos(valorDaColuna(linha,'estoqueQtd'));
    if(mapeado('estoqueMinimo')) dadosCampos.estoqueMinimo = _parseNumeroImportadoInsumos(valorDaColuna(linha,'estoqueMinimo'));
    if(mapeado('estoqueMaximo')) dadosCampos.estoqueMaximo = _parseNumeroImportadoInsumos(valorDaColuna(linha,'estoqueMaximo'));
    if(mapeado('observacoes')){ const v = valorDaColuna(linha,'observacoes'); dadosCampos.observacoes = v ? String(v).trim() : ''; }

    if(existente){
      Store.updateInsumo(existente.id, { nome, ...dadosCampos });
      atualizados++;
    }else{
      const novo = Store.addInsumo({
        nome,
        categoria: dadosCampos.categoria || 'Alimentos',
        unidadeCompra: dadosCampos.unidadeCompra,
        qtdComprada: dadosCampos.qtdComprada,
        valorPago: dadosCampos.valorPago,
        fornecedor: dadosCampos.fornecedor || '',
        dataCompra: dadosCampos.dataCompra || null,
        observacoes: dadosCampos.observacoes || '',
        estoqueQtd: dadosCampos.estoqueQtd ?? null,
        estoqueMinimo: dadosCampos.estoqueMinimo ?? null,
        estoqueMaximo: dadosCampos.estoqueMaximo ?? null
      });
      idsPorNome.set(chave, novo.id);
      importados++;
    }
  });

  st.resultado = { importados, atualizados, ignoradosPreparado, erros };
  st.etapa = 'resultado';
  _renderModalImportarInsumos();
  App.rerender();
}

function _htmlImportarInsumosResultado(resultado){
  const { importados, atualizados, ignoradosPreparado, erros } = resultado;
  const totalOk = importados + atualizados;
  return `
    <div class="note-box ${totalOk>0?'info':'error'}">
      <span class="icon">${totalOk>0?'✅':'⚠️'}</span>
      <span>
        ${importados>0?`<b>${importados}</b> insumo(s) novo(s) importado(s). `:''}
        ${atualizados>0?`<b>${atualizados}</b> insumo(s) já cadastrado(s) foram atualizados (sobrescritos com os dados da planilha). `:''}
        ${ignoradosPreparado>0?`<b>${ignoradosPreparado}</b> linha(s) ficaram de fora porque já existe um insumo PREPARADO com esse nome (o custo dele vem da receita, nunca de um relatório). `:''}
        ${erros && erros.length>0?`<b>${erros.length}</b> linha(s) com erro (nome, quantidade ou valor pago inválido) não foram importadas. `:''}
        ${totalOk===0 && ignoradosPreparado===0 && (!erros || erros.length===0) ? 'Nenhum insumo foi encontrado no arquivo.' : ''}
      </span>
    </div>
    <div class="modal-actions">
      <button class="btn btn-primary" onclick="Modal.closeCustom();App.navigate('insumos');">Concluir</button>
    </div>
  `;
}
