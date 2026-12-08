-- ==============================================================================
-- MIGRAÇÃO: 20261208160000_fix_visibilidade_aula_mesmo_dia_matricula.sql
--
-- Corrige bug em que aulas agendadas no mesmo dia (ou para turma já criada)
-- ficavam invisíveis para discentes recém-matriculados (e sem chamada inicializada)
-- quando m.matriculado_em era alguns minutos posterior a a.inicio_em no mesmo dia.
--
-- Regras preservadas:
-- 1. Matrícula ativa sem encerramento (m.status = 'ativa' AND m.encerrado_em IS NULL):
--    - Cobre qualquer aula com status = 'agendada' da turma; E
--    - Cobre qualquer aula cuja data civil (America/Sao_Paulo) seja >= data civil da matrícula.
-- 2. Matrícula encerrada/cancelada (m.encerrado_em IS NOT NULL):
--    - Mantém estritamente a fronteira de saída (a.inicio_em < m.encerrado_em) e
--      a cobertura inicial por data civil ou timestamp da matrícula, preservando
--      histórico sem expor aulas posteriores ao encerramento.
-- 3. Ao matricular discente ativo via matricular_aluno_turma, inicializa
--    automaticamente a chamada das aulas agendadas da turma.
-- ==============================================================================

-- 1. Função auxiliar determinística de cobertura matrícula × aula
CREATE OR REPLACE FUNCTION public.matricula_cobre_aula(
  p_matricula_status TEXT,
  p_matriculado_em TIMESTAMPTZ,
  p_encerrado_em TIMESTAMPTZ,
  p_aula_inicio_em TIMESTAMPTZ,
  p_aula_status TEXT DEFAULT 'agendada'
)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN p_matricula_status = 'ativa' AND p_encerrado_em IS NULL THEN
      COALESCE(p_aula_status, 'agendada') = 'agendada'
      OR (p_matriculado_em AT TIME ZONE 'America/Sao_Paulo')::date
         <= (p_aula_inicio_em AT TIME ZONE 'America/Sao_Paulo')::date
    WHEN p_encerrado_em IS NOT NULL THEN
      p_aula_inicio_em < p_encerrado_em
      AND (
        p_matriculado_em <= p_aula_inicio_em
        OR (p_matriculado_em AT TIME ZONE 'America/Sao_Paulo')::date
           <= (p_aula_inicio_em AT TIME ZONE 'America/Sao_Paulo')::date
      )
    ELSE FALSE
  END;
$$;

REVOKE ALL ON FUNCTION public.matricula_cobre_aula(TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.matricula_cobre_aula(TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, TEXT) TO authenticated, service_role;

-- 2. Visibilidade de aula pelo discente (vw_aluno_aulas / vw_aluno_presencas)
CREATE OR REPLACE FUNCTION public.aluno_can_view_aula(p_aula_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.aulas a
    JOIN public.matriculas_turmas m ON m.turma_id = a.turma_id
    WHERE a.id = p_aula_id
      AND m.aluno_id = public.get_current_aluno_id()
      AND public.matricula_cobre_aula(
        m.status,
        m.matriculado_em,
        m.encerrado_em,
        a.inicio_em,
        a.status
      )
  );
$function$;

REVOKE ALL ON FUNCTION public.aluno_can_view_aula(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aluno_can_view_aula(UUID) TO authenticated, service_role;

-- 3. Inicialização de chamada da aula
CREATE OR REPLACE FUNCTION public.iniciar_chamada_aula(p_aula_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_turma_id UUID;
  v_inicio_em TIMESTAMPTZ;
  v_status TEXT;
  v_prof_id UUID;
  v_role public.user_role;
BEGIN
  v_role := public.get_auth_role();
  IF v_role IS NULL AND current_user = 'postgres' THEN
    v_role := 'admin'::public.user_role;
  END IF;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: Perfil inativo ou inexistente.';
  END IF;

  SELECT turma_id, inicio_em, status, professor_id
  INTO v_turma_id, v_inicio_em, v_status, v_prof_id
  FROM public.aulas WHERE id = p_aula_id;

  IF v_turma_id IS NULL THEN
    RAISE EXCEPTION 'AULA_NAO_ENCONTRADA: Aula nao encontrada.';
  END IF;

  IF v_status = 'cancelada' THEN
    RAISE EXCEPTION 'AULA_CANCELADA: Nao e possivel iniciar chamada em aula cancelada.';
  END IF;

  IF v_role = 'aluno' THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: Aluno nao possui permissao para iniciar chamada.';
  END IF;

  IF v_role = 'professor' AND public.get_current_professor_id() != v_prof_id THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: O professor nao pode iniciar chamada de aula de outro docente.';
  END IF;

  INSERT INTO public.presencas_aulas (
    aula_id, aluno_id, matricula_id, status
  )
  SELECT
    p_aula_id,
    m.aluno_id,
    m.id,
    'nao_registrado'
  FROM public.matriculas_turmas m
  WHERE m.turma_id = v_turma_id
    AND public.matricula_cobre_aula(
      m.status,
      m.matriculado_em,
      m.encerrado_em,
      v_inicio_em,
      v_status
    )
  ON CONFLICT (aula_id, aluno_id) DO UPDATE
    SET matricula_id = EXCLUDED.matricula_id
    WHERE presencas_aulas.status = 'nao_registrado';
END;
$function$;

REVOKE ALL ON FUNCTION public.iniciar_chamada_aula(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.iniciar_chamada_aula(UUID) TO authenticated, service_role;

-- 4. Integridade de presenças
CREATE OR REPLACE FUNCTION public.check_presenca_integridade()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_turma_id UUID;
  v_inicio_em TIMESTAMPTZ;
  v_aula_status TEXT;
  v_matricula_id UUID;
  v_ator_id UUID;
  v_ator_role TEXT;
BEGIN
  SELECT turma_id, inicio_em, status
  INTO v_turma_id, v_inicio_em, v_aula_status
  FROM public.aulas WHERE id = NEW.aula_id;

  IF v_turma_id IS NULL THEN
    RAISE EXCEPTION 'AULA_NAO_ENCONTRADA: Aula % nao encontrada.', NEW.aula_id;
  END IF;

  IF v_aula_status = 'cancelada' THEN
    RAISE EXCEPTION 'AULA_CANCELADA: Nao e permitido registrar presencas em aula cancelada.';
  END IF;

  SELECT id INTO v_matricula_id
  FROM public.matriculas_turmas
  WHERE turma_id = v_turma_id
    AND aluno_id = NEW.aluno_id
    AND public.matricula_cobre_aula(
      status,
      matriculado_em,
      encerrado_em,
      v_inicio_em,
      v_aula_status
    )
  ORDER BY (status = 'ativa') DESC, created_at DESC
  LIMIT 1;

  IF v_matricula_id IS NULL THEN
    RAISE EXCEPTION 'ALUNO_NAO_MATRICULADO_TEMPORAL: O aluno % nao estava ativamente matriculado na turma na data de inicio da aula.', NEW.aluno_id;
  END IF;

  NEW.matricula_id := v_matricula_id;

  v_ator_id := auth.uid();
  v_ator_role := public.get_auth_role();

  IF TG_OP = 'UPDATE' AND v_aula_status = 'concluida' THEN
    IF OLD.status IS DISTINCT FROM NEW.status OR OLD.justificativa IS DISTINCT FROM NEW.justificativa THEN
      INSERT INTO public.auditoria_logs (
        ator_id, ator_role, acao, entidade, identificador_entidade,
        valores_anteriores, valores_posteriores, metadados
      ) VALUES (
        v_ator_id, v_ator_role, 'ALTERACAO_POSTERIOR_PRESENCA', 'presencas_aulas', NEW.id::text,
        jsonb_build_object('status', OLD.status, 'justificativa', OLD.justificativa, 'observacao_pedagogica', OLD.observacao_pedagogica),
        jsonb_build_object('status', NEW.status, 'justificativa', NEW.justificativa, 'observacao_pedagogica', NEW.observacao_pedagogica),
        jsonb_build_object('aula_id', NEW.aula_id, 'aluno_id', NEW.aluno_id, 'aula_concluida', true)
      );
    END IF;
  END IF;

  NEW.updated_at := timezone('utc'::text, now());
  RETURN NEW;
END;
$function$;

-- 5. Salvar chamada (overload legado 2 parâmetros)
CREATE OR REPLACE FUNCTION public.salvar_chamada_aula(p_aula_id uuid, p_chamada jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_aula RECORD;
  v_role public.user_role;
  v_uid UUID;
  v_item JSONB;
  v_aluno_id UUID;
  v_status TEXT;
  v_justificativa TEXT;
  v_obs_pedagogica TEXT;
  v_matricula_id UUID;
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

  SELECT * INTO v_aula FROM public.aulas WHERE id = p_aula_id;
  IF v_aula.id IS NULL THEN
    RAISE EXCEPTION 'AULA_NAO_ENCONTRADA: Aula nao encontrada.';
  END IF;

  IF v_aula.status = 'cancelada' THEN
    RAISE EXCEPTION 'AULA_CANCELADA: Nao e possivel registrar chamada em aula cancelada.';
  END IF;

  IF v_role = 'aluno' THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: Aluno nao possui permissao para registrar chamada.';
  END IF;

  IF v_role = 'professor' AND public.get_current_professor_id() != v_aula.professor_id THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: O professor nao pode registrar chamada em aula de outro docente.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_chamada)
  LOOP
    v_aluno_id := (v_item->>'aluno_id')::UUID;
    v_status := v_item->>'status';
    v_justificativa := v_item->>'justificativa';
    v_obs_pedagogica := v_item->>'observacao_pedagogica';

    IF v_status NOT IN ('nao_registrado', 'presente', 'ausente', 'justificado') THEN
      RAISE EXCEPTION 'STATUS_PRESENCA_INVALIDO: Status "%" invalido.', v_status;
    END IF;

    IF v_status = 'justificado' AND (v_justificativa IS NULL OR length(trim(v_justificativa)) = 0) THEN
      RAISE EXCEPTION 'JUSTIFICATIVA_OBRIGATORIA: Presencas justificadas exigem preenchimento de justificativa.';
    END IF;

    SELECT id INTO v_matricula_id
    FROM public.matriculas_turmas
    WHERE turma_id = v_aula.turma_id
      AND aluno_id = v_aluno_id
      AND public.matricula_cobre_aula(
        status,
        matriculado_em,
        encerrado_em,
        v_aula.inicio_em,
        v_aula.status
      )
    ORDER BY (status = 'ativa') DESC, created_at DESC
    LIMIT 1;

    IF v_matricula_id IS NULL THEN
      RAISE EXCEPTION 'ALUNO_NAO_MATRICULADO_TEMPORAL: Aluno % nao estava matriculado ativamente no inicio da aula.', v_aluno_id;
    END IF;

    INSERT INTO public.presencas_aulas (
      aula_id, aluno_id, matricula_id, status, justificativa,
      observacao_pedagogica, registrado_por, registrado_em
    ) VALUES (
      p_aula_id, v_aluno_id, v_matricula_id, v_status, v_justificativa,
      v_obs_pedagogica, v_uid, timezone('utc'::text, now())
    )
    ON CONFLICT (aula_id, aluno_id) DO UPDATE SET
      status = EXCLUDED.status,
      justificativa = EXCLUDED.justificativa,
      observacao_pedagogica = EXCLUDED.observacao_pedagogica,
      registrado_por = EXCLUDED.registrado_por,
      registrado_em = EXCLUDED.registrado_em,
      updated_at = timezone('utc'::text, now());
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.salvar_chamada_aula(UUID, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_chamada_aula(UUID, JSONB) TO authenticated, service_role;

-- 6. Salvar chamada (overload principal 4 parâmetros)
CREATE OR REPLACE FUNCTION public.salvar_chamada_aula(
  p_aula_id uuid,
  p_presencas jsonb,
  p_topico_trabalhado text DEFAULT NULL::text,
  p_observacoes text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_aula RECORD;
  v_item JSONB;
  v_aluno_id UUID;
  v_status TEXT;
  v_justificativa TEXT;
  v_obs_pedagogica TEXT;
  v_matricula_id UUID;
  v_role public.user_role;
  v_uid UUID;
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

  SELECT * INTO v_aula FROM public.aulas WHERE id = p_aula_id;

  IF v_aula.id IS NULL THEN
    RAISE EXCEPTION 'AULA_NAO_ENCONTRADA: Aula nao encontrada.';
  END IF;

  IF v_aula.status = 'cancelada' THEN
    RAISE EXCEPTION 'AULA_CANCELADA: Nao e possivel registrar chamada em aula cancelada.';
  END IF;

  IF v_role = 'aluno' THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: Aluno nao possui permissao para salvar chamada.';
  END IF;

  IF v_role = 'professor' AND public.get_current_professor_id() != v_aula.professor_id THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: O professor nao pode salvar chamada de aula de outro docente.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_presencas) LOOP
    v_aluno_id := (v_item->>'aluno_id')::UUID;
    v_status := v_item->>'status';
    v_justificativa := v_item->>'justificativa';
    v_obs_pedagogica := v_item->>'observacao_pedagogica';

    IF v_status NOT IN ('nao_registrado', 'presente', 'ausente', 'justificado') THEN
      RAISE EXCEPTION 'STATUS_PRESENCA_INVALIDO: Status "%" invalido.', v_status;
    END IF;

    IF v_status = 'justificado' AND (v_justificativa IS NULL OR length(trim(v_justificativa)) = 0) THEN
      RAISE EXCEPTION 'JUSTIFICATIVA_OBRIGATORIA: Presencas justificadas exigem preenchimento de justificativa.';
    END IF;

    SELECT id INTO v_matricula_id
    FROM public.matriculas_turmas
    WHERE turma_id = v_aula.turma_id
      AND aluno_id = v_aluno_id
      AND public.matricula_cobre_aula(
        status,
        matriculado_em,
        encerrado_em,
        v_aula.inicio_em,
        v_aula.status
      )
    ORDER BY (status = 'ativa') DESC, created_at DESC
    LIMIT 1;

    IF v_matricula_id IS NULL THEN
      RAISE EXCEPTION 'ALUNO_NAO_MATRICULADO_TEMPORAL: Aluno % nao estava matriculado ativamente no inicio da aula.', v_aluno_id;
    END IF;

    INSERT INTO public.presencas_aulas (
      aula_id, aluno_id, matricula_id, status, justificativa,
      observacao_pedagogica, registrado_por, registrado_em
    ) VALUES (
      p_aula_id, v_aluno_id, v_matricula_id, v_status, v_justificativa,
      v_obs_pedagogica, v_uid, timezone('utc'::text, now())
    )
    ON CONFLICT (aula_id, aluno_id) DO UPDATE SET
      matricula_id = EXCLUDED.matricula_id,
      status = EXCLUDED.status,
      justificativa = EXCLUDED.justificativa,
      observacao_pedagogica = EXCLUDED.observacao_pedagogica,
      registrado_por = EXCLUDED.registrado_por,
      registrado_em = EXCLUDED.registrado_em,
      updated_at = timezone('utc'::text, now());
  END LOOP;

  UPDATE public.aulas SET
    topicos_trabalhados = COALESCE(p_topico_trabalhado, topicos_trabalhados),
    observacoes = COALESCE(p_observacoes, observacoes),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_aula_id;

  INSERT INTO public.auditoria_logs (
    ator_id, ator_role, acao, entidade, identificador_entidade,
    valores_anteriores, valores_posteriores, metadados
  ) VALUES (
    v_uid, v_role::text, 'REGISTRO_CHAMADA', 'aulas', p_aula_id::text,
    NULL,
    jsonb_build_object('total_registros', jsonb_array_length(p_presencas)),
    jsonb_build_object('origem', 'rpc_salvar_chamada_aula')
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.salvar_chamada_aula(UUID, JSONB, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_chamada_aula(UUID, JSONB, TEXT, TEXT) TO authenticated, service_role;

-- 7. Conclusão da aula
CREATE OR REPLACE FUNCTION public.concluir_aula(p_aula_id uuid, p_confirmar_pendencias boolean DEFAULT false)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_aula RECORD;
  v_role public.user_role;
  v_uid UUID;
  v_pendencias INT;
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

  SELECT * INTO v_aula FROM public.aulas WHERE id = p_aula_id;
  IF v_aula.id IS NULL THEN
    RAISE EXCEPTION 'AULA_NAO_ENCONTRADA: Aula nao encontrada.';
  END IF;

  IF v_aula.status = 'cancelada' THEN
    RAISE EXCEPTION 'AULA_CANCELADA: Nao e possivel concluir uma aula cancelada.';
  END IF;

  IF v_aula.status = 'concluida' THEN
    RETURN;
  END IF;

  IF v_role = 'aluno' THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: Aluno nao possui permissao para concluir aula.';
  END IF;

  IF v_role = 'professor' AND public.get_current_professor_id() != v_aula.professor_id THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: O professor nao pode concluir aula de outro docente.';
  END IF;

  SELECT COUNT(*) INTO v_pendencias
  FROM public.presencas_aulas pa
  JOIN public.matriculas_turmas m ON m.turma_id = v_aula.turma_id AND m.aluno_id = pa.aluno_id
  WHERE pa.aula_id = p_aula_id
    AND pa.status = 'nao_registrado'
    AND public.matricula_cobre_aula(
      m.status,
      m.matriculado_em,
      m.encerrado_em,
      v_aula.inicio_em,
      v_aula.status
    );

  IF v_pendencias > 0 AND NOT COALESCE(p_confirmar_pendencias, false) THEN
    RAISE EXCEPTION 'EXISTEM_PENDENCIAS_PRESENCA: Ha % presenca(s) com status nao_registrado. O encerramento exige confirmacao explicita.', v_pendencias;
  END IF;

  IF v_pendencias > 0 AND COALESCE(p_confirmar_pendencias, false) THEN
    UPDATE public.aulas SET
      status = 'concluida',
      concluida_em = timezone('utc'::text, now()),
      concluida_por = v_uid,
      pendencias_presenca_confirmadas_em = timezone('utc'::text, now()),
      pendencias_presenca_confirmadas_por = v_uid,
      updated_at = timezone('utc'::text, now())
    WHERE id = p_aula_id;

    INSERT INTO public.auditoria_logs (
      ator_id, ator_role, acao, entidade, identificador_entidade,
      valores_anteriores, valores_posteriores, metadados
    ) VALUES (
      v_uid, v_role::text, 'CONCLUSAO_AULA_COM_PENDENCIAS', 'aulas', p_aula_id::text,
      jsonb_build_object('status_anterior', v_aula.status),
      jsonb_build_object('status_novo', 'concluida', 'pendencias_confirmadas', v_pendencias),
      jsonb_build_object('origem', 'rpc_concluir_aula')
    );
  ELSE
    UPDATE public.aulas SET
      status = 'concluida',
      concluida_em = timezone('utc'::text, now()),
      concluida_por = v_uid,
      updated_at = timezone('utc'::text, now())
    WHERE id = p_aula_id;

    INSERT INTO public.auditoria_logs (
      ator_id, ator_role, acao, entidade, identificador_entidade,
      valores_anteriores, valores_posteriores, metadados
    ) VALUES (
      v_uid, v_role::text, 'CONCLUSAO_AULA', 'aulas', p_aula_id::text,
      jsonb_build_object('status_anterior', v_aula.status),
      jsonb_build_object('status_novo', 'concluida'),
      jsonb_build_object('origem', 'rpc_concluir_aula')
    );
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.concluir_aula(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.concluir_aula(UUID, BOOLEAN) TO authenticated, service_role;

-- 8. Cálculo de frequência do aluno
CREATE OR REPLACE FUNCTION public.calcular_frequencia_aluno(p_aluno_id uuid, p_turma_id uuid DEFAULT NULL::uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_presentes INT := 0;
  v_ausentes INT := 0;
  v_justificados INT := 0;
  v_nao_registrados INT := 0;
  v_total_concluidas INT := 0;
  v_base INT := 0;
  v_porcentagem NUMERIC;
  v_role public.user_role;
  v_caller_aluno_id UUID;
  v_caller_prof_id UUID;
BEGIN
  v_role := public.get_auth_role();

  IF v_role IS NULL AND auth.uid() IS NULL AND session_user = 'postgres' THEN
    v_role := 'admin'::public.user_role;
  END IF;

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'ACESSO_NEGADO: Perfil inativo ou inexistente.';
  END IF;

  IF v_role = 'aluno' THEN
    v_caller_aluno_id := public.get_current_aluno_id();
    IF v_caller_aluno_id != p_aluno_id THEN
      RAISE EXCEPTION 'ACESSO_NEGADO: O aluno so pode consultar a propria frequencia.';
    END IF;
  END IF;

  IF v_role = 'professor' THEN
    v_caller_prof_id := public.get_current_professor_id();
    IF NOT EXISTS (
      SELECT 1 FROM public.aulas a
      JOIN public.presencas_aulas pa ON pa.aula_id = a.id
      WHERE a.professor_id = v_caller_prof_id
        AND pa.aluno_id = p_aluno_id
    ) AND NOT (
      p_turma_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.turmas t
        WHERE t.id = p_turma_id AND t.professor_id = v_caller_prof_id
      )
    ) THEN
      RAISE EXCEPTION 'ACESSO_NEGADO: O professor nao possui vinculo com este aluno.';
    END IF;
  END IF;

  SELECT
    COALESCE(COUNT(*) FILTER (WHERE pa.status = 'presente'), 0),
    COALESCE(COUNT(*) FILTER (WHERE pa.status = 'ausente'), 0),
    COALESCE(COUNT(*) FILTER (WHERE pa.status = 'justificado'), 0),
    COALESCE(COUNT(*) FILTER (WHERE pa.status = 'nao_registrado'), 0),
    COALESCE(COUNT(DISTINCT a.id), 0)
  INTO
    v_presentes,
    v_ausentes,
    v_justificados,
    v_nao_registrados,
    v_total_concluidas
  FROM public.presencas_aulas pa
  JOIN public.aulas a ON a.id = pa.aula_id
  JOIN public.matriculas_turmas m ON m.turma_id = a.turma_id AND m.aluno_id = pa.aluno_id
  WHERE pa.aluno_id = p_aluno_id
    AND a.status = 'concluida'
    AND (
      public.matricula_cobre_aula(
        m.status,
        m.matriculado_em,
        m.encerrado_em,
        a.inicio_em,
        a.status
      )
      OR (
        m.status = 'ativa'
        AND m.encerrado_em IS NULL
        AND pa.status IN ('presente', 'ausente', 'justificado')
      )
    )
    AND (p_turma_id IS NULL OR a.turma_id = p_turma_id);

  v_base := v_presentes + v_ausentes;

  IF v_base > 0 THEN
    v_porcentagem := ROUND((v_presentes::numeric / v_base::numeric) * 100, 2);
  ELSE
    v_porcentagem := NULL;
  END IF;

  RETURN jsonb_build_object(
    'totalAulasConcluidas', v_total_concluidas,
    'presentes', v_presentes,
    'totalPresentes', v_presentes,
    'ausentes', v_ausentes,
    'totalAusentes', v_ausentes,
    'justificados', v_justificados,
    'totalJustificados', v_justificados,
    'naoRegistrados', v_nao_registrados,
    'porcentagem', v_porcentagem,
    'formulaExplicativa', 'Presentes / (Presentes + Ausentes) * 100 (Faltas justificadas e nao registrados nao penalizam o percentual)'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.calcular_frequencia_aluno(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.calcular_frequencia_aluno(UUID, UUID) TO authenticated, service_role;

-- 9. Verificação de conflito de horário de alunos da turma
CREATE OR REPLACE FUNCTION public.check_conflito_horario_alunos_turma(
  p_turma_id uuid,
  p_inicio timestamp with time zone,
  p_fim timestamp with time zone,
  p_ignorar_aula_id uuid DEFAULT NULL::uuid
)
RETURNS TABLE(aluno_id uuid, aluno_nome text, outra_turma_nome text, aula_id uuid, inicio_em timestamp with time zone, fim_em timestamp with time zone)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
  SELECT al.id, al.nome_completo, t2.nome, a2.id, a2.inicio_em, a2.fim_em
  FROM public.matriculas_turmas m1
  JOIN public.alunos al ON al.id = m1.aluno_id
  JOIN public.matriculas_turmas m2 ON m2.aluno_id = m1.aluno_id AND m2.turma_id != p_turma_id
  JOIN public.turmas t2 ON t2.id = m2.turma_id
  JOIN public.aulas a2 ON a2.turma_id = t2.id
  WHERE m1.turma_id = p_turma_id
    AND public.matricula_cobre_aula(m1.status, m1.matriculado_em, m1.encerrado_em, p_inicio, 'agendada')
    AND public.matricula_cobre_aula(m2.status, m2.matriculado_em, m2.encerrado_em, a2.inicio_em, a2.status)
    AND a2.status != 'cancelada'
    AND (p_ignorar_aula_id IS NULL OR a2.id != p_ignorar_aula_id)
    AND (a2.inicio_em < p_fim AND a2.fim_em > p_inicio);
$function$;

REVOKE ALL ON FUNCTION public.check_conflito_horario_alunos_turma(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_conflito_horario_alunos_turma(UUID, TIMESTAMPTZ, TIMESTAMPTZ, UUID) TO authenticated, service_role;

-- 10. Trigger check_aula_integridade (locks alinhados à mesma regra de cobertura)
CREATE OR REPLACE FUNCTION public.check_aula_integridade()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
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
  IF TG_OP = 'UPDATE' AND OLD.status = 'concluida' THEN
    IF NEW.status != 'concluida' THEN
      RAISE EXCEPTION 'AULA_CONCLUIDA_IMUTAVEL: Nao e permitido alterar o status de uma aula ja concluida.';
    END IF;
    IF NEW.turma_id != OLD.turma_id OR NEW.professor_id != OLD.professor_id OR NEW.inicio_em != OLD.inicio_em OR NEW.fim_em != OLD.fim_em THEN
      RAISE EXCEPTION 'AULA_CONCLUIDA_IMUTAVEL: Os dados estruturais (turma, professor, inicio e fim) de uma aula concluida sao imutaveis.';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.status = 'cancelada' THEN
    IF NEW.status != 'cancelada' THEN
      RAISE EXCEPTION 'AULA_CANCELADA_IMUTAVEL: Nao e permitido alterar o status de uma aula cancelada.';
    END IF;
    IF NEW.turma_id != OLD.turma_id OR NEW.professor_id != OLD.professor_id OR NEW.inicio_em != OLD.inicio_em OR NEW.fim_em != OLD.fim_em THEN
      RAISE EXCEPTION 'AULA_CANCELADA_IMUTAVEL: Os dados estruturais de uma aula cancelada sao imutaveis.';
    END IF;
  END IF;

  IF NEW.fim_em <= NEW.inicio_em THEN
    RAISE EXCEPTION 'HORARIO_INVALIDO: O termino da aula deve ser posterior ao inicio.';
  END IF;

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

  IF NEW.status = 'cancelada' THEN
    RETURN NEW;
  END IF;

  SELECT status INTO v_prof_status FROM public.professores WHERE id = NEW.professor_id;
  IF v_prof_status IS NULL OR v_prof_status != 'ativo' THEN
    RAISE EXCEPTION 'PROFESSOR_INATIVO: O professor deve estar com status ativo.';
  END IF;

  SELECT status INTO v_turma_status FROM public.turmas WHERE id = NEW.turma_id;
  IF v_turma_status IS NULL OR v_turma_status NOT IN ('formacao', 'ativa', 'em_andamento') THEN
    RAISE EXCEPTION 'TURMA_INATIVA: A turma deve estar em status formacao, ativa ou em andamento.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('lock_professor_' || NEW.professor_id::text));
  PERFORM pg_advisory_xact_lock(hashtext('lock_turma_' || NEW.turma_id::text));

  FOR v_aluno_lock_id IN
    SELECT aluno_id
    FROM public.matriculas_turmas
    WHERE turma_id = NEW.turma_id
      AND status != 'cancelada'
      AND public.matricula_cobre_aula(status, matriculado_em, encerrado_em, NEW.inicio_em, NEW.status)
    ORDER BY aluno_id ASC
  LOOP
    PERFORM pg_advisory_xact_lock(hashtext('lock_aluno_' || v_aluno_lock_id::text));
  END LOOP;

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
$function$;

-- 11. Atualiza matricular_aluno_turma para inicializar chamadas de aulas já agendadas da turma
CREATE OR REPLACE FUNCTION public.matricular_aluno_turma(p_turma_id uuid, p_aluno_id uuid, p_motivo text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_turma RECORD;
  v_aluno RECORD;
  v_contagem_ativas INTEGER;
  v_nova_matricula_id UUID;
  v_caller_role public.user_role;
  v_caller_uid UUID;
  v_aula_agendada RECORD;
BEGIN
  v_caller_uid := auth.uid();
  IF v_caller_uid IS NOT NULL THEN
    v_caller_role := public.get_auth_role();
    IF v_caller_role <> 'admin' THEN
      RAISE EXCEPTION 'Acesso negado: apenas administradores ativos podem matricular discentes em turmas.';
    END IF;
  END IF;

  SELECT * INTO v_turma
  FROM public.turmas
  WHERE id = p_turma_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Turma não encontrada (ID: %).', p_turma_id;
  END IF;

  IF v_turma.status = 'encerrada' THEN
    RAISE EXCEPTION 'Não é permitido matricular alunos em uma turma encerrada.';
  END IF;

  SELECT * INTO v_aluno
  FROM public.alunos
  WHERE id = p_aluno_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aluno não encontrado (ID: %).', p_aluno_id;
  END IF;

  IF v_aluno.status <> 'ativo' THEN
    RAISE EXCEPTION 'O discente "%" está inativo. Apenas alunos com matrícula ativa podem ser vinculados.', v_aluno.nome_completo;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.matriculas_turmas
    WHERE turma_id = p_turma_id
      AND aluno_id = p_aluno_id
      AND status = 'ativa'
  ) THEN
    RAISE EXCEPTION 'Este discente já está matriculado nesta turma.';
  END IF;

  SELECT count(*) INTO v_contagem_ativas
  FROM public.matriculas_turmas
  WHERE turma_id = p_turma_id
    AND status = 'ativa';

  IF v_turma.modalidade = 'individual' AND v_contagem_ativas >= 1 THEN
    RAISE EXCEPTION 'Turma individual já atingiu a capacidade máxima (1 aluno).';
  END IF;

  IF v_turma.modalidade = 'grupo' AND v_contagem_ativas >= v_turma.capacidade THEN
    RAISE EXCEPTION 'A turma atingiu a capacidade máxima planejada (% alunos).', v_turma.capacidade;
  END IF;

  INSERT INTO public.matriculas_turmas (
    turma_id,
    aluno_id,
    status,
    matriculado_em,
    motivo_encerramento,
    criado_por
  ) VALUES (
    p_turma_id,
    p_aluno_id,
    'ativa',
    now(),
    p_motivo,
    v_caller_uid
  )
  RETURNING id INTO v_nova_matricula_id;

  -- Sincroniza chamada das aulas já agendadas para essa turma
  FOR v_aula_agendada IN
    SELECT id FROM public.aulas
    WHERE turma_id = p_turma_id
      AND status = 'agendada'
  LOOP
    PERFORM public.iniciar_chamada_aula(v_aula_agendada.id);
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'matricula_id', v_nova_matricula_id,
    'turma_id', p_turma_id,
    'aluno_id', p_aluno_id,
    'capacidade', v_turma.capacidade,
    'total_matriculados', v_contagem_ativas + 1,
    'modalidade', v_turma.modalidade
  );
END;
$function$;

-- 12. Backfill das chamadas em aberto para todas as aulas agendadas existentes
DO $$
DECLARE
  v_aula RECORD;
BEGIN
  FOR v_aula IN
    SELECT id FROM public.aulas WHERE status = 'agendada'
  LOOP
    PERFORM public.iniciar_chamada_aula(v_aula.id);
  END LOOP;
END;
$$;
