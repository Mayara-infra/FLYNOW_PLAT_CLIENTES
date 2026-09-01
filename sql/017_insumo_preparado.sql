-- =====================================================================
-- FLYNOW GESTÃO — Insumo preparado (sub-receita / preparo interno)
-- =====================================================================
-- Pedido da usuária: ela cadastrou "Massa pronta de salgado" como se
-- fosse um Produto (Ficha Técnica), mas na verdade é um preparo
-- intermediário — não é vendido direto, rende várias porções (ex:
-- "essa receita dá pra 8 salgados") e deveria poder ser usado como
-- INGREDIENTE de outras fichas técnicas, com o custo por grama/unidade
-- calculado automaticamente. Mesma ideia para o "frango cozido
-- desfiado", feito em lote e usado aos poucos, dividido por grama, em
-- várias receitas diferentes.
--
-- Solução: um insumo agora pode ter DUAS origens de custo:
--   'comprado'  — o que já existia: você compra pronto, informa
--                 quantidade + valor pago, e o sistema calcula o custo
--                 por unidade.
--   'preparado' — NOVO: em vez de comprar, você monta uma receita
--                 (uma lista de outros insumos + quantidade de cada
--                 um, igual à receita de uma ficha técnica) e informa
--                 o RENDIMENTO total dela (ex: "rende 1.600g" ou
--                 "rende 8 unidades"). O sistema soma o custo dos
--                 ingredientes e divide pelo rendimento sozinho.
--
-- Um insumo preparado aparece na lista normal de Insumos e pode ser
-- usado dentro de qualquer Ficha Técnica (produto) — e até dentro da
-- receita de OUTRO insumo preparado — exatamente como qualquer insumo
-- comprado. Se o preço de um ingrediente mudar, o custo do preparo é
-- recalculado sozinho, e propaga em cadeia para quem usa esse preparo
-- (mesma "regra de ouro" que já existia entre insumo comprado e
-- produto, agora estendida para cadeias mais longas).
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do Supabase →
-- New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.insumos add column if not exists tipo_origem text not null default 'comprado';
comment on column public.insumos.tipo_origem is 'comprado (padrão, comportamento de sempre) ou preparado (sub-receita/preparo interno — o custo vem da soma dos ingredientes em insumos_itens_preparo, dividido pelo rendimento, e não de uma compra).';

create table if not exists public.insumos_itens_preparo (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  -- O insumo PREPARADO "dono" da receita (ex: "Massa pronta de salgado").
  insumo_id uuid not null references public.insumos(id) on delete cascade,
  -- O insumo-ingrediente usado dentro dessa receita (ex: "Farinha de trigo").
  insumo_base_id uuid not null references public.insumos(id) on delete restrict,
  quantidade numeric not null,
  unidade_uso text not null,
  constraint chk_insumo_preparo_nao_e_ele_mesmo check (insumo_id <> insumo_base_id)
);
comment on table public.insumos_itens_preparo is 'Receita (lista de ingredientes) de um insumo do tipo "preparado" — mesma ideia de fichas_tecnicas_itens, só que o "produto" aqui é outro insumo, não uma ficha técnica vendável.';

alter table public.insumos_itens_preparo enable row level security;

drop policy if exists insumos_itens_preparo_all on public.insumos_itens_preparo;
create policy insumos_itens_preparo_all on public.insumos_itens_preparo for all
  using (company_id = public.current_company_id())
  with check (company_id = public.current_company_id());
