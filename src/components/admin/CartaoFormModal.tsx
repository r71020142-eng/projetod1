"use client";

import React, { useState, useEffect } from "react";
import { Cartao, OperationResult, StatusCartao } from "@/types";
import { X, CreditCard, AlertCircle, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { validateCartaoInput } from "@/data/validators";

interface CartaoFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  baralhoId: string;
  cartaoParaEditar?: Cartao | null;
  onSalvar: (dados: Partial<Cartao>) => Promise<OperationResult<Cartao>>;
}

export function CartaoFormModal({
  isOpen,
  onClose,
  baralhoId,
  cartaoParaEditar,
  onSalvar,
}: CartaoFormModalProps) {
  const [frente, setFrente] = useState("");
  const [verso, setVerso] = useState("");
  const [exemplo, setExemplo] = useState("");
  const [traducao, setTraducao] = useState("");
  const [dica, setDica] = useState("");
  const [pronuncia, setPronuncia] = useState("");
  const [linkAudio, setLinkAudio] = useState("");
  const [alternativasList, setAlternativasList] = useState<string[]>(["", "", "", ""]);
  const [respostaCorretaIdx, setRespostaCorretaIdx] = useState<number | null>(null);
  const [tagsStr, setTagsStr] = useState("");
  const [status, setStatus] = useState<StatusCartao>("ativo");

  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (cartaoParaEditar) {
      setFrente(cartaoParaEditar.frente);
      setVerso(cartaoParaEditar.verso);
      setExemplo(cartaoParaEditar.exemplo || "");
      setTraducao(cartaoParaEditar.traducao || "");
      setDica(cartaoParaEditar.dica || "");
      setPronuncia(cartaoParaEditar.pronuncia || "");
      setLinkAudio(cartaoParaEditar.linkAudio || "");

      if (
        Array.isArray(cartaoParaEditar.alternativas) &&
        cartaoParaEditar.alternativas.length > 0
      ) {
        const alts = [...cartaoParaEditar.alternativas];
        while (alts.length < 2) alts.push("");
        setAlternativasList(alts);
        const matchIdx = cartaoParaEditar.respostaCorreta
          ? alts.findIndex((a) => a.trim() === cartaoParaEditar.respostaCorreta!.trim())
          : -1;
        setRespostaCorretaIdx(matchIdx >= 0 ? matchIdx : null);
      } else {
        setAlternativasList(["", "", "", ""]);
        setRespostaCorretaIdx(null);
      }

      setTagsStr(cartaoParaEditar.tags ? cartaoParaEditar.tags.join(", ") : "");
      setStatus(cartaoParaEditar.status);
    } else {
      setFrente("");
      setVerso("");
      setExemplo("");
      setTraducao("");
      setDica("");
      setPronuncia("");
      setLinkAudio("");
      setAlternativasList(["", "", "", ""]);
      setRespostaCorretaIdx(null);
      setTagsStr("");
      setStatus("ativo");
    }
    setErros({});
    setSalvando(false);
  }, [cartaoParaEditar, isOpen]);

  if (!isOpen) return null;

  const handleAlterarAlternativa = (idx: number, valor: string) => {
    setAlternativasList((prev) => prev.map((item, i) => (i === idx ? valor : item)));
  };

  const handleAdicionarAlternativa = () => {
    if (alternativasList.length >= 6) return;
    setAlternativasList((prev) => [...prev, ""]);
  };

  const handleRemoverAlternativa = (idx: number) => {
    if (alternativasList.length <= 2) return;
    setAlternativasList((prev) => prev.filter((_, i) => i !== idx));
    setRespostaCorretaIdx((prevIdx) => {
      if (prevIdx === null) return null;
      if (prevIdx === idx) return null;
      if (prevIdx > idx) return prevIdx - 1;
      return prevIdx;
    });
  };

  const handleLimparAlternativas = () => {
    setAlternativasList(["", "", "", ""]);
    setRespostaCorretaIdx(null);
    setErros((prev) => {
      const next = { ...prev };
      delete next.alternativas;
      delete next.respostaCorreta;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErros({});

    const tags = tagsStr
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0);

    const preenchidas = alternativasList.map((a) => a.trim()).filter(Boolean);
    let alternativasPayload: string[] | undefined = undefined;
    let respostaCorretaPayload: string | undefined = undefined;

    if (preenchidas.length > 0 || respostaCorretaIdx !== null) {
      alternativasPayload = preenchidas;
      const selecionadaRaw =
        respostaCorretaIdx !== null ? (alternativasList[respostaCorretaIdx] || "").trim() : "";
      respostaCorretaPayload = selecionadaRaw || undefined;
    }

    const payload: Partial<Cartao> = {
      ...(cartaoParaEditar ? { id: cartaoParaEditar.id } : {}),
      baralhoId,
      frente,
      verso,
      exemplo: exemplo.trim() || undefined,
      traducao: traducao.trim() || undefined,
      dica: dica.trim() || undefined,
      pronuncia: pronuncia.trim() || undefined,
      linkAudio: linkAudio.trim() || undefined,
      alternativas: alternativasPayload,
      respostaCorreta: respostaCorretaPayload,
      tags,
      status,
    };

    const val = validateCartaoInput(payload);
    if (!val.isValid) {
      setErros(val.errors);
      return;
    }

    setSalvando(true);
    try {
      const res = await onSalvar(payload);
      if (res.success) {
        onClose();
      } else {
        setErros({ submit: res.error || "Falha ao salvar cartão." });
      }
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-100 flex items-center justify-between z-10">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-xl">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900">
                {cartaoParaEditar ? "Editar Cartão" : "Adicionar Cartão ao Baralho"}
              </h2>
              <p className="text-xs text-gray-500">
                Frente, exemplo, alternativas e resposta única
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {erros.submit && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{erros.submit}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
              Frente do Cartão (Palavra / Expressão) *
            </label>
            <textarea
              rows={2}
              value={frente}
              onChange={(e) => setFrente(e.target.value)}
              placeholder="Ex.: check out"
              className="w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {erros.frente && <p className="text-xs text-red-500 mt-1">{erros.frente}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
              Verso do Cartão (Significado / Explicação) *
            </label>
            <textarea
              rows={2}
              value={verso}
              onChange={(e) => setVerso(e.target.value)}
              placeholder="Ex.: Encerrar hospedagem / pagar a conta do hotel"
              className="w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {erros.verso && <p className="text-xs text-red-500 mt-1">{erros.verso}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Exemplo Prático
              </label>
              <input
                type="text"
                value={exemplo}
                onChange={(e) => setExemplo(e.target.value)}
                placeholder="Ex.: I'd like to check out, please."
                className="w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Tradução do Exemplo
              </label>
              <input
                type="text"
                value={traducao}
                onChange={(e) => setTraducao(e.target.value)}
                placeholder="Ex.: Eu gostaria de fazer o check-out, por favor."
                className="w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {/* Alternativas e Resposta Correta Única */}
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-indigo-950 uppercase tracking-wider">
                  Alternativas e Resposta Correta Única (Opcional)
                </h3>
                <p className="text-[11px] text-indigo-700">
                  Preencha ao menos 2 opções e marque a alternativa correta. Deixe tudo em branco para cartão clássico.
                </p>
              </div>
              {alternativasList.some((a) => a.trim().length > 0) && (
                <button
                  type="button"
                  onClick={handleLimparAlternativas}
                  className="text-[11px] font-semibold text-gray-500 hover:text-gray-800 underline shrink-0"
                >
                  Limpar opções
                </button>
              )}
            </div>

            <div className="space-y-2">
              {alternativasList.map((alt, idx) => {
                const selecionada = respostaCorretaIdx === idx;
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <label
                      className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer shrink-0 transition-colors ${
                        selecionada
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-white text-gray-600 border-gray-200 hover:border-indigo-300"
                      }`}
                      title="Marcar como resposta correta"
                    >
                      <input
                        type="radio"
                        name="respostaCorreta"
                        checked={selecionada}
                        onChange={() => setRespostaCorretaIdx(idx)}
                        className="sr-only"
                      />
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{String.fromCharCode(65 + idx)}</span>
                    </label>

                    <input
                      type="text"
                      value={alt}
                      onChange={(e) => handleAlterarAlternativa(idx, e.target.value)}
                      placeholder={`Alternativa ${String.fromCharCode(65 + idx)}`}
                      className="flex-1 px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />

                    {alternativasList.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoverAlternativa(idx)}
                        className="p-2 text-gray-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                        aria-label={`Remover alternativa ${String.fromCharCode(65 + idx)}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {alternativasList.length < 6 && (
              <button
                type="button"
                onClick={handleAdicionarAlternativa}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar alternativa</span>
              </button>
            )}

            {erros.alternativas && (
              <p className="text-xs text-rose-600 font-medium">{erros.alternativas}</p>
            )}
            {erros.respostaCorreta && (
              <p className="text-xs text-rose-600 font-medium">{erros.respostaCorreta}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Guia de Pronúncia / Fonética
              </label>
              <input
                type="text"
                value={pronuncia}
                onChange={(e) => setPronuncia(e.target.value)}
                placeholder="Ex.: /ˈtʃek aʊt/"
                className="w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Dica Pedagógica
              </label>
              <input
                type="text"
                value={dica}
                onChange={(e) => setDica(e.target.value)}
                placeholder="Ex.: Expressão comum na recepção do hotel"
                className="w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
              Link Externo de Áudio (HTTPS - Opcional)
            </label>
            <input
              type="url"
              value={linkAudio}
              onChange={(e) => setLinkAudio(e.target.value)}
              placeholder="https://exemplo.com/audio.mp3"
              className="w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {erros.linkAudio && <p className="text-xs text-red-500 mt-1">{erros.linkAudio}</p>}
            <p className="text-[11px] text-gray-400 mt-1">
              Caso não haja arquivo ou link HTTPS configurado, o botão de áudio ficará oculto para não fingir reprodução.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Tags (separadas por vírgula)
              </label>
              <input
                type="text"
                value={tagsStr}
                onChange={(e) => setTagsStr(e.target.value)}
                placeholder="Ex.: viagem, hotel, perguntas"
                className="w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1">
                Status do Cartão
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as StatusCartao)}
                className="w-full px-3.5 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
              >
                <option value="ativo">Ativo (Entra no fluxo de revisões)</option>
                <option value="suspenso">Suspenso (Pausado temporariamente)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              disabled={salvando}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className="px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors shadow-sm disabled:opacity-50"
            >
              {salvando ? "Salvando..." : cartaoParaEditar ? "Salvar Alterações" : "Adicionar Cartão"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
