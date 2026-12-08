"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  UserCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Eye,
  Check,
  X,
  RotateCcw,
  AlertCircle,
  Phone,
  Mail,
  GraduationCap,
} from "lucide-react";

type TipoSolicitacao = "aluno" | "professor";

interface SolicitacaoItem {
  id: string;
  auth_user_id: string;
  email_normalizado: string;
  nome_completo: string;
  telefone_e164: string;
  data_nascimento?: string | null;
  objetivo_ingles?: string;
  idioma_desejado?: string | null;
  nivel_declarado?: string | null;
  idade?: number | null;
  nacionalidade?: string | null;
  profissao?: string | null;
  nivel_escolar?: string | null;
  sobre_aluno?: string | null;
  interesses?: string | null;
  biografia?: string | null;
  biografia_curta?: string | null;
  idiomas_falados?: string[] | null;
  aceitou_termos: boolean;
  aceitou_whatsapp?: boolean;
  versao_termos: string;
  status: "pendente" | "aprovado" | "rejeitado" | "cancelado";
  motivo_rejeicao?: string | null;
  analisado_em?: string | null;
  analisador?: { nome_completo?: string; email?: string } | null;
  created_at: string;
}

interface Contadores {
  pendentes: number;
  aprovados: number;
  rejeitados: number;
  todos: number;
}

export default function SolicitacoesCadastroPage() {
  const [tipoAtivo, setTipoAtivo] = useState<TipoSolicitacao>("aluno");
  const [solicitacoes, setSolicitacoes] = useState<SolicitacaoItem[]>([]);
  const [contadores, setContadores] = useState<Contadores>({
    pendentes: 0,
    aprovados: 0,
    rejeitados: 0,
    todos: 0,
  });
  const [pendentesPorTipo, setPendentesPorTipo] = useState<{ alunos: number; professores: number }>({
    alunos: 0,
    professores: 0,
  });
  const [filtroStatus, setFiltroStatus] = useState<string>("pendentes");
  const [termoBusca, setTermoBusca] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Modais de ação
  const [solicitacaoDetalhes, setSolicitacaoDetalhes] = useState<SolicitacaoItem | null>(null);
  const [solicitacaoParaRejeitar, setSolicitacaoParaRejeitar] = useState<SolicitacaoItem | null>(null);
  const [motivoRejeicao, setMotivoRejeicao] = useState<string>("");
  const [toast, setToast] = useState<{ tipo: "sucesso" | "erro"; mensagem: string } | null>(null);

  const carregarSolicitacoes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/admin/solicitacoes?tipo=${tipoAtivo}&status=${filtroStatus}`
      );
      const data = await res.json();
      if (res.ok && data.success) {
        setSolicitacoes(data.solicitacoes || []);
        if (data.contadores) {
          setContadores(data.contadores);
        }
        if (data.pendentesPorTipo) {
          setPendentesPorTipo(data.pendentesPorTipo);
        }
      } else {
        setToast({ tipo: "erro", mensagem: data.error || "Erro ao carregar solicitações." });
      }
    } catch {
      setToast({ tipo: "erro", mensagem: "Falha de comunicação com o servidor." });
    } finally {
      setLoading(false);
    }
  }, [filtroStatus, tipoAtivo]);

  useEffect(() => {
    carregarSolicitacoes();
  }, [carregarSolicitacoes]);

  // Limpa toast após 4s
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Ação de Aprovação
  const handleAprovar = async (solicitacao: SolicitacaoItem) => {
    setActionLoading(solicitacao.id);
    try {
      const res = await fetch("/api/admin/solicitacoes/aprovar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ solicitacaoId: solicitacao.id, tipo: tipoAtivo }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setToast({
          tipo: "sucesso",
          mensagem:
            tipoAtivo === "professor"
              ? `Solicitação de "${solicitacao.nome_completo}" aprovada! Professor ativado com sucesso.`
              : `Solicitação de "${solicitacao.nome_completo}" aprovada! Aluno vinculado com sucesso.`,
        });
        carregarSolicitacoes();
      } else {
        setToast({ tipo: "erro", mensagem: data.error || "Falha ao aprovar cadastro." });
      }
    } catch {
      setToast({ tipo: "erro", mensagem: "Erro ao executar aprovação." });
    } finally {
      setActionLoading(null);
    }
  };

  // Ação de Rejeição
  const handleConfirmarRejeicao = async () => {
    if (!solicitacaoParaRejeitar) return;
    if (motivoRejeicao.trim().length < 5) {
      setToast({ tipo: "erro", mensagem: "A justificativa deve conter pelo menos 5 caracteres." });
      return;
    }

    setActionLoading(solicitacaoParaRejeitar.id);
    try {
      const res = await fetch("/api/admin/solicitacoes/rejeitar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          solicitacaoId: solicitacaoParaRejeitar.id,
          motivo: motivoRejeicao.trim(),
          tipo: tipoAtivo,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setToast({
          tipo: "sucesso",
          mensagem: `Solicitação de "${solicitacaoParaRejeitar.nome_completo}" rejeitada.`,
        });
        setSolicitacaoParaRejeitar(null);
        setMotivoRejeicao("");
        carregarSolicitacoes();
      } else {
        setToast({ tipo: "erro", mensagem: data.error || "Falha ao rejeitar solicitação." });
      }
    } catch {
      setToast({ tipo: "erro", mensagem: "Erro ao executar rejeição." });
    } finally {
      setActionLoading(null);
    }
  };

  // Ação de Reconsideração
  const handleReconsiderar = async (solicitacao: SolicitacaoItem) => {
    setActionLoading(solicitacao.id);
    try {
      const res = await fetch("/api/admin/solicitacoes/reconsiderar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ solicitacaoId: solicitacao.id, tipo: tipoAtivo }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setToast({
          tipo: "sucesso",
          mensagem: `Solicitação retornada ao status pendente para reanálise.`,
        });
        carregarSolicitacoes();
      } else {
        setToast({ tipo: "erro", mensagem: data.error || "Falha ao reconsiderar." });
      }
    } catch {
      setToast({ tipo: "erro", mensagem: "Erro ao executar reconsideração." });
    } finally {
      setActionLoading(null);
    }
  };

  // Filtro por texto na tela
  const filtradas = solicitacoes.filter((item) => {
    if (!termoBusca) return true;
    const t = termoBusca.toLowerCase();
    return (
      item.nome_completo.toLowerCase().includes(t) ||
      item.email_normalizado.toLowerCase().includes(t) ||
      item.telefone_e164.includes(t) ||
      (item.objetivo_ingles || "").toLowerCase().includes(t) ||
      (item.biografia_curta || "").toLowerCase().includes(t) ||
      (item.idiomas_falados || []).some((id) => id.toLowerCase().includes(t))
    );
  });

  return (
    <div className="space-y-6">
      {/* Toast Alert */}
      {toast && (
        <div
          role="status"
          className={`fixed top-4 right-4 z-50 p-4 rounded-2xl shadow-xl flex items-center gap-3 text-sm border animate-in slide-in-from-top-2 ${
            toast.tipo === "sucesso"
              ? "bg-emerald-950 border-emerald-800 text-emerald-200"
              : "bg-rose-950 border-rose-800 text-rose-200"
          }`}
        >
          {toast.tipo === "sucesso" ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span>{toast.mensagem}</span>
        </div>
      )}

      {/* Header da Página */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Solicitações de Cadastro</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
              {contadores.pendentes} pendentes
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Fila de homologação e aprovação de novos discentes e professores cadastrados pelo portal público.
          </p>
        </div>

        {/* Seletor de Tipo (Alunos vs Professores) */}
        <div className="inline-flex items-center p-1 rounded-2xl bg-slate-100 border border-slate-200/80 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setSolicitacaoDetalhes(null);
              setTipoAtivo("aluno");
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 ${
              tipoAtivo === "aluno"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Alunos</span>
            {pendentesPorTipo.alunos > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                {pendentesPorTipo.alunos}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setSolicitacaoDetalhes(null);
              setTipoAtivo("professor");
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 ${
              tipoAtivo === "professor"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Professores</span>
            {pendentesPorTipo.professores > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                {pendentesPorTipo.professores}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Barra de Filtros e Busca */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row gap-4 justify-between items-center">
        {/* Abas de Status */}
        <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <button
            onClick={() => setFiltroStatus("pendentes")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 shrink-0 ${
              filtroStatus === "pendentes"
                ? "bg-amber-500 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <Clock className="w-3.5 h-3.5" /> Pendentes ({contadores.pendentes})
          </button>
          <button
            onClick={() => setFiltroStatus("aprovados")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 shrink-0 ${
              filtroStatus === "aprovados"
                ? "bg-emerald-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Aprovados ({contadores.aprovados})
          </button>
          <button
            onClick={() => setFiltroStatus("rejeitados")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 shrink-0 ${
              filtroStatus === "rejeitados"
                ? "bg-rose-600 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <XCircle className="w-3.5 h-3.5" /> Rejeitados ({contadores.rejeitados})
          </button>
          <button
            onClick={() => setFiltroStatus("todos")}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 shrink-0 ${
              filtroStatus === "todos"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            Todos ({contadores.todos})
          </button>
        </div>

        {/* Campo de Busca */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nome, e-mail ou telefone..."
            value={termoBusca}
            onChange={(e) => setTermoBusca(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 transition"
          />
        </div>
      </div>

      {/* Tabela de Solicitações */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400">
            <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <span className="text-xs">Carregando solicitações de cadastro...</span>
          </div>
        ) : filtradas.length === 0 ? (
          <div className="p-12 text-center">
            <UserCheck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-700">Nenhuma solicitação encontrada</h3>
            <p className="text-xs text-slate-400 mt-1">
              Não há cadastros com os filtros selecionados no momento.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">{tipoAtivo === "professor" ? "Professor / Contato" : "Aluno / Contato"}</th>
                  <th className="py-3 px-4">{tipoAtivo === "professor" ? "Idiomas / Biografia" : "Objetivo / Nível"}</th>
                  <th className="py-3 px-4">{tipoAtivo === "professor" ? "Nascimento" : "WhatsApp"}</th>
                  <th className="py-3 px-4">Data Solicitação</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtradas.map((sol) => {
                  const isBusy = actionLoading === sol.id;
                  return (
                    <tr key={sol.id} className="hover:bg-slate-50/60 transition">
                      {/* Aluno e Contato */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900 text-sm">{sol.nome_completo}</div>
                        <div className="flex items-center gap-3 text-slate-500 text-[11px] mt-0.5">
                          <span className="flex items-center gap-1">
                            <Mail className="w-3 h-3 text-slate-400" /> {sol.email_normalizado}
                          </span>
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" /> {sol.telefone_e164}
                          </span>
                        </div>
                      </td>

                      {/* Objetivo / Idiomas */}
                      <td className="py-3.5 px-4">
                        {tipoAtivo === "professor" ? (
                          <>
                            <div className="flex flex-wrap gap-1 mb-1">
                              {(sol.idiomas_falados || []).map((lang) => (
                                <span
                                  key={lang}
                                  className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-medium text-[10px] border border-indigo-200"
                                >
                                  {lang}
                                </span>
                              ))}
                            </div>
                            <div className="text-[11px] text-slate-500 line-clamp-1 max-w-xs">
                              {sol.biografia_curta || "Sem biografia"}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="text-slate-800 font-medium">{sol.objetivo_ingles}</div>
                            <div className="text-[11px] text-slate-400">
                              {sol.nivel_declarado ? `Nível Declarado: ${sol.nivel_declarado}` : "Nivelamento Pendente"}
                            </div>
                          </>
                        )}
                      </td>

                      {/* WhatsApp Consent ou Data Nascimento */}
                      <td className="py-3.5 px-4">
                        {tipoAtivo === "professor" ? (
                          <span className="text-slate-700 font-medium text-[11px]">
                            {sol.data_nascimento || "Não informada"}
                          </span>
                        ) : sol.aceitou_whatsapp ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium text-[10px] border border-emerald-200">
                            Autorizado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 font-medium text-[10px]">
                            Não optou
                          </span>
                        )}
                      </td>

                      {/* Data de Criação */}
                      <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                        {new Date(sol.created_at).toLocaleDateString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4">
                        {sol.status === "pendente" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 font-semibold text-[11px] border border-amber-200">
                            <Clock className="w-3 h-3" /> Pendente
                          </span>
                        )}
                        {sol.status === "aprovado" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 font-semibold text-[11px] border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" /> Aprovado
                          </span>
                        )}
                        {sol.status === "rejeitado" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 text-rose-800 font-semibold text-[11px] border border-rose-200">
                            <XCircle className="w-3 h-3" /> Rejeitado
                          </span>
                        )}
                        {sol.status === "cancelado" && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-semibold text-[11px]">
                            Cancelado
                          </span>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSolicitacaoDetalhes(sol)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition"
                            title="Ver Detalhes"
                            aria-label="Ver Detalhes"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {sol.status === "pendente" && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleAprovar(sol)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] flex items-center gap-1 shadow-xs transition disabled:opacity-50"
                              >
                                <Check className="w-3.5 h-3.5" /> Aprovar
                              </button>

                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setSolicitacaoParaRejeitar(sol);
                                  setMotivoRejeicao("");
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 font-semibold text-[11px] flex items-center gap-1 transition disabled:opacity-50"
                              >
                                <X className="w-3.5 h-3.5" /> Rejeitar
                              </button>
                            </>
                          )}

                          {sol.status === "rejeitado" && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleReconsiderar(sol)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] flex items-center gap-1 transition disabled:opacity-50"
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Reconsiderar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL 1: DETALHES COMPLETOS DA SOLICITAÇÃO */}
      {solicitacaoDetalhes && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 animate-in fade-in zoom-in-95">
            <div className="flex justify-between items-start pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Detalhes da Solicitação</h3>
                <span className="text-xs text-slate-400">ID: {solicitacaoDetalhes.id}</span>
              </div>
              <button
                type="button"
                onClick={() => setSolicitacaoDetalhes(null)}
                className="p-1 rounded-xl text-slate-400 hover:bg-slate-100"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-3.5 text-xs text-slate-700">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-2xl">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Nome Completo</span>
                  <span className="font-bold text-slate-900 text-sm">{solicitacaoDetalhes.nome_completo}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Status Atual</span>
                  <span className="font-semibold text-slate-800 uppercase">{solicitacaoDetalhes.status}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">E-mail</span>
                  <span className="font-medium text-slate-900">{solicitacaoDetalhes.email_normalizado}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Telefone E.164</span>
                  <span className="font-medium text-slate-900">{solicitacaoDetalhes.telefone_e164}</span>
                </div>
              </div>

              {tipoAtivo === "professor" ? (
                <div className="space-y-3">
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Data de Nascimento</span>
                    <span className="font-medium text-slate-800">
                      {solicitacaoDetalhes.data_nascimento || "Não informada"}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Idiomas Falados</span>
                    <div className="flex flex-wrap gap-1.5">
                      {(solicitacaoDetalhes.idiomas_falados || []).map((lang) => (
                        <span
                          key={lang}
                          className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 font-medium text-[11px] border border-indigo-200"
                        >
                          {lang}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Biografia Curta</span>
                    <p className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 whitespace-pre-wrap">
                      {solicitacaoDetalhes.biografia_curta || "Não informada"}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Objetivo Principal</span>
                      <p className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 font-medium">
                        {solicitacaoDetalhes.objetivo_ingles}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Idioma que deseja aprender</span>
                      <p className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 font-medium">
                        {solicitacaoDetalhes.idioma_desejado || "Não informado"}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Data de Nascimento</span>
                      <span>{solicitacaoDetalhes.data_nascimento || "Não informada"}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Nível Declarado</span>
                      <span>{solicitacaoDetalhes.nivel_declarado || "Nivelamento pendente"}</span>
                    </div>
                  </div>

                  {(solicitacaoDetalhes.idade ||
                    solicitacaoDetalhes.nacionalidade ||
                    solicitacaoDetalhes.profissao ||
                    solicitacaoDetalhes.nivel_escolar ||
                    solicitacaoDetalhes.sobre_aluno ||
                    solicitacaoDetalhes.interesses ||
                    solicitacaoDetalhes.biografia) && (
                    <div className="pt-2 border-t border-slate-100 space-y-2.5">
                      <span className="text-slate-500 block text-[10px] uppercase font-bold tracking-wider">
                        Perfil Pessoal (Transferido para a ficha do aluno ao aprovar)
                      </span>

                      <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-100">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Idade</span>
                          <span className="font-medium text-slate-800">
                            {solicitacaoDetalhes.idade ? `${solicitacaoDetalhes.idade} anos` : "Não informada"}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Nacionalidade</span>
                          <span className="font-medium text-slate-800">
                            {solicitacaoDetalhes.nacionalidade || "Não informada"}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Profissão</span>
                          <span className="font-medium text-slate-800">
                            {solicitacaoDetalhes.profissao || "Não informada"}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Nível Escolar</span>
                          <span className="font-medium text-slate-800">
                            {solicitacaoDetalhes.nivel_escolar || "Não informado"}
                          </span>
                        </div>
                      </div>

                      {solicitacaoDetalhes.interesses && (
                        <div className="space-y-1">
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Interesses</span>
                          <p className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
                            {solicitacaoDetalhes.interesses}
                          </p>
                        </div>
                      )}

                      {(solicitacaoDetalhes.biografia || solicitacaoDetalhes.sobre_aluno) && (
                        <div className="space-y-1">
                          <span className="text-slate-400 block text-[10px] uppercase font-semibold">Biografia</span>
                          <p className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 whitespace-pre-wrap">
                            {(() => {
                              const bio = (solicitacaoDetalhes.biografia || "").trim();
                              const sobre = (solicitacaoDetalhes.sobre_aluno || "").trim();
                              if (!bio) return sobre;
                              if (!sobre || bio.toLowerCase().includes(sobre.toLowerCase())) return bio;
                              return `${bio}\n\n${sobre}`;
                            })()}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Termos de Uso</span>
                  <span className="text-emerald-700 font-semibold">Aceitos ({solicitacaoDetalhes.versao_termos})</span>
                </div>
                {tipoAtivo === "aluno" && (
                  <div>
                    <span className="text-slate-400 block text-[10px] uppercase font-semibold">Notificações WhatsApp</span>
                    <span>{solicitacaoDetalhes.aceitou_whatsapp ? "Sim, autorizado" : "Não autorizado"}</span>
                  </div>
                )}
              </div>

              {solicitacaoDetalhes.motivo_rejeicao && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800">
                  <span className="font-bold block mb-0.5 text-[11px]">Justificativa de Rejeição:</span>
                  <p>{solicitacaoDetalhes.motivo_rejeicao}</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setSolicitacaoDetalhes(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: JUSTIFICATIVA DE REJEIÇÃO */}
      {solicitacaoParaRejeitar && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-6 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 text-rose-600 mb-3">
              <XCircle className="w-6 h-6" />
              <h3 className="text-base font-bold text-slate-900">Rejeitar Solicitação</h3>
            </div>

            <p className="text-xs text-slate-500 mb-4">
              Informe a justificativa interna para a rejeição da solicitação de{" "}
              <strong className="text-slate-800">{solicitacaoParaRejeitar.nome_completo}</strong>.
            </p>

            <div className="space-y-2 mb-5">
              <label htmlFor="motivoRejeicaoInput" className="block text-[11px] font-semibold text-slate-700 uppercase">
                Justificativa Interna <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="motivoRejeicaoInput"
                rows={3}
                required
                value={motivoRejeicao}
                onChange={(e) => setMotivoRejeicao(e.target.value)}
                placeholder="Ex: Dados de contato inconsistentes; Aluno já matriculado presencialmente..."
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-500 transition"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSolicitacaoParaRejeitar(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={motivoRejeicao.trim().length < 5 || actionLoading === solicitacaoParaRejeitar.id}
                onClick={handleConfirmarRejeicao}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs transition disabled:opacity-50"
              >
                Confirmar Rejeição
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
