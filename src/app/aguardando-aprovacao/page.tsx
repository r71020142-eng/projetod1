"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  LogOut,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface SolicitacaoStatus {
  status: "pendente" | "aprovado" | "rejeitado" | "cancelado";
  nomeCompleto: string;
  email: string;
  telefoneE164: string;
  createdAt: string;
  motivoRejeicao?: string | null;
}

export default function AguardandoAprovacaoPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [emailUser, setEmailUser] = useState<string>("");
  const [perfilRole, setPerfilRole] = useState<"aluno" | "professor">("aluno");
  const [solicitacao, setSolicitacao] = useState<SolicitacaoStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const carregarStatus = useCallback(async () => {
    setRefreshing(true);
    const supabase = createClient();

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      setEmailUser(user.email || "");

      // Verifica status atual no perfil
      const { data: perfil } = await supabase
        .from("perfis")
        .select("role, status")
        .eq("id", user.id)
        .maybeSingle();

      if (perfil?.role === "professor") {
        setPerfilRole("professor");
      }

      if (perfil?.status === "ativo") {
        if (perfil.role === "professor") {
          router.push("/professor");
          return;
        }
        if (perfil.role === "aluno") {
          router.push("/aluno");
          return;
        }
        if (perfil.role === "admin") {
          router.push("/admin");
          return;
        }
      }

      const tabelaSol =
        perfil?.role === "professor"
          ? "solicitacoes_cadastro_professores"
          : "solicitacoes_cadastro_alunos";

      // Consulta a solicitação do usuário logado (respeitando RLS auth_user_id = auth.uid())
      const { data: solData } = await supabase
        .from(tabelaSol)
        .select("status, nome_completo, email_normalizado, telefone_e164, created_at, motivo_rejeicao")
        .eq("auth_user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (solData) {
        setSolicitacao({
          status: solData.status,
          nomeCompleto: solData.nome_completo,
          email: solData.email_normalizado,
          telefoneE164: solData.telefone_e164,
          createdAt: solData.created_at,
          motivoRejeicao: solData.motivo_rejeicao,
        });

        if (solData.status === "aprovado") {
          router.push(perfil?.role === "professor" ? "/professor" : "/aluno");
          return;
        }
      } else {
        // Se não tiver registro em solicitacoes, mas perfil está inativo
        setSolicitacao({
          status: "pendente",
          nomeCompleto: perfil?.role === "professor" ? "Professor" : "Aluno",
          email: user.email || "",
          telefoneE164: "",
          createdAt: new Date().toISOString(),
        });
      }
    } catch {
      // Falha silenciosa de rede
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    carregarStatus();
  }, [carregarStatus]);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm">Verificando status de aprovação...</span>
        </div>
      </div>
    );
  }

  const statusAtual = solicitacao?.status || "pendente";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Decorativo */}
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/40 via-slate-950 to-amber-950/20 pointer-events-none" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-xl relative z-10">
        {/* Cabeçalho */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-3 group">
            <div className="w-14 h-14 rounded-2xl bg-[#080a19] border border-[#EDB84E]/30 p-1.5 shadow-xl overflow-hidden flex items-center justify-center group-hover:border-amber-400/50 transition">
              <Image
                src="/assets/logo/juno-logo.png"
                alt="Juno Academy"
                width={56}
                height={56}
                className="w-full h-full object-contain"
                priority
              />
            </div>
            <div className="text-left">
              <span className="text-2xl font-bold tracking-tight text-white block">
                JUNO <span className="text-amber-400">ACADEMY</span>
              </span>
            </div>
          </Link>
        </div>

        {/* Card Principal */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-8 sm:p-10 shadow-2xl backdrop-blur-md">
          {/* Status: PENDENTE */}
          {statusAtual === "pendente" && (
            <div className="text-center">
              <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/30 rounded-2xl flex items-center justify-center mx-auto mb-6 text-amber-400 animate-pulse">
                <Clock className="w-8 h-8" />
              </div>

              <h1 className="text-2xl font-extrabold text-white mb-2">
                Cadastro em Análise Pedagógica
              </h1>
              <p className="text-sm text-slate-400 mb-6">
                Sua solicitação de acesso está aguardando liberação pela coordenação da Juno Academy.
              </p>

              {/* Informações da Conta */}
              <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-left space-y-2.5 mb-8 text-xs">
                <div className="flex justify-between items-center py-1 border-b border-slate-800/80">
                  <span className="text-slate-400">E-mail Conectado:</span>
                  <span className="text-white font-medium">{emailUser}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-800/80">
                  <span className="text-slate-400">Situação da Conta:</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold text-[11px] border border-amber-500/30">
                    Aguardando Aprovação
                  </span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-slate-400">Próxima Etapa:</span>
                  <span className="text-slate-300">
                    {perfilRole === "professor"
                      ? "Liberação do perfil docente e turmas"
                      : "Liberação de matrícula e turmas"}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-indigo-950/30 border border-indigo-900/50 text-indigo-300 text-xs text-left flex items-start gap-3 mb-8">
                <ShieldCheck className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
                <span>
                  {perfilRole === "professor"
                    ? "Assim que seu cadastro docente for homologado pela coordenação, você terá acesso integral ao portal do professor, turmas e agenda."
                    : "Assim que sua matrícula for homologada pela secretaria, você receberá um aviso e terá acesso integral aos módulos, aulas síncronas e flashcards."}
                </span>
              </div>
            </div>
          )}

          {/* Status: APROVADO */}
          {statusAtual === "aprovado" && (
            <div className="text-center">
              <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center justify-center mx-auto mb-6 text-emerald-400">
                <CheckCircle2 className="w-8 h-8" />
              </div>

              <h1 className="text-2xl font-extrabold text-white mb-2">
                Acesso Liberado!
              </h1>
              <p className="text-sm text-slate-400 mb-6">
                {perfilRole === "professor"
                  ? "Sua solicitação de cadastro docente foi aprovada pela coordenação. Você já pode acessar o portal do professor."
                  : "Sua solicitação de cadastro foi aprovada pela coordenação. Você já pode acessar a plataforma discente."}
              </p>

              <Link
                href="/aluno"
                className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3.5 px-6 rounded-xl shadow-lg transition flex items-center justify-center gap-2 text-sm mb-4"
              >
                Entrar no Portal do Aluno <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}

          {/* Status: REJEITADO */}
          {statusAtual === "rejeitado" && (
            <div className="text-center">
              <div className="w-16 h-16 bg-rose-500/10 border border-rose-500/30 rounded-2xl flex items-center justify-center mx-auto mb-6 text-rose-400">
                <XCircle className="w-8 h-8" />
              </div>

              <h1 className="text-2xl font-extrabold text-white mb-2">
                Cadastro Não Aprovado
              </h1>
              <p className="text-sm text-slate-400 mb-6">
                Não foi possível homologar sua solicitação de matrícula no momento.
              </p>

              <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-800/80 text-rose-200 text-xs text-left mb-8">
                <span className="font-semibold block mb-1">Informações:</span>
                <span>
                  {solicitacao?.motivoRejeicao ||
                    "Entre em contato com a secretaria da Juno Academy para regularizar sua inscrição e agendar seu teste de nivelamento."}
                </span>
              </div>
            </div>
          )}

          {/* Ações Inferiores: Atualizar e Sair */}
          <div className="flex flex-col sm:flex-row gap-3 pt-6 border-t border-slate-800">
            <button
              type="button"
              onClick={carregarStatus}
              disabled={refreshing}
              className="flex-1 bg-slate-800 hover:bg-slate-700 text-white font-medium py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Verificando..." : "Atualizar Status"}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 bg-slate-950 hover:bg-rose-950/40 border border-slate-800 hover:border-rose-900/50 text-slate-400 hover:text-rose-300 font-medium py-3 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sair da Conta
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
