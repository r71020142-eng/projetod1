import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { formatarParaE164, validarComplexidadeSenha } from "@/lib/auth/phoneValidation";
import { validateBirthDate } from "@/lib/student/studentProfileUtils";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

function limparTexto(valor: unknown, maxLen: number): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.replace(/<[^>]*>/g, "").trim();
  if (!limpo) return null;
  return limpo.slice(0, maxLen);
}

/**
 * POST /api/auth/cadastro-professor
 * Endpoint público de autocadastro do professor com criação em status inativo
 * aguardando aprovação administrativa em public.solicitacoes_cadastro_professores.
 */
export async function POST(req: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!supabaseUrl || !secretKey) {
      return NextResponse.json(
        { success: false, error: "Configuração do servidor incompleta." },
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
      biografiaCurta,
      idiomasFalados,
      senha,
      confirmacaoSenha,
      aceitouTermos,
    } = body;

    // 1. Nome
    if (!nomeCompleto || typeof nomeCompleto !== "string" || nomeCompleto.trim().length < 3) {
      return NextResponse.json(
        { success: false, error: "Nome completo deve conter pelo menos 3 caracteres." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 2. E-mail
    const emailLimpo = (email || "").toLowerCase().trim();
    const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    if (!emailLimpo || !emailRegex.test(emailLimpo)) {
      return NextResponse.json(
        { success: false, error: "Informe um endereço de e-mail válido." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 3. Telefone E.164
    const ddiUsado = (ddi || "+55").trim();
    const phoneCheck = formatarParaE164(ddiUsado, telefone || "");
    if (!phoneCheck.valido) {
      return NextResponse.json(
        { success: false, error: phoneCheck.erro || "Telefone inválido." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }
    const telefoneE164 = phoneCheck.e164;

    // 4. Data de nascimento obrigatória, válida e não futura
    const dobCheck = validateBirthDate(dataNascimento, { required: true });
    if (!dobCheck.valid || !dobCheck.normalized) {
      return NextResponse.json(
        { success: false, error: dobCheck.error || "Informe uma data de nascimento válida." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 5. Biografia curta obrigatória
    const bioLimpa = limparTexto(biografiaCurta, 2000);
    if (!bioLimpa || bioLimpa.length < 10) {
      return NextResponse.json(
        {
          success: false,
          error: "Escreva uma biografia curta com pelo menos 10 caracteres.",
        },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 6. Idiomas falados obrigatórios (pelo menos 1)
    const idiomasLimpos: string[] = Array.isArray(idiomasFalados)
      ? Array.from(
          new Set(
            idiomasFalados
              .map((item) => (typeof item === "string" ? item.replace(/<[^>]*>/g, "").trim() : ""))
              .filter((item) => item.length >= 2)
          )
        ).slice(0, 12)
      : [];

    if (idiomasLimpos.length === 0) {
      return NextResponse.json(
        { success: false, error: "Informe pelo menos um idioma falado." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 7. Senha e confirmação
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

    // 8. Termos de uso
    if (!aceitouTermos) {
      return NextResponse.json(
        { success: false, error: "Você deve aceitar os Termos de Uso e Política de Privacidade." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const adminClient = createSupabaseJsClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Proteção contra enumeração de e-mails
    const { data: usuarioExistente } = await adminClient
      .from("perfis")
      .select("id, status")
      .eq("email", emailLimpo)
      .maybeSingle();

    if (usuarioExistente) {
      return NextResponse.json(
        {
          success: true,
          mensagem:
            "Seus dados foram recebidos. Sua solicitação docente está aguardando aprovação da equipe administrativa.",
          redirectUrl: "/cadastro/enviado?tipo=professor",
        },
        { status: 200, headers: NO_CACHE_HEADERS }
      );
    }

    // Cria usuário Auth já confirmado (sem bloqueio por confirmação de e-mail)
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
            mensagem:
              "Seus dados foram recebidos. Sua solicitação docente está aguardando aprovação da equipe administrativa.",
            redirectUrl: "/cadastro/enviado?tipo=professor",
          },
          { status: 200, headers: NO_CACHE_HEADERS }
        );
      }

      return NextResponse.json(
        { success: false, error: "Falha ao processar solicitação docente. Tente novamente." },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    const authUserId = adminCreated.user.id;

    // Cria perfil inativo com menor privilégio (role='professor', status='inativo')
    const { error: perfilErr } = await adminClient.from("perfis").upsert({
      id: authUserId,
      email: emailLimpo,
      nome_completo: nomeCompleto.trim(),
      role: "professor",
      status: "inativo",
      telefone: telefoneE164,
    });

    if (perfilErr) {
      await adminClient.auth.admin.deleteUser(authUserId);
      return NextResponse.json(
        { success: false, error: "Erro ao preparar perfil docente. Tente novamente." },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    // Insere solicitação na fila administrativa
    const { error: solErr } = await adminClient
      .from("solicitacoes_cadastro_professores")
      .insert({
        auth_user_id: authUserId,
        email_normalizado: emailLimpo,
        nome_completo: nomeCompleto.trim(),
        telefone_e164: telefoneE164,
        data_nascimento: dobCheck.normalized,
        biografia_curta: bioLimpa,
        idiomas_falados: idiomasLimpos,
        aceitou_termos: true,
        versao_termos: "v1.0",
        status: "pendente",
      });

    if (solErr) {
      console.error("[Autocadastro Professor] Erro ao gravar solicitação:", solErr.message);
      await adminClient.from("perfis").delete().eq("id", authUserId);
      await adminClient.auth.admin.deleteUser(authUserId);
      return NextResponse.json(
        { success: false, error: "Não foi possível registrar sua solicitação docente." },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        mensagem:
          "Cadastro enviado com sucesso! Sua solicitação docente está aguardando aprovação da equipe administrativa.",
        redirectUrl: "/cadastro/enviado?tipo=professor",
      },
      { status: 201, headers: NO_CACHE_HEADERS }
    );
  } catch (err: unknown) {
    console.error("[Autocadastro Professor] Erro inesperado:", err);
    return NextResponse.json(
      { success: false, error: "Ocorreu um erro ao processar seu cadastro." },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
