-- ==============================================================================
-- CORREÇÃO DE LOGIN DE ALUNOS APROVADOS E SUPORTE AO USUÁRIO MESTRE
-- Migração: 20261201150000_confirmar_email_e_usuario_mestre.sql
-- ==============================================================================

-- 1. CONFIRMAR E-MAIL DE CONTAS JÁ APROVADAS (status = 'ativo') QUE ESTAVAM TRAVADAS NO SUPABASE AUTH
UPDATE auth.users u
SET email_confirmed_at = COALESCE(u.email_confirmed_at, timezone('utc'::text, now()))
FROM public.perfis p
WHERE p.id = u.id
  AND p.status = 'ativo'
  AND u.email_confirmed_at IS NULL;

-- 2. ATUALIZAR aprovar_solicitacao_cadastro PARA CONFIRMAR O E-MAIL EM auth.users AO APROVAR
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
  v_idade_calculada INT;
BEGIN
  -- Validação de autorização administrativa
  IF NOT public.is_admin() AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores ativos podem aprovar solicitações de cadastro.';
  END IF;

  v_admin_id := COALESCE(p_analisado_por, auth.uid());

  -- Bloqueio pessimista contra concorrência (FOR UPDATE)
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

  -- Calcula idade a partir da data de nascimento caso idade não tenha sido informada explicitamente
  v_idade_calculada := COALESCE(
    v_sol.idade,
    CASE
      WHEN v_sol.data_nascimento IS NOT NULL THEN
        EXTRACT(YEAR FROM age(current_date, v_sol.data_nascimento))::INT
      ELSE NULL
    END
  );

  -- Confirma se o e-mail já pertence a outro aluno em public.alunos
  SELECT id INTO v_aluno_existente_id
  FROM public.alunos
  WHERE lower(trim(email)) = v_sol.email_normalizado;

  IF v_aluno_existente_id IS NOT NULL THEN
    v_aluno_id := v_aluno_existente_id;
    UPDATE public.alunos
    SET
      perfil_id = v_sol.auth_user_id,
      nome_completo = v_sol.nome_completo,
      telefone = COALESCE(telefone, v_sol.telefone_e164),
      objetivo = COALESCE(NULLIF(trim(v_sol.objetivo_ingles), ''), objetivo),
      data_nascimento = COALESCE(v_sol.data_nascimento, data_nascimento),
      idade = COALESCE(v_idade_calculada, idade),
      nacionalidade = COALESCE(NULLIF(trim(v_sol.nacionalidade), ''), nacionalidade),
      profissao = COALESCE(NULLIF(trim(v_sol.profissao), ''), profissao),
      nivel_escolar = COALESCE(NULLIF(trim(v_sol.nivel_escolar), ''), nivel_escolar),
      sobre_aluno = COALESCE(NULLIF(trim(v_sol.sobre_aluno), ''), sobre_aluno),
      interesses = COALESCE(NULLIF(trim(v_sol.interesses), ''), interesses),
      biografia = COALESCE(NULLIF(trim(v_sol.biografia), ''), biografia),
      status = 'ativo',
      updated_at = timezone('utc'::text, now())
    WHERE id = v_aluno_id;
  ELSE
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
      data_nascimento,
      idade,
      nacionalidade,
      profissao,
      nivel_escolar,
      sobre_aluno,
      interesses,
      biografia
    ) VALUES (
      v_aluno_id,
      v_sol.auth_user_id,
      v_sol.nome_completo,
      v_sol.email_normalizado,
      v_sol.telefone_e164,
      v_sol.objetivo_ingles,
      COALESCE(v_sol.nivel_declarado, 'nao_avaliado'),
      'ativo',
      v_sol.data_nascimento,
      v_idade_calculada,
      NULLIF(trim(v_sol.nacionalidade), ''),
      NULLIF(trim(v_sol.profissao), ''),
      NULLIF(trim(v_sol.nivel_escolar), ''),
      NULLIF(trim(v_sol.sobre_aluno), ''),
      NULLIF(trim(v_sol.interesses), ''),
      NULLIF(trim(v_sol.biografia), '')
    );
  END IF;

  -- Atualiza o perfil do usuário para role = aluno e status = ativo
  UPDATE public.perfis
  SET
    role = 'aluno'::public.user_role,
    status = 'ativo'::public.profile_status,
    aluno_id = v_aluno_id,
    nome_completo = v_sol.nome_completo,
    telefone = COALESCE(telefone, v_sol.telefone_e164),
    updated_at = timezone('utc'::text, now())
  WHERE id = v_sol.auth_user_id;

  -- Libera efetivamente o acesso no Supabase Auth garantindo email_confirmed_at preenchido
  UPDATE auth.users
  SET
    email_confirmed_at = COALESCE(email_confirmed_at, timezone('utc'::text, now())),
    updated_at = timezone('utc'::text, now())
  WHERE id = v_sol.auth_user_id;

  -- Atualiza o status da solicitação para aprovado
  UPDATE public.solicitacoes_cadastro_alunos
  SET
    status = 'aprovado'::public.status_solicitacao_cadastro,
    analisado_por = v_admin_id,
    analisado_em = timezone('utc'::text, now()),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_solicitacao_id;

  -- Gravação de log de auditoria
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

REVOKE ALL ON FUNCTION public.aprovar_solicitacao_cadastro(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aprovar_solicitacao_cadastro(UUID, UUID) TO authenticated, service_role;

-- 3. COLUNA is_master EM public.perfis + BLINDAGEM DE TRIGGER
ALTER TABLE public.perfis
  ADD COLUMN IF NOT EXISTS is_master BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.protect_perfis_privileged_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF (OLD.is_master IS DISTINCT FROM NEW.is_master) THEN
    IF COALESCE(auth.role(), '') <> 'service_role' AND NOT (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN
      RAISE EXCEPTION 'Acesso negado: o privilégio de usuário mestre só pode ser alterado pelo servidor.';
    END IF;
  END IF;

  IF (OLD.role IS DISTINCT FROM NEW.role) OR (OLD.status IS DISTINCT FROM NEW.status) THEN
    IF NOT public.is_admin() AND COALESCE(auth.role(), '') <> 'service_role' AND NOT (auth.uid() IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN
      RAISE EXCEPTION 'Acesso negado: apenas administradores podem alterar papel ou status de usuários.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "perfis_update_policy" ON public.perfis;
CREATE POLICY "perfis_update_policy"
  ON public.perfis
  FOR UPDATE
  TO authenticated
  USING ((auth.uid() = id) OR public.is_admin())
  WITH CHECK (
    public.is_admin()
    OR (
      (auth.uid() = id)
      AND (role = (SELECT p.role FROM public.perfis p WHERE p.id = auth.uid()))
      AND (status = (SELECT p.status FROM public.perfis p WHERE p.id = auth.uid()))
      AND (is_master = (SELECT p.is_master FROM public.perfis p WHERE p.id = auth.uid()))
    )
  );

-- 4. PERMITIR QUE USUÁRIO MESTRE CONSULTE A RPC SANITIZADA DE AVALIAÇÕES DO PROFESSOR (SEM QUEBRAR ANONIMATO)
CREATE OR REPLACE FUNCTION public.listar_avaliacoes_professor()
RETURNS TABLE (
  id UUID,
  aula_id UUID,
  turma_id UUID,
  aula_titulo TEXT,
  aula_data TEXT,
  aula_horario TEXT,
  turma_nome TEXT,
  nota INT,
  comentario TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_user_id UUID;
  v_role TEXT;
  v_is_master BOOLEAN;
  v_professor_id UUID;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Acesso não autenticado';
  END IF;

  SELECT p.role::text, COALESCE(p.is_master, false)
  INTO v_role, v_is_master
  FROM public.perfis p
  WHERE p.id = v_user_id AND p.status = 'ativo';

  IF v_role IS NULL OR (v_role != 'professor' AND NOT v_is_master) THEN
    RAISE EXCEPTION 'Acesso restrito a professores ativos';
  END IF;

  v_professor_id := public.get_current_professor_id();
  IF v_professor_id IS NULL THEN
    RAISE EXCEPTION 'Registro de docente ativo não localizado para a sessão';
  END IF;

  RETURN QUERY
  SELECT
    av.id,
    av.aula_id,
    av.turma_id,
    COALESCE(a.titulo, 'Aula')::TEXT AS aula_titulo,
    to_char(COALESCE(a.inicio_em, av.created_at) AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')::TEXT AS aula_data,
    to_char(COALESCE(a.inicio_em, av.created_at) AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI')::TEXT AS aula_horario,
    COALESCE(t.nome, 'Turma')::TEXT AS turma_nome,
    av.nota,
    av.comentario,
    av.created_at
  FROM public.avaliacoes_aulas av
  LEFT JOIN public.aulas a ON a.id = av.aula_id
  LEFT JOIN public.turmas t ON t.id = av.turma_id
  WHERE av.professor_id = v_professor_id
    AND av.status != 'invalidada'
  ORDER BY av.created_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION public.listar_avaliacoes_professor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_avaliacoes_professor() TO authenticated, service_role;
