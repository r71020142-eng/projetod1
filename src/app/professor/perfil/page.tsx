"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import {
  Save,
  CheckCircle,
  AlertTriangle,
  Lock,
} from "lucide-react";

export default function ProfessorPerfilPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sucesso, setSucesso] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Editable fields
  const [nomeCompleto, setNomeCompleto] = useState("");
  const [telefone, setTelefone] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");
  const [biografia, setBiografia] = useState("");
  const [idiomas, setIdiomas] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");

  // Read-only fields
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("ativo");
  const [professorId, setProfessorId] = useState("");

  useEffect(() => {
    async function carregarPerfil() {
      try {
        setLoading(true);
        const res = await fetch("/api/professor/perfil");
        const json = await res.json();

        if (res.ok && json.professor) {
          const p = json.professor;
          setNomeCompleto(p.nome_completo || "");
          setEmail(p.email || "");
          setTelefone(p.telefone || "");
          setDataNascimento(p.data_nascimento || "");
          setBiografia(p.biografia_pedagogica || "");
          setIdiomas(
            Array.isArray(p.idiomas_falados)
              ? p.idiomas_falados.join(", ")
              : p.idiomas_falados || ""
          );
          setAvatarUrl(p.avatar_url || "");
          setStatus(p.status || "ativo");
          setProfessorId(p.id || "");
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Erro ao carregar perfil docente");
      } finally {
        setLoading(false);
      }
    }

    carregarPerfil();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSucesso(false);

    try {
      const idiomasArray = idiomas
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/professor/perfil", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome_completo: nomeCompleto.trim(),
          telefone: telefone.trim(),
          data_nascimento: dataNascimento.trim() || null,
          biografia_pedagogica: biografia.trim(),
          idiomas_falados: idiomasArray,
          avatar_url: avatarUrl.trim() || null,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Erro ao atualizar dados");
        return;
      }

      setSucesso(true);
      setTimeout(() => setSucesso(false), 4000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[350px] gap-2">
        <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        <p className="text-xs text-slate-500">Carregando seu perfil...</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Meu Perfil Docente
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Atualize seus dados de contato, biografia e idiomas para visibilidade institucional.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Card Foto & Identidade */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row items-center gap-6">
          <div className="relative w-20 h-20 rounded-full overflow-hidden bg-gradient-to-tr from-indigo-700 to-indigo-500 text-white font-extrabold text-2xl flex items-center justify-center shadow-md shrink-0">
            {avatarUrl ? (
              <Image src={avatarUrl} alt={nomeCompleto} fill className="object-cover" />
            ) : (
              <span>{nomeCompleto ? nomeCompleto.slice(0, 2).toUpperCase() : "PR"}</span>
            )}
          </div>

          <div className="space-y-1.5 text-center sm:text-left flex-1">
            <h2 className="text-base font-bold text-slate-900">{nomeCompleto}</h2>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-indigo-50 text-indigo-700">
                Professor Ativo
              </span>
              <span className="text-xs text-slate-500">{email}</span>
            </div>
            <p className="text-[11px] text-slate-400">
              ID Institucional: <span className="font-mono">{professorId}</span>
            </p>
          </div>
        </div>

        {/* Mensagens de Feedback */}
        {sucesso && (
          <div
            className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2"
            role="alert"
            aria-live="polite"
          >
            <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Perfil atualizado com sucesso no sistema!</span>
          </div>
        )}

        {error && (
          <div
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2"
            role="alert"
            aria-live="assertive"
          >
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Formulário de Campos Pessoais Autorizados */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-3">
            Informações Pessoais
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="input-nome" className="block text-xs font-bold text-slate-700 mb-1">
                Nome Completo *
              </label>
              <input
                id="input-nome"
                type="text"
                value={nomeCompleto}
                onChange={(e) => setNomeCompleto(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label htmlFor="input-telefone" className="block text-xs font-bold text-slate-700 mb-1">
                Telefone / WhatsApp
              </label>
              <input
                id="input-telefone"
                type="tel"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="+55 11 99999-9999"
                className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="input-data-nascimento" className="block text-xs font-bold text-slate-700 mb-1">
                Data de Nascimento
              </label>
              <input
                id="input-data-nascimento"
                type="date"
                value={dataNascimento}
                onChange={(e) => setDataNascimento(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="input-avatar" className="block text-xs font-bold text-slate-700 mb-1">
                URL da Foto de Avatar
              </label>
              <input
                id="input-avatar"
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://exemplo.com/avatar.jpg"
                className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="input-idiomas" className="block text-xs font-bold text-slate-700 mb-1">
                Idiomas Falados (separados por vírgula)
              </label>
              <input
                id="input-idiomas"
                type="text"
                value={idiomas}
                onChange={(e) => setIdiomas(e.target.value)}
                placeholder="Inglês, Espanhol, Português"
                className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="textarea-bio" className="block text-xs font-bold text-slate-700 mb-1">
              Biografia e Trajetória Pedagógica
            </label>
            <textarea
              id="textarea-bio"
              rows={4}
              value={biografia}
              onChange={(e) => setBiografia(e.target.value)}
              placeholder="Descreva sua experiência de docência, áreas de especialidade e abordagem..."
              className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Campos Imutáveis do Sistema (Exibidos com Lock para Transparência) */}
        <div className="bg-slate-50/70 rounded-2xl p-6 border border-slate-200/60 space-y-3">
          <div className="flex items-center gap-2 text-slate-600">
            <Lock className="w-4 h-4 text-slate-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider">
              Campos Administrativos (Imutáveis)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600">
            <div className="bg-white p-3 rounded-xl border border-slate-200/80">
              <span className="text-[10px] text-slate-400 block font-medium">Papel no Sistema</span>
              <span className="font-bold text-slate-800">Professor</span>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-200/80">
              <span className="text-[10px] text-slate-400 block font-medium">Status da Conta</span>
              <span className="font-bold text-emerald-700 capitalize">{status}</span>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-200/80">
              <span className="text-[10px] text-slate-400 block font-medium">E-mail de Login</span>
              <span className="font-bold text-slate-800 truncate block">{email}</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 italic">
            Alterações de papel, e-mail de acesso ou status exigem solicitação formal à coordenação acadêmica.
          </p>
        </div>

        {/* Botão de Envio */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-md shadow-indigo-600/20 transition-all focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "Salvando Alterações..." : "Salvar Alterações"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
