-- =====================================================================
-- FLYNOW GESTÃO — Fase 4, parte 85: "Vendas" (Orçamentos) dentro do
-- Fluxo de Caixa
-- -----------------------------------------------------------------------------
-- Pedido da Mayara: "dentro do fluxo de caixa quero incluir uma aba
-- vendas, porque tipo: se um cliente vem me comprar vários itens, eu
-- abro tipo a venda, escolho vários produtos (fica tipo um orçamento,
-- nome da empresa, nome do cliente e seus dados, os itens, quantidade +
-- preço de cada um e preço total, e dai eu consiga imprimir um
-- documento (orçamento) para enviar para o cliente, com data de
-- validade, data de entrega, valor do frete)."
--
-- Diferente de "Entradas" (que já registra venda, mas item a item,
-- direto como lançamento financeiro — ver js/render-vendas.js), um
-- ORÇAMENTO é um documento/rascunho: várias linhas de produto
-- (quantidade + preço cada), associado a um cliente já cadastrado,
-- com data de validade, data de entrega prevista e frete — pensado pra
-- ser impresso/gerado em PDF e enviado ao cliente ANTES de virar venda
-- de verdade.
--
-- Fluxo decidido com a Mayara: tem status (rascunho → enviado →
-- aprovado/recusado) e, ao ser aprovado, vira uma venda de verdade com
-- 1 clique — reaproveitando Store.addVenda (que já desconta estoque e
-- gera a Entrada financeira automaticamente, ver js/store.js), sem
-- duplicar essa lógica aqui.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ORÇAMENTOS
-- ---------------------------------------------------------------------
create table if not exists public.orcamentos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  numero int not null,
  cliente_id uuid references public.clientes(id) on delete set null,
  data_emissao date not null,
  data_validade date,
  data_entrega_prevista date,
  frete numeric not null default 0 check (frete >= 0),
  observacoes text,
  status text not null default 'rascunho' check (status in ('rascunho','enviado','aprovado','recusado')),
  -- Preenchido só quando o orçamento é aprovado (ver Store.aprovarOrcamento)
  -- — liga este orçamento à venda de verdade que ele gerou.
  venda_id uuid references public.vendas(id) on delete set null,
  criado_por uuid references public.users(id) on delete set null,
  criado_em timestamptz not null default now(),
  unique (company_id, numero)
);

comment on table public.orcamentos is 'Documento/rascunho de venda com vários itens, pra imprimir/gerar PDF e enviar ao cliente antes de fechar negócio. Ao ser aprovado, vira uma venda de verdade (ver Store.aprovarOrcamento) — nunca mexe em estoque/caixa sozinho antes disso.';
comment on column public.orcamentos.numero is 'Numeração sequencial por empresa (1, 2, 3...), calculada em Store.addOrcamento — mostrada no PDF como "Orçamento nº X".';
comment on column public.orcamentos.status is 'rascunho = ainda editando; enviado = mandado pro cliente, aguardando resposta; aprovado = cliente confirmou, já virou venda (venda_id preenchido); recusado = cliente não fechou.';

-- ---------------------------------------------------------------------
-- 2. ITENS DO ORÇAMENTO (mesmo formato de vendas_itens — produto,
--    quantidade, preço praticado, tamanho/cor quando o produto tiver)
-- ---------------------------------------------------------------------
create table if not exists public.orcamentos_itens (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  orcamento_id uuid not null references public.orcamentos(id) on delete cascade,
  -- "on delete restrict" (mesmo princípio de vendas_itens/combos_itens,
  -- ver sql/003 e sql/021): um produto usado num orçamento não pode ser
  -- excluído direto — a usuária pode ARQUIVAR (Fase 4, parte 83) em vez
  -- de excluir, o que já resolve esse caso sem bloquear nada.
  ficha_id uuid not null references public.fichas_tecnicas(id) on delete restrict,
  quantidade numeric not null check (quantidade > 0),
  preco_unitario numeric not null check (preco_unitario >= 0),
  -- Catálogo Online — mesmo padrão de vendas_itens (ver sql/027/031/039):
  -- tamanho é texto livre, cor_nome é uma fotografia do nome da cor NO
  -- ORÇAMENTO (se a cor for renomeada/removida depois, o documento já
  -- emitido não muda).
  tamanho text,
  cor_id uuid references public.fichas_tecnicas_cores(id) on delete set null,
  cor_nome text,
  ordem smallint not null default 0
);

comment on table public.orcamentos_itens is 'preco_unitario é o preço praticado NO ORÇAMENTO, guardado separado do preço atual do produto — mesmo princípio de vendas_itens.preco_unitario.';

-- ---------------------------------------------------------------------
-- 3. "vendas" ganha "frete" (opcional) — quando um orçamento com frete é
--    aprovado e vira venda de verdade (Store.aprovarOrcamento chama
--    Store.addVenda), o valor do frete entra na soma de valorTotal da
--    venda/Entrada gerada (é dinheiro que realmente entrou no caixa) e
--    fica registrado aqui, separado dos itens, pra sempre dar pra ver
--    quanto do total foi mercadoria e quanto foi frete.
-- ---------------------------------------------------------------------
alter table public.vendas add column if not exists frete numeric not null default 0 check (frete >= 0);
comment on column public.vendas.frete is 'Valor de frete cobrado nesta venda (opcional, default 0) — somado aos itens no valor_total. Preenchido automaticamente quando a venda vem da aprovação de um orçamento com frete (ver Store.aprovarOrcamento/Store.addVenda).';

-- ---------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY — mesmo padrão de sempre
-- ---------------------------------------------------------------------
alter table public.orcamentos enable row level security;
alter table public.orcamentos_itens enable row level security;

drop policy if exists orcamentos_all on public.orcamentos;
create policy orcamentos_all on public.orcamentos for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());

drop policy if exists orcamentos_itens_all on public.orcamentos_itens;
create policy orcamentos_itens_all on public.orcamentos_itens for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());
