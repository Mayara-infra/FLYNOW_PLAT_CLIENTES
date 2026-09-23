/* =====================================================================
   PRECIFICAÇÃO FLYNOW — Motor de ALERTAS
   ---------------------------------------------------------------------
   Só lê dados (Store) e resultados de cálculo (Calc) já prontos — não
   inventa números. Cada alerta só aparece quando existe dado suficiente
   para sustentá-lo (nunca por suposição).
   ===================================================================== */

const Alertas = {
  /**
   * @param {Array} precificacoes - lista [{ficha, resultado}] já calculada
   * @param {Object} state - Store.get()
   */
  gerar(precificacoes, state){
    const alertas = [];

    // ALERTA DE INSUMO — variações de preço ainda não revisadas pelo usuário
    state.notificacoes.filter(n=>n.tipo==='insumo' && !n.lida).forEach(n=>{
      alertas.push({ tipo:'insumo', nivel:'atencao', titulo:'Alerta de insumo', mensagem:n.mensagem, notifId:n.id });
    });

    const margensValidas = [];

    precificacoes.forEach(({ficha, resultado})=>{
      if(resultado.erro) return;

      // ALERTA DE CUSTO — ficha marcada após mudança de preço de insumo
      if(ficha.avisoCustoAlterado){
        alertas.push({ tipo:'custo', nivel:'atencao', titulo:'Alerta de custo', mensagem:`O custo de "${ficha.nome}" mudou devido à alteração no preço de um ou mais insumos. Vale revisar o preço de venda.`, fichaId:ficha.id });
      }

      // ALERTA DE PREÇO — preço atual abaixo do sugerido
      if(resultado.comparacaoPrecoAtual && resultado.comparacaoPrecoAtual.diferencaRS > 0){
        alertas.push({ tipo:'preco', nivel:'atencao', titulo:'Alerta de preço', mensagem:`O preço atual de "${ficha.nome}" está abaixo do preço calculado com base nos custos e na margem informada.`, fichaId:ficha.id });
      }

      // ALERTA DE MARGEM — margem atual bem abaixo da desejada
      if(resultado.comparacaoPrecoAtual){
        const gap = ficha.margemDesejadaPct - resultado.comparacaoPrecoAtual.margemAtualPct;
        if(gap > 5){
          alertas.push({ tipo:'margem', nivel:'critico', titulo:'Alerta de margem', mensagem:`"${ficha.nome}" está com margem estimada de ${resultado.comparacaoPrecoAtual.margemAtualPct.toFixed(1)}% no preço atual, abaixo da margem desejada (${ficha.margemDesejadaPct}%).`, fichaId:ficha.id });
        }
      }

      // Ajuste pedido pela usuária: oportunidade também deve ser calculada
      // em cima da margem REAL (preço atualmente praticado), não da margem
      // desejada — só entram os produtos que já têm preço de venda informado.
      if(resultado.comparacaoPrecoAtual){
        margensValidas.push({ ficha, margemPct: resultado.comparacaoPrecoAtual.margemAtualPct, volume: ficha.volumeVendidoMensal });
      }
    });

    // ALERTA DE CUSTO FIXO PRÓXIMO DO VENCIMENTO — Ajuste pós-7.3
    // ("adicione um campo de data ao cadastrar um custo fixo para ter um
    // lembrete quando estiver perto do pagamento"). Avisa a partir de 7
    // dias antes do vencimento.
    //
    // Fase 4/parte 43 — pedido da usuária: "PRECISO QUE ESSA DATA SEJA UM
    // DIA FIXO NO MES E SEJA ALERTADO MENSALMENTE." Quem já migrou pro dia
    // fixo (c.diaVencimento preenchido) usa Calc.proximoVencimentoDiaFixo —
    // a PRÓXIMA ocorrência é sempre recalculada a partir de hoje, então
    // nunca fica "atrasado" de verdade (já rola pro mês seguinte sozinha) e
    // o alerta volta todo mês sem nenhuma manutenção manual. Quem ainda não
    // migrou (só tem a antiga data única, dataVencimento) continua com o
    // comportamento de sempre, incluindo poder ficar "atrasado" se a data
    // passar e ninguém atualizar — mesmo texto/nível de antes.
    (state.custosFixos || []).forEach(c=>{
      if(c.diaVencimento){
        const diffDias = Calc.diasParaProximoVencimentoDiaFixo(c.diaVencimento);
        if(diffDias!=null && diffDias<=7){
          const quando = diffDias===0 ? 'vence hoje' : `vence em ${diffDias} dia(s)`;
          alertas.push({
            tipo: 'custo_fixo_vencimento', nivel: 'atencao',
            titulo: 'Custo fixo perto do vencimento',
            mensagem: `"${c.categoria}"${c.descricao?` (${c.descricao})`:''} — ${fmtBRL(c.valorMensal)} — ${quando} (todo dia ${c.diaVencimento}).`,
            custoFixoId: c.id
          });
        }
        return;
      }
      if(!c.dataVencimento) return;
      const hoje = new Date(); hoje.setHours(0,0,0,0);
      const venc = new Date(c.dataVencimento+'T00:00:00');
      const diffDias = Math.round((venc - hoje) / 86400000);
      if(diffDias <= 7){
        const atrasado = diffDias < 0;
        const quando = atrasado ? `atrasado há ${Math.abs(diffDias)} dia(s)` : (diffDias===0 ? 'vence hoje' : `vence em ${diffDias} dia(s)`);
        alertas.push({
          tipo: 'custo_fixo_vencimento', nivel: atrasado ? 'critico' : 'atencao',
          titulo: atrasado ? 'Custo fixo atrasado' : 'Custo fixo perto do vencimento',
          mensagem: `"${c.categoria}"${c.descricao?` (${c.descricao})`:''} — ${fmtBRL(c.valorMensal)} — ${quando}.`,
          custoFixoId: c.id
        });
      }
    });

    // ALERTA DE VENCIMENTO PRÓXIMO (produtos e insumos) — Ajuste 19, ponto 3:
    // "Adicionar um campo de vencimento dos produtos e insumos, e alerta
    // quando tiver com 15 dias próximo do vencimento." Mesmo princípio do
    // alerta de vencimento de Custos Fixos acima, mas com 15 dias de
    // antecedência (ela pediu 15, não 7) — ver Calc.produtosComVencimentoProximo.
    Calc.produtosComVencimentoProximo(state.fichas).forEach(f=>{
      const atrasado = f.diasParaVencer < 0;
      const quando = atrasado ? `vencido há ${Math.abs(f.diasParaVencer)} dia(s)` : (f.diasParaVencer===0 ? 'vence hoje' : `vence em ${f.diasParaVencer} dia(s)`);
      alertas.push({
        tipo: 'produto_vencimento', nivel: atrasado ? 'critico' : 'atencao',
        titulo: atrasado ? 'Produto vencido' : 'Produto perto do vencimento',
        mensagem: `"${f.nome}" — ${quando}.`,
        fichaId: f.id
      });
    });
    Calc.insumosComVencimentoProximo(state.insumos).forEach(i=>{
      const atrasado = i.diasParaVencer < 0;
      const quando = atrasado ? `vencido há ${Math.abs(i.diasParaVencer)} dia(s)` : (i.diasParaVencer===0 ? 'vence hoje' : `vence em ${i.diasParaVencer} dia(s)`);
      alertas.push({
        tipo: 'insumo_vencimento', nivel: atrasado ? 'critico' : 'atencao',
        titulo: atrasado ? 'Insumo vencido' : 'Insumo perto do vencimento',
        mensagem: `"${i.nome}" — ${quando}.`,
        insumoId: i.id
      });
    });

    // ALERTA DE OPORTUNIDADE — margem alta e volume baixo (só se houver volume informado em pelo menos 2 produtos)
    const comVolume = margensValidas.filter(m=>m.volume!=null && m.volume>=0);
    if(comVolume.length>=2){
      const margemMedia = comVolume.reduce((s,m)=>s+m.margemPct,0)/comVolume.length;
      const volumeMedio = comVolume.reduce((s,m)=>s+m.volume,0)/comVolume.length;
      comVolume.forEach(m=>{
        if(m.margemPct > margemMedia*1.15 && m.volume < volumeMedio*0.7){
          alertas.push({ tipo:'oportunidade', nivel:'info', titulo:'Alerta de oportunidade', mensagem:`"${m.ficha.nome}" tem margem acima da média e volume de vendas abaixo da média. Pode ser interessante avaliar ações comerciais para vender mais deste produto.`, fichaId:m.ficha.id });
        }
      });
    }

    return alertas;
  }
};
