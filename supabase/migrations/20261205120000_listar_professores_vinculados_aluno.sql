-- ==============================================================================
-- Migration: RPC segura para aluno consultar professores vinculados às suas turmas/aulas
-- Retorna apenas dados públicos pedagógicos (sem email/telefone) apenas das
-- turmas e aulas em que o aluno autenticado possui vínculo ativo.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.listar_professores_vinculados_aluno(
  p_aluno_id UUID DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  nome_completo TEXT,
  avatar_url TEXT,
  biografia_pedagogica TEXT,
  idiomas_falados TEXT[],
  status TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_role TEXT;
  v_target_aluno_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Acesso negado: usuário não autenticado.';
  END IF;

  v_role := public.get_auth_role();

  IF v_role = 'aluno' THEN
    v_target_aluno_id := public.get_current_aluno_id();
    IF v_target_aluno_id IS NULL THEN
      RETURN;
    END IF;
    IF p_aluno_id IS NOT NULL AND p_aluno_id <> v_target_aluno_id THEN
      RAISE EXCEPTION 'Acesso negado: estudante não pode consultar professores de outro aluno.';
    END IF;
  ELSIF public.is_admin() THEN
    IF p_aluno_id IS NULL THEN
      RETURN QUERY
      SELECT
        p.id,
        p.nome_completo,
        p.avatar_url,
        p.biografia_pedagogica,
        p.idiomas_falados,
        p.status
      FROM public.professores p
      ORDER BY p.nome_completo ASC;
      RETURN;
    END IF;
    v_target_aluno_id := p_aluno_id;
  ELSE
    RETURN;
  END IF;

  RETURN QUERY
  SELECT DISTINCT
    p.id,
    p.nome_completo,
    p.avatar_url,
    p.biografia_pedagogica,
    p.idiomas_falados,
    p.status
  FROM public.professores p
  WHERE EXISTS (
    SELECT 1
    FROM public.turmas t
    JOIN public.matriculas_turmas mt ON mt.turma_id = t.id
    WHERE mt.aluno_id = v_target_aluno_id
      AND mt.status <> 'cancelada'
      AND (
        t.professor_id = p.id
        OR (t.professores_ids IS NOT NULL AND p.id = ANY(t.professores_ids))
      )
  )
  OR EXISTS (
    SELECT 1
    FROM public.aulas a
    JOIN public.turmas t ON t.id = a.turma_id
    JOIN public.matriculas_turmas mt ON mt.turma_id = t.id
    WHERE mt.aluno_id = v_target_aluno_id
      AND mt.status <> 'cancelada'
      AND a.professor_id = p.id
  )
  ORDER BY p.nome_completo ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.listar_professores_vinculados_aluno(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_professores_vinculados_aluno(UUID) TO authenticated, service_role;
