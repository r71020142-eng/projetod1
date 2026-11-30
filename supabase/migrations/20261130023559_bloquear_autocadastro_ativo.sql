-- ==============================================================================
-- ETAPA S0: CONTENÇÃO DE SEGURANÇA — BLOQUEIO DE ATIVAÇÃO AUTOMÁTICA DE AUTOCADASTRO
-- Migração: 20261130023559_bloquear_autocadastro_ativo.sql
--
-- Objetivos:
-- 1. Auditar e atualizar a função public.handle_new_user().
-- 2. Garantir que QUALQUER novo usuário criado via Supabase Auth nasça com status = 'inativo'
--    e role = 'aluno', a menos que explicitamente ativado pela administração via service_role
--    ou através do fluxo oficial de convite confirmado.
-- 3. Ignorar estritamente quaisquer metadados de autopromoção ('role', 'status') em raw_user_meta_data.
-- 4. Preservar integralmente todas as contas administrativas e operacionais existentes.
-- 5. Configurar search_path explícito e restringir privilégios de execução.
-- ==============================================================================

-- 1. ATUALIZAÇÃO DA FUNÇÃO HANDLE_NEW_USER
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_nome TEXT;
  v_email_norm TEXT;
  v_tem_convite BOOLEAN := false;
  v_status_inicial public.profile_status;
  v_role_inicial public.user_role;
BEGIN
  -- Se porventura o usuário for criado sem e-mail, encerra sem falhar
  IF NEW.email IS NULL OR trim(NEW.email) = '' THEN
    RETURN NEW;
  END IF;

  v_email_norm := lower(trim(NEW.email));

  -- 1.1. Verifica se este e-mail possui convite administrativo pendente em acessos_usuarios
  SELECT EXISTS (
    SELECT 1 FROM public.acessos_usuarios
    WHERE email_normalizado = v_email_norm
      AND status IN ('processando'::public.status_acesso_usuario, 'convite_pendente'::public.status_acesso_usuario)
  ) INTO v_tem_convite;

  -- 1.2. REGRA DE SEGURANÇA S0:
  -- Nenhum usuário pode nascer ativo por autocadastro ou inserção externa não autenticada.
  -- - Se for originado de convite administrativo pendente: nasce como 'inativo' até confirmação de senha.
  -- - Se NÃO possuir convite (ex: signup público acidental ou malicioso): nasce OBRIGATORIAMENTE como 'inativo'.
  -- - Apenas o fluxo administrativo autenticado (/api/admin/alunos ou /api/admin/professores via service_role)
  --   tem autorização para promover o perfil a 'ativo'.
  v_status_inicial := 'inativo'::public.profile_status;

  -- 1.3. Papel inicial é sempre 'aluno', com menor privilégio absoluto.
  -- Qualquer tentativa de autopromoção via raw_user_meta_data->>'role' é terminantemente descartada.
  v_role_inicial := 'aluno'::public.user_role;

  -- 1.4. Resolução resiliente do nome completo a partir dos metadados informados
  v_nome := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data->>'nome_completo'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data->>'nome'), ''),
    NULLIF(trim(split_part(NEW.email, '@', 1)), ''),
    'Novo Usuário'
  );

  -- 1.5. Inserção estritamente idempotente na tabela pública de perfis.
  -- ON CONFLICT (id) DO NOTHING garante que contas existentes (como Ray Pires ou outros admins/professores)
  -- NUNCA tenham seus dados, papéis ou status alterados por reprocessamento.
  INSERT INTO public.perfis (id, email, nome_completo, role, status)
  VALUES (
    NEW.id,
    NEW.email,
    v_nome,
    v_role_inicial,
    v_status_inicial
  )
  ON CONFLICT (id) DO NOTHING;

  -- 1.6. Registro em auditoria de segurança para monitoramento de novos cadastros
  BEGIN
    INSERT INTO public.auditoria_logs (
      ator_id,
      ator_role,
      acao,
      tabela_afetada,
      registro_id,
      dados_novos
    ) VALUES (
      NEW.id,
      'sistema',
      'USER_SIGNUP_CONTAINMENT_S0',
      'perfis',
      NEW.id,
      jsonb_build_object(
        'email', NEW.email,
        'status_atribuido', v_status_inicial,
        'role_atribuida', v_role_inicial,
        'tem_convite_previo', v_tem_convite
      )
    );
  EXCEPTION WHEN OTHERS THEN
    -- Falha em log de auditoria não deve interromper a transação principal
    NULL;
  END;

  RETURN NEW;
END;
$$;

-- 2. BLINDAGEM DE PRIVILÉGIOS DE EXECUÇÃO
-- Apenas service_role e o próprio motor do banco podem executar este trigger.
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

-- 3. REAFIRMAÇÃO IDEMPOTENTE DO TRIGGER AFTER INSERT EM auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

COMMENT ON FUNCTION public.handle_new_user() IS
  'Trigger de segurança (S0): Garante menor privilégio absoluto. Novos usuários nascem com status inativo e role aluno. Bloqueia autocadastro ativo desautorizado.';
