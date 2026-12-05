"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  FileText,
  Plus,
  Search,
  ExternalLink,
  Archive,
  AlertTriangle,
  X,
  BookOpen,
} from "lucide-react";
import { useProfessorIdentity } from "../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

interface MaterialRow {
  id: string;
  titulo: string;
  descricao: string | null;
  tipo: string | null;
  categoria: string | null;
  nivel_recomendado: string | null;
  status: string | null;
  destino_tipo: string | null;
  destino_id: string;
  arquivo_url: string | null;
  link_externo: string | null;
  data_publicacao: string | null;
  created_at: string;
  autor_id: string;
}

interface MaterialItem {
  id: string;
  titulo: string;
  descricao: string;
  tipo: string;
  categoria: string;
  nivelRecomendado: string;
  status: string;
  destinoTipo: string;
  destinoId: string;
  arquivoUrl: string | null;
  linkExterno: string | null;
  dataPublicacao: string;
  isOwner: boolean;
}

export default function ProfessorMateriaisPage() {
  const identity = useProfessorIdentity();
  const [loading, setLoading] = useState(true);
  const [materiais, setMateriais] = useState<MaterialItem[]>([]);
  const [turmas, setTurmas] = useState<{ id: string; nome: string }[]>([]);
  const [busca, setBusca] = useState("");

  // Modal Novo Material
  const [isNovoOpen, setIsNovoOpen] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [tipo, setTipo] = useState("pdf");
  const [nivel, setNivel] = useState("todos");
  const [destinoId, setDestinoId] = useState("");
  const [linkExterno, setLinkExterno] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const carregarMateriais = useCallback(async () => {
    if (!identity?.professorId) {
      setLoading(false);
      return;
    }

    const supabase = getBrowserSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const profId = identity.professorId;

      // 1. Carrega turmas do professor para destinos
      const { data: turmasData } = await supabase
        .from("turmas")
        .select("id, nome")
        .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`)
        .neq("status", "arquivada");

      setTurmas(turmasData || []);
      if ((turmasData || []).length > 0 && !destinoId) {
        setDestinoId(turmasData![0].id);
      }

      // 2. Carrega materiais autorizados via RLS
      const { data: matData, error: matError } = await supabase
        .from("materiais")
        .select("*")
        .order("created_at", { ascending: false });

      if (matError) {
        console.error("[Professor Materiais] Erro ao carregar materiais:", matError);
      }

      const rawMat = (matData || []) as unknown as MaterialRow[];
      const formatados: MaterialItem[] = rawMat.map((m) => ({
        id: m.id,
        titulo: m.titulo,
        descricao: m.descricao || "",
        tipo: m.tipo || "pdf",
        categoria: m.categoria || "Geral",
        nivelRecomendado: m.nivel_recomendado || "todos",
        status: m.status || "publicado",
        destinoTipo: m.destino_tipo || "turma",
        destinoId: m.destino_id,
        arquivoUrl: m.arquivo_url,
        linkExterno: m.link_externo,
        dataPublicacao: m.data_publicacao || m.created_at,
        isOwner: m.autor_id === profId,
      }));

      setMateriais(formatados);
    } catch (err) {
      console.error("[Professor Materiais] Erro geral:", err);
    } finally {
      setLoading(false);
    }
  }, [identity?.professorId, destinoId]);

  useEffect(() => {
    carregarMateriais();
  }, [carregarMateriais]);

  const handleSalvarMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);

    if (!titulo.trim() || !destinoId) {
      setModalError("Preencha o título e selecione a turma de destino.");
      return;
    }

    setSaving(true);
    try {
      let arquivoUrlFinal: string | null = null;
      let arquivoNomeFinal: string | null = null;
      let arquivosFinal: Array<{ url: string; nome: string; tamanho?: number; tipo?: string }> = [];

      // Se enviou arquivo físico, usa a rota segura de upload da S0
      if (arquivo) {
        const formData = new FormData();
        formData.append("file", arquivo);
        formData.append("destinoTipo", "turma");
        formData.append("destinoId", destinoId);

        const uploadRes = await fetch("/api/materiais/upload", {
          method: "POST",
          body: formData,
        });

        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok || !uploadJson.success) {
          setModalError(uploadJson.error || "Erro no upload do arquivo.");
          setSaving(false);
          return;
        }

        const primeiroUpload = Array.isArray(uploadJson.files) ? uploadJson.files[0] : null;
        arquivoUrlFinal =
          primeiroUpload?.url ||
          uploadJson.url ||
          uploadJson.data?.publicUrl ||
          uploadJson.data?.path ||
          null;
        arquivoNomeFinal =
          primeiroUpload?.fileName ||
          uploadJson.fileName ||
          uploadJson.data?.originalName ||
          arquivo.name;

        if (arquivoUrlFinal) {
          arquivosFinal = [
            {
              url: arquivoUrlFinal,
              nome: arquivoNomeFinal || arquivo.name,
              tamanho: primeiroUpload?.size || uploadJson.size || arquivo.size,
              tipo: primeiroUpload?.type || uploadJson.type || tipo,
            },
          ];
        }
      }

      const supabase = getBrowserSupabaseClient();
      if (!supabase) throw new Error("Cliente Supabase indisponível");

      // Inserção na tabela materiais (RLS valida autor_id e destino_id)
      const { error: insertError } = await supabase.from("materiais").insert({
        titulo: titulo.trim(),
        descricao: descricao.trim() || null,
        tipo,
        categoria: "Pedagógico",
        nivel_recomendado: nivel,
        autor_id: identity?.professorId,
        autor_nome: identity?.nomeCompleto,
        data_publicacao: new Date().toISOString().split("T")[0],
        status: "publicado",
        destino_tipo: "turma",
        destino_id: destinoId,
        link_externo: linkExterno.trim() || null,
        arquivo_url: arquivoUrlFinal,
        arquivo_nome: arquivoNomeFinal,
        arquivos: arquivosFinal,
      });

      if (insertError) {
        setModalError(insertError.message);
        setSaving(false);
        return;
      }

      setIsNovoOpen(false);
      setTitulo("");
      setDescricao("");
      setArquivo(null);
      setLinkExterno("");
      await carregarMateriais();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : "Erro inesperado ao salvar material.");
    } finally {
      setSaving(false);
    }
  };

  const handleArquivar = async (materialId: string) => {
    if (!confirm("Deseja arquivar este material didático?")) return;

    try {
      const supabase = getBrowserSupabaseClient();
      if (!supabase) return;

      const { error } = await supabase
        .from("materiais")
        .update({ status: "arquivado" })
        .eq("id", materialId)
        .eq("autor_id", identity?.professorId);

      if (error) {
        alert(error.message);
        return;
      }

      await carregarMateriais();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erro ao arquivar material.");
    }
  };

  const materiaisFiltrados = materiais.filter((m) => {
    if (!busca.trim()) return true;
    const q = busca.toLowerCase();
    return (
      m.titulo.toLowerCase().includes(q) ||
      m.tipo.toLowerCase().includes(q) ||
      m.descricao.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Materiais Didáticos
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Publique e compartilhe PDFs, arquivos de apoio e links com suas turmas.
          </p>
        </div>

        <button
          onClick={() => setIsNovoOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md shadow-indigo-600/20 transition-all focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
        >
          <Plus className="w-4 h-4" />
          <span>Publicar Material</span>
        </button>
      </div>

      {/* Busca */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Buscar por título ou descrição..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {/* Grid de Materiais */}
      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-[300px] gap-2">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="text-xs text-slate-500">Carregando materiais...</p>
        </div>
      ) : materiaisFiltrados.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {materiaisFiltrados.map((item) => (
            <div
              key={item.id}
              className={`bg-white rounded-2xl p-5 border flex flex-col justify-between transition-all ${
                item.status === "arquivado"
                  ? "border-slate-200 bg-slate-50 opacity-60"
                  : "border-slate-200/80 hover:border-indigo-400 shadow-xs hover:shadow-md"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider bg-indigo-50 text-indigo-700">
                    {item.tipo}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400">
                    Nível: {item.nivelRecomendado}
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900">{item.titulo}</h3>
                {item.descricao && (
                  <p className="text-xs text-slate-600 line-clamp-2">{item.descricao}</p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {item.arquivoUrl && (
                    <a
                      href={item.arquivoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Abrir Anexo</span>
                    </a>
                  )}
                  {item.linkExterno && (
                    <a
                      href={item.linkExterno}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Link</span>
                    </a>
                  )}
                </div>

                {item.isOwner && item.status !== "arquivado" && (
                  <button
                    onClick={() => handleArquivar(item.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors text-xs"
                    title="Arquivar material"
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
          <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-800">Nenhum material encontrado</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Publique materiais de apoio exclusivos para suas turmas.
          </p>
        </div>
      )}

      {/* Modal de Publicação de Material */}
      {isNovoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                Publicar Material para Turma
              </h2>
              <button
                onClick={() => setIsNovoOpen(false)}
                className="p-1 text-slate-400 hover:bg-slate-200 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarMaterial} className="p-6 overflow-y-auto space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Turma de Destino *</label>
                <select
                  value={destinoId}
                  onChange={(e) => setDestinoId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  {turmas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Título do Material *</label>
                <input
                  type="text"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex: Guia de Expressões Idiomáticas em Negócios"
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Formato</label>
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="pdf">Documento PDF</option>
                    <option value="video">Vídeo</option>
                    <option value="audio">Áudio (Listening)</option>
                    <option value="link">Link Externo</option>
                    <option value="texto">Texto / Guia</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nível Recomendado</label>
                  <select
                    value={nivel}
                    onChange={(e) => setNivel(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="todos">Todos os níveis</option>
                    <option value="A1">A1</option>
                    <option value="A2">A2</option>
                    <option value="B1">B1</option>
                    <option value="B2">B2</option>
                    <option value="C1">C1</option>
                    <option value="C2">C2</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Descrição</label>
                <textarea
                  rows={2}
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  placeholder="Instruções de leitura ou resumo do conteúdo..."
                  className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Anexar Arquivo (Segurança S0)</label>
                <input
                  type="file"
                  onChange={(e) => setArquivo(e.target.files?.[0] || null)}
                  className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800 file:mr-3 file:py-1 file:px-2 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Link Externo (Opcional)</label>
                <input
                  type="url"
                  value={linkExterno}
                  onChange={(e) => setLinkExterno(e.target.value)}
                  placeholder="https://exemplo.com/material"
                  className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNovoOpen(false)}
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving || !titulo || !destinoId}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
                >
                  {saving ? "Publicando..." : "Publicar Material"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
