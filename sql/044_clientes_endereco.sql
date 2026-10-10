-- =============================================================================
-- FLYNOW GESTÃO — Fase 4, parte 86: Endereço completo no cadastro de Clientes
-- -----------------------------------------------------------------------------
-- Pedido da Mayara: "quero que no cadastro do cliente eu cadastre o endereço
-- completo, para que possa aparecer no orçamento quando fizer". Endereço é
-- opcional em todos os campos (cliente antigo sem endereço continua
-- funcionando normal, e nem toda venda precisa de endereço) — por isso nenhum
-- "not null" aqui.
--
-- Simples alter de colunas, sem view nenhuma envolvida (sem o risco de coluna
-- no meio da lista que já pegou as entregas #74/#75).
-- =============================================================================

alter table public.clientes
  add column if not exists endereco_cep text,
  add column if not exists endereco_rua text,
  add column if not exists endereco_numero text,
  add column if not exists endereco_complemento text,
  add column if not exists endereco_bairro text,
  add column if not exists endereco_cidade text,
  add column if not exists endereco_estado text;

comment on column public.clientes.endereco_estado is
  'UF (2 letras, ex: "SP"). Fase 4, parte 86 — endereço completo do cliente, usado no orçamento/PDF (ver Utils.formatarEnderecoCliente).';
