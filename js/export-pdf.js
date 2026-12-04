/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Exportação em PDF (relatório por produto)
   ===================================================================== */
function gerarPDFRelatorio(fichaId){
  try{
    const ficha = Store.getFicha(fichaId);
    if(!ficha){ showToast('Produto não encontrado.', 'erro'); return; }
    const state = Store.get();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
    const custosFixosTotal = Calc.totalCustosFixos(state.custosFixos);
    const resultado = Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state.taxas, custosFixosTotal, state.fichas);

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({unit:'pt', format:'a4'});
    const margin = 48; let y = margin;
    const pageWidth = 595;

    // Cabeçalho com identidade FLYNOW (logo oficial + paleta da marca)
    doc.setFillColor(33,31,51);
    doc.rect(0,0,pageWidth,70,'F');
    try{
      // Logo em chip branco para manter contraste sobre o fundo escuro (logo original preservada, sem redesenho)
      doc.setFillColor(255,255,255);
      doc.roundedRect(margin, 16, 96, 38, 4, 4, 'F');
      doc.addImage(FLYNOW_LOGO_BASE64, 'PNG', margin+8, 24, 80, 28.05);
    }catch(e){
      doc.setFont('helvetica','bold'); doc.setFontSize(17); doc.setTextColor(255,255,255);
      doc.text('FLYNOW GESTÃO', margin, 32);
    }
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(199,198,224);
    doc.text('Relatório de Precificação · FLYNOW GESTÃO', margin+108, 40);
    doc.text(new Date().toLocaleDateString('pt-BR'), pageWidth-margin, 32, {align:'right'});
    y = 96;

    doc.setFont('helvetica','bold'); doc.setFontSize(14); doc.setTextColor(33,31,51);
    doc.text(ficha.nome, margin, y); y+=8;
    doc.setDrawColor(220,225,230); doc.line(margin, y+8, pageWidth-margin, y+8); y+=26;

    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(90,100,110);
    doc.text('Empresa', margin, y);
    doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
    doc.text(state.meta.empresa || 'não informado', pageWidth-margin, y, {align:'right'});
    y += 24;

    if(resultado.erro){
      doc.setFont('helvetica','normal'); doc.setTextColor(214,69,69); doc.setFontSize(11);
      const linhas = doc.splitTextToSize(resultado.mensagem, pageWidth-margin*2);
      doc.text(linhas, margin, y);
      doc.save(nomeArquivoPDF(ficha));
      return;
    }

    const linhas = [
      ['Custo dos insumos', fmtBRL(resultado.custoInsumos)],
      ['Custos adicionais', fmtBRL(resultado.custoAdicionais)],
      ['Custo total por unidade', fmtBRL(resultado.custoTotalUnitario)],
      ['Preço atual', ficha.precoAtual ? fmtBRL(ficha.precoAtual) : 'não informado'],
      ['Preço sugerido', fmtBRL(resultado.preco)],
      ['Margem de lucro', fmtPct(ficha.margemDesejadaPct)],
      ['Lucro estimado por unidade', fmtBRL(resultado.lucroUnit)],
      ['Margem de contribuição', fmtBRL(resultado.margemContribuicaoUnit)],
      ['Ponto de equilíbrio', resultado.pontoEquilibrioUnidades ? `${Math.ceil(resultado.pontoEquilibrioUnidades)} unidades/mês` : 'não calculado (informe custos fixos)']
    ];
    doc.setFontSize(11);
    linhas.forEach(([label,val])=>{
      doc.setFont('helvetica','normal'); doc.setTextColor(90,100,110);
      doc.text(label, margin, y);
      doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
      doc.text(String(val), pageWidth-margin, y, {align:'right'});
      y += 20;
    });

    y += 8; doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y+=22;
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(33,31,51);
    doc.text('Análise FLYNOW', margin, y); y+=16;
    doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(60,70,80);
    Analise.analisarFicha(ficha, resultado).forEach(frase=>{
      const split = doc.splitTextToSize('• '+frase, pageWidth-margin*2);
      if(y + split.length*13 > 780){ doc.addPage(); y = margin; }
      doc.text(split, margin, y); y += split.length*13 + 4;
    });

    const alertas = Alertas.gerar(obterPrecificacoesTodasFichas(), state).filter(a=>a.fichaId===fichaId);
    if(alertas.length){
      y+=8; doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(33,31,51);
      doc.text('Principais alertas', margin, y); y+=16;
      doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(60,70,80);
      alertas.forEach(a=>{
        const split = doc.splitTextToSize(`• [${a.titulo}] ${a.mensagem}`, pageWidth-margin*2);
        if(y + split.length*13 > 780){ doc.addPage(); y = margin; }
        doc.text(split, margin, y); y += split.length*13 + 4;
      });
    }

    doc.setFontSize(8.5); doc.setTextColor(140,140,155);
    doc.text('FLYNOW GESTÃO · FLYNOW Consultoria de Negócios · cálculo baseado em fórmula provisória, sujeita a validação pela metodologia oficial.', margin, 815);

    doc.save(nomeArquivoPDF(ficha));
    showToast('PDF gerado.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o PDF. Use a opção Imprimir como alternativa.', 'erro');
  }
}
function nomeArquivoPDF(ficha){
  return `relatorio-flynow-${(ficha.nome||'produto').toLowerCase().replace(/[^a-z0-9]+/g,'-')}.pdf`;
}

/* =====================================================================
   Ajuste pós-7.3 (ponto 5 da lista de ajustes) — exportar a Lista de
   Compras em PDF, no mesmo padrão visual do relatório por produto.
   ===================================================================== */
function gerarPDFListaCompras(){
  try{
    const itens = _itensParaListaCompras();
    if(itens.length===0){ showToast('Nenhum item na lista de compras para exportar.', 'erro'); return; }
    const linhas = itens.map(it=>{
      const comprar = Calc.quantidadeParaComprar(it) ?? 0;
      const valorCompra = it.custoUnitario!=null ? comprar * it.custoUnitario : null;
      return { ...it, comprar, valorCompra };
    });
    const totalValorCompra = linhas.reduce((s,l)=>s+(l.valorCompra||0), 0);

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({unit:'pt', format:'a4'});
    const margin = 40; let y = margin;
    const pageWidth = 595;

    doc.setFillColor(33,31,51);
    doc.rect(0,0,pageWidth,70,'F');
    try{
      doc.setFillColor(255,255,255);
      doc.roundedRect(margin, 16, 96, 38, 4, 4, 'F');
      doc.addImage(FLYNOW_LOGO_BASE64, 'PNG', margin+8, 24, 80, 28.05);
    }catch(e){
      doc.setFont('helvetica','bold'); doc.setFontSize(17); doc.setTextColor(255,255,255);
      doc.text('FLYNOW GESTÃO', margin, 32);
    }
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(199,198,224);
    doc.text('Lista de Compras · FLYNOW GESTÃO', margin+108, 40);
    doc.text(new Date().toLocaleDateString('pt-BR'), pageWidth-margin, 32, {align:'right'});
    y = 96;

    const state = Store.get();
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(90,100,110);
    doc.text('Empresa', margin, y);
    doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
    doc.text(state.meta.empresa || 'não informado', pageWidth-margin, y, {align:'right'});
    y += 18;
    doc.setFont('helvetica','normal'); doc.setTextColor(90,100,110); doc.setFontSize(10.5);
    doc.text('Valor total estimado da compra', margin, y);
    doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
    doc.text(fmtBRL(totalValorCompra), pageWidth-margin, y, {align:'right'});
    y += 26;

    const colX = { produto: margin, atual: 300, maximo: 370, comprar: 445, valor: pageWidth-margin };
    doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 16;
    doc.setFont('helvetica','bold'); doc.setFontSize(9.5); doc.setTextColor(90,100,110);
    doc.text('Produto', colX.produto, y);
    doc.text('Atual', colX.atual, y, {align:'right'});
    doc.text('Máximo', colX.maximo, y, {align:'right'});
    doc.text('Comprar', colX.comprar, y, {align:'right'});
    doc.text('Valor', colX.valor, y, {align:'right'});
    y += 8; doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 16;

    doc.setFont('helvetica','normal'); doc.setFontSize(10);
    linhas.forEach(l=>{
      if(y > 780){ doc.addPage(); y = margin; }
      doc.setTextColor(33,31,51);
      const nomeCortado = doc.splitTextToSize(l.nome, 240)[0];
      doc.text(nomeCortado, colX.produto, y);
      doc.setTextColor(90,100,110);
      doc.text(fmtNum(l.estoqueQtd, l.estoqueQtd%1?2:0), colX.atual, y, {align:'right'});
      doc.text(fmtNum(l.estoqueMaximo, l.estoqueMaximo%1?2:0), colX.maximo, y, {align:'right'});
      doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
      doc.text(l.comprar>0?fmtNum(l.comprar, l.comprar%1?2:0):'0', colX.comprar, y, {align:'right'});
      doc.setFont('helvetica','normal'); doc.setTextColor(90,100,110);
      doc.text(l.valorCompra!=null?fmtBRL(l.valorCompra):'—', colX.valor, y, {align:'right'});
      y += 18;
    });

    doc.setFontSize(8.5); doc.setTextColor(140,140,155);
    doc.text('FLYNOW GESTÃO · FLYNOW Consultoria de Negócios.', margin, 815);

    doc.save(`lista-de-compras-flynow-${new Date().toISOString().substring(0,10)}.pdf`);
    showToast('PDF gerado.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o PDF. Use a opção Imprimir como alternativa.', 'erro');
  }
}

/* =====================================================================
   Ajuste "Montar combos" — PDF de proposta comercial de um combo, para
   enviar ao cliente (ex: coffee break da Surreal Doces). Mostra SÓ dados
   de venda (nome do produto, quantidade, preço de venda, para quantas
   pessoas, data) — nunca custo ou lucro, que são só para uso interno.
   ===================================================================== */
function gerarPDFCombo(comboId){
  try{
    const combo = Store.getCombo(comboId);
    if(!combo){ showToast('Combo não encontrado.', 'erro'); return; }
    const state = Store.get();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));
    const t = Calc.calcularTotaisCombo(combo, state.fichas, insumosPorId);
    if(t.itens.length===0){ showToast('Adicione ao menos um produto ao combo antes de emitir o PDF.', 'erro'); return; }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({unit:'pt', format:'a4'});
    const margin = 48; let y = margin;
    const pageWidth = 595;

    doc.setFillColor(33,31,51);
    doc.rect(0,0,pageWidth,70,'F');
    try{
      doc.setFillColor(255,255,255);
      doc.roundedRect(margin, 16, 96, 38, 4, 4, 'F');
      doc.addImage(FLYNOW_LOGO_BASE64, 'PNG', margin+8, 24, 80, 28.05);
    }catch(e){
      doc.setFont('helvetica','bold'); doc.setFontSize(17); doc.setTextColor(255,255,255);
      doc.text('FLYNOW GESTÃO', margin, 32);
    }
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(199,198,224);
    doc.text('Proposta comercial', margin+108, 40);
    doc.text(new Date().toLocaleDateString('pt-BR'), pageWidth-margin, 32, {align:'right'});
    y = 96;

    doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.setTextColor(33,31,51);
    doc.text(combo.nome, margin, y); y += 8;
    doc.setDrawColor(220,225,230); doc.line(margin, y+8, pageWidth-margin, y+8); y += 26;

    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(90,100,110);
    doc.text('De', margin, y);
    doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
    doc.text(state.meta.empresa || 'não informado', pageWidth-margin, y, {align:'right'});
    y += 18;
    if(combo.pessoas!=null){
      doc.setFont('helvetica','normal'); doc.setTextColor(90,100,110);
      doc.text('Para quantas pessoas', margin, y);
      doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
      doc.text(fmtNum(combo.pessoas,0), pageWidth-margin, y, {align:'right'});
      y += 18;
    }
    y += 8;

    const colX = { produto: margin, qtd: 340, preco: 445, subtotal: pageWidth-margin };
    doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 16;
    doc.setFont('helvetica','bold'); doc.setFontSize(9.5); doc.setTextColor(90,100,110);
    doc.text('Produto', colX.produto, y);
    doc.text('Quantidade', colX.qtd, y, {align:'right'});
    doc.text('Preço de venda', colX.preco, y, {align:'right'});
    doc.text('Subtotal', colX.subtotal, y, {align:'right'});
    y += 8; doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 16;

    doc.setFont('helvetica','normal'); doc.setFontSize(10);
    t.itens.forEach(it=>{
      if(y > 780){ doc.addPage(); y = margin; }
      doc.setTextColor(33,31,51);
      const nome = it.ficha ? it.ficha.nome : 'Produto removido';
      const nomeCortado = doc.splitTextToSize(nome, 260)[0];
      doc.text(nomeCortado, colX.produto, y);
      doc.setTextColor(90,100,110);
      doc.text(fmtNum(it.quantidade, it.quantidade%1?2:0), colX.qtd, y, {align:'right'});
      doc.text(it.ficha?fmtBRL(it.precoUnit):'—', colX.preco, y, {align:'right'});
      doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
      doc.text(it.ficha?fmtBRL(it.subtotalPreco):'—', colX.subtotal, y, {align:'right'});
      doc.setFont('helvetica','normal');
      y += 18;
    });

    y += 8; doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 22;
    doc.setFont('helvetica','bold'); doc.setFontSize(13); doc.setTextColor(33,31,51);
    doc.text('Valor total do combo', margin, y);
    doc.text(t.precoVendaEfetivo!=null?fmtBRL(t.precoVendaEfetivo):'a combinar', pageWidth-margin, y, {align:'right'});
    y += 18;
    if(combo.pessoas!=null && t.precoVendaEfetivo!=null){
      doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(90,100,110);
      doc.text(`${fmtBRL(t.precoVendaEfetivo/combo.pessoas)} por pessoa`, pageWidth-margin, y, {align:'right'});
      y += 16;
    }

    doc.setFontSize(8.5); doc.setTextColor(140,140,155);
    doc.text('FLYNOW GESTÃO · FLYNOW Consultoria de Negócios · proposta gerada automaticamente, sujeita a confirmação.', margin, 815);

    doc.save(`proposta-combo-flynow-${(combo.nome||'combo').toLowerCase().replace(/[^a-z0-9]+/g,'-')}.pdf`);
    showToast('PDF gerado.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o PDF. Use a opção Imprimir como alternativa.', 'erro');
  }
}

/* =====================================================================
   Fase 4, parte 87 — helpers do PDF do orçamento (logo da empresa + grid de
   células "destacadas"). Separados do gerador principal só pra não deixar
   gerarPDFOrcamento gigante.
   ===================================================================== */

/**
 * Busca a logo própria da empresa (a mesma usada na barra lateral — Fase 4,
 * parte 79/82) e devolve já pronta pro jsPDF (dataURL + formato + dimensões
 * originais, pra desenhar preservando a proporção). Nunca lança erro: se não
 * tiver logo cadastrada, ou se não conseguir baixar (sem internet, CORS
 * etc.), devolve null e quem chamou mostra só o nome da empresa em texto —
 * nunca cai de volta pra logo da FLYNOW aqui (pedido explícito da Mayara:
 * "não quero a logo da flynow, tem que vim a logo da empresa").
 */
async function _pdfCarregarLogoEmpresa(url){
  if(!url) return null;
  try{
    const resp = await fetch(url);
    if(!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise((resolve, reject)=>{
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    const dims = await new Promise((resolve, reject)=>{
      const img = new Image();
      img.onload = () => resolve({w: img.naturalWidth||1, h: img.naturalHeight||1});
      img.onerror = reject;
      img.src = dataUrl;
    });
    const m = dataUrl.match(/^data:image\/(\w+);base64,/i);
    let formato = m ? m[1].toUpperCase() : 'PNG';
    if(formato==='JPG') formato = 'JPEG';
    return { dataUrl, formato, w: dims.w, h: dims.h };
  }catch(e){
    console.error('Não foi possível carregar a logo da empresa pro PDF:', e);
    return null;
  }
}

/**
 * Desenha uma linha de células bordadas lado a lado (largura igual pra cada
 * uma), cada uma com um rótulo pequeno em cima e o valor em negrito embaixo
 * — é o "campos mais destacados, em células" que a Mayara pediu, reaproveitado
 * tanto no bloco do cliente/vendedor quanto, se precisar, em qualquer outra
 * grade do documento. Células sem valor (string vazia) não são desenhadas —
 * quem chama já filtra isso antes, pra não sobrar célula vazia na grade.
 * Devolve o Y logo abaixo da linha desenhada.
 */
function _pdfLinhaCelulas(doc, x, y, largura, celulas, opts){
  const n = celulas.length;
  if(n===0) return y;
  const largCel = largura / n;
  // opts.compacto (pedido da Mayara: "o layout do orçamento fique menor,
  // está muito grande" — ver gerarPDFOrcamento) encolhe fontes/altura desta
  // grade SEM mudar o padrão usado por quem chama sem passar opts (Venda,
  // relatório de Contrato) — evita afetar PDFs que ela não pediu pra mudar.
  const compacto = !!(opts && opts.compacto);
  // Calcula quantas linhas o valor mais alto de cada célula vai ocupar, pra
  // todas as células da linha terem a mesma altura (grade sempre alinhada).
  doc.setFont('helvetica','normal'); doc.setFontSize(compacto?8.5:9.5);
  let maxLinhas = 1;
  const linhasPorCelula = celulas.map(c=>{
    const linhas = doc.splitTextToSize(String(c.valor||'—'), largCel-16);
    maxLinhas = Math.max(maxLinhas, linhas.length);
    return linhas;
  });
  const altura = compacto ? (12 + (maxLinhas*11) + 6) : (16 + (maxLinhas*13) + 8);

  doc.setDrawColor(222,226,232);
  celulas.forEach((c,i)=>{
    const cx = x + i*largCel;
    doc.rect(cx, y, largCel, altura);
    doc.setFont('helvetica','normal'); doc.setFontSize(compacto?7.5:8); doc.setTextColor(120,128,138);
    doc.text(c.label.toUpperCase(), cx+8, y+(compacto?11:13));
    doc.setFont('helvetica','bold'); doc.setFontSize(compacto?8.5:9.5); doc.setTextColor(33,31,51);
    doc.text(linhasPorCelula[i], cx+8, y+(compacto?22:27));
  });
  return y + altura;
}

/* =====================================================================
   Fase 4, parte 85/87 — PDF do ORÇAMENTO ("Vendas"), pra imprimir/enviar ao
   cliente. Redesenhado na parte 87 a pedido da Mayara: "não quero a logo da
   flynow, tem que vim a logo da empresa"; "quero mais limpo, quero que os
   campos fiquem mais destacados, em células, que venha com os dados da
   empresa (nome, CNPJ, endereço, vendedor)"; "não precisa ter foto (ou pode
   ser opcional)" — mostra só dados de venda (nunca custo/lucro, que são
   informação interna).
   ===================================================================== */
async function gerarPDFOrcamento(orcamentoId){
  try{
    const orc = Store.getOrcamento(orcamentoId);
    if(!orc){ showToast('Orçamento não encontrado.', 'erro'); return; }
    if(!orc.itens || orc.itens.length===0){ showToast('Adicione ao menos um produto ao orçamento antes de gerar o PDF.', 'erro'); return; }
    const state = Store.get();
    const cliente = orc.clienteId ? Store.getCliente(orc.clienteId) : null;
    const vendedor = orc.criadoPor ? (state.usuariosEmpresa||[]).find(u=>u.id===orc.criadoPor) : null;
    const totalItens = orc.itens.reduce((s,it)=>s + (it.quantidade*it.precoUnitario), 0);
    const total = totalItens + (orc.frete||0);
    const enderecoEmpresa = formatarEnderecoCliente(state.meta);
    const enderecoCliente = cliente ? formatarEnderecoCliente(cliente) : '';

    // Baixa a logo da empresa ANTES de começar a desenhar — addImage precisa
    // do dataURL já em mãos, não aceita uma URL remota direto.
    const logo = await _pdfCarregarLogoEmpresa(state.meta.logoSistemaUrl);

    // Margens/fontes/espaçamentos reduzidos (pedido da Mayara: "o layout do
    // orçamento fique menor, está muito grande, pegue tipo metade da
    // folha a4" — optou por manter a folha A4, só bem mais compacto) —
    // mesma folha A4, mas com bem menos espaço desperdiçado em cada parte
    // do documento. _pdfLinhaCelulas(..., {compacto:true}) encolhe só a
    // grade DESTE pdf, sem mudar Venda/Contrato (ver a função acima).
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({unit:'pt', format:'a4'});
    const margin = 36; let y = margin;
    const pageWidth = 595;

    /* ---------------- Cabeçalho: logo/dados da empresa + caixinha nº/datas ---------------- */
    let xTextoEmpresa = margin;
    if(logo){
      const alturaMax = 36, larguraMax = 108;
      let w = larguraMax, h = w * (logo.h/logo.w);
      if(h > alturaMax){ h = alturaMax; w = h * (logo.w/logo.h); }
      try{ doc.addImage(logo.dataUrl, logo.formato, margin, y, w, h); }catch(e){ console.error('Falha ao desenhar a logo no PDF:', e); }
      xTextoEmpresa = margin + Math.max(w, 80) + 12;
    }
    doc.setFont('helvetica','bold'); doc.setFontSize(13); doc.setTextColor(33,31,51);
    doc.text(state.meta.empresa || 'Empresa não informada', xTextoEmpresa, y+12);
    let yInfoEmpresa = y + 24;
    doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(120,128,138);
    if(state.meta.cnpj){ doc.text(`CNPJ: ${state.meta.cnpj}`, xTextoEmpresa, yInfoEmpresa); yInfoEmpresa += 10; }
    if(enderecoEmpresa){
      const linhasEnd = doc.splitTextToSize(enderecoEmpresa, 240);
      doc.text(linhasEnd, xTextoEmpresa, yInfoEmpresa);
      yInfoEmpresa += linhasEnd.length*10;
    }
    if(state.meta.whatsappCatalogo){ doc.text(`WhatsApp: ${state.meta.whatsappCatalogo}`, xTextoEmpresa, yInfoEmpresa); yInfoEmpresa += 10; }

    // Caixinha no topo direito: Orçamento nº / Criado em / Válido até.
    // Correção (relato da Mayara: PDF mostrava um dia a menos na data de
    // entrega/validade) — mesmo truque de render-orcamentos.js: soma
    // 'T00:00:00' antes do fmtData, pra new Date() entender a data "solta"
    // (AAAA-MM-DD) como meia-noite no fuso LOCAL, não em UTC.
    const infoTopo = [
      { label:'Orçamento nº', valor: String(orc.numero) },
      { label:'Criado em', valor: orc.dataEmissao ? fmtData(orc.dataEmissao+'T00:00:00') : fmtData(orc.dataEmissao) }
    ];
    if(orc.dataValidade) infoTopo.push({ label:'Válido até', valor: fmtData(orc.dataValidade+'T00:00:00') });
    // Desenha as caixinhas (Orçamento nº / Criado em / Válido até) empilhadas, uma embaixo da outra.
    const largCaixaTopo = 128;
    let yCaixa = y;
    infoTopo.forEach(info=>{
      yCaixa = _pdfLinhaCelulas(doc, pageWidth-margin-largCaixaTopo, yCaixa, largCaixaTopo, [info], {compacto:true});
    });

    y = Math.max(yInfoEmpresa, yCaixa, y + (logo?44:20)) + 10;
    doc.setDrawColor(222,226,232); doc.line(margin, y, pageWidth-margin, y); y += 16;

    doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(90,100,110);
    doc.text('ORÇAMENTO', pageWidth/2, y, {align:'center'});
    y += 14;

    /* ---------------- Cliente / vendedor / entrega (grade de células) ---------------- */
    const largGrade = pageWidth - margin*2;
    y = _pdfLinhaCelulas(doc, margin, y, largGrade, [
      { label:'Cliente', valor: cliente ? cliente.nome : 'não informado' },
      { label:'Vendedor', valor: vendedor ? vendedor.nome : '—' }
    ], {compacto:true});
    const celulasLinha2 = [{ label:'Telefone', valor: (cliente && cliente.telefone) ? cliente.telefone : '—' }];
    if(orc.dataEntregaPrevista) celulasLinha2.push({ label:'Entrega prevista', valor: fmtData(orc.dataEntregaPrevista+'T00:00:00') });
    y = _pdfLinhaCelulas(doc, margin, y, largGrade, celulasLinha2, {compacto:true});
    if(enderecoCliente){
      y = _pdfLinhaCelulas(doc, margin, y, largGrade, [{ label:'Endereço do cliente', valor: enderecoCliente }], {compacto:true});
    }
    y += 10;

    /* ---------------- Tabela de itens (cabeçalho e linhas com borda) ---------------- */
    // Coluna "CÓD." removida (pedido da Mayara: "o codigo o item ta
    // ultrapassando o nome do produto. Retirar o codigo do orçamento") —
    // o código do produto ficava a só 56pt do início da coluna PRODUTO,
    // estourando em cima de nomes/códigos mais longos. PRODUTO agora
    // começa quase na margem, com bem mais espaço.
    const colX = { produto: margin+8, qtd: 352, preco: 440, subtotal: pageWidth-margin };
    doc.setFillColor(245,247,250);
    doc.rect(margin, y, largGrade, 16, 'F');
    doc.setDrawColor(222,226,232); doc.rect(margin, y, largGrade, 16);
    doc.setFont('helvetica','bold'); doc.setFontSize(8); doc.setTextColor(90,100,110);
    doc.text('PRODUTO', colX.produto, y+11);
    doc.text('QTD.', colX.qtd, y+11, {align:'right'});
    doc.text('PREÇO UNIT.', colX.preco, y+11, {align:'right'});
    doc.text('SUBTOTAL', colX.subtotal, y+11, {align:'right'});
    y += 16;

    doc.setFont('helvetica','normal'); doc.setFontSize(9);
    orc.itens.forEach((it,i)=>{
      const ficha = state.fichas.find(f=>f.id===it.fichaId);
      let nome = ficha ? ficha.nome : 'Produto removido';
      if(it.corNome) nome += ` — ${it.corNome}`;
      if(it.tamanho) nome += ` (Tam. ${it.tamanho})`;
      const nomeCortado = doc.splitTextToSize(nome, 290)[0];
      // Descrição opcional do item (ver sql/052) — pedido da Mayara: "as
      // vezes precisa especifiicar melhor o produto para o cliente
      // enteder". Quebra em várias linhas (sem cortar) e aumenta a altura
      // da linha da tabela pra caber tudo. Pedido da Mayara (parte
      // seguinte): "quero que a descrição... fique um tom mais forte do
      // que o produto" — agora em negrito e mais escura/maior que o
      // próprio nome do produto (ver abaixo), de propósito.
      const linhasDescricao = it.descricao ? doc.splitTextToSize(it.descricao, 290) : [];
      const alturaLinha = linhasDescricao.length>0 ? (18 + linhasDescricao.length*12) : 16;
      if(y + alturaLinha > 780){ doc.addPage(); y = margin; }
      if(i%2===1){ doc.setFillColor(250,250,252); doc.rect(margin, y, largGrade, alturaLinha, 'F'); }
      doc.setDrawColor(222,226,232); doc.rect(margin, y, largGrade, alturaLinha);
      doc.setTextColor(33,31,51);
      doc.text(nomeCortado, colX.produto, y+11);
      if(linhasDescricao.length>0){
        // Mais forte que o produto, de propósito: maior, em negrito e na
        // cor principal — o nome do produto acima fica mais leve/menor em
        // comparação (ver escolha explícita da Mayara).
        doc.setFont('helvetica','bold'); doc.setFontSize(10.5); doc.setTextColor(33,31,51);
        doc.text(linhasDescricao, colX.produto, y+24);
        doc.setFont('helvetica','normal'); doc.setFontSize(9);
      }
      doc.setTextColor(90,100,110);
      doc.text(fmtNum(it.quantidade, it.quantidade%1?2:0), colX.qtd, y+11, {align:'right'});
      doc.text(fmtBRL(it.precoUnitario), colX.preco, y+11, {align:'right'});
      doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
      doc.text(fmtBRL(it.quantidade*it.precoUnitario), colX.subtotal, y+11, {align:'right'});
      doc.setFont('helvetica','normal');
      y += alturaLinha;
    });
    y += 12;

    /* ---------------- Totais (caixinha destacada, alinhada à direita) ---------------- */
    const largTotais = 210;
    const xTotais = pageWidth - margin - largTotais;
    doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(90,100,110);
    doc.text('Total dos itens', xTotais, y);
    doc.text(fmtBRL(totalItens), pageWidth-margin, y, {align:'right'});
    y += 13;
    if(orc.frete>0){
      doc.text('Frete', xTotais, y);
      doc.text(fmtBRL(orc.frete), pageWidth-margin, y, {align:'right'});
      y += 13;
    }
    y += 3;
    doc.setFillColor(245,247,250);
    doc.rect(xTotais-10, y-13, largTotais+10, 22, 'F');
    doc.setDrawColor(222,226,232); doc.rect(xTotais-10, y-13, largTotais+10, 22);
    doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(33,31,51);
    doc.text('Valor total', xTotais, y+2);
    doc.text(fmtBRL(total), pageWidth-margin, y+2, {align:'right'});
    y += 26;

    if(orc.observacoes){
      doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(90,100,110);
      doc.text('OBSERVAÇÕES', margin, y); y += 11;
      doc.setDrawColor(222,226,232);
      const linhasObs = doc.splitTextToSize(orc.observacoes, largGrade-16);
      const alturaObs = (linhasObs.length*12) + 10;
      doc.rect(margin, y-9, largGrade, alturaObs);
      doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(33,31,51);
      doc.text(linhasObs, margin+8, y+1);
      y += alturaObs + 8;
    }

    // Rodapé logo depois do conteúdo (não mais fixo lá embaixo na folha) —
    // pedido da Mayara: "o layout do orçamento fique menor... pegue tipo
    // metade da folha a4". Pra um orçamento curto, isso evita a folha A4
    // parecer quase vazia embaixo; pra um orçamento longo, cai perto do
    // fim da página mesmo assim.
    doc.setFontSize(7.5); doc.setTextColor(150,155,165);
    doc.text('Orçamento gerado automaticamente, sujeito a confirmação de estoque.', margin, Math.min(y+12, 815));

    const nomeArquivoEmpresa = (state.meta.empresa||'orcamento').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
    doc.save(`orcamento-${orc.numero}-${nomeArquivoEmpresa||'flynow'}.pdf`);
    showToast('PDF gerado.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o PDF. Use a opção Imprimir como alternativa.', 'erro');
  }
}

/* =====================================================================
   Exportação em PDF — Venda (Entradas), pedido da Mayara: "que nas
   entradas eu consiga ver e imprimir em PDF a venda também igual do
   orçamento." Mesmo template visual do PDF de Orçamento acima (logo/
   dados da empresa, mesma grade de células, mesma tabela de itens) —
   mas a Venda não tem "número" sequencial nem "vendedor" (Store.addVenda
   nunca grava criadoPor — campo que só existe em Orçamento) nem data de
   validade/entrega prevista do Orçamento, então a caixinha do topo e a
   grade de cliente mostram os campos que a Venda REALMENTE tem: data da
   venda, status de pagamento (Pago/Fiado, com a data prevista quando
   fiado) e status de entrega (Programada/Entregue/Concluída — ver
   sql/051). Itens podem ser produto OU serviço (orçamento só tem
   produto) — por isso a busca do nome do item trata os dois casos.
   ===================================================================== */
async function gerarPDFVenda(vendaId){
  try{
    const venda = Store.getVenda(vendaId);
    if(!venda){ showToast('Venda não encontrada.', 'erro'); return; }
    if(!venda.itens || venda.itens.length===0){ showToast('Esta venda não tem itens.', 'erro'); return; }
    const state = Store.get();
    const cliente = venda.clienteId ? Store.getCliente(venda.clienteId) : null;
    // Correção (relato da Mayara: cliente cadastrado mas não sai no PDF) —
    // mesmo fallback do modal "Ver venda" (js/render-vendas.js): venda
    // antiga sem clienteNome resolvido pede emprestado o nome da Entrada
    // vinculada, que já mostrou ter o nome certo nesse mesmo caso.
    const entradaDaVendaPdf = state.entradas.find(e=>e.vendaId===venda.id) || null;
    const nomeClientePdf = (cliente ? cliente.nome : '') || venda.clienteNome || (entradaDaVendaPdf ? entradaDaVendaPdf.clienteNome : '');
    const totalItens = venda.itens.reduce((s,it)=>s + (it.quantidade*it.precoUnitario), 0);
    const enderecoEmpresa = formatarEnderecoCliente(state.meta);
    const enderecoCliente = cliente ? formatarEnderecoCliente(cliente) : '';

    // Baixa a logo da empresa ANTES de começar a desenhar — addImage precisa
    // do dataURL já em mãos, não aceita uma URL remota direto.
    const logo = await _pdfCarregarLogoEmpresa(state.meta.logoSistemaUrl);

    // Pedido da Mayara: "ficou faltando adequar o pdf das entradas igual o
    // das vendas" — o PDF da Venda (gerado a partir de Entradas) recebe
    // agora o MESMO tratamento do README 111 já aplicado ao PDF de
    // Orçamento (ver gerarPDFOrcamento acima): sem coluna de código, com a
    // descrição do item mais forte que o nome do produto, e margens/
    // fontes/espaçamentos mais compactos na mesma folha A4.
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({unit:'pt', format:'a4'});
    const margin = 36; let y = margin;
    const pageWidth = 595;

    /* ---------------- Cabeçalho: logo/dados da empresa + caixinha de datas ---------------- */
    let xTextoEmpresa = margin;
    if(logo){
      const alturaMax = 36, larguraMax = 108;
      let w = larguraMax, h = w * (logo.h/logo.w);
      if(h > alturaMax){ h = alturaMax; w = h * (logo.w/logo.h); }
      try{ doc.addImage(logo.dataUrl, logo.formato, margin, y, w, h); }catch(e){ console.error('Falha ao desenhar a logo no PDF:', e); }
      xTextoEmpresa = margin + Math.max(w, 80) + 12;
    }
    doc.setFont('helvetica','bold'); doc.setFontSize(13); doc.setTextColor(33,31,51);
    doc.text(state.meta.empresa || 'Empresa não informada', xTextoEmpresa, y+12);
    let yInfoEmpresa = y + 24;
    doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(120,128,138);
    if(state.meta.cnpj){ doc.text(`CNPJ: ${state.meta.cnpj}`, xTextoEmpresa, yInfoEmpresa); yInfoEmpresa += 10; }
    if(enderecoEmpresa){
      const linhasEnd = doc.splitTextToSize(enderecoEmpresa, 240);
      doc.text(linhasEnd, xTextoEmpresa, yInfoEmpresa);
      yInfoEmpresa += linhasEnd.length*10;
    }
    if(state.meta.whatsappCatalogo){ doc.text(`WhatsApp: ${state.meta.whatsappCatalogo}`, xTextoEmpresa, yInfoEmpresa); yInfoEmpresa += 10; }

    // Caixinha no topo direito: Data da venda / Registrada em — a Venda não
    // tem "número" sequencial como o Orçamento (não existe esse contador).
    const infoTopo = [
      { label:'Data da venda', valor: fmtData(venda.data) },
      { label:'Registrada em', valor: fmtData((venda.criadoEm||'').substring(0,10)) }
    ];
    const largCaixaTopo = 128;
    let yCaixa = y;
    infoTopo.forEach(info=>{
      yCaixa = _pdfLinhaCelulas(doc, pageWidth-margin-largCaixaTopo, yCaixa, largCaixaTopo, [info], {compacto:true});
    });

    y = Math.max(yInfoEmpresa, yCaixa, y + (logo?44:20)) + 10;
    doc.setDrawColor(222,226,232); doc.line(margin, y, pageWidth-margin, y); y += 16;

    doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(90,100,110);
    doc.text('VENDA', pageWidth/2, y, {align:'center'});
    y += 14;

    /* ---------------- Cliente / forma de pagamento / status (grade de células) ---------------- */
    const largGrade = pageWidth - margin*2;
    y = _pdfLinhaCelulas(doc, margin, y, largGrade, [
      { label:'Cliente', valor: nomeClientePdf || 'não informado' },
      { label:'Telefone', valor: (cliente && cliente.telefone) ? cliente.telefone : '—' }
    ], {compacto:true});
    const statusPagamentoValor = venda.status==='fiado'
      ? `Fiado${venda.dataPrevistaPagamento ? ` — previsto p/ ${fmtData(venda.dataPrevistaPagamento)}` : ''}`
      : 'Pago';
    const celulasStatus = [
      { label:'Status de pagamento', valor: statusPagamentoValor },
      { label:'Status de entrega', valor: (VENDA_STATUS_ENTREGA_LABEL[venda.statusEntrega] || 'Programada') }
    ];
    y = _pdfLinhaCelulas(doc, margin, y, largGrade, celulasStatus, {compacto:true});
    if(venda.formaPagamento){
      y = _pdfLinhaCelulas(doc, margin, y, largGrade, [{ label:'Forma de pagamento', valor: venda.formaPagamento }], {compacto:true});
    }
    if(enderecoCliente){
      y = _pdfLinhaCelulas(doc, margin, y, largGrade, [{ label:'Endereço do cliente', valor: enderecoCliente }], {compacto:true});
    }
    y += 10;

    /* ---------------- Tabela de itens (cabeçalho e linhas com borda) ---------------- */
    // Coluna "CÓD." removida (README 111 — mesmo motivo do PDF de
    // Orçamento: o código do produto estourava em cima do nome).
    const colX = { produto: margin+8, qtd: 352, preco: 440, subtotal: pageWidth-margin };
    doc.setFillColor(245,247,250);
    doc.rect(margin, y, largGrade, 16, 'F');
    doc.setDrawColor(222,226,232); doc.rect(margin, y, largGrade, 16);
    doc.setFont('helvetica','bold'); doc.setFontSize(8); doc.setTextColor(90,100,110);
    doc.text('PRODUTO/SERVIÇO', colX.produto, y+11);
    doc.text('QTD.', colX.qtd, y+11, {align:'right'});
    doc.text('PREÇO UNIT.', colX.preco, y+11, {align:'right'});
    doc.text('SUBTOTAL', colX.subtotal, y+11, {align:'right'});
    y += 16;

    doc.setFont('helvetica','normal'); doc.setFontSize(9);
    venda.itens.forEach((it,i)=>{
      const ehServico = it.tipo==='servico';
      const ficha = ehServico ? null : state.fichas.find(f=>f.id===it.fichaId);
      const servico = ehServico ? state.servicos.find(s=>s.id===it.servicoId) : null;
      let nome = ficha ? ficha.nome : (servico ? servico.nome : (ehServico ? 'Serviço removido' : 'Produto removido'));
      if(it.corNome) nome += ` — ${it.corNome}`;
      if(it.tamanho) nome += ` (Tam. ${it.tamanho})`;
      const nomeCortado = doc.splitTextToSize(nome, 290)[0];
      // Descrição do item (generalização de orcamentos_itens.descricao pra
      // qualquer venda — ver sql/054), mesmo tratamento multi-linha já usado
      // em gerarPDFOrcamento (README 106). Pedido da Mayara (README 111):
      // "quero que a descrição do produto fique um tom mais forte do que o
      // produto" — negrito e MAIOR que o nome do produto, de propósito.
      const linhasDescricao = it.descricao ? doc.splitTextToSize(it.descricao, 290) : [];
      const alturaLinha = linhasDescricao.length>0 ? (18 + linhasDescricao.length*12) : 16;
      if(y + alturaLinha > 780){ doc.addPage(); y = margin; }
      if(i%2===1){ doc.setFillColor(250,250,252); doc.rect(margin, y, largGrade, alturaLinha, 'F'); }
      doc.setDrawColor(222,226,232); doc.rect(margin, y, largGrade, alturaLinha);
      doc.setTextColor(33,31,51);
      doc.text(nomeCortado, colX.produto, y+11);
      if(linhasDescricao.length>0){
        doc.setFont('helvetica','bold'); doc.setFontSize(10.5); doc.setTextColor(33,31,51);
        doc.text(linhasDescricao, colX.produto, y+24);
        doc.setFont('helvetica','normal'); doc.setFontSize(9);
      }
      doc.setTextColor(90,100,110);
      doc.text(fmtNum(it.quantidade, it.quantidade%1?2:0), colX.qtd, y+11, {align:'right'});
      doc.text(fmtBRL(it.precoUnitario), colX.preco, y+11, {align:'right'});
      doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
      doc.text(fmtBRL(it.quantidade*it.precoUnitario), colX.subtotal, y+11, {align:'right'});
      doc.setFont('helvetica','normal');
      y += alturaLinha;
    });
    y += 12;

    /* ---------------- Totais (caixinha destacada, alinhada à direita) ---------------- */
    const largTotais = 210;
    const xTotais = pageWidth - margin - largTotais;
    doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(90,100,110);
    doc.text('Total dos itens', xTotais, y);
    doc.text(fmtBRL(totalItens), pageWidth-margin, y, {align:'right'});
    y += 13;
    if(venda.frete>0){
      doc.text('Frete', xTotais, y);
      doc.text(fmtBRL(venda.frete), pageWidth-margin, y, {align:'right'});
      y += 13;
    }
    if(venda.desconto>0){
      doc.text('Desconto (informativo)', xTotais, y);
      doc.text(`- ${fmtBRL(venda.desconto)}`, pageWidth-margin, y, {align:'right'});
      y += 13;
    }
    y += 3;
    doc.setFillColor(245,247,250);
    doc.rect(xTotais-10, y-13, largTotais+10, 22, 'F');
    doc.setDrawColor(222,226,232); doc.rect(xTotais-10, y-13, largTotais+10, 22);
    doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(33,31,51);
    doc.text('Valor total', xTotais, y+2);
    doc.text(fmtBRL(venda.valorTotal), pageWidth-margin, y+2, {align:'right'});
    y += 26;

    if(venda.descricao){
      doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(90,100,110);
      doc.text('DESCRIÇÃO', margin, y); y += 11;
      doc.setDrawColor(222,226,232);
      const linhasObs = doc.splitTextToSize(venda.descricao, largGrade-16);
      const alturaObs = (linhasObs.length*12) + 10;
      doc.rect(margin, y-9, largGrade, alturaObs);
      doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(33,31,51);
      doc.text(linhasObs, margin+8, y+1);
      y += alturaObs + 8;
    }

    // Rodapé logo depois do conteúdo (não mais fixo lá embaixo na folha) —
    // mesmo ajuste do PDF de Orçamento (README 111).
    doc.setFontSize(7.5); doc.setTextColor(150,155,165);
    doc.text('Venda gerada automaticamente pelo sistema.', margin, Math.min(y+12, 815));

    const nomeArquivoEmpresa = (state.meta.empresa||'venda').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
    doc.save(`venda-${venda.data}-${nomeArquivoEmpresa||'flynow'}.pdf`);
    showToast('PDF gerado.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o PDF. Use a opção Imprimir como alternativa.', 'erro');
  }
}

/* =====================================================================
   Exportação em PDF — Relatório de pagamento de um Contrato (Fase 4,
   parte 93). Pedido da Mayara, com print da listagem de Contratos
   (coluna "18/26 pagas"): "eu gostaria de emitir tipo um relatorio de
   pagamento para enviar pro cliente, quanto ele ja pagou, e quanto
   falta, o valor total, as parcelas pagas e quando pagou." Mesmo
   template visual do PDF de Orçamento (logo/dados da empresa, mesma
   grade de células) — pra dar uma identidade visual consistente em
   tudo que sai do sistema pra ser mandado a um cliente.
   ===================================================================== */
async function gerarPDFRelatorioContrato(contratoId){
  try{
    const contrato = Store.getContrato(contratoId);
    if(!contrato){ showToast('Contrato não encontrado.', 'erro'); return; }
    const state = Store.get();
    const cliente = contrato.clienteId ? Store.getCliente(contrato.clienteId) : null;
    const resumo = Calc.contratoResumo(contrato);
    const enderecoEmpresa = formatarEnderecoCliente(state.meta);
    const enderecoCliente = cliente ? formatarEnderecoCliente(cliente) : '';
    // Fase 4, parte 95 — pedido da Mayara: "quero que as parcelas fiquem em
    // ordem de data de pagamento". Antes ordenava pelo número da parcela
    // (`numero`), que em alguns contratos tem números repetidos/faltando
    // (ex.: duas parcelas com `numero: 18`) — daí a tabela saindo bagunçada.
    // Agora ordena pela data que realmente importa pro relatório: a data em
    // que foi paga (`dataRecebimento`) quando já paga, senão a data prevista.
    const parcelasOrdenadas = (contrato.parcelas||[]).slice().sort((a,b)=>{
      const da = a.dataRecebimento || a.dataPrevista || '';
      const db = b.dataRecebimento || b.dataPrevista || '';
      return da < db ? -1 : (da > db ? 1 : 0);
    });

    // Fase 4, parte 95 — pedido da Mayara: "venha a logo da empresa (no caso
    // desse perfil da flynow), em destaque". Sem logo própria cadastrada em
    // Configurações, o relatório ficava sem nenhuma logo — agora cai pra
    // logo oficial da FLYNOW como padrão, em vez de ficar em branco.
    let logo = await _pdfCarregarLogoEmpresa(state.meta.logoSistemaUrl);
    if(!logo) logo = { dataUrl: FLYNOW_LOGO_BASE64, formato: 'PNG', w: 599, h: 210 };

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({unit:'pt', format:'a4'});
    const margin = 48; let y = margin;
    const pageWidth = 595;

    /* ---------------- Cabeçalho: logo/dados da empresa + datas ---------------- */
    // Logo maior (56/150, era 44/130) — pedido da Mayara pra deixar a logo
    // "em destaque" no relatório.
    let xTextoEmpresa = margin;
    if(logo){
      const alturaMax = 56, larguraMax = 150;
      let w = larguraMax, h = w * (logo.h/logo.w);
      if(h > alturaMax){ h = alturaMax; w = h * (logo.w/logo.h); }
      try{ doc.addImage(logo.dataUrl, logo.formato, margin, y, w, h); }catch(e){ console.error('Falha ao desenhar a logo no PDF:', e); }
      xTextoEmpresa = margin + Math.max(w, 100) + 14;
    }
    // Fase 4, parte 95 — a logo maior empurra o nome da empresa mais pra
    // direita; nomes compridos (como "Flynow Consultoria de negocios")
    // podiam invadir a caixinha "Contrato de" no canto superior direito.
    // Agora o nome quebra linha dentro do espaço disponível antes dela.
    const largCaixaTopo = 150;
    const larguraDisponivelNome = Math.max((pageWidth - margin - largCaixaTopo) - xTextoEmpresa - 10, 80);
    doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.setTextColor(33,31,51);
    const linhasNome = doc.splitTextToSize(state.meta.empresa || 'Empresa não informada', larguraDisponivelNome);
    doc.text(linhasNome, xTextoEmpresa, y+14);
    let yInfoEmpresa = y + 14 + linhasNome.length*16;
    doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(120,128,138);
    if(state.meta.cnpj){ doc.text(`CNPJ: ${state.meta.cnpj}`, xTextoEmpresa, yInfoEmpresa); yInfoEmpresa += 12; }
    if(enderecoEmpresa){
      const linhasEnd = doc.splitTextToSize(enderecoEmpresa, 260);
      doc.text(linhasEnd, xTextoEmpresa, yInfoEmpresa);
      yInfoEmpresa += linhasEnd.length*11;
    }
    if(state.meta.whatsappCatalogo){ doc.text(`WhatsApp: ${state.meta.whatsappCatalogo}`, xTextoEmpresa, yInfoEmpresa); yInfoEmpresa += 12; }

    // Caixinha no topo direito: Contrato de / Emitido em.
    const infoTopo = [
      { label:'Contrato de', valor: fmtData(contrato.data+'T00:00:00') },
      { label:'Relatório emitido em', valor: fmtData(new Date().toISOString()) }
    ];
    let yCaixa = y;
    infoTopo.forEach(info=>{
      yCaixa = _pdfLinhaCelulas(doc, pageWidth-margin-largCaixaTopo, yCaixa, largCaixaTopo, [info]);
    });

    y = Math.max(yInfoEmpresa, yCaixa, y + (logo?54:24)) + 14;
    doc.setDrawColor(222,226,232); doc.line(margin, y, pageWidth-margin, y); y += 22;

    // Fase 4, parte 95 — pedido da Mayara: "o titulo da tabela em azul da
    // flynow". Era cinza (90,100,110); agora usa o azul-900 da marca
    // (mesmo tom do cabeçalho do relatório de Precificação, #211F33).
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(33,31,51);
    doc.text('RELATÓRIO DE PAGAMENTO', pageWidth/2, y, {align:'center'});
    y += 20;

    /* ---------------- Cliente (grade de células) ---------------- */
    const largGrade = pageWidth - margin*2;
    y = _pdfLinhaCelulas(doc, margin, y, largGrade, [
      { label:'Cliente', valor: cliente ? cliente.nome : 'não informado' },
      { label:'Telefone', valor: (cliente && cliente.telefone) ? cliente.telefone : '—' }
    ]);
    if(enderecoCliente){
      y = _pdfLinhaCelulas(doc, margin, y, largGrade, [{ label:'Endereço do cliente', valor: enderecoCliente }]);
    }
    y += 14;

    /* ---------------- Resumo ----------------
       Fase 4, parte 95 — pedido da Mayara: "em destaque o valor do
       contrato, em verde o que ja foi pago, em amarelo o que falta pagar".
       O "VALOR DO CONTRATO" virou uma faixa cheia, grande, no azul da
       marca — bem mais em destaque do que uma célula igual às outras.
       Embaixo, 3 células: JÁ PAGO em verde, FALTA PAGAR em amarelo/âmbar
       (mesmas cores já usadas no resto do sistema, ver css/styles.css
       --ok/--ok-bg e --alerta/--alerta-bg) e PARCELAS PAGAS neutra. */
    doc.setFillColor(33,31,51);
    doc.rect(margin, y, largGrade, 54, 'F');
    doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(199,198,224);
    doc.text('VALOR DO CONTRATO', margin+16, y+21);
    doc.setFont('helvetica','bold'); doc.setFontSize(22); doc.setTextColor(255,255,255);
    doc.text(fmtBRL(contrato.valor), margin+16, y+43);
    y += 54 + 14;

    const largResumo = (largGrade - 20) / 3;
    const celulasResumo = [
      { x: margin, label:'JÁ PAGO', valor: fmtBRL(resumo.valorRecebido), bg:[233,249,239], cor:[27,122,67] },
      { x: margin + largResumo + 10, label:'FALTA PAGAR', valor: fmtBRL(resumo.valorPendente), bg:[253,243,227], cor:[185,119,14] },
      { x: margin + (largResumo+10)*2, label:'PARCELAS PAGAS', valor: `${resumo.pagas}/${resumo.totalParcelas}`, bg:[245,247,250], cor:[33,31,51] }
    ];
    const yResumoTopo = y;
    celulasResumo.forEach(c=>{
      doc.setFillColor(c.bg[0],c.bg[1],c.bg[2]);
      doc.rect(c.x, yResumoTopo, largResumo, 46, 'F');
      doc.setDrawColor(222,226,232); doc.rect(c.x, yResumoTopo, largResumo, 46);
      doc.setFont('helvetica','normal'); doc.setFontSize(7.5); doc.setTextColor(c.cor[0],c.cor[1],c.cor[2]);
      doc.text(c.label, c.x+largResumo/2, yResumoTopo+16, {align:'center'});
      doc.setFont('helvetica','bold'); doc.setFontSize(12.5);
      doc.text(c.valor, c.x+largResumo/2, yResumoTopo+34, {align:'center'});
    });
    y = yResumoTopo + 46 + 20;

    /* ---------------- Tabela de parcelas ----------------
       Fase 4, parte 95 — pedido da Mayara: "fiquem a tabela centralizada
       e mais organizada". As colunas antes deixavam um vão enorme em
       branco entre "Parcela" e "Valor" (a numeração ficava colada à
       esquerda, longe das outras colunas, que ficavam todas espremidas à
       direita) — agora a largura da tabela é dividida em 5 colunas
       proporcionais, lado a lado, sem vãos, com o texto de cada coluna
       centralizado dentro dela. O cabeçalho da tabela ganhou fundo no
       azul da marca (era um cinza claro). */
    const colNumX = margin, colNumW = 55;
    const colValX = colNumX + colNumW, colValW = 110;
    const colDataX = colValX + colValW, colDataW = 110;
    const colStatusX = colDataX + colDataW, colStatusW = 105;
    const colPagoX = colStatusX + colStatusW, colPagoW = largGrade - colNumW - colValW - colDataW - colStatusW;
    const centro = (x,w) => x + w/2;

    doc.setFillColor(33,31,51);
    doc.rect(margin, y, largGrade, 22, 'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(255,255,255);
    doc.text('PARCELA', centro(colNumX,colNumW), y+14, {align:'center'});
    doc.text('VALOR', centro(colValX,colValW), y+14, {align:'center'});
    doc.text('DATA PREVISTA', centro(colDataX,colDataW), y+14, {align:'center'});
    doc.text('STATUS', centro(colStatusX,colStatusW), y+14, {align:'center'});
    doc.text('PAGO EM', centro(colPagoX,colPagoW), y+14, {align:'center'});
    y += 22;

    doc.setFont('helvetica','normal'); doc.setFontSize(9.5);
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    parcelasOrdenadas.forEach((p,i)=>{
      if(y > 740){ doc.addPage(); y = margin; }
      const pago = p.status==='pago';
      const atrasada = !pago && p.dataPrevista && new Date(p.dataPrevista+'T00:00:00') < hoje;
      const alturaLinha = 20;
      if(i%2===1){ doc.setFillColor(250,250,252); doc.rect(margin, y, largGrade, alturaLinha, 'F'); }
      doc.setDrawColor(222,226,232); doc.rect(margin, y, largGrade, alturaLinha);
      doc.setFont('helvetica','normal'); doc.setTextColor(33,31,51);
      doc.text(String(p.numero), centro(colNumX,colNumW), y+13, {align:'center'});
      doc.setFont('helvetica','bold');
      doc.text(fmtBRL(p.valor), centro(colValX,colValW), y+13, {align:'center'});
      doc.setFont('helvetica','normal'); doc.setTextColor(90,100,110);
      doc.text(p.dataPrevista?fmtData(p.dataPrevista+'T00:00:00'):'—', centro(colDataX,colDataW), y+13, {align:'center'});
      // "em aberto" em vez de "pendente" — pedido da Mayara: "pendente
      // parece que ta atrasado". Cor amarelo/âmbar (mesma do "falta
      // pagar" no resumo); paga fica verde; atrasada continua laranja.
      if(pago){ doc.setTextColor(27,122,67); } else if(atrasada){ doc.setTextColor(200,80,40); } else { doc.setTextColor(185,119,14); }
      doc.text(pago?'Paga':(atrasada?'Atrasada':'Em aberto'), centro(colStatusX,colStatusW), y+13, {align:'center'});
      doc.setTextColor(90,100,110);
      doc.text(p.dataRecebimento?fmtData(p.dataRecebimento+'T00:00:00'):'—', centro(colPagoX,colPagoW), y+13, {align:'center'});
      y += alturaLinha;
    });
    y += 18;

    if(resumo.atrasadas>0){
      // Bônus — corrigido de passagem: o "⚠" não existe na fonte padrão do
      // jsPDF (helvetica/WinAnsi) e saía como "&" no PDF final. Tirado o
      // símbolo; a cor laranja + negrito já deixa o aviso bem visível.
      doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(200,80,40);
      doc.text(`${resumo.atrasadas} parcela(s) em atraso.`, margin, y);
      y += 16;
    }

    doc.setFontSize(8); doc.setTextColor(150,155,165);
    doc.text('Relatório gerado automaticamente a partir dos lançamentos cadastrados no sistema.', margin, 815);

    const nomeArquivoEmpresa = (state.meta.empresa||'relatorio').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
    const nomeArquivoCliente = (cliente ? cliente.nome : 'contrato').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
    doc.save(`relatorio-pagamento-${nomeArquivoCliente}-${nomeArquivoEmpresa||'flynow'}.pdf`);
    showToast('PDF gerado.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o PDF. Use a opção Imprimir como alternativa.', 'erro');
  }
}

/* =====================================================================
   Exportação em PDF do Fluxo de Caixa (entradas + saídas de um período)
   ---------------------------------------------------------------------
   Pedido da usuária: "quero que inclua tambem um botão para eu puxar o
   relatorio do dia de entradas e saidas, e do mês. e tambem na aba de
   dashboard". Diferente do botão "⬆️ Importar relatório" (que traz dados
   de FORA pra dentro do sistema, ver js/import-fluxocaixa.js), este aqui
   faz o caminho inverso: baixa em PDF os lançamentos que JÁ estão
   cadastrados no FLYNOW GESTÃO, pra um dia específico ou o mês inteiro —
   pra imprimir, guardar ou mandar pra alguém.

   Ajuste: ela pediu, na sequência, para poder "escolher o dia do
   relatorio ou do periodo" em vez de só "hoje"/"o mês selecionado na
   tela" — o botão único "📄 Emitir relatório" (abrirEmitirRelatorioFluxoCaixa,
   mais abaixo) abre um modal com um seletor de data de início/fim (com
   atalhos "Hoje" e "Este mês" pra preencher rápido), sem tirar o motor
   `gerarPDFFluxoCaixa` de baixo.
   ===================================================================== */
function gerarPDFFluxoCaixa(dataInicio, dataFim, tituloPeriodo){
  try{
    const state = Store.get();
    const entradas = state.entradas.filter(e=>e.data>=dataInicio && e.data<=dataFim).sort((a,b)=>a.data.localeCompare(b.data));
    const saidas = state.saidas.filter(s=>s.data>=dataInicio && s.data<=dataFim).sort((a,b)=>a.data.localeCompare(b.data));
    if(entradas.length===0 && saidas.length===0){
      showToast('Nenhuma entrada ou saída cadastrada nesse período.', 'erro');
      return;
    }
    const totalEntradas = Calc.somaLancamentos(entradas);
    const totalSaidas = Calc.somaLancamentos(saidas);
    const resultadoPeriodo = totalEntradas - totalSaidas;

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({unit:'pt', format:'a4'});
    const margin = 40; let y = margin;
    const pageWidth = 595;

    doc.setFillColor(33,31,51);
    doc.rect(0,0,pageWidth,70,'F');
    try{
      doc.setFillColor(255,255,255);
      doc.roundedRect(margin, 16, 96, 38, 4, 4, 'F');
      doc.addImage(FLYNOW_LOGO_BASE64, 'PNG', margin+8, 24, 80, 28.05);
    }catch(e){
      doc.setFont('helvetica','bold'); doc.setFontSize(17); doc.setTextColor(255,255,255);
      doc.text('FLYNOW GESTÃO', margin, 32);
    }
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(199,198,224);
    doc.text('Relatório de Fluxo de Caixa · FLYNOW GESTÃO', margin+108, 40);
    doc.text('Gerado em ' + new Date().toLocaleDateString('pt-BR'), pageWidth-margin, 32, {align:'right'});
    y = 96;

    doc.setFont('helvetica','bold'); doc.setFontSize(14); doc.setTextColor(33,31,51);
    doc.text(state.meta.empresa || 'FLYNOW GESTÃO', margin, y);
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(90,100,110);
    doc.text(`Período: ${tituloPeriodo}`, pageWidth-margin, y, {align:'right'});
    y += 8;
    doc.setDrawColor(220,225,230); doc.line(margin, y+8, pageWidth-margin, y+8); y += 26;

    const resumo = [
      ['Total de entradas', fmtBRL(totalEntradas)],
      ['Total de saídas', fmtBRL(totalSaidas)],
      ['Resultado', fmtBRL(resultadoPeriodo)]
    ];
    doc.setFontSize(11);
    resumo.forEach(([label,val])=>{
      doc.setFont('helvetica','normal'); doc.setTextColor(90,100,110);
      doc.text(label, margin, y);
      const ehResultadoNegativo = label==='Resultado' && resultadoPeriodo<0;
      doc.setFont('helvetica','bold');
      if(ehResultadoNegativo) doc.setTextColor(214,69,69); else doc.setTextColor(33,31,51);
      doc.text(String(val), pageWidth-margin, y, {align:'right'});
      y += 20;
    });
    y += 6;

    const colX = { data: margin, categoria: margin+68, descricao: margin+178, forma: pageWidth-192, valor: pageWidth-margin };
    const desenharTabela = (titulo, linhas) => {
      if(linhas.length===0) return;
      if(y > 700){ doc.addPage(); y = margin; }
      doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 20;
      doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(33,31,51);
      doc.text(titulo, margin, y); y += 18;

      doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(90,100,110);
      doc.text('Data', colX.data, y);
      doc.text('Categoria', colX.categoria, y);
      doc.text('Cliente/Descrição', colX.descricao, y);
      doc.text('Forma pgto', colX.forma, y);
      doc.text('Valor', colX.valor, y, {align:'right'});
      y += 8; doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 14;

      doc.setFont('helvetica','normal'); doc.setFontSize(9.5);
      linhas.forEach(l=>{
        if(y > 780){ doc.addPage(); y = margin; }
        const cat = state.categorias.find(c=>c.id===l.categoriaId);
        const descricao = l.clienteNome || l.fornecedor || l.descricao || '—';
        doc.setTextColor(33,31,51);
        doc.text(fmtData(l.data+'T00:00:00'), colX.data, y);
        doc.setTextColor(90,100,110);
        doc.text(doc.splitTextToSize(cat?cat.nome:'—', 100)[0], colX.categoria, y);
        doc.text(doc.splitTextToSize(descricao, pageWidth-192-colX.descricao-8)[0], colX.descricao, y);
        doc.text(l.formaPagamento || '—', colX.forma, y);
        doc.setFont('helvetica','bold'); doc.setTextColor(33,31,51);
        doc.text(fmtBRL(l.valor), colX.valor, y, {align:'right'});
        doc.setFont('helvetica','normal');
        y += 16;
      });
      y += 12;
    };

    desenharTabela('Entradas', entradas);
    desenharTabela('Saídas', saidas);

    doc.setFontSize(8.5); doc.setTextColor(140,140,155);
    doc.text('FLYNOW GESTÃO · FLYNOW Consultoria de Negócios.', margin, 815);

    doc.save(`fluxo-de-caixa-flynow-${dataInicio}_a_${dataFim}.pdf`);
    showToast('PDF gerado.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o PDF. Use a opção Imprimir como alternativa.', 'erro');
  }
}

/** Usada pelo modal de emissão ("Hoje") e por quem quiser chamar o atalho direto. */
function baixarRelatorioFluxoCaixaDia(){
  const hoje = new Date().toISOString().substring(0,10);
  gerarPDFFluxoCaixa(hoje, hoje, fmtData(hoje+'T00:00:00'));
}

/** Usada pelo modal de emissão ("Este mês") e por quem quiser chamar o atalho direto. */
function baixarRelatorioFluxoCaixaMes(mes, ano){
  const inicio = `${ano}-${String(mes).padStart(2,'0')}-01`;
  const ultimoDia = new Date(ano, mes, 0).getDate();
  const fim = `${ano}-${String(mes).padStart(2,'0')}-${String(ultimoDia).padStart(2,'0')}`;
  gerarPDFFluxoCaixa(inicio, fim, `${NOMES_MESES[mes-1]}/${ano}`);
}

/* =====================================================================
   Modal "📄 Emitir relatório" — deixa a usuária ESCOLHER o dia ou o
   período que quer baixar, em vez de só "hoje" ou "o mês selecionado
   na tela". Pedido dela: "quero que ele deixe eu escolher o dia do
   relatorio ou do periodo que eu quero emitir" — o relatório do dia
   anterior só cobria "hoje", o que não ajuda quando ela quer o PDF de
   um dia passado (ex.: conferir o fechamento de ontem) ou de um
   intervalo que não é um mês inteiro.
   ===================================================================== */
function abrirEmitirRelatorioFluxoCaixa(mes, ano){
  const hoje = new Date().toISOString().substring(0,10);
  window._emitirRelatorioFC = { mes: mes || (new Date().getMonth()+1), ano: ano || new Date().getFullYear() };
  const html = `
    <button class="modal-close" onclick="Modal.closeCustom()">×</button>
    <h3>Emitir relatório de Fluxo de Caixa (PDF)</h3>
    <p class="small-muted">Escolha o dia ou o período que você quer baixar — o PDF traz as entradas e saídas já cadastradas no FLYNOW GESTÃO nesse intervalo.</p>
    <div class="form-grid">
      <div class="field"><label>De</label><input type="date" id="rel_fc_inicio" value="${hoje}"></div>
      <div class="field"><label>Até</label><input type="date" id="rel_fc_fim" value="${hoje}"></div>
    </div>
    <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 18px;">
      <button class="btn btn-secondary btn-sm" onclick="_emitirRelatorioFC_preencherHoje()">Hoje</button>
      <button class="btn btn-secondary btn-sm" onclick="_emitirRelatorioFC_preencherMes()">Este mês</button>
    </div>
    <div class="modal-actions">
      <button class="btn btn-secondary" onclick="Modal.closeCustom()">Cancelar</button>
      <button class="btn btn-primary" onclick="_emitirRelatorioFC_confirmar()">Gerar PDF</button>
    </div>
  `;
  Modal.openCustom(html);
}
function _emitirRelatorioFC_preencherHoje(){
  const hoje = new Date().toISOString().substring(0,10);
  document.getElementById('rel_fc_inicio').value = hoje;
  document.getElementById('rel_fc_fim').value = hoje;
}
function _emitirRelatorioFC_preencherMes(){
  const { mes, ano } = window._emitirRelatorioFC;
  const ultimoDia = new Date(ano, mes, 0).getDate();
  document.getElementById('rel_fc_inicio').value = `${ano}-${String(mes).padStart(2,'0')}-01`;
  document.getElementById('rel_fc_fim').value = `${ano}-${String(mes).padStart(2,'0')}-${String(ultimoDia).padStart(2,'0')}`;
}
function _emitirRelatorioFC_confirmar(){
  const inicio = document.getElementById('rel_fc_inicio').value;
  const fim = document.getElementById('rel_fc_fim').value;
  if(!inicio || !fim){ showToast('Escolha a data de início e a data final.', 'erro'); return; }
  if(fim < inicio){ showToast('A data final não pode ser antes da data de início.', 'erro'); return; }
  const titulo = inicio===fim ? fmtData(inicio+'T00:00:00') : `${fmtData(inicio+'T00:00:00')} a ${fmtData(fim+'T00:00:00')}`;
  gerarPDFFluxoCaixa(inicio, fim, titulo);
  Modal.closeCustom();
}

/* =====================================================================
   Dashboard Anual (pedido da Mayara: "eu quero criar um dashboard anual
   [...] com todos os dados do ano") — PDF do bloco "Relatório Anual" que
   aparece no Dashboard quando o período está em "Ano inteiro" (ver
   renderRelatorioAnualCard em js/render-dashboard.js): KPIs do ano,
   Movimentação Geral mês a mês, produtos mais vendidos e top 5 maiores
   gastos. Recalcula tudo direto do Store/Calc (nunca lê um número já
   desenhado na tela) — mesmo princípio dos outros PDFs deste arquivo.
   Mesmo estilo "relatório interno FLYNOW GESTÃO" do gerarPDFFluxoCaixa
   acima (cabeçalho com a logo da FLYNOW, não a do cliente) — este PDF é
   pra uso interno da empresa que usa o sistema, não pro cliente final
   dela (diferente do PDF de Orçamento/Venda, que é white-label).
   ===================================================================== */
function gerarPDFRelatorioAnual(ano){
  try{
    const state = Store.get();
    const pVendas = Calc.filtrarVendasPorAno(state.vendas, ano);
    const resumoAno = Calc.resumoMovimentacaoAno(state.entradas, state.saidas, ano);
    const pGrupos = Calc.custosPorGrupoAno(state, ano);
    const pRankingGastos = Calc.rankingGastosPorCategoria(pGrupos);
    const pItensMaisVendidos = Calc.itensMaisVendidos(pVendas, state.fichas, state.servicos).slice(0,7);
    const pMovimentacao = Calc.movimentacaoMensal(state, ano);
    const reservaAnualObj = Calc.reservaAnual(state.reservas, ano);
    const pReservaValor = reservaAnualObj ? reservaAnualObj.valor : 0;
    const pFaturamento = resumoAno.totalEntradas;
    const pGastos = resumoAno.totalSaidas;
    const pLucro = resumoAno.saldo - pReservaValor;

    if(pFaturamento===0 && pGastos===0 && pVendas.length===0){
      showToast(`Nenhum dado cadastrado em ${ano} ainda.`, 'erro');
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({unit:'pt', format:'a4'});
    const margin = 40; let y = margin;
    const pageWidth = 595;

    doc.setFillColor(33,31,51);
    doc.rect(0,0,pageWidth,70,'F');
    try{
      doc.setFillColor(255,255,255);
      doc.roundedRect(margin, 16, 96, 38, 4, 4, 'F');
      doc.addImage(FLYNOW_LOGO_BASE64, 'PNG', margin+8, 24, 80, 28.05);
    }catch(e){
      doc.setFont('helvetica','bold'); doc.setFontSize(17); doc.setTextColor(255,255,255);
      doc.text('FLYNOW GESTÃO', margin, 32);
    }
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(199,198,224);
    doc.text('Relatório Anual · FLYNOW GESTÃO', margin+108, 40);
    doc.text('Gerado em ' + new Date().toLocaleDateString('pt-BR'), pageWidth-margin, 32, {align:'right'});
    y = 96;

    doc.setFont('helvetica','bold'); doc.setFontSize(14); doc.setTextColor(33,31,51);
    doc.text(state.meta.empresa || 'FLYNOW GESTÃO', margin, y);
    doc.setFont('helvetica','normal'); doc.setFontSize(10.5); doc.setTextColor(90,100,110);
    doc.text(`Ano: ${ano}`, pageWidth-margin, y, {align:'right'});
    y += 8;
    doc.setDrawColor(220,225,230); doc.line(margin, y+8, pageWidth-margin, y+8); y += 26;

    // KPIs do ano, em grade de 2 colunas (texto, sem caixinha — mantém o PDF leve).
    const kpis = [
      ['Faturamento total', fmtBRL(pFaturamento), false],
      ['Total de custos', fmtBRL(pGastos), false],
      ['Lucro líquido', fmtBRL(pLucro), pLucro<0],
      ['Total de vendas', String(pVendas.length), false],
      ['Reservas acumuladas', pReservaValor>0 ? fmtBRL(pReservaValor) : '—', false]
    ];
    const colKpiW = (pageWidth-margin*2)/2;
    kpis.forEach(([label,val,negativo], i)=>{
      const col = i%2, linha = Math.floor(i/2);
      const x = margin + col*colKpiW;
      const yy = y + linha*38;
      doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(120,128,138);
      doc.text(label.toUpperCase(), x, yy);
      doc.setFont('helvetica','bold'); doc.setFontSize(13);
      if(negativo) doc.setTextColor(214,69,69); else doc.setTextColor(33,31,51);
      doc.text(String(val), x, yy+16);
    });
    y += Math.ceil(kpis.length/2)*38 + 14;

    /* ---------------- Movimentação Geral (mês a mês) ---------------- */
    doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 20;
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(33,31,51);
    doc.text('Movimentação Geral', margin, y); y += 18;

    const colMov = { mes: margin, entrada: margin+120, saida: margin+230, lucro: margin+340, vendas: pageWidth-margin };
    doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(90,100,110);
    doc.text('Mês', colMov.mes, y);
    doc.text('Entrada', colMov.entrada, y);
    doc.text('Saída', colMov.saida, y);
    doc.text('Lucro', colMov.lucro, y);
    doc.text('Vendas', colMov.vendas, y, {align:'right'});
    y += 8; doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 14;

    doc.setFont('helvetica','normal'); doc.setFontSize(9.5);
    pMovimentacao.forEach(l=>{
      if(y > 780){ doc.addPage(); y = margin; }
      doc.setFont('helvetica','normal'); doc.setTextColor(33,31,51);
      doc.text(l.label, colMov.mes, y);
      doc.text(fmtBRL(l.entradas), colMov.entrada, y);
      doc.text(fmtBRL(l.saidas), colMov.saida, y);
      doc.setTextColor(l.lucro<0 ? 214 : 33, l.lucro<0 ? 69 : 31, l.lucro<0 ? 69 : 51);
      doc.text(fmtBRL(l.lucro), colMov.lucro, y);
      doc.setTextColor(33,31,51);
      doc.text(String(l.vendas), colMov.vendas, y, {align:'right'});
      y += 16;
    });
    y += 14;

    /* ---------------- Produtos mais vendidos ---------------- */
    if(y > 680){ doc.addPage(); y = margin; }
    doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 20;
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(33,31,51);
    doc.text('Produtos mais vendidos', margin, y); y += 18;
    if(pItensMaisVendidos.length===0){
      doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(140,140,155);
      doc.text(`Nenhuma venda registrada em ${ano}.`, margin, y); y += 20;
    } else {
      const maiorQtd = Math.max(...pItensMaisVendidos.map(p=>p.quantidade));
      const largBarraMax = 220;
      pItensMaisVendidos.forEach(p=>{
        if(y > 780){ doc.addPage(); y = margin; }
        doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(33,31,51);
        doc.text(doc.splitTextToSize(p.nome, 180)[0], margin, y+9);
        const largBarra = maiorQtd>0 ? (p.quantidade/maiorQtd)*largBarraMax : 0;
        doc.setFillColor(110,116,176);
        doc.rect(margin+190, y, largBarra, 12, 'F');
        doc.setFont('helvetica','bold'); doc.setTextColor(90,100,110);
        doc.text(String(p.quantidade), margin+190+largBarraMax+8, y+9);
        y += 20;
      });
      y += 6;
    }

    /* ---------------- Top 5 maiores gastos ---------------- */
    if(y > 680){ doc.addPage(); y = margin; }
    doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 20;
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(33,31,51);
    doc.text('Top 5 maiores gastos', margin, y); y += 18;
    const top5 = pRankingGastos.slice(0,5);
    if(top5.length===0){
      doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(140,140,155);
      doc.text(`Nenhum gasto registrado em ${ano}.`, margin, y); y += 20;
    } else {
      doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(90,100,110);
      doc.text('Categoria', margin, y);
      doc.text('Valor', margin+280, y);
      doc.text('% do total', pageWidth-margin, y, {align:'right'});
      y += 8; doc.setDrawColor(220,225,230); doc.line(margin, y, pageWidth-margin, y); y += 14;
      doc.setFont('helvetica','normal'); doc.setFontSize(9.5);
      top5.forEach((l,i)=>{
        if(y > 780){ doc.addPage(); y = margin; }
        doc.setFont('helvetica','normal'); doc.setTextColor(33,31,51);
        doc.text(`${i+1}º ${l.categoria.nome}`, margin, y);
        doc.setFont('helvetica','bold');
        doc.text(fmtBRL(l.realizado), margin+280, y);
        doc.setFont('helvetica','normal'); doc.setTextColor(90,100,110);
        doc.text(fmtPct(l.percentual), pageWidth-margin, y, {align:'right'});
        y += 16;
      });
    }

    doc.setFontSize(8.5); doc.setTextColor(140,140,155);
    doc.text('FLYNOW GESTÃO · FLYNOW Consultoria de Negócios.', margin, Math.min(y+16, 815));

    const nomeArquivoEmpresa = (state.meta.empresa||'flynow').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'');
    doc.save(`relatorio-anual-${ano}-${nomeArquivoEmpresa||'flynow'}.pdf`);
    showToast('PDF gerado.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o PDF. Use a opção Imprimir como alternativa.', 'erro');
  }
}
