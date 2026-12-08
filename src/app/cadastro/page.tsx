"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  CheckCircle,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  Lock,
  User,
  Compass,
  Smile,
} from "lucide-react";
import { PAISES_SUPORTADOS } from "@/lib/auth/phoneValidation";
import {
  IDIOMAS_DESEJADOS_SUPORTADOS,
  validateBirthDate,
  calculateAgeFromBirthDate,
  getTodayIsoLocal,
} from "@/lib/student/studentProfileUtils";

export default function CadastroAlunoPage() {
  const router = useRouter();

  // Estados do formulário
  const [nomeCompleto, setNomeCompleto] = useState("");
  const [email, setEmail] = useState("");
  const [ddi, setDdi] = useState("+55");
  const [telefone, setTelefone] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");
  const [objetivoIngles, setObjetivoIngles] = useState("Carreira e Trabalho");
  const [idiomaDesejado, setIdiomaDesejado] = useState("");
  const [nivelDeclarado, setNivelDeclarado] = useState("nao_sei");
  const [idade, setIdade] = useState("");
  const [nacionalidade, setNacionalidade] = useState("");
  const [profissao, setProfissao] = useState("");
  const [nivelEscolar, setNivelEscolar] = useState("");
  const [interesses, setInteresses] = useState("");
  const [biografia, setBiografia] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacaoSenha, setConfirmacaoSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [aceitouTermos, setAceitouTermos] = useState(false);
  const [aceitouWhatsapp, setAceitouWhatsapp] = useState(true);

  // Estados de controle
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Cálculo da força da senha
  const requisitosSenha = useMemo(() => {
    return {
      tamanhoMinimo: senha.length >= 8,
      maiuscula: /[A-Z]/.test(senha),
      minuscula: /[a-z]/.test(senha),
      numero: /[0-9]/.test(senha),
      especial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?]/.test(senha),
    };
  }, [senha]);

  const scoreSenha = useMemo(() => {
    const atende = Object.values(requisitosSenha).filter(Boolean).length;
    return atende; // 0 a 5
  }, [requisitosSenha]);

  const senhasConferem = senha.length > 0 && senha === confirmacaoSenha;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (nomeCompleto.trim().length < 3) {
      setErrorMessage("Por favor, informe seu nome completo (mínimo 3 caracteres).");
      return;
    }

    if (!email.includes("@") || !email.includes(".")) {
      setErrorMessage("Informe um endereço de e-mail válido.");
      return;
    }

    if (telefone.replace(/\D/g, "").length < 8) {
      setErrorMessage("Informe um número de telefone válido com DDD.");
      return;
    }

    const dobCheck = validateBirthDate(dataNascimento, { required: true });
    if (!dobCheck.valid) {
      setErrorMessage(dobCheck.error || "Informe uma data de nascimento válida.");
      return;
    }

    if (scoreSenha < 5) {
      setErrorMessage("A senha não atende a todos os critérios de segurança obrigatórios.");
      return;
    }

    if (!senhasConferem) {
      setErrorMessage("A confirmação de senha não confere.");
      return;
    }

    if (!aceitouTermos) {
      setErrorMessage("É obrigatório concordar com os Termos de Uso e Política de Privacidade.");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await fetch("/api/auth/cadastro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomeCompleto: nomeCompleto.trim(),
          email: email.trim(),
          ddi,
          telefone: telefone.trim(),
          dataNascimento: dobCheck.normalized,
          objetivoIngles,
          idiomaDesejado: idiomaDesejado || null,
          nivelDeclarado: nivelDeclarado === "nao_sei" ? null : nivelDeclarado,
          idade: idade.trim() ? Number(idade) : null,
          nacionalidade: nacionalidade.trim() || null,
          profissao: profissao.trim() || null,
          nivelEscolar: nivelEscolar.trim() || null,
          interesses: interesses.trim() || null,
          biografia: biografia.trim() || null,
          senha,
          confirmacaoSenha,
          aceitouTermos,
          aceitouWhatsapp,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Falha ao processar o cadastro.");
      }

      router.push(data.redirectUrl || "/cadastro/enviado");
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : "Erro ao enviar solicitação de cadastro.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Decorativo Suave */}
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/40 via-slate-950 to-amber-950/20 pointer-events-none" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-2xl relative z-10">
        {/* Cabeçalho com Logo Oficial */}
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
          <h1 className="mt-6 text-2xl sm:text-3xl font-extrabold text-white">
            Crie sua conta de aluno
          </h1>
          <p className="mt-2 text-sm text-slate-400 max-w-md mx-auto">
            Cadastre-se para iniciar sua esteira de fluência. Após o preenchimento, seu acesso será liberado pela coordenação.
          </p>
        </div>

        {/* Card do Formulário */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-md">
          {errorMessage && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-2xl bg-rose-950/50 border border-rose-800/80 text-rose-200 text-sm flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {/* Seção 1: Dados Pessoais */}
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                <User className="w-4 h-4" /> Dados Pessoais
              </h2>

              <div>
                <label htmlFor="nomeCompleto" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                  Nome Completo <span className="text-rose-400">*</span>
                </label>
                <div className="relative">
                  <input
                    id="nomeCompleto"
                    type="text"
                    required
                    value={nomeCompleto}
                    onChange={(e) => setNomeCompleto(e.target.value)}
                    placeholder="Ex: Mariana Silva"
                    className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="email" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    E-mail <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seu.email@exemplo.com"
                      className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="telefone" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Telefone / Celular <span className="text-rose-400">*</span>
                  </label>
                  <div className="flex gap-2">
                    <select
                      id="ddi"
                      aria-label="Código DDI do País"
                      value={ddi}
                      onChange={(e) => setDdi(e.target.value)}
                      className="bg-slate-950/70 border border-slate-800 rounded-xl px-2.5 py-3 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition cursor-pointer"
                    >
                      {PAISES_SUPORTADOS.map((p) => (
                        <option key={p.ddi} value={p.ddi} className="bg-slate-900 text-white">
                          {p.codigoIso} ({p.ddi})
                        </option>
                      ))}
                    </select>
                    <input
                      id="telefone"
                      type="tel"
                      required
                      value={telefone}
                      onChange={(e) => setTelefone(e.target.value)}
                      placeholder="(11) 99999-9999"
                      className="flex-1 bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="dataNascimento" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                  Data de Nascimento <span className="text-rose-400">*</span>
                </label>
                <input
                  id="dataNascimento"
                  type="date"
                  required
                  max={getTodayIsoLocal()}
                  value={dataNascimento}
                  onChange={(e) => {
                    const novaData = e.target.value;
                    setDataNascimento(novaData);
                    if (novaData && !idade.trim()) {
                      const calc = calculateAgeFromBirthDate(novaData);
                      if (calc !== null && calc >= 1 && calc <= 120) {
                        setIdade(String(calc));
                      }
                    }
                  }}
                  className="w-full sm:w-1/2 bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition text-sm"
                />
              </div>
            </div>

            {/* Seção 2: Perfil Pedagógico */}
            <div className="pt-4 border-t border-slate-800/80 space-y-4">
              <h2 className="text-sm font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                <Compass className="w-4 h-4" /> Perfil de Aprendizagem
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="objetivoIngles" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Objetivo Principal <span className="text-rose-400">*</span>
                  </label>
                  <select
                    id="objetivoIngles"
                    value={objetivoIngles}
                    onChange={(e) => setObjetivoIngles(e.target.value)}
                    className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition text-sm"
                  >
                    <option value="Carreira e Trabalho">Carreira e Trabalho</option>
                    <option value="Viagens e Intercâmbio">Viagens e Intercâmbio</option>
                    <option value="Fluência Geral">Fluência Geral e Conversação</option>
                    <option value="Entrevistas de Emprego">Entrevistas e Apresentações</option>
                    <option value="Desenvolvimento Pessoal">Desenvolvimento Pessoal</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="idiomaDesejado" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Idioma que deseja aprender
                  </label>
                  <select
                    id="idiomaDesejado"
                    value={idiomaDesejado}
                    onChange={(e) => setIdiomaDesejado(e.target.value)}
                    className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition text-sm"
                  >
                    <option value="">Selecione (opcional)</option>
                    {IDIOMAS_DESEJADOS_SUPORTADOS.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="nivelDeclarado" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Nível Atual
                  </label>
                  <select
                    id="nivelDeclarado"
                    value={nivelDeclarado}
                    onChange={(e) => setNivelDeclarado(e.target.value)}
                    className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition text-sm"
                  >
                    <option value="nao_sei">Não sei / Quero fazer nivelamento</option>
                    <option value="A1">Iniciante (A1)</option>
                    <option value="A2">Básico (A2)</option>
                    <option value="B1">Intermediário (B1)</option>
                    <option value="B2">Intermediário Superior (B2)</option>
                    <option value="C1">Avançado (C1/C2)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Seção 3: Perfil e Biografia */}
            <div className="pt-4 border-t border-slate-800/80 space-y-4">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-amber-400 tracking-wider flex items-center gap-2">
                  <Smile className="w-4 h-4" /> Seu Perfil e Biografia
                </h2>
                <p className="text-xs text-slate-400">
                  Essas informações ajudam nossos professores a personalizar suas aulas desde o primeiro encontro (campos opcionais).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="idade" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Idade
                  </label>
                  <input
                    id="idade"
                    type="number"
                    min={1}
                    max={120}
                    value={idade}
                    onChange={(e) => setIdade(e.target.value)}
                    placeholder="Ex: 28"
                    className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="nacionalidade" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Nacionalidade
                  </label>
                  <input
                    id="nacionalidade"
                    type="text"
                    value={nacionalidade}
                    onChange={(e) => setNacionalidade(e.target.value)}
                    placeholder="Ex: Brasileira"
                    className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profissao" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Profissão
                  </label>
                  <input
                    id="profissao"
                    type="text"
                    value={profissao}
                    onChange={(e) => setProfissao(e.target.value)}
                    placeholder="Ex: Engenheiro de Software, Médico..."
                    className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="nivelEscolar" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Nível Escolar
                  </label>
                  <input
                    id="nivelEscolar"
                    type="text"
                    value={nivelEscolar}
                    onChange={(e) => setNivelEscolar(e.target.value)}
                    placeholder="Ex: Ensino Superior, Pós-graduação..."
                    className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="interesses" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                  Interesses
                </label>
                <input
                  id="interesses"
                  type="text"
                  value={interesses}
                  onChange={(e) => setInteresses(e.target.value)}
                  placeholder="Ex: Viagens, tecnologia, música, negócios, culinária..."
                  className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                />
              </div>

              <div>
                <label htmlFor="biografia" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                  Biografia
                </label>
                <textarea
                  id="biografia"
                  rows={3}
                  value={biografia}
                  onChange={(e) => setBiografia(e.target.value)}
                  placeholder="Conte um pouco sobre sua trajetória, momento de vida e rotina de estudos."
                  className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                />
              </div>
            </div>

            {/* Seção 4: Credenciais de Acesso */}
            <div className="pt-4 border-t border-slate-800/80 space-y-4">
              <h2 className="text-sm font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                <Lock className="w-4 h-4" /> Crie sua Senha
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="senha" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Senha <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="senha"
                      type={mostrarSenha ? "text" : "password"}
                      required
                      value={senha}
                      onChange={(e) => setSenha(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white pr-12 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                    />
                    <button
                      type="button"
                      aria-label={mostrarSenha ? "Ocultar senha" : "Ver senha"}
                      onClick={() => setMostrarSenha(!mostrarSenha)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition p-1"
                    >
                      {mostrarSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="confirmacaoSenha" className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">
                    Confirmar Senha <span className="text-rose-400">*</span>
                  </label>
                  <input
                    id="confirmacaoSenha"
                    type={mostrarSenha ? "text" : "password"}
                    required
                    value={confirmacaoSenha}
                    onChange={(e) => setConfirmacaoSenha(e.target.value)}
                    placeholder="Repita sua senha"
                    className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition text-sm"
                  />
                </div>
              </div>

              {/* Indicador de Força e Requisitos */}
              {senha.length > 0 && (
                <div className="bg-slate-950/50 border border-slate-800 p-4 rounded-2xl space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Força da Senha:</span>
                    <span
                      className={`font-semibold ${
                        scoreSenha <= 2
                          ? "text-rose-400"
                          : scoreSenha <= 4
                          ? "text-amber-400"
                          : "text-emerald-400"
                      }`}
                    >
                      {scoreSenha <= 2 ? "Fraca" : scoreSenha <= 4 ? "Média" : "Forte e Segura"}
                    </span>
                  </div>
                  {/* Barra de progresso */}
                  <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        scoreSenha <= 2
                          ? "w-1/3 bg-rose-500"
                          : scoreSenha <= 4
                          ? "w-2/3 bg-amber-500"
                          : "w-full bg-emerald-500"
                      }`}
                    />
                  </div>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    <li className={`flex items-center gap-1.5 ${requisitosSenha.tamanhoMinimo ? "text-emerald-400" : "text-slate-500"}`}>
                      <CheckCircle className="w-3.5 h-3.5" /> Mínimo de 8 caracteres
                    </li>
                    <li className={`flex items-center gap-1.5 ${requisitosSenha.maiuscula ? "text-emerald-400" : "text-slate-500"}`}>
                      <CheckCircle className="w-3.5 h-3.5" /> Pelo menos uma maiúscula (A-Z)
                    </li>
                    <li className={`flex items-center gap-1.5 ${requisitosSenha.minuscula ? "text-emerald-400" : "text-slate-500"}`}>
                      <CheckCircle className="w-3.5 h-3.5" /> Pelo menos uma minúscula (a-z)
                    </li>
                    <li className={`flex items-center gap-1.5 ${requisitosSenha.numero ? "text-emerald-400" : "text-slate-500"}`}>
                      <CheckCircle className="w-3.5 h-3.5" /> Pelo menos um número (0-9)
                    </li>
                    <li className={`flex items-center gap-1.5 ${requisitosSenha.especial ? "text-emerald-400" : "text-slate-500"}`}>
                      <CheckCircle className="w-3.5 h-3.5" /> Pelo menos um caractere especial (!@#$)
                    </li>
                    <li className={`flex items-center gap-1.5 ${senhasConferem ? "text-emerald-400" : "text-slate-500"}`}>
                      <CheckCircle className="w-3.5 h-3.5" /> Confirmação de senha confere
                    </li>
                  </ul>
                </div>
              )}
            </div>

            {/* Seção 4: Termos e Consentimentos */}
            <div className="pt-4 border-t border-slate-800/80 space-y-3">
              <label className="flex items-start gap-3 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  required
                  checked={aceitouTermos}
                  onChange={(e) => setAceitouTermos(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-amber-400/50 h-4 w-4"
                />
                <span>
                  Li e concordo com os{" "}
                  <span className="text-amber-400 underline font-medium">Termos de Uso</span> e a{" "}
                  <span className="text-amber-400 underline font-medium">Política de Privacidade</span> da Juno Academy.
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer text-xs text-slate-400">
                <input
                  type="checkbox"
                  checked={aceitouWhatsapp}
                  onChange={(e) => setAceitouWhatsapp(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-amber-400/50 h-4 w-4"
                />
                <span>
                  Desejo receber avisos de aulas síncronas, lembretes de revisão e comunicados acadêmicos via WhatsApp (opcional).
                </span>
              </label>
            </div>

            {/* Botão de Envio */}
            <button
              type="submit"
              disabled={isSubmitting || !aceitouTermos || scoreSenha < 5 || !senhasConferem}
              className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold py-3.5 px-6 rounded-xl shadow-lg transition transform active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  Processando Cadastro...
                </>
              ) : (
                <>
                  Enviar Solicitação de Cadastro <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Rodapé com Link para Login */}
          <div className="mt-6 text-center text-xs text-slate-400 border-t border-slate-800 pt-4 space-y-1.5">
            <div>
              Já possui uma conta na Juno Academy?{" "}
              <Link href="/login" className="text-amber-400 font-semibold hover:underline">
                Fazer Login
              </Link>
            </div>
            <div>
              É professor e deseja se cadastrar?{" "}
              <Link href="/cadastro/professor" className="text-slate-300 hover:text-amber-400 underline">
                Cadastro de Professor
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
