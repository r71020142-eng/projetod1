-- ==============================================================================
-- ETAPA W1 COMPLEMENTO: AVISO IMEDIATO AO ALUNO SOBRE NOVA AULA AGENDADA
-- Migração: 20261203100000_w1_whatsapp_aviso_aluno_nova_aula.sql
-- ==============================================================================

-- 1. Amplia CHECK constraint de categorias em whatsapp_automacoes_config
ALTER TABLE public.whatsapp_automacoes_config
  DROP CONSTRAINT IF EXISTS whatsapp_automacoes_config_categoria_check;

ALTER TABLE public.whatsapp_automacoes_config
  ADD CONSTRAINT whatsapp_automacoes_config_categoria_check CHECK (
    categoria IN (
      'lembrete_professor_zoom',
      'lembrete_aluno_aula',
      'aviso_professor_nova_aula',
      'aviso_aluno_nova_aula',
      'aviso_novo_material',
      'aniversario_aluno',
      'marco_mensal_aluno'
    )
  );

-- 2. Registra regra padrão para aviso imediato ao aluno quando nova aula é agendada/alterada
INSERT INTO public.whatsapp_automacoes_config (
  categoria,
  nome_exibicao,
  descricao,
  ativo,
  antecedencia_minutos,
  horario_envio_local,
  template_mensagem
)
VALUES (
  'aviso_aluno_nova_aula',
  'Aviso ao aluno (nova aula agendada)',
  'Notifica imediatamente os alunos elegíveis da turma quando uma nova aula é agendada ou alterada.',
  true,
  0,
  NULL,
  'Olá, {{aluno_nome}}! {{acao_aula}} para sua turma "{{turma_nome}}": "{{aula_titulo}}" em {{data}} às {{horario}} com Prof. {{professor_nome}}. {{bloco_zoom}} Para parar de receber avisos, responda PARAR.'
)
ON CONFLICT (categoria) DO NOTHING;

-- 3. Remove eventual registro residual simulado em ambiente compartilhado
DELETE FROM public.whatsapp_mensagens_fila
WHERE provider_message_id LIKE 'mock_id_%';
