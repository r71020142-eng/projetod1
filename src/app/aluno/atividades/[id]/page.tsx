"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Headphones,
  Clock,
  Play,
  Pause,
  Volume2,
  VolumeX,
  AlertTriangle,
  Award,
  Sparkles,
  ArrowRight,
  Info,
} from "lucide-react";
import {
  atividadeInterativaRepository,
  AtividadeAlunoResumo,
} from "@/data/atividadeInterativaRepository";

export default function DetalheAtividadePage() {
  const params = useParams();
  const id = params?.id as string;

  const [atividade, setAtividade] = useState<AtividadeAlunoResumo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Audio Player State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const carregarAtividade = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await atividadeInterativaRepository.obterParaAluno(id);
      if (!data) {
        setError("Atividade não encontrada ou indisponível.");
      } else {
        setAtividade(data);
      }
    } catch (err: unknown) {
      console.error("Erro ao carregar detalhes da atividade:", err);
      setError("Erro ao carregar atividade.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    carregarAtividade();
  }, [carregarAtividade]);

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

  const onTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const onLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
    }
  };

  const onSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = Number(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    const next = !isMuted;
    audioRef.current.muted = next;
    setIsMuted(next);
  };

  const formatarTempo = (segundos: number) => {
    const mins = Math.floor(segundos / 60);
    const secs = Math.floor(segundos % 60);
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto py-12 text-center text-muted-foreground">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-sm">Carregando detalhes da atividade...</p>
      </div>
    );
  }

  if (error || !atividade) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-4">
        <div className="p-6 bg-destructive/10 border border-destructive/20 rounded-xl text-destructive">
          <p className="font-semibold">{error || "Atividade não localizada."}</p>
        </div>
        <Link
          href="/aluno/atividades"
          className="inline-flex items-center gap-2 px-4 py-2 bg-muted text-foreground rounded-lg text-sm font-medium hover:bg-muted/80 min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Voltar para a biblioteca
        </Link>
      </div>
    );
  }

  const temTentativasDisponiveis = atividade.tentativasRestantes > 0;
  const emAndamento = atividade.statusAluno === "em_andamento";

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-16 animate-in fade-in duration-200">
      {/* Botão de Retorno */}
      <div>
        <Link
          href="/aluno/atividades"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors p-1 rounded focus:outline-none focus:ring-1 focus:ring-primary min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Voltar para a biblioteca
        </Link>
      </div>

      {/* Cabeçalho da Atividade */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-3 py-1 text-xs font-bold rounded-md bg-primary/10 text-primary border border-primary/20">
            Nível {atividade.nivel}
          </span>
          <span className="px-2.5 py-1 text-xs rounded-md bg-muted text-muted-foreground font-medium">
            {atividade.categoria}
          </span>
          {atividade.destinoTipo === "turma" && (
            <span className="px-2.5 py-1 text-xs rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium">
              Atividade da Turma
            </span>
          )}
          {atividade.destinoTipo === "aluno" && (
            <span className="px-2.5 py-1 text-xs rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 font-medium">
              Atividade Individual
            </span>
          )}
        </div>

        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
            {atividade.titulo}
          </h1>
          {atividade.descricao && (
            <p className="text-muted-foreground text-sm sm:text-base mt-2">
              {atividade.descricao}
            </p>
          )}
        </div>

        {/* Metadados */}
        <div className="flex items-center gap-4 text-xs text-muted-foreground pt-2 border-t border-border/60">
          <span className="flex items-center gap-1.5">
            <Clock className="w-4 h-4" aria-hidden="true" />
            Estimativa: ~{atividade.tempoEstimadoMinutos || 15} minutos
          </span>
          <span>
            {atividade.questoes?.length || 0} questões com correção automática
          </span>
          {atividade.versao > 1 && (
            <span className="text-muted-foreground">
              Versão {atividade.versao}
            </span>
          )}
        </div>

        {/* Alerta de Nível CEFR Operacional */}
        <div
          role="note"
          className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Os níveis apresentados são referências pedagógicas operacionais e não representam certificação CEFR oficial.
          </span>
        </div>
      </div>

      {/* Card de Tentativas & Ação Principal */}
      <div className="bg-card border-2 border-primary/30 rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-primary" aria-hidden="true" />
            <h2 className="font-bold text-lg text-foreground">Status da sua Prática</h2>
          </div>
          <div className="text-sm text-muted-foreground flex flex-wrap gap-4 pt-1">
            <span>
              Tentativas realizadas: <strong>{atividade.tentativasRealizadas}</strong> de{" "}
              <strong>{atividade.limiteTentativas + atividade.tentativasExtras}</strong>
            </span>
            {atividade.melhorNota > 0 && (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                Melhor Nota: {atividade.melhorNota.toFixed(1)} / 10
              </span>
            )}
            {atividade.tentativasExtras > 0 && (
              <span className="text-purple-600 dark:text-purple-400 font-medium">
                (+{atividade.tentativasExtras} tentativa(s) liberada(s) pelo professor)
              </span>
            )}
          </div>
        </div>

        <div className="shrink-0">
          {emAndamento ? (
            <Link
              href={`/aluno/atividades/${atividade.id}/realizar`}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition-colors shadow-md focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 min-h-[48px] w-full md:w-auto text-base"
            >
              Continuar Tentativa
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </Link>
          ) : temTentativasDisponiveis ? (
            <Link
              href={`/aluno/atividades/${atividade.id}/realizar`}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-xl transition-colors shadow-md focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 min-h-[48px] w-full md:w-auto text-base"
            >
              Iniciar Atividade
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
            </Link>
          ) : (
            <div className="text-center md:text-right">
              <span className="text-sm font-semibold text-destructive block">
                Limite de tentativas atingido
              </span>
              <span className="text-xs text-muted-foreground">
                Solicite uma tentativa adicional ao seu professor.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Áudio Opcional */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-3">
        <h2 className="font-bold text-base text-foreground flex items-center gap-2">
          <Headphones className="w-4 h-4 text-primary" aria-hidden="true" />
          Áudio da Atividade
        </h2>

        {atividade.audioUrl ? (
          <div className="bg-muted/40 border border-border/80 rounded-xl p-4 space-y-3">
            <audio
              ref={audioRef}
              src={atividade.audioUrl}
              onTimeUpdate={onTimeUpdate}
              onLoadedMetadata={onLoadedMetadata}
              onEnded={() => setIsPlaying(false)}
              preload="metadata"
            />

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={isPlaying ? "Pausar áudio" : "Reproduzir áudio"}
                className="w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 shrink-0 transition-transform active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="w-5 h-5 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
                )}
              </button>

              <div className="flex-1 space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                  <span>{formatarTempo(currentTime)}</span>
                  <span>{formatarTempo(duration || atividade.audioDuracaoSegundos || 0)}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max={duration || 100}
                  value={currentTime}
                  onChange={onSeek}
                  aria-label="Controle de reprodução do áudio"
                  className="w-full h-2 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                />
              </div>

              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? "Ativar som" : "Desativar som"}
                className="p-2.5 text-muted-foreground hover:text-foreground rounded-lg border border-border hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary min-h-[44px] min-w-[44px] flex items-center justify-center"
              >
                {isMuted ? (
                  <VolumeX className="w-5 h-5 text-destructive" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-5 h-5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground italic bg-muted/20 p-3 rounded-lg border border-border/50">
            Esta atividade não possui áudio.
          </p>
        )}
      </div>

      {/* Conteúdo Principal de Leitura */}
      {atividade.textoConteudo && (
        <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-3">
          <h2 className="font-bold text-base text-foreground flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-primary" aria-hidden="true" />
            Texto de Leitura e Compreensão
          </h2>
          <div className="prose dark:prose-invert max-w-none text-sm sm:text-base leading-relaxed text-foreground whitespace-pre-line bg-muted/20 p-5 rounded-xl border border-border/40 font-serif">
            {atividade.textoConteudo}
          </div>
        </div>
      )}

      {/* Instruções e Dica Pedagógica */}
      {(atividade.instrucoes || atividade.dicaPedagogica) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {atividade.instrucoes && (
            <div className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-2">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-2">
                <Info className="w-4 h-4 text-primary" aria-hidden="true" />
                Instruções
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                {atividade.instrucoes}
              </p>
            </div>
          )}

          {atividade.dicaPedagogica && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-5 shadow-sm space-y-2">
              <h3 className="font-bold text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                Dica do Professor
              </h3>
              <p className="text-xs sm:text-sm text-amber-800 dark:text-amber-300 leading-relaxed whitespace-pre-line">
                {atividade.dicaPedagogica}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Vocabulário Destacado */}
      {atividade.vocabularioDestacado && atividade.vocabularioDestacado.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-3">
          <h2 className="font-bold text-base text-foreground flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" aria-hidden="true" />
            Vocabulário em Destaque
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {atividade.vocabularioDestacado.map((item, idx) => (
              <div
                key={idx}
                className="p-3 bg-muted/40 border border-border rounded-lg text-xs space-y-1"
              >
                <span className="font-bold text-primary block text-sm">{item.termo}</span>
                {item.traducao && (
                  <span className="text-muted-foreground block">
                    Tradução: {item.traducao}
                  </span>
                )}
                {item.contexto && (
                  <span className="text-muted-foreground/80 italic block">
                    &ldquo;{item.contexto}&rdquo;
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
