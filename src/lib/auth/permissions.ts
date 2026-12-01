/**
 * Matriz de Permissões e Regras de Controle de Acesso (RBAC) da Juno Academy.
 * Baseado estritamente em MATRIZ_DE_PERMISSOES.md.
 */

export type UserRole = "admin" | "professor" | "aluno";
export type ProfileStatus = "ativo" | "inativo" | "bloqueado";

export const PROFESSOR_PERMITTED_ROUTES: string[] = [
  "/professor",
  "/professor/agenda",
  "/professor/turmas",
  "/professor/alunos",
  "/professor/materiais",
  "/professor/atividades",
  "/professor/avaliacoes",
  "/professor/self-presentation",
  "/professor/perfil",
];

export const PROFESSOR_FORBIDDEN_ROUTES: string[] = [
  "/admin",
  "/aluno",
];

/**
 * Sanitiza o parâmetro `next` para garantir que seja um caminho interno seguro.
 * Previne ataques de Open Redirect para domínios maliciosos.
 */
export function sanitizeNextPath(next: string | null | undefined): string {
  if (!next) return "";
  const trimmed = next.trim();
  // Deve iniciar com '/' e não com '//' (protocol-relative URL) e não conter ':' ou '\'
  if (
    trimmed.startsWith("/") &&
    !trimmed.startsWith("//") &&
    !trimmed.includes(":") &&
    !trimmed.includes("\\")
  ) {
    return trimmed;
  }
  return "";
}

/**
 * Retorna o destino padrão no login para cada papel.
 */
export function getDefaultDashboardForRole(role: UserRole): string {
  switch (role) {
    case "aluno":
      return "/aluno";
    case "professor":
      return "/professor";
    case "admin":
      return "/admin";
    default:
      return "/login";
  }
}

/**
 * Avalia se o caminho requisitado é permitido para o papel do usuário autenticado.
 * Usuários mestres (isMaster = true) possuem acesso livre entre /admin, /professor e /aluno.
 */
export function isRouteAllowedForRole(
  pathname: string,
  role: UserRole,
  isMaster = false
): boolean {
  if (isMaster) {
    return (
      pathname === "/admin" ||
      pathname.startsWith("/admin/") ||
      pathname === "/professor" ||
      pathname.startsWith("/professor/") ||
      pathname === "/aluno" ||
      pathname.startsWith("/aluno/")
    );
  }

  if (role === "admin") {
    // Administrador acessa todas as rotas administrativas
    if (pathname.startsWith("/admin")) {
      return true;
    }
    // Administrador não deve acessar rotas exclusivas de professor ou aluno
    if (pathname.startsWith("/aluno") || pathname.startsWith("/professor")) {
      return false;
    }
    return false;
  }

  if (role === "professor") {
    // Professor nunca acessa o portal discente nem administrativo
    if (pathname.startsWith("/aluno") || pathname.startsWith("/admin")) {
      return false;
    }

    // Portal do Professor
    return (
      pathname === "/professor" ||
      pathname.startsWith("/professor/") ||
      PROFESSOR_PERMITTED_ROUTES.some(
        (allowed) => pathname === allowed || pathname.startsWith(allowed + "/")
      )
    );
  }

  if (role === "aluno") {
    // Aluno nunca acessa rotas administrativas nem portal do professor
    if (pathname.startsWith("/admin") || pathname.startsWith("/professor")) {
      return false;
    }
    return pathname === "/aluno" || pathname.startsWith("/aluno/");
  }

  return false;
}
