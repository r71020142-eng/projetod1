import React from "react";
import Link from "next/link";
import Image from "next/image";
import { MailCheck, LogIn } from "lucide-react";

export default function CadastroEnviadoPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Decorativo */}
      <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/40 via-slate-950 to-amber-950/20 pointer-events-none" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-xl relative z-10">
        {/* Cabeçalho */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-3 group">
            <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 p-2 shadow-xl flex items-center justify-center group-hover:border-amber-400/40 transition">
              <Image
                src="/icons/icon-192x192.png"
                alt="Juno Academy"
                width={48}
                height={48}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="text-left">
              <span className="text-2xl font-bold tracking-tight text-white block">
                JUNO <span className="text-amber-400">ACADEMY</span>
              </span>
              <span className="text-xs uppercase tracking-widest text-slate-400 font-semibold">
                Método Paulo
              </span>
            </div>
          </Link>
        </div>

        {/* Card Principal */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-8 sm:p-10 shadow-2xl backdrop-blur-md text-center">
          <div className="w-16 h-16 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-center justify-center mx-auto mb-6 text-amber-400">
            <MailCheck className="w-8 h-8" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-white mb-3">
            Solicitação Enviada com Sucesso!
          </h1>
          <p className="text-slate-400 text-sm max-w-md mx-auto mb-8">
            Seus dados cadastrais foram recebidos com segurança. Agora, siga os dois passos abaixo para ativar seu acesso:
          </p>

          {/* Passos Ilustrativos */}
          <div className="text-left space-y-4 mb-8">
            <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-950/60 border border-slate-800">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0 font-bold text-sm">
                1
              </div>
              <div>
                <h2 className="text-sm font-bold text-white mb-1">Confirme seu E-mail</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Enviamos uma mensagem de confirmação para sua caixa de entrada. Clique no link para verificar a autenticidade do seu e-mail.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4 p-4 rounded-2xl bg-slate-950/60 border border-slate-800">
              <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 font-bold text-sm">
                2
              </div>
              <div>
                <h2 className="text-sm font-bold text-white mb-1">Análise e Liberação Pedagógica</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Após a confirmação, nossa coordenação acadêmica analisará sua solicitação para atribuir sua turma e cronograma pedagógico.
                </p>
              </div>
            </div>
          </div>

          {/* Ações */}
          <div className="space-y-3">
            <Link
              href="/login"
              className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold py-3.5 px-6 rounded-xl shadow-lg transition flex items-center justify-center gap-2 text-sm"
            >
              <LogIn className="w-4 h-4" /> Ir para a Tela de Login
            </Link>

            <Link
              href="/aguardando-aprovacao"
              className="block text-xs text-slate-400 hover:text-white transition py-2"
            >
              Já confirmou o e-mail? <span className="text-amber-400 underline">Consultar status de aprovação</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
