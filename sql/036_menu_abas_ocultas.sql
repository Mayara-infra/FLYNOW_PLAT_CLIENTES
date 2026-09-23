-- =====================================================================
-- FLYNOW GESTÃO — Personalizar menu: ocultar/reexibir abas do menu lateral
-- =====================================================================
-- Pedido direto da usuária: "gostaria nas configurações gerais eu
-- podesse ocutar algumas abas que não usa, ocultar e reexibir sempre que
-- quiser". Este arquivo só adiciona o campo; a tela de Configurações
-- (card "Personalizar menu") é quem lê/grava.
--
-- Como rodar: cole este arquivo inteiro no SQL Editor do seu projeto
-- Supabase → New query → Run. Seguro rodar mais de uma vez.
-- =====================================================================

alter table public.companies add column if not exists abas_ocultas jsonb not null default '[]'::jsonb;

comment on column public.companies.abas_ocultas is 'Lista (array JSON de texto) das rotas do menu lateral que esta empresa escolheu ocultar (ex: ["contratos","cartoes"]) — Fase 4, parte 48. Some só da barra lateral de quem vê o menu completo (Dono/Gerente); nunca afeta o que o Atendente de caixa enxerga (esse menu já é outro, fixo, controlado por papel). "Dashboard" e "Configurações Gerais" nunca entram aqui — o próprio sistema impede ocultar essas duas, pra ninguém ficar sem jeito de reabrir uma aba escondida.';

-- =====================================================================
-- FIM. Nasce como lista vazia — ninguém perde nenhuma aba ao rodar esta
-- migração; a ocultação só passa a existir quando a própria usuária
-- desmarcar algo em Configurações → Personalizar menu.
-- =====================================================================
