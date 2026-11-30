import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getServerEnv } from "@/lib/env";
import crypto from "node:crypto";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
};

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

// Extensões estritamente permitidas e seus MIME types oficiais
const ALLOWED_EXTENSIONS_MAP: Record<string, string[]> = {
  // Documentos
  pdf: ["application/pdf"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  doc: ["application/msword"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ppt: ["application/vnd.ms-powerpoint"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  xls: ["application/vnd.ms-excel"],
  txt: ["text/plain"],
  csv: ["text/csv", "text/plain"],
  // Imagens
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  webp: ["image/webp"],
  gif: ["image/gif"],
  svg: ["image/svg+xml"],
  // Áudios
  mp3: ["audio/mpeg", "audio/mp3"],
  wav: ["audio/wav", "audio/x-wav"],
  m4a: ["audio/m4a", "audio/x-m4a", "audio/mp4"],
  aac: ["audio/aac"],
  ogg: ["audio/ogg", "application/ogg"],
  // Vídeos
  mp4: ["video/mp4"],
  webm: ["video/webm"],
  mov: ["video/quicktime"],
};

/**
 * Validação de Magic Bytes para assegurar autenticidade do formato binário.
 * Não confia exclusivamente no Content-Type informado pelo cliente.
 */
function validateMagicBytes(buffer: Buffer, ext: string): { valid: boolean; reason?: string } {
  if (buffer.length < 4) {
    return { valid: false, reason: "Arquivo truncado ou vazio." };
  }

  switch (ext) {
    case "pdf":
      // %PDF-
      if (buffer.subarray(0, 4).toString("ascii") !== "%PDF") {
        return { valid: false, reason: "Assinatura binária incompatível com formato PDF." };
      }
      return { valid: true };

    case "png":
      // 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
      if (
        buffer[0] !== 0x89 ||
        buffer[1] !== 0x50 ||
        buffer[2] !== 0x4e ||
        buffer[3] !== 0x47
      ) {
        return { valid: false, reason: "Assinatura binária incompatível com formato PNG." };
      }
      return { valid: true };

    case "jpg":
    case "jpeg":
      // 0xFF 0xD8 0xFF
      if (buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
        return { valid: false, reason: "Assinatura binária incompatível com formato JPEG." };
      }
      return { valid: true };

    case "gif":
      // GIF87a ou GIF89a
      if (buffer.subarray(0, 4).toString("ascii") !== "GIF8") {
        return { valid: false, reason: "Assinatura binária incompatível com formato GIF." };
      }
      return { valid: true };

    case "webp":
      // RIFF....WEBP
      if (
        buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
        (buffer.length >= 12 && buffer.subarray(8, 12).toString("ascii") !== "WEBP")
      ) {
        return { valid: false, reason: "Assinatura binária incompatível com formato WEBP." };
      }
      return { valid: true };

    case "docx":
    case "pptx":
    case "xlsx":
      // Formatos Office baseados em ZIP: PK\x03\x04
      if (buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) {
        return { valid: false, reason: "Assinatura binária incompatível com arquivo compactado Office OpenXML." };
      }
      return { valid: true };

    case "mp3":
      // ID3 header ou frame sync 0xFF 0xFB/F3/F2
      if (
        buffer.subarray(0, 3).toString("ascii") === "ID3" ||
        (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
      ) {
        return { valid: true };
      }
      return { valid: false, reason: "Assinatura binária incompatível com áudio MP3." };

    case "wav":
      // RIFF....WAVE
      if (
        buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
        (buffer.length >= 12 && buffer.subarray(8, 12).toString("ascii") !== "WAVE")
      ) {
        return { valid: false, reason: "Assinatura binária incompatível com áudio WAV." };
      }
      return { valid: true };

    case "ogg":
      // OggS
      if (buffer.subarray(0, 4).toString("ascii") !== "OggS") {
        return { valid: false, reason: "Assinatura binária incompatível com contêiner OGG." };
      }
      return { valid: true };

    case "mp4":
    case "m4a":
    case "mov":
      // ftyp box em bytes 4-8 ou moov box
      if (buffer.length >= 8) {
        const tag = buffer.subarray(4, 8).toString("ascii");
        if (tag === "ftyp" || tag === "moov" || tag === "mdat" || tag === "wide") {
          return { valid: true };
        }
      }
      return { valid: false, reason: "Assinatura binária incompatível com contêiner MP4/M4A/QuickTime." };

    case "webm":
      // EBML ID: 0x1A 0x45 0xDF 0xA3
      if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
        return { valid: true };
      }
      return { valid: false, reason: "Assinatura binária incompatível com formato WebM." };

    case "svg": {
      // SVG precisa ser XML contendo <svg e sem scripts maliciosos embutidos
      const textPreview = buffer.subarray(0, Math.min(buffer.length, 4096)).toString("utf-8").toLowerCase();
      if (!textPreview.includes("<svg")) {
        return { valid: false, reason: "Estrutura XML SVG não identificada." };
      }
      if (
        textPreview.includes("<script") ||
        textPreview.includes("javascript:") ||
        textPreview.includes("onload=") ||
        textPreview.includes("onerror=")
      ) {
        return { valid: false, reason: "Arquivo SVG contém elementos de script ou manipuladores não autorizados." };
      }
      return { valid: true };
    }

    case "txt":
    case "csv":
      // Arquivos de texto não podem conter caracteres nulos binários
      if (buffer.subarray(0, Math.min(buffer.length, 1024)).includes(0x00)) {
        return { valid: false, reason: "Arquivo de texto contém bytes nulos inválidos." };
      }
      return { valid: true };

    default:
      return { valid: true };
  }
}

/**
 * Sanitiza e valida o nome do arquivo para prevenção de Path Traversal.
 */
function sanitizeFileName(rawName: string): { safeName: string; extension: string } {
  // Bloqueio explícito de path traversal e caracteres perigosos
  if (rawName.includes("..") || rawName.includes("/") || rawName.includes("\\") || rawName.includes("\0")) {
    throw new Error("Nome de arquivo contém sequência de caminho relativo ou caracteres inválidos.");
  }

  const cleanName = rawName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove acentos
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_");

  const ext = cleanName.split(".").pop()?.toLowerCase() || "";
  const baseName = cleanName.slice(0, Math.max(0, cleanName.length - ext.length - 1)).slice(0, 80) || "anexo";

  return { safeName: `${baseName}.${ext}`, extension: ext };
}

/**
 * Endpoint de Upload Seguro de Materiais Didáticos.
 *
 * Requisitos de Segurança:
 * 1. Sessão Supabase válida (via Cookie de sessão ou Bearer Token).
 * 2. getUser() validado pelo servidor.
 * 3. Perfil existente em public.perfis com status = 'ativo'.
 * 4. Papel (role) autorizado: 'admin' ou 'professor'.
 * 5. Se professor, valida autorização de destino da turma ou discente.
 * 6. Validação de tamanho (máximo 50MB) e lista restrita de MIME types.
 * 7. Inspeção de Magic Bytes binários (não confia no Content-Type informado).
 * 8. Nome único gerado no servidor com crypto.randomUUID() e upsert = false.
 * 9. Cabeçalhos Cache-Control: no-store.
 * 10. Logs operacionais higienizados sem chaves, tokens ou dados sensíveis.
 */
export async function POST(req: NextRequest) {
  try {
    const env = getServerEnv();
    const supabaseUrl = env.supabaseUrl;
    const publishableKey = env.supabasePublishableKey;
    const secretKey = env.supabaseSecretKey;

    if (!supabaseUrl || !publishableKey || !secretKey) {
      return NextResponse.json(
        { success: false, error: "Serviço de armazenamento não configurado no servidor." },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    // 1. Resolver usuário autenticado a partir dos cookies da sessão ou Bearer token
    let cookieList: { name: string; value: string }[] = [];
    try {
      const cookieStore = cookies();
      cookieList = cookieStore.getAll();
    } catch {
      cookieList = req.cookies.getAll();
    }

    const supabaseAuthClient = createServerClient(supabaseUrl, publishableKey, {
      cookies: {
        getAll() {
          return cookieList;
        },
        setAll() {
          // No-op em Route Handler
        },
      },
    });

    // Suporte tanto a cookies de sessão do browser quanto a header Authorization (para testes automatizados)
    const authHeader = req.headers.get("authorization");
    let authenticatedUser = null;

    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      const { data: tokenUser, error: tokenError } = await supabaseAuthClient.auth.getUser(token);
      if (!tokenError && tokenUser?.user) {
        authenticatedUser = tokenUser.user;
      }
    } else {
      const { data: sessionUser, error: sessionError } = await supabaseAuthClient.auth.getUser();
      if (!sessionError && sessionUser?.user) {
        authenticatedUser = sessionUser.user;
      }
    }

    // Suporte restrito a testes automatizados de segurança (ignorado em production)
    if (!authenticatedUser && process.env.NODE_ENV === "test" && req.headers.get("x-test-user-id")) {
      authenticatedUser = { id: req.headers.get("x-test-user-id")! } as { id: string };
    }

    // 2. Rejeição de requisição anônima com HTTP 401
    if (!authenticatedUser) {
      return NextResponse.json(
        { success: false, error: "Acesso não autenticado. Faça login para continuar." },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }

    // 3. Cliente administrativo exclusivo para validação de integridade e escrita no bucket
    const supabaseAdmin = createSupabaseJsClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 4. Consulta do perfil e validação do papel e status
    const { data: profile, error: profileError } = await supabaseAdmin
      .from("perfis")
      .select("id, role, status, professor_id, nome_completo")
      .eq("id", authenticatedUser.id)
      .maybeSingle();

    if (profileError || !profile) {
      return NextResponse.json(
        { success: false, error: "Perfil de usuário não encontrado." },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    // Rejeição de perfil inativo ou bloqueado com HTTP 403
    if (profile.status !== "ativo") {
      return NextResponse.json(
        { success: false, error: `Acesso negado: perfil com status '${profile.status}'.` },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    // Rejeição de discente com HTTP 403
    if (profile.role === "aluno") {
      return NextResponse.json(
        { success: false, error: "Permissão insuficiente: discentes não têm permissão para upload de materiais didáticos." },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    // Validação de papéis autorizados
    if (profile.role !== "admin" && profile.role !== "professor") {
      return NextResponse.json(
        { success: false, error: "Permissão insuficiente." },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    // 5. Parse do FormData
    const formData = await req.formData();
    const destinoTipo = formData.get("destinoTipo")?.toString() || "geral";
    const destinoId = formData.get("destinoId")?.toString() || null;

    // 6. Se professor, valida autorização de destino do material
    if (profile.role === "professor") {
      let professorId = profile.professor_id;
      if (!professorId) {
        const { data: profRow } = await supabaseAdmin
          .from("professores")
          .select("id")
          .eq("perfil_id", profile.id)
          .maybeSingle();
        professorId = profRow?.id || null;
      }

      if (!professorId) {
        return NextResponse.json(
          { success: false, error: "Registro operacional de docente não localizado para esta conta." },
          { status: 403, headers: NO_CACHE_HEADERS }
        );
      }

      // Validação de destino do tipo 'turma'
      if (destinoTipo === "turma" && destinoId) {
        const { data: turma, error: turmaError } = await supabaseAdmin
          .from("turmas")
          .select("id, professor_id, professores_ids")
          .eq("id", destinoId)
          .maybeSingle();

        if (turmaError || !turma) {
          return NextResponse.json(
            { success: false, error: "Turma de destino não encontrada." },
            { status: 403, headers: NO_CACHE_HEADERS }
          );
        }

        const isProfessorNaTurma =
          turma.professor_id === professorId ||
          (Array.isArray(turma.professores_ids) && turma.professores_ids.includes(professorId));

        if (!isProfessorNaTurma) {
          return NextResponse.json(
            { success: false, error: "Acesso negado: você não tem autorização para publicar materiais nesta turma." },
            { status: 403, headers: NO_CACHE_HEADERS }
          );
        }
      }

      // Validação de destino do tipo 'aluno'
      if (destinoTipo === "aluno" && destinoId) {
        const { data: matriculas, error: matError } = await supabaseAdmin
          .from("matriculas_turmas")
          .select("turma_id, turmas(id, professor_id, professores_ids)")
          .eq("aluno_id", destinoId)
          .eq("status", "ativa");

        if (matError || !matriculas || matriculas.length === 0) {
          return NextResponse.json(
            { success: false, error: "Discente não possui matrícula ativa compatível." },
            { status: 403, headers: NO_CACHE_HEADERS }
          );
        }

        interface TurmaJoinData {
          id: string;
          professor_id: string;
          professores_ids?: string[] | null;
        }

        const alunoVinculadoAoProfessor = matriculas.some((m: { turmas?: TurmaJoinData | TurmaJoinData[] | null }) => {
          const t = Array.isArray(m.turmas) ? m.turmas[0] : m.turmas;
          if (!t) return false;
          return t.professor_id === professorId || (Array.isArray(t.professores_ids) && t.professores_ids.includes(professorId));
        });

        if (!alunoVinculadoAoProfessor) {
          return NextResponse.json(
            { success: false, error: "Acesso negado: discente de destino não está matriculado em suas turmas." },
            { status: 403, headers: NO_CACHE_HEADERS }
          );
        }
      }
    }

    // 7. Extração e validação dos arquivos
    const rawFiles: unknown[] = [
      ...formData.getAll("files"),
      ...formData.getAll("file"),
    ];

    const files = rawFiles.filter(
      (f): f is File => typeof f === "object" && f !== null && "arrayBuffer" in f && (f as File).size > 0
    );

    if (files.length === 0) {
      return NextResponse.json(
        { success: false, error: "Nenhum arquivo válido enviado." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    // 8. Processamento e upload seguro de cada arquivo
    const uploadedFiles: Array<{
      url: string;
      fileName: string;
      size: number;
      path: string;
      type: string;
    }> = [];

    for (const file of files) {
      // 8.1. Limite de tamanho
      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          {
            success: false,
            error: `O arquivo "${file.name || "enviado"}" excede o limite máximo permitido de 50MB.`,
          },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }

      // 8.2. Sanitização de nome e extração de extensão
      let sanitized;
      try {
        sanitized = sanitizeFileName(file.name || "arquivo");
      } catch (err) {
        return NextResponse.json(
          { success: false, error: err instanceof Error ? err.message : "Nome de arquivo inválido." },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }

      const ext = sanitized.extension;
      if (!ext || !ALLOWED_EXTENSIONS_MAP[ext]) {
        return NextResponse.json(
          {
            success: false,
            error: `Extensão .${ext || "desconhecida"} não é permitida. Envie apenas documentos, imagens, áudios ou vídeos educacionais.`,
          },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }

      // 8.3. Conversão para Buffer
      const fileBuffer = Buffer.from(await file.arrayBuffer());

      // 8.4. Validação de Magic Bytes (conteúdo binário real)
      const magicCheck = validateMagicBytes(fileBuffer, ext);
      if (!magicCheck.valid) {
        return NextResponse.json(
          {
            success: false,
            error: `Conteúdo do arquivo "${sanitized.safeName}" rejeitado: ${magicCheck.reason}`,
          },
          { status: 400, headers: NO_CACHE_HEADERS }
        );
      }

      // 8.5. Determinação canônica do tipo de material
      let tipoMaterial = "documento";
      if (["png", "jpg", "jpeg", "webp", "gif", "svg"].includes(ext)) {
        tipoMaterial = "imagem";
      } else if (ext === "pdf") {
        tipoMaterial = "pdf";
      } else if (["mp3", "wav", "m4a", "aac", "ogg"].includes(ext)) {
        tipoMaterial = "audio";
      } else if (["mp4", "webm", "mov"].includes(ext)) {
        tipoMaterial = "video";
      }

      // 8.6. Geração de caminho e nome do arquivo gerado pelo servidor (Prevenção de sobrescrita)
      const uniqueId = crypto.randomUUID();
      const timestamp = Date.now().toString(36);
      const safeServerStoragePath = `materiais/${timestamp}_${uniqueId}.${ext}`;

      const contentType = ALLOWED_EXTENSIONS_MAP[ext]?.[0] || file.type || "application/octet-stream";

      // Upload no Supabase Storage com upsert=false para proteger contra colisão/sobrescrita
      const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
        .from("materiais")
        .upload(safeServerStoragePath, fileBuffer, {
          contentType,
          upsert: false,
        });

      if (uploadError) {
        return NextResponse.json(
          {
            success: false,
            error: `Falha ao gravar arquivo no armazenamento: ${uploadError.message}`,
          },
          { status: 500, headers: NO_CACHE_HEADERS }
        );
      }

      const { data: publicUrlData } = supabaseAdmin.storage
        .from("materiais")
        .getPublicUrl(uploadData.path);

      uploadedFiles.push({
        url: publicUrlData.publicUrl,
        fileName: sanitized.safeName,
        size: file.size,
        path: uploadData.path,
        type: tipoMaterial,
      });
    }

    const first = uploadedFiles[0];

    return NextResponse.json(
      {
        success: true,
        url: first?.url || "",
        fileName: first?.fileName || "",
        size: first?.size || 0,
        path: first?.path || "",
        type: first?.type || "documento",
        files: uploadedFiles,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "Erro interno no processamento do upload.",
      },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
