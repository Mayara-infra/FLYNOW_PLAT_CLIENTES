/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Módulo de CÁLCULOS (Calc)
   ---------------------------------------------------------------------
   Toda fórmula financeira do sistema mora aqui, e só aqui. Nenhuma tela
   (render-*.js) faz conta por conta própria — todas chamam este módulo.

   Isso é proposital (pedido explícito do briefing, item 27/30): quando a
   FLYNOW validar a metodologia oficial de precificação, basta alterar as
   funções marcadas como "PROVISÓRIO" abaixo. O resto do sistema (telas,
   dashboard, relatórios, exportações) não precisa mudar.

   ⚠️ AVISO GERAL: a fórmula de preço sugerido usada aqui é PROVISÓRIA,
   criada apenas para viabilizar este protótipo. A metodologia oficial de
   precificação da FLYNOW ainda não foi definida pela equipe.
   ===================================================================== */

const Calc = {

  /* ---------------------------------------------------------------
     CONVERSÃO DE UNIDADES
     Famílias com conversão automática: peso (kg/g), volume (l/ml),
     comprimento (m/cm — pedido da Mayara, ex: insumo "treliça" comprado
     por metro) e contagem (unidade/dúzia). "Caixa", "pacote" e "outra"
     não têm um tamanho padrão — por isso são tratadas como unidades
     fechadas: a conversão só é automática se a unidade de uso for igual
     à unidade de compra; caso contrário, a quantidade é usada como está
     e um aviso é mostrado na tela.
  --------------------------------------------------------------- */
  FAMILIAS_UNIDADE: {
    kg: 'peso', g: 'peso',
    l: 'volume', ml: 'volume',
    m: 'comprimento', cm: 'comprimento',
    un: 'contagem', dz: 'contagem',
    cx: 'fechada', pacote: 'fechada', outra: 'fechada'
  },
  FATORES_UNIDADE: { kg:1000, g:1, l:1000, ml:1, m:100, cm:1, un:1, dz:12, cx:1, pacote:1, outra:1 },
  UNIDADES_DISPONIVEIS: [
    {valor:'kg', label:'kg'}, {valor:'g', label:'g'},
    {valor:'l', label:'litro'}, {valor:'ml', label:'ml'},
    {valor:'m', label:'m'}, {valor:'cm', label:'cm'},
    {valor:'un', label:'unidade'}, {valor:'dz', label:'dúzia'},
    {valor:'cx', label:'caixa'}, {valor:'pacote', label:'pacote'},
    {valor:'outra', label:'outra'}
  ],

  /** Converte a unidade de compra p/ conseguir comparar com a unidade de uso. */
  conversaoCompativel(unidadeCompra, unidadeUso){
    return this.FAMILIAS_UNIDADE[unidadeCompra] === this.FAMILIAS_UNIDADE[unidadeUso]
      && this.FAMILIAS_UNIDADE[unidadeCompra] !== 'fechada';
  },

  /** Custo por unidade de compra informada (ex: R$/kg, R$/l, R$/un). */
  custoPorUnidadeCompra(insumo){
    const qtd = Number(insumo.qtdComprada) || 0;
    const valor = Number(insumo.valorPago) || 0;
    if(qtd <= 0) return 0;
    return valor / qtd;
  },

  /** Custo por unidade "base" da família (g, ml ou un) — usado internamente para converter. */
  custoPorUnidadeBase(insumo){
    const qtd = Number(insumo.qtdComprada) || 0;
    const valor = Number(insumo.valorPago) || 0;
    const fator = this.FATORES_UNIDADE[insumo.unidadeCompra] || 1;
    const qtdBase = qtd * fator;
    if(qtdBase <= 0) return 0;
    return valor / qtdBase;
  },

  /**
   * Calcula o custo de UM item (linha de insumo) dentro de uma ficha técnica.
   * Busca o preço automaticamente do insumo — o usuário nunca digita o
   * preço de novo na ficha técnica.
   */
  calcularItemFicha(item, insumo){
    if(!insumo) return { custo:0, erro:'Insumo não encontrado (pode ter sido excluído).', compativel:true };
    const qtdUso = Number(item.qtdUtilizada) || 0;
    const compativel = this.conversaoCompativel(insumo.unidadeCompra, item.unidadeUso) || insumo.unidadeCompra===item.unidadeUso;
    let custo;
    if(insumo.unidadeCompra === item.unidadeUso){
      custo = this.custoPorUnidadeCompra(insumo) * qtdUso;
    } else if(this.conversaoCompativel(insumo.unidadeCompra, item.unidadeUso)){
      const fatorUso = this.FATORES_UNIDADE[item.unidadeUso] || 1;
      custo = this.custoPorUnidadeBase(insumo) * qtdUso * fatorUso;
    } else {
      // Unidades de famílias diferentes (ex: comprou em "caixa", usa em "g"): não há conversão
      // automática possível. Usamos a quantidade como proporção direta e sinalizamos o problema.
      custo = this.custoPorUnidadeCompra(insumo) * qtdUso;
    }
    return { custo, erro: null, compativel };
  },

  /**
   * Calcula o custo total de um insumo PREPARADO (sub-receita/preparo
   * interno, ex: "Massa pronta de salgado", "Frango cozido desfiado"),
   * somando o custo de cada ingrediente da receita — mesma lógica de
   * calcularCustoFicha, reaproveitando calcularItemFicha item a item.
   * Diferente de uma ficha técnica, um preparo não tem "custos
   * adicionais" próprios (embalagem/frete/taxas) — esses custos, se
   * existirem, entram no produto final que usa o preparo, não aqui.
   * Também recalcula "ao vivo": se o preço de um ingrediente mudar, o
   * custo do preparo muda junto, sem precisar salvar nada de novo.
   */
  calcularCustoPreparo(itensPreparo, insumosPorId){
    const itens = (itensPreparo||[]).map(item=>{
      const insumo = insumosPorId[item.insumoBaseId];
      const r = this.calcularItemFicha({qtdUtilizada:item.qtdUtilizada, unidadeUso:item.unidadeUso}, insumo);
      return { item, insumo, custo: r.custo, erro: r.erro, compativel: r.compativel };
    });
    const custoTotal = itens.reduce((soma,i)=>soma + (i.custo||0), 0);
    return { itens, custoTotal };
  },

  /**
   * Calcula o custo total de uma ficha técnica (produto), somando todos os
   * insumos + custos adicionais. Sempre recalcula "ao vivo" a partir do
   * preço ATUAL de cada insumo na base — é assim que a atualização de
   * preço de um insumo se propaga automaticamente para todas as fichas
   * que o utilizam (não existe custo "congelado" salvo em disco).
   */
  calcularCustoFicha(ficha, insumosPorId){
    const itens = (ficha.itens||[]).map(item=>{
      const insumo = insumosPorId[item.insumoId];
      const r = this.calcularItemFicha(item, insumo);
      return { item, insumo, custo: r.custo, erro: r.erro, compativel: r.compativel };
    });
    const custoInsumos = itens.reduce((soma,i)=>soma + (i.custo||0), 0);
    const ca = ficha.custosAdicionais || {embalagem:0,frete:0,taxas:0,outros:0,taxaTipo:'rs'};
    // Fase 4, parte 40: "Taxas específicas deste produto" pode ser R$
    // (padrão, sempre foi — soma aqui como um CUSTO, igual embalagem/
    // frete/outros) ou % (taxaTipo==='pct' — ex: comissão de marketplace,
    // um percentual sobre o PREÇO DE VENDA, não sobre o custo). Quando é
    // %, não entra na soma de custo nenhuma — em vez disso, é devolvida
    // separada (taxaEspecificaPct) para calcularPrecificacaoFicha somar
    // junto dos percentuais gerais (Configurações → Taxas e Despesas) e
    // embutir no preço, do mesmo jeito que eles já fazem.
    const taxaEhPercentual = ca.taxaTipo==='pct';
    const taxaEspecificaRS = taxaEhPercentual ? 0 : (Number(ca.taxas)||0);
    const taxaEspecificaPct = taxaEhPercentual ? (Number(ca.taxas)||0) : 0;
    const custoAdicionais = (Number(ca.embalagem)||0) + (Number(ca.frete)||0) + taxaEspecificaRS + (Number(ca.outros)||0);
    // Produto de revenda não tem itens/insumos — o custo dele é o preço de
    // compra informado no cadastro. Sem isso, custoVariavelUnitario ficava
    // zerado para todo produto de revenda e o cálculo de preço/margem era
    // descartado inteiro (ver calcularPrecoSugerido: custo<=0 -> erro),
    // escondendo até a margem real (comparacaoPrecoAtual) em várias telas.
    const custoCompra = ficha.tipoProduto==='revenda' ? (Number(ficha.precoCompra)||0) : 0;
    const custoVariavelUnitario = custoInsumos + custoAdicionais + custoCompra;
    return { itens, custoInsumos, custoAdicionais, custoCompra, custoVariavelUnitario, taxaEspecificaPct };
  },

  /* ---------------------------------------------------------------
     PRECIFICAÇÃO — metodologia oficial FLYNOW ("O que forma um
     preço?" / "Precificação de Serviços/Produtos"), incorporada no
     Ajuste de metodologia (ver sql/020): o custo-base aqui já pode vir
     com o custo fixo rateado embutido (decisão da usuária — antes era
     só uma indicação separada), e o preço com margem passa por um
     ajuste final de posicionamento (%, livre, pode ser negativo).

     Ajuste pedido pela usuária (ponto 4 da lista de ajustes pós-Etapa
     7, mantido): "a margem de lucro desejada deve ser em cima do
     custo estimado" — incide sobre o CUSTO (uma espécie de markup,
     embora a usuária continue chamando de "margem"), não sobre o
     preço de venda. Os percentuais (impostos/taxas/comissões)
     continuam incidindo sobre o preço de venda final, embutidos por
     divisão — é assim que eles ficam garantidos no preço, mesmo sendo
     cobrados "por fora" do custo. Por fim, o posicionamento (%) ajusta
     o preço já com margem e percentuais embutidos.

         Preço com margem = Custo base unitário × (1 + margem desejada %)
                             ──────────────────────────────────────────────
                                      1 − percentuais %

         Preço final = Preço com margem × (1 + posicionamento %)

     "Custo base unitário" (parâmetro custoVariavelUnitario, nome
     mantido por compatibilidade) pode ser só o custo variável (caso de
     uso genérico, ex: tests/simulador) ou já vir somado ao custo fixo
     rateado — quem decide isso é quem chama esta função
     (calcularPrecificacaoFicha/calcularPrecificacaoServico).
  --------------------------------------------------------------- */
  calcularPrecoSugerido({custoVariavelUnitario, margemDesejadaPct, percentuaisSobrePrecoPct, posicionamentoPct}){
    const m = (Number(margemDesejadaPct)||0) / 100;
    const p = (Number(percentuaisSobrePrecoPct)||0) / 100;
    const pos = (Number(posicionamentoPct)||0) / 100;
    if(p >= 1){
      return { erro:true, mensagem:'A soma dos percentuais informados (impostos, taxas, comissões) é igual ou maior que 100%. Não é possível calcular um preço válido com esta fórmula — reduza os percentuais.' };
    }
    if(custoVariavelUnitario <= 0){
      return { erro:true, mensagem:'Este item ainda não tem custo (adicione insumos, tempo ou outros custos) ou o custo está zerado.' };
    }
    const precoAntesPercentuais = custoVariavelUnitario * (1 + m);
    const precoComMargem = precoAntesPercentuais / (1 - p);
    return { erro:false, preco: precoComMargem * (1 + pos), precoComMargem };
  },

  /** Soma dos percentuais de taxas/despesas cadastrados (impostos, cartão, delivery, comissão...). */
  somaPercentuaisTaxas(taxas){
    return (taxas||[]).reduce((soma,t)=>soma + (Number(t.percentual)||0), 0);
  },

  /**
   * Monta a precificação completa de uma ficha técnica: custo, preço
   * sugerido, lucro, margem de contribuição e ponto de equilíbrio.
   * Função "de mais alto nível" que orquestra as funções acima — é a
   * que as telas devem chamar.
   *
   * Ajuste de metodologia (ver sql/020) — antes o custo fixo rateado era
   * só uma INDICAÇÃO separada (nunca entrava na fórmula); agora entra
   * automaticamente no custo-base da margem (editável por produto via
   * ficha.custoFixoRateado; null = usa o rateio automático). Por isso o
   * 5º parâmetro `todasFichas` — necessário para o rateio automático (ele
   * usa o preço e o volume de TODOS os produtos, não só deste). O
   * posicionamento (ficha.posicionamentoPct) ajusta o preço já com
   * margem, por cima.
   *
   * Ajuste de metodologia 2 (rateio por FATURAMENTO, não mais por volume
   * de unidades) — a usuária notou que o rateio por volume (ver
   * custoFixoSugeridoPorUnidade, mantida abaixo só para compatibilidade
   * com o Ajuste 19) dava números "fora da realidade": ele tratava toda
   * unidade vendida como se pesasse o mesmo no custo fixo, então um
   * produto caro e um barato absorviam exatamente a mesma fatia por
   * unidade, e a taxa toda explodia se poucos produtos tivessem volume
   * cadastrado. `custoFixoRateadoPorFaturamento` (nova) rateia
   * proporcional ao FATURAMENTO ESPERADO (preço × volume) de cada
   * produto — confirmado com a usuária. Isso significa que um produto
   * sem preço de venda E volume vendido mensal PRÓPRIOS não recebe rateio
   * automático (precisa dos dois para estimar sua própria fatia) — antes,
   * pelo método uniforme, todo produto recebia a mesma taxa mesmo sem
   * dados próprios.
   *
   * "Margem de contribuição" (usada no Ponto de Equilíbrio) continua
   * definida do jeito contábil padrão — preço menos CUSTO VARIÁVEL
   * (sem o fixo rateado) menos percentuais — de propósito: o Ponto de
   * Equilíbrio já divide o custo fixo TOTAL por essa margem; se ela
   * também descontasse o rateio por unidade, o custo fixo seria
   * contado em dobro.
   */
  calcularPrecificacaoFicha(ficha, insumosPorId, taxas, custosFixosMensaisTotal, todasFichas){
    const custoFicha = this.calcularCustoFicha(ficha, insumosPorId);
    // Fase 4, parte 40: a % específica deste produto (se houver) se soma
    // aos percentuais gerais e é embutida no preço do mesmo jeito — ver
    // comentário em calcularCustoFicha.
    const percentuaisSoma = this.somaPercentuaisTaxas(taxas) + (custoFicha.taxaEspecificaPct||0);

    const itensParaRateio = (todasFichas||[]).map(f=>({ volumeVendidoMensal: f.volumeVendidoMensal, precoReferencia: f.precoAtual }));
    const rateioAutomatico = this.custoFixoRateadoPorFaturamento(itensParaRateio, custosFixosMensaisTotal);
    const custoFixoRateadoAutomatico = rateioAutomatico
      ? (rateioAutomatico.taxaPorUnidade({ volumeVendidoMensal: ficha.volumeVendidoMensal, precoReferencia: ficha.precoAtual }) ?? 0)
      : 0;
    const custoFixoRateadoEfetivo = (ficha.custoFixoRateado!=null) ? Number(ficha.custoFixoRateado) : custoFixoRateadoAutomatico;
    const custoBaseParaMargem = custoFicha.custoVariavelUnitario + custoFixoRateadoEfetivo;

    const resultadoPreco = this.calcularPrecoSugerido({
      custoVariavelUnitario: custoBaseParaMargem,
      margemDesejadaPct: ficha.margemDesejadaPct,
      percentuaisSobrePrecoPct: percentuaisSoma,
      posicionamentoPct: ficha.posicionamentoPct
    });

    if(resultadoPreco.erro){
      return { ...custoFicha, percentuaisSoma, custoFixoRateadoEfetivo, custoFixoRateadoAutomatico, custoBaseParaMargem, erro:true, mensagem: resultadoPreco.mensagem };
    }

    const preco = resultadoPreco.preco;
    const valorPercentuaisRS = preco * (percentuaisSoma/100);
    // custoTotalUnitario/lucroUnit/margemPct passam a refletir o custo-base
    // COM o fixo rateado embutido (ajuste de metodologia) — antes só
    // consideravam o custo variável.
    const custoTotalUnitario = custoBaseParaMargem + valorPercentuaisRS;
    const lucroUnit = preco - custoTotalUnitario;
    const margemContribuicaoUnit = preco - custoFicha.custoVariavelUnitario - valorPercentuaisRS;
    // Ajuste pós-7.2 — "margem" sempre em cima do custo do produto (agora com
    // o fixo rateado embutido), nunca sobre o preço de venda. Calculada aqui
    // uma única vez para todas as telas (Precificação, Análise, Dashboard,
    // Excel) usarem o mesmo número em vez de recalcular (e possivelmente
    // divergir) cada uma por conta própria.
    const margemPct = custoBaseParaMargem>0 ? (lucroUnit/custoBaseParaMargem)*100 : 0;
    // Pedido da usuária: além da margem sobre o custo (acima — a que o
    // sistema sempre chamou de "margem", na prática um markup), mostrar
    // TAMBÉM a margem calculada em cima do PREÇO DE VENDA sugerido — a
    // diferença clássica entre "markup" (sobre custo) e "margem" (sobre
    // preço). Este campo é um ADICIONAL: nunca substitui margemPct, só
    // complementa, para quem quiser ver as duas leituras lado a lado.
    const margemSobrePrecoPct = preco>0 ? (lucroUnit/preco)*100 : 0;

    let pontoEquilibrioUnidades = null, pontoEquilibrioReceita = null;
    if(custosFixosMensaisTotal>0 && margemContribuicaoUnit>0){
      pontoEquilibrioUnidades = custosFixosMensaisTotal / margemContribuicaoUnit;
      pontoEquilibrioReceita = pontoEquilibrioUnidades * preco;
    }

    let comparacaoPrecoAtual = null;
    if(ficha.precoAtual && ficha.precoAtual>0){
      const diff = preco - ficha.precoAtual;
      // custo total unitário pode variar ligeiramente com o preço atual (percentuais incidem sobre o preço);
      // recalculamos o custo total "no preço atual" para a margem atual ficar coerente.
      const custoTotalNoPrecoAtual = custoBaseParaMargem + (ficha.precoAtual*(percentuaisSoma/100));
      const lucroAtualEstimado = ficha.precoAtual - custoTotalNoPrecoAtual;
      // Mesma base do ajuste acima: margem atual também em cima do custo-base
      // (com o fixo rateado), para poder ser comparada de forma coerente com
      // a margem desejada (ambas na mesma unidade — % sobre o custo-base).
      const margemAtualPct = custoBaseParaMargem>0 ? (lucroAtualEstimado/custoBaseParaMargem)*100 : 0;
      // Mesmo adicional de margemSobrePrecoPct, só que para o preço ATUAL
      // (praticado hoje) em vez do preço sugerido.
      const margemAtualSobrePrecoPct = ficha.precoAtual>0 ? (lucroAtualEstimado/ficha.precoAtual)*100 : 0;
      comparacaoPrecoAtual = {
        precoAtual: ficha.precoAtual,
        diferencaRS: diff,
        diferencaPct: (diff/ficha.precoAtual)*100,
        margemAtualPct,
        margemAtualSobrePrecoPct,
        lucroAtualEstimado,
        custoTotalNoPrecoAtual
      };
    }

    return {
      ...custoFicha,
      percentuaisSoma, erro:false,
      custoFixoRateadoEfetivo, custoFixoRateadoAutomatico, custoBaseParaMargem,
      preco, valorPercentuaisRS, custoTotalUnitario, lucroUnit, margemContribuicaoUnit, margemPct, margemSobrePrecoPct,
      pontoEquilibrioUnidades, pontoEquilibrioReceita,
      comparacaoPrecoAtual
    };
  },

  /* ---------------------------------------------------------------
     PRECIFICAÇÃO DE SERVIÇOS — módulo novo (ver sql/020). Antes,
     `servicos` só tinha nome e valor, sem nenhum cálculo de custo. A
     usuária pediu para incluir: insumos usados (mesma interface de
     "Adicionar insumo" de Produtos), tempo estimado de execução × valor
     da hora (por serviço, não um valor único da empresa — decisão
     explícita dela), deslocamento (valor fixo em R$ por execução) e
     custo fixo rateado — com um pool PRÓPRIO de serviços, nunca somado
     ao pool de produtos (decisão explícita: "cada um calcula
     separado"), mesmo que isso signifique que o custo fixo total da
     empresa seja considerado duas vezes (uma no rateio de produtos,
     outra no de serviços) — risco já avisado e aceito pela usuária.
  --------------------------------------------------------------- */
  calcularCustoServico(servico, insumosPorId){
    const itens = (servico.itens||[]).map(item=>{
      const insumo = insumosPorId[item.insumoId];
      const r = this.calcularItemFicha(item, insumo);
      return { item, insumo, custo: r.custo, erro: r.erro, compativel: r.compativel };
    });
    const custoInsumos = itens.reduce((soma,i)=>soma + (i.custo||0), 0);
    const custoMaoDeObra = (Number(servico.tempoEstimadoHoras)||0) * (Number(servico.valorHora)||0);
    const custoDeslocamento = Number(servico.custoDeslocamento)||0;
    const custoVariavelUnitario = custoInsumos + custoMaoDeObra + custoDeslocamento;
    return { itens, custoInsumos, custoMaoDeObra, custoDeslocamento, custoVariavelUnitario };
  },

  /**
   * Monta a precificação completa de um serviço: mesma estrutura de
   * calcularPrecificacaoFicha (custo, preço sugerido, lucro, margem de
   * contribuição, ponto de equilíbrio), só que a partir do custo de
   * serviço (insumos + mão de obra + deslocamento) em vez do custo de
   * ficha técnica. `todosServicos` é o pool PRÓPRIO de serviços para o
   * rateio automático de custo fixo (nunca inclui produtos).
   */
  calcularPrecificacaoServico(servico, insumosPorId, taxas, custosFixosMensaisTotal, todosServicos){
    const custoServico = this.calcularCustoServico(servico, insumosPorId);
    const percentuaisSoma = this.somaPercentuaisTaxas(taxas);

    // Ajuste de metodologia 2 (rateio por faturamento, ver comentário em
    // calcularPrecificacaoFicha) — mesmo pool PRÓPRIO de serviços de
    // antes, só que a conta agora é por faturamento esperado (valor de
    // venda × volume), não por volume de execuções.
    const itensParaRateio = (todosServicos||[]).map(s=>({ volumeVendidoMensal: s.volumeVendidoMensal, precoReferencia: s.valor }));
    const rateioAutomatico = this.custoFixoRateadoPorFaturamento(itensParaRateio, custosFixosMensaisTotal);
    const custoFixoRateadoAutomatico = rateioAutomatico
      ? (rateioAutomatico.taxaPorUnidade({ volumeVendidoMensal: servico.volumeVendidoMensal, precoReferencia: servico.valor }) ?? 0)
      : 0;
    const custoFixoRateadoEfetivo = (servico.custoFixoRateado!=null) ? Number(servico.custoFixoRateado) : custoFixoRateadoAutomatico;
    const custoBaseParaMargem = custoServico.custoVariavelUnitario + custoFixoRateadoEfetivo;

    const resultadoPreco = this.calcularPrecoSugerido({
      custoVariavelUnitario: custoBaseParaMargem,
      margemDesejadaPct: servico.margemDesejadaPct,
      percentuaisSobrePrecoPct: percentuaisSoma,
      posicionamentoPct: servico.posicionamentoPct
    });

    if(resultadoPreco.erro){
      return { ...custoServico, percentuaisSoma, custoFixoRateadoEfetivo, custoFixoRateadoAutomatico, custoBaseParaMargem, erro:true, mensagem: resultadoPreco.mensagem };
    }

    const preco = resultadoPreco.preco;
    const valorPercentuaisRS = preco * (percentuaisSoma/100);
    const custoTotalUnitario = custoBaseParaMargem + valorPercentuaisRS;
    const lucroUnit = preco - custoTotalUnitario;
    const margemContribuicaoUnit = preco - custoServico.custoVariavelUnitario - valorPercentuaisRS;
    const margemPct = custoBaseParaMargem>0 ? (lucroUnit/custoBaseParaMargem)*100 : 0;
    // Mesmo adicional pedido pela usuária para Produtos (ver
    // calcularPrecificacaoFicha): margem sobre o PREÇO DE VENDA sugerido,
    // ao lado da margem sobre o custo — nunca substitui margemPct.
    const margemSobrePrecoPct = preco>0 ? (lucroUnit/preco)*100 : 0;

    let pontoEquilibrioUnidades = null, pontoEquilibrioReceita = null;
    if(custosFixosMensaisTotal>0 && margemContribuicaoUnit>0){
      pontoEquilibrioUnidades = custosFixosMensaisTotal / margemContribuicaoUnit;
      pontoEquilibrioReceita = pontoEquilibrioUnidades * preco;
    }

    // servicos.valor já existia (Etapa 4) e funciona como "preço de venda
    // atual" para esta comparação, mesmo papel de fichas_tecnicas.preco_atual.
    let comparacaoPrecoAtual = null;
    if(servico.valor && servico.valor>0){
      const diff = preco - servico.valor;
      const custoTotalNoPrecoAtual = custoBaseParaMargem + (servico.valor*(percentuaisSoma/100));
      const lucroAtualEstimado = servico.valor - custoTotalNoPrecoAtual;
      const margemAtualPct = custoBaseParaMargem>0 ? (lucroAtualEstimado/custoBaseParaMargem)*100 : 0;
      const margemAtualSobrePrecoPct = servico.valor>0 ? (lucroAtualEstimado/servico.valor)*100 : 0;
      comparacaoPrecoAtual = {
        precoAtual: servico.valor,
        diferencaRS: diff,
        diferencaPct: (diff/servico.valor)*100,
        margemAtualPct,
        margemAtualSobrePrecoPct,
        lucroAtualEstimado
      };
    }

    return {
      ...custoServico,
      percentuaisSoma, erro:false,
      custoFixoRateadoEfetivo, custoFixoRateadoAutomatico, custoBaseParaMargem,
      preco, valorPercentuaisRS, custoTotalUnitario, lucroUnit, margemContribuicaoUnit, margemPct, margemSobrePrecoPct,
      pontoEquilibrioUnidades, pontoEquilibrioReceita,
      comparacaoPrecoAtual
    };
  },

  /* ---------------------------------------------------------------
     SIMULADOR — recalcula lucro/faturamento/margem para um cenário
     hipotético de preço, margem e quantidade, sem alterar os dados
     cadastrados.
  --------------------------------------------------------------- */
  simularCenario({custoVariavelUnitario, percentuaisSobrePrecoPct, preco, quantidade, custosFixosMensaisTotal}){
    const p = (Number(percentuaisSobrePrecoPct)||0)/100;
    const custoPercentualRS = preco * p;
    const lucroUnit = preco - custoVariavelUnitario - custoPercentualRS;
    const faturamento = preco * quantidade;
    const resultadoMensal = (lucroUnit*quantidade) - (Number(custosFixosMensaisTotal)||0);
    // Ajuste pós-7.2 — margem em cima do custo (mesma base usada em toda a
    // Precificação), não sobre o preço simulado.
    const margemPct = custoVariavelUnitario>0 ? (lucroUnit/custoVariavelUnitario)*100 : 0;
    return { lucroUnit, faturamento, resultadoMensal, margemPct };
  },

  /* ---------------------------------------------------------------
     META DE FATURAMENTO
  --------------------------------------------------------------- */
  calcularMetaFaturamento({metaRS, preco, lucroUnit, custosFixosMensaisTotal, diasVenda}){
    if(!metaRS || metaRS<=0 || !preco || preco<=0) return null;
    const unidades = metaRS/preco;
    const dias = diasVenda>0 ? diasVenda : 26;
    const porDia = unidades/dias;
    const faturamentoEstimado = unidades*preco;
    const resultadoEstimado = (unidades*lucroUnit) - (Number(custosFixosMensaisTotal)||0);
    return { unidades, porDia, faturamentoEstimado, resultadoEstimado };
  },

  /** Total de custos fixos mensais cadastrados. */
  totalCustosFixos(custosFixos){
    return (custosFixos||[]).reduce((s,c)=>s + (Number(c.valorMensal)||0), 0);
  },

  /**
   * Fase 4/parte 42 — soma do valor mensal dos Custos Fixos vinculados a
   * uma categoria de saída (Store.obterOuCriarCategoriaSaidaPorNome liga
   * cada custo fixo a uma categoria de verdade). Diferente de uma parcela
   * de cartão (que só vale num mês específico), um custo fixo é recorrente
   * — o mesmo valor mensal vale pra qualquer mês/ano, então esta função não
   * recebe mês/ano nenhum. Usado por planejadoXRealizado para "puxar"
   * automaticamente o valor planejado da categoria, sem a usuária ter que
   * digitar de novo o mesmo número que já cadastrou em Custos Fixos.
   */
  custosFixosPorCategoria(custosFixos, categoriaId){
    return (custosFixos||[]).filter(c=>c.categoriaId===categoriaId).reduce((s,c)=>s+(Number(c.valorMensal)||0), 0);
  },

  /**
   * Ajuste 19, ponto 5 — pedido da usuária: "quero que os custos fixos
   * cadastrados seja usado automaticamente dentro das fichas técnicas,
   * que o valor já venha como indicação pra ser usado por produto."
   * Metodologia: rateio proporcional ao volume vendido mensal — o custo
   * fixo total é dividido pela soma do volume vendido mensal (campo já
   * existente na ficha técnica/serviço) de todos os itens que tiverem
   * esse campo preenchido, resultando numa taxa ÚNICA de custo fixo por
   * unidade, igual para todo item do grupo (cada unidade vendida absorve
   * a mesma fatia do fixo). Só devolve um valor quando há base
   * suficiente pra calcular (custo fixo cadastrado > 0 E pelo menos um
   * item com volume mensal > 0) — nunca inventa um volume nem assume
   * igualdade entre itens sem volume informado.
   *
   * ⚠️ SUBSTITUÍDA como método automático padrão pelo ajuste de
   * metodologia 2, logo abaixo (`custoFixoRateadoPorFaturamento`) — a
   * usuária notou que ratear por volume de UNIDADES tratava um produto
   * caro e um barato como se pesassem o mesmo no custo fixo, gerando
   * números "fora da realidade" quando poucos produtos tinham volume
   * cadastrado. Mantida aqui, sem alterações, só por compatibilidade com
   * o Ajuste 19 (a tela de Precificação e `calcularPrecificacaoFicha`/
   * `calcularPrecificacaoServico` não chamam mais esta função — chamam
   * `custoFixoRateadoPorFaturamento`).
   */
  custoFixoSugeridoPorUnidade(fichas, custosFixosMensaisTotal){
    const comVolume = (fichas||[]).filter(f=>f.volumeVendidoMensal!=null && f.volumeVendidoMensal>0);
    const somaVolumes = comVolume.reduce((s,f)=>s+f.volumeVendidoMensal, 0);
    if(!(custosFixosMensaisTotal>0) || somaVolumes<=0) return null;
    return {
      taxaPorUnidade: custosFixosMensaisTotal / somaVolumes,
      somaVolumes,
      produtosConsiderados: comVolume.length
    };
  },

  /**
   * Ajuste de metodologia 2 — rateio de custo fixo por FATURAMENTO
   * ESPERADO (preço de venda × volume vendido mensal), substituindo o
   * rateio por volume de unidades (`custoFixoSugeridoPorUnidade`, acima)
   * como método automático padrão. Pedido direto da usuária depois de ver
   * um número "muito fora da realidade": dividir pela quantidade de
   * unidades faz um produto caro e um barato absorverem exatamente a
   * mesma fatia por unidade — aqui, cada item absorve uma fatia
   * proporcional ao quanto ele CONTRIBUI para o faturamento total
   * esperado da empresa (produto mais caro ou mais vendido absorve mais).
   *
   * `itens`: array de `{ volumeVendidoMensal, precoReferencia }` — quem
   * chama monta esse formato a partir de fichas (precoReferencia =
   * ficha.precoAtual) ou serviços (precoReferencia = servico.valor); ver
   * calcularPrecificacaoFicha/calcularPrecificacaoServico. Só considera
   * itens com AMBOS os campos preenchidos e > 0 — sem os dois não dá pra
   * estimar o faturamento esperado daquele item.
   *
   * Devolve null quando não há base suficiente (mesmo princípio de
   * sempre: nunca inventa um número). Quando há, devolve quantos itens
   * entraram na conta, a soma do faturamento considerado, e uma função
   * `taxaPorUnidade(item)` — diferente do método antigo (uma taxa ÚNICA
   * pra todo mundo), aqui cada item tem sua própria taxa por unidade,
   * proporcional ao seu próprio preço. Um item sem `volumeVendidoMensal`
   * e `precoReferencia` PRÓPRIOS preenchidos não recebe uma taxa
   * automática (a função devolve null pra ele) — sem saber o preço/volume
   * dele, não dá pra estimar a fatia justa que cabe a ele.
   *
   * Mesmo princípio de sempre sobre o Ponto de Equilíbrio: NUNCA entra
   * nele (que usa o custo fixo total na íntegra, numa conta separada,
   * pra não contar o fixo em dobro) — ver comentário em
   * calcularPrecificacaoFicha. Chamar com os itens de `fichas` para o
   * pool de produtos e de `servicos` para o pool de serviços — pools
   * SEPARADOS por decisão explícita da usuária.
   */
  custoFixoRateadoPorFaturamento(itens, custosFixosMensaisTotal){
    const comDados = (itens||[]).filter(it => it.volumeVendidoMensal!=null && it.volumeVendidoMensal>0 && it.precoReferencia!=null && it.precoReferencia>0);
    const somaFaturamento = comDados.reduce((s,it)=>s + it.precoReferencia*it.volumeVendidoMensal, 0);
    if(!(custosFixosMensaisTotal>0) || somaFaturamento<=0) return null;
    return {
      somaFaturamento,
      itensConsiderados: comDados.length,
      taxaPorUnidade(item){
        if(!item || !(item.volumeVendidoMensal>0) || !(item.precoReferencia>0)) return null;
        const faturamentoItem = item.precoReferencia * item.volumeVendidoMensal;
        const fatia = custosFixosMensaisTotal * (faturamentoItem / somaFaturamento);
        return fatia / item.volumeVendidoMensal;
      }
    };
  },

  arredonda(v){ return Math.round(((Number(v)||0)+Number.EPSILON)*100)/100; },

  /* ---------------------------------------------------------------
     ETAPA 2 — ENTRADAS / SAÍDAS / PLANEJADO x REALIZADO
     Segue o princípio do Documento 03 (metodologia financeira): a
     pergunta central do controle é "quanto entra, quanto sai e qual é
     o resultado", e a comparação estimado x realizado deve ajudar a
     entender POR QUE o realizado ficou diferente do planejado — não só
     apontar a diferença. As funções abaixo só somam e comparam valores
     já cadastrados pelo usuário; nada aqui é estimado ou inventado.
  --------------------------------------------------------------- */

  /** Filtra lançamentos (entradas ou saídas) de um mês/ano específico. */
  filtrarPorMes(lancamentos, mes, ano){
    return (lancamentos||[]).filter(l=>{
      if(!l.data) return false;
      const d = new Date(l.data + 'T00:00:00');
      return (d.getMonth()+1)===mes && d.getFullYear()===ano;
    });
  },

  /**
   * Soma o valor de uma lista de lançamentos (entradas ou saídas).
   *
   * Ajuste 19, ponto 2 — pedido da usuária: "adicionar uma categoria...
   * 'Transferencia entre contas' e o sistema entender que essa categoria
   * é só registro e não der baixa no faturamento (nem entrada e saida)."
   * Como praticamente todo total financeiro do sistema passa por esta
   * função (Dashboard, Análise FLYNOW, Planejado x Realizado, relatório
   * em PDF, e as próprias telas de Entradas/Saídas), filtrar aqui — pelo
   * sinal `ehTransferencia` que Store recalcula a cada leitura a partir
   * da categoria do lançamento — garante que a exclusão vale em TODO
   * lugar do sistema, sem precisar caçar cada ponto que soma lançamentos.
   */
  somaLancamentos(lancamentos){
    return (lancamentos||[]).filter(l=>!l.ehTransferencia).reduce((s,l)=>s + (Number(l.valor)||0), 0);
  },

  /** Resumo de entradas, saídas e saldo de um mês/ano. */
  resumoMovimentacaoMes(entradas, saidas, mes, ano){
    const entradasMes = this.filtrarPorMes(entradas, mes, ano);
    const saidasMes = this.filtrarPorMes(saidas, mes, ano);
    const totalEntradas = this.somaLancamentos(entradasMes);
    const totalSaidas = this.somaLancamentos(saidasMes);
    return { totalEntradas, totalSaidas, saldo: totalEntradas - totalSaidas, entradasMes, saidasMes };
  },

  /**
   * Monta a comparação Planejado x Realizado de um mês/ano, categoria a
   * categoria.
   *
   * Pedido da usuária (Ajuste pós-69): "quero que no planejado e
   * realizado já venha todos os custos na tabela em todos os meses, e
   * fique somente para editar (...) resumindo todos os meses tenha
   * todas as categorias somente para editar" — antes, uma categoria só
   * aparecia aqui se tivesse um Planejado manual, algum lançamento
   * naquele mês, uma parcela de cartão ou um Custo Fixo vinculado; sem
   * nenhum desses, ela simplesmente sumia da tela, obrigando a usuária a
   * "adicionar" a categoria de novo todo mês via "+ Definir valor
   * planejado". Agora a lista é sempre TODAS as categorias cadastradas
   * (menos "Transferência entre contas" — nunca conta como faturamento
   * nem despesa, ver Ajuste 19), em qualquer mês: a tela vira só uma
   * lista para EDITAR, nunca para adicionar uma categoria que já existe
   * no cadastro.
   */
  planejadoXRealizado(state, mes, ano){
    const entradasMes = this.filtrarPorMes(state.entradas, mes, ano);
    const saidasMes = this.filtrarPorMes(state.saidas, mes, ano);
    const planejadoMes = (state.planejado||[]).filter(p=>p.mes===mes && p.ano===ano);
    // Pedido da usuária — compras no cartão de crédito entram como PREVISÃO
    // aqui: a parcela do mês soma em cima do valor planejado manual da
    // categoria escolhida na compra (nunca grava nada em `planejado`, é só
    // somado na hora de montar esta tela — ver Calc.parcelasCartaoNoMes).
    const parcelasCartaoMes = this.parcelasCartaoNoMes(state.comprasCartao, mes, ano);

    // Ajuste 19, ponto 2 — "Transferência entre contas" nunca aparece
    // aqui: como somaLancamentos já ignora esses lançamentos, o
    // realizado desta categoria seria sempre R$0,00, uma linha confusa e
    // sem sentido num comparativo planejado x realizado.
    const categorias = (state.categorias||[]).filter(c=>!c.transferencia);

    const linhas = categorias.map(categoria=>{
      const categoriaId = categoria.id;
      const planejado = planejadoMes.find(p=>p.categoriaId===categoriaId);
      const estimadoManual = planejado ? Number(planejado.valorEstimado) : null;
      const previstoCartao = parcelasCartaoMes
        .filter(({compra})=>compra.categoriaId===categoriaId)
        .reduce((s,{parcela})=>s+(Number(parcela.valor)||0), 0);
      // Fase 4/parte 42 — pedido da usuária: "quero que quando eu cadastre
      // os custos fixos nas categorias, já puxe em planejado x realizado...
      // para não digitar novamente". Custo fixo é recorrente (não tem
      // mês/ano), então soma igual em qualquer mês, do mesmo jeito que
      // previstoCartao já soma em cima do estimado manual.
      const previstoCustoFixo = this.custosFixosPorCategoria(state.custosFixos, categoriaId);
      const estimado = (estimadoManual!=null || previstoCartao>0 || previstoCustoFixo>0) ? (estimadoManual||0) + previstoCartao + previstoCustoFixo : null;
      const realizado = categoria.tipo==='entrada'
        ? this.somaLancamentos(entradasMes.filter(e=>e.categoriaId===categoriaId))
        : this.somaLancamentos(saidasMes.filter(s=>s.categoriaId===categoriaId));
      const diferenca = estimado!=null ? (realizado - estimado) : null;
      const diferencaPct = (estimado!=null && estimado>0) ? (diferenca/estimado)*100 : null;
      return { categoria, estimado, estimadoManual, previstoCartao, previstoCustoFixo, realizado, diferenca, diferencaPct };
    });

    linhas.sort((a,b)=> a.categoria.tipo===b.categoria.tipo ? a.categoria.nome.localeCompare(b.categoria.nome,'pt-BR',{sensitivity:'base'}) : (a.categoria.tipo==='entrada'?-1:1));
    return linhas;
  },

  /* ---------------------------------------------------------------
     ETAPA 3 — VENDAS, TICKET MÉDIO, PRODUTOS MAIS VENDIDOS
     A Metodologia de Crescimento FLYNOW é explícita: "não inventar
     ticket médio quando o dado não estiver disponível". Por isso estas
     funções só calculam em cima de vendas realmente registradas —
     nunca estimam ou simulam um valor.
  --------------------------------------------------------------- */

  /** Filtra vendas de um mês/ano específico. */
  filtrarVendasPorMes(vendas, mes, ano){
    return (vendas||[]).filter(v=>{
      if(!v.data) return false;
      const d = new Date(v.data + 'T00:00:00');
      return (d.getMonth()+1)===mes && d.getFullYear()===ano;
    });
  },

  /** Filtra vendas com data dentro de um intervalo (inclusive, "AAAA-MM-DD" nos dois extremos) — usado pelo comparativo semanal do Dashboard. */
  filtrarVendasPorIntervalo(vendas, dataInicio, dataFim){
    return (vendas||[]).filter(v=> v.data && v.data>=dataInicio && v.data<=dataFim);
  },

  /** Ticket médio = faturamento total das vendas ÷ número de vendas. null se não houver vendas. */
  ticketMedio(vendas){
    if(!vendas || vendas.length===0) return null;
    const total = vendas.reduce((s,v)=>s + (Number(v.valorTotal)||0), 0);
    return total / vendas.length;
  },

  /** Ranking de produtos (fichas técnicas) por quantidade vendida, a partir dos itens das vendas informadas. */
  produtosMaisVendidos(vendas, fichas){
    const porFicha = {};
    (vendas||[]).forEach(v=>{
      (v.itens||[]).forEach(it=>{
        if(!porFicha[it.fichaId]) porFicha[it.fichaId] = { fichaId: it.fichaId, quantidade:0, faturamento:0 };
        porFicha[it.fichaId].quantidade += Number(it.quantidade)||0;
        porFicha[it.fichaId].faturamento += (Number(it.quantidade)||0) * (Number(it.precoUnitario)||0);
      });
    });
    return Object.values(porFicha).map(p=>{
      const ficha = (fichas||[]).find(f=>f.id===p.fichaId);
      return { ...p, nome: ficha ? ficha.nome : 'Produto removido' };
    }).sort((a,b)=>b.quantidade-a.quantidade);
  },

  /**
   * Total vendido (faturamento) e contagem, separando pago x fiado — para
   * indicadores de recebimento. `entradas` (opcional) — pedido da Mayara:
   * "dando baixa de acordo com o valor que o cliente for pagando" (ver
   * Store.registrarPagamentoParcialVenda) — quando informado, "a receber
   * (fiado)" desconta os pagamentos PARCIAIS já recebidos de cada venda
   * fiado (pela soma das Entradas vinculadas a ela), mostrando o saldo
   * real que ainda falta em vez do valor total original da venda.
   */
  resumoVendas(vendas, entradas){
    const pagas = (vendas||[]).filter(v=>v.status==='pago');
    const fiado = (vendas||[]).filter(v=>v.status==='fiado');
    const saldoFiado = v=>{
      const total = Number(v.valorTotal)||0;
      if(!entradas) return total;
      const jaPago = entradas.filter(e=>e.vendaId===v.id).reduce((s,e)=>s + (Number(e.valor)||0), 0);
      return Math.max(total - jaPago, 0);
    };
    return {
      totalVendas: vendas.length,
      faturamentoTotal: vendas.reduce((s,v)=>s + (Number(v.valorTotal)||0), 0),
      totalFiado: fiado.reduce((s,v)=>s + saldoFiado(v), 0),
      quantidadeFiado: fiado.length,
      totalPago: pagas.reduce((s,v)=>s + (Number(v.valorTotal)||0), 0)
    };
  },

  /* ---------------------------------------------------------------
     ETAPA 4 — PRODUTOS/SERVIÇOS, ESTOQUE, CUSTOS FIXOS X VARIÁVEIS,
     SALDO INICIAL.
     Mesma regra de sempre: só calcula em cima de dados que o usuário
     realmente cadastrou (estoque preenchido, categoria classificada,
     lançamentos reais) — nunca estima ou inventa um valor.
  --------------------------------------------------------------- */

  /** Ranking de produtos E serviços vendidos, a partir dos itens das vendas informadas. */
  itensMaisVendidos(vendas, fichas, servicos){
    const porItem = {};
    (vendas||[]).forEach(v=>{
      (v.itens||[]).forEach(it=>{
        const chave = it.tipo==='servico' ? `servico:${it.servicoId}` : `produto:${it.fichaId}`;
        if(!porItem[chave]) porItem[chave] = { chave, tipo: it.tipo||'produto', fichaId: it.fichaId, servicoId: it.servicoId, quantidade:0, faturamento:0 };
        porItem[chave].quantidade += Number(it.quantidade)||0;
        porItem[chave].faturamento += (Number(it.quantidade)||0) * (Number(it.precoUnitario)||0);
      });
    });
    return Object.values(porItem).map(p=>{
      let nome = 'Item removido';
      if(p.tipo==='servico'){
        const s = (servicos||[]).find(x=>x.id===p.servicoId);
        nome = s ? s.nome : 'Serviço removido';
      }else{
        const f = (fichas||[]).find(x=>x.id===p.fichaId);
        nome = f ? f.nome : 'Produto removido';
      }
      return { ...p, nome };
    }).sort((a,b)=>b.quantidade-a.quantidade);
  },

  /**
   * Produtos com estoque controlado (estoqueQtd preenchido) que chegaram no
   * mínimo ou abaixo dele. Usa estoqueMinimo (Etapa 7.1); se por algum
   * motivo ainda não estiver preenchido, cai para o antigo estoqueReporEm
   * (Etapa 4) — nunca trata um produto com alerta configurado como "sem
   * alerta" só porque o dado ainda não migrou.
   */
  produtosComEstoqueBaixo(fichas){
    return (fichas||[]).filter(f=>{
      const minimo = f.estoqueMinimo ?? f.estoqueReporEm;
      return f.estoqueQtd!=null && minimo!=null && f.estoqueQtd<=minimo;
    });
  },

  /** Insumos com estoque controlado (estoqueQtd preenchido) que chegaram no mínimo ou abaixo dele — mesmo princípio de produtosComEstoqueBaixo, para o saldo de insumo (Etapa 7.1/7.2). */
  insumosComEstoqueBaixo(insumos){
    return (insumos||[]).filter(i=>i.estoqueQtd!=null && i.estoqueMinimo!=null && i.estoqueQtd<=i.estoqueMinimo);
  },

  /**
   * Quantos dias faltam para uma data de vencimento (negativo = já venceu
   * há N dias). Extraído numa função só pra Alertas.js e as telas de
   * Produtos/Insumos calcularem exatamente do mesmo jeito.
   */
  diasParaVencer(dataVencimento){
    if(!dataVencimento) return null;
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const venc = new Date(dataVencimento+'T00:00:00');
    return Math.round((venc - hoje) / 86400000);
  },

  /**
   * Fase 4/parte 43 — pedido da usuária: "PRECISO QUE ESSA DATA SEJA UM
   * DIA FIXO NO MES E SEJA ALERTADO MENSALMENTE." Substitui, para quem
   * migrar, a antiga data única de vencimento do Custo Fixo (que exigia
   * atualizar manualmente pra próxima data depois de cada pagamento) por
   * um DIA FIXO do mês (1 a 31) — a PRÓXIMA ocorrência é recalculada aqui,
   * sempre a partir de "hoje": se o dia deste mês ainda não passou, é ele;
   * senão, é o mesmo dia do mês seguinte. Assim o alerta "renasce" sozinho
   * todo mês, sem nenhuma manutenção manual.
   * Meses mais curtos que o dia escolhido (ex: dia 31 em fevereiro) usam o
   * último dia daquele mês (nunca "dia 31 de fevereiro", que não existe).
   * `hojeRef` é opcional — só pra teste conseguir fixar "hoje" (produção
   * sempre usa a data real).
   */
  proximoVencimentoDiaFixo(diaVencimento, hojeRef){
    if(!diaVencimento) return null;
    const hoje = hojeRef ? new Date(hojeRef) : new Date();
    hoje.setHours(0,0,0,0);
    const diaClamp = (ano, mes)=>{
      const ultimoDiaDoMes = new Date(ano, mes+1, 0).getDate();
      return new Date(ano, mes, Math.min(diaVencimento, ultimoDiaDoMes));
    };
    let candidato = diaClamp(hoje.getFullYear(), hoje.getMonth());
    if(candidato < hoje) candidato = diaClamp(hoje.getFullYear(), hoje.getMonth()+1);
    return candidato;
  },

  /** Dias até a próxima ocorrência do dia fixo de vencimento de um Custo Fixo — ver proximoVencimentoDiaFixo (nunca negativo: já rola pro mês seguinte sozinho quando o dia deste mês passa). */
  diasParaProximoVencimentoDiaFixo(diaVencimento, hojeRef){
    const proximo = this.proximoVencimentoDiaFixo(diaVencimento, hojeRef);
    if(!proximo) return null;
    const hoje = hojeRef ? new Date(hojeRef) : new Date();
    hoje.setHours(0,0,0,0);
    return Math.round((proximo - hoje) / 86400000);
  },

  /**
   * Ajuste 19, ponto 3 — pedido da usuária: "Adicionar um campo de
   * vencimento dos produtos e insumos, e alerta quando tiver com 15 dias
   * próximo do vencimento." Mesmo princípio já usado no lembrete de
   * vencimento dos Custos Fixos (Alertas.gerar, "custo_fixo_vencimento"),
   * mas com 15 dias de antecedência em vez de 7, e por produto/insumo em
   * vez de por custo fixo. Versão simples confirmada com a usuária: um
   * único campo de vencimento por produto/insumo (sem controle de lote
   * — ver js/store.js, addMovimentoEstoque). Continua avisando (como
   * "vencido") se a data já passou e ninguém atualizou.
   */
  produtosComVencimentoProximo(fichas){
    return (fichas||[]).filter(f=>f.dataVencimento).map(f=>({ ...f, diasParaVencer: this.diasParaVencer(f.dataVencimento) })).filter(f=>f.diasParaVencer<=15);
  },
  /** Mesmo princípio de produtosComVencimentoProximo, para insumos. */
  insumosComVencimentoProximo(insumos){
    return (insumos||[]).filter(i=>i.dataVencimento).map(i=>({ ...i, diasParaVencer: this.diasParaVencer(i.dataVencimento) })).filter(i=>i.diasParaVencer<=15);
  },

  /**
   * Quantidade sugerida de compra para um item (produto ou insumo) com
   * estoqueQtd/estoqueMaximo controlados — base da futura Lista de Compras
   * (Etapa 7.6). Nunca sugere um valor negativo (item acima do máximo não
   * "deve" nada). Retorna null quando não há estoqueMaximo/estoqueQtd
   * cadastrado — nunca inventa uma quantidade a partir de dado incompleto.
   */
  quantidadeParaComprar(item){
    if(!item || item.estoqueMaximo==null || item.estoqueQtd==null) return null;
    return Math.max(0, item.estoqueMaximo - item.estoqueQtd);
  },

  /**
   * Lucro automático de um produto de REVENDA (comprado pronto, sem
   * receita): lucro = preço de venda − preço de compra. Não se aplica a
   * produtos "fabricado" (o custo deles vem da ficha técnica/insumos,
   * não de um "preço de compra"). % é sempre sobre o CUSTO (markup),
   * conforme pedido — nunca sobre o preço de venda (isso seria margem,
   * um conceito diferente, que o sistema também usa em outras telas).
   * Retorna null nos campos que faltam, em vez de assumir zero.
   */
  lucroRevenda({precoCompra, precoVenda}){
    const compra = (precoCompra==null || precoCompra==='') ? null : Number(precoCompra);
    const venda = (precoVenda==null || precoVenda==='') ? null : Number(precoVenda);
    if(compra==null || venda==null) return { lucroRS:null, lucroPctSobreCusto:null };
    const lucroRS = venda - compra;
    const lucroPctSobreCusto = compra>0 ? (lucroRS/compra)*100 : null;
    return { lucroRS, lucroPctSobreCusto };
  },

  /**
   * Ajuste "Montar combos" — totais de um combo (pacote de produtos já
   * cadastrados, ex: coffee break), sempre calculados AO VIVO a partir do
   * preço de venda e do custo ATUAIS de cada produto (nunca congelado —
   * mesma filosofia de calcularCustoFicha/calcularCustoServico). Preço e
   * custo de cada item usam o preço de venda atual (ficha.precoAtual) e o
   * custo variável do produto (Calc.calcularCustoFicha — já inclui o preço
   * de compra para produtos de revenda), multiplicados pela quantidade
   * DIGITADA em cada item — "pessoas" é só informativo (custo/preço por
   * pessoa), nunca multiplica a quantidade dos itens.
   */
  calcularTotaisCombo(combo, fichas, insumosPorId){
    const fichasPorId = {};
    (fichas||[]).forEach(f=>{ fichasPorId[f.id] = f; });
    const itens = (combo.itens||[]).map(item=>{
      const ficha = fichasPorId[item.fichaId] || null;
      if(!ficha){
        return { ...item, ficha:null, precoUnit:0, custoUnit:0, subtotalPreco:0, subtotalCusto:0 };
      }
      const custoFicha = this.calcularCustoFicha(ficha, insumosPorId);
      const precoUnit = Number(ficha.precoAtual) || 0;
      const custoUnit = custoFicha.custoVariavelUnitario;
      const quantidade = Number(item.quantidade) || 0;
      return {
        ...item, ficha, precoUnit, custoUnit,
        subtotalPreco: precoUnit * quantidade,
        subtotalCusto: custoUnit * quantidade
      };
    });
    const custoTotal = itens.reduce((s,i)=>s+i.subtotalCusto, 0);
    const precoVendaSugerido = itens.reduce((s,i)=>s+i.subtotalPreco, 0);
    // Preço de venda EFETIVO do combo: o valor informado manualmente
    // (combo.precoVenda) sobrescreve a soma sugerida dos itens — mesmo
    // princípio de ficha.custoFixoRateado (null = automático, valor = manual).
    const precoVendaEfetivo = combo.precoVenda!=null
      ? Number(combo.precoVenda)
      : (itens.length>0 ? precoVendaSugerido : null);
    const lucro = precoVendaEfetivo!=null ? precoVendaEfetivo - custoTotal : null;
    return { itens, custoTotal, precoVendaSugerido, precoVendaEfetivo, lucro };
  },

  /**
   * "Saldo inicial" (nome antigo) de um mês/ano — saldo acumulado real
   * (entradas − saídas) ANTES do primeiro dia desse mês, com uma base
   * manual opcional que substitui a soma histórica quando a data
   * informada é igual ou anterior ao início do período consultado.
   *
   * ⚠️ NÃO é mais usada pelo KPI "Valor em caixa" do Dashboard (ver
   * `Calc.valorEmCaixaAtual`, abaixo) — a usuária pediu explicitamente que
   * esse card parasse de respeitar o filtro de mês/ano e passasse a
   * mostrar sempre "quanto tem em caixa agora". Esta função ficou presa
   * a um defeito estrutural pra esse propósito: como só substitui a base
   * histórica quando `dataManual <= inicioMes`, ela NUNCA aplica o valor
   * manual no próprio mês em que a data cai (o caso mais comum — a
   * usuária cadastra o valor hoje, no meio do mês, e espera que ele valha
   * imediatamente) — reproduzindo o bug original que ela reportou de
   * volta. Mantida aqui, sem alterações de comportamento, só por
   * compatibilidade com quem ainda possa depender de um saldo "antes de
   * um período" (e com a cobertura de teste já existente em
   * tests/test-store-mock.js) — não é chamada em nenhuma tela hoje.
   */
  saldoInicial(entradas, saidas, mes, ano, saldoManual){
    const inicioMes = new Date(ano, mes-1, 1);
    const filtrarEntrePeriodo = (inicio, fim)=> (lancamentos)=> (lancamentos||[]).filter(l=>{
      if(!l.data) return false;
      const d = new Date(l.data + 'T00:00:00');
      return (inicio==null || d>=inicio) && d<fim;
    });

    if(saldoManual && saldoManual.valor!=null && saldoManual.data){
      const dataManual = new Date(saldoManual.data + 'T00:00:00');
      if(dataManual <= inicioMes){
        const filtro = filtrarEntrePeriodo(dataManual, inicioMes);
        const totalEntradas = this.somaLancamentos(filtro(entradas));
        const totalSaidas = this.somaLancamentos(filtro(saidas));
        return (Number(saldoManual.valor) || 0) + totalEntradas - totalSaidas;
      }
    }
    const filtroAntesDoMes = filtrarEntrePeriodo(null, inicioMes);
    const totalEntradas = this.somaLancamentos(filtroAntesDoMes(entradas));
    const totalSaidas = this.somaLancamentos(filtroAntesDoMes(saidas));
    return totalEntradas - totalSaidas;
  },

  /**
   * "Valor em caixa" — versão ATUAL do KPI do Dashboard (Fase 4, parte 96).
   *
   * Histórico: a 1ª versão (`Calc.saldoInicial`, acima) cortava no início
   * do mês/ano filtrado e nunca aplicava o valor manual dentro do próprio
   * mês em que a data cai. A 2ª versão somava ao valor manual tudo que
   * fosse lançado a partir da data informada (INCLUSIVE o próprio dia) —
   * e por isso dobrava lançamentos do mesmo dia em que a usuária
   * atualizava o valor (ela já tinha contado aquilo no número que
   * digitou). A usuária reportou: *"eu coloquei o valor em caixa e não
   * atualizou no dashboard, acho que ele fez foi somar com o que ja
   * tinha. não é para acontecer isso"* — e, confirmando o que esperava
   * naquele momento: *"eu preciso somente que ele atualize caso eu mude
   * nas configurações"*. A 3ª versão (a que esta substitui) foi ao
   * extremo oposto: parou de somar QUALQUER coisa, virando um valor
   * 100% congelado. Isso resolveu a duplicidade, mas criou um problema
   * novo — ela reportou de volta, dias depois: *"eu fiz uma saida agora e
   * o valor de caixa não atualizou"*. Perguntada como preferia que
   * funcionasse dali pra frente, escolheu explicitamente a opção
   * "ponto de partida": o valor cadastrado vira uma base a partir de uma
   * data, e novas Entradas/Saídas lançadas DEPOIS dessa data atualizam o
   * número sozinhas — sem precisar voltar em Configurações toda hora.
   *
   * Esta versão (5ª) refina o meio-termo acima pra resolver um caso muito
   * comum que ele ainda deixava passar: a usuária cadastra o valor HOJE e já
   * continua lançando normalmente, no mesmo dia. Ela reportou de volta,
   * vendo isso acontecer: *"dei uma saida e nao atualizou o caixa"* —
   * confirmado que tanto o ponto de partida quanto a saída foram no mesmo
   * dia. Pelo critério só-de-data acima, QUALQUER lançamento do mesmo dia
   * ficava de fora até o dia seguinte, mesmo quando era óbvio que ela tinha
   * acabado de digitar o valor e só DEPOIS lançado algo novo.
   *
   *     com valor manual cadastrado  → valor em caixa = valor manual
   *                                     + Entradas − Saídas, com a regra:
   *
   *       • data do lançamento DEPOIS do dia do valor manual → sempre entra.
   *       • data do lançamento ANTES do dia do valor manual  → nunca entra.
   *       • data do lançamento NO MESMO DIA do valor manual  → caso
   *         ambíguo (pode já estar refletido no número digitado, ou pode
   *         ser algo novo lançado depois) — desempatado pelo HORÁRIO exato:
   *         entra só se foi CRIADO depois do momento em que o valor manual
   *         foi salvo (`saldoManual.atualizadoEm` vs. `l.criadoEm`). Sem os
   *         dois horários pra comparar (valor antigo sem
   *         `atualizadoEm`, ou lançamento sem `criadoEm`), cai no
   *         comportamento conservador de sempre: fica de fora.
   *
   *                                     Sem `saldoManual.data` preenchida
   *                                     (valor antigo, sem data nenhuma),
   *                                     não dá pra saber o que já está
   *                                     incluído — mantém congelado, só o
   *                                     valor manual puro.
   *     sem valor manual cadastrado  → mantém o automático de sempre: soma
   *                                     de TODAS as entradas menos TODAS
   *                                     as saídas já lançadas.
   */
  valorEmCaixaAtual(entradas, saidas, saldoManual){
    const temManual = !!(saldoManual && saldoManual.valor!=null);
    if(temManual){
      const base = Number(saldoManual.valor) || 0;
      if(!saldoManual.data) return base;
      const dataManual = new Date(saldoManual.data + 'T00:00:00');
      const momentoSalvo = saldoManual.atualizadoEm ? new Date(saldoManual.atualizadoEm) : null;
      const contaLancamento = (l) => {
        if(!l.data) return false;
        const dataLanc = new Date(l.data + 'T00:00:00');
        if(dataLanc > dataManual) return true;
        if(dataLanc < dataManual) return false;
        // Mesmo dia do ponto de partida — só entra se foi criado DEPOIS do
        // horário em que o valor manual foi salvo (ver comentário acima).
        if(!momentoSalvo || !l.criadoEm) return false;
        return new Date(l.criadoEm) > momentoSalvo;
      };
      const totalEntradas = this.somaLancamentos((entradas||[]).filter(contaLancamento));
      const totalSaidas = this.somaLancamentos((saidas||[]).filter(contaLancamento));
      return base + totalEntradas - totalSaidas;
    }
    const totalEntradas = this.somaLancamentos(entradas);
    const totalSaidas = this.somaLancamentos(saidas);
    return totalEntradas - totalSaidas;
  },

  /**
   * Agrupa as categorias de SAÍDA em "fixo" / "variável" / "não
   * classificado" (categorias antigas que ainda não foram marcadas) e
   * monta Estimado (do Planejado) x Real (soma das Saídas do mês) por
   * categoria, dentro de cada grupo.
   */
  custosPorGrupo(state, mes, ano){
    const saidasMes = this.filtrarPorMes(state.saidas, mes, ano);
    const planejadoMes = (state.planejado||[]).filter(p=>p.mes===mes && p.ano===ano);
    const categoriasSaida = (state.categorias||[]).filter(c=>c.tipo==='saida' && !c.transferencia); // Ajuste 19, ponto 2 — transferência nunca é fixo/variável

    const montarGrupo = (grupoChave)=>{
      const categorias = categoriasSaida.filter(c=>(c.grupo||null)===grupoChave);
      const linhas = categorias.map(c=>{
        const planejado = planejadoMes.find(p=>p.categoriaId===c.id);
        const estimado = planejado ? Number(planejado.valorEstimado) : null;
        const realizado = this.somaLancamentos(saidasMes.filter(s=>s.categoriaId===c.id));
        return { categoria: c, estimado, realizado };
      });
      return {
        estimado: linhas.reduce((s,l)=>s+(l.estimado||0),0),
        real: linhas.reduce((s,l)=>s+l.realizado,0),
        linhas
      };
    };

    return {
      fixos: montarGrupo('fixo'),
      variaveis: montarGrupo('variavel'),
      naoClassificados: montarGrupo(null)
    };
  },

  /** Soma das Entradas do mês que vieram de um recebimento de venda fiado (não de uma venda paga na hora). */
  recebidosFiadoNoMes(entradas, mes, ano){
    return this.somaLancamentos(
      this.filtrarPorMes(entradas, mes, ano).filter(e=>e.vendaId && e.descricao==='Recebimento de venda fiado')
    );
  },

  /**
   * Movimentação dia a dia de um mês/ano: para cada dia do mês, soma de
   * entradas, soma de saídas, lucro (entradas-saídas) e nº de vendas.
   * Usado na tabela de movimentação diária e no gráfico de vendas por dia
   * do Dashboard.
   */
  movimentacaoDiaria(state, mes, ano){
    const ultimoDia = new Date(ano, mes, 0).getDate();
    const entradasMes = this.filtrarPorMes(state.entradas, mes, ano);
    const saidasMes = this.filtrarPorMes(state.saidas, mes, ano);
    const vendasMes = this.filtrarVendasPorMes(state.vendas, mes, ano);
    const diaDe = (dataStr)=> new Date(dataStr + 'T00:00:00').getDate();
    const linhas = [];
    for(let d=1; d<=ultimoDia; d++){
      const totalEntradas = this.somaLancamentos(entradasMes.filter(e=>diaDe(e.data)===d));
      const totalSaidas = this.somaLancamentos(saidasMes.filter(s=>diaDe(s.data)===d));
      const nVendas = vendasMes.filter(v=>diaDe(v.data)===d).length;
      linhas.push({ dia: d, label: String(d).padStart(2,'0'), entradas: totalEntradas, saidas: totalSaidas, lucro: totalEntradas-totalSaidas, vendas: nVendas });
    }
    return linhas;
  },

  /* ---------------------------------------------------------------
     ETAPA 5 — CONTRATOS
     Mesma regra de sempre: o status "atrasada" de uma parcela é sempre
     CALCULADO comparando a data prevista com hoje — nunca é gravado no
     banco nem muda sozinho o campo "status" do contrato (esse campo é
     sempre escolhido pelo usuário).
  --------------------------------------------------------------- */

  /** Resumo de um contrato: quantas parcelas, quantas pagas/pendentes/atrasadas, valor recebido e valor ainda a receber. */
  contratoResumo(contrato){
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const parcelas = contrato.parcelas || [];
    const pagas = parcelas.filter(p=>p.status==='pago');
    const pendentes = parcelas.filter(p=>p.status!=='pago');
    const atrasadas = pendentes.filter(p=>p.dataPrevista && new Date(p.dataPrevista+'T00:00:00') < hoje);
    return {
      totalParcelas: parcelas.length,
      pagas: pagas.length,
      pendentes: pendentes.length,
      atrasadas: atrasadas.length,
      valorRecebido: pagas.reduce((s,p)=>s+(Number(p.valor)||0), 0),
      valorPendente: pendentes.reduce((s,p)=>s+(Number(p.valor)||0), 0)
    };
  },

  /** Contratos com pelo menos uma parcela pendente vencida — usado só para um aviso informativo na tela. */
  contratosComParcelaAtrasada(contratos){
    return (contratos||[]).filter(c=>this.contratoResumo(c).atrasadas>0);
  },

  /**
   * Parcelas de contratos com data prevista dentro do mês/ano informado
   * e AINDA NÃO recebidas — usado só como lembrete visual na tela de
   * Entradas e para o KPI "Valor previsto de recebimento do mês".
   * IMPORTANTE: isto NUNCA entra no total de Entradas nem em nenhum
   * outro cálculo financeiro do sistema (Faturamento, Lucro, etc.) —
   * dinheiro só é contado quando realmente entra, via
   * Store.marcarParcelaRecebida (que gera a Entrada de verdade).
   */
  parcelasPrevistasNoMes(contratos, mes, ano){
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const linhas = [];
    (contratos||[]).forEach(c=>{
      (c.parcelas||[]).forEach(p=>{
        if(p.status==='pago' || !p.dataPrevista) return;
        const d = new Date(p.dataPrevista+'T00:00:00');
        if((d.getMonth()+1)===mes && d.getFullYear()===ano){
          linhas.push({ contrato:c, parcela:p, atrasada: d<hoje });
        }
      });
    });
    return linhas.sort((a,b)=>a.parcela.dataPrevista.localeCompare(b.parcela.dataPrevista));
  },

  /** Soma do valor das parcelas previstas (ainda não recebidas) do mês — ver `parcelasPrevistasNoMes` acima. */
  valorPrevistoRecebimentoMes(contratos, mes, ano){
    return this.parcelasPrevistasNoMes(contratos, mes, ano).reduce((s,l)=>s+(Number(l.parcela.valor)||0), 0);
  },

  /* ---------------------------------------------------------------
     COMPRAS NO CARTÃO DE CRÉDITO (pedido da usuária, ver sql/023)
     ---------------------------------------------------------------
     Diferente de contratos/parcelas (onde cada parcela é uma linha
     própria no banco, com status pago/pendente que muda com o tempo),
     uma compra no cartão nunca muda de status por aqui — a usuária
     decidiu que isso é só PREVISÃO dentro de Planejado x Realizado; a
     Saída de verdade ela lança à parte, manualmente, quando paga a
     fatura. Por isso o calendário de parcelas inteiro é recalculado
     aqui, a partir de 4 campos só (valor total, nº de parcelas, dia de
     pagamento e data da compra) — nunca fica gravado linha a linha.
  --------------------------------------------------------------- */

  /**
   * Gera o calendário de parcelas de uma compra no cartão.
   * Regra de qual mês cada parcela cai (aproximação simples do ciclo de
   * fechamento/vencimento de um cartão real, já que só existe UM campo de
   * "dia de pagamento" — sem um dia de fechamento separado): se o dia de
   * pagamento ainda não tiver passado no mês da compra (diaPagamento >=
   * dia da compra), a 1ª parcela cai no mês da própria compra; senão, cai
   * no mês seguinte. As parcelas seguintes vêm uma por mês a partir daí.
   * O valor de cada parcela é valorTotal/parcelas, com o resto do
   * arredondamento (centavos) jogado na ÚLTIMA parcela, pra soma bater
   * exatamente com o valor total.
   * Devolve: [{ numero, mes, ano, valor, dataPrevista }, ...]
   */
  parcelasCompraCartao(compra){
    const n = Math.max(1, Math.round(Number(compra.parcelas) || 1));
    const valorTotal = Number(compra.valorTotal) || 0;
    const diaPagamento = Math.min(31, Math.max(1, Math.round(Number(compra.diaPagamento) || 1)));
    const dataCompra = new Date(compra.dataCompra + 'T00:00:00');

    let mes = dataCompra.getMonth() + 1;
    let ano = dataCompra.getFullYear();
    if(diaPagamento < dataCompra.getDate()){
      mes++;
      if(mes > 12){ mes = 1; ano++; }
    }

    const valorBase = Math.floor((valorTotal / n) * 100) / 100;
    const resto = Math.round((valorTotal - valorBase * n) * 100) / 100;

    const parcelas = [];
    for(let i = 0; i < n; i++){
      let mesParcela = mes + i;
      let anoParcela = ano;
      while(mesParcela > 12){ mesParcela -= 12; anoParcela++; }
      const valor = (i === n - 1) ? Math.round((valorBase + resto) * 100) / 100 : valorBase;
      const ultimoDiaDoMes = new Date(anoParcela, mesParcela, 0).getDate();
      const dia = Math.min(diaPagamento, ultimoDiaDoMes);
      const dataPrevista = `${anoParcela}-${String(mesParcela).padStart(2,'0')}-${String(dia).padStart(2,'0')}`;
      parcelas.push({ numero: i + 1, mes: mesParcela, ano: anoParcela, valor, dataPrevista });
    }
    return parcelas;
  },

  /** Todas as parcelas (de todas as compras no cartão) que caem num mês/ano específico. Devolve [{compra, parcela}]. */
  parcelasCartaoNoMes(comprasCartao, mes, ano){
    const linhas = [];
    (comprasCartao || []).forEach(compra=>{
      this.parcelasCompraCartao(compra).forEach(parcela=>{
        if(parcela.mes === mes && parcela.ano === ano) linhas.push({ compra, parcela });
      });
    });
    return linhas.sort((a,b)=>a.parcela.dataPrevista.localeCompare(b.parcela.dataPrevista));
  },

  /** Soma do valor das parcelas de cartão previstas para um mês/ano — ver `parcelasCartaoNoMes` acima. */
  valorPrevistoCartaoMes(comprasCartao, mes, ano){
    return this.parcelasCartaoNoMes(comprasCartao, mes, ano).reduce((s,l)=>s+(Number(l.parcela.valor)||0), 0);
  },

  /**
   * Fase 4, partes 89, 90 e 91 — pedido da usuária: "quero uma coluna de
   * quantas parcelas eu já paguei, tipo 2/5, 5/12", depois "colocar um
   * sinal de finalizado e a opção de arquivar depois de finalizado" e,
   * corrigindo um erro relatado (parte 91 — "essas faturas ainda vou pagar
   * dia 15, mas ele entende que eu ja paguei a ultima"), conta quantas
   * parcelas da compra já venceram ANTES de hoje (dataPrevista < hoje,
   * estritamente — NÃO conta o próprio dia do vencimento: no dia 15, a
   * parcela que vence no dia 15 ainda está "a pagar hoje", só vira "paga"
   * a partir do dia 16), de um total de N — é só uma CONTAGEM POR DATA
   * (mesmo espírito do resto desta tela: nunca vira Saída nem status
   * "pago" de verdade sozinha, é sempre previsão). `hojeStr` é opcional
   * (testável), formato 'AAAA-MM-DD'; sem ele usa a data de hoje de
   * verdade.
   * Devolve: { pagas, total, faltamUltima, finalizado }.
   * - `faltamUltima`: true só quando falta EXATAMENTE 1 parcela pra
   *   terminar (a atual já é a última, mas ainda não venceu) — usado pra
   *   mostrar o emoji 🎉 de "já está acabando".
   * - `finalizado`: true quando TODAS as parcelas já venceram (pagas ===
   *   total) — usado pro selo "✅ Finalizado" e pra liberar o botão de
   *   Arquivar (Store.arquivarCompraCartao só deixa arquivar quando este
   *   campo é true).
   */
  parcelasPagasCompraCartao(compra, hojeStr){
    const hoje = hojeStr || new Date().toISOString().substring(0,10);
    const todas = this.parcelasCompraCartao(compra);
    const pagas = todas.filter(p=>p.dataPrevista < hoje).length;
    const total = todas.length;
    const finalizado = total>0 && pagas >= total;
    return { pagas, total, faltamUltima: !finalizado && (total - pagas) <= 1, finalizado };
  },

  /* ---------------------------------------------------------------
     ANÁLISE FLYNOW (Dashboard)
     Mesma regra de sempre: nunca inventa dado. A "meta sugerida" é uma
     regra simples e PROVISÓRIA (mesmo espírito da fórmula de
     precificação, documentada em "Sobre o cálculo") — isolada nesta
     única função para ser fácil de revisar ou substituir quando a
     FLYNOW definir uma metodologia oficial de metas. Se não houver ao
     menos um mês anterior com lançamentos reais, nenhuma meta é
     sugerida — o sistema nunca "chuta" um número sem base.
  --------------------------------------------------------------- */

  /** Mês/ano anterior ao informado, com virada de ano tratada corretamente. */
  mesAnterior(mes, ano){
    return mes===1 ? { mes:12, ano:ano-1 } : { mes:mes-1, ano };
  },

  /** Mês/ano seguinte ao informado, com virada de ano tratada corretamente. */
  proximoMes(mes, ano){
    return mes===12 ? { mes:1, ano:ano+1 } : { mes:mes+1, ano };
  },

  /**
   * Faturamento (total de entradas) dos últimos `maxMeses` meses ANTERIORES
   * ao mês/ano informado que realmente têm lançamentos cadastrados (entrada
   * ou saída) — meses sem nenhum lançamento são ignorados, não contados
   * como "zero". Retorna a lista (mais recente primeiro) e a média.
   */
  historicoFaturamentoMesesAnteriores(state, mes, ano, maxMeses=3){
    const meses = [];
    let cursor = { mes, ano };
    while(meses.length < maxMeses){
      cursor = this.mesAnterior(cursor.mes, cursor.ano);
      const resumo = this.resumoMovimentacaoMes(state.entradas, state.saidas, cursor.mes, cursor.ano);
      const temDados = resumo.entradasMes.length>0 || resumo.saidasMes.length>0;
      if(temDados){
        meses.push({ mes:cursor.mes, ano:cursor.ano, faturamento:resumo.totalEntradas, gastos:resumo.totalSaidas, lucro:resumo.saldo });
      }
      // Evita loop infinito se o negócio for muito novo: para de procurar depois de 24 meses para trás.
      if((ano - cursor.ano)*12 + (mes - cursor.mes) > 24) break;
    }
    const media = meses.length ? meses.reduce((s,m)=>s+m.faturamento,0) / meses.length : null;
    return { meses, media };
  },

  /**
   * Meta de faturamento sugerida para o próximo mês — regra provisória e
   * simples (crescimento de 5% sobre a média do faturamento dos últimos
   * meses com dados), só para dar um ponto de partida. NUNCA é gravada
   * sozinha como Meta do mês — é sempre apresentada como sugestão, e só
   * vira Meta de verdade se o usuário confirmar pela tela.
   */
  metaSugeridaProximoMes(mediaFaturamentoAnterior){
    if(mediaFaturamentoAnterior==null || mediaFaturamentoAnterior<=0) return null;
    return Math.round(mediaFaturamentoAnterior * 1.05 * 100) / 100;
  },

  /* ---------------------------------------------------------------
     SEMANA DO ANO (ISO 8601) — usado pelo card semanal do Dashboard e
     pela tela de 4 Caixinhas. Segue a regra padrão ISO: a semana começa
     na segunda-feira, e a semana 1 do ano é a que contém a 1ª
     quinta-feira (equivalente: a que contém o dia 4 de janeiro).
  --------------------------------------------------------------- */

  /** Converte uma data (objeto Date) na string "AAAA-Www" da semana ISO correspondente. */
  dataParaSemanaISO(data){
    const d = new Date(data.getFullYear(), data.getMonth(), data.getDate());
    const diaISO = d.getDay() || 7; // segunda=1 ... domingo=7
    d.setDate(d.getDate() + (4 - diaISO)); // quinta-feira desta semana ISO
    const anoISO = d.getFullYear();
    const inicioAno = new Date(anoISO, 0, 1);
    const diaDoAno = Math.round((d - inicioAno) / 86400000) + 1; // 1º de janeiro = 1
    const semana = Math.floor((diaDoAno - 1) / 7) + 1;
    return `${anoISO}-W${String(semana).padStart(2,'0')}`;
  },

  /** String "AAAA-Www" da semana ISO de hoje — usado como valor padrão dos seletores de semana. */
  semanaAtualISO(){
    return this.dataParaSemanaISO(new Date());
  },

  /**
   * Número da semana do ano (1-53) de uma data "AAAA-MM-DD" — usado no
   * form único de "Nova entrada" (Ajuste pós-7.2) para mostrar a semana
   * automaticamente a partir da data escolhida, sem o "W" nem o ano
   * (só o número, do jeito que a usuária já preenchia na planilha dela).
   * Retorna null se a data for inválida/vazia.
   */
  semanaDoAno(dataStr){
    if(!dataStr) return null;
    const d = new Date(dataStr + 'T00:00:00');
    if(isNaN(d.getTime())) return null;
    const m = /^\d{4}-W(\d{2})$/.exec(this.dataParaSemanaISO(d));
    return m ? parseInt(m[1], 10) : null;
  },

  /** Converte uma string "AAAA-Www" (valor de <input type="week">) no intervalo {inicio, fim} (segunda a domingo, "AAAA-MM-DD"). Retorna null se a string for inválida. */
  semanaISOParaIntervalo(semanaStr){
    const m = /^(\d{4})-W(\d{2})$/.exec(String(semanaStr||''));
    if(!m) return null;
    const ano = parseInt(m[1],10), semana = parseInt(m[2],10);
    // 4 de janeiro está sempre na semana 1 (regra ISO 8601) — a partir dele
    // encontramos a segunda-feira da semana 1 e contamos as semanas seguintes.
    const jan4 = new Date(ano, 0, 4);
    const diaISOJan4 = jan4.getDay() || 7; // segunda=1 ... domingo=7
    const segundaSemana1 = new Date(jan4);
    segundaSemana1.setDate(jan4.getDate() - (diaISOJan4 - 1));
    const inicio = new Date(segundaSemana1);
    inicio.setDate(segundaSemana1.getDate() + (semana-1)*7);
    const fim = new Date(inicio);
    fim.setDate(inicio.getDate() + 6);
    const fmt = (d)=> `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return { inicio: fmt(inicio), fim: fmt(fim) };
  },

  /** String "AAAA-Www" da semana ISO imediatamente anterior a uma dada semana — usada pelo comparativo semanal do Dashboard (semana atual x semana anterior). Retorna null se a semana de entrada for inválida. */
  semanaAnteriorISO(semanaStr){
    const intervalo = this.semanaISOParaIntervalo(semanaStr);
    if(!intervalo) return null;
    const inicioAnterior = new Date(intervalo.inicio + 'T00:00:00');
    inicioAnterior.setDate(inicioAnterior.getDate() - 7);
    return this.dataParaSemanaISO(inicioAnterior);
  },

  /**
   * Resumo de entradas, saídas e saldo dentro de um intervalo de datas
   * (inclusive, "AAAA-MM-DD" nos dois extremos) — usado pelo card semanal
   * do Dashboard e pela divisão da semana nas 4 Caixinhas. Mesma regra de
   * sempre: só soma lançamentos REAIS já cadastrados.
   */
  resumoSemana(entradas, saidas, dataInicio, dataFim){
    const dentro = (lancamentos)=> (lancamentos||[]).filter(l=> l.data && l.data>=dataInicio && l.data<=dataFim);
    const entradasSemana = dentro(entradas);
    const saidasSemana = dentro(saidas);
    const totalEntradas = this.somaLancamentos(entradasSemana);
    const totalSaidas = this.somaLancamentos(saidasSemana);
    return { totalEntradas, totalSaidas, saldo: totalEntradas - totalSaidas, entradasSemana, saidasSemana };
  },

  /**
   * Comparativo "semana atual x semana anterior" (pedido da Mayara: "no
   * dashboard eu quero também uma análise semanal, compare produtos,
   * preços, entradas, saídas, número de vendas"). Recebe o state completo
   * e a semana "AAAA-Www" selecionada no Dashboard; monta a semana
   * escolhida e a imediatamente anterior a ela, e devolve entradas,
   * saídas, saldo, nº de vendas, faturamento, ticket médio ("preços") e
   * ranking de produtos vendidos de cada uma, mais a variação % entre as
   * duas. Nunca estima nada: uma semana sem nenhum lançamento aparece
   * como 0/— normalmente. Retorna null se a semana for inválida.
   */
  comparativoSemanal(state, semanaStr){
    const semanaAnterior = this.semanaAnteriorISO(semanaStr);
    const intervaloAtual = this.semanaISOParaIntervalo(semanaStr);
    const intervaloAnterior = semanaAnterior ? this.semanaISOParaIntervalo(semanaAnterior) : null;
    if(!intervaloAtual || !intervaloAnterior) return null;

    const montar = (intervalo)=>{
      const resumo = this.resumoSemana(state.entradas, state.saidas, intervalo.inicio, intervalo.fim);
      const vendas = this.filtrarVendasPorIntervalo(state.vendas, intervalo.inicio, intervalo.fim);
      const faturamento = vendas.reduce((s,v)=>s+(Number(v.valorTotal)||0), 0);
      const ticketMedio = vendas.length ? faturamento/vendas.length : null;
      const produtos = this.itensMaisVendidos(vendas, state.fichas, state.servicos);
      return { intervalo, totalEntradas: resumo.totalEntradas, totalSaidas: resumo.totalSaidas, saldo: resumo.saldo, numeroVendas: vendas.length, faturamento, ticketMedio, produtos };
    };

    const atual = montar(intervaloAtual);
    const anterior = montar(intervaloAnterior);

    const variacaoPct = (a, b)=> (b==null || b===0) ? null : ((a-b)/Math.abs(b))*100;

    // Junta o ranking de produtos das duas semanas num só comparativo por
    // item (mesma chave de itensMaisVendidos: "produto:<id>" / "servico:<id>"),
    // pra mostrar o que subiu, caiu ou é novo/desapareceu de uma semana pra
    // outra — ordenado pela maior alta em quantidade primeiro.
    const porChave = {};
    atual.produtos.forEach(p=>{ porChave[p.chave] = porChave[p.chave] || { nome: p.nome }; porChave[p.chave].atual = p; });
    anterior.produtos.forEach(p=>{ porChave[p.chave] = porChave[p.chave] || { nome: p.nome }; porChave[p.chave].anterior = p; });
    const produtosComparados = Object.values(porChave).map(x=>({
      nome: x.nome,
      quantidadeAtual: x.atual ? x.atual.quantidade : 0,
      quantidadeAnterior: x.anterior ? x.anterior.quantidade : 0,
      faturamentoAtual: x.atual ? x.atual.faturamento : 0,
      faturamentoAnterior: x.anterior ? x.anterior.faturamento : 0
    })).sort((a,b)=> (b.quantidadeAtual-b.quantidadeAnterior) - (a.quantidadeAtual-a.quantidadeAnterior) || b.quantidadeAtual-a.quantidadeAtual);

    return {
      intervaloAtual, intervaloAnterior, semanaAnterior,
      atual, anterior,
      variacao: {
        entradas: variacaoPct(atual.totalEntradas, anterior.totalEntradas),
        saidas: variacaoPct(atual.totalSaidas, anterior.totalSaidas),
        saldo: variacaoPct(atual.saldo, anterior.saldo),
        numeroVendas: variacaoPct(atual.numeroVendas, anterior.numeroVendas),
        faturamento: variacaoPct(atual.faturamento, anterior.faturamento),
        ticketMedio: variacaoPct(atual.ticketMedio, anterior.ticketMedio)
      },
      produtosComparados
    };
  },

  /* ---------------------------------------------------------------
     4 CAIXINHAS
     Mesma regra de sempre: nada aqui inventa percentual, nome ou saldo —
     só soma o que o usuário já cadastrou (Store.salvarPercentuaisCaixinhas
     / Store.addLancamentoCaixinha).
  --------------------------------------------------------------- */

  /** Soma dos percentuais já salvos das 4 caixinhas (percentuais nulos contam como 0 na soma, mas ver `caixinhasPercentuaisCompletos` para saber se falta preencher alguma). */
  somaPercentuaisCaixinhas(caixinhas){
    return (caixinhas||[]).reduce((s,c)=>s + (Number(c.percentual)||0), 0);
  },

  /** Saldo acumulado (entradas − saídas) de uma caixinha específica, a partir de todos os lançamentos já registrados. */
  saldoCaixinha(lancamentos, tipo){
    const doTipo = (lancamentos||[]).filter(l=>l.caixinhaTipo===tipo);
    const totalEntradas = doTipo.filter(l=>l.tipo==='entrada').reduce((s,l)=>s+(Number(l.valor)||0), 0);
    const totalSaidas = doTipo.filter(l=>l.tipo==='saida').reduce((s,l)=>s+(Number(l.valor)||0), 0);
    return {
      totalEntradas, totalSaidas, saldo: totalEntradas - totalSaidas,
      lancamentos: [...doTipo].sort((a,b)=>b.data.localeCompare(a.data))
    };
  },

  /* ---------------------------------------------------------------
     VISÃO ANUAL (Dashboard — alternância "Mês" / "Ano inteiro")
     Mesma regra de sempre: tudo aqui soma dados REAIS já cadastrados —
     nunca estima o ano a partir de um único mês, nunca trata mês sem
     lançamento/meta/reserva como zero (só não entra na soma). Meta e
     Reserva anuais são a SOMA das metas/reservas mensais que o usuário
     já definiu manualmente — continuam nunca sendo calculadas ou
     sugeridas pelo sistema.
  --------------------------------------------------------------- */

  /** Filtra vendas de um ano inteiro (qualquer mês). */
  filtrarVendasPorAno(vendas, ano){
    return (vendas||[]).filter(v=>{
      if(!v.data) return false;
      return new Date(v.data+'T00:00:00').getFullYear()===ano;
    });
  },

  /** Resumo de entradas, saídas e saldo de um ano inteiro (mesma forma de resumoMovimentacaoMes). */
  resumoMovimentacaoAno(entradas, saidas, ano){
    const dentroDoAno = (lista)=> (lista||[]).filter(l=> l.data && new Date(l.data+'T00:00:00').getFullYear()===ano);
    const entradasAno = dentroDoAno(entradas);
    const saidasAno = dentroDoAno(saidas);
    const totalEntradas = this.somaLancamentos(entradasAno);
    const totalSaidas = this.somaLancamentos(saidasAno);
    return { totalEntradas, totalSaidas, saldo: totalEntradas - totalSaidas, entradasAno, saidasAno };
  },

  /** Soma das Entradas do ano que vieram de recebimento de venda fiado (mesma regra de recebidosFiadoNoMes). */
  recebidosFiadoNoAno(entradas, ano){
    return this.somaLancamentos(
      (entradas||[]).filter(e=> e.data && new Date(e.data+'T00:00:00').getFullYear()===ano && e.vendaId && e.descricao==='Recebimento de venda fiado')
    );
  },

  /**
   * Movimentação mês a mês de um ano inteiro (equivalente anual de
   * movimentacaoDiaria): para cada um dos 12 meses, soma de entradas,
   * saídas, lucro e nº de vendas.
   */
  movimentacaoMensal(state, ano){
    const linhas = [];
    for(let m=1; m<=12; m++){
      const resumo = this.resumoMovimentacaoMes(state.entradas, state.saidas, m, ano);
      const nVendas = this.filtrarVendasPorMes(state.vendas, m, ano).length;
      linhas.push({ mes:m, label: NOMES_MESES[m-1].slice(0,3), entradas: resumo.totalEntradas, saidas: resumo.totalSaidas, lucro: resumo.saldo, vendas: nVendas });
    }
    return linhas;
  },

  /** Soma das Metas mensais já definidas dentro de um ano — meses sem meta definida não entram na soma. Retorna null se nenhum mês do ano tiver meta definida (nunca inventa meta anual do zero). */
  metaAnual(metas, ano){
    const doAno = (metas||[]).filter(m=>m.ano===ano);
    if(doAno.length===0) return null;
    return { valor: doAno.reduce((s,m)=>s+(Number(m.valor)||0),0), mesesDefinidos: doAno.length };
  },

  /** Soma das Reservas mensais já definidas dentro de um ano (mesma regra de metaAnual). */
  reservaAnual(reservas, ano){
    const doAno = (reservas||[]).filter(r=>r.ano===ano);
    if(doAno.length===0) return null;
    return { valor: doAno.reduce((s,r)=>s+(Number(r.valor)||0),0), mesesDefinidos: doAno.length };
  },

  /** Comparação Fixo x Variável (Estimado x Real) de um ANO inteiro — mesma lógica de custosPorGrupo, somando os 12 meses. */
  custosPorGrupoAno(state, ano){
    const saidasAno = (state.saidas||[]).filter(s=> s.data && new Date(s.data+'T00:00:00').getFullYear()===ano);
    const planejadoAno = (state.planejado||[]).filter(p=>p.ano===ano);
    const categoriasSaida = (state.categorias||[]).filter(c=>c.tipo==='saida' && !c.transferencia); // Ajuste 19, ponto 2 — transferência nunca é fixo/variável

    const montarGrupo = (grupoChave)=>{
      const categorias = categoriasSaida.filter(c=>(c.grupo||null)===grupoChave);
      const linhas = categorias.map(c=>{
        const estimadoLinhas = planejadoAno.filter(p=>p.categoriaId===c.id);
        const estimado = estimadoLinhas.length ? estimadoLinhas.reduce((s,p)=>s+(Number(p.valorEstimado)||0),0) : null;
        const realizado = this.somaLancamentos(saidasAno.filter(s=>s.categoriaId===c.id));
        return { categoria: c, estimado, realizado };
      });
      return {
        estimado: linhas.reduce((s,l)=>s+(l.estimado||0),0),
        real: linhas.reduce((s,l)=>s+l.realizado,0),
        linhas
      };
    };

    return {
      fixos: montarGrupo('fixo'),
      variaveis: montarGrupo('variavel'),
      naoClassificados: montarGrupo(null)
    };
  },

  /**
   * Ranking das categorias de SAÍDA por valor Real do período, juntando
   * fixo + variável + não classificado num só lugar — pedido da usuária:
   * "quero que aqui, tenha os itens que mais gasto de acordo com minhas
   * saidas". Recebe o MESMO objeto já calculado por custosPorGrupo /
   * custosPorGrupoAno (nunca recalcula Entradas/Saídas de novo, pra não
   * correr o risco de um segundo número divergente na mesma tela).
   * Categoria com Real = 0 no período não entra no ranking (não é
   * "gasto que mais pesa" se não houve gasto nela).
   */
  rankingGastosPorCategoria(grupos){
    const todasLinhas = [...grupos.fixos.linhas, ...grupos.variaveis.linhas, ...grupos.naoClassificados.linhas];
    const totalReal = grupos.fixos.real + grupos.variaveis.real + grupos.naoClassificados.real;
    return todasLinhas
      .filter(l=>l.realizado>0)
      .sort((a,b)=>b.realizado-a.realizado)
      .map(l=>({
        categoria: l.categoria,
        estimado: l.estimado,
        realizado: l.realizado,
        percentual: totalReal>0 ? (l.realizado/totalReal)*100 : 0
      }));
  },

  /* ---------------------------------------------------------------
     TOP CLIENTES
     Ranking calculado só com vendas que têm cliente identificado — uma
     venda sem cliente selecionado nunca é atribuída "no chute" a
     ninguém, mesmo princípio de nunca inventar/misturar dado.

     `entradas` (opcional) — ajuste "Cliente na Entrada": entradas avulsas
     lançadas direto em "Nova entrada" com um cliente selecionado no
     dropdown (sem estar vinculadas a nenhum produto/serviço, logo sem
     virar uma Venda) também entram na conta. Entradas com `vendaId`
     preenchido são IGNORADAS aqui — já foram contadas através da venda
     correspondente, e somar de novo duplicaria o valor.
  --------------------------------------------------------------- */
  topClientesPeriodo(vendas, clientes, limite=3, entradas){
    const porCliente = {};
    (vendas||[]).forEach(v=>{
      if(!v.clienteId) return;
      if(!porCliente[v.clienteId]) porCliente[v.clienteId] = { clienteId: v.clienteId, valor:0, quantidade:0 };
      porCliente[v.clienteId].valor += Number(v.valorTotal)||0;
      porCliente[v.clienteId].quantidade += 1;
    });
    (entradas||[]).forEach(e=>{
      if(!e.clienteId || e.vendaId) return;
      if(!porCliente[e.clienteId]) porCliente[e.clienteId] = { clienteId: e.clienteId, valor:0, quantidade:0 };
      porCliente[e.clienteId].valor += Number(e.valor)||0;
      porCliente[e.clienteId].quantidade += 1;
    });
    return Object.values(porCliente).map(p=>{
      const cliente = (clientes||[]).find(c=>c.id===p.clienteId);
      return { ...p, nome: cliente ? cliente.nome : 'Cliente removido' };
    }).sort((a,b)=>b.valor-a.valor).slice(0, limite);
  },

  /**
   * Valor faturado por cliente, olhando TODO o histórico (a tela de
   * Clientes não tem filtro de mês/ano). Pedido da usuária: esse valor
   * deve somar SÓ as Entradas de verdade (dinheiro que já entrou) — não
   * mais o valor total de vendas fiado ainda não recebidas nem de
   * parcelas de contrato ainda pendentes, que antes inflavam esse número
   * (contrato de R$X aparecia todo, mesmo com metade das parcelas ainda
   * pendente).
   *
   * Uma Entrada é "deste cliente" de 3 jeitos possíveis: (1) lançada
   * direto com esse cliente selecionado (`entrada.clienteId`, ajuste
   * "Cliente na Entrada"); (2) gerada automaticamente por uma venda desse
   * cliente já paga (`entrada.vendaId` → `venda.clienteId`); (3) gerada
   * automaticamente por uma parcela já recebida de um contrato desse
   * cliente (`entrada.contratoId` → `contrato.clienteId`). Os dois
   * últimos casos existem porque a Entrada gerada automaticamente guarda
   * só o `clienteNome` (texto), não o `clienteId` — por isso é preciso
   * usar `vendas`/`contratos` pra achar a ligação, em vez de comparar só
   * `entrada.clienteId`.
   */
  faturamentoPorCliente(clienteId, vendas, contratos, entradas){
    const vendasDoCliente = new Set((vendas||[]).filter(v=>v.clienteId===clienteId).map(v=>v.id));
    const contratosDoCliente = new Set((contratos||[]).filter(c=>c.clienteId===clienteId).map(c=>c.id));
    return (entradas||[]).filter(e=>{
      if(e.clienteId===clienteId) return true;
      if(e.vendaId && vendasDoCliente.has(e.vendaId)) return true;
      if(e.contratoId && contratosDoCliente.has(e.contratoId)) return true;
      return false;
    }).reduce((s,e)=>s+(Number(e.valor)||0),0);
  },

  /**
   * Histórico de compras de um cliente — pedido da Mayara: "quero que em
   * entradas eu consiga puxar tudo que o cliente me comprou." Diferente de
   * faturamentoPorCliente (acima), que só soma um TOTAL de dinheiro já
   * recebido: aqui o retorno é a lista ITEMIZADA, pensada pra mostrar numa
   * tela (não um número só), e inclui TODAS as vendas do cliente
   * independente do status de pagamento (pago/fiado) — "tudo que comprou",
   * não só o que já foi pago.
   *
   * Dois tipos de linha:
   * - {tipo:'venda', ...}: toda venda com v.clienteId===clienteId.
   * - {tipo:'entrada', ...}: só entradas AVULSAS desse cliente — lançadas
   *   direto (ajuste "Cliente na Entrada"), sem vendaId nem contratoId.
   *   Mesmo princípio de anti-duplicação já usado em topClientesPeriodo
   *   (`if(!e.clienteId || e.vendaId) return;`): uma entrada gerada
   *   automaticamente por uma venda já aparece através da própria venda, e
   *   uma gerada por parcela de contrato pertence à feature de Contratos,
   *   não a "o que o cliente comprou" aqui.
   *
   * Ordenado por data decrescente (mais recente primeiro).
   */
  historicoComprasCliente(clienteId, vendas, entradas){
    const linhasVenda = (vendas||[]).filter(v=>v.clienteId===clienteId).map(v=>({
      tipo:'venda', id: v.id, data: v.data, valor: v.valorTotal,
      status: v.status, statusEntrega: v.statusEntrega,
      itens: v.itens, descricao: v.descricao
    }));
    const linhasEntrada = (entradas||[]).filter(e=>e.clienteId===clienteId && !e.vendaId && !e.contratoId).map(e=>({
      tipo:'entrada', id: e.id, data: e.data, valor: e.valor, descricao: e.descricao
    }));
    return [...linhasVenda, ...linhasEntrada].sort((a,b)=> b.data.localeCompare(a.data));
  },

  /* ---------------------------------------------------------------
     FIADOS — pedido da Mayara: "um local FIADOS, onde fica consolidado
     todos os fiados cadastrados, em status, em aberto, concluido,
     vencido. e que eu consiga filtrar". Junta TODA venda que já foi
     fiado algum dia (v.foiFiado, ver Store.addVenda/sql/055),
     independente do mês/ano — não é uma tela filtrada por período como
     o resto do sistema, é um registro histórico completo.
  --------------------------------------------------------------- */
  /**
   * Status calculado de um fiado para esta tela (nunca gravado — sempre
   * derivado na hora, a partir do status real da venda e da data prevista):
   * - 'concluido': venda.status==='pago' (foi recebida, total ou só os
   *   parciais que cobriram tudo — não importa como, já está quitada).
   * - 'vencido': ainda 'fiado' E tem data prevista de pagamento E ela já
   *   passou (mesmo limiar de Calc.diasParaVencer usado no badge da tela
   *   de Entradas — nunca um segundo cálculo de atraso divergente).
   * - 'aberto': ainda 'fiado' e não vencido (sem data prevista, ou data
   *   prevista ainda não chegou).
   */
  statusFiado(venda){
    if(venda.status==='pago') return 'concluido';
    if(venda.dataPrevistaPagamento){
      const dias = this.diasParaVencer(venda.dataPrevistaPagamento);
      if(dias!=null && dias<0) return 'vencido';
    }
    return 'aberto';
  },
  /**
   * Lista consolidada de todas as vendas que já foram fiado, com o status
   * calculado e quanto já foi pago/falta pagar (via Store.valorPagoVenda/
   * saldoDevedorVenda — nunca um número novo e divergente). `filtroStatus`
   * ('todos'|'aberto'|'vencido'|'concluido') e `buscaCliente` (texto livre,
   * sem acento/case) são opcionais — sem eles, devolve tudo. Mais recente
   * primeiro.
   */
  listarFiados(state, filtroStatus, buscaCliente){
    const normaliza = (s)=> (s||'').toString().normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
    const busca = normaliza(buscaCliente);
    return (state.vendas||[])
      .filter(v=>v.foiFiado)
      .map(v=>{
        const cliente = v.clienteId ? (state.clientes||[]).find(c=>c.id===v.clienteId) : null;
        const nomeCliente = (cliente ? cliente.nome : '') || v.clienteNome || '';
        const valorPago = Store.valorPagoVenda(v.id);
        const saldoDevedor = Store.saldoDevedorVenda(v.id);
        return { venda: v, nomeCliente, status: this.statusFiado(v), valorPago, saldoDevedor };
      })
      .filter(f => !filtroStatus || filtroStatus==='todos' || f.status===filtroStatus)
      .filter(f => !busca || normaliza(f.nomeCliente).includes(busca))
      .sort((a,b)=> b.venda.data.localeCompare(a.venda.data));
  },

  /* ---------------------------------------------------------------
     PONTO DE EQUILÍBRIO DO NEGÓCIO (Dashboard)
     Fórmula clássica: Custos Fixos ÷ Margem de Contribuição (%). Usa os
     MESMOS números reais já classificados em Categorias (Gastos fixos x
     variáveis, Etapa 4) — não usa a tabela "Custos Fixos" da
     Precificação (conceito diferente, para ponto de equilíbrio POR
     PRODUTO). Regra provisória e isolada nesta única função, mesmo
     espírito das outras fórmulas provisórias do sistema — fácil de
     revisar quando a FLYNOW validar a metodologia oficial.
  --------------------------------------------------------------- */
  pontoEquilibrioNegocio(faturamentoReal, custosVariaveisReais, custosFixosReais){
    if(!custosFixosReais || custosFixosReais<=0){
      return { erro:true, mensagem:'Classifique suas categorias de saída como Fixo/Variável (e registre alguma saída fixa) para calcular o ponto de equilíbrio.' };
    }
    if(!faturamentoReal || faturamentoReal<=0){
      return { erro:true, mensagem:'Ainda não há faturamento real no período para calcular a margem de contribuição.' };
    }
    const margemContribuicaoPct = (faturamentoReal - (Number(custosVariaveisReais)||0)) / faturamentoReal;
    if(margemContribuicaoPct<=0){
      return { erro:true, mensagem:'Os gastos variáveis reais consomem todo o faturamento (ou mais) neste período — não há margem de contribuição positiva para calcular um ponto de equilíbrio. Revise preços ou custos variáveis.' };
    }
    return {
      erro:false,
      margemContribuicaoPct: margemContribuicaoPct*100,
      pontoEquilibrioReceita: custosFixosReais / margemContribuicaoPct
    };
  }
};
