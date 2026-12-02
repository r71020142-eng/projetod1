import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  enfileirarAniversariosEMarcos,
  enfileirarLembretesAulasProgramadas,
  reconciliarNovasAulasEMateriais,
} from "@/lib/whatsapp/automations";
import { timingSafeEqualStrings } from "@/lib/whatsapp/crypto";
import { processarFilaWhatsapp } from "@/lib/whatsapp/outbox";

export const dynamic = "force-dynamic";

function authorizeCron(request: NextRequest): { ok: boolean; status: number; error?: string } {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return { ok: false, status: 503, error: "CRON_SECRET não configurado no servidor." };
  }

  const authHeader = request.headers.get("authorization") || "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match) {
    return { ok: false, status: 401, error: "Não autorizado." };
  }

  if (!timingSafeEqualStrings(match[1].trim(), cronSecret)) {
    return { ok: false, status: 401, error: "Token de cron inválido." };
  }

  return { ok: true, status: 200 };
}

async function handleCron(request: NextRequest) {
  const auth = authorizeCron(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Banco administrativo indisponível." }, { status: 500 });
  }

  const now = new Date();
  const [lembretes, reconciliacao, celebracoes] = await Promise.all([
    enfileirarLembretesAulasProgramadas(supabase, { now }),
    reconciliarNovasAulasEMateriais(supabase, now),
    enfileirarAniversariosEMarcos(supabase, { now }),
  ]);

  const dispatchResult = await processarFilaWhatsapp({ supabase, now });

  return NextResponse.json(
    {
      ok: true,
      executedAt: now.toISOString(),
      enqueued: {
        ...lembretes,
        ...reconciliacao,
        ...celebracoes,
      },
      dispatch: dispatchResult,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
