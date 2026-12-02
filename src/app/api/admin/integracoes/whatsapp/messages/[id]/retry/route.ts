import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/whatsapp/adminAuth";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  const adminCheck = await requireActiveAdmin();
  if (!adminCheck.ok) {
    return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
  }

  const msgId = context.params?.id;
  if (!msgId || !/^[0-9a-fA-F-]{36}$/.test(msgId)) {
    return NextResponse.json({ error: "Identificador de mensagem inválido." }, { status: 400 });
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Banco administrativo indisponível." }, { status: 500 });
  }

  const { data: msg } = await supabase
    .from("whatsapp_mensagens_fila")
    .select("id, estado, falha_permanente")
    .eq("id", msgId)
    .maybeSingle();

  if (!msg) {
    return NextResponse.json({ error: "Mensagem não encontrada na fila." }, { status: 404 });
  }

  if (msg.estado === "sent" || msg.estado === "processing") {
    return NextResponse.json(
      { error: "Apenas mensagens com falha ou canceladas podem ser reenfileiradas." },
      { status: 409 }
    );
  }

  const { error: upErr } = await supabase
    .from("whatsapp_mensagens_fila")
    .update({
      estado: "pending",
      tentativas: 0,
      falha_permanente: false,
      erro_sanitizado: null,
      proximo_retry_em: null,
      locked_at: null,
      agendado_para: new Date().toISOString(),
    })
    .eq("id", msgId);

  if (upErr) {
    return NextResponse.json({ error: "Erro ao reenfileirar mensagem." }, { status: 500 });
  }

  await supabase.from("auditoria_logs").insert({
    ator_id: adminCheck.userId,
    ator_role: adminCheck.role,
    acao: "RETRY_WHATSAPP_MESSAGE",
    entidade: "whatsapp_mensagens_fila",
    identificador_entidade: msgId,
  });

  return NextResponse.json({ success: true });
}
