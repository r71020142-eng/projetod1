export type WhatsappConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "hibernated";

export type WhatsappAutomationCategory =
  | "lembrete_professor_zoom"
  | "lembrete_aluno_aula"
  | "aviso_professor_nova_aula"
  | "aviso_aluno_nova_aula"
  | "aviso_novo_material"
  | "aniversario_aluno"
  | "marco_mensal_aluno";

export type WhatsappQueueState =
  | "pending"
  | "processing"
  | "sent"
  | "failed"
  | "cancelled";

export interface WhatsappSafeInstance {
  id: string;
  provider: string;
  instanceName: string;
  serverUrl: string;
  status: WhatsappConnectionStatus;
  connectedNumber: string | null;
  profileName: string | null;
  isBusiness: boolean | null;
  lastDisconnectReason: string | null;
  lastStatusCheckAt: string | null;
  webhookEnabled: boolean;
  webhookEvents: string[];
  webhookHealth: Record<string, unknown> | null;
  updatedAt: string;
}

export interface WhatsappAutomationConfig {
  categoria: WhatsappAutomationCategory;
  nomeExibicao: string;
  descricao: string;
  ativo: boolean;
  antecedenciaMinutos: number;
  horarioEnvioLocal: string | null;
  templateMensagem: string;
  updatedAt: string;
}

export interface WhatsappGlobalConfig {
  integracaoAtiva: boolean;
  maxEnviosPorSegundo: number;
  updatedAt: string;
}

export interface WhatsappQueueMessageView {
  id: string;
  categoria: string;
  destinatarioTipo: "aluno" | "professor" | "coordenacao" | "teste";
  destinatarioNome: string | null;
  telefoneMasked: string;
  entidadeOrigem: string | null;
  estado: WhatsappQueueState;
  tentativas: number;
  maxTentativas: number;
  agendadoPara: string;
  enviadoEm: string | null;
  providerMessageId: string | null;
  erroSanitizado: string | null;
  falhaPermanente: boolean;
  createdAt: string;
}

export interface WhatsappEligibilityIssue {
  id: string;
  nome: string;
  motivo: "sem_consentimento" | "telefone_invalido" | "opt_out";
  telefoneMasked: string;
}

export interface WhatsappSchedulerRunSummary {
  status: string;
  startTime: string | null;
  endTime: string | null;
}

export interface WhatsappSchedulerStatus {
  scheduled: boolean;
  jobname: string;
  schedule: string;
  active: boolean;
  vaultSecretConfigured: boolean;
  toleranceMinutes: number;
  recentRuns: WhatsappSchedulerRunSummary[];
}

export interface WhatsappProviderStatusSummary {
  whatsapiConfigured: boolean;
  encryptionConfigured: boolean;
  cronSecretConfigured: boolean;
  vercelPlanCronNote: string;
}
