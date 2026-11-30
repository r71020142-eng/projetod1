-- ==============================================================================
-- ETAPA E1: BIBLIOTECA DE ATIVIDADES INTERATIVAS
-- Data: 2026-11-30
-- ==============================================================================

-- 1. ADIÇÃO DE COLUNAS ADITIVAS EM public.exercicios_interativos
ALTER TABLE public.exercicios_interativos
  ADD COLUMN IF NOT EXISTS imagem_capa_url TEXT,
  ADD COLUMN IF NOT EXISTS vocabulario_destacado JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS dica_pedagogica TEXT,
  ADD COLUMN IF NOT EXISTS data_publicacao TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
  ADD COLUMN IF NOT EXISTS atividade_origem_id UUID REFERENCES public.exercicios_interativos(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS limite_tentativas INT DEFAULT 3;

-- Atualiza data_publicacao para registros existentes que estejam nulos
UPDATE public.exercicios_interativos
SET data_publicacao = created_at
WHERE data_publicacao IS NULL;

-- 2. ADIÇÃO DE COLUNAS ADITIVAS EM public.tentativas_exercicios
ALTER TABLE public.tentativas_exercicios
  ADD COLUMN IF NOT EXISTS respostas_salvas JSONB DEFAULT '{}'::jsonb;

-- 3. TABELA DE TENTATIVAS ADICIONAIS LIBERADAS PELO PROFESSOR
CREATE TABLE IF NOT EXISTS public.tentativas_adicionais_atividades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exercicio_id UUID NOT NULL REFERENCES public.exercicios_interativos(id) ON DELETE CASCADE,
  aluno_id TEXT NOT NULL,
  professor_id UUID NOT NULL,
  quantidade INT NOT NULL DEFAULT 1,
  justificativa TEXT NOT NULL,
  concedida_em TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_tentativas_adicionais_exercicio_aluno 
  ON public.tentativas_adicionais_atividades(exercicio_id, aluno_id);

-- 4. TABELA DE CATEGORIAS DE ATIVIDADES
CREATE TABLE IF NOT EXISTS public.categorias_atividades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  descricao TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  ordem INT DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Inserção das categorias iniciais solicitadas
INSERT INTO public.categorias_atividades (nome, ordem)
VALUES
  ('Cotidiano', 1),
  ('Viagens', 2),
  ('Negócios', 3),
  ('Conversação', 4),
  ('Vocabulário', 5),
  ('Compreensão de texto', 6),
  ('Compreensão auditiva', 7),
  ('Pronúncia', 8),
  ('Cultura', 9),
  ('Preparação profissional', 10)
ON CONFLICT (nome) DO NOTHING;

-- 5. FUNÇÃO PURA DE SANITIZAÇÃO DE QUESTÕES (GABARITO NUNCA VAZA ANTES DO ENVIO)
CREATE OR REPLACE FUNCTION public.sanitizar_questoes_aluno(p_questoes JSONB)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_elem JSONB;
  v_sanitizado JSONB := '[]'::jsonb;
  v_limpo JSONB;
BEGIN
  IF p_questoes IS NULL OR jsonb_typeof(p_questoes) != 'array' THEN
    RETURN '[]'::jsonb;
  END IF;

  FOR v_elem IN SELECT * FROM jsonb_array_elements(p_questoes) LOOP
    -- Remove estritamente colunas de gabarito e explicação
    v_limpo := v_elem - 'alternativaCorretaId' - 'respostaCorreta' - 'resposta_correta' - 'explicacao' - 'gabarito' - 'comentarioGabarito';
    v_sanitizado := v_sanitizado || jsonb_build_array(v_limpo);
  END LOOP;

  RETURN v_sanitizado;
END;
$$;

-- 6. FUNÇÃO DE VERIFICAÇÃO DE ACESSO DO ALUNO À ATIVIDADE
CREATE OR REPLACE FUNCTION public.aluno_has_access_to_exercicio(
  p_destino_tipo TEXT,
  p_destino_turma_id UUID,
  p_destino_aluno_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_aluno_id UUID;
BEGIN
  IF public.is_admin() THEN
    RETURN true;
  END IF;

  v_aluno_id := public.get_current_aluno_id();
  IF v_aluno_id IS NULL THEN
    RETURN false;
  END IF;

  -- 1. Destino geral
  IF p_destino_tipo = 'geral' OR p_destino_tipo IS NULL THEN
    RETURN true;
  END IF;

  -- 2. Destino turma
  IF p_destino_tipo = 'turma' AND p_destino_turma_id IS NOT NULL THEN
    RETURN EXISTS (
      SELECT 1 FROM public.matriculas_turmas mt
      WHERE mt.turma_id = p_destino_turma_id
        AND mt.aluno_id = v_aluno_id
        AND mt.status != 'cancelada'
    );
  END IF;

  -- 3. Destino aluno específico
  IF p_destino_tipo = 'aluno' AND p_destino_aluno_id IS NOT NULL THEN
    RETURN (p_destino_aluno_id = v_aluno_id);
  END IF;

  RETURN false;
END;
$$;

-- 7. RPC SEGURA: listar_atividades_aluno
-- Retorna todas as atividades às quais o aluno logado possui acesso, com gabarito mascarado e métricas próprias.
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
    RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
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

-- 8. RPC SEGURA: obter_detalhes_atividade_aluno
-- Retorna os dados completos de uma atividade específica sanitizada para realização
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
    RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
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

-- 9. RPC SEGURA: iniciar_tentativa_atividade
-- Inicia ou recupera uma tentativa em andamento com validação estrita de limite e sem gabarito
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
    RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
  END IF;
  v_aluno_text := v_aluno_id::text;

  SELECT coalesce(nome_completo, 'Aluno') INTO v_aluno_nome
  FROM public.perfis WHERE id = auth.uid();

  -- Localiza e valida o exercício
  SELECT * INTO v_exercicio
  FROM public.exercicios_interativos
  WHERE id = p_exercicio_id
    AND status = 'publicado'
    AND coalesce(data_publicacao, created_at) <= timezone('utc'::text, now())
    AND public.aluno_has_access_to_exercicio(destino_tipo, destino_turma_id, destino_aluno_id);

  IF v_exercicio.id IS NULL THEN
    RAISE EXCEPTION 'Atividade não encontrada ou indisponível para este aluno.';
  END IF;

  -- 1. Verifica se já existe tentativa em andamento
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

  -- 2. Valida limite de tentativas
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

  -- 3. Cria nova tentativa com questões rigorosamente sem gabarito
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

-- 10. RPC SEGURA: salvar_progresso_tentativa_atividade
-- Permite salvar rascunhos de respostas durante a execução sem travar a navegação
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
    RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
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

-- 11. RPC SEGURA: concluir_tentativa_atividade
-- Realiza a correção no servidor contra o gabarito oficial e gera resultado transparente
CREATE OR REPLACE FUNCTION public.concluir_tentativa_atividade(
  p_tentativa_id UUID,
  p_respostas JSONB,
  p_tempo_gasto_segundos INT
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
    RAISE EXCEPTION 'Acesso restrito a alunos autenticados';
  END IF;
  v_aluno_text := v_aluno_id::text;

  -- 1. Carrega e valida a tentativa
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

  -- 2. Carrega o gabarito oficial do exercício
  SELECT * INTO v_exercicio
  FROM public.exercicios_interativos
  WHERE id = v_tentativa.exercicio_id;

  IF v_exercicio.id IS NULL THEN
    RAISE EXCEPTION 'Exercício de referência não encontrado.';
  END IF;

  -- 3. Itera sobre as questões oficiais e calcula a nota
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

  -- 4. Normaliza para nota máxima do exercício (ex: 10.0)
  IF v_pontos_totais > 0 THEN
    v_nota_final := round((v_pontos_obtidos / v_pontos_totais) * coalesce(v_exercicio.nota_maxima, 10.0), 2);
    v_percentual := round((v_pontos_obtidos / v_pontos_totais) * 100);
  ELSE
    v_nota_final := 0;
    v_percentual := 0;
  END IF;

  v_aprovado := (v_nota_final >= coalesce(v_exercicio.nota_minima_aprovacao, 7.0));

  -- 5. Atualiza registro da tentativa (imutável após concluída)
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
    questoes_snapshot = v_exercicio.questoes, -- agora liberado pós-envio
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

-- 12. RPC SEGURA: professor_listar_atividades
-- Permite ao professor gerenciar suas próprias atividades com métricas consolidadas
CREATE OR REPLACE FUNCTION public.professor_listar_atividades()
RETURNS TABLE (
  id UUID,
  titulo TEXT,
  descricao TEXT,
  tipo TEXT,
  nivel TEXT,
  categoria TEXT,
  imagem_capa_url TEXT,
  status TEXT,
  versao INT,
  limite_tentativas INT,
  destino_tipo TEXT,
  destino_turma_id UUID,
  destino_turma_nome TEXT,
  destino_aluno_id UUID,
  destino_aluno_nome TEXT,
  data_publicacao TIMESTAMPTZ,
  total_tentativas INT,
  alunos_distintos INT,
  media_nota NUMERIC,
  taxa_aprovacao INT,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_prof_id UUID;
  v_prof_text TEXT;
BEGIN
  v_prof_id := public.get_current_professor_id();
  IF v_prof_id IS NULL THEN
    RAISE EXCEPTION 'Acesso restrito a professores autenticados';
  END IF;
  v_prof_text := v_prof_id::text;

  RETURN QUERY
  WITH stats AS (
    SELECT
      t.exercicio_id,
      count(*)::INT AS cnt_total,
      count(DISTINCT t.aluno_id)::INT AS cnt_alunos,
      round(avg(t.nota_final) FILTER (WHERE t.status = 'concluida'), 2) AS avg_nota,
      round((count(*) FILTER (WHERE t.status = 'concluida' AND t.aprovado IS TRUE)::numeric / NULLIF(count(*) FILTER (WHERE t.status = 'concluida'), 0)) * 100)::INT AS taxa_aprov
    FROM public.tentativas_exercicios t
    GROUP BY t.exercicio_id
  )
  SELECT
    e.id,
    e.titulo,
    e.descricao,
    e.tipo,
    e.nivel,
    e.categoria,
    e.imagem_capa_url,
    e.status,
    e.versao,
    coalesce(e.limite_tentativas, 3) AS limite_tentativas,
    e.destino_tipo,
    e.destino_turma_id,
    tm.nome AS destino_turma_nome,
    e.destino_aluno_id,
    al_p.nome_completo AS destino_aluno_nome,
    e.data_publicacao,
    coalesce(s.cnt_total, 0) AS total_tentativas,
    coalesce(s.cnt_alunos, 0) AS alunos_distintos,
    coalesce(s.avg_nota, 0) AS media_nota,
    coalesce(s.taxa_aprov, 0) AS taxa_aprovacao,
    e.created_at
  FROM public.exercicios_interativos e
  LEFT JOIN stats s ON s.exercicio_id = e.id
  LEFT JOIN public.turmas tm ON tm.id = e.destino_turma_id
  LEFT JOIN public.alunos al ON al.id = e.destino_aluno_id
  LEFT JOIN public.perfis al_p ON al_p.id = al.perfil_id
  WHERE (
    e.professor_id = v_prof_text
    OR (e.destino_tipo = 'turma' AND public.professor_has_turma(e.destino_turma_id))
    OR (e.destino_tipo = 'aluno' AND public.professor_has_aluno(e.destino_aluno_id))
  )
  ORDER BY e.created_at DESC;
END;
$$;

-- 13. RPC SEGURA: professor_conceder_tentativa_adicional
CREATE OR REPLACE FUNCTION public.professor_conceder_tentativa_adicional(
  p_exercicio_id UUID,
  p_aluno_id TEXT,
  p_quantidade INT,
  p_justificativa TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_prof_id UUID;
  v_aluno_uuid UUID;
  v_nova_id UUID;
BEGIN
  v_prof_id := public.get_current_professor_id();
  IF v_prof_id IS NULL THEN
    RAISE EXCEPTION 'Acesso restrito a professores autenticados';
  END IF;

  IF p_justificativa IS NULL OR trim(p_justificativa) = '' THEN
    RAISE EXCEPTION 'JUSTIFICATIVA_OBRIGATORIA: Informe a justificativa pedagógica para conceder tentativa adicional.';
  END IF;

  -- Valida vínculo do professor com o aluno
  IF p_aluno_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
    v_aluno_uuid := p_aluno_id::uuid;
    IF NOT public.professor_has_aluno(v_aluno_uuid) AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'ACESSO_NEGADO: O professor só pode liberar tentativas adicionais para alunos de suas próprias turmas.';
    END IF;
  END IF;

  v_nova_id := gen_random_uuid();
  INSERT INTO public.tentativas_adicionais_atividades (
    id,
    exercicio_id,
    aluno_id,
    professor_id,
    quantidade,
    justificativa,
    concedida_em
  ) VALUES (
    v_nova_id,
    p_exercicio_id,
    p_aluno_id,
    v_prof_id,
    GREATEST(1, coalesce(p_quantidade, 1)),
    trim(p_justificativa),
    timezone('utc'::text, now())
  );

  RETURN jsonb_build_object(
    'success', true,
    'id', v_nova_id,
    'exercicio_id', p_exercicio_id,
    'aluno_id', p_aluno_id,
    'quantidade', GREATEST(1, coalesce(p_quantidade, 1))
  );
END;
$$;

-- 14. PERMISSÕES EXPLÍCITAS DAS NOVAS RPCS
REVOKE ALL ON FUNCTION public.sanitizar_questoes_aluno(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sanitizar_questoes_aluno(JSONB) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.aluno_has_access_to_exercicio(TEXT, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aluno_has_access_to_exercicio(TEXT, UUID, UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.listar_atividades_aluno() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.listar_atividades_aluno() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.obter_detalhes_atividade_aluno(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.obter_detalhes_atividade_aluno(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.iniciar_tentativa_atividade(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.iniciar_tentativa_atividade(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.salvar_progresso_tentativa_atividade(UUID, JSONB, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.salvar_progresso_tentativa_atividade(UUID, JSONB, INT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.concluir_tentativa_atividade(UUID, JSONB, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.concluir_tentativa_atividade(UUID, JSONB, INT) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.professor_listar_atividades() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.professor_listar_atividades() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.professor_conceder_tentativa_adicional(UUID, TEXT, INT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.professor_conceder_tentativa_adicional(UUID, TEXT, INT, TEXT) TO authenticated, service_role;

-- 15. RLS NAS TABELAS AUXILIARES
ALTER TABLE public.tentativas_adicionais_atividades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias_atividades ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_all_tentativas_adicionais ON public.tentativas_adicionais_atividades;
CREATE POLICY admin_all_tentativas_adicionais ON public.tentativas_adicionais_atividades
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS professor_select_tentativas_adicionais ON public.tentativas_adicionais_atividades;
CREATE POLICY professor_select_tentativas_adicionais ON public.tentativas_adicionais_atividades
  FOR SELECT TO authenticated USING (professor_id = public.get_current_professor_id());

DROP POLICY IF EXISTS aluno_select_tentativas_adicionais ON public.tentativas_adicionais_atividades;
CREATE POLICY aluno_select_tentativas_adicionais ON public.tentativas_adicionais_atividades
  FOR SELECT TO authenticated USING (aluno_id = (public.get_current_aluno_id())::text);

DROP POLICY IF EXISTS todos_select_categorias_atividades ON public.categorias_atividades;
CREATE POLICY todos_select_categorias_atividades ON public.categorias_atividades
  FOR SELECT TO authenticated, anon USING (ativo = true);

DROP POLICY IF EXISTS admin_all_categorias_atividades ON public.categorias_atividades;
CREATE POLICY admin_all_categorias_atividades ON public.categorias_atividades
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- 16. TRIGGER DE IMUTABILIDADE DE ATIVIDADE COM TENTATIVAS
CREATE OR REPLACE FUNCTION public.check_exercicio_imutabilidade()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF EXISTS (
      SELECT 1 FROM public.tentativas_exercicios
      WHERE exercicio_id = OLD.id AND status = 'concluida'
    ) THEN
      IF NEW.questoes != OLD.questoes OR NEW.nota_maxima != OLD.nota_maxima THEN
        RAISE EXCEPTION 'ATIVIDADE_COM_TENTATIVAS_IMUTAVEL: Esta atividade já possui tentativas concluídas e não pode ter suas questões ou pontuação alteradas. Crie uma nova versão.';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_exercicio_imutabilidade ON public.exercicios_interativos;
CREATE TRIGGER trg_check_exercicio_imutabilidade
  BEFORE UPDATE ON public.exercicios_interativos
  FOR EACH ROW
  EXECUTE FUNCTION public.check_exercicio_imutabilidade();

-- 17. RPCs DE VERSIONAMENTO E DUPLICAÇÃO
CREATE OR REPLACE FUNCTION public.criar_nova_versao_atividade(p_exercicio_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_origem RECORD;
  v_novo_id UUID := gen_random_uuid();
  v_prof_id UUID;
  v_prof_text TEXT;
BEGIN
  v_prof_id := public.get_current_professor_id();
  IF v_prof_id IS NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso restrito a professores ou coordenadores';
  END IF;
  v_prof_text := coalesce(v_prof_id::text, 'admin');

  SELECT * INTO v_origem
  FROM public.exercicios_interativos
  WHERE id = p_exercicio_id;

  IF v_origem.id IS NULL THEN
    RAISE EXCEPTION 'Atividade original não encontrada';
  END IF;

  IF NOT public.is_admin() AND v_origem.professor_id != v_prof_text THEN
    RAISE EXCEPTION 'Acesso negado: professor só pode versionar suas próprias atividades.';
  END IF;

  INSERT INTO public.exercicios_interativos (
    id, titulo, descricao, instrucoes, tipo, nivel, categoria,
    texto_conteudo, audio_url, audio_nome, audio_duracao_segundos,
    questoes, baralho_vocabulario_id, destino_tipo, destino_turma_id, destino_aluno_id,
    professor_id, professor_nome, status, nota_maxima, nota_minima_aprovacao,
    politica_gabarito, tempo_estimado_minutos, versao, atividade_origem_id,
    imagem_capa_url, vocabulario_destacado, dica_pedagogica, data_publicacao
  ) VALUES (
    v_novo_id, v_origem.titulo, v_origem.descricao, v_origem.instrucoes, v_origem.tipo, v_origem.nivel, v_origem.categoria,
    v_origem.texto_conteudo, v_origem.audio_url, v_origem.audio_nome, v_origem.audio_duracao_segundos,
    v_origem.questoes, v_origem.baralho_vocabulario_id, v_origem.destino_tipo, v_origem.destino_turma_id, v_origem.destino_aluno_id,
    v_prof_text, v_origem.professor_nome, 'rascunho', v_origem.nota_maxima, v_origem.nota_minima_aprovacao,
    v_origem.politica_gabarito, v_origem.tempo_estimado_minutos, v_origem.versao + 1, v_origem.id,
    v_origem.imagem_capa_url, v_origem.vocabulario_destacado, v_origem.dica_pedagogica, timezone('utc'::text, now())
  );

  RETURN v_novo_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.duplicar_atividade(p_exercicio_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
#variable_conflict use_column
DECLARE
  v_origem RECORD;
  v_novo_id UUID := gen_random_uuid();
  v_prof_id UUID;
  v_prof_text TEXT;
  v_prof_nome TEXT;
BEGIN
  v_prof_id := public.get_current_professor_id();
  IF v_prof_id IS NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso restrito a professores ou coordenadores';
  END IF;
  v_prof_text := coalesce(v_prof_id::text, 'admin');

  SELECT nome_completo INTO v_prof_nome FROM public.perfis WHERE id = auth.uid();

  SELECT * INTO v_origem
  FROM public.exercicios_interativos
  WHERE id = p_exercicio_id;

  IF v_origem.id IS NULL THEN
    RAISE EXCEPTION 'Atividade original não encontrada';
  END IF;

  INSERT INTO public.exercicios_interativos (
    id, titulo, descricao, instrucoes, tipo, nivel, categoria,
    texto_conteudo, audio_url, audio_nome, audio_duracao_segundos,
    questoes, baralho_vocabulario_id, destino_tipo, destino_turma_id, destino_aluno_id,
    professor_id, professor_nome, status, nota_maxima, nota_minima_aprovacao,
    politica_gabarito, tempo_estimado_minutos, versao, atividade_origem_id,
    imagem_capa_url, vocabulario_destacado, dica_pedagogica, data_publicacao
  ) VALUES (
    v_novo_id, v_origem.titulo || ' (Cópia)', v_origem.descricao, v_origem.instrucoes, v_origem.tipo, v_origem.nivel, v_origem.categoria,
    v_origem.texto_conteudo, v_origem.audio_url, v_origem.audio_nome, v_origem.audio_duracao_segundos,
    v_origem.questoes, v_origem.baralho_vocabulario_id, v_origem.destino_tipo, v_origem.destino_turma_id, v_origem.destino_aluno_id,
    v_prof_text, coalesce(v_prof_nome, v_origem.professor_nome), 'rascunho', v_origem.nota_maxima, v_origem.nota_minima_aprovacao,
    v_origem.politica_gabarito, v_origem.tempo_estimado_minutos, 1, NULL,
    v_origem.imagem_capa_url, v_origem.vocabulario_destacado, v_origem.dica_pedagogica, timezone('utc'::text, now())
  );

  RETURN v_novo_id;
END;
$$;

REVOKE ALL ON FUNCTION public.criar_nova_versao_atividade(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.criar_nova_versao_atividade(UUID) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.duplicar_atividade(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.duplicar_atividade(UUID) TO authenticated, service_role;

