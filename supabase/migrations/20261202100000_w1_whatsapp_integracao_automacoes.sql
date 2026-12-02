-- ==============================================================================
-- ETAPA W1: INTEGRAÇÃO WHATSAPP (WHATSAPI 2.0 + UAZAPI) E AUTOMAÇÕES JUNO ACADEMY
-- Migração: 20261202100000_w1_whatsapp_integracao_automacoes.sql
-- ==============================================================================

-- 1. ESTENDER ENTIDADES EXISTENTES (CONCENTIMENTO E IDENTIFICADORES DE AULA)

-- 1.1. Consentimento e Opt-Out de WhatsApp diretamente em public.alunos
ALTER TABLE public.alunos
  ADD COLUMN IF NOT EXISTS aceitou_whatsapp BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_consentimento_em TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_out BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_out_em TIMESTAMPTZ NULL;

-- Backfill seguro de solicitações aprovadas que já haviam aceitado WhatsApp no cadastro
UPDATE public.alunos a
SET
  aceitou_whatsapp = true,
  whatsapp_consentimento_em = COALESCE(a.whatsapp_consentimento_em, s.analisado_em, s.created_at)
FROM public.solicitacoes_cadastro_alunos s
WHERE s.status = 'aprovado'
  AND s.aceitou_whatsapp = true
  AND (
    (a.perfil_id IS NOT NULL AND a.perfil_id = s.auth_user_id)
    OR lower(trim(a.email)) = s.email_normalizado
  )
  AND a.aceitou_whatsapp = false;

-- Trigger para sincronizar aceitou_whatsapp na aprovação futura de solicitações
CREATE OR REPLACE FUNCTION public.sync_whatsapp_consentimento_on_aprovacao()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'aprovado'::public.status_solicitacao_cadastro
     AND COALESCE(NEW.aceitou_whatsapp, false) = true THEN
    UPDATE public.alunos
    SET
      aceitou_whatsapp = true,
      whatsapp_consentimento_em = COALESCE(whatsapp_consentimento_em, NEW.analisado_em, timezone('utc'::text, now()))
    WHERE (perfil_id IS NOT NULL AND perfil_id = NEW.auth_user_id)
       OR lower(trim(email)) = NEW.email_normalizado;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_whatsapp_consentimento_aprovacao ON public.solicitacoes_cadastro_alunos;
CREATE TRIGGER trg_sync_whatsapp_consentimento_aprovacao
  AFTER INSERT OR UPDATE OF status ON public.solicitacoes_cadastro_alunos
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_whatsapp_consentimento_on_aprovacao();

-- 1.2. Flag de Opt-Out opcional em public.professores
ALTER TABLE public.professores
  ADD COLUMN IF NOT EXISTS whatsapp_opt_out BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_out_em TIMESTAMPTZ NULL;

-- 1.3. Código curto e único da aula para resposta Zoom via WhatsApp (LINK <CODIGO> https://...)
ALTER TABLE public.aulas
  ADD COLUMN IF NOT EXISTS codigo_whatsapp TEXT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_aulas_codigo_whatsapp_unique
  ON public.aulas (upper(trim(codigo_whatsapp)))
  WHERE codigo_whatsapp IS NOT NULL;

CREATE OR REPLACE FUNCTION public.gerar_codigo_aula_whatsapp()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_alphabet TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code TEXT;
  v_i INT;
  v_attempt INT := 0;
BEGIN
  LOOP
    v_attempt := v_attempt + 1;
    v_code := '';
    FOR v_i IN 1..6 LOOP
      v_code := v_code || substr(v_alphabet, floor(random() * length(v_alphabet) + 1)::int, 1);
    END LOOP;

    IF NOT EXISTS (SELECT 1 FROM public.aulas WHERE upper(trim(codigo_whatsapp)) = v_code) THEN
      RETURN v_code;
    END IF;

    IF v_attempt > 25 THEN
      v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      RETURN v_code;
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_aula_codigo_whatsapp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.codigo_whatsapp IS NULL OR length(trim(NEW.codigo_whatsapp)) = 0 THEN
    NEW.codigo_whatsapp := public.gerar_codigo_aula_whatsapp();
  ELSE
    NEW.codigo_whatsapp := upper(trim(NEW.codigo_whatsapp));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_aulas_set_codigo_whatsapp ON public.aulas;
CREATE TRIGGER trg_aulas_set_codigo_whatsapp
  BEFORE INSERT ON public.aulas
  FOR EACH ROW
  EXECUTE FUNCTION public.set_aula_codigo_whatsapp();

-- Backfill seguro apenas em aulas agendadas futuras sem código (respeitando imutabilidade de aulas antigas/canceladas)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT id FROM public.aulas
    WHERE codigo_whatsapp IS NULL AND status = 'agendada'
  LOOP
    UPDATE public.aulas
    SET codigo_whatsapp = public.gerar_codigo_aula_whatsapp()
    WHERE id = r.id;
  END LOOP;
END $$;

-- 2. INSTÂNCIAS WHATSAPP (SIGILO ABSOLUTO DO TOKEN CRIPTOGRAFADO)

CREATE TABLE IF NOT EXISTS public.whatsapp_instancias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'whatsapi_uazapi',
  instance_name TEXT NOT NULL,
  server_url TEXT NOT NULL,
  token_encrypted TEXT NOT NULL,
  webhook_secret_hash TEXT NOT NULL,
  webhook_secret_encrypted TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disconnected' CHECK (status IN ('disconnected', 'connecting', 'connected', 'hibernated')),
  connected_number TEXT NULL,
  profile_name TEXT NULL,
  is_business BOOLEAN NULL,
  last_disconnect_reason TEXT NULL,
  last_status_check_at TIMESTAMPTZ NULL,
  webhook_enabled BOOLEAN NOT NULL DEFAULT false,
  webhook_events TEXT[] NOT NULL DEFAULT ARRAY['messages', 'connection']::TEXT[],
  webhook_health_json JSONB NULL,
  ativa BOOLEAN NOT NULL DEFAULT true,
  criado_por UUID REFERENCES public.perfis(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_instancias_ativa ON public.whatsapp_instancias(ativa, created_at DESC);

DROP TRIGGER IF EXISTS trg_whatsapp_instancias_updated_at ON public.whatsapp_instancias;
CREATE TRIGGER trg_whatsapp_instancias_updated_at
  BEFORE UPDATE ON public.whatsapp_instancias
  FOR EACH ROW EXECUTE FUNCTION public.set_current_timestamp_updated_at();

-- RLS: SOMENTE service_role acessa whatsapp_instancias (impede exposição de token_encrypted/webhook_secret via API direta)
ALTER TABLE public.whatsapp_instancias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_instancias FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS service_role_all_whatsapp_instancias ON public.whatsapp_instancias;
CREATE POLICY service_role_all_whatsapp_instancias ON public.whatsapp_instancias
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 3. CONFIGURAÇÕES GLOBAIS E REGRAS POR CATEGORIA DE AUTOMAÇÃO

CREATE TABLE IF NOT EXISTS public.whatsapp_configuracoes_globais (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  integracao_ativa BOOLEAN NOT NULL DEFAULT false,
  max_envios_por_segundo INT NOT NULL DEFAULT 5 CHECK (max_envios_por_segundo BETWEEN 1 AND 10),
  atualizado_por UUID REFERENCES public.perfis(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

INSERT INTO public.whatsapp_configuracoes_globais (id, integracao_ativa, max_envios_por_segundo)
VALUES (1, false, 5)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.whatsapp_configuracoes_globais ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_configuracoes_globais FROM PUBLIC, anon;

DROP POLICY IF EXISTS admin_select_whatsapp_global ON public.whatsapp_configuracoes_globais;
CREATE POLICY admin_select_whatsapp_global ON public.whatsapp_configuracoes_globais
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS service_role_all_whatsapp_global ON public.whatsapp_configuracoes_globais;
CREATE POLICY service_role_all_whatsapp_global ON public.whatsapp_configuracoes_globais
  FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS public.whatsapp_automacoes_config (
  categoria TEXT PRIMARY KEY CHECK (
    categoria IN (
      'lembrete_professor_zoom',
      'lembrete_aluno_aula',
      'aviso_professor_nova_aula',
      'aviso_novo_material',
      'aniversario_aluno',
      'marco_mensal_aluno'
    )
  ),
  nome_exibicao TEXT NOT NULL,
  descricao TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  antecedencia_minutos INT NOT NULL DEFAULT 0 CHECK (antecedencia_minutos >= 0 AND antecedencia_minutos <= 1440),
  horario_envio_local TEXT NULL, -- Ex: '09:00' em America/Sao_Paulo para aniversários/marcos
  template_mensagem TEXT NOT NULL,
  atualizado_por UUID REFERENCES public.perfis(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

DROP TRIGGER IF EXISTS trg_whatsapp_automacoes_config_updated_at ON public.whatsapp_automacoes_config;
CREATE TRIGGER trg_whatsapp_automacoes_config_updated_at
  BEFORE UPDATE ON public.whatsapp_automacoes_config
  FOR EACH ROW EXECUTE FUNCTION public.set_current_timestamp_updated_at();

ALTER TABLE public.whatsapp_automacoes_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_automacoes_config FROM PUBLIC, anon;

DROP POLICY IF EXISTS admin_select_whatsapp_auto_cfg ON public.whatsapp_automacoes_config;
CREATE POLICY admin_select_whatsapp_auto_cfg ON public.whatsapp_automacoes_config
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS service_role_all_whatsapp_auto_cfg ON public.whatsapp_automacoes_config;
CREATE POLICY service_role_all_whatsapp_auto_cfg ON public.whatsapp_automacoes_config
  FOR ALL TO service_role USING (true) WITH CHECK (true);

INSERT INTO public.whatsapp_automacoes_config (categoria, nome_exibicao, descricao, ativo, antecedencia_minutos, horario_envio_local, template_mensagem)
VALUES
  (
    'lembrete_professor_zoom',
    'Lembrete ao professor (link Zoom)',
    'Envia lembrete 30 minutos antes da aula caso o link Zoom ainda não esteja cadastrado.',
    true,
    30,
    NULL,
    'Olá, Prof. {{professor_nome}}! Sua aula "{{aula_titulo}}" ({{turma_nome}}) começa às {{horario}} ({{data}}). O link do Zoom ainda não foi cadastrado. Responda com: LINK {{codigo_aula}} https://us02web.zoom.us/j/...'
  ),
  (
    'lembrete_aluno_aula',
    'Lembrete de aula aos alunos',
    'Envia lembrete antes da aula para alunos com consentimento e matrícula ativa.',
    true,
    60,
    NULL,
    'Olá, {{aluno_nome}}! Lembrando que sua aula "{{aula_titulo}}" com Prof. {{professor_nome}} acontece hoje ({{data}}) às {{horario}}. {{bloco_zoom}} Para parar de receber avisos, responda PARAR.'
  ),
  (
    'aviso_professor_nova_aula',
    'Aviso ao professor (nova aula / alteração)',
    'Notifica o professor quando uma nova aula ou alteração relevante de horário é registrada.',
    true,
    0,
    NULL,
    'Olá, Prof. {{professor_nome}}! {{acao_aula}}: "{{aula_titulo}}" ({{turma_nome}}) em {{data}} às {{horario}}. Consulte os detalhes no portal: {{link_portal}}'
  ),
  (
    'aviso_novo_material',
    'Aviso de novos materiais',
    'Notifica destinatários autorizados e consentidos quando um novo material é publicado.',
    true,
    0,
    NULL,
    'Olá, {{aluno_nome}}! Novo material disponível na Juno Academy: "{{material_titulo}}". Acesse com segurança pela plataforma: {{link_portal}} Para parar de receber avisos, responda PARAR.'
  ),
  (
    'aniversario_aluno',
    'Aniversários de alunos',
    'Mensagem institucional automática no dia do aniversário do aluno (fuso America/Sao_Paulo).',
    true,
    0,
    '09:00',
    'Feliz aniversário, {{aluno_nome}}! A equipe da Juno Academy deseja um novo ciclo cheio de conquistas e avanços na sua jornada. Para parar de receber avisos, responda PARAR.'
  ),
  (
    'marco_mensal_aluno',
    'Marcos mensais de curso',
    'Parabeniza o aluno a cada mês completo desde o início na matrícula/curso.',
    true,
    0,
    '10:00',
    'Parabéns, {{aluno_nome}}! Você completou {{meses_curso}} mês(es) de jornada na Juno Academy ({{turma_nome}}). Continue firme nos estudos! Para parar de receber avisos, responda PARAR.'
  )
ON CONFLICT (categoria) DO NOTHING;

-- 4. FILA CONFIAVEL (OUTBOX) E HISTÓRICO DE MENSAGENS

CREATE TABLE IF NOT EXISTS public.whatsapp_mensagens_fila (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  categoria TEXT NOT NULL,
  destinatario_tipo TEXT NOT NULL CHECK (destinatario_tipo IN ('aluno', 'professor', 'coordenacao', 'teste')),
  destinatario_id UUID NULL,
  destinatario_nome TEXT NULL,
  telefone_e164 TEXT NOT NULL,
  entidade_origem TEXT NULL,
  entidade_origem_id TEXT NULL,
  mensagem TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pending' CHECK (estado IN ('pending', 'processing', 'sent', 'failed', 'cancelled')),
  tentativas INT NOT NULL DEFAULT 0,
  max_tentativas INT NOT NULL DEFAULT 3,
  agendado_para TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  proximo_retry_em TIMESTAMPTZ NULL,
  locked_at TIMESTAMPTZ NULL,
  processado_em TIMESTAMPTZ NULL,
  enviado_em TIMESTAMPTZ NULL,
  provider_message_id TEXT NULL,
  erro_sanitizado TEXT NULL,
  falha_permanente BOOLEAN NOT NULL DEFAULT false,
  metadados_seguros JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wpp_fila_estado_agendado ON public.whatsapp_mensagens_fila(estado, agendado_para);
CREATE INDEX IF NOT EXISTS idx_wpp_fila_entidade ON public.whatsapp_mensagens_fila(entidade_origem, entidade_origem_id);
CREATE INDEX IF NOT EXISTS idx_wpp_fila_created ON public.whatsapp_mensagens_fila(created_at DESC);

DROP TRIGGER IF EXISTS trg_whatsapp_mensagens_fila_updated_at ON public.whatsapp_mensagens_fila;
CREATE TRIGGER trg_whatsapp_mensagens_fila_updated_at
  BEFORE UPDATE ON public.whatsapp_mensagens_fila
  FOR EACH ROW EXECUTE FUNCTION public.set_current_timestamp_updated_at();

ALTER TABLE public.whatsapp_mensagens_fila ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_mensagens_fila FROM PUBLIC, anon;

DROP POLICY IF EXISTS admin_select_whatsapp_fila ON public.whatsapp_mensagens_fila;
CREATE POLICY admin_select_whatsapp_fila ON public.whatsapp_mensagens_fila
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS service_role_all_whatsapp_fila ON public.whatsapp_mensagens_fila;
CREATE POLICY service_role_all_whatsapp_fila ON public.whatsapp_mensagens_fila
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 5. CAIXA DE ENTRADA DE WEBHOOKS (DEDUPLICAÇÃO E RASTREIO)

CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_eventos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  instancia_id UUID NULL REFERENCES public.whatsapp_instancias(id) ON DELETE SET NULL,
  remetente_e164 TEXT NULL,
  message_id_externo TEXT NULL,
  from_me BOOLEAN NOT NULL DEFAULT false,
  was_sent_by_api BOOLEAN NOT NULL DEFAULT false,
  resumo_comando TEXT NULL,
  status_processamento TEXT NOT NULL DEFAULT 'queued' CHECK (status_processamento IN ('queued', 'processed', 'ignored', 'failed')),
  motivo_resultado TEXT NULL,
  recebido_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  processado_em TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_wpp_webhook_recebido ON public.whatsapp_webhook_eventos(recebido_em DESC);
CREATE INDEX IF NOT EXISTS idx_wpp_webhook_status ON public.whatsapp_webhook_eventos(status_processamento);

ALTER TABLE public.whatsapp_webhook_eventos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_webhook_eventos FROM PUBLIC, anon;

DROP POLICY IF EXISTS admin_select_whatsapp_webhook ON public.whatsapp_webhook_eventos;
CREATE POLICY admin_select_whatsapp_webhook ON public.whatsapp_webhook_eventos
  FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS service_role_all_whatsapp_webhook ON public.whatsapp_webhook_eventos;
CREATE POLICY service_role_all_whatsapp_webhook ON public.whatsapp_webhook_eventos
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 6. RPCS ATÔMICAS PARA CONCORRÊNCIA E ATUALIZAÇÃO SEGURA DO LINK ZOOM

CREATE OR REPLACE FUNCTION public.reivindicar_lote_whatsapp_fila(
  p_limit INT DEFAULT 10,
  p_now TIMESTAMPTZ DEFAULT timezone('utc'::text, now())
)
RETURNS SETOF public.whatsapp_mensagens_fila
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: operação restrita ao service_role.';
  END IF;

  RETURN QUERY
  WITH candidatos AS (
    SELECT f.id
    FROM public.whatsapp_mensagens_fila f
    WHERE (
      (f.estado = 'pending' AND f.agendado_para <= p_now AND (f.proximo_retry_em IS NULL OR f.proximo_retry_em <= p_now))
      OR (f.estado = 'processing' AND f.locked_at IS NOT NULL AND f.locked_at < (p_now - INTERVAL '5 minutes'))
    )
    ORDER BY f.agendado_para ASC, f.created_at ASC
    LIMIT GREATEST(1, LEAST(p_limit, 50))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.whatsapp_mensagens_fila f
  SET
    estado = 'processing',
    locked_at = p_now,
    updated_at = p_now
  FROM candidatos c
  WHERE f.id = c.id
  RETURNING f.*;
END;
$$;

REVOKE ALL ON FUNCTION public.reivindicar_lote_whatsapp_fila(INT, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reivindicar_lote_whatsapp_fila(INT, TIMESTAMPTZ) TO service_role;

CREATE OR REPLACE FUNCTION public.salvar_link_zoom_via_whatsapp(
  p_aula_id UUID,
  p_professor_id UUID,
  p_meeting_url TEXT,
  p_origem_evento_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_aula public.aulas%ROWTYPE;
  v_turma public.turmas%ROWTYPE;
  v_url TEXT;
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: operação restrita ao service_role.';
  END IF;

  v_url := trim(COALESCE(p_meeting_url, ''));
  IF v_url !~* '^https://([a-z0-9-]+\.)*zoom\.us(/.*)?$' THEN
    RETURN jsonb_build_object('updated', false, 'reason', 'url_zoom_invalida');
  END IF;

  SELECT * INTO v_aula FROM public.aulas WHERE id = p_aula_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('updated', false, 'reason', 'aula_nao_encontrada');
  END IF;

  IF v_aula.status <> 'agendada' OR v_aula.fim_em <= timezone('utc'::text, now()) THEN
    RETURN jsonb_build_object('updated', false, 'reason', 'aula_cancelada_concluida_ou_passada');
  END IF;

  SELECT * INTO v_turma FROM public.turmas WHERE id = v_aula.turma_id;
  IF v_aula.professor_id <> p_professor_id
     AND v_turma.professor_id <> p_professor_id
     AND NOT (v_turma.professores_ids IS NOT NULL AND p_professor_id = ANY(v_turma.professores_ids)) THEN
    RETURN jsonb_build_object('updated', false, 'reason', 'professor_nao_vinculado');
  END IF;

  UPDATE public.aulas
  SET
    meeting_url = v_url,
    updated_at = timezone('utc'::text, now())
  WHERE id = p_aula_id;

  INSERT INTO public.auditoria_logs (
    ator_id,
    ator_role,
    acao,
    entidade,
    identificador_entidade,
    valores_anteriores,
    valores_posteriores,
    metadados
  ) VALUES (
    NULL,
    'professor_whatsapp',
    'UPDATE_ZOOM_LINK_WHATSAPP',
    'aulas',
    p_aula_id::text,
    jsonb_build_object('meeting_url', v_aula.meeting_url),
    jsonb_build_object('meeting_url', v_url),
    jsonb_build_object(
      'professor_id', p_professor_id,
      'origem_evento_id', p_origem_evento_id
    )
  );

  RETURN jsonb_build_object(
    'updated', true,
    'aula_id', p_aula_id,
    'turma_id', v_aula.turma_id,
    'had_previous_link', (v_aula.meeting_url IS NOT NULL AND length(trim(v_aula.meeting_url)) > 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.salvar_link_zoom_via_whatsapp(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_link_zoom_via_whatsapp(UUID, UUID, TEXT, TEXT) TO service_role;
