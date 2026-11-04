/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Módulo de ANÁLISE (linguagem natural)
   ---------------------------------------------------------------------
   Transforma os números já calculados (Calc) em frases. Não recalcula
   nada e não inventa dados: só interpreta o que já existe.

   Regra de tom: nunca afirmar uma recomendação como verdade absoluta.
   Sempre que for sugestão, usar "vale avaliar", "pode ser interessante",
   "uma possibilidade é".
   ===================================================================== */

/**
 * Lista fixa de segmentos de negócio, usada em Configurações. Uma lista
 * fixa (em vez de texto livre) foi uma escolha combinada com o cliente,
 * para permitir usar o segmento de forma confiável nas dicas abaixo.
 */
const SEGMENTOS_NEGOCIO = [
  { id:'alimentacao', nome:'Alimentação (restaurante, lanchonete, espetaria, confeitaria...)' },
  { id:'beleza-estetica', nome:'Beleza e Estética (salão, barbearia, clínica de estética...)' },
  { id:'varejo-comercio', nome:'Varejo / Comércio (loja física ou online)' },
  { id:'servicos-gerais', nome:'Serviços em geral' },
  { id:'saude-bemestar', nome:'Saúde e Bem-estar (clínicas, consultórios...)' },
  { id:'educacao', nome:'Educação (cursos, escolas...)' },
  { id:'outros', nome:'Outros' }
];

/**
 * Dicas GENÉRICAS por segmento — conhecimento geral de mercado, não
 * calculadas a partir dos dados do cliente. Sempre apresentadas deixando
 * isso claro no texto, para nunca serem confundidas com uma análise dos
 * números reais da empresa. "outros" não tem dica própria de propósito,
 * para não generalizar sem base.
 */
const DICAS_SEGMENTO = {
  'alimentacao': [
    'negócios de alimentação costumam ter picos de movimento em fins de semana e datas comemorativas — vale conferir se o seu histórico de vendas segue esse padrão.',
    'insumos perecíveis pedem atenção redobrada ao controle de estoque e validade, para evitar perdas que impactam a margem.'
  ],
  'beleza-estetica': [
    'negócios de beleza e estética costumam depender bastante da recorrência de clientes — vale avaliar se existe uma rotina de reagendamento ou lembrete.',
    'a ocupação da agenda (horários vagos x superlotados) costuma ser um dos principais fatores de faturamento nesse segmento.'
  ],
  'varejo-comercio': [
    'no varejo, o giro de estoque costuma impactar diretamente o caixa — produtos parados imobilizam dinheiro que poderia estar em outro lugar.',
    'vale avaliar o mix de produtos: os itens mais vendidos nem sempre são os de maior margem.'
  ],
  'servicos-gerais': [
    'em prestação de serviços, a capacidade de atendimento (horas ou pessoas disponíveis) costuma ser o principal limitador do faturamento.',
    'vale revisar periodicamente se o preço cobrado reflete o tempo e o custo real de cada serviço.'
  ],
  'saude-bemestar': [
    'negócios de saúde costumam depender fortemente da agenda e da taxa de comparecimento — faltas e cancelamentos merecem acompanhamento próprio.',
    'quando há convênios ou parcerias, o prazo de recebimento costuma ser mais longo — vale considerar isso no fluxo de caixa.'
  ],
  'educacao': [
    'negócios de educação costumam ter sazonalidade forte (início/fim de semestre, período de férias) — vale considerar isso ao definir metas mensais.',
    'a taxa de evasão (alunos que saem) costuma pesar tanto quanto a captação de novos alunos no faturamento recorrente.'
  ]
};

const Analise = {
  /** Análise de UM produto (ficha técnica), para a tela de Precificação/Relatório. */
  analisarFicha(ficha, resultado){
    const frases = [];
    if(resultado.erro){
      frases.push(`Ainda não é possível calcular o preço sugerido: ${resultado.mensagem}`);
      return frases;
    }
    if(!resultado.comparacaoPrecoAtual){
      frases.push(`O preço atual deste produto ainda não foi informado. Com base nos custos e na margem definida, o preço sugerido é ${fmtBRL(resultado.preco)}, com lucro estimado de ${fmtBRL(resultado.lucroUnit)} por unidade.`);
    } else {
      const c = resultado.comparacaoPrecoAtual;
      if(Math.abs(c.diferencaPct) < 1){
        frases.push('Seu preço atual está próximo do preço calculado com base nos dados informados.');
      } else if(c.diferencaRS > 0){
        frases.push('Seu preço atual está abaixo do preço calculado com base nos dados informados. Vale avaliar se há espaço para ajustar o preço, considerando o mercado e o posicionamento do produto.');
      } else {
        frases.push('Seu preço atual está acima do preço calculado com base nos dados informados. Isso pode refletir posicionamento de mercado ou uma margem real maior do que a informada — não é necessariamente um problema.');
      }
    }
    if(ficha.avisoCustoAlterado){
      frases.push('O custo deste produto foi impactado recentemente pela alteração no preço de um ou mais insumos. Pode ser interessante revisar o preço de venda antes de manter a margem atual.');
    }
    if(resultado.pontoEquilibrioUnidades){
      frases.push(`Considerando os custos fixos informados, seria necessário vender aproximadamente ${Math.ceil(resultado.pontoEquilibrioUnidades)} unidades por mês deste produto apenas para cobrir os custos fixos.`);
    }
    if(ficha.volumeVendidoMensal!=null){
      const margemPct = resultado.margemPct;
      if(margemPct>35 && ficha.volumeVendidoMensal < 30){
        frases.push('Este produto apresenta boa margem, mas possui volume de vendas relativamente baixo. Uma possibilidade é avaliar ações comerciais para aumentar as vendas dele.');
      } else if(margemPct<15 && ficha.volumeVendidoMensal > 0){
        frases.push('Este produto possui margem mais apertada em relação ao praticado neste sistema. Vale avaliar se há espaço para revisar o preço ou reduzir custos.');
      }
    }
    frases.push('Esta análise é gerada automaticamente a partir dos dados informados e de uma fórmula provisória. Ela não substitui a avaliação de um consultor FLYNOW.');
    return frases;
  },

  /**
   * Análise comparativa entre todos os produtos, para Análise Gerencial.
   * Ajuste pedido pela usuária: a análise deve ser feita em cima da MARGEM
   * REAL (comparacaoPrecoAtual.margemAtualPct — calculada a partir do preço
   * de venda atualmente praticado), não da margem desejada (o alvo definido
   * no cadastro). Só entram na comparação de margem os produtos que já têm
   * preço de venda informado (é o que permite calcular a margem real).
   */
  analisarCarteira(precificacoes){
    const validos = precificacoes.filter(p=>!p.resultado.erro);
    if(validos.length===0) return ['Cadastre ao menos um produto com custo e margem definidos para ver a análise comparativa.'];
    const frases = [];
    const comMargemReal = validos.filter(p=>p.resultado.comparacaoPrecoAtual);
    if(comMargemReal.length===0){
      frases.push('Nenhum produto com custo calculado tem preço de venda informado ainda — cadastre o preço atual de venda em cada produto para ver a comparação por margem real.');
    } else {
      const porMargem = [...comMargemReal].sort((a,b)=> b.resultado.comparacaoPrecoAtual.margemAtualPct - a.resultado.comparacaoPrecoAtual.margemAtualPct);
      const maiorMargem = porMargem[0], menorMargem = porMargem[porMargem.length-1];
      frases.push(`"${maiorMargem.ficha.nome}" é o produto com maior margem real (${maiorMargem.resultado.comparacaoPrecoAtual.margemAtualPct.toFixed(1)}%).`);
      if(comMargemReal.length>1){
        frases.push(`"${menorMargem.ficha.nome}" é o produto com menor margem real (${menorMargem.resultado.comparacaoPrecoAtual.margemAtualPct.toFixed(1)}%). Pode ser interessante revisar o custo ou o preço deste produto.`);
      }
    }
    const porCusto = [...validos].sort((a,b)=>b.resultado.custoBaseParaMargem-a.resultado.custoBaseParaMargem);
    frases.push(`"${porCusto[0].ficha.nome}" é o produto com maior custo total por unidade (${fmtBRL(porCusto[0].resultado.custoBaseParaMargem)}).`);
    const abaixoDoRecomendado = validos.filter(p=>p.resultado.comparacaoPrecoAtual && p.resultado.comparacaoPrecoAtual.diferencaRS>0);
    if(abaixoDoRecomendado.length>0){
      frases.push(`${abaixoDoRecomendado.length} produto(s) estão com o preço atual abaixo do preço sugerido pelo sistema: ${abaixoDoRecomendado.map(p=>p.ficha.nome).join(', ')}. Vale avaliar uma revisão.`);
    }
    frases.push('Estas observações são baseadas apenas nos dados cadastrados até o momento e não substituem uma análise comercial completa.');
    return frases;
  },

  /**
   * "Análise FLYNOW" do Dashboard: texto gerado por regras (não por IA),
   * comparando o mês filtrado com o mês anterior e com a meta, e — quando
   * houver histórico suficiente — sugerindo uma meta simples para o
   * próximo mês. `dados` é o mesmo conjunto de números já calculado pelo
   * Dashboard (faturamentoReal, gastosReal, lucroReal, metaMes), para
   * nunca haver dois números diferentes de "lucro" na mesma tela.
   */
  analiseFlynowMes(state, mes, ano, dados){
    const frases = [];
    const nomeMesAtual = NOMES_MESES[mes-1];

    const temDadosMesAtual = dados.faturamentoReal>0 || dados.gastosReal>0;
    if(!temDadosMesAtual){
      frases.push(`Ainda não há entradas ou saídas registradas em ${nomeMesAtual}/${ano}. Assim que houver lançamentos neste mês, a Análise FLYNOW passa a comparar automaticamente com o mês anterior.`);
      return { frases, metaSugerida:null, proximoMes: Calc.proximoMes(mes,ano), temDadosMesAtual:false };
    }

    // ---------- Comparação com o mês anterior ----------
    const ant = Calc.mesAnterior(mes, ano);
    const resumoAnt = Calc.resumoMovimentacaoMes(state.entradas, state.saidas, ant.mes, ant.ano);
    const temDadosAnt = resumoAnt.entradasMes.length>0 || resumoAnt.saidasMes.length>0;

    if(temDadosAnt){
      const reservaAnt = Store.getReserva ? Store.getReserva(ant.mes, ant.ano) : null;
      const lucroAnt = resumoAnt.saldo - (reservaAnt ? Number(reservaAnt.valor)||0 : 0);
      if(resumoAnt.totalEntradas>0){
        const varFat = ((dados.faturamentoReal - resumoAnt.totalEntradas) / resumoAnt.totalEntradas) * 100;
        if(Math.abs(varFat) < 1){
          frases.push(`O faturamento ficou praticamente igual ao de ${NOMES_MESES[ant.mes-1]} (${fmtBRL(resumoAnt.totalEntradas)}).`);
        } else if(varFat > 0){
          frases.push(`O faturamento cresceu ${varFat.toFixed(1)}% em relação a ${NOMES_MESES[ant.mes-1]} (de ${fmtBRL(resumoAnt.totalEntradas)} para ${fmtBRL(dados.faturamentoReal)}).`);
        } else {
          frases.push(`O faturamento caiu ${Math.abs(varFat).toFixed(1)}% em relação a ${NOMES_MESES[ant.mes-1]} (de ${fmtBRL(resumoAnt.totalEntradas)} para ${fmtBRL(dados.faturamentoReal)}).`);
        }
      }
      const diffLucro = dados.lucroReal - lucroAnt;
      if(Math.abs(diffLucro) < 1){
        frases.push('O lucro do mês ficou praticamente no mesmo patamar do mês anterior.');
      } else if(diffLucro > 0){
        frases.push(`O lucro ficou ${fmtBRL(diffLucro)} maior do que em ${NOMES_MESES[ant.mes-1]}.`);
      } else {
        frases.push(`O lucro ficou ${fmtBRL(Math.abs(diffLucro))} menor do que em ${NOMES_MESES[ant.mes-1]}. Pode valer avaliar o que mudou nos gastos ou nas vendas do período.`);
      }
    } else {
      frases.push(`Não há lançamentos em ${NOMES_MESES[ant.mes-1]} para comparar com o mês atual ainda.`);
    }

    // ---------- Comparação com a meta ----------
    if(dados.metaMes){
      const metaValor = Number(dados.metaMes.valor)||0;
      if(dados.faturamentoReal >= metaValor){
        frases.push(`O faturamento do mês ficou dentro ou acima da meta definida (${fmtBRL(metaValor)}).`);
      } else {
        const falta = metaValor - dados.faturamentoReal;
        frases.push(`O faturamento ficou ${fmtBRL(falta)} abaixo da meta definida para o mês (${fmtBRL(metaValor)}).`);
      }
    } else {
      frases.push('Nenhuma meta de faturamento foi definida para este mês — defina uma no card "Meta" acima para acompanhar o quanto falta.');
    }

    // ---------- Sugestão de meta para o próximo mês (baseada em histórico real, nunca inventada) ----------
    const hist = Calc.historicoFaturamentoMesesAnteriores(state, mes, ano, 3);
    const metaSugerida = Calc.metaSugeridaProximoMes(hist.media);
    const prox = Calc.proximoMes(mes, ano);
    if(metaSugerida!=null){
      const qtdMeses = hist.meses.length;
      frases.push(`Com base na média de faturamento ${qtdMeses>1?`dos últimos ${qtdMeses} meses com lançamentos`:'do último mês com lançamentos'} (${fmtBRL(hist.media)}), uma sugestão simples de meta para ${NOMES_MESES[prox.mes-1]} seria ${fmtBRL(metaSugerida)} (um crescimento de 5%). É apenas um ponto de partida, calculado por uma regra simples — ajuste como preferir ao definir a meta real do mês.`);
    } else {
      frases.push('Ainda não há um mês anterior completo com lançamentos para sugerir uma meta baseada em histórico. Assim que houver, a Análise FLYNOW passa a sugerir um valor de partida para o próximo mês.');
    }

    // ---------- Dica geral do segmento (opcional, nunca calculada com os dados da empresa) ----------
    const segmentoId = state.meta && state.meta.segmentoNegocio;
    const dicasSegmento = segmentoId && DICAS_SEGMENTO[segmentoId] ? DICAS_SEGMENTO[segmentoId] : [];
    if(dicasSegmento.length){
      const segmentoNome = (SEGMENTOS_NEGOCIO.find(s=>s.id===segmentoId)||{}).nome || segmentoId;
      dicasSegmento.forEach(d=>{
        frases.push(`Dica geral para o segmento "${segmentoNome}" (referência de mercado, não calculada com os seus dados): ${d}`);
      });
    }

    frases.push('Esta análise é gerada automaticamente a partir dos dados que você cadastrou (Entradas, Saídas e Meta), usando regras simples — não é gerada por inteligência artificial e não substitui a avaliação de um consultor FLYNOW.');

    return { frases, metaSugerida, proximoMes: prox, temDadosMesAtual:true };
  },

  /**
   * "Pontos de melhoria" do card "Resumo dos seus gastos" (Dashboard) —
   * pedido da usuária: além de ver quanto gastou em cada categoria,
   * quer ver os itens que mais pesam e sugestões do que vale olhar.
   * Mesmo princípio do resto deste módulo: só interpreta por regras
   * simples o que já foi calculado (`ranking`, de Calc.rankingGastosPorCategoria,
   * e `grupos`, de Calc.custosPorGrupo/custosPorGrupoAno) — nunca
   * recalcula nem inventa um número novo.
   */
  pontosDeMelhoriaGastos(ranking, grupos){
    if(!ranking || ranking.length===0) return [];
    const frases = [];

    // ---------- Concentração: uma categoria sozinha pesando muito no total ----------
    const top = ranking[0];
    if(top.percentual >= 30){
      frases.push(`"${top.categoria.nome}" sozinha responde por ${fmtPct(top.percentual)} dos seus gastos do período (${fmtBRL(top.realizado)}) — vale avaliar se dá para negociar um valor menor ou reduzir esse gasto.`);
    }

    // ---------- Categorias que estouraram o Estimado (Planejado) ----------
    const estouraram = ranking.filter(l=>l.estimado!=null && l.realizado>l.estimado);
    if(estouraram.length>0){
      const nomes = estouraram.map(l=>l.categoria.nome).join(', ');
      frases.push(`${estouraram.length} categoria(s) passaram do valor estimado no Planejado: ${nomes}. Vale entender o que gerou esse excesso ou ajustar a estimativa do próximo mês.`);
    }

    // ---------- Gasto variável muito maior que o fixo ----------
    if(grupos.fixos.real>0 && grupos.variaveis.real > grupos.fixos.real*2){
      frases.push(`Os gastos variáveis (${fmtBRL(grupos.variaveis.real)}) estão bem acima dos fixos (${fmtBRL(grupos.fixos.real)}) neste período — isso costuma acontecer quando o movimento aumenta, mas vale conferir se não há algum gasto variável fora do padrão habitual.`);
    }

    // ---------- Top 3 concentrado (sem repetir o que já foi dito acima) ----------
    if(ranking.length>=3){
      const top3Pct = ranking.slice(0,3).reduce((s,l)=>s+l.percentual,0);
      if(top3Pct>=60 && top.percentual<30){
        const nomesTop3 = ranking.slice(0,3).map(l=>l.categoria.nome).join(', ');
        frases.push(`As 3 categorias que mais pesam (${nomesTop3}) já somam ${fmtPct(top3Pct)} dos seus gastos do período — concentrar a atenção nelas tende a trazer mais resultado do que revisar as categorias menores.`);
      }
    }

    if(frases.length===0){
      frases.push('Nenhum gasto chamou atenção neste período — os valores estão razoavelmente distribuídos entre as categorias.');
    }

    frases.push('Estes pontos são gerados automaticamente a partir das categorias e valores que você já cadastrou, usando regras simples — não substituem a avaliação de um consultor FLYNOW.');
    return frases;
  }
};
