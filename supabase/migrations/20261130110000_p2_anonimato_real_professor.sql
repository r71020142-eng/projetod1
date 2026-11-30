-- ==============================================================================
-- CORREÇÃO P2.1: ANONIMATO REAL DAS AVALIAÇÕES PARA O PROFESSOR
-- Data: 2026-11-30
-- ==============================================================================

-- 1. REMOVE A POLÍTICA QUE PERMITIA AO PROFESSOR CONSULTAR DIRETAMENTE A TABELA BASE
-- RLS em PostgreSQL filtra linhas e não colunas. Ao revogar o SELECT direto do professor,
-- qualquer tentativa de consulta direta a public.avaliacoes_aulas com token de professor
-- retornará zero linhas, impossibilitando a exposição de aluno_id ou campos administrativos.
DROP POLICY IF EXISTS professor_select_avaliacoes_aulas ON public.avaliacoes_aulas;

-- 2. CRIAÇÃO DA RPC SANITIZADA: listar_avaliacoes_professor
-- Esta RPC é a única via autorizada para o professor acessar suas avaliações pós-aula.
-- O retorno possui contrato estrito sem aluno_id, sem dados do aluno e sem campos internos.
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
  v_professor_id UUID;
BEGIN
  -- 1. Valida autenticação
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Acesso não autenticado';
  END IF;

  -- 2. Valida papel e status do professor ativo
  SELECT p.role::text INTO v_role
  FROM public.perfis p
  WHERE p.id = v_user_id AND p.status = 'ativo';

  IF v_role IS NULL OR v_role != 'professor' THEN
    RAISE EXCEPTION 'Acesso restrito a professores ativos';
  END IF;

  -- 3. Resolve o professor_id estritamente pela sessão atual
  v_professor_id := public.get_current_professor_id();
  IF v_professor_id IS NULL THEN
    RAISE EXCEPTION 'Registro de docente ativo não localizado para a sessão';
  END IF;

  -- 4. Retorna exclusivamente avaliações das aulas do professor logado
  -- Exclui avaliações invalidadas e NUNCA inclui aluno_id ou dados administrativos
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

-- 3. PERMISSÕES DE EXECUÇÃO DA RPC
REVOKE ALL ON FUNCTION public.listar_avaliacoes_professor() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_avaliacoes_professor() TO authenticated, service_role;
