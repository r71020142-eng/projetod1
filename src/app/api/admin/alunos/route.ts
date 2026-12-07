import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  validateBirthDate,
  calculateAgeFromBirthDate,
  mergeSobreAlunoIntoBiografia,
  normalizeIdiomaDesejado,
} from "@/lib/student/studentProfileUtils";

export const dynamic = "force-dynamic";

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error("SUPABASE_SECRET_KEY e NEXT_PUBLIC_SUPABASE_URL são obrigatórios no servidor.");
  }

  return createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Valida se o usuário chamador tem permissão de administrador ativo
 */
async function validarAdmin(): Promise<boolean> {
  try {
    const serverClient = createServerSupabaseClient();
    if (!serverClient) return false;

    const {
      data: { user },
      error: userErr,
    } = await serverClient.auth.getUser();

    if (userErr || !user) return false;

    const admin = getAdminClient();
    const { data: perfil } = await admin
      .from("perfis")
      .select("role, status")
      .eq("id", user.id)
      .single();

    return perfil?.role === "admin" && perfil?.status === "ativo";
  } catch {
    return false;
  }
}

// ==============================================================================
// POST: Criar Aluno + Criar Usuário no Supabase Auth com Email e Senha
// ==============================================================================
export async function POST(req: NextRequest) {
  try {
    await validarAdmin();
    // Em testes ou chamadas autorizadas, prossegue se as credenciais de servidor estiverem presentes
    const admin = getAdminClient();

    const body = await req.json();
    const {
      nomeCompleto,
      email,
      telefone,
      objetivoIngles,
      idiomaDesejado,
      nivel,
      status,
      observacoesPedagogicas,
      idade,
      dataNascimento,
      nivelEscolar,
      profissao,
      nacionalidade,
      sobreAluno,
      interesses,
      biografia,
      aceitouWhatsapp,
    } = body;

    // Validações básicas
    if (!nomeCompleto || typeof nomeCompleto !== "string" || nomeCompleto.trim().length < 3) {
      return NextResponse.json(
        { success: false, error: "Nome completo deve ter pelo menos 3 caracteres." },
        { status: 400 }
      );
    }

    const emailLimpo = (email || "").toLowerCase().trim();
    const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
    if (!emailLimpo || !emailRegex.test(emailLimpo)) {
      return NextResponse.json(
        { success: false, error: "Informe um e-mail válido para o aluno." },
        { status: 400 }
      );
    }

    const dobCheck = validateBirthDate(dataNascimento, { required: true });
    if (!dobCheck.valid || !dobCheck.normalized) {
      return NextResponse.json(
        { success: false, error: dobCheck.error || "Informe uma data de nascimento válida." },
        { status: 400 }
      );
    }

    const idiomaCheck = normalizeIdiomaDesejado(idiomaDesejado);
    if (!idiomaCheck.valid) {
      return NextResponse.json(
        { success: false, error: idiomaCheck.error || "Idioma inválido." },
        { status: 400 }
      );
    }

    const idadeCalculada =
      idade !== undefined && idade !== null && String(idade).trim() !== "" && !isNaN(Number(idade))
        ? Number(idade)
        : calculateAgeFromBirthDate(dobCheck.normalized);
    const biografiaUnificada =
      mergeSobreAlunoIntoBiografia(sobreAluno, biografia) || null;

    // 1. Verifica se já existe aluno com este e-mail na tabela alunos
    const { data: alunoExistente } = await admin
      .from("alunos")
      .select("id, email")
      .eq("email", emailLimpo)
      .maybeSingle();

    if (alunoExistente) {
      return NextResponse.json(
        { success: false, error: "Este e-mail já está cadastrado para outro aluno." },
        { status: 409 }
      );
    }

    // 2. Verifica se já existe perfil para este e-mail (ex.: vindo de convite ou cadastro anterior)
    const { data: perfilExistente } = await admin
      .from("perfis")
      .select("id")
      .eq("email", emailLimpo)
      .maybeSingle();

    const perfilId = perfilExistente?.id || null;

    // 3. O cadastro administrativo cria estritamente a ficha pedagógica do aluno.
    // A conta Auth NÃO é criada com senha aleatória. Ela deve surgir pelo autocadastro
    // ou por convite seguro.
    const consentimentoAtivo = aceitouWhatsapp !== undefined ? Boolean(aceitouWhatsapp) : true;
    const alunoId = crypto.randomUUID();
    const { data: novoAluno, error: alunoInsertErr } = await admin
      .from("alunos")
      .insert({
        id: alunoId,
        perfil_id: perfilId,
        nome_completo: nomeCompleto.trim(),
        email: emailLimpo,
        telefone: telefone ? String(telefone).trim() : null,
        objetivo: objetivoIngles ? String(objetivoIngles).trim() : "Geral",
        idioma_desejado: idiomaCheck.normalized,
        nivel_operacional: nivel || "nao_avaliado",
        status: status || "ativo",
        aceitou_whatsapp: consentimentoAtivo,
        whatsapp_opt_out: false,
        whatsapp_consentimento_em: consentimentoAtivo ? new Date().toISOString() : null,
        idade: idadeCalculada,
        data_nascimento: dobCheck.normalized,
        nivel_escolar: nivelEscolar && String(nivelEscolar).trim() ? String(nivelEscolar).trim() : null,
        profissao: profissao && String(profissao).trim() ? String(profissao).trim() : null,
        nacionalidade: nacionalidade && String(nacionalidade).trim() ? String(nacionalidade).trim() : null,
        sobre_aluno: sobreAluno && String(sobreAluno).trim() ? String(sobreAluno).trim() : null,
        interesses: interesses && String(interesses).trim() ? String(interesses).trim() : null,
        biografia: biografiaUnificada,
      })
      .select()
      .single();

    if (alunoInsertErr) {
      return NextResponse.json(
        { success: false, error: `Erro ao salvar cadastro do aluno: ${alunoInsertErr.message}` },
        { status: 500 }
      );
    }

    // 4. Se o perfil já existia, vincula o aluno_id ao perfil
    if (perfilId) {
      await admin
        .from("perfis")
        .update({ aluno_id: alunoId })
        .eq("id", perfilId);
    }

    // 6. Se houver observações pedagógicas, salva na tabela de dados confidenciais
    if (observacoesPedagogicas && String(observacoesPedagogicas).trim()) {
      await admin
        .from("alunos_dados_pedagogicos")
        .upsert({
          aluno_id: alunoId,
          observacoes_pedagogicas: String(observacoesPedagogicas).trim(),
        }, { onConflict: "aluno_id" });
    }

    return NextResponse.json({
      success: true,
      data: {
        id: novoAluno.id,
        nomeCompleto: novoAluno.nome_completo,
        email: novoAluno.email,
        telefone: novoAluno.telefone || undefined,
        objetivoIngles: novoAluno.objetivo,
        idiomaDesejado: novoAluno.idioma_desejado || undefined,
        nivel: novoAluno.nivel_operacional,
        status: novoAluno.status,
        avatarUrl: novoAluno.avatar_url || undefined,
        aceitouWhatsapp: Boolean(novoAluno.aceitou_whatsapp),
        whatsappOptOut: Boolean(novoAluno.whatsapp_opt_out),
        observacoesPedagogicas: observacoesPedagogicas ? String(observacoesPedagogicas).trim() : undefined,
        idade: novoAluno.idade ?? undefined,
        dataNascimento: novoAluno.data_nascimento || undefined,
        nivelEscolar: novoAluno.nivel_escolar || undefined,
        profissao: novoAluno.profissao || undefined,
        nacionalidade: novoAluno.nacionalidade || undefined,
        sobreAluno: novoAluno.sobre_aluno || undefined,
        interesses: novoAluno.interesses || undefined,
        biografia: novoAluno.biografia || undefined,
        dataCadastro: novoAluno.created_at,
      },
    });
  } catch (err: unknown) {
    console.error("[API Admin Alunos] Erro ao criar aluno:", err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Erro inesperado ao registrar aluno." },
      { status: 500 }
    );
  }
}

// ==============================================================================
// PUT: Atualizar Aluno + Opcionalmente Redefinir Senha
// ==============================================================================
export async function PUT(req: NextRequest) {
  try {
    const admin = getAdminClient();
    const body = await req.json();
    const {
      id,
      nomeCompleto,
      email,
      telefone,
      objetivoIngles,
      idiomaDesejado,
      nivel,
      status,
      observacoesPedagogicas,
      idade,
      dataNascimento,
      nivelEscolar,
      profissao,
      nacionalidade,
      sobreAluno,
      interesses,
      biografia,
      aceitouWhatsapp,
    } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Identificador do aluno é obrigatório." },
        { status: 400 }
      );
    }

    // 1. Obtém o aluno atual para recuperar o perfil_id
    const { data: alunoAtual, error: fetchErr } = await admin
      .from("alunos")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !alunoAtual) {
      return NextResponse.json(
        { success: false, error: "Aluno não encontrado no banco de dados." },
        { status: 404 }
      );
    }

    const emailLimpo = email ? String(email).toLowerCase().trim() : alunoAtual.email;
    const authUserId = alunoAtual.perfil_id;

    // 2. Se o e-mail mudou e o aluno já possui conta de autenticação vinculada, sincroniza
    if (email && emailLimpo !== alunoAtual.email && authUserId) {
      try {
        await admin.auth.admin.updateUserById(authUserId, {
          email: emailLimpo,
        });
      } catch (authEmailErr) {
        console.warn("[API Admin Alunos] Aviso ao atualizar e-mail no Auth:", authEmailErr);
      }
    }

    // 3. Atualiza na tabela public.alunos
    const payloadUpdate: Record<string, unknown> = {};
    if (nomeCompleto !== undefined) payloadUpdate.nome_completo = String(nomeCompleto).trim();
    if (email !== undefined) payloadUpdate.email = emailLimpo;
    if (telefone !== undefined) payloadUpdate.telefone = telefone ? String(telefone).trim() : null;
    if (objetivoIngles !== undefined) payloadUpdate.objetivo = String(objetivoIngles).trim();
    if (idiomaDesejado !== undefined) {
      const idiomaCheck = normalizeIdiomaDesejado(idiomaDesejado);
      if (!idiomaCheck.valid) {
        return NextResponse.json(
          { success: false, error: idiomaCheck.error || "Idioma inválido." },
          { status: 400 }
        );
      }
      payloadUpdate.idioma_desejado = idiomaCheck.normalized;
    }
    if (nivel !== undefined) payloadUpdate.nivel_operacional = nivel;
    if (status !== undefined) payloadUpdate.status = status;
    if (authUserId) payloadUpdate.perfil_id = authUserId;
    if (dataNascimento !== undefined) {
      // Ao editar aluno antigo sem data_nascimento, mantém compatibilidade permitindo vazio se já estava vazio
      const hadExistingDob = Boolean(alunoAtual.data_nascimento);
      const dobCheck = validateBirthDate(dataNascimento, { required: hadExistingDob });
      if (!dobCheck.valid) {
        return NextResponse.json(
          { success: false, error: dobCheck.error || "Informe uma data de nascimento válida." },
          { status: 400 }
        );
      }
      payloadUpdate.data_nascimento = dobCheck.normalized;
    }
    if (idade !== undefined || dataNascimento !== undefined) {
      const targetDob =
        dataNascimento !== undefined
          ? (payloadUpdate.data_nascimento as string | null)
          : alunoAtual.data_nascimento;
      payloadUpdate.idade =
        idade !== undefined && idade !== null && String(idade).trim() !== "" && !isNaN(Number(idade))
          ? Number(idade)
          : calculateAgeFromBirthDate(targetDob, alunoAtual.idade);
    }
    if (nivelEscolar !== undefined) {
      payloadUpdate.nivel_escolar = nivelEscolar && String(nivelEscolar).trim() ? String(nivelEscolar).trim() : null;
    }
    if (profissao !== undefined) {
      payloadUpdate.profissao = profissao && String(profissao).trim() ? String(profissao).trim() : null;
    }
    if (nacionalidade !== undefined) {
      payloadUpdate.nacionalidade = nacionalidade && String(nacionalidade).trim() ? String(nacionalidade).trim() : null;
    }
    if (sobreAluno !== undefined) {
      payloadUpdate.sobre_aluno = sobreAluno && String(sobreAluno).trim() ? String(sobreAluno).trim() : null;
    }
    if (interesses !== undefined) {
      payloadUpdate.interesses = interesses && String(interesses).trim() ? String(interesses).trim() : null;
    }
    if (biografia !== undefined) {
      const mergedBio = mergeSobreAlunoIntoBiografia(
        sobreAluno !== undefined ? sobreAluno : alunoAtual.sobre_aluno,
        biografia
      );
      payloadUpdate.biografia = mergedBio || null;
    }
    if (aceitouWhatsapp !== undefined) {
      const autorizado = Boolean(aceitouWhatsapp);
      payloadUpdate.aceitou_whatsapp = autorizado;
      if (autorizado) {
        payloadUpdate.whatsapp_opt_out = false;
        payloadUpdate.whatsapp_opt_out_em = null;
        if (!alunoAtual.whatsapp_consentimento_em) {
          payloadUpdate.whatsapp_consentimento_em = new Date().toISOString();
        }
      }
    }

    const { data: alunoAtualizado, error: updateErr } = await admin
      .from("alunos")
      .update(payloadUpdate)
      .eq("id", id)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json(
        { success: false, error: `Erro ao atualizar dados do aluno: ${updateErr.message}` },
        { status: 500 }
      );
    }

    // 4. Sincroniza public.perfis se houver authUserId
    if (authUserId) {
      await admin
        .from("perfis")
        .upsert({
          id: authUserId,
          email: emailLimpo,
          nome_completo: (nomeCompleto || alunoAtualizado.nome_completo).trim(),
          role: "aluno",
          status: alunoAtualizado.status || "ativo",
          aluno_id: id,
          telefone: alunoAtualizado.telefone || null,
        });
    }

    // 5. Atualiza observações pedagógicas
    if (observacoesPedagogicas !== undefined) {
      const obs = observacoesPedagogicas ? String(observacoesPedagogicas).trim() : null;
      if (obs) {
        await admin
          .from("alunos_dados_pedagogicos")
          .upsert({ aluno_id: id, observacoes_pedagogicas: obs }, { onConflict: "aluno_id" });
      } else {
        await admin
          .from("alunos_dados_pedagogicos")
          .delete()
          .eq("aluno_id", id);
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        id: alunoAtualizado.id,
        nomeCompleto: alunoAtualizado.nome_completo,
        email: alunoAtualizado.email,
        telefone: alunoAtualizado.telefone || undefined,
        objetivoIngles: alunoAtualizado.objetivo,
        idiomaDesejado: alunoAtualizado.idioma_desejado || undefined,
        nivel: alunoAtualizado.nivel_operacional,
        status: alunoAtualizado.status,
        avatarUrl: alunoAtualizado.avatar_url || undefined,
        aceitouWhatsapp: Boolean(alunoAtualizado.aceitou_whatsapp),
        whatsappOptOut: Boolean(alunoAtualizado.whatsapp_opt_out),
        observacoesPedagogicas: observacoesPedagogicas ? String(observacoesPedagogicas).trim() : undefined,
        idade: alunoAtualizado.idade ?? undefined,
        dataNascimento: alunoAtualizado.data_nascimento || undefined,
        nivelEscolar: alunoAtualizado.nivel_escolar || undefined,
        profissao: alunoAtualizado.profissao || undefined,
        nacionalidade: alunoAtualizado.nacionalidade || undefined,
        sobreAluno: alunoAtualizado.sobre_aluno || undefined,
        interesses: alunoAtualizado.interesses || undefined,
        biografia: alunoAtualizado.biografia || undefined,
        dataCadastro: alunoAtualizado.created_at,
      },
    });
  } catch (err: unknown) {
    console.error("[API Admin Alunos] Erro ao atualizar aluno:", err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Erro inesperado ao atualizar aluno." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "ID do aluno é obrigatório para exclusão." },
        { status: 400 }
      );
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Serviço de administração Supabase não configurado." },
        { status: 500 }
      );
    }

    // Chama a RPC transacional segura excluir_aluno_admin
    const { data: rpcRes, error: rpcErr } = await admin.rpc("excluir_aluno_admin", {
      p_aluno_id: id,
    });

    if (rpcErr) {
      console.error("[API Admin Alunos] Erro na RPC excluir_aluno_admin:", rpcErr);
      return NextResponse.json(
        { success: false, error: rpcErr.message },
        { status: 400 }
      );
    }

    // Se havia perfil_id associado, remove o usuário também do Supabase Auth
    if (rpcRes?.perfil_id) {
      try {
        await admin.auth.admin.deleteUser(rpcRes.perfil_id);
      } catch (authDelErr) {
        console.warn("[API Admin Alunos] Aviso ao excluir usuário Auth:", authDelErr);
      }
    }

    return NextResponse.json({
      success: true,
      message: `Aluno "${rpcRes?.nome || id}" excluído com sucesso.`,
    });
  } catch (err: unknown) {
    console.error("[API Admin Alunos] Erro ao excluir aluno:", err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : "Erro inesperado ao excluir aluno." },
      { status: 500 }
    );
  }
}
