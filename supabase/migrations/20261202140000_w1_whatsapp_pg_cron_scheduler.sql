-- ==============================================================================
-- ETAPA W1 FINALIZAÇÃO: AGENDADOR SERVER-SIDE DE 5 MINUTOS (pg_cron + pg_net + Vault)
-- Migração: 20261202140000_w1_whatsapp_pg_cron_scheduler.sql
-- ==============================================================================
-- Observação de segurança: nenhum segredo literal deve constar nesta migração.
-- O segredo 'whatsapp_cron_secret' é lido dinamicamente de vault.decrypted_secrets.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 1. Função segura executada pelo pg_cron a cada 5 minutos
CREATE OR REPLACE FUNCTION public.disparar_cron_whatsapp()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, vault, net, extensions
AS $$
DECLARE
  v_cron_secret TEXT;
  v_target_url TEXT;
  v_request_id BIGINT;
BEGIN
  SELECT decrypted_secret
    INTO v_cron_secret
  FROM vault.decrypted_secrets
  WHERE name = 'whatsapp_cron_secret'
  LIMIT 1;

  -- Nunca realiza chamada desautenticada caso o segredo ainda não esteja no Vault
  IF v_cron_secret IS NULL OR length(trim(v_cron_secret)) < 16 THEN
    RETURN NULL;
  END IF;

  SELECT decrypted_secret
    INTO v_target_url
  FROM vault.decrypted_secrets
  WHERE name = 'whatsapp_cron_url'
  LIMIT 1;

  IF v_target_url IS NULL OR v_target_url !~* '^https://' THEN
    v_target_url := 'https://demonstrativo-mtd.vercel.app/api/cron/whatsapp/process';
  END IF;

  SELECT net.http_post(
    url := v_target_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || trim(v_cron_secret)
    ),
    body := jsonb_build_object(
      'source', 'supabase_pg_cron',
      'triggered_at', timezone('utc'::text, now())
    ),
    timeout_milliseconds := 10000
  ) INTO v_request_id;

  RETURN v_request_id;
END;
$$;

REVOKE ALL ON FUNCTION public.disparar_cron_whatsapp() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.disparar_cron_whatsapp() TO service_role;

-- 2. Função de diagnóstico seguro para o painel Admin (nunca expõe segredos)
CREATE OR REPLACE FUNCTION public.obter_estado_agendador_whatsapp()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, cron, vault
AS $$
DECLARE
  v_job RECORD;
  v_has_vault_secret BOOLEAN := false;
  v_recent_runs JSONB := '[]'::jsonb;
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'Acesso negado: operação restrita ao service_role.';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM vault.decrypted_secrets
    WHERE name = 'whatsapp_cron_secret'
      AND length(trim(decrypted_secret)) >= 16
  ) INTO v_has_vault_secret;

  SELECT jobid, jobname, schedule, active
    INTO v_job
  FROM cron.job
  WHERE jobname = 'w1-whatsapp-process-5min'
  ORDER BY jobid DESC
  LIMIT 1;

  IF v_job.jobid IS NOT NULL THEN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'status', r.status,
          'startTime', r.start_time,
          'endTime', r.end_time
        )
        ORDER BY r.start_time DESC
      ),
      '[]'::jsonb
    )
    INTO v_recent_runs
    FROM (
      SELECT status, start_time, end_time
      FROM cron.job_run_details
      WHERE jobid = v_job.jobid
      ORDER BY start_time DESC
      LIMIT 5
    ) r;
  END IF;

  RETURN jsonb_build_object(
    'scheduled', (v_job.jobid IS NOT NULL),
    'jobname', COALESCE(v_job.jobname, 'w1-whatsapp-process-5min'),
    'schedule', COALESCE(v_job.schedule, '*/5 * * * *'),
    'active', COALESCE(v_job.active, false),
    'vaultSecretConfigured', v_has_vault_secret,
    'toleranceMinutes', 5,
    'recentRuns', v_recent_runs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.obter_estado_agendador_whatsapp() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.obter_estado_agendador_whatsapp() TO service_role;

-- 3. Agenda job idempotente a cada 5 minutos (*/5 * * * *)
DO $$
DECLARE
  v_existing_job_id BIGINT;
BEGIN
  FOR v_existing_job_id IN
    SELECT jobid FROM cron.job WHERE jobname = 'w1-whatsapp-process-5min'
  LOOP
    PERFORM cron.unschedule(v_existing_job_id);
  END LOOP;

  PERFORM cron.schedule(
    'w1-whatsapp-process-5min',
    '*/5 * * * *',
    'SELECT public.disparar_cron_whatsapp();'
  );
END $$;
