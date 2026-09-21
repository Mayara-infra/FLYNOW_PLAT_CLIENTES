/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Exportação em Excel (sistema completo)
   ---------------------------------------------------------------------
   Gera uma pasta de trabalho com 7 abas (Resumo, Insumos, Fichas
   Técnicas, Custos Fixos, Taxas, Precificação, Simulações). Sempre que
   possível, os valores são gravados como FÓRMULAS do Excel (não só o
   resultado calculado), para que o usuário possa alterar dados na
   planilha depois e ver os números recalculados pelo próprio Excel.
   ===================================================================== */

function addr(row, col){ return XLSX.utils.encode_cell({r:row-1, c:col-1}); }
function setF(ws, row, col, formula, valor){
  ws[addr(row,col)] = { t:'n', v: (typeof valor==='number' && isFinite(valor)) ? Math.round(valor*100)/100 : 0, f: formula };
}
function setV(ws, row, col, valor){
  ws[addr(row,col)] = typeof valor==='number' ? {t:'n', v:valor} : {t:'s', v:String(valor??'')};
}

function gerarExcelCompleto(){
  try{
    if(typeof XLSX === 'undefined'){ showToast('Biblioteca de Excel não carregou. Recarregue a página.', 'erro'); return; }
    const state = Store.get();
    if(state.insumos.length===0 && state.fichas.length===0){ showToast('Cadastre insumos e fichas técnicas antes de exportar.', 'erro'); return; }
    const wb = XLSX.utils.book_new();
    const precificacoes = obterPrecificacoesTodasFichas();
    const insumosPorId = Object.fromEntries(state.insumos.map(i=>[i.id,i]));

    /* ================= ABA: INSUMOS ================= */
    const insHeader = ['Nome','Categoria','Unidade compra','Qtd comprada','Valor pago (R$)','Fator p/ unidade base','Custo por unidade de compra (R$)','Custo por unidade base (R$)','Fornecedor','Data da compra'];
    const wsInsumos = XLSX.utils.aoa_to_sheet([insHeader]);
    state.insumos.forEach((ins, idx)=>{
      const row = idx+2;
      setV(wsInsumos,row,1,ins.nome); setV(wsInsumos,row,2,ins.categoria); setV(wsInsumos,row,3,ins.unidadeCompra);
      setV(wsInsumos,row,4,Number(ins.qtdComprada)||0); setV(wsInsumos,row,5,Number(ins.valorPago)||0);
      setV(wsInsumos,row,6, Calc.FATORES_UNIDADE[ins.unidadeCompra]||1);
      setF(wsInsumos,row,7, `E${row}/D${row}`, Calc.custoPorUnidadeCompra(ins));
      setF(wsInsumos,row,8, `E${row}/(D${row}*F${row})`, Calc.custoPorUnidadeBase(ins));
      setV(wsInsumos,row,9, ins.fornecedor||''); setV(wsInsumos,row,10, ins.dataCompra ? fmtData(ins.dataCompra) : '');
    });
    wsInsumos['!cols'] = insHeader.map(()=>({wch:20}));
    wsInsumos['!ref'] = XLSX.utils.encode_range({s:{r:0,c:0}, e:{r:Math.max(state.insumos.length,1), c:insHeader.length-1}});
    XLSX.utils.book_append_sheet(wb, wsInsumos, 'Insumos');

    /* ================= ABA: FICHAS TÉCNICAS ================= */
    const ftHeader = ['Produto','Insumo','Qtd utilizada','Unidade uso','Fator uso (base)','Custo unitário base (R$)','Custo do item (R$)'];
    const ftRows = [];
    state.fichas.forEach(f=>{ f.itens.forEach(it=>{ ftRows.push({ficha:f, item:it}); }); });
    const wsFichas = XLSX.utils.aoa_to_sheet([ftHeader]);
    ftRows.forEach(({ficha,item}, idx)=>{
      const row = idx+2;
      const insumo = insumosPorId[item.insumoId];
      const fatorUso = Calc.FATORES_UNIDADE[item.unidadeUso]||1;
      const r = Calc.calcularItemFicha(item, insumo);
      setV(wsFichas,row,1, ficha.nome); setV(wsFichas,row,2, insumo?insumo.nome:'(insumo removido)');
      setV(wsFichas,row,3, Number(item.qtdUtilizada)||0); setV(wsFichas,row,4, item.unidadeUso);
      setV(wsFichas,row,5, fatorUso);
      if(insumo){
        setF(wsFichas,row,6, `IFERROR(VLOOKUP(B${row},Insumos!$A:$H,8,FALSE),0)`, Calc.custoPorUnidadeBase(insumo));
        setF(wsFichas,row,7, `C${row}*E${row}*F${row}`, r.custo);
      } else {
        setV(wsFichas,row,6, 0); setV(wsFichas,row,7, 0);
      }
    });
    if(ftRows.length===0) setV(wsFichas,2,1,'(nenhum insumo adicionado às fichas técnicas ainda)');
    wsFichas['!cols'] = ftHeader.map(()=>({wch:20}));
    wsFichas['!ref'] = XLSX.utils.encode_range({s:{r:0,c:0}, e:{r:Math.max(ftRows.length,1), c:ftHeader.length-1}});
    XLSX.utils.book_append_sheet(wb, wsFichas, 'Fichas Técnicas');
    const ULTIMA_LINHA_FICHAS = Math.max(ftRows.length+1, 2);

    /* ================= ABA: CUSTOS FIXOS ================= */
    const cfHeader = ['Categoria','Descrição','Valor mensal (R$)'];
    const wsCustos = XLSX.utils.aoa_to_sheet([cfHeader]);
    state.custosFixos.forEach((c,idx)=>{ const row=idx+2; setV(wsCustos,row,1,c.categoria); setV(wsCustos,row,2,c.descricao||''); setV(wsCustos,row,3,Number(c.valorMensal)||0); });
    const linhaTotalCustos = state.custosFixos.length+2;
    setV(wsCustos, linhaTotalCustos, 1, 'TOTAL DE CUSTOS FIXOS MENSAIS');
    if(state.custosFixos.length>0){
      setF(wsCustos, linhaTotalCustos, 3, `SUM(C2:C${state.custosFixos.length+1})`, Calc.totalCustosFixos(state.custosFixos));
    } else {
      setV(wsCustos, linhaTotalCustos, 3, 0); // sem itens ainda — evita fórmula que referenciaria a própria linha de total
    }
    wsCustos['!cols'] = [{wch:22},{wch:30},{wch:20}];
    wsCustos['!ref'] = XLSX.utils.encode_range({s:{r:0,c:0}, e:{r:linhaTotalCustos-1, c:cfHeader.length-1}});
    XLSX.utils.book_append_sheet(wb, wsCustos, 'Custos Fixos');
    const CEL_TOTAL_CUSTOS_FIXOS = `'Custos Fixos'!C${linhaTotalCustos}`;

    /* ================= ABA: TAXAS ================= */
    const txHeader = ['Nome','Tipo','Percentual (%)'];
    const wsTaxas = XLSX.utils.aoa_to_sheet([txHeader]);
    state.taxas.forEach((t,idx)=>{ const row=idx+2; setV(wsTaxas,row,1,t.nome); setV(wsTaxas,row,2,t.tipo); setV(wsTaxas,row,3,Number(t.percentual)||0); });
    const linhaTotalTaxas = state.taxas.length+2;
    setV(wsTaxas, linhaTotalTaxas, 1, 'SOMA DOS PERCENTUAIS');
    if(state.taxas.length>0){
      setF(wsTaxas, linhaTotalTaxas, 3, `SUM(C2:C${state.taxas.length+1})`, Calc.somaPercentuaisTaxas(state.taxas));
    } else {
      setV(wsTaxas, linhaTotalTaxas, 3, 0); // sem itens ainda — evita fórmula que referenciaria a própria linha de total
    }
    wsTaxas['!cols'] = [{wch:22},{wch:16},{wch:16}];
    wsTaxas['!ref'] = XLSX.utils.encode_range({s:{r:0,c:0}, e:{r:linhaTotalTaxas-1, c:txHeader.length-1}});
    XLSX.utils.book_append_sheet(wb, wsTaxas, 'Taxas');
    const CEL_SOMA_TAXAS = `Taxas!C${linhaTotalTaxas}`;

    /* ================= ABA: PRECIFICAÇÃO ================= */
    const pfHeader = ['Produto','Custo insumos (R$)','Custos adicionais (R$)','Custo variável total (R$)','Percentuais (%)','Margem desejada (%)','Preço atual (R$)','Preço sugerido (R$)','Lucro estimado (R$)','Margem de contribuição (R$)'];
    const wsPrecificacao = XLSX.utils.aoa_to_sheet([pfHeader]);
    state.fichas.forEach((f,idx)=>{
      const row = idx+2;
      const { resultado } = precificacoes.find(p=>p.ficha.id===f.id);
      setV(wsPrecificacao,row,1,f.nome);
      setF(wsPrecificacao,row,2, `SUMIF('Fichas Técnicas'!$A$2:$A$${ULTIMA_LINHA_FICHAS},A${row},'Fichas Técnicas'!$G$2:$G$${ULTIMA_LINHA_FICHAS})`, resultado.custoInsumos||0);
      setV(wsPrecificacao,row,3, resultado.custoAdicionais||0);
      setF(wsPrecificacao,row,4, `B${row}+C${row}`, resultado.custoVariavelUnitario||0);
      // Fase 4, parte 40: quando este produto tem uma "taxa específica" em %
      // (ex: comissão de marketplace só dele), ela se soma à taxa geral —
      // um número fixo somado à fórmula, não uma referência de célula
      // (não existe uma coluna própria pra ela nesta planilha ainda), pra
      // "Preço sugerido" (coluna H) continuar batendo com o valor calculado
      // no sistema.
      const taxaEspecificaPctExcel = Number(resultado.taxaEspecificaPct)||0;
      setF(wsPrecificacao,row,5, taxaEspecificaPctExcel>0 ? `${CEL_SOMA_TAXAS}+${taxaEspecificaPctExcel}` : CEL_SOMA_TAXAS, resultado.percentuaisSoma||0);
      setV(wsPrecificacao,row,6, Number(f.margemDesejadaPct)||0);
      setV(wsPrecificacao,row,7, f.precoAtual || 0);
      setF(wsPrecificacao,row,8, `IF(E${row}>=100,"—",D${row}*(1+F${row}/100)/(1-E${row}/100))`, resultado.erro?0:resultado.preco);
      setF(wsPrecificacao,row,9, `IF(ISNUMBER(H${row}),H${row}*(1-(E${row}/100))-D${row},"—")`, resultado.erro?0:resultado.lucroUnit);
      setF(wsPrecificacao,row,10, `IF(ISNUMBER(H${row}),H${row}-D${row}-H${row}*(E${row}/100),"—")`, resultado.erro?0:resultado.margemContribuicaoUnit);
    });
    wsPrecificacao['!cols'] = pfHeader.map(()=>({wch:19}));
    wsPrecificacao['!ref'] = XLSX.utils.encode_range({s:{r:0,c:0}, e:{r:Math.max(state.fichas.length,1), c:pfHeader.length-1}});
    XLSX.utils.book_append_sheet(wb, wsPrecificacao, 'Precificação');

    /* ================= ABA: SIMULAÇÕES ================= */
    const custoFixoTotalCalc = Calc.totalCustosFixos(state.custosFixos);
    const smHeader = ['Produto','Preço simulado (R$)','Quantidade simulada/mês','Custo variável unit. (R$)','Percentuais (%)','Faturamento (R$)','Lucro unitário (R$)','Lucro total (R$)','Custos fixos (R$)','Resultado mensal (R$)'];
    const wsSim = XLSX.utils.aoa_to_sheet([smHeader]);
    state.fichas.forEach((f,idx)=>{
      const row = idx+2;
      const { resultado } = precificacoes.find(p=>p.ficha.id===f.id);
      const precoBase = resultado.erro ? 0 : resultado.preco;
      const qtdBase = f.volumeVendidoMensal || 100;
      const sim = Calc.simularCenario({ custoVariavelUnitario: resultado.custoVariavelUnitario||0, percentuaisSobrePrecoPct: resultado.percentuaisSoma||0, preco: precoBase, quantidade: qtdBase, custosFixosMensaisTotal: custoFixoTotalCalc });
      setV(wsSim,row,1,f.nome);
      setV(wsSim,row,2, Math.round(precoBase*100)/100);
      setV(wsSim,row,3, qtdBase);
      setF(wsSim,row,4, `Precificação!D${idx+2}`, resultado.custoVariavelUnitario||0);
      // Mesmo ajuste da aba Precificação acima (Fase 4, parte 40).
      const taxaEspecificaPctSim = Number(resultado.taxaEspecificaPct)||0;
      setF(wsSim,row,5, taxaEspecificaPctSim>0 ? `${CEL_SOMA_TAXAS}+${taxaEspecificaPctSim}` : CEL_SOMA_TAXAS, resultado.percentuaisSoma||0);
      setF(wsSim,row,6, `B${row}*C${row}`, sim.faturamento);
      setF(wsSim,row,7, `B${row}-D${row}-B${row}*(E${row}/100)`, sim.lucroUnit);
      setF(wsSim,row,8, `G${row}*C${row}`, sim.lucroUnit*qtdBase);
      setF(wsSim,row,9, CEL_TOTAL_CUSTOS_FIXOS, custoFixoTotalCalc);
      setF(wsSim,row,10, `H${row}-I${row}`, sim.resultadoMensal);
    });
    wsSim['!cols'] = smHeader.map(()=>({wch:19}));
    wsSim['!ref'] = XLSX.utils.encode_range({s:{r:0,c:0}, e:{r:Math.max(state.fichas.length,1), c:smHeader.length-1}});
    XLSX.utils.book_append_sheet(wb, wsSim, 'Simulações');

    /* ================= ABA: RESUMO (primeira aba) ================= */
    const custoFixoTotal = Calc.totalCustosFixos(state.custosFixos);
    const validos = precificacoes.filter(p=>!p.resultado.erro);
    const margemMedia = validos.length ? validos.reduce((s,p)=>s+p.resultado.margemPct,0)/validos.length : null;
    const resumoRows = [
      ['FLYNOW GESTÃO'],
      ['FLYNOW Consultoria de Negócios — Exportação completa'],
      ['Gerado em', new Date().toLocaleDateString('pt-BR')],
      [],
      ['Empresa', state.meta.empresa || '—'],
      ['Faturamento médio mensal (informado)', state.meta.faturamentoMedioMensal || '—'],
      [],
      ['Insumos cadastrados', state.insumos.length],
      ['Fichas técnicas / produtos', state.fichas.length],
      ['Total de custos fixos mensais', Calc.arredonda(custoFixoTotal)],
      ['Soma dos percentuais (taxas/impostos)', Calc.arredonda(Calc.somaPercentuaisTaxas(state.taxas))+'%'],
      ['Margem média (produtos com preço calculado)', margemMedia!=null ? Calc.arredonda(margemMedia)+'%' : '—'],
      [],
      ['⚠ Fórmula de precificação', 'PROVISÓRIA — ver aba Precificação e o arquivo js/calculos.js. Metodologia oficial da FLYNOW ainda não definida.'],
      ['Abas desta planilha', 'Insumos, Fichas Técnicas, Custos Fixos, Taxas, Precificação e Simulações contêm fórmulas do Excel — você pode alterar valores (ex: preço de um insumo) e os totais recalculam automaticamente.']
    ];
    const wsResumo = XLSX.utils.aoa_to_sheet(resumoRows);
    wsResumo['!cols'] = [{wch:38},{wch:60}];
    XLSX.utils.book_append_sheet(wb, wsResumo, 'Resumo');
    // Reordena para o Resumo ficar como primeira aba
    wb.SheetNames = ['Resumo', ...wb.SheetNames.filter(n=>n!=='Resumo')];

    const dataStr = new Date().toISOString().substring(0,10);
    XLSX.writeFile(wb, `precificacao-flynow-completo-${dataStr}.xlsx`);
    showToast('Excel gerado com sucesso.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o Excel.', 'erro');
  }
}

/* =====================================================================
   Ajuste pós-7.3 (ponto 5 da lista de ajustes) — exportar a Lista de
   Compras em Excel, com fórmula de "Valor de compra" (Comprar × custo
   unitário) para o usuário poder ajustar quantidades na própria planilha.
   ===================================================================== */
function gerarExcelListaCompras(){
  try{
    if(typeof XLSX === 'undefined'){ showToast('Biblioteca de Excel não carregou. Recarregue a página.', 'erro'); return; }
    const itens = _itensParaListaCompras();
    if(itens.length===0){ showToast('Nenhum item na lista de compras para exportar.', 'erro'); return; }
    const linhas = itens.map(it=>{
      const comprar = Calc.quantidadeParaComprar(it) ?? 0;
      return { ...it, comprar };
    });

    const wb = XLSX.utils.book_new();
    const header = ['Produto','Categoria','Estoque atual','Estoque máximo','Comprar','Custo unitário (R$)','Valor de compra (R$)'];
    const ws = XLSX.utils.aoa_to_sheet([header]);
    linhas.forEach((l,idx)=>{
      const row = idx+2;
      setV(ws,row,1,l.nome); setV(ws,row,2,l.categoria||'');
      setV(ws,row,3,Number(l.estoqueQtd)||0); setV(ws,row,4,Number(l.estoqueMaximo)||0);
      setF(ws,row,5, `MAX(0,D${row}-C${row})`, l.comprar);
      setV(ws,row,6, l.custoUnitario!=null ? Number(l.custoUnitario) : 0);
      setF(ws,row,7, `E${row}*F${row}`, l.custoUnitario!=null ? l.comprar*l.custoUnitario : 0);
    });
    const linhaTotal = linhas.length+2;
    setV(ws, linhaTotal, 1, 'TOTAL ESTIMADO DA COMPRA');
    setF(ws, linhaTotal, 7, `SUM(G2:G${linhas.length+1})`, linhas.reduce((s,l)=>s+(l.custoUnitario!=null?l.comprar*l.custoUnitario:0),0));
    ws['!cols'] = header.map(()=>({wch:20}));
    ws['!ref'] = XLSX.utils.encode_range({s:{r:0,c:0}, e:{r:linhaTotal-1, c:header.length-1}});
    XLSX.utils.book_append_sheet(wb, ws, 'Lista de Compras');

    const dataStr = new Date().toISOString().substring(0,10);
    XLSX.writeFile(wb, `lista-de-compras-flynow-${dataStr}.xlsx`);
    showToast('Excel gerado com sucesso.');
  }catch(e){
    console.error(e);
    showToast('Não foi possível gerar o Excel.', 'erro');
  }
}
