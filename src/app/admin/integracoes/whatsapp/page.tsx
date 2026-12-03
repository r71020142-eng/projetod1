"use client";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import {
  Smartphone,
  QrCode,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Send,
  ShieldCheck,
  Clock,
  RotateCcw,
  Save,
  Unplug,
  Sliders,
  UserX,
  PhoneOff,
  ShieldAlert,
  Webhook,
} from "lucide-react";
import type {
  WhatsappAutomationConfig,
  WhatsappEligibilityIssue,
  WhatsappGlobalConfig,
  WhatsappProviderStatusSummary,
  WhatsappQueueMessageView,
  WhatsappSafeInstance,
  WhatsappSchedulerStatus,
} from "@/lib/whatsapp/types";

interface WebhookEventSummary {
  id: string;
  event_type: string;
  status_processamento: string;
  motivo_resultado: string | null;
  resumo_comando: string | null;
  recebido_em: string;
}

interface DashboardResponse {
  providerStatus: WhatsappProviderStatusSummary & { configured: boolean };
  schedulerStatus?: WhatsappSchedulerStatus | null;
  globalConfig: WhatsappGlobalConfig;
  instance: WhatsappSafeInstance | null;
  automacoes: WhatsappAutomationConfig[];
  mensagens: WhatsappQueueMessageView[];
  elegibilidade: {
    totalAlunosAtivos: number;
    totalElegiveis: number;
    issues: WhatsappEligibilityIssue[];
  };
  webhookEventos: WebhookEventSummary[];
}

function normalizeQrImageSrc(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:image/")) return trimmed;
  return `data:image/png;base64,${trimmed}`;
}

function formatEstadoBadge(estado: string) {
  switch (estado) {
    case "sent":
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    case "pending":
    case "processing":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "failed":
      return "bg-rose-50 text-rose-800 border-rose-200";
    case "cancelled":
      return "bg-slate-100 text-slate-600 border-slate-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export default function AdminWhatsappIntegracaoPage() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Estados transientes em memória (nunca persistidos no navegador)
  const [transientQrcode, setTransientQrcode] = useState<string | null>(null);
  const [transientPaircode, setTransientPaircode] = useState<string | null>(null);

  // Provisionamento explícito
  const [instanceName, setInstanceName] = useState("JunoAcademy");
  const [confirmCreate, setConfirmCreate] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Filtro de fila
  const [estadoFiltro, setEstadoFiltro] = useState<string>("todos");

  // Envio de teste controlado
  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState(
    "Juno Academy: mensagem de teste controlada da integração WhatsApp."
  );
  const [confirmTestSend, setConfirmTestSend] = useState(false);

  // Edição local das automações
  const [drafts, setDrafts] = useState<Record<string, WhatsappAutomationConfig>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/integracoes/whatsapp?estado=${encodeURIComponent(estadoFiltro)}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Não foi possível carregar o painel WhatsApp.");
        return;
      }
      const typed = json as DashboardResponse;
      setData(typed);
      const nextDrafts: Record<string, WhatsappAutomationConfig> = {};
      for (const a of typed.automacoes) {
        nextDrafts[a.categoria] = { ...a };
      }
      setDrafts(nextDrafts);
    } catch {
      setError("Falha de rede ao consultar integração WhatsApp.");
    } finally {
      setLoading(false);
    }
  }, [estadoFiltro]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showToast = (type: "ok" | "err", text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 5000);
  };

  const handleCreateInstance = async () => {
    if (!confirmCreate) {
      showToast("err", "Marque a confirmação explícita antes de criar a instância.");
      return;
    }
    setBusyAction("create");
    try {
      const res = await fetch("/api/admin/integracoes/whatsapp/instance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmacaoExplicita: true,
          name: instanceName.trim() || "JunoAcademy",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Erro ao criar instância.");
        return;
      }
      setTransientQrcode(normalizeQrImageSrc(json.transientQrcode));
      setConfirmCreate(false);
      showToast("ok", "Instância provisionada com segurança. Inicie a conexão para gerar o QR Code.");
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectAction = async (action: "connect" | "disconnect" | "sync_webhook") => {
    setBusyAction(action);
    try {
      const res = await fetch("/api/admin/integracoes/whatsapp/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Falha ao executar ação na Uazapi.");
        return;
      }
      if (action === "connect") {
        setTransientQrcode(normalizeQrImageSrc(json.transientQrcode));
        setTransientPaircode(json.transientPaircode || null);
        showToast("ok", "Conexão iniciada. Escaneie o QR Code com o WhatsApp da escola.");
      } else if (action === "disconnect") {
        setTransientQrcode(null);
        setTransientPaircode(null);
        showToast("ok", "Instância desconectada.");
      } else {
        showToast("ok", "Webhook registrado na Uazapi.");
      }
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshStatus = async () => {
    setBusyAction("refresh");
    try {
      const res = await fetch("/api/admin/integracoes/whatsapp/instance", {
        method: "GET",
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Erro ao consultar status na Uazapi.");
        return;
      }
      setTransientQrcode(normalizeQrImageSrc(json.transientQrcode));
      setTransientPaircode(json.transientPaircode || null);
      if (json.providerError) {
        showToast("err", json.providerError);
      } else {
        showToast("ok", "Status atualizado diretamente do provedor.");
      }
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleGlobal = async (nextActive: boolean) => {
    setBusyAction("global");
    try {
      const res = await fetch("/api/admin/integracoes/whatsapp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "global",
          integracaoAtiva: nextActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Erro ao atualizar estado global.");
        return;
      }
      showToast(
        "ok",
        nextActive ? "Envios automáticos habilitados." : "Envios automáticos pausados."
      );
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveAutomacao = async (categoria: string) => {
    const draft = drafts[categoria];
    if (!draft) return;
    setBusyAction(`save:${categoria}`);
    try {
      const res = await fetch("/api/admin/integracoes/whatsapp", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "categoria",
          categoria,
          ativo: draft.ativo,
          antecedenciaMinutos: Number(draft.antecedenciaMinutos),
          horarioEnvioLocal: draft.horarioEnvioLocal,
          templateMensagem: draft.templateMensagem,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Erro ao salvar automação.");
        return;
      }
      showToast("ok", `Regra "${draft.nomeExibicao}" salva com sucesso.`);
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTestSend) {
      showToast("err", "Marque a confirmação explícita para envio de teste.");
      return;
    }
    setBusyAction("test-send");
    try {
      const res = await fetch("/api/admin/integracoes/whatsapp/test-send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmacaoExplicita: true,
          telefone: testPhone,
          mensagem: testMessage,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Erro no envio de teste.");
        return;
      }
      setConfirmTestSend(false);
      showToast("ok", "Mensagem de teste enviada e auditada com sucesso.");
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetryMessage = async (msgId: string) => {
    setBusyAction(`retry:${msgId}`);
    try {
      const res = await fetch(`/api/admin/integracoes/whatsapp/messages/${msgId}/retry`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        showToast("err", json.error || "Não foi possível reenfileirar.");
        return;
      }
      showToast("ok", "Mensagem reenfileirada para a próxima janela de envio.");
      await loadData();
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4 animate-pulse p-2">
        <div className="h-10 w-72 bg-slate-200 rounded-xl" />
        <div className="h-44 bg-white border border-slate-200 rounded-3xl" />
        <div className="h-64 bg-white border border-slate-200 rounded-3xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div role="alert" className="rounded-3xl border border-rose-200 bg-white p-6 text-center space-y-3">
        <AlertTriangle className="h-8 w-8 text-rose-600 mx-auto" />
        <h1 className="text-lg font-bold text-slate-900">Erro ao carregar WhatsApp</h1>
        <p className="text-sm text-slate-600">{error || "Resposta inesperada do servidor."}</p>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#5046E5] text-white text-xs font-bold min-h-[44px]"
        >
          <RotateCcw className="w-4 h-4" />
          Tentar novamente
        </button>
      </div>
    );
  }

  const configured = data.providerStatus.configured;
  const inst = data.instance;
  const isConnected = inst?.status === "connected";

  return (
    <div className="space-y-6 pb-12">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Integração WhatsApp & Automações
            </h1>
            {!configured ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900 border border-amber-200">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-700" />
                WhatsApp não configurado
              </span>
            ) : isConnected ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 border border-emerald-200">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Conectado
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 border border-slate-200">
                {inst ? `Status: ${inst.status}` : "Pronto para provisionar"}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Provisionamento via WhatsAPI 2.0, conexão via Uazapi e automações pedagógicas protegidas por consentimento.
          </p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 min-h-[44px]"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Atualizar Painel
        </button>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-2xl p-4 border text-xs sm:text-sm flex items-center gap-3 ${
            feedback.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          )}
          <span className="font-semibold">{feedback.text}</span>
        </div>
      )}

      {/* Banner Estado Desativado / Não Configurado */}
      {!configured && (
        <div className="rounded-3xl border border-amber-300 bg-amber-50 p-5 sm:p-6 space-y-3 text-amber-950">
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-6 w-6 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-base font-bold">Integração ainda não configurada</h2>
              <p className="text-xs sm:text-sm text-amber-900">
                As automações permanecem desativadas com segurança até que os segredos server-side sejam configurados no projeto da Vercel (nunca no navegador):
              </p>
              <ul className="text-xs font-mono bg-white/80 rounded-xl border border-amber-200 p-3 space-y-1 mt-2">
                <li>
                  • <strong>WHATSAPI_API_KEY</strong>:{" "}
                  {data.providerStatus.whatsapiConfigured ? "configurada" : "ausente"}
                </li>
                <li>
                  • <strong>WHATSAPP_TOKEN_ENCRYPTION_KEY</strong>:{" "}
                  {data.providerStatus.encryptionConfigured ? "configurada" : "ausente"}
                </li>
                <li>
                  • <strong>CRON_SECRET</strong>:{" "}
                  {data.providerStatus.cronSecretConfigured ? "configurada" : "ausente (recomendada para agendador)"}
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Status do Agendador Automático (pg_cron + pg_net + Vault) */}
      {data.schedulerStatus?.active && data.schedulerStatus.vaultSecretConfigured ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-emerald-950">
          <div className="flex items-start gap-3">
            <Clock className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold">
                Agendador automático ativo ({data.schedulerStatus.schedule} — a cada{" "}
                {data.schedulerStatus.toleranceMinutes} minutos via Supabase pg_cron + Vault)
              </p>
              <p className="text-emerald-900">
                Lembretes operacionais de 30 minutos são processados com tolerância de até{" "}
                {data.schedulerStatus.toleranceMinutes} minutos e autenticação via segredo no Vault.
              </p>
            </div>
          </div>
          {data.schedulerStatus.recentRuns.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-emerald-800 border border-emerald-200 shrink-0">
              Último ciclo: {data.schedulerStatus.recentRuns[0]?.status || "agendado"}
            </span>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 flex items-start gap-3 text-xs text-indigo-950">
          <Clock className="h-4 w-4 text-indigo-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">{data.providerStatus.vercelPlanCronNote}</p>
            {data.schedulerStatus && (
              <p className="text-[11px] text-indigo-900">
                Agendador {data.schedulerStatus.jobname}:{" "}
                {data.schedulerStatus.active ? "ativo" : "inativo"} · Vault:{" "}
                {data.schedulerStatus.vaultSecretConfigured ? "configurado" : "pendente"}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Grid Principal: Instância/Conexão + Envio de Teste / Controle Global */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Instância, QR Code e Status */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Instância & Conexão Uazapi</h2>
                <p className="text-xs text-slate-500">
                  Tokens criptografados no servidor (AES-256-GCM) e nunca expostos à interface.
                </p>
              </div>
            </div>
          </div>

          {!inst ? (
            <div className="space-y-4">
              <p className="text-xs sm:text-sm text-slate-600">
                Nenhuma instância criada ainda. O provisionamento consome a API da WhatsAPI 2.0 e exige confirmação explícita abaixo.
              </p>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700" htmlFor="wpp-inst-name">
                  Nome da instância
                </label>
                <input
                  id="wpp-inst-name"
                  type="text"
                  value={instanceName}
                  onChange={(e) => setInstanceName(e.target.value)}
                  disabled={!configured || busyAction === "create"}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmCreate}
                  onChange={(e) => setConfirmCreate(e.target.checked)}
                  disabled={!configured}
                  className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  Confirmo que desejo criar explicitamente a instância da escola na WhatsAPI 2.0 agora.
                </span>
              </label>

              <button
                type="button"
                onClick={handleCreateInstance}
                disabled={!configured || !confirmCreate || busyAction === "create"}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#5046E5] hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold disabled:opacity-50 min-h-[44px]"
              >
                <ShieldCheck className="w-4 h-4" />
                {busyAction === "create" ? "Provisionando..." : "Criar instância"}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">Instância</span>
                  <strong className="text-slate-900 text-sm">{inst.instanceName}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">Número conectado</span>
                  <strong className="text-slate-900 text-sm">
                    {inst.connectedNumber || "Aguardando pareamento"}
                  </strong>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">Status Uazapi</span>
                  <strong className="text-slate-900 uppercase">{inst.status}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500 block">Webhook</span>
                  <strong className="text-slate-900">
                    {inst.webhookEnabled ? "Ativo (messages, connection)" : "Pendente de sincronização"}
                  </strong>
                </div>
              </div>

              {inst.lastDisconnectReason && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  Último motivo de desconexão: {inst.lastDisconnectReason}
                </p>
              )}

              {/* QR Code ou Código de Pareamento Transiente */}
              {!isConnected && (transientQrcode || transientPaircode) && (
                <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 text-center space-y-3">
                  <div className="flex items-center justify-center gap-2 text-xs font-bold text-indigo-950">
                    <QrCode className="w-4 h-4 text-indigo-600" />
                    <span>Escaneie o QR Code no WhatsApp do número institucional</span>
                  </div>
                  {transientQrcode && (
                    <Image
                      src={transientQrcode}
                      alt="QR Code de pareamento WhatsApp"
                      width={208}
                      height={208}
                      unoptimized
                      className="w-52 h-52 mx-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-sm object-contain"
                    />
                  )}
                  {transientPaircode && (
                    <p className="text-sm font-mono font-bold text-slate-900">
                      Código de pareamento: {transientPaircode}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2.5 pt-1">
                {!isConnected && (
                  <button
                    type="button"
                    onClick={() => handleConnectAction("connect")}
                    disabled={!configured || busyAction !== null}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#5046E5] hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 min-h-[44px]"
                  >
                    <QrCode className="w-4 h-4" />
                    {busyAction === "connect" ? "Gerando..." : "Iniciar Conexão / Gerar QR"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRefreshStatus}
                  disabled={!configured || busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold disabled:opacity-50 min-h-[44px]"
                >
                  <RefreshCw className={`w-4 h-4 ${busyAction === "refresh" ? "animate-spin" : ""}`} />
                  Consultar Status / Atualizar QR
                </button>

                <button
                  type="button"
                  onClick={() => handleConnectAction("sync_webhook")}
                  disabled={!configured || busyAction !== null}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold disabled:opacity-50 min-h-[44px]"
                >
                  <Webhook className="w-4 h-4" />
                  Sincronizar Webhook
                </button>

                {isConnected && (
                  <button
                    type="button"
                    onClick={() => handleConnectAction("disconnect")}
                    disabled={!configured || busyAction !== null}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold disabled:opacity-50 min-h-[44px]"
                  >
                    <Unplug className="w-4 h-4" />
                    Desconectar
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Card 2: Controle Mestre & Mensagem de Teste */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">Chave Geral & Envio de Teste</h2>
                <p className="text-xs text-slate-500">
                  Limite conservador: {data.globalConfig.maxEnviosPorSegundo} msg/s (máx. 10 req/s por instância).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleGlobal(!data.globalConfig.integracaoAtiva)}
              disabled={busyAction === "global"}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-colors min-h-[44px] ${
                data.globalConfig.integracaoAtiva
                  ? "bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700"
                  : "bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100"
              }`}
            >
              {data.globalConfig.integracaoAtiva
                ? "Automações Ligadas"
                : "Desligada (Clique para Ligar)"}
            </button>
          </div>

          {isConnected && !data.globalConfig.integracaoAtiva && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                WhatsApp conectado, mas a <strong>Chave Geral está desligada</strong>. Enquanto estiver desligada, avisos automáticos de aulas e lembretes não são enviados — clique em <strong>Desligada (Clique para Ligar)</strong> acima para ativar.
              </span>
            </div>
          )}

          <form onSubmit={handleTestSend} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="wpp-test-phone">
                Destinatário de teste (E.164 ou DDD + número)
              </label>
              <input
                id="wpp-test-phone"
                type="tel"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="+5511999999999"
                disabled={!isConnected}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1" htmlFor="wpp-test-msg">
                Mensagem de teste
              </label>
              <textarea
                id="wpp-test-msg"
                rows={3}
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                disabled={!isConnected}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmTestSend}
                onChange={(e) => setConfirmTestSend(e.target.checked)}
                disabled={!isConnected}
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>
                Confirmo explicitamente o envio real desta mensagem apenas para o número de teste acima.
              </span>
            </label>

            <button
              type="submit"
              disabled={!isConnected || !confirmTestSend || busyAction === "test-send"}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold disabled:opacity-40 min-h-[44px]"
            >
              <Send className="w-4 h-4" />
              {busyAction === "test-send" ? "Enviando..." : "Enviar Mensagem de Teste"}
            </button>
          </form>
        </section>
      </div>

      {/* Categorias de Automação */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
          <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
            <Sliders className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Automações Operacionais (America/Sao_Paulo)</h2>
            <p className="text-xs text-slate-500">
              Ative/desative categorias, ajuste antecedências, horários e textos institucionais.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {data.automacoes.map((item) => {
            const draft = drafts[item.categoria] || item;
            const usaHorario =
              item.categoria === "aniversario_aluno" || item.categoria === "marco_mensal_aluno";
            const usaAntecedencia =
              item.categoria === "lembrete_professor_zoom" ||
              item.categoria === "lembrete_aluno_aula";

            return (
              <div
                key={item.categoria}
                className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{item.nomeExibicao}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{item.descricao}</p>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 shrink-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.ativo}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [item.categoria]: { ...draft, ativo: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>{draft.ativo ? "Ativa" : "Pausada"}</span>
                  </label>
                </div>

                {usaAntecedencia && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Antecedência antes da aula (minutos)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={1440}
                      value={draft.antecedenciaMinutos}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [item.categoria]: {
                            ...draft,
                            antecedenciaMinutos: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-36 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                    />
                  </div>
                )}

                {usaHorario && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Horário de disparo (America/Sao_Paulo, HH:mm)
                    </label>
                    <input
                      type="time"
                      value={draft.horarioEnvioLocal || "09:00"}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [item.categoria]: {
                            ...draft,
                            horarioEnvioLocal: e.target.value,
                          },
                        }))
                      }
                      className="w-36 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Modelo de mensagem
                  </label>
                  <textarea
                    rows={3}
                    value={draft.templateMensagem}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [item.categoria]: {
                          ...draft,
                          templateMensagem: e.target.value,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleSaveAutomacao(item.categoria)}
                    disabled={busyAction === `save:${item.categoria}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5046E5] hover:bg-indigo-700 text-white text-xs font-bold min-h-[40px]"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {busyAction === `save:${item.categoria}` ? "Salvando..." : "Salvar Regra"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Elegibilidade e Consentimento dos Alunos */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Consentimento, Opt-Out (PARAR) e Elegibilidade
            </h2>
            <p className="text-xs text-slate-500">
              {data.elegibilidade.totalElegiveis} de {data.elegibilidade.totalAlunosAtivos} alunos ativos aptos a receber notificações automáticas.
            </p>
          </div>
        </div>

        {data.elegibilidade.issues.length === 0 ? (
          <p className="text-xs text-emerald-700 font-semibold">
            Todos os alunos ativos estão com consentimento e telefone E.164 válido.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Aluno</th>
                  <th className="py-2 pr-3 font-semibold">Telefone</th>
                  <th className="py-2 font-semibold">Impedimento</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.elegibilidade.issues.map((issue) => (
                  <tr key={issue.id}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{issue.nome}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600">{issue.telefoneMasked}</td>
                    <td className="py-2.5">
                      {issue.motivo === "opt_out" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 font-semibold">
                          <UserX className="w-3 h-3" />
                          Solicitou interrupção (PARAR)
                        </span>
                      ) : issue.motivo === "sem_consentimento" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                          Sem consentimento WhatsApp
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-semibold">
                          <PhoneOff className="w-3 h-3" />
                          Telefone inválido
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Fila & Histórico de Mensagens */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Histórico e Fila de Envios (Outbox)</h2>
            <p className="text-xs text-slate-500">
              Mensagens pendentes, enviadas, canceladas ou com falha sanitizada.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {["todos", "pending", "sent", "failed", "cancelled"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setEstadoFiltro(st)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                  estadoFiltro === st
                    ? "bg-[#5046E5] border-[#5046E5] text-white"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {data.mensagens.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            Nenhuma mensagem registrada com o filtro selecionado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Destinatário</th>
                  <th className="py-2 pr-3 font-semibold">Categoria</th>
                  <th className="py-2 pr-3 font-semibold">Estado</th>
                  <th className="py-2 pr-3 font-semibold">Detalhe / Erro</th>
                  <th className="py-2 font-semibold text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.mensagens.map((msg) => (
                  <tr key={msg.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">
                        {msg.destinatarioNome || msg.destinatarioTipo}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {msg.telefoneMasked}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">{msg.categoria}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full border font-bold ${formatEstadoBadge(msg.estado)}`}
                      >
                        {msg.estado} ({msg.tentativas}/{msg.maxTentativas})
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600 max-w-xs truncate">
                      {msg.erroSanitizado || (msg.providerMessageId ? `ID: ${msg.providerMessageId}` : "—")}
                    </td>
                    <td className="py-2.5 text-right">
                      {(msg.estado === "failed" || msg.estado === "cancelled") && (
                        <button
                          type="button"
                          onClick={() => handleRetryMessage(msg.id)}
                          disabled={busyAction === `retry:${msg.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reenviar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
