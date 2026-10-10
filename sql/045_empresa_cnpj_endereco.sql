-- =============================================================================
-- FLYNOW GESTÃO — Fase 4, parte 87: CNPJ + endereço da empresa (dados usados
-- no cabeçalho do PDF de orçamento)
-- -----------------------------------------------------------------------------
-- Pedido da Mayara (redesign do PDF de orçamento): "...quero que os campos
-- fiquem mais destacados, em células, que venha com os dados da empresa
-- (nome, CNPJ, endereço, vendedor (usuario)). esses dados podem ficar nas
-- configurações nos dados da empresa."
--
-- "nome" já existe (companies.nome). Este arquivo acrescenta CNPJ e o mesmo
-- endereço estruturado que já existe em clientes (ver sql/044) — tudo
-- opcional, porque nem toda empresa vai preencher na hora.
--
-- Simples alter de colunas, sem view nenhuma envolvida (sem o risco de coluna
-- no meio da lista que já pegou as entregas #74/#75).
-- =============================================================================

alter table public.companies
  add column if not exists cnpj text,
  add column if not exists endereco_cep text,
  add column if not exists endereco_rua text,
  add column if not exists endereco_numero text,
  add column if not exists endereco_complemento text,
  add column if not exists endereco_bairro text,
  add column if not exists endereco_cidade text,
  add column if not exists endereco_estado text;

comment on column public.companies.cnpj is
  'Fase 4, parte 87 — opcional. Mostrado no cabeçalho do PDF de orçamento junto com o endereço (ver Configurações → Dados da empresa).';
