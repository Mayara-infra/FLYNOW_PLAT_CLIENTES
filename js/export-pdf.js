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
    const resultado = Calc.calcularPrecificacaoFicha(ficha, insumosPorId, state.taxas, custosFixosTotal);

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
