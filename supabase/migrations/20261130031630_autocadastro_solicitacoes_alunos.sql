-- ==============================================================================
-- ETAPA A1: AUTOCADASTRO DO ALUNO COM APROVAÇÃO INTERNA
-- Migração: 20261130031630_autocadastro_solicitacoes_alunos.sql
-- ==============================================================================

-- 1. TIPO ENUM PARA STATUS DA SOLICITAÇÃO DE CADASTRO
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_solicitacao_cadastro') THEN
    CREATE TYPE public.status_solicitacao_cadastro AS ENUM (
      'pendente',
      'aprovado',
      'rejeitado',
      'cancelado'
    );
  END IF;
END $$;

-- 2. TABELA DE SOLICITAÇÕES DE CADASTRO DE ALUNOS
CREATE TABLE IF NOT EXISTS public.solicitacoes_cadastro_alunos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email_normalizado TEXT NOT NULL,
  nome_completo TEXT NOT NULL,
  telefone_e164 TEXT NOT NULL,
  data_nascimento DATE NULL,
  objetivo_ingles TEXT NOT NULL,
  nivel_declarado TEXT NULL,
  aceitou_termos BOOLEAN NOT NULL DEFAULT true,
  aceitou_whatsapp BOOLEAN NOT NULL DEFAULT false,
  versao_termos TEXT NOT NULL DEFAULT 'v1.0',
  status public.status_solicitacao_cadastro NOT NULL DEFAULT 'pendente'::public.status_solicitacao_cadastro,
  motivo_rejeicao TEXT NULL,
  analisado_por UUID REFERENCES public.perfis(id) NULL,
  analisado_em TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. ÍNDICES DE PERFORMANCE E INTEGRIDADE
CREATE INDEX IF NOT EXISTS idx_solicitacoes_status ON public.solicitacoes_cadastro_alunos(status);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_email ON public.solicitacoes_cadastro_alunos(email_normalizado);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_auth_user ON public.solicitacoes_cadastro_alunos(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_solicitacoes_created_at ON public.solicitacoes_cadastro_alunos(created_at DESC);

-- 4. TRIGGER PARA ATUALIZAÇÃO AUTOMÁTICA DE UPDATED_AT
DROP TRIGGER IF EXISTS trg_solicitacoes_cadastro_updated_at ON public.solicitacoes_cadastro_alunos;
CREATE TRIGGER trg_solicitacoes_cadastro_updated_at
  BEFORE UPDATE ON public.solicitacoes_cadastro_alunos
  FOR EACH ROW
  EXECUTE FUNCTION public.set_current_timestamp_updated_at();

-- 5. POLÍTICAS DE SEGURANÇA ROW LEVEL SECURITY (RLS)
ALTER TABLE public.solicitacoes_cadastro_alunos ENABLE ROW LEVEL SECURITY;

-- 5.1. Administradores Ativos: Acesso irrestrito a leitura e gestão
DROP POLICY IF EXISTS admin_all_solicitacoes ON public.solicitacoes_cadastro_alunos;
CREATE POLICY admin_all_solicitacoes ON public.solicitacoes_cadastro_alunos
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5.2. Aluno Solicitante: Consulta estritamente à sua própria solicitação
DROP POLICY IF EXISTS aluno_select_own_solicitacao ON public.solicitacoes_cadastro_alunos;
CREATE POLICY aluno_select_own_solicitacao ON public.solicitacoes_cadastro_alunos
  FOR SELECT
  TO authenticated
  USING (auth_user_id = auth.uid());

-- 5.3. Service Role: Acesso total para operações de infraestrutura e onboarding
DROP POLICY IF EXISTS service_role_all_solicitacoes ON public.solicitacoes_cadastro_alunos;
CREATE POLICY service_role_all_solicitacoes ON public.solicitacoes_cadastro_alunos
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 6. RPC TRANSACIONAL: APROVAÇÃO SEGURA DE SOLICITAÇÃO DE CADASTRO
CREATE OR REPLACE FUNCTION public.aprovar_solicitacao_cadastro(
  p_solicitacao_id UUID,
  p_analisado_por UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sol public.solicitacoes_cadastro_alunos%ROWTYPE;
  v_admin_id UUID;
  v_aluno_id UUID;
  v_aluno_existente_id UUID;
BEGIN
  -- 6.1. Validação de autorização administrativa
  IF NOT public.is_admin() AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores ativos podem aprovar solicitações de cadastro.';
  END IF;

  v_admin_id := COALESCE(p_analisado_por, auth.uid());

  -- 6.2. Bloqueio pessimista contra concorrência (FOR UPDATE)
  SELECT * INTO v_sol
  FROM public.solicitacoes_cadastro_alunos
  WHERE id = p_solicitacao_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação de cadastro não encontrada (ID: %).', p_solicitacao_id;
  END IF;

  IF v_sol.status <> 'pendente'::public.status_solicitacao_cadastro THEN
    RAISE EXCEPTION 'A solicitação não está mais pendente. Status atual: %.', v_sol.status;
  END IF;

  -- 6.3. Confirma se o e-mail já pertence a outro aluno em public.alunos
  SELECT id INTO v_aluno_existente_id
  FROM public.alunos
  WHERE lower(trim(email)) = v_sol.email_normalizado;

  IF v_aluno_existente_id IS NOT NULL THEN
    v_aluno_id := v_aluno_existente_id;
    -- Vincula o perfil_id existente caso esteja desvinculado
    UPDATE public.alunos
    SET
      perfil_id = v_sol.auth_user_id,
      nome_completo = v_sol.nome_completo,
      telefone = COALESCE(telefone, v_sol.telefone_e164),
      status = 'ativo',
      updated_at = timezone('utc'::text, now())
    WHERE id = v_aluno_id;
  ELSE
    -- 6.4. Cria novo registro operacional em public.alunos
    v_aluno_id := gen_random_uuid();
    INSERT INTO public.alunos (
      id,
      perfil_id,
      nome_completo,
      email,
      telefone,
      objetivo,
      nivel_operacional,
      status,
      data_nascimento
    ) VALUES (
      v_aluno_id,
      v_sol.auth_user_id,
      v_sol.nome_completo,
      v_sol.email_normalizado,
      v_sol.telefone_e164,
      v_sol.objetivo_ingles,
      COALESCE(v_sol.nivel_declarado, 'nao_avaliado'),
      'ativo',
      v_sol.data_nascimento
    );
  END IF;

  -- 6.5. Atualiza o perfil do usuário para role = aluno e status = ativo
  UPDATE public.perfis
  SET
    role = 'aluno'::public.user_role,
    status = 'ativo'::public.profile_status,
    aluno_id = v_aluno_id,
    nome_completo = v_sol.nome_completo,
    telefone = COALESCE(telefone, v_sol.telefone_e164),
    updated_at = timezone('utc'::text, now())
  WHERE id = v_sol.auth_user_id;

  -- 6.6. Atualiza o status da solicitação para aprovado
  UPDATE public.solicitacoes_cadastro_alunos
  SET
    status = 'aprovado'::public.status_solicitacao_cadastro,
    analisado_por = v_admin_id,
    analisado_em = timezone('utc'::text, now()),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_solicitacao_id;

  -- 6.7. Gravação de log de auditoria
  BEGIN
    INSERT INTO public.auditoria_logs (
      ator_id,
      ator_role,
      acao,
      tabela_afetada,
      registro_id,
      dados_novos
    ) VALUES (
      v_admin_id,
      'admin',
      'APROVAR_AUTOCADASTRO_ALUNO',
      'solicitacoes_cadastro_alunos',
      p_solicitacao_id,
      jsonb_build_object(
        'aluno_id', v_aluno_id,
        'email', v_sol.email_normalizado,
        'nome', v_sol.nome_completo,
        'status_anterior', 'pendente',
        'status_novo', 'aprovado'
      )
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN jsonb_build_object(
    'sucesso', true,
    'mensagem', 'Solicitação aprovada com sucesso.',
    'aluno_id', v_aluno_id,
    'solicitacao_id', p_solicitacao_id
  );
END;
$$;

-- 7. RPC TRANSACIONAL: REJEIÇÃO DE SOLICITAÇÃO COM JUSTIFICATIVA OBRIGATÓRIA
CREATE OR REPLACE FUNCTION public.rejeitar_solicitacao_cadastro(
  p_solicitacao_id UUID,
  p_motivo TEXT,
  p_analisado_por UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sol public.solicitacoes_cadastro_alunos%ROWTYPE;
  v_admin_id UUID;
  v_motivo_limpo TEXT;
BEGIN
  -- 7.1. Validação de autorização administrativa
  IF NOT public.is_admin() AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores ativos podem rejeitar solicitações de cadastro.';
  END IF;

  v_motivo_limpo := NULLIF(trim(p_motivo), '');
  IF v_motivo_limpo IS NULL THEN
    RAISE EXCEPTION 'Justificativa interna de rejeição é obrigatória.';
  END IF;

  v_admin_id := COALESCE(p_analisado_por, auth.uid());

  -- 7.2. Bloqueio pessimista contra concorrência
  SELECT * INTO v_sol
  FROM public.solicitacoes_cadastro_alunos
  WHERE id = p_solicitacao_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação de cadastro não encontrada (ID: %).', p_solicitacao_id;
  END IF;

  IF v_sol.status <> 'pendente'::public.status_solicitacao_cadastro THEN
    RAISE EXCEPTION 'A solicitação não pode ser rejeitada porque não está pendente (Status: %).', v_sol.status;
  END IF;

  -- 7.3. Atualiza a solicitação para rejeitado
  UPDATE public.solicitacoes_cadastro_alunos
  SET
    status = 'rejeitado'::public.status_solicitacao_cadastro,
    motivo_rejeicao = v_motivo_limpo,
    analisado_por = v_admin_id,
    analisado_em = timezone('utc'::text, now()),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_solicitacao_id;

  -- 7.4. Mantém o perfil do usuário como inativo
  UPDATE public.perfis
  SET
    status = 'inativo'::public.profile_status,
    updated_at = timezone('utc'::text, now())
  WHERE id = v_sol.auth_user_id;

  -- 7.5. Gravação de log de auditoria
  BEGIN
    INSERT INTO public.auditoria_logs (
      ator_id,
      ator_role,
      acao,
      tabela_afetada,
      registro_id,
      dados_novos
    ) VALUES (
      v_admin_id,
      'admin',
      'REJEITAR_AUTOCADASTRO_ALUNO',
      'solicitacoes_cadastro_alunos',
      p_solicitacao_id,
      jsonb_build_object(
        'email', v_sol.email_normalizado,
        'motivo', v_motivo_limpo,
        'status_anterior', 'pendente',
        'status_novo', 'rejeitado'
      )
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN jsonb_build_object(
    'sucesso', true,
    'mensagem', 'Solicitação rejeitada com sucesso.',
    'solicitacao_id', p_solicitacao_id
  );
END;
$$;

-- 8. RPC TRANSACIONAL: RECONSIDERAR REJEIÇÃO (RETORNA PARA PENDENTE)
CREATE OR REPLACE FUNCTION public.reconsiderar_solicitacao_cadastro(
  p_solicitacao_id UUID,
  p_analisado_por UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sol public.solicitacoes_cadastro_alunos%ROWTYPE;
  v_admin_id UUID;
BEGIN
  IF NOT public.is_admin() AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores ativos podem reconsiderar solicitações.';
  END IF;

  v_admin_id := COALESCE(p_analisado_por, auth.uid());

  SELECT * INTO v_sol
  FROM public.solicitacoes_cadastro_alunos
  WHERE id = p_solicitacao_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação de cadastro não encontrada.';
  END IF;

  IF v_sol.status <> 'rejeitado'::public.status_solicitacao_cadastro THEN
    RAISE EXCEPTION 'Apenas solicitações rejeitadas podem ser reconsideradas.';
  END IF;

  UPDATE public.solicitacoes_cadastro_alunos
  SET
    status = 'pendente'::public.status_solicitacao_cadastro,
    motivo_rejeicao = NULL,
    analisado_por = v_admin_id,
    analisado_em = timezone('utc'::text, now()),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_solicitacao_id;

  RETURN jsonb_build_object(
    'sucesso', true,
    'mensagem', 'Solicitação retornada ao status pendente para reanálise.',
    'solicitacao_id', p_solicitacao_id
  );
END;
$$;

-- 9. PERMISSÕES DE EXECUÇÃO DAS RPCS
REVOKE ALL ON FUNCTION public.aprovar_solicitacao_cadastro(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aprovar_solicitacao_cadastro(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rejeitar_solicitacao_cadastro(UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rejeitar_solicitacao_cadastro(UUID, TEXT, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.reconsiderar_solicitacao_cadastro(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reconsiderar_solicitacao_cadastro(UUID, UUID) TO authenticated, service_role;
