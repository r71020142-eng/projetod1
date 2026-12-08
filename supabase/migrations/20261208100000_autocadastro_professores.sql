-- ==============================================================================
-- AUTOCADASTRO DE PROFESSORES COM APROVAÇÃO ADMINISTRATIVA
-- Data: 2026-12-08
-- ==============================================================================

-- 1. Coluna aditiva data_nascimento na tabela public.professores (opcional para legados)
ALTER TABLE public.professores
  ADD COLUMN IF NOT EXISTS data_nascimento DATE NULL;

-- 2. Tabela de solicitações de autocadastro de professores
CREATE TABLE IF NOT EXISTS public.solicitacoes_cadastro_professores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email_normalizado TEXT NOT NULL,
  nome_completo TEXT NOT NULL,
  telefone_e164 TEXT NOT NULL,
  data_nascimento DATE NOT NULL,
  biografia_curta TEXT NOT NULL DEFAULT '',
  idiomas_falados TEXT[] NOT NULL DEFAULT '{}',
  aceitou_termos BOOLEAN NOT NULL DEFAULT true,
  versao_termos TEXT NOT NULL DEFAULT 'v1.0',
  status public.status_solicitacao_cadastro NOT NULL DEFAULT 'pendente'::public.status_solicitacao_cadastro,
  motivo_rejeicao TEXT NULL,
  analisado_por UUID REFERENCES public.perfis(id) NULL,
  analisado_em TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_sol_prof_status ON public.solicitacoes_cadastro_professores(status);
CREATE INDEX IF NOT EXISTS idx_sol_prof_email ON public.solicitacoes_cadastro_professores(email_normalizado);
CREATE INDEX IF NOT EXISTS idx_sol_prof_auth_user ON public.solicitacoes_cadastro_professores(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_sol_prof_created_at ON public.solicitacoes_cadastro_professores(created_at DESC);

DROP TRIGGER IF EXISTS trg_sol_prof_updated_at ON public.solicitacoes_cadastro_professores;
CREATE TRIGGER trg_sol_prof_updated_at
  BEFORE UPDATE ON public.solicitacoes_cadastro_professores
  FOR EACH ROW
  EXECUTE FUNCTION public.set_current_timestamp_updated_at();

-- 3. RLS estrito
ALTER TABLE public.solicitacoes_cadastro_professores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_all_solicitacoes_prof ON public.solicitacoes_cadastro_professores;
CREATE POLICY admin_all_solicitacoes_prof ON public.solicitacoes_cadastro_professores
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS professor_select_own_solicitacao ON public.solicitacoes_cadastro_professores;
CREATE POLICY professor_select_own_solicitacao ON public.solicitacoes_cadastro_professores
  FOR SELECT
  TO authenticated
  USING (auth_user_id = auth.uid());

DROP POLICY IF EXISTS service_role_all_solicitacoes_prof ON public.solicitacoes_cadastro_professores;
CREATE POLICY service_role_all_solicitacoes_prof ON public.solicitacoes_cadastro_professores
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.solicitacoes_cadastro_professores TO authenticated, service_role;

-- 4. RPC TRANSACIONAL: APROVAR SOLICITAÇÃO DE PROFESSOR
CREATE OR REPLACE FUNCTION public.aprovar_solicitacao_professor(
  p_solicitacao_id UUID,
  p_analisado_por UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sol public.solicitacoes_cadastro_professores%ROWTYPE;
  v_admin_id UUID;
  v_prof_id UUID;
  v_prof_existente_id UUID;
BEGIN
  IF NOT public.is_admin() AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores ativos podem aprovar solicitações de professores.';
  END IF;

  v_admin_id := COALESCE(p_analisado_por, auth.uid());

  SELECT * INTO v_sol
  FROM public.solicitacoes_cadastro_professores
  WHERE id = p_solicitacao_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação de cadastro de professor não encontrada (ID: %).', p_solicitacao_id;
  END IF;

  IF v_sol.status <> 'pendente'::public.status_solicitacao_cadastro THEN
    RAISE EXCEPTION 'A solicitação não está mais pendente. Status atual: %.', v_sol.status;
  END IF;

  SELECT id INTO v_prof_existente_id
  FROM public.professores
  WHERE lower(trim(email)) = v_sol.email_normalizado;

  IF v_prof_existente_id IS NOT NULL THEN
    v_prof_id := v_prof_existente_id;
    UPDATE public.professores
    SET
      perfil_id = v_sol.auth_user_id,
      nome_completo = v_sol.nome_completo,
      telefone = COALESCE(NULLIF(trim(telefone), ''), v_sol.telefone_e164),
      data_nascimento = COALESCE(v_sol.data_nascimento, data_nascimento),
      biografia_pedagogica = COALESCE(NULLIF(trim(v_sol.biografia_curta), ''), biografia_pedagogica),
      idiomas_falados = CASE
        WHEN cardinality(v_sol.idiomas_falados) > 0 THEN v_sol.idiomas_falados
        ELSE idiomas_falados
      END,
      status = 'ativo',
      updated_at = timezone('utc'::text, now())
    WHERE id = v_prof_id;
  ELSE
    v_prof_id := gen_random_uuid();
    INSERT INTO public.professores (
      id,
      perfil_id,
      nome_completo,
      email,
      telefone,
      data_nascimento,
      biografia_pedagogica,
      idiomas_falados,
      status
    ) VALUES (
      v_prof_id,
      v_sol.auth_user_id,
      v_sol.nome_completo,
      v_sol.email_normalizado,
      v_sol.telefone_e164,
      v_sol.data_nascimento,
      NULLIF(trim(v_sol.biografia_curta), ''),
      v_sol.idiomas_falados,
      'ativo'
    );
  END IF;

  UPDATE public.perfis
  SET
    role = 'professor'::public.user_role,
    status = 'ativo'::public.profile_status,
    professor_id = v_prof_id,
    nome_completo = v_sol.nome_completo,
    telefone = COALESCE(telefone, v_sol.telefone_e164),
    updated_at = timezone('utc'::text, now())
  WHERE id = v_sol.auth_user_id;

  UPDATE auth.users
  SET
    email_confirmed_at = COALESCE(email_confirmed_at, timezone('utc'::text, now())),
    updated_at = timezone('utc'::text, now())
  WHERE id = v_sol.auth_user_id;

  BEGIN
    INSERT INTO public.acessos_usuarios (
      professor_id,
      perfil_id,
      email_normalizado,
      tipo,
      status,
      acesso_ativado_em
    ) VALUES (
      v_prof_id,
      v_sol.auth_user_id,
      v_sol.email_normalizado,
      'professor',
      'ativo',
      timezone('utc'::text, now())
    )
    ON CONFLICT (professor_id) DO UPDATE SET
      perfil_id = EXCLUDED.perfil_id,
      email_normalizado = EXCLUDED.email_normalizado,
      status = 'ativo',
      acesso_ativado_em = timezone('utc'::text, now());
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  UPDATE public.solicitacoes_cadastro_professores
  SET
    status = 'aprovado'::public.status_solicitacao_cadastro,
    analisado_por = v_admin_id,
    analisado_em = timezone('utc'::text, now()),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_solicitacao_id;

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
      'APROVAR_AUTOCADASTRO_PROFESSOR',
      'solicitacoes_cadastro_professores',
      p_solicitacao_id,
      jsonb_build_object(
        'professor_id', v_prof_id,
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
    'mensagem', 'Solicitação de professor aprovada com sucesso.',
    'professor_id', v_prof_id,
    'solicitacao_id', p_solicitacao_id
  );
END;
$$;

-- 5. RPC TRANSACIONAL: REJEITAR SOLICITAÇÃO DE PROFESSOR
CREATE OR REPLACE FUNCTION public.rejeitar_solicitacao_professor(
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
  v_sol public.solicitacoes_cadastro_professores%ROWTYPE;
  v_admin_id UUID;
  v_motivo_limpo TEXT;
BEGIN
  IF NOT public.is_admin() AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores ativos podem rejeitar solicitações de professores.';
  END IF;

  v_motivo_limpo := NULLIF(trim(p_motivo), '');
  IF v_motivo_limpo IS NULL THEN
    RAISE EXCEPTION 'Justificativa interna de rejeição é obrigatória.';
  END IF;

  v_admin_id := COALESCE(p_analisado_por, auth.uid());

  SELECT * INTO v_sol
  FROM public.solicitacoes_cadastro_professores
  WHERE id = p_solicitacao_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação de professor não encontrada (ID: %).', p_solicitacao_id;
  END IF;

  IF v_sol.status <> 'pendente'::public.status_solicitacao_cadastro THEN
    RAISE EXCEPTION 'A solicitação não pode ser rejeitada porque não está pendente (Status: %).', v_sol.status;
  END IF;

  UPDATE public.solicitacoes_cadastro_professores
  SET
    status = 'rejeitado'::public.status_solicitacao_cadastro,
    motivo_rejeicao = v_motivo_limpo,
    analisado_por = v_admin_id,
    analisado_em = timezone('utc'::text, now()),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_solicitacao_id;

  UPDATE public.perfis
  SET
    status = 'inativo'::public.profile_status,
    updated_at = timezone('utc'::text, now())
  WHERE id = v_sol.auth_user_id;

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
      'REJEITAR_AUTOCADASTRO_PROFESSOR',
      'solicitacoes_cadastro_professores',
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
    'mensagem', 'Solicitação de professor rejeitada com sucesso.',
    'solicitacao_id', p_solicitacao_id
  );
END;
$$;

-- 6. RPC TRANSACIONAL: RECONSIDERAR SOLICITAÇÃO DE PROFESSOR
CREATE OR REPLACE FUNCTION public.reconsiderar_solicitacao_professor(
  p_solicitacao_id UUID,
  p_analisado_por UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sol public.solicitacoes_cadastro_professores%ROWTYPE;
BEGIN
  IF NOT public.is_admin() AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores ativos podem reconsiderar solicitações.';
  END IF;

  SELECT * INTO v_sol
  FROM public.solicitacoes_cadastro_professores
  WHERE id = p_solicitacao_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solicitação de professor não encontrada.';
  END IF;

  IF v_sol.status <> 'rejeitado'::public.status_solicitacao_cadastro THEN
    RAISE EXCEPTION 'Apenas solicitações rejeitadas podem ser reconsideradas.';
  END IF;

  UPDATE public.solicitacoes_cadastro_professores
  SET
    status = 'pendente'::public.status_solicitacao_cadastro,
    motivo_rejeicao = NULL,
    analisado_por = NULL,
    analisado_em = NULL,
    updated_at = timezone('utc'::text, now())
  WHERE id = p_solicitacao_id;

  RETURN jsonb_build_object(
    'sucesso', true,
    'mensagem', 'Solicitação de professor movida de volta para fila pendente.'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.aprovar_solicitacao_professor(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aprovar_solicitacao_professor(UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rejeitar_solicitacao_professor(UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rejeitar_solicitacao_professor(UUID, TEXT, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.reconsiderar_solicitacao_professor(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reconsiderar_solicitacao_professor(UUID, UUID) TO authenticated, service_role;
