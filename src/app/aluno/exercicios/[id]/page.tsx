import { redirect } from "next/navigation";

export default function AlunoExercicioDetalheRedirectPage({
  params,
}: {
  params: { id: string };
}) {
  redirect(`/aluno/atividades/${params.id}`);
}
