"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  AlertTriangle,
  Play,
  Pause,
  Headphones,
  BookOpen,
  Send,
  Save,
  ChevronLeft,
  ChevronRight,
  Award,
} from "lucide-react";
import {
  atividadeInterativaRepository,
  AtividadeAlunoResumo,
  QuestaoSanitizada,
  TentativaAtivaInfo,
  ResultadoTentativa,
} from "@/data/atividadeInterativaRepository";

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

  // Questão e Respostas em andamento
  const [questaoAtualIndex, setQuestaoAtualIndex] = useState(0);
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [modalConfirmacaoOpen, setModalConfirmacaoOpen] = useState(false);

  // Aba lateral de apoio: Leitura / Áudio
  const [mostrarTextoApoio, setMostrarTextoApoio] = useState(false);

  // Cronômetro Informativo (não bloqueante)
  const [segundosDecorridos, setSegundosDecorridos] = useState(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Audio Player State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Inicializa tentativa e dados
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

        // Inicia ou recupera tentativa ativa via RPC
        const res = await atividadeInterativaRepository.iniciarTentativa(id);
        if (!res.success || !res.data) {
          if (isMounted) setError(res.error || "Não foi possível iniciar a tentativa.");
          return;
        }

        if (isMounted) {
          setTentativa(res.data);
          setRespostas(res.data.respostasSalvas || {});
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

  // Dispara cronômetro informativo apenas enquanto a tentativa estiver ativa e não concluída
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

  // Lista de questões (sanitizadas no payload sem gabarito)
  const questoes: QuestaoSanitizada[] = useMemo(() => {
    return tentativa?.questoes || atividade?.questoes || [];
  }, [tentativa, atividade]);

  const questaoAtual = questoes[questaoAtualIndex] || null;

  // Seleciona uma alternativa e salva automaticamente no rascunho
  const selecionarAlternativa = (questaoId: string, alternativaId: string) => {
    if (submitting || resultado) return;
    const novasRespostas = { ...respostas, [questaoId]: alternativaId };
    setRespostas(novasRespostas);

    // Auto-save rascunho com debounce simples
    if (tentativa?.id) {
      salvarRascunhoRemoto(tentativa.id, novasRespostas, segundosDecorridos);
    }
  };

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

  // Envio definitivo para correção no backend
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

  // Formatação de tempo
  const formatarTempo = (segundos: number) => {
    const mins = Math.floor(segundos / 60);
    const secs = Math.floor(segundos % 60);
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  // Controles de áudio
  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().then(() => setIsPlaying(true)).catch(console.error);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center text-muted-foreground">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm">Iniciando ambiente interativo da atividade...</p>
      </div>
    );
  }

  if (error || !atividade || !tentativa) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center space-y-4">
        <div className="p-6 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive">
          <AlertTriangle className="w-8 h-8 mx-auto mb-2" aria-hidden="true" />
          <p className="font-semibold">{error || "Não foi possível carregar o exercício."}</p>
        </div>
        <Link
          href={`/aluno/atividades/${id}`}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-muted text-foreground rounded-lg text-sm font-medium hover:bg-muted/80 min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Voltar para detalhes da atividade
        </Link>
      </div>
    );
  }

  const totalQuestoes = questoes.length;
  const respondidasCount = Object.keys(respostas).filter((k) => Boolean(respostas[k])).length;
  const percentualRespondido = totalQuestoes > 0 ? Math.round((respondidasCount / totalQuestoes) * 100) : 0;

  // =========================================================================
  // TELA DE RESULTADO PÓS-ENVIO (SEM NECESSIDADE DE F5)
  // =========================================================================
  if (resultado) {
    return (
      <div className="max-w-4xl mx-auto space-y-6 pb-16 animate-in fade-in duration-300">
        {/* Banner do Resultado Final */}
        <div
          role="region"
          aria-live="assertive"
          className={`border-2 rounded-2xl p-6 sm:p-8 shadow-sm text-center space-y-4 ${
            resultado.aprovado
              ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-950 dark:text-emerald-100"
              : "bg-amber-500/10 border-amber-500/40 text-amber-950 dark:text-amber-100"
          }`}
        >
          <div className="inline-flex p-3 rounded-full bg-background/80 shadow-sm mx-auto">
            {resultado.aprovado ? (
              <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Award className="w-12 h-12 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            )}
          </div>

          <div>
            <span className="text-xs font-bold uppercase tracking-wider block opacity-80">
              {resultado.aprovado ? "Parabéns! Atividade Concluída com Sucesso" : "Atividade Concluída — Bom Esforço!"}
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-1">
              Nota Final: {resultado.notaFinal.toFixed(1)} / 10.0
            </h1>
            <p className="text-sm opacity-90 mt-1">
              Aproveitamento: {resultado.percentualAproveitamento}% ({resultado.totalAcertos} de {resultado.totalQuestoes} questões corretas)
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-xs border-t border-current/10">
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
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/90 transition-colors shadow-sm min-h-[48px] w-full sm:w-auto"
            >
              Voltar para a Biblioteca
            </Link>
            <Link
              href={`/aluno/atividades/${id}`}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-foreground font-semibold rounded-xl hover:bg-muted transition-colors min-h-[48px] w-full sm:w-auto"
            >
              Ver Detalhes da Atividade
            </Link>
          </div>
        </div>

        {/* Correção Questão a Questão com Explicações Pedagógicas */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-foreground">
              Gabarito Comentado e Correção Detalhada
            </h2>
            <span className="text-xs text-muted-foreground">
              {resultado.totalAcertos} acerto(s) | {resultado.totalErros} erro(s)
            </span>
          </div>

          {resultado.respostas.map((item, idx) => {
            const qOriginal = questoes.find((q) => q.id === item.questaoId);
            const alternativaEscolhida = qOriginal?.alternativas.find((a) => a.id === item.alternativaEscolhidaId);
            const alternativaCorreta = qOriginal?.alternativas.find((a) => a.id === item.alternativaCorretaId);

            return (
              <div
                key={item.questaoId}
                className={`bg-card border-2 rounded-xl p-5 shadow-sm space-y-4 ${
                  item.correta ? "border-emerald-500/40" : "border-red-500/40"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                        item.correta
                          ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                          : "bg-red-500/20 text-red-700 dark:text-red-300"
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-sm text-foreground">
                      {qOriginal?.enunciado || `Questão ${idx + 1}`}
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-md shrink-0 ${
                      item.correta
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-red-500/10 text-red-600 dark:text-red-400"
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

                {/* Alternativas analisadas */}
                <div className="space-y-2 text-xs sm:text-sm pl-8">
                  {alternativaEscolhida ? (
                    <div
                      className={`p-3 rounded-lg border flex items-center justify-between ${
                        item.correta
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-100"
                          : "bg-red-500/10 border-red-500/30 text-red-950 dark:text-red-100"
                      }`}
                    >
                      <span>
                        <strong>Sua resposta:</strong> {alternativaEscolhida.texto}
                      </span>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg border bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200">
                      <span>Não respondida nesta tentativa.</span>
                    </div>
                  )}

                  {!item.correta && alternativaCorreta && (
                    <div className="p-3 rounded-lg border bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-100">
                      <span>
                        <strong>Resposta correta:</strong> {alternativaCorreta.texto}
                      </span>
                    </div>
                  )}
                </div>

                {/* Explicação Pedagógica */}
                {item.explicacao && (
                  <div className="mt-3 ml-8 p-3 bg-muted/60 border border-border rounded-lg text-xs space-y-1">
                    <span className="font-semibold text-primary flex items-center gap-1.5">
                      <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      Explicação do Professor:
                    </span>
                    <p className="text-muted-foreground leading-relaxed">
                      {item.explicacao}
                    </p>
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
  // TELA DE EXECUÇÃO ATIVA DA ATIVIDADE (MODO FOCO ESTILO APP)
  // =========================================================================
  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-28 sm:pb-12 animate-in fade-in duration-200">
      {/* Link de acessibilidade: pular para a questão */}
      <a
        href="#area-questao"
        className="sr-only focus:not-sr-only focus:absolute focus:p-4 focus:bg-primary focus:text-primary-foreground focus:z-50 focus:rounded-md"
      >
        Pular diretamente para as alternativas da questão
      </a>

      {/* Barra Superior Fixa no Mobile/PWA e Integrada no Desktop */}
      <div className="sticky top-0 z-30 -mx-4 px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-3 bg-[#FAF8F3]/95 backdrop-blur-xl border-b border-border/80 sm:static sm:mx-0 sm:bg-card sm:border sm:border-border sm:rounded-2xl sm:p-4 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Link
              href={`/aluno/atividades/${id}`}
              className="p-2 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted focus:outline-none focus:ring-1 focus:ring-primary min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Voltar para a página da atividade"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </Link>
            <div>
              <span className="text-xs text-muted-foreground block">
                Nível {atividade.nivel} • Tentativa #{tentativa.numeroTentativa}
              </span>
              <h1 className="font-bold text-base sm:text-lg text-foreground line-clamp-1">
                {atividade.titulo}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs">
            {/* Cronômetro Informativo */}
            <div className="flex items-center gap-1.5 font-mono text-muted-foreground bg-muted/60 px-3 py-1.5 rounded-lg border border-border">
              <Clock className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>{formatarTempo(segundosDecorridos)}</span>
            </div>

            {/* Status do Rascunho */}
            <div className="hidden sm:flex items-center gap-1.5 text-muted-foreground text-[11px]">
              <Save className="w-3.5 h-3.5 text-muted-foreground/70" aria-hidden="true" />
              <span>
                {salvandoRascunho
                  ? "Salvando rascunho..."
                  : ultimoSalvamento
                  ? `Salvo às ${ultimoSalvamento}`
                  : "Rascunho automático ativo"}
              </span>
            </div>

            {/* Alternar Texto de Apoio */}
            {atividade.textoConteudo && (
              <button
                type="button"
                onClick={() => setMostrarTextoApoio(!mostrarTextoApoio)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors min-h-[40px] ${
                  mostrarTextoApoio
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted text-foreground border-border hover:bg-muted/80"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                {mostrarTextoApoio ? "Ocultar Texto" : "Ler Texto de Apoio"}
              </button>
            )}
          </div>
        </div>

        {/* Barra de Progresso Geral */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Questão {questaoAtualIndex + 1} de {totalQuestoes}
            </span>
            <span>{percentualRespondido}% respondido</span>
          </div>
          <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300 rounded-full"
              style={{ width: `${percentualRespondido}%` }}
            />
          </div>
        </div>
      </div>

      {/* Áudio Player Compacto (se existir áudio na atividade) */}
      {atividade.audioUrl && (
        <div className="bg-card border border-border rounded-xl p-4 shadow-sm flex items-center gap-3">
          <audio
            ref={audioRef}
            src={atividade.audioUrl}
            onTimeUpdate={() => audioRef.current && setCurrentTime(audioRef.current.currentTime)}
            onLoadedMetadata={() => audioRef.current && setDuration(audioRef.current.duration)}
            onEnded={() => setIsPlaying(false)}
            preload="metadata"
          />

          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pausar áudio" : "Ouvir áudio da atividade"}
            className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 shrink-0 transition-transform active:scale-95"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
            )}
          </button>

          <div className="flex-1 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
              <span className="flex items-center gap-1 font-sans text-xs font-semibold text-foreground">
                <Headphones className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                Áudio de Compreensão
              </span>
              <span>
                {formatarTempo(currentTime)} / {formatarTempo(duration || atividade.audioDuracaoSegundos || 0)}
              </span>
            </div>
            <input
              type="range"
              min="0"
              max={duration || 100}
              value={currentTime}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (audioRef.current) {
                  audioRef.current.currentTime = val;
                  setCurrentTime(val);
                }
              }}
              aria-label="Controle de reprodução do áudio da atividade"
              className="w-full h-1.5 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
            />
          </div>
        </div>
      )}

      {/* Painel de Texto de Leitura Acoplável */}
      {mostrarTextoApoio && atividade.textoConteudo && (
        <div className="bg-card border-2 border-primary/20 rounded-xl p-6 shadow-sm space-y-2 animate-in fade-in">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" aria-hidden="true" />
              Texto de Apoio para Consulta
            </h3>
            <button
              onClick={() => setMostrarTextoApoio(false)}
              className="text-xs text-muted-foreground hover:text-foreground p-1"
            >
              Fechar
            </button>
          </div>
          <div className="text-sm leading-relaxed text-foreground whitespace-pre-line font-serif max-h-80 overflow-y-auto p-4 bg-muted/20 rounded-lg border border-border/50">
            {atividade.textoConteudo}
          </div>
        </div>
      )}

      {/* Card da Questão Atual */}
      {questaoAtual && (
        <div id="area-questao" className="bg-card border border-border rounded-2xl p-5 sm:p-8 shadow-xs space-y-6">
          {/* Cabeçalho da Questão */}
          <div className="flex items-center justify-between border-b border-border/60 pb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Questão {questaoAtualIndex + 1} de {totalQuestoes}
            </span>
            <span className="text-xs text-muted-foreground">
              Pontuação: {questaoAtual.pontos} pts
            </span>
          </div>

          {/* Enunciado */}
          <div className="text-base sm:text-lg font-bold text-foreground leading-relaxed">
            {questaoAtual.enunciado}
          </div>

          {/* Lista de Alternativas (Radio Group Semântico) */}
          <div
            role="radiogroup"
            aria-label={`Alternativas para a questão ${questaoAtualIndex + 1}`}
            className="space-y-3"
          >
            {questaoAtual.alternativas.map((alt) => {
              const selecionada = respostas[questaoAtual.id] === alt.id;

              return (
                <label
                  key={alt.id}
                  className={`flex items-start gap-3.5 p-4 rounded-2xl border-2 cursor-pointer transition-all min-h-[54px] select-none active:scale-[0.985] ${
                    selecionada
                      ? "border-primary bg-primary/10 text-foreground font-semibold shadow-sm"
                      : "border-border hover:border-border/80 hover:bg-muted/40 text-foreground"
                  }`}
                >
                  <input
                    type="radio"
                    name={`questao_${questaoAtual.id}`}
                    value={alt.id}
                    checked={selecionada}
                    onChange={() => selecionarAlternativa(questaoAtual.id, alt.id)}
                    className="mt-1 w-4 h-4 text-primary focus:ring-primary focus:ring-offset-2 shrink-0 accent-primary"
                  />
                  <span className="text-sm leading-relaxed">{alt.texto}</span>
                </label>
              );
            })}
          </div>

          {/* Mapa de Questões (Pills 1..N) */}
          <div className="pt-4 border-t border-border/60 flex items-center gap-1.5 flex-wrap justify-center" aria-label="Mapa de navegação das questões">
            {questoes.map((q, idx) => {
              const foiRespondida = Boolean(respostas[q.id]);
              const isCurrent = idx === questaoAtualIndex;

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQuestaoAtualIndex(idx)}
                  aria-label={`Ir para questão ${idx + 1}${foiRespondida ? " (respondida)" : " (pendente)"}`}
                  className={`w-8 h-8 rounded-lg text-xs font-bold transition-all flex items-center justify-center active:scale-95 ${
                    isCurrent
                      ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2"
                      : foiRespondida
                      ? "bg-primary/20 text-primary border border-primary/30"
                      : "bg-muted text-muted-foreground border border-border"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Navegação e Envio: Barra fixa no rodapé no Mobile / Integrada no Desktop */}
          <div className="fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xl border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] shadow-[0_-8px_24px_rgba(7,19,46,0.08)] sm:static sm:bg-transparent sm:backdrop-blur-none sm:shadow-none sm:p-0 sm:pt-5 sm:border-t sm:border-border flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQuestaoAtualIndex((prev) => Math.max(0, prev - 1))}
                disabled={questaoAtualIndex === 0}
                className="inline-flex items-center justify-center gap-1 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-border bg-card hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-all min-h-[44px] active:scale-95"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span className="hidden xs:inline sm:inline">Anterior</span>
              </button>

              <button
                type="button"
                onClick={() => setQuestaoAtualIndex((prev) => Math.min(totalQuestoes - 1, prev + 1))}
                disabled={questaoAtualIndex === totalQuestoes - 1}
                className="inline-flex items-center justify-center gap-1 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-border bg-card hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-all min-h-[44px] active:scale-95"
              >
                <span>Próxima</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setModalConfirmacaoOpen(true)}
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 min-h-[44px] active:scale-[0.98]"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Finalizar e Enviar</span>
            </button>
          </div>
        </div>
      )}

      {/* Modal / Bottom Sheet de Confirmação antes do Envio Final */}
      {modalConfirmacaoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-envio"
          onClick={() => !submitting && setModalConfirmacaoOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-card border border-border rounded-t-3xl sm:rounded-2xl max-w-md w-full p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 shadow-xl space-y-4 animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto sm:hidden" aria-hidden="true" />
            <h3 id="titulo-modal-envio" className="text-lg font-bold text-foreground">
              Confirmar envio da atividade?
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Você respondeu a <strong>{respondidasCount}</strong> de <strong>{totalQuestoes}</strong> questões.
              Após o envio, suas respostas serão corrigidas imediatamente e o gabarito comentado será liberado.
            </p>

            {respondidasCount < totalQuestoes && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                <span>Atenção: existem questões não respondidas.</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalConfirmacaoOpen(false)}
                disabled={submitting}
                className="px-4 py-2 border border-border rounded-lg text-sm font-semibold hover:bg-muted min-h-[44px]"
              >
                Revisar Respostas
              </button>
              <button
                type="button"
                onClick={submeterTentativa}
                disabled={submitting}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-bold min-h-[44px] inline-flex items-center gap-2"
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
      )}
    </div>
  );
}
