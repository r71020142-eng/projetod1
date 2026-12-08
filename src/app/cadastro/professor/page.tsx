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
  GraduationCap,
  Languages,
  Plus,
  X,
} from "lucide-react";
import { PAISES_SUPORTADOS } from "@/lib/auth/phoneValidation";
import {
  validateBirthDate,
  getTodayIsoLocal,
} from "@/lib/student/studentProfileUtils";

const IDIOMAS_SUGESTOES_DOCENTE = [
  "Inglês (Nativo)",
  "Inglês (Fluente)",
  "Português (Nativo)",
  "Português (Fluente)",
  "Espanhol (Fluente)",
  "Francês (Avançado)",
  "Italiano (Avançado)",
  "Mandarim (Avançado)",
];

export default function CadastroProfessorPage() {
  const router = useRouter();

  const [nomeCompleto, setNomeCompleto] = useState("");
  const [email, setEmail] = useState("");
  const [ddi, setDdi] = useState("+55");
  const [telefone, setTelefone] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");
  const [biografiaCurta, setBiografiaCurta] = useState("");
  const [idiomasFalados, setIdiomasFalados] = useState<string[]>([
    "Inglês (Fluente)",
    "Português (Nativo)",
  ]);
  const [novoIdiomaInput, setNovoIdiomaInput] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacaoSenha, setConfirmacaoSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [aceitouTermos, setAceitouTermos] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
    return Object.values(requisitosSenha).filter(Boolean).length;
  }, [requisitosSenha]);

  const senhasConferem = senha.length > 0 && senha === confirmacaoSenha;

  const adicionarIdioma = (idioma: string) => {
    const limpo = idioma.trim();
    if (!limpo) return;
    if (!idiomasFalados.some((i) => i.toLowerCase() === limpo.toLowerCase())) {
      setIdiomasFalados((prev) => [...prev, limpo]);
    }
    setNovoIdiomaInput("");
  };

  const removerIdioma = (idioma: string) => {
    setIdiomasFalados((prev) => prev.filter((i) => i !== idioma));
  };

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

    if (biografiaCurta.trim().length < 10) {
      setErrorMessage("Escreva uma biografia curta com pelo menos 10 caracteres.");
      return;
    }

    if (idiomasFalados.length === 0) {
      setErrorMessage("Selecione ou adicione pelo menos um idioma falado.");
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
      setErrorMessage("É necessário aceitar os Termos de Uso e Política de Privacidade.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/cadastro-professor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nomeCompleto: nomeCompleto.trim(),
          email: email.trim().toLowerCase(),
          ddi,
          telefone,
          dataNascimento: dobCheck.normalized,
          biografiaCurta: biografiaCurta.trim(),
          idiomasFalados,
          senha,
          confirmacaoSenha,
          aceitouTermos,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setErrorMessage(data.error || "Não foi possível enviar sua solicitação. Tente novamente.");
        setIsSubmitting(false);
        return;
      }

      router.push(data.redirectUrl || "/cadastro/enviado?tipo=professor");
    } catch {
      setErrorMessage("Erro de conexão ao tentar realizar o cadastro.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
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
              <span className="text-xs text-slate-400 uppercase tracking-widest">
                Portal do Professor
              </span>
            </div>
          </Link>
          <h1 className="mt-6 text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Cadastro de Professor
          </h1>
          <p className="mt-2 text-sm text-slate-400 max-w-md mx-auto">
            Envie seus dados docentes para análise da coordenação e liberação do acesso ao portal.
          </p>
        </div>

        {/* Card Principal */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-md">
          {errorMessage && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-2xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-sm flex items-start gap-3 animate-in fade-in"
            >
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {/* Seção 1: Dados Pessoais */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400 border-b border-slate-800 pb-2">
                <User className="w-4 h-4" /> Dados Pessoais
              </div>

              <div>
                <label htmlFor="profNomeCompleto" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nome Completo <span className="text-amber-400">*</span>
                </label>
                <input
                  id="profNomeCompleto"
                  type="text"
                  required
                  value={nomeCompleto}
                  onChange={(e) => setNomeCompleto(e.target.value)}
                  placeholder="Ex: Prof. Paulo Miranda"
                  className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition"
                />
              </div>

              <div>
                <label htmlFor="profEmail" className="block text-xs font-medium text-slate-300 mb-1.5">
                  E-mail <span className="text-amber-400">*</span>
                </label>
                <input
                  id="profEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu.email@exemplo.com"
                  className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition"
                />
              </div>

              <div>
                <label htmlFor="profTelefone" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Telefone / WhatsApp <span className="text-amber-400">*</span>
                </label>
                <div className="flex gap-2">
                  <select
                    aria-label="Código do País (DDI)"
                    value={ddi}
                    onChange={(e) => setDdi(e.target.value)}
                    className="w-36 bg-slate-950/70 border border-slate-700/80 rounded-xl px-3 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition"
                  >
                    {PAISES_SUPORTADOS.map((p) => (
                      <option key={p.ddi} value={p.ddi} className="bg-slate-900 text-white">
                        {p.codigoIso} ({p.ddi})
                      </option>
                    ))}
                  </select>
                  <input
                    id="profTelefone"
                    type="tel"
                    required
                    value={telefone}
                    onChange={(e) => setTelefone(e.target.value)}
                    placeholder={ddi === "+55" ? "(11) 99999-9999" : "Número com código de área"}
                    className="flex-1 bg-slate-950/70 border border-slate-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profDataNascimento" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Data de nascimento <span className="text-amber-400">*</span>
                </label>
                <input
                  id="profDataNascimento"
                  type="date"
                  required
                  max={getTodayIsoLocal()}
                  value={dataNascimento}
                  onChange={(e) => setDataNascimento(e.target.value)}
                  className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition"
                />
              </div>
            </div>

            {/* Seção 2: Perfil Docente */}
            <div className="space-y-4 pt-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400 border-b border-slate-800 pb-2">
                <GraduationCap className="w-4 h-4" /> Perfil Docente
              </div>

              <div>
                <label htmlFor="profBiografiaCurta" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Biografia Curta <span className="text-amber-400">*</span>
                </label>
                <textarea
                  id="profBiografiaCurta"
                  rows={3}
                  maxLength={2000}
                  required
                  value={biografiaCurta}
                  onChange={(e) => setBiografiaCurta(e.target.value)}
                  placeholder="Conte brevemente sobre sua experiência como professor, especialidades e metodologia."
                  className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Idiomas falados <span className="text-amber-400">*</span>
                </label>

                {idiomasFalados.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-3">
                    {idiomasFalados.map((idioma) => (
                      <span
                        key={idioma}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-semibold"
                      >
                        <Languages className="w-3.5 h-3.5 text-amber-400" />
                        {idioma}
                        <button
                          type="button"
                          onClick={() => removerIdioma(idioma)}
                          aria-label={`Remover idioma ${idioma}`}
                          className="ml-0.5 text-amber-300 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex gap-2 mb-2.5">
                  <input
                    id="profNovoIdioma"
                    type="text"
                    value={novoIdiomaInput}
                    onChange={(e) => setNovoIdiomaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        adicionarIdioma(novoIdiomaInput);
                      }
                    }}
                    placeholder="Ex: Alemão (B2)"
                    className="flex-1 bg-slate-950/70 border border-slate-700/80 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition"
                  />
                  <button
                    type="button"
                    onClick={() => adicionarIdioma(novoIdiomaInput)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition"
                  >
                    <Plus className="w-4 h-4" /> Adicionar
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {IDIOMAS_SUGESTOES_DOCENTE.filter(
                    (sug) => !idiomasFalados.some((i) => i.toLowerCase() === sug.toLowerCase())
                  ).map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => adicionarIdioma(sug)}
                      className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-800 text-slate-300 border border-slate-800 transition"
                    >
                      + {sug}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Seção 3: Segurança */}
            <div className="space-y-4 pt-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400 border-b border-slate-800 pb-2">
                <Lock className="w-4 h-4" /> Senha de Acesso
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profSenha" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Senha <span className="text-amber-400">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="profSenha"
                      type={mostrarSenha ? "text" : "password"}
                      required
                      value={senha}
                      onChange={(e) => setSenha(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-4 py-3 pr-10 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/50 focus:border-amber-400 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setMostrarSenha(!mostrarSenha)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      aria-label={mostrarSenha ? "Ocultar senha" : "Mostrar senha"}
                    >
                      {mostrarSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="profConfirmacaoSenha" className="block text-xs font-medium text-slate-300 mb-1.5">
                    Confirmar Senha <span className="text-amber-400">*</span>
                  </label>
                  <input
                    id="profConfirmacaoSenha"
                    type={mostrarSenha ? "text" : "password"}
                    required
                    value={confirmacaoSenha}
                    onChange={(e) => setConfirmacaoSenha(e.target.value)}
                    placeholder="Repita a senha"
                    className={`w-full bg-slate-950/70 border rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 transition ${
                      confirmacaoSenha && !senhasConferem
                        ? "border-rose-500 focus:ring-rose-500/40"
                        : "border-slate-700/80 focus:ring-amber-400/50 focus:border-amber-400"
                    }`}
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Força da senha</span>
                  <span
                    className={`font-semibold ${
                      scoreSenha < 3 ? "text-rose-400" : scoreSenha < 5 ? "text-amber-400" : "text-emerald-400"
                    }`}
                  >
                    {scoreSenha < 3 ? "Fraca" : scoreSenha < 5 ? "Média" : "Forte e Segura"}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5 h-1.5">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className={`rounded-full transition-colors ${
                        i <= scoreSenha
                          ? scoreSenha < 3
                            ? "bg-rose-500"
                            : scoreSenha < 5
                            ? "bg-amber-400"
                            : "bg-emerald-500"
                          : "bg-slate-800"
                      }`}
                    />
                  ))}
                </div>
                <ul className="grid grid-cols-2 sm:grid-cols-3 gap-x-2 gap-y-1 text-[11px] pt-1">
                  <li className={`flex items-center gap-1 ${requisitosSenha.tamanhoMinimo ? "text-emerald-400" : "text-slate-500"}`}>
                    <CheckCircle className="w-3 h-3" /> Mín. 8 caracteres
                  </li>
                  <li className={`flex items-center gap-1 ${requisitosSenha.maiuscula ? "text-emerald-400" : "text-slate-500"}`}>
                    <CheckCircle className="w-3 h-3" /> 1 Maiúscula
                  </li>
                  <li className={`flex items-center gap-1 ${requisitosSenha.minuscula ? "text-emerald-400" : "text-slate-500"}`}>
                    <CheckCircle className="w-3 h-3" /> 1 Minúscula
                  </li>
                  <li className={`flex items-center gap-1 ${requisitosSenha.numero ? "text-emerald-400" : "text-slate-500"}`}>
                    <CheckCircle className="w-3 h-3" /> 1 Número
                  </li>
                  <li className={`flex items-center gap-1 ${requisitosSenha.especial ? "text-emerald-400" : "text-slate-500"}`}>
                    <CheckCircle className="w-3 h-3" /> 1 Especial (!@#)
                  </li>
                </ul>
              </div>
            </div>

            {/* Termos */}
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <label className="flex items-start gap-3 cursor-pointer text-xs text-slate-300">
                <input
                  id="profAceitouTermos"
                  type="checkbox"
                  checked={aceitouTermos}
                  onChange={(e) => setAceitouTermos(e.target.checked)}
                  className="mt-0.5 rounded border-slate-700 bg-slate-950 text-amber-500 focus:ring-amber-400/50 h-4 w-4"
                />
                <span>
                  Li e concordo com os{" "}
                  <span className="text-amber-400 underline">Termos de Uso</span> e a{" "}
                  <span className="text-amber-400 underline">Política de Privacidade</span> da Juno Academy.{" "}
                  <span className="text-amber-400">*</span>
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !aceitouTermos || scoreSenha < 5 || !senhasConferem}
              className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold py-3.5 px-6 rounded-xl shadow-lg transition transform active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                  Enviando Cadastro Docente...
                </>
              ) : (
                <>
                  Enviar Cadastro de Professor <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-slate-400 border-t border-slate-800 pt-4 space-y-1.5">
            <div>
              Já possui conta na Juno Academy?{" "}
              <Link href="/login" className="text-amber-400 font-semibold hover:underline">
                Fazer Login
              </Link>
            </div>
            <div>
              É aluno e deseja se matricular?{" "}
              <Link href="/cadastro" className="text-slate-300 hover:text-amber-400 underline">
                Cadastro de Aluno
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
