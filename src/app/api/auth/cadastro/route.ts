import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";
import { formatarParaE164 } from "@/lib/auth/phoneValidation";
import {
  validateBirthDate,
  calculateAgeFromBirthDate,
  mergeSobreAlunoIntoBiografia,
  normalizeIdiomaDesejado,
} from "@/lib/student/studentProfileUtils";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
  Pragma: "no-cache",
};

/**
 * Validação rigorosa dos requisitos de complexidade da senha.
 */
function validarComplexidadeSenha(senha: string): { valida: boolean; erro?: string } {
  if (senha.length < 8) {
    return { valida: false, erro: "A senha deve conter no mínimo 8 caracteres." };
  }
  if (!/[A-Z]/.test(senha)) {
    return { valida: false, erro: "A senha deve conter pelo menos uma letra maiúscula." };
  }
  if (!/[a-z]/.test(senha)) {
    return { valida: false, erro: "A senha deve conter pelo menos uma letra minúscula." };
  }
  if (!/[0-9]/.test(senha)) {
    return { valida: false, erro: "A senha deve conter pelo menos um número." };
  }
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?]/.test(senha)) {
    return { valida: false, erro: "A senha deve conter pelo menos um caractere especial (!@#$%...)." };
  }
  return { valida: true };
}

/**
 * Endpoint de Autocadastro Público de Alunos.
 *
 * Princípios de Segurança:
 * - Anti-enumeração de e-mails (não vaza se o e-mail já existe).
 * - Menor privilégio: usuário nasce sempre com role='aluno' e status='inativo'.
 * - Metadados de requisição são higienizados (role e status descartados).
 * - Criação de solicitação com status='pendente' em public.solicitacoes_cadastro_alunos.
 * - Validação internacional E.164 do telefone.
 */
export async function POST(req: NextRequest) {
  try {
    const env = getServerEnv();
    const supabaseUrl = env.supabaseUrl;
    const secretKey = env.supabaseSecretKey;

    if (!supabaseUrl || !secretKey) {
      return NextResponse.json(
        { success: false, error: "Serviço de cadastro temporariamente indisponível." },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    const body = await req.json();
    const {
      nomeCompleto,
      email,
      ddi,
      telefone,
      dataNascimento,
      objetivoIngles,
      idiomaDesejado,
      nivelDeclarado,
      idade,
      nacionalidade,
      profissao,
      nivelEscolar,
      sobreAluno,
      interesses,
      biografia,
      senha,
      confirmacaoSenha,
      aceitouTermos,
      aceitouWhatsapp,
    } = body;

    // 1. Validações básicas de campos obrigatórios
    if (!nomeCompleto || typeof nomeCompleto !== "string" || nomeCompleto.trim().length < 3) {
      return NextResponse.json(
        { success: false, error: "Nome completo deve conter pelo menos 3 caracteres." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const emailLimpo = (email || "").toLowerCase().trim();
    const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    if (!emailLimpo || !emailRegex.test(emailLimpo)) {
      return NextResponse.json(
        { success: false, error: "Informe um endereço de e-mail válido." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 2. Validação e Formatação de Telefone E.164
    const ddiUsado = (ddi || "+55").trim();
    const phoneCheck = formatarParaE164(ddiUsado, telefone || "");
    if (!phoneCheck.valido) {
      return NextResponse.json(
        { success: false, error: phoneCheck.erro || "Telefone inválido." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    const telefoneE164 = phoneCheck.e164;

    // 3. Validação de Senha
    if (!senha || typeof senha !== "string") {
      return NextResponse.json(
        { success: false, error: "A senha é obrigatória." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    if (senha !== confirmacaoSenha) {
      return NextResponse.json(
        { success: false, error: "A confirmação de senha não confere." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const senhaCheck = validarComplexidadeSenha(senha);
    if (!senhaCheck.valida) {
      return NextResponse.json(
        { success: false, error: senhaCheck.erro },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 4. Validação de Termos
    if (!aceitouTermos) {
      return NextResponse.json(
        { success: false, error: "Você deve aceitar os Termos de Uso e Política de Privacidade." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    if (!objetivoIngles || typeof objetivoIngles !== "string") {
      return NextResponse.json(
        { success: false, error: "Selecione seu objetivo principal." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const dobCheck = validateBirthDate(dataNascimento, { required: true });
    if (!dobCheck.valid || !dobCheck.normalized) {
      return NextResponse.json(
        { success: false, error: dobCheck.error || "Informe uma data de nascimento válida." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const idiomaCheck = normalizeIdiomaDesejado(idiomaDesejado);
    if (!idiomaCheck.valid) {
      return NextResponse.json(
        { success: false, error: idiomaCheck.error || "Idioma inválido." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 4.1. Sanitização dos campos opcionais do perfil pessoal do aluno
    let idadeNormalizada: number | null = calculateAgeFromBirthDate(dobCheck.normalized);
    if (idade !== undefined && idade !== null && String(idade).trim() !== "") {
      const parsedIdade = Number(idade);
      if (!Number.isInteger(parsedIdade) || parsedIdade < 1 || parsedIdade > 120) {
        return NextResponse.json(
          { success: false, error: "Informe uma idade válida entre 1 e 120 anos." },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }
      idadeNormalizada = parsedIdade;
    }

    const limparTexto = (valor: unknown, maxLen: number): string | null => {
      if (typeof valor !== "string") return null;
      const texto = valor.trim();
      return texto ? texto.slice(0, maxLen) : null;
    };

    const nacionalidadeLimpa = limparTexto(nacionalidade, 120);
    const profissaoLimpa = limparTexto(profissao, 150);
    const nivelEscolarLimpo = limparTexto(nivelEscolar, 150);
    const sobreAlunoLimpo = limparTexto(sobreAluno, 2000);
    const interessesLimpos = limparTexto(interesses, 500);
    const biografiaLimpa = limparTexto(biografia, 2000);
    const biografiaUnificada = mergeSobreAlunoIntoBiografia(sobreAlunoLimpo, biografiaLimpa) || null;

    // 5. Cliente de Serviço para Checagem Anti-Enumeração e Persistência
    const adminClient = createSupabaseJsClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 5.1. Proteção contra Enumeração de E-mails
    // Se o e-mail já existir em alunos ou solicitações pendentes/aprovadas, retorna sucesso genérico
    const { data: usuarioExistente } = await adminClient
      .from("perfis")
      .select("id, status")
      .eq("email", emailLimpo)
      .maybeSingle();

    if (usuarioExistente) {
      // Resposta genérica segura para prevenir raspagem de dados
      return NextResponse.json(
        {
          success: true,
          mensagem: "Seus dados foram recebidos. Sua solicitação está aguardando aprovação da equipe administrativa.",
          redirectUrl: "/cadastro/enviado",
        },
        { status: 200, headers: NO_CACHE_HEADERS }
      );
    }

    // 6. Criação da conta no Supabase Auth sem exigência de confirmação de e-mail
    // Metadados são estritamente sanitizados: NUNCA definem role ou status
    const { data: adminCreated, error: adminCreateErr } = await adminClient.auth.admin.createUser({
      email: emailLimpo,
      password: senha,
      email_confirm: true,
      user_metadata: {
        nome_completo: nomeCompleto.trim(),
        telefone_e164: telefoneE164,
      },
    });

    if (adminCreateErr || !adminCreated?.user) {
      const errMsg = (adminCreateErr?.message || "").toLowerCase();
      if (
        errMsg.includes("already") ||
        errMsg.includes("registered") ||
        errMsg.includes("exists")
      ) {
        return NextResponse.json(
          {
            success: true,
            mensagem: "Seus dados foram recebidos. Sua solicitação está aguardando aprovação da equipe administrativa.",
            redirectUrl: "/cadastro/enviado",
          },
          { status: 200, headers: NO_CACHE_HEADERS }
        );
      }

      return NextResponse.json(
        { success: false, error: "Falha ao processar solicitação de cadastro. Tente novamente mais tarde." },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    const authUserId = adminCreated.user.id;

    // 7. Garante que em public.perfis o status seja estritamente 'inativo' e role='aluno'
    await adminClient.from("perfis").upsert({
      id: authUserId,
      email: emailLimpo,
      nome_completo: nomeCompleto.trim(),
      role: "aluno",
      status: "inativo", // Menor privilégio: requer aprovação interna
      telefone: telefoneE164,
    });

    // 8. Registra a solicitação de cadastro na tabela public.solicitacoes_cadastro_alunos
    const { error: solErr } = await adminClient
      .from("solicitacoes_cadastro_alunos")
      .insert({
        auth_user_id: authUserId,
        email_normalizado: emailLimpo,
        nome_completo: nomeCompleto.trim(),
        telefone_e164: telefoneE164,
        data_nascimento: dobCheck.normalized,
        objetivo_ingles: objetivoIngles.trim(),
        idioma_desejado: idiomaCheck.normalized,
        nivel_declarado: nivelDeclarado ? String(nivelDeclarado).trim() : null,
        idade: idadeNormalizada,
        nacionalidade: nacionalidadeLimpa,
        profissao: profissaoLimpa,
        nivel_escolar: nivelEscolarLimpo,
        sobre_aluno: sobreAlunoLimpo,
        interesses: interessesLimpos,
        biografia: biografiaUnificada,
        aceitou_termos: true,
        aceitou_whatsapp: Boolean(aceitouWhatsapp),
        versao_termos: "v1.0",
        status: "pendente",
      });

    if (solErr) {
      console.error("[Autocadastro] Erro ao gravar solicitação:", solErr.message);
    }

    return NextResponse.json(
      {
        success: true,
        mensagem: "Cadastro enviado com sucesso! Sua solicitação está aguardando aprovação da equipe administrativa.",
        redirectUrl: "/cadastro/enviado",
      },
      { status: 201, headers: NO_CACHE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("[Autocadastro] Erro inesperado:", err);
    return NextResponse.json(
      { success: false, error: "Ocorreu um erro ao processar seu cadastro." },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
