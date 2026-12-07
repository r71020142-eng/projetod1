-- ==============================================================================
-- Migration: Alterações do Aluno (idioma_desejado, biografia/sobre_aluno, data_nascimento)
--             e Flashcards com Múltipla Escolha (alternativas, resposta_correta)
-- ==============================================================================

-- 1. Coluna idioma_desejado em solicitacoes_cadastro_alunos e alunos (opcional, NULL-able)
ALTER TABLE public.solicitacoes_cadastro_alunos
  ADD COLUMN IF NOT EXISTS idioma_desejado TEXT NULL;

ALTER TABLE public.alunos
  ADD COLUMN IF NOT EXISTS idioma_desejado TEXT NULL;

-- 2. Preservar e unificar conteúdos legados de sobre_aluno -> biografia sem sobrescrever nem duplicar
UPDATE public.alunos
SET biografia = CASE
  WHEN NULLIF(trim(biografia), '') IS NULL THEN NULLIF(trim(sobre_aluno), '')
  WHEN NULLIF(trim(sobre_aluno), '') IS NULL THEN biografia
  WHEN position(lower(trim(sobre_aluno)) in lower(biografia)) > 0 THEN biografia
  ELSE trim(biografia) || E'\n\n' || trim(sobre_aluno)
END
WHERE NULLIF(trim(sobre_aluno), '') IS NOT NULL;

UPDATE public.solicitacoes_cadastro_alunos
SET biografia = CASE
  WHEN NULLIF(trim(biografia), '') IS NULL THEN NULLIF(trim(sobre_aluno), '')
  WHEN NULLIF(trim(sobre_aluno), '') IS NULL THEN biografia
  WHEN position(lower(trim(sobre_aluno)) in lower(biografia)) > 0 THEN biografia
  ELSE trim(biografia) || E'\n\n' || trim(sobre_aluno)
END
WHERE NULLIF(trim(sobre_aluno), '') IS NOT NULL;

-- 3. Atualizar RPC aprovar_solicitacao_cadastro para transferir idioma_desejado e unificar biografia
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
  v_biografia_solicitacao TEXT;
BEGIN
  IF NOT public.is_admin() AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: apenas administradores ativos podem aprovar solicitações de cadastro.';
  END IF;

  v_admin_id := COALESCE(p_analisado_por, auth.uid());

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

  v_idade_calculada := COALESCE(
    CASE
      WHEN v_sol.data_nascimento IS NOT NULL THEN
        EXTRACT(YEAR FROM age(current_date, v_sol.data_nascimento))::INT
      ELSE NULL
    END,
    v_sol.idade
  );

  v_biografia_solicitacao := CASE
    WHEN NULLIF(trim(v_sol.biografia), '') IS NULL THEN NULLIF(trim(v_sol.sobre_aluno), '')
    WHEN NULLIF(trim(v_sol.sobre_aluno), '') IS NULL THEN NULLIF(trim(v_sol.biografia), '')
    WHEN position(lower(trim(v_sol.sobre_aluno)) in lower(v_sol.biografia)) > 0 THEN NULLIF(trim(v_sol.biografia), '')
    ELSE trim(v_sol.biografia) || E'\n\n' || trim(v_sol.sobre_aluno)
  END;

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
      idioma_desejado = COALESCE(NULLIF(trim(v_sol.idioma_desejado), ''), idioma_desejado),
      data_nascimento = COALESCE(v_sol.data_nascimento, data_nascimento),
      idade = COALESCE(v_idade_calculada, idade),
      nacionalidade = COALESCE(NULLIF(trim(v_sol.nacionalidade), ''), nacionalidade),
      profissao = COALESCE(NULLIF(trim(v_sol.profissao), ''), profissao),
      nivel_escolar = COALESCE(NULLIF(trim(v_sol.nivel_escolar), ''), nivel_escolar),
      sobre_aluno = COALESCE(NULLIF(trim(v_sol.sobre_aluno), ''), sobre_aluno),
      interesses = COALESCE(NULLIF(trim(v_sol.interesses), ''), interesses),
      biografia = COALESCE(v_biografia_solicitacao, biografia),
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
      idioma_desejado,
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
      NULLIF(trim(v_sol.idioma_desejado), ''),
      COALESCE(v_sol.nivel_declarado, 'nao_avaliado'),
      'ativo',
      v_sol.data_nascimento,
      v_idade_calculada,
      NULLIF(trim(v_sol.nacionalidade), ''),
      NULLIF(trim(v_sol.profissao), ''),
      NULLIF(trim(v_sol.nivel_escolar), ''),
      NULLIF(trim(v_sol.sobre_aluno), ''),
      NULLIF(trim(v_sol.interesses), ''),
      v_biografia_solicitacao
    );
  END IF;

  UPDATE public.perfis
  SET
    role = 'aluno'::public.user_role,
    status = 'ativo'::public.profile_status,
    aluno_id = v_aluno_id,
    nome_completo = v_sol.nome_completo,
    telefone = COALESCE(telefone, v_sol.telefone_e164),
    updated_at = timezone('utc'::text, now())
  WHERE id = v_sol.auth_user_id;

  UPDATE auth.users
  SET
    email_confirmed_at = COALESCE(email_confirmed_at, timezone('utc'::text, now())),
    updated_at = timezone('utc'::text, now())
  WHERE id = v_sol.auth_user_id;

  UPDATE public.solicitacoes_cadastro_alunos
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

-- 4. Suporte a alternativas e resposta correta única em public.cartoes (opcional para compatibilidade com legado)
ALTER TABLE public.cartoes
  ADD COLUMN IF NOT EXISTS alternativas TEXT[] NULL,
  ADD COLUMN IF NOT EXISTS resposta_correta TEXT NULL;

ALTER TABLE public.cartoes
  DROP CONSTRAINT IF EXISTS chk_cartoes_alternativas_resposta_valida;

ALTER TABLE public.cartoes
  ADD CONSTRAINT chk_cartoes_alternativas_resposta_valida CHECK (
    (alternativas IS NULL AND resposta_correta IS NULL)
    OR (
      alternativas IS NOT NULL
      AND cardinality(alternativas) >= 2
      AND resposta_correta IS NOT NULL
      AND trim(resposta_correta) <> ''
      AND resposta_correta = ANY(alternativas)
    )
  );
