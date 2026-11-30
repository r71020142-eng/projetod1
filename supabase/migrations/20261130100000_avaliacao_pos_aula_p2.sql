-- ==============================================================================
-- ETAPA P2: AVALIAÇÃO PÓS-AULA PELO ALUNO
-- Migração Aditiva para public.avaliacoes_aulas, RPCs e Políticas RLS
-- Data: 2026-11-30
-- ==============================================================================

-- 1. ADICIONA COLUNAS OBRIGATÓRIAS À TABELA public.avaliacoes_aulas
ALTER TABLE public.avaliacoes_aulas
  ADD COLUMN IF NOT EXISTS turma_id UUID REFERENCES public.turmas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS nota INT CHECK (nota >= 1 AND nota <= 5),
  ADD COLUMN IF NOT EXISTS comentario TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pendente_analise' CHECK (status IN ('pendente_analise', 'analisada', 'requer_atencao', 'invalidada')),
  ADD COLUMN IF NOT EXISTS observacao_interna TEXT,
  ADD COLUMN IF NOT EXISTS analisado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS analisado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS invalidado_por UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invalidado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS justificativa_invalidacao TEXT;

-- 2. FLEXIBILIZA AS COLUNAS LEGADAS PARA GARANTIR COMPATIBILIDADE RETROATIVA
ALTER TABLE public.avaliacoes_aulas ALTER COLUMN nota_aula DROP NOT NULL;
ALTER TABLE public.avaliacoes_aulas ALTER COLUMN nota_professor DROP NOT NULL;

-- 3. ÍNDICES DE PERFORMANCE E CONSULTAS DO PROFESSOR E ADMIN
CREATE INDEX IF NOT EXISTS idx_avaliacoes_aulas_turma ON public.avaliacoes_aulas(turma_id);
CREATE INDEX IF NOT EXISTS idx_avaliacoes_aulas_status ON public.avaliacoes_aulas(status);
CREATE INDEX IF NOT EXISTS idx_avaliacoes_aulas_nota ON public.avaliacoes_aulas(nota);
CREATE INDEX IF NOT EXISTS idx_avaliacoes_aulas_created_at ON public.avaliacoes_aulas(created_at DESC);

-- 4. TRIGGER DE SINCRONIZAÇÃO E INTEGRIDADE
CREATE OR REPLACE FUNCTION public.tg_avaliacoes_aulas_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  -- Atualiza updated_at
  NEW.updated_at := timezone('utc'::text, now());

  -- Sincroniza nota canônica (1-5) com notas legadas (0-10)
  IF NEW.nota IS NOT NULL THEN
    NEW.nota_aula := COALESCE(NEW.nota_aula, NEW.nota * 2);
    NEW.nota_professor := COALESCE(NEW.nota_professor, NEW.nota * 2);
  ELSIF NEW.nota_aula IS NOT NULL THEN
    NEW.nota := GREATEST(1, LEAST(5, ROUND(NEW.nota_aula / 2.0)::int));
  END IF;

  -- Sincroniza comentário com opiniao_aula legada
  IF NEW.comentario IS NOT NULL AND NEW.opiniao_aula IS NULL THEN
    NEW.opiniao_aula := NEW.comentario;
  ELSIF NEW.opiniao_aula IS NOT NULL AND NEW.comentario IS NULL THEN
    NEW.comentario := NEW.opiniao_aula;
  END IF;

  -- Preenche turma_id e professor_id a partir da aula caso estejam nulos
  IF (NEW.turma_id IS NULL OR NEW.professor_id IS NULL) AND NEW.aula_id IS NOT NULL THEN
    SELECT turma_id, professor_id
    INTO NEW.turma_id, NEW.professor_id
    FROM public.aulas
    WHERE id = NEW.aula_id;
  END IF;

  -- Define status inicial caso não esteja especificado
  IF NEW.status IS NULL OR NEW.status = '' THEN
    IF NEW.nota <= 2 THEN
      NEW.status := 'requer_atencao';
    ELSE
      NEW.status := 'pendente_analise';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_avaliacoes_aulas_sync ON public.avaliacoes_aulas;
CREATE TRIGGER trg_avaliacoes_aulas_sync
  BEFORE INSERT OR UPDATE ON public.avaliacoes_aulas
  FOR EACH ROW
  EXECUTE FUNCTION public.tg_avaliacoes_aulas_sync();

-- 5. RPC: avaliar_aula (ALUNO)
CREATE OR REPLACE FUNCTION public.avaliar_aula(
  p_aula_id UUID,
  p_nota INT,
  p_comentario TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_aluno_id UUID;
  v_aula RECORD;
  v_presenca RECORD;
  v_status TEXT;
  v_new_id UUID;
  v_clean_comentario TEXT;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Apenas usuários autenticados podem avaliar aulas';
  END IF;

  -- Obtém o ID do aluno
  v_aluno_id := public.get_current_aluno_id();
  IF v_aluno_id IS NULL THEN
    RAISE EXCEPTION 'Aluno não vinculado ou perfil não localizado';
  END IF;

  -- Valida a nota (1 a 5 estrelas)
  IF p_nota IS NULL OR p_nota < 1 OR p_nota > 5 THEN
    RAISE EXCEPTION 'A nota da avaliação deve ser um número inteiro entre 1 e 5';
  END IF;

  -- Sanitiza comentário opcional
  v_clean_comentario := NULLIF(trim(p_comentario), '');

  -- Valida se a aula existe e está concluída
  SELECT id, turma_id, professor_id, status
  INTO v_aula
  FROM public.aulas
  WHERE id = p_aula_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aula não encontrada';
  END IF;

  IF v_aula.status != 'concluida' THEN
    RAISE EXCEPTION 'Apenas aulas concluídas podem ser avaliadas';
  END IF;

  -- Valida se o aluno esteve presente na aula
  SELECT id, status
  INTO v_presenca
  FROM public.presencas_aulas
  WHERE aula_id = p_aula_id AND aluno_id = v_aluno_id;

  IF NOT FOUND OR v_presenca.status != 'presente' THEN
    RAISE EXCEPTION 'Apenas alunos com presença confirmada nesta aula podem avaliá-la';
  END IF;

  -- Impede avaliação duplicada
  IF EXISTS (
    SELECT 1 FROM public.avaliacoes_aulas
    WHERE aula_id = p_aula_id AND aluno_id = v_aluno_id
  ) THEN
    RAISE EXCEPTION 'Esta aula já foi avaliada anteriormente';
  END IF;

  -- Determina status da avaliação
  IF p_nota <= 2 THEN
    v_status := 'requer_atencao';
  ELSE
    v_status := 'pendente_analise';
  END IF;

  -- Insere a avaliação
  INSERT INTO public.avaliacoes_aulas (
    aula_id,
    aluno_id,
    professor_id,
    turma_id,
    nota,
    comentario,
    nota_aula,
    nota_professor,
    opiniao_aula,
    status
  ) VALUES (
    p_aula_id,
    v_aluno_id,
    v_aula.professor_id,
    v_aula.turma_id,
    p_nota,
    v_clean_comentario,
    p_nota * 2,
    p_nota * 2,
    v_clean_comentario,
    v_status
  )
  RETURNING id INTO v_new_id;

  -- Registra auditoria
  INSERT INTO public.auditoria_logs (
    ator_id,
    ator_role,
    acao,
    entidade,
    identificador_entidade,
    valores_posteriores,
    metadados
  ) VALUES (
    v_user_id,
    'aluno',
    'INSERT',
    'avaliacoes_aulas',
    v_new_id::text,
    jsonb_build_object(
      'aula_id', p_aula_id,
      'turma_id', v_aula.turma_id,
      'professor_id', v_aula.professor_id,
      'nota', p_nota,
      'status', v_status
    ),
    jsonb_build_object('origem', 'avaliar_aula_p2')
  );

  RETURN jsonb_build_object(
    'success', true,
    'id', v_new_id,
    'aula_id', p_aula_id,
    'nota', p_nota,
    'status', v_status
  );
END;
$$;

-- 6. RPC: analisar_avaliacao_aula (ADMIN)
CREATE OR REPLACE FUNCTION public.analisar_avaliacao_aula(
  p_avaliacao_id UUID,
  p_observacao TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_av RECORD;
  v_clean_obs TEXT;
BEGIN
  v_user_id := auth.uid();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Apenas administradores podem analisar avaliações';
  END IF;

  SELECT * INTO v_av
  FROM public.avaliacoes_aulas
  WHERE id = p_avaliacao_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Avaliação não encontrada';
  END IF;

  IF v_av.status = 'invalidada' THEN
    RAISE EXCEPTION 'Não é permitido marcar como analisada uma avaliação invalidada';
  END IF;

  v_clean_obs := NULLIF(trim(p_observacao), '');

  UPDATE public.avaliacoes_aulas
  SET
    status = 'analisada',
    observacao_interna = COALESCE(v_clean_obs, observacao_interna),
    analisado_por = v_user_id,
    analisado_em = timezone('utc'::text, now()),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_avaliacao_id;

  -- Auditoria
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
    v_user_id,
    'admin',
    'UPDATE',
    'avaliacoes_aulas',
    p_avaliacao_id::text,
    jsonb_build_object('status', v_av.status, 'observacao_interna', v_av.observacao_interna),
    jsonb_build_object('status', 'analisada', 'observacao_interna', COALESCE(v_clean_obs, v_av.observacao_interna)),
    jsonb_build_object('acao_admin', 'analisar_avaliacao')
  );

  RETURN jsonb_build_object(
    'success', true,
    'id', p_avaliacao_id,
    'status', 'analisada'
  );
END;
$$;

-- 7. RPC: invalidar_avaliacao_aula (ADMIN COM JUSTIFICATIVA OBRIGATÓRIA)
CREATE OR REPLACE FUNCTION public.invalidar_avaliacao_aula(
  p_avaliacao_id UUID,
  p_justificativa TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id UUID;
  v_av RECORD;
  v_clean_justificativa TEXT;
BEGIN
  v_user_id := auth.uid();
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Apenas administradores podem invalidar avaliações';
  END IF;

  v_clean_justificativa := trim(p_justificativa);
  IF v_clean_justificativa IS NULL OR length(v_clean_justificativa) < 3 THEN
    RAISE EXCEPTION 'A justificativa de invalidação é obrigatória e deve ter pelo menos 3 caracteres';
  END IF;

  SELECT * INTO v_av
  FROM public.avaliacoes_aulas
  WHERE id = p_avaliacao_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Avaliação não encontrada';
  END IF;

  UPDATE public.avaliacoes_aulas
  SET
    status = 'invalidada',
    justificativa_invalidacao = v_clean_justificativa,
    invalidado_por = v_user_id,
    invalidado_em = timezone('utc'::text, now()),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_avaliacao_id;

  -- Auditoria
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
    v_user_id,
    'admin',
    'UPDATE',
    'avaliacoes_aulas',
    p_avaliacao_id::text,
    jsonb_build_object('status', v_av.status),
    jsonb_build_object('status', 'invalidada', 'justificativa', v_clean_justificativa),
    jsonb_build_object('acao_admin', 'invalidar_avaliacao')
  );

  RETURN jsonb_build_object(
    'success', true,
    'id', p_avaliacao_id,
    'status', 'invalidada'
  );
END;
$$;

-- 8. PERMISSÕES DE EXECUÇÃO DAS RPCS
REVOKE ALL ON FUNCTION public.avaliar_aula(UUID, INT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.avaliar_aula(UUID, INT, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.analisar_avaliacao_aula(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analisar_avaliacao_aula(UUID, TEXT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.invalidar_avaliacao_aula(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invalidar_avaliacao_aula(UUID, TEXT) TO authenticated, service_role;

-- 9. REFINAMENTO DE POLÍTICAS RLS DE public.avaliacoes_aulas
-- Admin tem acesso total
DROP POLICY IF EXISTS admin_all_avaliacoes_aulas ON public.avaliacoes_aulas;
CREATE POLICY admin_all_avaliacoes_aulas ON public.avaliacoes_aulas
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Professor visualiza apenas avaliações de suas próprias aulas e que NÃO estejam invalidadas
DROP POLICY IF EXISTS professor_select_avaliacoes_aulas ON public.avaliacoes_aulas;
CREATE POLICY professor_select_avaliacoes_aulas ON public.avaliacoes_aulas
  FOR SELECT TO authenticated
  USING (
    public.get_auth_role() = 'professor'::user_role
    AND professor_id = public.get_current_professor_id()
    AND status != 'invalidada'
  );

-- Aluno pode consultar somente as suas próprias avaliações
DROP POLICY IF EXISTS aluno_select_own_avaliacoes ON public.avaliacoes_aulas;
DROP POLICY IF EXISTS aluno_manage_own_avaliacoes ON public.avaliacoes_aulas;
CREATE POLICY aluno_select_own_avaliacoes ON public.avaliacoes_aulas
  FOR SELECT TO authenticated
  USING (
    aluno_id = public.get_current_aluno_id()
  );

-- Aluno pode inserir avaliação apenas se estiver presente em aula concluída
DROP POLICY IF EXISTS aluno_insert_own_avaliacoes ON public.avaliacoes_aulas;
CREATE POLICY aluno_insert_own_avaliacoes ON public.avaliacoes_aulas
  FOR INSERT TO authenticated
  WITH CHECK (
    aluno_id = public.get_current_aluno_id()
    AND EXISTS (
      SELECT 1 FROM public.aulas a
      JOIN public.presencas_aulas pa ON pa.aula_id = a.id AND pa.aluno_id = public.get_current_aluno_id()
      WHERE a.id = avaliacoes_aulas.aula_id
        AND a.status = 'concluida'
        AND pa.status = 'presente'
    )
  );

-- Proíbe DELETE físico para authenticated e anon
REVOKE DELETE ON public.avaliacoes_aulas FROM authenticated, anon;
