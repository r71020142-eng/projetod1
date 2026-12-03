-- ==============================================================================
-- ETAPA W1: LIBERAÇÃO DE CONSENTIMENTO WHATSAPP PARA ALUNOS COM TERMO ASSINADO
-- Migração: 20261203090000_w1_whatsapp_enable_consented_students.sql
-- ==============================================================================
-- A escola informou que todos os alunos matriculados assinaram o termo de
-- recebimento de avisos e mensagens automáticas via WhatsApp.
-- Atualiza alunos existentes onde aceitou_whatsapp ainda estava false,
-- preservando estritamente qualquer opt-out explícito (whatsapp_opt_out = true).

UPDATE public.alunos
SET
  aceitou_whatsapp = true,
  whatsapp_consentimento_em = COALESCE(whatsapp_consentimento_em, timezone('utc'::text, now()))
WHERE COALESCE(aceitou_whatsapp, false) = false
  AND COALESCE(whatsapp_opt_out, false) = false;
