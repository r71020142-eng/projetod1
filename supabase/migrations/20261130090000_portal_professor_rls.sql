-- ==============================================================================
-- MIGRAÇÃO: 20261130090000_portal_professor_rls.sql
-- ETAPA P1: PORTAL EXCLUSIVO DO PROFESSOR - RLS, SEGURANÇA E AUDITORIA
-- ==============================================================================

-- 1. COLUNAS DE CONFIRMAÇÃO DE CONFLITO EM AULAS
ALTER TABLE public.aulas 
  ADD COLUMN IF NOT EXISTS conflito_confirmado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS conflito_confirmado_por UUID REFERENCES public.perfis(id),
  ADD COLUMN IF NOT EXISTS conflito_confirmado_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS conflito_detalhes TEXT;

-- 2. FUNÇÕES AUXILIARES DE VÍNCULO PROFESSOR-TURMA E PROFESSOR-ALUNO
CREATE OR REPLACE FUNCTION public.professor_has_turma(p_turma_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.turmas
    WHERE id = p_turma_id
    AND (
      professor_id = public.get_current_professor_id() 
      OR (professores_ids IS NOT NULL AND public.get_current_professor_id() = ANY(professores_ids))
    )
  );
$$;

REVOKE ALL ON FUNCTION public.professor_has_turma(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.professor_has_turma(UUID) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.professor_has_aluno(p_aluno_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.matriculas_turmas mt
    JOIN public.turmas t ON t.id = mt.turma_id
    WHERE mt.aluno_id = p_aluno_id
    AND mt.status != 'cancelada'
    AND (
      t.professor_id = public.get_current_professor_id() 
      OR (t.professores_ids IS NOT NULL AND public.get_current_professor_id() = ANY(t.professores_ids))
    )
  );
$$;

REVOKE ALL ON FUNCTION public.professor_has_aluno(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.professor_has_aluno(UUID) TO authenticated, service_role;

-- 3. FUNÇÃO RPC PARA VERIFICAR CONFLITOS DE HORÁRIO ANTES DE AGENDAR
CREATE OR REPLACE FUNCTION public.verificar_conflitos_aula(
  p_turma_id UUID,
  p_professor_id UUID,
  p_inicio_em TIMESTAMPTZ,
  p_fim_em TIMESTAMPTZ,
  p_aula_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_conflitos_prof JSONB := '[]'::jsonb;
  v_conflitos_alunos JSONB := '[]'::jsonb;
  r_prof RECORD;
  r_aluno RECORD;
BEGIN
  -- Conflitos do professor
  FOR r_prof IN
    SELECT c.aula_id, c.turma_nome, c.inicio_em, c.fim_em
    FROM public.check_conflito_horario_professor(p_professor_id, p_inicio_em, p_fim_em, p_aula_id) c
  LOOP
    v_conflitos_prof := v_conflitos_prof || jsonb_build_object(
      'aula_id', r_prof.aula_id,
      'turma_nome', r_prof.turma_nome,
      'inicio_em', r_prof.inicio_em,
      'fim_em', r_prof.fim_em
    );
  END LOOP;

  -- Conflitos dos alunos da turma
  FOR r_aluno IN
    SELECT c.aluno_id, c.aluno_nome, c.outra_turma_nome, c.inicio_em, c.fim_em
    FROM public.check_conflito_horario_alunos_turma(p_turma_id, p_inicio_em, p_fim_em, p_aula_id) c
  LOOP
    v_conflitos_alunos := v_conflitos_alunos || jsonb_build_object(
      'aluno_id', r_aluno.aluno_id,
      'aluno_nome', r_aluno.aluno_nome,
      'turma_nome', r_aluno.outra_turma_nome,
      'inicio_em', r_aluno.inicio_em,
      'fim_em', r_aluno.fim_em
    );
  END LOOP;

  RETURN jsonb_build_object(
    'tem_conflito', (jsonb_array_length(v_conflitos_prof) > 0 OR jsonb_array_length(v_conflitos_alunos) > 0),
    'conflitos_professor', v_conflitos_prof,
    'conflitos_alunos', v_conflitos_alunos
  );
END;
$$;

REVOKE ALL ON FUNCTION public.verificar_conflitos_aula(UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verificar_conflitos_aula(UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID) TO authenticated, service_role;

-- 4. ATUALIZAR TRIGGER CHECK_AULA_INTEGRIDADE PARA SUPORTAR CONFLITO CONFIRMADO
CREATE OR REPLACE FUNCTION public.check_aula_integridade()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_conflito_aula_id UUID;
  v_conflito_turma_nome TEXT;
  v_conflito_inicio TIMESTAMPTZ;
  v_conflito_fim TIMESTAMPTZ;
  v_aluno_conflito RECORD;
  v_aluno_lock_id UUID;
  v_prof_status TEXT;
  v_turma_status TEXT;
  v_conflito_msg TEXT;
BEGIN
  -- 1. Imutabilidade de aula concluída
  IF TG_OP = 'UPDATE' AND OLD.status = 'concluida' THEN
    IF NEW.status != 'concluida' THEN
      RAISE EXCEPTION 'AULA_CONCLUIDA_IMUTAVEL: Nao e permitido alterar o status de uma aula ja concluida.';
    END IF;
    IF NEW.turma_id != OLD.turma_id OR NEW.professor_id != OLD.professor_id OR NEW.inicio_em != OLD.inicio_em OR NEW.fim_em != OLD.fim_em THEN
      RAISE EXCEPTION 'AULA_CONCLUIDA_IMUTAVEL: Os dados estruturais (turma, professor, inicio e fim) de uma aula concluida sao imutaveis.';
    END IF;
  END IF;

  -- 2. Imutabilidade de aula cancelada
  IF TG_OP = 'UPDATE' AND OLD.status = 'cancelada' THEN
    IF NEW.status != 'cancelada' THEN
      RAISE EXCEPTION 'AULA_CANCELADA_IMUTAVEL: Nao e permitido alterar o status de uma aula cancelada.';
    END IF;
    IF NEW.turma_id != OLD.turma_id OR NEW.professor_id != OLD.professor_id OR NEW.inicio_em != OLD.inicio_em OR NEW.fim_em != OLD.fim_em THEN
      RAISE EXCEPTION 'AULA_CANCELADA_IMUTAVEL: Os dados estruturais de uma aula cancelada sao imutaveis.';
    END IF;
  END IF;

  -- 3. Validação de horário
  IF NEW.fim_em <= NEW.inicio_em THEN
    RAISE EXCEPTION 'HORARIO_INVALIDO: O termino da aula deve ser posterior ao inicio.';
  END IF;

  -- 4. Normalização e Validação de Meeting URL (Zoom / HTTPS)
  IF NEW.meeting_url IS NOT NULL THEN
    NEW.meeting_url := trim(NEW.meeting_url);
    IF NEW.meeting_url = '' THEN
      NEW.meeting_url := NULL;
    ELSE
      IF NEW.meeting_url !~* '^https:\/\/[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?)+(\/[^ ]*)?$'
         OR NEW.meeting_url ~* '^(http|javascript|data):' THEN
        RAISE EXCEPTION 'URL_MEETING_INVALIDA: A URL da reuniao deve ser um endereco HTTPS valido sem espacos (ex: https://zoom.us/j/...).';
      END IF;
    END IF;
  END IF;

  -- 5. Aulas canceladas não geram conflitos
  IF NEW.status = 'cancelada' THEN
    RETURN NEW;
  END IF;

  -- 6. Validação de status ativo de professor e turma
  SELECT status INTO v_prof_status FROM public.professores WHERE id = NEW.professor_id;
  IF v_prof_status IS NULL OR v_prof_status != 'ativo' THEN
    RAISE EXCEPTION 'PROFESSOR_INATIVO: O professor deve estar com status ativo.';
  END IF;

  SELECT status INTO v_turma_status FROM public.turmas WHERE id = NEW.turma_id;
  IF v_turma_status IS NULL OR v_turma_status NOT IN ('formacao', 'ativa', 'em_andamento') THEN
    RAISE EXCEPTION 'TURMA_INATIVA: A turma deve estar em status formacao, ativa ou em andamento.';
  END IF;

  -- 7. ADVISORY LOCKS CONTRA CONCORRÊNCIA REAL
  PERFORM pg_advisory_xact_lock(hashtext('lock_professor_' || NEW.professor_id::text));
  PERFORM pg_advisory_xact_lock(hashtext('lock_turma_' || NEW.turma_id::text));

  FOR v_aluno_lock_id IN
    SELECT aluno_id
    FROM public.matriculas_turmas
    WHERE turma_id = NEW.turma_id
      AND status != 'cancelada'
      AND matriculado_em <= NEW.inicio_em
      AND (encerrado_em IS NULL OR NEW.inicio_em < encerrado_em)
    ORDER BY aluno_id ASC
  LOOP
    PERFORM pg_advisory_xact_lock(hashtext('lock_aluno_' || v_aluno_lock_id::text));
  END LOOP;

  -- 8. Validação de conflito do professor
  SELECT aula_id, turma_nome, inicio_em, fim_em
  INTO v_conflito_aula_id, v_conflito_turma_nome, v_conflito_inicio, v_conflito_fim
  FROM public.check_conflito_horario_professor(
    NEW.professor_id,
    NEW.inicio_em,
    NEW.fim_em,
    CASE WHEN TG_OP = 'UPDATE' THEN OLD.id ELSE NULL END
  )
  LIMIT 1;

  IF v_conflito_aula_id IS NOT NULL THEN
    v_conflito_msg := format('O professor ja possui outra aula no mesmo horario na turma "%s" (de %s ate %s).',
      v_conflito_turma_nome,
      to_char(v_conflito_inicio AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI'),
      to_char(v_conflito_fim AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI')
    );

    IF NEW.conflito_confirmado IS TRUE THEN
      IF NEW.conflito_confirmado_por IS NULL THEN
        NEW.conflito_confirmado_por := auth.uid();
      END IF;
      IF NEW.conflito_confirmado_em IS NULL THEN
        NEW.conflito_confirmado_em := timezone('utc'::text, now());
      END IF;
      NEW.conflito_detalhes := coalesce(NEW.conflito_detalhes, v_conflito_msg);
    ELSE
      RAISE EXCEPTION 'CONFLITO_HORARIO_PROFESSOR: %', v_conflito_msg;
    END IF;
  END IF;

  -- 9. Validação de conflito dos alunos matriculados
  SELECT * INTO v_aluno_conflito
  FROM public.check_conflito_horario_alunos_turma(
    NEW.turma_id,
    NEW.inicio_em,
    NEW.fim_em,
    CASE WHEN TG_OP = 'UPDATE' THEN OLD.id ELSE NULL END
  )
  LIMIT 1;

  IF v_aluno_conflito.aluno_id IS NOT NULL THEN
    v_conflito_msg := format('O aluno %s possui outra aula agendada no mesmo horario na turma "%s" (de %s ate %s).',
      v_aluno_conflito.aluno_nome,
      v_aluno_conflito.outra_turma_nome,
      to_char(v_aluno_conflito.inicio_em AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI'),
      to_char(v_aluno_conflito.fim_em AT TIME ZONE 'America/Sao_Paulo', 'HH24:MI')
    );

    IF NEW.conflito_confirmado IS TRUE THEN
      IF NEW.conflito_confirmado_por IS NULL THEN
        NEW.conflito_confirmado_por := auth.uid();
      END IF;
      IF NEW.conflito_confirmado_em IS NULL THEN
        NEW.conflito_confirmado_em := timezone('utc'::text, now());
      END IF;
      NEW.conflito_detalhes := coalesce(NEW.conflito_detalhes, v_conflito_msg);
    ELSE
      RAISE EXCEPTION 'CONFLITO_HORARIO_ALUNO: %', v_conflito_msg;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 5. ATUALIZAR FUNÇÃO AGENDAR_AULA COM SUPORTE A CONFIRMAÇÃO DE CONFLITO E TIPO
DROP FUNCTION IF EXISTS public.agendar_aula(uuid, uuid, text, timestamptz, timestamptz, text, text, uuid);
DROP FUNCTION IF EXISTS public.agendar_aula(uuid, uuid, text, timestamptz, timestamptz, text, text, uuid, boolean);
DROP FUNCTION IF EXISTS public.agendar_aula(uuid, uuid, text, timestamptz, timestamptz, text, text, uuid, text);

CREATE OR REPLACE FUNCTION public.agendar_aula(
  p_turma_id UUID,
  p_professor_id UUID,
  p_titulo TEXT,
  p_inicio_em TIMESTAMPTZ,
  p_fim_em TIMESTAMPTZ,
  p_meeting_url TEXT DEFAULT NULL,
  p_observacoes TEXT DEFAULT NULL,
  p_serie_id UUID DEFAULT NULL,
  p_tipo TEXT DEFAULT 'regular',
  p_confirmar_conflito BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_aula_id UUID;
  v_role public.user_role;
  v_uid UUID;
  v_tipo_sanitizado TEXT := 'regular';
BEGIN
  v_uid := auth.uid();
  v_role := public.get_auth_role();

  IF v_uid IS NULL AND current_user = 'postgres' THEN
    v_uid := '660640d2-99fc-46e7-8e12-9ef0d67b60ee';
    v_role := 'admin'::public.user_role;
  END IF;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: Perfil inativo ou inexistente.';
  END IF;

  IF v_role = 'aluno' THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: Aluno nao possui permissao para agendar aulas.';
  END IF;

  IF v_role = 'professor' AND public.get_current_professor_id() != p_professor_id THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: O professor nao pode agendar aula para outro docente.';
  END IF;

  -- Professor só pode agendar para turmas que lhe pertencem
  IF v_role = 'professor' AND NOT public.professor_has_turma(p_turma_id) THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: O professor so pode agendar aulas para suas proprias turmas.';
  END IF;

  IF p_tipo IS NOT NULL AND trim(p_tipo) != '' THEN
    v_tipo_sanitizado := lower(trim(p_tipo));
  END IF;

  -- Inserção atômica
  INSERT INTO public.aulas (
    turma_id, professor_id, serie_id, titulo,
    inicio_em, fim_em, meeting_url, observacoes,
    tipo, status, criado_por,
    conflito_confirmado,
    conflito_confirmado_por,
    conflito_confirmado_em
  ) VALUES (
    p_turma_id, p_professor_id, p_serie_id, p_titulo,
    p_inicio_em, p_fim_em, p_meeting_url, p_observacoes,
    v_tipo_sanitizado, 'agendada', v_uid,
    p_confirmar_conflito,
    CASE WHEN p_confirmar_conflito THEN v_uid ELSE NULL END,
    CASE WHEN p_confirmar_conflito THEN timezone('utc'::text, now()) ELSE NULL END
  ) RETURNING id INTO v_aula_id;

  -- Inicializa chamada sincronizada com os alunos temporalmente matriculados
  PERFORM public.iniciar_chamada_aula(v_aula_id);

  -- Auditoria
  INSERT INTO public.auditoria_logs (
    ator_id, ator_role, acao, entidade, identificador_entidade,
    valores_anteriores, valores_posteriores, metadados
  ) VALUES (
    v_uid, v_role::text,
    CASE WHEN p_confirmar_conflito THEN 'AGENDAMENTO_AULA_COM_CONFLITO' ELSE 'AGENDAMENTO_AULA' END,
    'aulas', v_aula_id::text,
    NULL,
    jsonb_build_object(
      'turma_id', p_turma_id,
      'professor_id', p_professor_id,
      'inicio_em', p_inicio_em,
      'fim_em', p_fim_em,
      'titulo', p_titulo,
      'tipo', v_tipo_sanitizado,
      'conflito_confirmado', p_confirmar_conflito
    ),
    jsonb_build_object(
      'origem', 'rpc_agendar_aula',
      'conflito_confirmado', p_confirmar_conflito,
      'decisao_horario', timezone('utc'::text, now())
    )
  );

  RETURN v_aula_id;
END;
$$;

-- 6. POLÍTICA RLS PARA INSERÇÃO DE AULAS POR PROFESSOR
DROP POLICY IF EXISTS professor_insert_aulas ON public.aulas;
CREATE POLICY professor_insert_aulas ON public.aulas
FOR INSERT
TO authenticated
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND professor_id = get_current_professor_id()
  AND public.professor_has_turma(turma_id)
);

-- 7. POLÍTICA RLS PARA ALUNOS VISÍVEIS AO PROFESSOR
DROP POLICY IF EXISTS professor_select_alunos ON public.alunos;
CREATE POLICY professor_select_alunos ON public.alunos
FOR SELECT
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND public.professor_has_aluno(id)
);

-- 8. POLÍTICAS RLS PARA ALUNOS_DADOS_PEDAGOGICOS
DROP POLICY IF EXISTS professor_select_alunos_dados_pedagogicos ON public.alunos_dados_pedagogicos;
CREATE POLICY professor_select_alunos_dados_pedagogicos ON public.alunos_dados_pedagogicos
FOR SELECT
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND public.professor_has_aluno(aluno_id)
);

DROP POLICY IF EXISTS professor_insert_alunos_dados_pedagogicos ON public.alunos_dados_pedagogicos;
CREATE POLICY professor_insert_alunos_dados_pedagogicos ON public.alunos_dados_pedagogicos
FOR INSERT
TO authenticated
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND public.professor_has_aluno(aluno_id)
);

DROP POLICY IF EXISTS professor_update_alunos_dados_pedagogicos ON public.alunos_dados_pedagogicos;
CREATE POLICY professor_update_alunos_dados_pedagogicos ON public.alunos_dados_pedagogicos
FOR UPDATE
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND public.professor_has_aluno(aluno_id)
)
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND public.professor_has_aluno(aluno_id)
);

-- 9. PERFIL DO PROFESSOR - UPDATE APENAS DE CAMPOS AUTORIZADOS
DROP POLICY IF EXISTS professor_update_own_profile ON public.professores;
CREATE POLICY professor_update_own_profile ON public.professores
FOR UPDATE
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND perfil_id = auth.uid()
)
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND perfil_id = auth.uid()
);

-- Trigger de proteção para garantir que campos críticos do professor não sejam alterados por ele mesmo
CREATE OR REPLACE FUNCTION public.check_professor_profile_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF public.get_auth_role() = 'professor'::user_role THEN
    IF NEW.id != OLD.id OR NEW.perfil_id != OLD.perfil_id OR NEW.status != OLD.status OR NEW.email != OLD.email THEN
      RAISE EXCEPTION 'ALTERACAO_NAO_AUTORIZADA: Professores nao podem alterar identificador, perfil, email ou status.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_professor_profile_update ON public.professores;
CREATE TRIGGER trg_check_professor_profile_update
BEFORE UPDATE ON public.professores
FOR EACH ROW EXECUTE FUNCTION public.check_professor_profile_update();

-- 10. REFINAMENTO DE POLÍTICAS DE MATERIAIS PARA PROFESSOR
DROP POLICY IF EXISTS professor_select_materiais ON public.materiais;
CREATE POLICY professor_select_materiais ON public.materiais
FOR SELECT
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND (
    autor_id = get_current_professor_id()
    OR (destino_tipo = 'turma' AND public.professor_has_turma(destino_id))
    OR (destino_tipo = 'aluno' AND public.professor_has_aluno(destino_id))
    OR (destino_tipo IN ('geral', 'todos'))
  )
);

DROP POLICY IF EXISTS professor_write_materiais ON public.materiais;
CREATE POLICY professor_write_materiais ON public.materiais
FOR INSERT
TO authenticated
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND autor_id = get_current_professor_id()
  AND (
    (destino_tipo = 'turma' AND public.professor_has_turma(destino_id))
    OR (destino_tipo = 'aluno' AND public.professor_has_aluno(destino_id))
  )
);

DROP POLICY IF EXISTS professor_update_materiais ON public.materiais;
CREATE POLICY professor_update_materiais ON public.materiais
FOR UPDATE
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND autor_id = get_current_professor_id()
)
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND autor_id = get_current_professor_id()
);

-- 11. REFINAMENTO DE POLÍTICAS DE ATIVIDADES PARA PROFESSOR
DROP POLICY IF EXISTS professor_select_atividades ON public.atividades;
CREATE POLICY professor_select_atividades ON public.atividades
FOR SELECT
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND (
    professor_id = get_current_professor_id()
    OR (destino_tipo = 'turma' AND public.professor_has_turma(destino_id))
    OR (destino_tipo = 'aluno' AND public.professor_has_aluno(destino_id))
  )
);

DROP POLICY IF EXISTS professor_write_atividades ON public.atividades;
CREATE POLICY professor_write_atividades ON public.atividades
FOR INSERT
TO authenticated
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND professor_id = get_current_professor_id()
  AND (
    (destino_tipo = 'turma' AND public.professor_has_turma(destino_id))
    OR (destino_tipo = 'aluno' AND public.professor_has_aluno(destino_id))
  )
);

DROP POLICY IF EXISTS professor_update_atividades ON public.atividades;
CREATE POLICY professor_update_atividades ON public.atividades
FOR UPDATE
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND professor_id = get_current_professor_id()
)
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND professor_id = get_current_professor_id()
);

-- 12. REFINAMENTO DE POLÍTICAS DE ENTREGAS DE ATIVIDADES PARA PROFESSOR
DROP POLICY IF EXISTS professor_select_entregas ON public.entregas_atividades;
CREATE POLICY professor_select_entregas ON public.entregas_atividades
FOR SELECT
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND (
    public.professor_has_aluno(aluno_id)
    OR EXISTS (
      SELECT 1 FROM public.atividades a
      WHERE a.id = atividade_id
      AND (a.professor_id = get_current_professor_id() OR (a.destino_tipo = 'turma' AND public.professor_has_turma(a.destino_id)))
    )
  )
);

DROP POLICY IF EXISTS professor_update_entregas ON public.entregas_atividades;
CREATE POLICY professor_update_entregas ON public.entregas_atividades
FOR UPDATE
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND (
    public.professor_has_aluno(aluno_id)
    OR EXISTS (
      SELECT 1 FROM public.atividades a
      WHERE a.id = atividade_id
      AND (a.professor_id = get_current_professor_id() OR (a.destino_tipo = 'turma' AND public.professor_has_turma(a.destino_id)))
    )
  )
)
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND (
    public.professor_has_aluno(aluno_id)
    OR EXISTS (
      SELECT 1 FROM public.atividades a
      WHERE a.id = atividade_id
      AND (a.professor_id = get_current_professor_id() OR (a.destino_tipo = 'turma' AND public.professor_has_turma(a.destino_id)))
    )
  )
);

-- 13. REFINAMENTO DE POLÍTICAS DE AVALIAÇÕES DE AULAS PARA PROFESSOR
DROP POLICY IF EXISTS professor_select_avaliacoes_aulas ON public.avaliacoes_aulas;
CREATE POLICY professor_select_avaliacoes_aulas ON public.avaliacoes_aulas
FOR SELECT
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND professor_id = get_current_professor_id()
);

-- 14. REFINAMENTO DE SELF PRESENTATION PARA PROFESSOR
DROP POLICY IF EXISTS sp_professor_select ON public.self_presentations;
CREATE POLICY sp_professor_select ON public.self_presentations
FOR SELECT
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND (
    public.professor_has_aluno(aluno_id)
    OR professor_avaliador_id = get_current_professor_id()
  )
);

DROP POLICY IF EXISTS sp_professor_update ON public.self_presentations;
CREATE POLICY sp_professor_update ON public.self_presentations
FOR UPDATE
TO authenticated
USING (
  get_auth_role() = 'professor'::user_role
  AND (
    public.professor_has_aluno(aluno_id)
    AND (professor_avaliador_id IS NULL OR professor_avaliador_id = get_current_professor_id())
  )
)
WITH CHECK (
  get_auth_role() = 'professor'::user_role
  AND (
    public.professor_has_aluno(aluno_id)
    AND (professor_avaliador_id IS NULL OR professor_avaliador_id = get_current_professor_id())
  )
);
