-- ==============================================================================
-- MIGRAÇÃO: 20261212180000_grammar_modo_imediato.sql
--
-- Habilita verificação imediata segura questão-a-questão para exercícios de
-- Gramática (politica_gabarito = 'imediato') sem expor o gabarito antes de o
-- aluno selecionar uma alternativa.
-- ==============================================================================

-- 1. Atualiza iniciar_tentativa_atividade para expor politica_gabarito e
--    respostas já corrigidas quando retomando tentativa imediata.
CREATE OR REPLACE FUNCTION public.iniciar_tentativa_atividade(p_exercicio_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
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
  v_politica TEXT;
  v_parciais JSONB := '{}'::jsonb;
  v_q JSONB;
  v_qid TEXT;
  v_resp TEXT;
  v_correta TEXT;
  v_exp TEXT;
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
    v_politica := coalesce(v_tentativa_existente.politica_gabarito, v_exercicio.politica_gabarito, 'apos_tentativa');

    IF v_politica = 'imediato' AND v_tentativa_existente.respostas_salvas IS NOT NULL THEN
      FOR v_q IN SELECT * FROM jsonb_array_elements(coalesce(v_exercicio.questoes, '[]'::jsonb)) LOOP
        v_qid := v_q->>'id';
        v_resp := v_tentativa_existente.respostas_salvas->>v_qid;
        IF v_resp IS NOT NULL AND trim(v_resp) != '' THEN
          v_correta := coalesce(v_q->>'alternativaCorretaId', v_q->>'respostaCorreta', '');
          v_exp := coalesce(v_q->>'explicacao', '');
          v_parciais := v_parciais || jsonb_build_object(
            v_qid,
            jsonb_build_object(
              'questaoId', v_qid,
              'alternativaEscolhidaId', v_resp,
              'alternativaCorretaId', v_correta,
              'correta', lower(trim(v_resp)) = lower(trim(v_correta)),
              'explicacao', v_exp
            )
          );
        END IF;
      END LOOP;
    END IF;

    RETURN jsonb_build_object(
      'id', v_tentativa_existente.id,
      'exercicio_id', v_tentativa_existente.exercicio_id,
      'numero_tentativa', v_tentativa_existente.numero_tentativa,
      'status', v_tentativa_existente.status,
      'respostas_salvas', coalesce(v_tentativa_existente.respostas_salvas, '{}'::jsonb),
      'respostas_corrigidas_parciais', v_parciais,
      'politica_gabarito', v_politica,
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
  v_politica := coalesce(v_exercicio.politica_gabarito, 'apos_tentativa');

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
    v_politica
  );

  RETURN jsonb_build_object(
    'id', v_nova_id,
    'exercicio_id', v_exercicio.id,
    'numero_tentativa', v_tentativas_concluidas + 1,
    'status', 'em_andamento',
    'respostas_salvas', '{}'::jsonb,
    'respostas_corrigidas_parciais', '{}'::jsonb,
    'politica_gabarito', v_politica,
    'tempo_gasto_segundos', 0,
    'questoes', v_questoes_limpas,
    'iniciada_em', timezone('utc'::text, now())
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.iniciar_tentativa_atividade(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.iniciar_tentativa_atividade(UUID) TO authenticated, service_role;

-- 2. RPC segura para checar 1 questão no momento do clique (somente politica_gabarito = 'imediato')
CREATE OR REPLACE FUNCTION public.verificar_resposta_exercicio_imediato(
  p_tentativa_id uuid,
  p_questao_id text,
  p_alternativa_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
#variable_conflict use_column
DECLARE
  v_aluno_id UUID;
  v_aluno_text TEXT;
  v_tentativa RECORD;
  v_exercicio RECORD;
  v_q JSONB;
  v_encontrada JSONB := NULL;
  v_correta_id TEXT;
  v_explicacao TEXT;
  v_acertou BOOLEAN := false;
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

  IF v_tentativa.status != 'em_andamento' THEN
    RAISE EXCEPTION 'TENTATIVA_JA_CONCLUIDA: Esta tentativa já foi encerrada.';
  END IF;

  IF coalesce(v_tentativa.politica_gabarito, 'apos_tentativa') != 'imediato' THEN
    RAISE EXCEPTION 'FEEDBACK_IMEDIATO_INDISPONIVEL: Esta atividade exibe o gabarito somente após o envio final.';
  END IF;

  SELECT * INTO v_exercicio
  FROM public.exercicios_interativos
  WHERE id = v_tentativa.exercicio_id;

  IF v_exercicio.id IS NULL THEN
    RAISE EXCEPTION 'Exercício não encontrado.';
  END IF;

  FOR v_q IN SELECT * FROM jsonb_array_elements(coalesce(v_exercicio.questoes, '[]'::jsonb)) LOOP
    IF (v_q->>'id') = p_questao_id THEN
      v_encontrada := v_q;
      EXIT;
    END IF;
  END LOOP;

  IF v_encontrada IS NULL THEN
    RAISE EXCEPTION 'Questão não encontrada neste exercício.';
  END IF;

  v_correta_id := coalesce(v_encontrada->>'alternativaCorretaId', v_encontrada->>'respostaCorreta', '');
  v_explicacao := coalesce(v_encontrada->>'explicacao', '');
  v_acertou := (
    p_alternativa_id IS NOT NULL
    AND trim(p_alternativa_id) != ''
    AND lower(trim(p_alternativa_id)) = lower(trim(v_correta_id))
  );

  UPDATE public.tentativas_exercicios
  SET
    respostas_salvas = jsonb_set(
      coalesce(respostas_salvas, '{}'::jsonb),
      ARRAY[p_questao_id],
      to_jsonb(p_alternativa_id),
      true
    ),
    updated_at = timezone('utc'::text, now())
  WHERE id = p_tentativa_id;

  RETURN jsonb_build_object(
    'questaoId', p_questao_id,
    'alternativaEscolhidaId', p_alternativa_id,
    'alternativaCorretaId', v_correta_id,
    'correta', v_acertou,
    'explicacao', v_explicacao
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.verificar_resposta_exercicio_imediato(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verificar_resposta_exercicio_imediato(UUID, TEXT, TEXT) TO authenticated, service_role;
