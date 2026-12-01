-- ==============================================================================
-- ADICIONAR CAMPOS DE PERFIL PESSOAL (BACKGROUND) NO AUTOCADASTRO DO ALUNO
-- Migração: 20261201090000_solicitacoes_cadastro_perfil_pessoal.sql
-- ==============================================================================

-- 1. Adicionar colunas opcionais na tabela public.solicitacoes_cadastro_alunos
ALTER TABLE public.solicitacoes_cadastro_alunos
  ADD COLUMN IF NOT EXISTS idade INT NULL,
  ADD COLUMN IF NOT EXISTS nacionalidade TEXT NULL,
  ADD COLUMN IF NOT EXISTS profissao TEXT NULL,
  ADD COLUMN IF NOT EXISTS nivel_escolar TEXT NULL,
  ADD COLUMN IF NOT EXISTS sobre_aluno TEXT NULL,
  ADD COLUMN IF NOT EXISTS interesses TEXT NULL,
  ADD COLUMN IF NOT EXISTS biografia TEXT NULL;

-- 2. Atualizar RPC public.aprovar_solicitacao_cadastro para transferir todos os campos para public.alunos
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
    -- Vincula o perfil_id existente e atualiza campos pessoais caso tenham sido informados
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
    -- Cria novo registro operacional em public.alunos com todos os dados preenchidos no cadastro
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
