"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  AlertTriangle,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Download,
  FileText,
  Headphones,
  Send,
  Save,
  Award,
  BookOpen,
} from "lucide-react";
import {
  atividadeInterativaRepository,
  AtividadeAlunoResumo,
  QuestaoSanitizada,
  TentativaAtivaInfo,
  ResultadoTentativa,
  FeedbackImediatoQuestao,
} from "@/data/atividadeInterativaRepository";
import { GrammarExerciseView } from "@/components/aluno/GrammarExerciseView";

const LETRAS_ALTERNATIVAS = ["a", "b", "c", "d", "e", "f"];
const VELOCIDADES = [0.75, 0.9, 1, 1.15, 1.25];

export default function RealizarAtividadeInterativaPage() {
  const params = useParams();
  const id = params?.id as string;

  // Estado geral
  const [atividade, setAtividade] = useState<AtividadeAlunoResumo | null>(null);
  const [tentativa, setTentativa] = useState<TentativaAtivaInfo | null>(null);
  const [resultado, setResultado] = useState<ResultadoTentativa | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [salvandoRascunho, setSalvandoRascunho] = useState(false);
  const [ultimoSalvamento, setUltimoSalvamento] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Respostas e confirmação
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [feedbacksImediatos, setFeedbacksImediatos] = useState<
    Record<string, FeedbackImediatoQuestao>
  >({});
  const [verificandoQuestaoId, setVerificandoQuestaoId] = useState<string | null>(null);
  const [modalConfirmacaoOpen, setModalConfirmacaoOpen] = useState(false);

  // Cronômetro informativo (não bloqueante)
  const [segundosDecorridos, setSegundosDecorridos] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Studio Audio Player State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(2); // 1.0x (100%)

  useEffect(() => {
    let isMounted = true;

    async function init() {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const atv = await atividadeInterativaRepository.obterParaAluno(id);
        if (!atv) {
          if (isMounted) setError("Atividade não disponível.");
          return;
        }
        if (isMounted) setAtividade(atv);

        const res = await atividadeInterativaRepository.iniciarTentativa(id);
        if (!res.success || !res.data) {
          if (isMounted) setError(res.error || "Não foi possível iniciar a tentativa.");
          return;
        }

        if (isMounted) {
          setTentativa(res.data);
          setRespostas(res.data.respostasSalvas || {});
          setFeedbacksImediatos(res.data.respostasCorrigidasParciais || {});
          setSegundosDecorridos(res.data.tempoGastoSegundos || 0);
        }
      } catch (err: unknown) {
        console.error("Erro ao inicializar tentativa:", err);
        if (isMounted) setError("Erro inesperado ao carregar atividade.");
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    init();

    return () => {
      isMounted = false;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [id]);

  useEffect(() => {
    if (!loading && tentativa && !resultado) {
      timerRef.current = setInterval(() => {
        setSegundosDecorridos((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [loading, tentativa, resultado]);

  const questoes: QuestaoSanitizada[] = useMemo(() => {
    return tentativa?.questoes || atividade?.questoes || [];
  }, [tentativa, atividade]);

  const salvarRascunhoRemoto = async (
    tentativaId: string,
    respostasAtuais: Record<string, string>,
    tempo: number
  ) => {
    setSalvandoRascunho(true);
    try {
      await atividadeInterativaRepository.salvarProgresso(tentativaId, respostasAtuais, tempo);
      const agora = new Date();
      setUltimoSalvamento(
        `${agora.getHours().toString().padStart(2, "0")}:${agora.getMinutes().toString().padStart(2, "0")}`
      );
    } catch {
      // Ignora falha transitória de salvamento automático
    } finally {
      setSalvandoRascunho(false);
    }
  };

  const selecionarAlternativa = async (questaoId: string, alternativaId: string) => {
    if (submitting || resultado) return;
    if (tentativa?.politicaGabarito === "imediato" && feedbacksImediatos[questaoId]) {
      return;
    }

    const novasRespostas = { ...respostas, [questaoId]: alternativaId };
    setRespostas(novasRespostas);

    if (tentativa?.id && tentativa.politicaGabarito === "imediato") {
      setVerificandoQuestaoId(questaoId);
      try {
        const res = await atividadeInterativaRepository.verificarRespostaImediato(
          tentativa.id,
          questaoId,
          alternativaId
        );
        if (res.success && res.data) {
          const fb = res.data;
          setFeedbacksImediatos((prev) => ({ ...prev, [questaoId]: fb }));
        }
      } finally {
        setVerificandoQuestaoId(null);
      }
      return;
    }

    if (tentativa?.id) {
      salvarRascunhoRemoto(tentativa.id, novasRespostas, segundosDecorridos);
    }
  };

  const submeterTentativa = async () => {
    if (!tentativa?.id || submitting || resultado) return;
    setSubmitting(true);
    setModalConfirmacaoOpen(false);

    try {
      const res = await atividadeInterativaRepository.concluirTentativa(
        tentativa.id,
        respostas,
        segundosDecorridos
      );

      if (!res.success || !res.data) {
        alert(res.error || "Não foi possível concluir a tentativa. Tente novamente.");
        return;
      }

      setResultado(res.data);
      if (timerRef.current) clearInterval(timerRef.current);
    } catch (err: unknown) {
      console.error("Erro ao submeter tentativa:", err);
      alert("Erro ao enviar tentativa.");
    } finally {
      setSubmitting(false);
    }
  };

  const formatarTempo = (segundos: number) => {
    const safe = Number.isFinite(segundos) && segundos > 0 ? segundos : 0;
    const mins = Math.floor(safe / 60);
    const secs = Math.floor(safe % 60);
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.playbackRate = VELOCIDADES[speedIndex] || 1;
      audioRef.current.play().then(() => setIsPlaying(true)).catch(console.error);
    }
  };

  const rewindAudio5s = () => {
    if (!audioRef.current) return;
    const next = Math.max(0, audioRef.current.currentTime - 5);
    audioRef.current.currentTime = next;
    setCurrentTime(next);
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    const next = !isMuted;
    audioRef.current.muted = next;
    setIsMuted(next);
  };

  const ajustarVelocidade = (delta: -1 | 1) => {
    const nextIdx = Math.min(VELOCIDADES.length - 1, Math.max(0, speedIndex + delta));
    setSpeedIndex(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = VELOCIDADES[nextIdx];
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center text-[#616773]">
        <div className="w-8 h-8 border-4 border-[#E14D43] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm font-medium">Preparando texto, áudio e questões...</p>
      </div>
    );
  }

  if (error || !atividade || !tentativa) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <div className="p-6 bg-[#FFF5F4] border border-[#F0C8C4] rounded-2xl text-[#A9322A]">
          <AlertTriangle className="w-8 h-8 mx-auto mb-2" aria-hidden="true" />
          <p className="font-semibold">{error || "Não foi possível carregar a atividade."}</p>
        </div>
        <Link
          href={`/aluno/atividades/${id}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-[#E5E0D7] text-[#14171F] rounded-full text-sm font-semibold hover:bg-[#FAF8F4] min-h-[44px]"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          Voltar para detalhes
        </Link>
      </div>
    );
  }

  const totalQuestoes = questoes.length;
  const respondidasCount = questoes.filter((q) => Boolean(respostas[q.id])).length;
  const audioTotalSegundos = duration || atividade.audioDuracaoSegundos || 0;
  const audioProgressPct =
    audioTotalSegundos > 0 ? Math.min(100, Math.round((currentTime / audioTotalSegundos) * 100)) : 0;
  const speedPct = Math.round((VELOCIDADES[speedIndex] || 1) * 100);
  const categoriaTag =
    atividade.tipo === "leitura_audio"
      ? "LEITURA & ÁUDIO"
      : (atividade.categoria || "PRÁTICA").toUpperCase();

  // =========================================================================
  // TELA DE RESULTADO PÓS-ENVIO (GABARITO COMENTADO NO MESMO AMBIENTE)
  // =========================================================================
  if (resultado) {
    return (
      <div className="max-w-5xl mx-auto space-y-6 pb-16 animate-in fade-in duration-300">
        <div
          role="region"
          aria-live="assertive"
          className={`border-2 rounded-3xl p-6 sm:p-8 shadow-xs text-center space-y-4 ${
            resultado.aprovado
              ? "bg-emerald-50 border-emerald-300 text-emerald-950"
              : "bg-amber-50 border-amber-300 text-amber-950"
          }`}
        >
          <div className="inline-flex p-3 rounded-full bg-white shadow-xs mx-auto">
            {resultado.aprovado ? (
              <CheckCircle2 className="w-11 h-11 text-emerald-600" aria-hidden="true" />
            ) : (
              <Award className="w-11 h-11 text-amber-600" aria-hidden="true" />
            )}
          </div>

          <div>
            <span className="text-xs font-bold uppercase tracking-wider block opacity-80">
              {resultado.aprovado
                ? "Parabéns! Atividade concluída com sucesso"
                : "Atividade concluída — continue praticando!"}
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1">
              Nota Final: {resultado.notaFinal.toFixed(1)} / 10.0
            </h1>
            <p className="text-sm opacity-90 mt-1">
              Aproveitamento: {resultado.percentualAproveitamento}% ({resultado.totalAcertos} de{" "}
              {resultado.totalQuestoes} questões corretas)
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 pt-3 text-xs border-t border-current/10">
            <span>
              Tempo gasto: <strong>{formatarTempo(resultado.tempoGastoSegundos)}</strong>
            </span>
            <span>
              Tentativa Nº <strong>{tentativa.numeroTentativa}</strong>
            </span>
            <span>
              Data: <strong>{new Date().toLocaleDateString("pt-BR")}</strong>
            </span>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/aluno/atividades"
              replace
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-[#E14D43] hover:bg-[#CA3F36] text-white font-bold rounded-full transition-colors shadow-xs min-h-[46px] w-full sm:w-auto"
            >
              Voltar para Textos e Atividades
            </Link>
            <Link
              href={`/aluno/atividades/${id}`}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-[#E5E0D7] bg-white text-[#14171F] font-bold rounded-full hover:bg-[#FAF8F4] transition-colors min-h-[46px] w-full sm:w-auto"
            >
              Detalhes & Histórico
            </Link>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#14171F]">
              Gabarito Comentado e Correção Detalhada
            </h2>
            <span className="text-xs font-semibold text-[#616773]">
              {resultado.totalAcertos} acerto(s) | {resultado.totalErros} erro(s)
            </span>
          </div>

          {resultado.respostas.map((item, idx) => {
            const qOriginal = questoes.find((q) => q.id === item.questaoId);
            const alternativaEscolhida = qOriginal?.alternativas.find(
              (a) => a.id === item.alternativaEscolhidaId
            );
            const alternativaCorreta = qOriginal?.alternativas.find(
              (a) => a.id === item.alternativaCorretaId
            );

            return (
              <div
                key={item.questaoId}
                className={`bg-white border-2 rounded-2xl p-5 shadow-2xs space-y-4 ${
                  item.correta ? "border-emerald-300" : "border-rose-300"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        item.correta
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="font-bold text-sm sm:text-base text-[#14171F]">
                      {qOriginal?.enunciado || `Questão ${idx + 1}`}
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full shrink-0 ${
                      item.correta
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {item.correta ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Correta (+{item.pontosObtidos} pts)
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Incorreta (0 pts)
                      </>
                    )}
                  </span>
                </div>

                <div className="space-y-2 text-xs sm:text-sm pl-8">
                  {alternativaEscolhida ? (
                    <div
                      className={`p-3 rounded-xl border ${
                        item.correta
                          ? "bg-emerald-50/70 border-emerald-200 text-emerald-950"
                          : "bg-rose-50/70 border-rose-200 text-rose-950"
                      }`}
                    >
                      <strong>Sua resposta:</strong> {alternativaEscolhida.texto}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl border bg-amber-50 border-amber-200 text-amber-900">
                      Não respondida nesta tentativa.
                    </div>
                  )}

                  {!item.correta && alternativaCorreta && (
                    <div className="p-3 rounded-xl border bg-emerald-50/70 border-emerald-200 text-emerald-950">
                      <strong>Resposta correta:</strong> {alternativaCorreta.texto}
                    </div>
                  )}
                </div>

                {item.explicacao && (
                  <div className="mt-2 ml-8 p-3.5 bg-[#FAF8F4] border border-[#EAE5DC] rounded-xl text-xs space-y-1">
                    <span className="font-bold text-[#14171F] flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5 text-[#E14D43]" aria-hidden="true" />
                      Explicação do Professor:
                    </span>
                    <p className="text-[#4D525D] leading-relaxed">{item.explicacao}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODO GRAMMAR INTERATIVO (LACUNAS + OPÇÕES 1/2/3 + CORREÇÃO IMEDIATA)
  // =========================================================================
  const isGrammarMode =
    tentativa.politicaGabarito === "imediato" ||
    (atividade.tipo === "multipla_escolha" && !atividade.textoConteudo && !atividade.audioUrl);

  // Modal reutilizado entre Grammar e Split-Screen
  const confirmationModal = modalConfirmacaoOpen && (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-envio"
      onClick={() => !submitting && setModalConfirmacaoOpen(false)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-[#EAE5DC] rounded-t-3xl sm:rounded-3xl max-w-md w-full p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 shadow-xl space-y-4 animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" aria-hidden="true" />
        <h3 id="titulo-modal-envio" className="text-lg font-extrabold text-[#14171F]">
          Confirmar envio da atividade?
        </h3>
        <p className="text-sm text-[#4D525D] leading-relaxed">
          Você respondeu a <strong>{respondidasCount}</strong> de <strong>{totalQuestoes}</strong> questões.
          Após o envio, suas respostas serão registradas com a nota final.
        </p>

        {respondidasCount < totalQuestoes && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <span>Atenção: ainda há questões sem resposta selecionada.</span>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setModalConfirmacaoOpen(false)}
            disabled={submitting}
            className="px-4 py-2 border border-[#E5E0D7] rounded-full text-xs sm:text-sm font-bold text-[#252A34] hover:bg-[#FAF8F4] min-h-[42px]"
          >
            Revisar
          </button>
          <button
            type="button"
            onClick={submeterTentativa}
            disabled={submitting}
            className="px-5 py-2 bg-[#E14D43] hover:bg-[#CA3F36] text-white rounded-full text-xs sm:text-sm font-bold min-h-[42px] inline-flex items-center gap-2"
          >
            {submitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Corrigindo...
              </>
            ) : (
              "Confirmar Envio"
            )}
          </button>
        </div>
      </div>
    </div>
  );

  if (isGrammarMode) {
    return (
      <>
        <GrammarExerciseView
          atividade={atividade}
          questoes={questoes}
          respostas={respostas}
          feedbacks={feedbacksImediatos}
          verificandoId={verificandoQuestaoId}
          segundosDecorridos={segundosDecorridos}
          submitting={submitting}
          isImmediate={tentativa.politicaGabarito === "imediato"}
          onSelectOption={selecionarAlternativa}
          onFinishClick={() => {
            if (respondidasCount >= totalQuestoes) {
              submeterTentativa();
            } else {
              setModalConfirmacaoOpen(true);
            }
          }}
        />
        {confirmationModal}
      </>
    );
  }

  // =========================================================================
  // TELA SPLIT-SCREEN: TEXTO + ÁUDIO À ESQUERDA | QUESTÕES À DIREITA
  // =========================================================================
  return (
    <div className="space-y-6 pb-28 sm:pb-10 animate-in fade-in duration-200">
      <a
        href="#area-questoes"
        className="sr-only focus:not-sr-only focus:absolute focus:p-4 focus:bg-[#E14D43] focus:text-white focus:z-50 focus:rounded-md"
      >
        Pular diretamente para as questões de compreensão
      </a>

      {/* Barra Superior Limpa (inspirada no cabeçalho de Reading do modelo) */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE5DC] pb-4 print:border-none">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/aluno/atividades"
            replace
            aria-label="Voltar para biblioteca de atividades"
            className="w-10 h-10 rounded-full border border-[#E5E0D7] bg-white hover:bg-[#FAF8F4] text-[#353A44] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] shrink-0 print:hidden"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </Link>

          <div className="min-w-0">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[#7D838E] block">
              {categoriaTag}
            </span>
            <h1 className="text-base sm:text-lg font-extrabold text-[#14171F] truncate">
              {atividade.titulo}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap print:hidden">
          <span
            className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#EAE5DC] bg-white px-3 py-1.5 text-[11px] font-medium text-[#616773]"
            title="Tempo informativo e status do salvamento automático"
          >
            <Clock className="w-3.5 h-3.5 text-[#E14D43]" aria-hidden="true" />
            <span className="font-mono">{formatarTempo(segundosDecorridos)}</span>
            <span className="text-[#D2CCC1]">•</span>
            <Save className="w-3 h-3 text-[#8A909B]" aria-hidden="true" />
            <span>
              {salvandoRascunho
                ? "Salvando..."
                : ultimoSalvamento
                ? `Salvo ${ultimoSalvamento}`
                : "Rascunho ativo"}
            </span>
          </span>

          <span className="inline-flex items-center rounded-full border border-[#E5E0D7] bg-white px-3 py-1.5 text-xs font-bold text-[#353A44]">
            {atividade.nivel}
          </span>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E0D7] bg-white hover:bg-[#FAF8F4] px-3.5 py-1.5 text-xs font-bold text-[#252A34] transition-colors min-h-[38px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43]"
          >
            <FileText className="w-3.5 h-3.5 text-[#555B66]" aria-hidden="true" />
            Folha
          </button>
        </div>
      </header>

      {/* Workspace Split-Screen: Esquerda (Texto + Áudio) | Direita (Questões) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* COLUNA ESQUERDA: TEXTO + PLAYER DE ÁUDIO */}
        <section
          aria-label="Texto de leitura e áudio"
          className="lg:col-span-6 bg-white border border-[#EAE5DC] rounded-3xl p-5 sm:p-8 shadow-[0_2px_12px_-4px_rgba(7,22,47,0.05)] space-y-6 lg:sticky lg:top-5"
        >
          <div className="space-y-4">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#14171F]">
              {atividade.titulo}
            </h2>

            {atividade.textoConteudo ? (
              <div className="text-[15px] sm:text-[16px] leading-[1.8] text-[#1E2430] whitespace-pre-line font-sans">
                {atividade.textoConteudo}
              </div>
            ) : (
              <div className="space-y-3 text-sm sm:text-[15px] leading-relaxed text-[#353A44] bg-[#FAF8F4] border border-[#EAE5DC] rounded-2xl p-4">
                <p className="font-semibold text-[#14171F] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#E14D43]" aria-hidden="true" />
                  Orientações da atividade
                </p>
                <p>{atividade.descricao || atividade.instrucoes || "Leia atentamente cada questão ao lado e selecione a alternativa correta."}</p>
              </div>
            )}

            {atividade.vocabularioDestacado && atividade.vocabularioDestacado.length > 0 && (
              <div className="pt-2 border-t border-[#F0ECE4] space-y-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#7D838E] block">
                  Vocabulário-chave
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {atividade.vocabularioDestacado.map((v, i) => (
                    <span
                      key={`${v.termo}-${i}`}
                      className="inline-flex items-center gap-1 rounded-full border border-[#EAE5DC] bg-[#FAF8F4] px-2.5 py-1 text-xs text-[#252A34]"
                    >
                      <strong>{v.termo}</strong>
                      {v.traducao && <span className="text-[#7D838E]">• {v.traducao}</span>}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bloco de Áudio integrado abaixo do texto */}
          {atividade.audioUrl ? (
            <div className="bg-[#F5F2EC] border border-[#EAE4DA] rounded-2xl p-4 sm:p-5 space-y-4 print:hidden">
              <audio
                ref={audioRef}
                src={atividade.audioUrl}
                onTimeUpdate={() => audioRef.current && setCurrentTime(audioRef.current.currentTime)}
                onLoadedMetadata={() => audioRef.current && setDuration(audioRef.current.duration)}
                onEnded={() => setIsPlaying(false)}
                preload="metadata"
              />

              {/* Controles superiores: Play, Rewind 5s, Barra coral, Volume, Velocidade */}
              <div className="flex items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? "Pausar áudio" : "Reproduzir áudio"}
                  className="w-9 h-9 rounded-full bg-[#14171F] hover:bg-[#2A2F3D] text-white flex items-center justify-center shrink-0 transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43]"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={rewindAudio5s}
                  aria-label="Voltar 5 segundos"
                  title="Voltar 5 segundos"
                  className="w-8 h-8 rounded-full hover:bg-white/70 text-[#4D525D] flex items-center justify-center shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43]"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>

                <span className="text-xs font-mono tabular-nums text-[#353A44] shrink-0">
                  {formatarTempo(currentTime)}
                </span>

                <div className="flex-1 flex items-center">
                  <input
                    type="range"
                    min="0"
                    max={audioTotalSegundos || 100}
                    value={currentTime}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (audioRef.current) {
                        audioRef.current.currentTime = val;
                        setCurrentTime(val);
                      }
                    }}
                    aria-label="Progresso da reprodução de áudio"
                    className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-[#E14D43]"
                    style={{
                      background: `linear-gradient(to right, #E14D43 ${audioProgressPct}%, #DCD6CA ${audioProgressPct}%)`,
                    }}
                  />
                </div>

                <span className="text-xs font-mono tabular-nums text-[#353A44] shrink-0">
                  {formatarTempo(audioTotalSegundos)}
                </span>

                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? "Ativar som" : "Silenciar áudio"}
                  className="w-8 h-8 rounded-full hover:bg-white/70 text-[#4D525D] flex items-center justify-center shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43]"
                >
                  {isMuted ? (
                    <VolumeX className="w-4 h-4 text-[#E14D43]" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>

                <div
                  className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white border border-[#E5E0D7] px-2 py-1 text-[11px] font-bold text-[#252A34] shrink-0"
                  aria-label="Controle de velocidade do áudio"
                >
                  <button
                    type="button"
                    onClick={() => ajustarVelocidade(-1)}
                    disabled={speedIndex === 0}
                    aria-label="Diminuir velocidade"
                    className="w-5 h-5 rounded-full hover:bg-[#FAF8F4] disabled:opacity-30 flex items-center justify-center"
                  >
                    −
                  </button>
                  <span className="tabular-nums min-w-[34px] text-center">{speedPct}%</span>
                  <button
                    type="button"
                    onClick={() => ajustarVelocidade(1)}
                    disabled={speedIndex === VELOCIDADES.length - 1}
                    aria-label="Aumentar velocidade"
                    className="w-5 h-5 rounded-full hover:bg-[#FAF8F4] disabled:opacity-30 flex items-center justify-center"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Cartão da faixa/narração real */}
              <div className="bg-white border-2 border-[#E14D43] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#FFF0EE] text-[#C63D34] flex items-center justify-center shrink-0">
                    <Headphones className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#14171F] truncate">
                      {atividade.professorNome ? `Narração • ${atividade.professorNome}` : "Narração Oficial"}
                    </p>
                    <p className="text-[11px] text-[#7D838E] truncate">
                      {atividade.audioNome || "Áudio da atividade"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={togglePlay}
                    aria-label={isPlaying ? "Pausar narração" : "Ouvir narração"}
                    className="w-8 h-8 rounded-full hover:bg-[#FAF8F4] text-[#353A44] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43]"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    )}
                  </button>
                  <a
                    href={atividade.audioUrl}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Baixar arquivo de áudio"
                    className="w-8 h-8 rounded-full hover:bg-[#FAF8F4] text-[#555B66] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43]"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#FAF8F4] border border-[#EAE5DC] rounded-2xl px-4 py-3.5 flex items-center gap-2.5 text-xs text-[#616773] print:hidden">
              <Headphones className="w-4 h-4 text-[#9CA2AD] shrink-0" aria-hidden="true" />
              <span>Esta atividade não possui áudio.</span>
            </div>
          )}
        </section>

        {/* COLUNA DIREITA: PROGRESSSO SEGMENTADO + TODAS AS QUESTÕES EM PILHA */}
        <section id="area-questoes" aria-label="Questões de compreensão" className="lg:col-span-6 space-y-6">
          {/* Cabeçalho e barra segmentada */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-[#14171F]">
                {atividade.textoConteudo || atividade.audioUrl
                  ? "Você entendeu o texto?"
                  : "Questões da atividade"}
              </h2>
              <span className="text-xs font-bold tabular-nums text-[#616773]">
                {respondidasCount} / {totalQuestoes}
              </span>
            </div>

            {totalQuestoes > 0 && (
              <div
                className="grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${totalQuestoes}, minmax(0, 1fr))` }}
                aria-label={`Progresso: ${respondidasCount} de ${totalQuestoes} questões respondidas`}
              >
                {questoes.map((q) => {
                  const respondida = Boolean(respostas[q.id]);
                  return (
                    <div
                      key={`seg-${q.id}`}
                      className={`h-1 rounded-full transition-colors duration-300 ${
                        respondida ? "bg-[#E14D43]" : "bg-[#E3DFD7]"
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Lista completa de questões (1, 2, 3...) com grade 2x2 de pílulas a/b/c/d */}
          <div className="divide-y divide-[#EAE5DC]">
            {questoes.map((q, qIdx) => {
              const respostaSelecionada = respostas[q.id];
              const foiRespondida = Boolean(respostaSelecionada);

              return (
                <div key={q.id} className="py-5 first:pt-1 space-y-3.5">
                  <div className="flex items-start gap-3">
                    <span
                      className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                        foiRespondida
                          ? "bg-[#E14D43] text-white"
                          : "bg-[#EAE6DD] text-[#4D525D]"
                      }`}
                    >
                      {qIdx + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[15px] font-bold text-[#14171F] leading-snug">
                        {q.enunciado}
                      </p>
                    </div>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label={`Alternativas da questão ${qIdx + 1}`}
                    className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                  >
                    {q.alternativas.map((alt, altIdx) => {
                      const selecionada = respostaSelecionada === alt.id;
                      const letra = LETRAS_ALTERNATIVAS[altIdx] || String(altIdx + 1);

                      return (
                        <label
                          key={alt.id}
                          className={`group relative flex items-center gap-3 p-3 sm:px-4 sm:py-2.5 min-h-[48px] rounded-full border cursor-pointer transition-all select-none touch-manipulation focus-within:ring-2 focus-within:ring-[#E14D43] focus-within:ring-offset-1 active:scale-[0.99] ${
                            selecionada
                              ? "border-[#E14D43] bg-[#FFF5F4] text-[#14171F] font-semibold shadow-2xs"
                              : "border-[#EAE5DC] bg-white hover:border-[#D5CEC2] text-[#252A34]"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`questao_${q.id}`}
                            value={alt.id}
                            checked={selecionada}
                            onChange={() => selecionarAlternativa(q.id, alt.id)}
                            className="sr-only focus:ring-2 focus:ring-[#E14D43]"
                          />
                          <span
                            className={`w-6 h-6 rounded-full border text-[11px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                              selecionada
                                ? "bg-[#E14D43] border-[#E14D43] text-white"
                                : "bg-[#FAF9F6] border-[#E5E0D7] text-[#555B66] group-hover:border-[#CFC8BC]"
                            }`}
                          >
                            {letra}
                          </span>
                          <span className="text-xs sm:text-sm leading-snug">{alt.texto}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Rodapé de Envio (fixo no mobile e integrado no desktop) */}
          <div className="fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xl border-t border-[#EAE5DC] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] shadow-[0_-8px_24px_rgba(7,19,46,0.08)] sm:static sm:bg-transparent sm:backdrop-blur-none sm:shadow-none sm:p-0 sm:pt-5 sm:border-t sm:border-[#EAE5DC] flex items-center justify-between gap-3 print:hidden">
            <span className="text-xs font-semibold text-[#616773]">
              {respondidasCount} de {totalQuestoes} respondidas
            </span>

            <button
              type="button"
              onClick={() => setModalConfirmacaoOpen(true)}
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#E14D43] hover:bg-[#CA3F36] text-white text-xs sm:text-sm font-bold rounded-full transition-all shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] focus-visible:ring-offset-2 min-h-[44px] active:scale-[0.98]"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Finalizar e Enviar</span>
            </button>
          </div>
        </section>
      </div>

      {/* Modal de Confirmação antes do Envio Definitivo */}
      {confirmationModal}
    </div>
  );
}
