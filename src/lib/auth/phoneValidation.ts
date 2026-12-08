/**
 * Utilitário de Validação e Formatação de Telefone no padrão internacional E.164.
 * Exemplo: +5511999999999
 */

export interface PaisDDI {
  nome: string;
  ddi: string;
  codigoIso: string;
  mascara: string;
}

export const PAISES_SUPORTADOS: PaisDDI[] = [
  { nome: "Brasil", ddi: "+55", codigoIso: "BR", mascara: "(##) #####-####" },
  { nome: "Estados Unidos / Canadá", ddi: "+1", codigoIso: "US", mascara: "(###) ###-####" },
  { nome: "Portugal", ddi: "+351", codigoIso: "PT", mascara: "### ### ###" },
  { nome: "Reino Unido", ddi: "+44", codigoIso: "GB", mascara: "#### ######" },
  { nome: "Espanha", ddi: "+34", codigoIso: "ES", mascara: "### ## ## ##" },
  { nome: "França", ddi: "+33", codigoIso: "FR", mascara: "# ## ## ## ##" },
  { nome: "Itália", ddi: "+39", codigoIso: "IT", mascara: "### #######" },
  { nome: "Alemanha", ddi: "+49", codigoIso: "DE", mascara: "#### ########" },
  { nome: "Japão", ddi: "+81", codigoIso: "JP", mascara: "## #### ####" },
  { nome: "China", ddi: "+86", codigoIso: "CN", mascara: "### #### ####" },
];

/**
 * Converte ddi + número local para o formato E.164 normalizado (+[1-9]\d{6,14})
 */
export function formatarParaE164(ddi: string, numeroLocal: string): { e164: string; valido: boolean; erro?: string } {
  const ddiDigitos = ddi.replace(/\D/g, "");
  const numDigitos = numeroLocal.replace(/\D/g, "");

  if (!ddiDigitos) {
    return { e164: "", valido: false, erro: "Código de país (DDI) inválido." };
  }

  if (!numDigitos || numDigitos.length < 8) {
    return { e164: "", valido: false, erro: "Número de telefone incompleto." };
  }

  // Validação específica para Brasil: DDD (2) + 8 ou 9 dígitos = 10 ou 11 dígitos
  if (ddiDigitos === "55") {
    if (numDigitos.length < 10 || numDigitos.length > 11) {
      return { e164: "", valido: false, erro: "Telefone brasileiro deve conter DDD + 8 ou 9 dígitos." };
    }
  }

  const e164 = `+${ddiDigitos}${numDigitos}`;
  const e164Regex = /^\+[1-9]\d{7,14}$/;

  if (!e164Regex.test(e164)) {
    return { e164: "", valido: false, erro: "Formato internacional E.164 inválido (máximo 15 dígitos)." };
  }

  return { e164, valido: true };
}

/**
 * Validação rigorosa dos requisitos de complexidade da senha.
 */
export function validarComplexidadeSenha(senha: string): { valida: boolean; erro?: string } {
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
