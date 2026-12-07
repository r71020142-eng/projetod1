-- Permite que administradores/Mestre visualizem e pré-visualizem as atividades
-- na biblioteca de /aluno/atividades mesmo quando não há aluno vinculado em perfis.aluno_id
-- (mantendo bloqueio estrito para usuários não-admin sem aluno_id).

CREATE OR REPLACE FUNCTION public.listar_atividades_aluno()
RETURNS TABLE (
  id UUID,
  titulo TEXT,
  descricao TEXT,
  instrucoes TEXT,
  tipo TEXT,
  nivel TEXT,
  categoria TEXT,
  imagem_capa_url TEXT,
  texto_conteudo TEXT,
  audio_url TEXT,
  audio_nome TEXT,
  audio_duracao_segundos INT,
  questoes JSONB,
  vocabulario_destacado JSONB,
  dica_pedagogica TEXT,
  tempo_estimado_minutos INT,
  data_publicacao TIMESTAMPTZ,
  versao INT,
  limite_tentativas INT,
  destino_tipo TEXT,
  destino_turma_id UUID,
  destino_aluno_id UUID,
  professor_nome TEXT,
  tentativas_realizadas INT,
  tentativas_extras INT,
  tentativas_restantes INT,
  melhor_nota NUMERIC,
  melhor_percentual INT,
  ultima_nota NUMERIC,
  status_aluno TEXT,
  tentativa_ativa_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_aluno_id UUID;
  v_aluno_text TEXT;
BEGIN
  v_aluno_id := public.get_current_aluno_id();
  IF v_aluno_id IS NULL THEN
    IF public.is_admin() THEN
      v_aluno_id := auth.uid();
    ELSE
      RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
    END IF;
  END IF;
  v_aluno_text := v_aluno_id::text;

  RETURN QUERY
  WITH stats AS (
    SELECT
      t.exercicio_id,
      count(*) FILTER (WHERE t.status = 'concluida')::INT AS concluidas_cnt,
      max(t.nota_final) FILTER (WHERE t.status = 'concluida') AS max_nota,
      max(t.percentual_aproveitamento) FILTER (WHERE t.status = 'concluida') AS max_perc,
      (ARRAY_AGG(t.nota_final ORDER BY t.created_at DESC) FILTER (WHERE t.status = 'concluida'))[1] AS last_nota,
      (ARRAY_AGG(t.id ORDER BY t.created_at DESC) FILTER (WHERE t.status = 'em_andamento'))[1] AS active_id
    FROM public.tentativas_exercicios t
    WHERE t.aluno_id = v_aluno_text
    GROUP BY t.exercicio_id
  ),
  extras AS (
    SELECT
      ta.exercicio_id,
      coalesce(sum(ta.quantidade), 0)::INT AS total_extras
    FROM public.tentativas_adicionais_atividades ta
    WHERE ta.aluno_id = v_aluno_text
    GROUP BY ta.exercicio_id
  )
  SELECT
    e.id,
    e.titulo,
    e.descricao,
    e.instrucoes,
    e.tipo,
    e.nivel,
    e.categoria,
    e.imagem_capa_url,
    e.texto_conteudo,
    e.audio_url,
    e.audio_nome,
    e.audio_duracao_segundos,
    public.sanitizar_questoes_aluno(e.questoes) AS questoes,
    coalesce(e.vocabulario_destacado, '[]'::jsonb) AS vocabulario_destacado,
    e.dica_pedagogica,
    e.tempo_estimado_minutos,
    e.data_publicacao,
    e.versao,
    coalesce(e.limite_tentativas, 3) AS limite_tentativas,
    e.destino_tipo,
    e.destino_turma_id,
    e.destino_aluno_id,
    e.professor_nome,
    coalesce(s.concluidas_cnt, 0) AS tentativas_realizadas,
    coalesce(ex.total_extras, 0) AS tentativas_extras,
    GREATEST(0, (coalesce(e.limite_tentativas, 3) + coalesce(ex.total_extras, 0)) - coalesce(s.concluidas_cnt, 0)) AS tentativas_restantes,
    coalesce(s.max_nota, 0) AS melhor_nota,
    coalesce(s.max_perc, 0) AS melhor_percentual,
    coalesce(s.last_nota, 0) AS ultima_nota,
    CASE
      WHEN s.active_id IS NOT NULL THEN 'em_andamento'
      WHEN coalesce(s.concluidas_cnt, 0) > 0 THEN 'concluida'
      ELSE 'pendente'
    END AS status_aluno,
    s.active_id AS tentativa_ativa_id
  FROM public.exercicios_interativos e
  LEFT JOIN stats s ON s.exercicio_id = e.id
  LEFT JOIN extras ex ON ex.exercicio_id = e.id
  WHERE e.status = 'publicado'
    AND coalesce(e.data_publicacao, e.created_at) <= timezone('utc'::text, now())
    AND public.aluno_has_access_to_exercicio(e.destino_tipo, e.destino_turma_id, e.destino_aluno_id)
  ORDER BY e.created_at DESC;
END;
$$;

CREATE OR REPLACE FUNCTION public.obter_detalhes_atividade_aluno(p_id UUID)
RETURNS TABLE (
  id UUID,
  titulo TEXT,
  descricao TEXT,
  instrucoes TEXT,
  tipo TEXT,
  nivel TEXT,
  categoria TEXT,
  imagem_capa_url TEXT,
  texto_conteudo TEXT,
  audio_url TEXT,
  audio_nome TEXT,
  audio_duracao_segundos INT,
  questoes JSONB,
  vocabulario_destacado JSONB,
  dica_pedagogica TEXT,
  tempo_estimado_minutos INT,
  nota_maxima NUMERIC,
  nota_minima_aprovacao NUMERIC,
  data_publicacao TIMESTAMPTZ,
  versao INT,
  limite_tentativas INT,
  destino_tipo TEXT,
  destino_turma_id UUID,
  destino_aluno_id UUID,
  professor_nome TEXT,
  tentativas_realizadas INT,
  tentativas_extras INT,
  tentativas_restantes INT,
  melhor_nota NUMERIC,
  status_aluno TEXT,
  tentativa_ativa_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_aluno_id UUID;
  v_aluno_text TEXT;
BEGIN
  v_aluno_id := public.get_current_aluno_id();
  IF v_aluno_id IS NULL THEN
    IF public.is_admin() THEN
      v_aluno_id := auth.uid();
    ELSE
      RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
    END IF;
  END IF;
  v_aluno_text := v_aluno_id::text;

  RETURN QUERY
  WITH stats AS (
    SELECT
      count(*) FILTER (WHERE t.status = 'concluida')::INT AS concluidas_cnt,
      max(t.nota_final) FILTER (WHERE t.status = 'concluida') AS max_nota,
      (ARRAY_AGG(t.id ORDER BY t.created_at DESC) FILTER (WHERE t.status = 'em_andamento'))[1] AS active_id
    FROM public.tentativas_exercicios t
    WHERE t.exercicio_id = p_id AND t.aluno_id = v_aluno_text
  ),
  extras AS (
    SELECT
      coalesce(sum(ta.quantidade), 0)::INT AS total_extras
    FROM public.tentativas_adicionais_atividades ta
    WHERE ta.exercicio_id = p_id AND ta.aluno_id = v_aluno_text
  )
  SELECT
    e.id,
    e.titulo,
    e.descricao,
    e.instrucoes,
    e.tipo,
    e.nivel,
    e.categoria,
    e.imagem_capa_url,
    e.texto_conteudo,
    e.audio_url,
    e.audio_nome,
    e.audio_duracao_segundos,
    public.sanitizar_questoes_aluno(e.questoes) AS questoes,
    coalesce(e.vocabulario_destacado, '[]'::jsonb) AS vocabulario_destacado,
    e.dica_pedagogica,
    e.tempo_estimado_minutos,
    e.nota_maxima,
    e.nota_minima_aprovacao,
    e.data_publicacao,
    e.versao,
    coalesce(e.limite_tentativas, 3) AS limite_tentativas,
    e.destino_tipo,
    e.destino_turma_id,
    e.destino_aluno_id,
    e.professor_nome,
    coalesce(s.concluidas_cnt, 0) AS tentativas_realizadas,
    coalesce(ex.total_extras, 0) AS tentativas_extras,
    GREATEST(0, (coalesce(e.limite_tentativas, 3) + coalesce(ex.total_extras, 0)) - coalesce(s.concluidas_cnt, 0)) AS tentativas_restantes,
    coalesce(s.max_nota, 0) AS melhor_nota,
    CASE
      WHEN s.active_id IS NOT NULL THEN 'em_andamento'
      WHEN coalesce(s.concluidas_cnt, 0) > 0 THEN 'concluida'
      ELSE 'pendente'
    END AS status_aluno,
    s.active_id AS tentativa_ativa_id
  FROM public.exercicios_interativos e
  LEFT JOIN stats s ON true
  LEFT JOIN extras ex ON true
  WHERE e.id = p_id
    AND e.status = 'publicado'
    AND coalesce(e.data_publicacao, e.created_at) <= timezone('utc'::text, now())
    AND public.aluno_has_access_to_exercicio(e.destino_tipo, e.destino_turma_id, e.destino_aluno_id)
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.iniciar_tentativa_atividade(p_exercicio_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_aluno_id UUID;
  v_aluno_text TEXT;
  v_aluno_nome TEXT;
  v_exercicio RECORD;
  v_tentativa_existente RECORD;
  v_tentativas_concluidas INT;
  v_tentativas_extras INT;
  v_limite_total INT;
  v_nova_id UUID;
  v_questoes_limpas JSONB;
BEGIN
  v_aluno_id := public.get_current_aluno_id();
  IF v_aluno_id IS NULL THEN
    IF public.is_admin() THEN
      v_aluno_id := auth.uid();
    ELSE
      RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
    END IF;
  END IF;
  v_aluno_text := v_aluno_id::text;

  SELECT coalesce(nome_completo, 'Aluno') INTO v_aluno_nome
  FROM public.perfis WHERE id = auth.uid();

  SELECT * INTO v_exercicio
  FROM public.exercicios_interativos
  WHERE id = p_exercicio_id
    AND status = 'publicado'
    AND coalesce(data_publicacao, created_at) <= timezone('utc'::text, now())
    AND public.aluno_has_access_to_exercicio(destino_tipo, destino_turma_id, destino_aluno_id);

  IF v_exercicio.id IS NULL THEN
    RAISE EXCEPTION 'Atividade não encontrada ou indisponível para este aluno.';
  END IF;

  SELECT * INTO v_tentativa_existente
  FROM public.tentativas_exercicios
  WHERE exercicio_id = p_exercicio_id
    AND aluno_id = v_aluno_text
    AND status = 'em_andamento'
  ORDER BY created_at DESC
  LIMIT 1;

  IF v_tentativa_existente.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'id', v_tentativa_existente.id,
      'exercicio_id', v_tentativa_existente.exercicio_id,
      'numero_tentativa', v_tentativa_existente.numero_tentativa,
      'status', v_tentativa_existente.status,
      'respostas_salvas', coalesce(v_tentativa_existente.respostas_salvas, '{}'::jsonb),
      'tempo_gasto_segundos', coalesce(v_tentativa_existente.tempo_gasto_segundos, 0),
      'questoes', public.sanitizar_questoes_aluno(v_exercicio.questoes),
      'iniciada_em', v_tentativa_existente.iniciada_em
    );
  END IF;

  SELECT count(*)::INT INTO v_tentativas_concluidas
  FROM public.tentativas_exercicios
  WHERE exercicio_id = p_exercicio_id
    AND aluno_id = v_aluno_text
    AND status = 'concluida';

  SELECT coalesce(sum(quantidade), 0)::INT INTO v_tentativas_extras
  FROM public.tentativas_adicionais_atividades
  WHERE exercicio_id = p_exercicio_id
    AND aluno_id = v_aluno_text;

  v_limite_total := coalesce(v_exercicio.limite_tentativas, 3) + v_tentativas_extras;

  IF v_tentativas_concluidas >= v_limite_total THEN
    RAISE EXCEPTION 'LIMITE_TENTATIVAS_ATINGIDO: Você já utilizou todas as % tentativas disponíveis para esta atividade.', v_limite_total;
  END IF;

  v_questoes_limpas := public.sanitizar_questoes_aluno(v_exercicio.questoes);
  v_nova_id := gen_random_uuid();

  INSERT INTO public.tentativas_exercicios (
    id,
    exercicio_id,
    exercicio_titulo,
    exercicio_tipo,
    exercicio_nivel,
    versao_exercicio,
    aluno_id,
    aluno_nome,
    numero_tentativa,
    iniciada_em,
    tempo_gasto_segundos,
    status,
    respostas,
    respostas_salvas,
    questoes_snapshot,
    total_questoes,
    total_acertos,
    total_erros,
    pontos_obtidos,
    pontos_totais,
    nota_final,
    percentual_aproveitamento,
    aprovado,
    politica_gabarito
  ) VALUES (
    v_nova_id,
    v_exercicio.id,
    v_exercicio.titulo,
    v_exercicio.tipo,
    v_exercicio.nivel,
    v_exercicio.versao,
    v_aluno_text,
    v_aluno_nome,
    v_tentativas_concluidas + 1,
    timezone('utc'::text, now()),
    0,
    'em_andamento',
    '[]'::jsonb,
    '{}'::jsonb,
    v_questoes_limpas,
    jsonb_array_length(v_questoes_limpas),
    0,
    0,
    0,
    coalesce(v_exercicio.nota_maxima, 10.0),
    0,
    0,
    false,
    coalesce(v_exercicio.politica_gabarito, 'apos_tentativa')
  );

  RETURN jsonb_build_object(
    'id', v_nova_id,
    'exercicio_id', v_exercicio.id,
    'numero_tentativa', v_tentativas_concluidas + 1,
    'status', 'em_andamento',
    'respostas_salvas', '{}'::jsonb,
    'tempo_gasto_segundos', 0,
    'questoes', v_questoes_limpas,
    'iniciada_em', timezone('utc'::text, now())
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.salvar_progresso_tentativa_atividade(
  p_tentativa_id UUID,
  p_respostas JSONB,
  p_tempo_gasto_segundos INT DEFAULT 0
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_aluno_id UUID;
  v_aluno_text TEXT;
BEGIN
  v_aluno_id := public.get_current_aluno_id();
  IF v_aluno_id IS NULL THEN
    IF public.is_admin() THEN
      v_aluno_id := auth.uid();
    ELSE
      RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
    END IF;
  END IF;
  v_aluno_text := v_aluno_id::text;

  UPDATE public.tentativas_exercicios
  SET
    respostas_salvas = coalesce(p_respostas, '{}'::jsonb),
    tempo_gasto_segundos = GREATEST(tempo_gasto_segundos, coalesce(p_tempo_gasto_segundos, 0)),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_tentativa_id
    AND aluno_id = v_aluno_text
    AND status = 'em_andamento';

  RETURN FOUND;
END;
$$;

CREATE OR REPLACE FUNCTION public.concluir_tentativa_atividade(
  p_tentativa_id UUID,
  p_respostas JSONB,
  p_tempo_gasto_segundos INT DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_aluno_id UUID;
  v_aluno_text TEXT;
  v_tentativa RECORD;
  v_exercicio RECORD;
  v_questao JSONB;
  v_q_id TEXT;
  v_q_tipo TEXT;
  v_q_correta TEXT;
  v_q_explicacao TEXT;
  v_q_pontos NUMERIC;
  v_escolhida TEXT;
  v_acertou BOOLEAN;
  v_total_acertos INT := 0;
  v_total_erros INT := 0;
  v_pontos_obtidos NUMERIC := 0;
  v_pontos_totais NUMERIC := 0;
  v_nota_final NUMERIC := 0;
  v_percentual INT := 0;
  v_aprovado BOOLEAN := false;
  v_resultado_questoes JSONB := '[]'::jsonb;
  v_agora TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
  v_aluno_id := public.get_current_aluno_id();
  IF v_aluno_id IS NULL THEN
    IF public.is_admin() THEN
      v_aluno_id := auth.uid();
    ELSE
      RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
    END IF;
  END IF;
  v_aluno_text := v_aluno_id::text;

  SELECT * INTO v_tentativa
  FROM public.tentativas_exercicios
  WHERE id = p_tentativa_id
    AND aluno_id = v_aluno_text;

  IF v_tentativa.id IS NULL THEN
    RAISE EXCEPTION 'Tentativa não encontrada.';
  END IF;

  IF v_tentativa.status = 'concluida' THEN
    RAISE EXCEPTION 'TENTATIVA_JA_CONCLUIDA: Esta tentativa já foi enviada e corrigida.';
  END IF;

  SELECT * INTO v_exercicio
  FROM public.exercicios_interativos
  WHERE id = v_tentativa.exercicio_id;

  IF v_exercicio.id IS NULL THEN
    RAISE EXCEPTION 'Exercício de referência não encontrado.';
  END IF;

  FOR v_questao IN SELECT * FROM jsonb_array_elements(v_exercicio.questoes) LOOP
    v_q_id := v_questao->>'id';
    v_q_tipo := coalesce(v_questao->>'tipo', 'multipla_escolha');
    v_q_correta := coalesce(v_questao->>'alternativaCorretaId', v_questao->>'respostaCorreta');
    v_q_explicacao := coalesce(v_questao->>'explicacao', '');
    v_q_pontos := coalesce((v_questao->>'pontos')::numeric, 1.0);

    v_pontos_totais := v_pontos_totais + v_q_pontos;
    v_escolhida := p_respostas->>v_q_id;

    IF v_escolhida IS NOT NULL AND trim(v_escolhida) != '' AND lower(trim(v_escolhida)) = lower(trim(v_q_correta)) THEN
      v_acertou := true;
      v_total_acertos := v_total_acertos + 1;
      v_pontos_obtidos := v_pontos_obtidos + v_q_pontos;
    ELSE
      v_acertou := false;
      v_total_erros := v_total_erros + 1;
    END IF;

    v_resultado_questoes := v_resultado_questoes || jsonb_build_array(jsonb_build_object(
      'questaoId', v_q_id,
      'alternativaEscolhidaId', v_escolhida,
      'alternativaCorretaId', v_q_correta,
      'correta', v_acertou,
      'pontosObtidos', CASE WHEN v_acertou THEN v_q_pontos ELSE 0 END,
      'pontosTotais', v_q_pontos,
      'explicacao', v_q_explicacao
    ));
  END LOOP;

  IF v_pontos_totais > 0 THEN
    v_nota_final := round((v_pontos_obtidos / v_pontos_totais) * coalesce(v_exercicio.nota_maxima, 10.0), 2);
    v_percentual := round((v_pontos_obtidos / v_pontos_totais) * 100);
  ELSE
    v_nota_final := 0;
    v_percentual := 0;
  END IF;

  v_aprovado := (v_nota_final >= coalesce(v_exercicio.nota_minima_aprovacao, 7.0));

  UPDATE public.tentativas_exercicios
  SET
    status = 'concluida',
    concluida_em = v_agora,
    tempo_gasto_segundos = GREATEST(tempo_gasto_segundos, coalesce(p_tempo_gasto_segundos, 0)),
    total_acertos = v_total_acertos,
    total_erros = v_total_erros,
    pontos_obtidos = v_pontos_obtidos,
    pontos_totais = v_pontos_totais,
    nota_final = v_nota_final,
    percentual_aproveitamento = v_percentual,
    aprovado = v_aprovado,
    respostas = v_resultado_questoes,
    questoes_snapshot = v_exercicio.questoes,
    updated_at = v_agora
  WHERE id = p_tentativa_id;

  RETURN jsonb_build_object(
    'id', p_tentativa_id,
    'exercicio_id', v_exercicio.id,
    'status', 'concluida',
    'concluida_em', v_agora,
    'tempo_gasto_segundos', p_tempo_gasto_segundos,
    'total_questoes', jsonb_array_length(v_exercicio.questoes),
    'total_acertos', v_total_acertos,
    'total_erros', v_total_erros,
    'pontos_obtidos', v_pontos_obtidos,
    'pontos_totais', v_pontos_totais,
    'nota_final', v_nota_final,
    'percentual_aproveitamento', v_percentual,
    'percentual_acerto', v_percentual,
    'aprovado', v_aprovado,
    'respostas', v_resultado_questoes,
    'respostas_detalhadas', v_resultado_questoes
  );
END;
$$;
