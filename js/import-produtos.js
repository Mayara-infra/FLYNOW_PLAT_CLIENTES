/* =====================================================================
   FLYNOW GESTÃO — Importação de Produtos por planilha (Excel/CSV)
   ---------------------------------------------------------------------
   Pedido da usuária: "preciso que tenha um botão de upload onde eu possa
   puxar os produtos de um excel ou PDF". Ela confirmou que o formato
   real que usa é uma planilha (Excel/CSV) com uma linha por produto e
   colunas — por isso esta primeira versão cobre .xlsx/.xls/.csv, usando
   a mesma biblioteca (SheetJS, vendor/xlsx.full.min.js) já usada para
   GERAR planilhas em js/export-excel.js, só que agora para LER.

   Ajuste pós-101 — trocado de vendor/xlsx.mini.min.js pro build "full": a
   Mayara mandou um .xls de verdade (Excel 97-2003, formato binário CFB)
   que dava "Não consegui ler esse arquivo" — a build "mini" do SheetJS
   simplesmente NÃO TEM o parser desse formato binário antigo (só lê
   .xlsx/.xlsb/.csv, que são baseados em zip); só a build "full" inclui o
   parser de CFB/BIFF (parse_xlscfb) e as tabelas de codepage necessárias
   pra acentuação de arquivos .xls antigos. Reproduzido e confirmado com o
   arquivo real da Mayara antes de trocar — ver README 104.

   Importar de PDF ficou de fora desta versão de propósito: extrair uma
   tabela de um PDF de forma confiável depende muito do layout de cada
   arquivo (PDF gerado de planilha vs. cardápio/texto solto), e sem um
   exemplo real da usuária para validar a extração, o risco é montar um
   produto com preço/custo errado sem ela perceber — o que fere o
   princípio de nunca inventar/adulterar dado financeiro. Se ela mandar
   um PDF real, dá pra avaliar a extração e decidir se entra numa
   próxima versão.

   FLUXO (dentro do mesmo modal, em 3 telas):
     1. Upload — escolhe o arquivo.
     2. Mapeamento — a primeira linha da planilha vira as opções de
        cada campo nosso (Nome, Categoria, Tipo, Preço de venda, Preço
        de custo, Estoque atual/mínimo/máximo, Código, Fornecedor,
        Unidade de venda); o sistema tenta ADIVINHAR o mapeamento pelo
        nome das colunas, mas a usuária pode trocar cada um antes de
        confirmar. Mostra uma prévia das primeiras linhas.
     3. Resultado — quantos produtos novos entraram, quantos já existiam
        no cadastro e foram ATUALIZADOS (sobrepostos com os dados da
        planilha, a pedido direto da usuária) e quantas linhas foram
        ignoradas (sem nome).

   Cada produto novo passa por Store.addFicha e cada produto já existente
   por Store.updateFicha — exatamente as mesmas funções usadas pelo
   cadastro/edição manual — então nenhuma regra de negócio (persistência,
   RLS, formato dos campos) é duplicada aqui.

   Regra de sobreposição por nome (pedido da usuária: "se tiver o mesmo
   nome, ele sobreponha"): quando o nome do produto da planilha já existe
   no cadastro (comparação sem diferenciar maiúsculas/acentos), o produto
   existente é ATUALIZADO em vez de criar um segundo produto. Só os campos
   que a planilha realmente traz (colunas mapeadas) são sobrescritos —
   uma coluna deixada como "— Não importar —" nunca apaga um dado que já
   existia no produto, mesmo estando numa linha que sobrepõe outro campo.
   Duas linhas com o mesmo nome dentro do próprio arquivo também se
   sobrepõem entre si (a última linha do arquivo é quem prevalece).
   ===================================================================== */

/** Campos que sabemos preencher a partir de uma planilha, em ordem de
 *  prioridade de reconhecimento (mais específico primeiro, para uma
 *  coluna "Preço de venda" não ser roubada pelo campo de custo, etc.). */
const CAMPOS_IMPORTACAO_PRODUTOS = [
  { campo:'nome', label:'Nome do produto', obrigatorio:true, keywords:['nome do produto','nome','produto','descricao','item'] },
  { campo:'codigo', label:'Código (SKU)', keywords:['codigo sku','sku','codigo','cod'] },
  { campo:'categoria', label:'Categoria', keywords:['categoria'] },
  { campo:'tipoProduto', label:'Tipo (Fabricado/Revenda)', keywords:['tipo de produto','tipo produto','tipo'] },
  { campo:'unidadeVenda', label:'Unidade de venda', keywords:['unidade de venda','unidade'] },
  { campo:'precoAtual', label:'Preço de venda', keywords:['preco de venda','preco venda','valor de venda','venda'] },
  { campo:'precoCompra', label:'Preço de custo/compra', keywords:['preco de compra','preco custo','valor de custo','custo','compra'] },
  { campo:'estoqueMinimo', label:'Estoque mínimo', keywords:['estoque minimo','minimo'] },
  { campo:'estoqueMaximo', label:'Estoque máximo', keywords:['estoque maximo','maximo'] },
  { campo:'estoqueQtd', label:'Estoque atual', keywords:['estoque atual','quantidade em estoque','estoque','quantidade','qtd'] },
  { campo:'fornecedor', label:'Fornecedor', keywords:['fornecedor'] }
];

function _normalizarTextoImportacao(s){
  return String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
}

/** Converte um valor de célula (número, texto "12,50", "R$ 12,50", "12.50"...) num número, ou null se vazio/inválido. */
function _parseNumeroImportado(valor){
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

/** Interpreta a coluna de tipo — qualquer coisa que mencione "revenda" vira revenda; senão, fabricado (mesmo padrão da ficha técnica). */
function _parseTipoProdutoImportado(valor){
  const s = _normalizarTextoImportacao(valor);
  if(s.includes('revenda')) return 'revenda';
  return 'fabricado';
}

/** Tenta adivinhar, para cada campo nosso, qual coluna da planilha corresponde — nunca reaproveita a mesma coluna para dois campos. */
function _sugerirMapeamentoImportacao(headers){
  const normalizados = headers.map(_normalizarTextoImportacao);
  const usados = new Set();
  const mapeamento = {};
  CAMPOS_IMPORTACAO_PRODUTOS.forEach(({campo, keywords})=>{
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

function abrirImportarProdutos(){
  window._importarProdutos = { etapa:'upload', headers:[], linhas:[], mapeamento:{}, nomeArquivo:'' };
  _renderModalImportarProdutos();
}

function _renderModalImportarProdutos(){
  const st = window._importarProdutos;
  let corpo = '';
  if(st.etapa==='upload') corpo = _htmlImportarUpload();
  else if(st.etapa==='mapeamento') corpo = _htmlImportarMapeamento();
  else corpo = _htmlImportarResultado(st.resultado);
  Modal.openCustom(`
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Importar produtos</h3>
    ${corpo}
  `);
}

function _htmlImportarUpload(){
  return `
    <p class="small-muted">Envie uma planilha (.xlsx, .xls ou .csv) com uma linha por produto. A primeira linha precisa ter os nomes das colunas — no próximo passo você confere/ajusta qual coluna é qual.</p>
    <div class="note-box info">
      <span class="icon">ℹ️</span>
      <span>Por enquanto a importação funciona com planilhas (Excel/CSV). Se seu arquivo for um PDF, me manda um exemplo real que eu avalio se dá pra extrair direito antes de adicionar isso aqui — assim nenhum preço ou custo entra errado sem você perceber.</span>
    </div>
    <div class="form-grid single">
      <div class="field">
        <label>Arquivo</label>
        <input type="file" id="imp_arquivo" accept=".xlsx,.xls,.csv" onchange="_importarProdutos_lerArquivo(this)">
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
    </div>
  `;
}

function _importarProdutos_lerArquivo(input){
  const file = input.files && input.files[0];
  if(!file) return;
  const ehCsv = /\.csv$/i.test(file.name||'');
  const reader = new FileReader();
  reader.onerror = () => { showToast('Não foi possível ler o arquivo. Tente novamente.', 'erro'); };
  reader.onload = (e) => {
    try{
      const wb = ehCsv ? XLSX.read(e.target.result, {type:'string'}) : XLSX.read(e.target.result, {type:'array'});
      const primeiraAba = wb.SheetNames[0];
      if(!primeiraAba){ showToast('Não encontrei nenhuma aba/planilha nesse arquivo.', 'erro'); return; }
      const todasLinhas = XLSX.utils.sheet_to_json(wb.Sheets[primeiraAba], {header:1, defval:''});
      const linhasNaoVazias = todasLinhas.filter(l => Array.isArray(l) && l.some(c => String(c).trim()!==''));
      if(linhasNaoVazias.length < 2){
        showToast('Não encontrei dados suficientes nesse arquivo (precisa de uma linha de cabeçalho + pelo menos uma linha de produto).', 'erro');
        return;
      }
      const st = window._importarProdutos;
      st.nomeArquivo = file.name || '';
      st.headers = linhasNaoVazias[0].map(h=>String(h==null?'':h).trim());
      st.linhas = linhasNaoVazias.slice(1);
      st.mapeamento = _sugerirMapeamentoImportacao(st.headers);
      st.etapa = 'mapeamento';
      _renderModalImportarProdutos();
    }catch(err){
      console.error('[importarProdutos] erro ao ler arquivo', err);
      showToast('Não consegui ler esse arquivo. Confira se é um .xlsx, .xls ou .csv válido.', 'erro');
    }
  };
  if(ehCsv) reader.readAsText(file, 'utf-8'); else reader.readAsArrayBuffer(file);
}

function _htmlImportarMapeamento(){
  const st = window._importarProdutos;
  const opcoesHeader = (campoSelecionado)=> `
    <option value="-1" ${campoSelecionado===-1?'selected':''}>— Não importar —</option>
    ${st.headers.map((h,i)=>`<option value="${i}" ${campoSelecionado===i?'selected':''}>${escapeHtml(h||`(coluna ${i+1})`)}</option>`).join('')}
  `;
  // Pedido da Mayara: a planilha dela não tem coluna de "Tipo", e os 848
  // produtos importados vieram todos como "Fabricado" (o padrão fixo que
  // já existia) — ela queria que ficassem "Revenda". Em vez de trocar o
  // padrão fixo pra todo mundo (o que mudaria o comportamento de qualquer
  // outra empresa que também não tenha coluna de Tipo), este seletor deixa
  // CADA IMPORTAÇÃO escolher o próprio padrão — mesmo padrão já usado em
  // "Sem coluna de Unidade: usar como padrão" na importação de Insumos.
  const temColunaTipo = st.mapeamento.tipoProduto!=null && st.mapeamento.tipoProduto!==-1;
  const linhasPreview = st.linhas.slice(0,5);
  return `
    <p class="small-muted">Arquivo: <b>${escapeHtml(st.nomeArquivo)}</b> — ${st.linhas.length} linha(s) de produto encontrada(s). Confira se cada campo abaixo está apontando para a coluna certa (o sistema já tenta adivinhar).</p>
    <div class="note-box warn">
      <span class="icon">⚠️</span>
      <span>Produto com nome igual a um que você já cadastrou será <b>atualizado</b> (os dados da planilha sobrescrevem os do cadastro) em vez de virar um produto novo.</span>
    </div>
    <div class="form-grid">
      ${CAMPOS_IMPORTACAO_PRODUTOS.map(({campo,label,obrigatorio})=>`
        <div class="field">
          <label>${label}${obrigatorio?' <span class="req">*</span>':''}</label>
          <select id="imp_map_${campo}" onchange="_importarProdutos_mudarMapeamento('${campo}', this.value)">
            ${opcoesHeader(st.mapeamento[campo])}
          </select>
        </div>
      `).join('')}
      <div class="field" id="imp_prod_campoTipoPadrao" style="${temColunaTipo?'display:none;':''}">
        <label>Sem coluna de Tipo: usar como padrão</label>
        <select id="imp_prod_tipoPadrao">
          <option value="fabricado">Fabricado (tem receita, usa insumos)</option>
          <option value="revenda">Revenda (comprado pronto, sem receita)</option>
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
      <button class="btn btn-primary" onclick="_importarProdutos_confirmar()">Importar ${st.linhas.length} produto(s)</button>
    </div>
  `;
}

function _importarProdutos_mudarMapeamento(campo, valor){
  window._importarProdutos.mapeamento[campo] = parseInt(valor, 10);
  if(campo==='tipoProduto'){
    const div = document.getElementById('imp_prod_campoTipoPadrao');
    if(div) div.style.display = (parseInt(valor,10)===-1) ? '' : 'none';
  }
}

function _importarProdutos_confirmar(){
  const st = window._importarProdutos;
  if(st.mapeamento.nome==null || st.mapeamento.nome===-1){
    showToast('Selecione qual coluna tem o nome do produto — esse campo é obrigatório.', 'erro');
    return;
  }
  const valorDaColuna = (linha, campo) => {
    const idx = st.mapeamento[campo];
    return (idx==null || idx===-1) ? null : linha[idx];
  };
  const mapeado = (campo) => { const idx = st.mapeamento[campo]; return idx!=null && idx!==-1; };
  // Padrão escolhido na tela de mapeamento quando a planilha não tem coluna
  // de Tipo (ver _htmlImportarMapeamento) — só entra em jogo na CRIAÇÃO de
  // produto novo, igual a categoria/unidadeVenda/código/fornecedor abaixo;
  // nunca sobrescreve o tipo de um produto já cadastrado que esteja sendo
  // atualizado por nome (mesma regra: coluna não mapeada nunca apaga dado
  // que já existia).
  const tipoProdutoPadraoEl = document.getElementById('imp_prod_tipoPadrao');
  const tipoProdutoPadrao = tipoProdutoPadraoEl ? tipoProdutoPadraoEl.value : 'fabricado';

  // Nome (normalizado) -> id da ficha, para decidir "criar" vs. "sobrepor".
  // Atualizado a cada linha, para que duas linhas com o mesmo nome DENTRO
  // do próprio arquivo também se sobreponham entre si (a última vence).
  const idsPorNome = new Map();
  Store.get().fichas.forEach(f => idsPorNome.set(_normalizarTextoImportacao(f.nome), f.id));

  let importados = 0;
  let atualizados = 0;
  let ignorados = 0;

  st.linhas.forEach(linha=>{
    const nome = String(valorDaColuna(linha,'nome') ?? '').trim();
    if(!nome){ ignorados++; return; }

    // Só entram no objeto os campos cuja coluna foi de fato mapeada —
    // assim, ao SOBREPOR um produto existente, uma coluna deixada em
    // "— Não importar —" nunca apaga um dado que já estava cadastrado.
    const dadosCampos = {};
    if(mapeado('categoria')){ const v = valorDaColuna(linha,'categoria'); dadosCampos.categoria = v ? String(v).trim() : 'Outros'; }
    if(mapeado('unidadeVenda')){ const v = valorDaColuna(linha,'unidadeVenda'); dadosCampos.unidadeVenda = v ? String(v).trim() : '1 unidade'; }
    if(mapeado('tipoProduto')) dadosCampos.tipoProduto = _parseTipoProdutoImportado(valorDaColuna(linha,'tipoProduto'));
    if(mapeado('precoAtual')) dadosCampos.precoAtual = _parseNumeroImportado(valorDaColuna(linha,'precoAtual'));
    if(mapeado('precoCompra')) dadosCampos.precoCompra = _parseNumeroImportado(valorDaColuna(linha,'precoCompra'));
    if(mapeado('estoqueQtd')) dadosCampos.estoqueQtd = _parseNumeroImportado(valorDaColuna(linha,'estoqueQtd'));
    if(mapeado('estoqueMinimo')) dadosCampos.estoqueMinimo = _parseNumeroImportado(valorDaColuna(linha,'estoqueMinimo'));
    if(mapeado('estoqueMaximo')) dadosCampos.estoqueMaximo = _parseNumeroImportado(valorDaColuna(linha,'estoqueMaximo'));
    if(mapeado('codigo')){ const v = valorDaColuna(linha,'codigo'); dadosCampos.codigo = v ? String(v).trim() : ''; }
    if(mapeado('fornecedor')){ const v = valorDaColuna(linha,'fornecedor'); dadosCampos.fornecedor = v ? String(v).trim() : ''; }

    const chave = _normalizarTextoImportacao(nome);
    const idExistente = idsPorNome.get(chave);

    if(idExistente){
      Store.updateFicha(idExistente, { nome, ...dadosCampos });
      atualizados++;
    }else{
      const nova = Store.addFicha({
        nome,
        categoria: dadosCampos.categoria || 'Outros',
        unidadeVenda: dadosCampos.unidadeVenda || '1 unidade',
        tipoProduto: dadosCampos.tipoProduto || tipoProdutoPadrao,
        precoAtual: dadosCampos.precoAtual ?? null,
        precoCompra: dadosCampos.precoCompra ?? null,
        estoqueQtd: dadosCampos.estoqueQtd ?? null,
        estoqueMinimo: dadosCampos.estoqueMinimo ?? null,
        estoqueMaximo: dadosCampos.estoqueMaximo ?? null,
        codigo: dadosCampos.codigo || '',
        fornecedor: dadosCampos.fornecedor || ''
      });
      idsPorNome.set(chave, nova.id);
      importados++;
    }
  });

  st.resultado = { importados, atualizados, ignorados };
  st.etapa = 'resultado';
  _renderModalImportarProdutos();
  App.rerender();
}

function _htmlImportarResultado(resultado){
  const { importados, atualizados, ignorados } = resultado;
  const totalOk = importados + atualizados;
  return `
    <div class="note-box ${totalOk>0?'info':'error'}">
      <span class="icon">${totalOk>0?'✅':'⚠️'}</span>
      <span>
        ${importados>0?`<b>${importados}</b> produto(s) novo(s) importado(s). `:''}
        ${atualizados>0?`<b>${atualizados}</b> produto(s) já cadastrado(s) foram atualizados (sobrescritos com os dados da planilha). `:''}
        ${ignorados>0?`<b>${ignorados}</b> linha(s) foram ignoradas por não terem nome preenchido.`:''}
        ${totalOk===0 && ignorados===0 ? 'Nenhum produto foi encontrado no arquivo.' : ''}
      </span>
    </div>
    <div class="modal-actions">
      <button class="btn btn-primary" onclick="Modal.closeCustom();App.navigate('fichas');">Concluir</button>
    </div>
  `;
}
