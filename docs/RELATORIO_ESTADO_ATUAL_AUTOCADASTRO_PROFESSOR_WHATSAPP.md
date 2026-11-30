# RELATÓRIO DE ESTADO ATUAL — AUTOCADASTRO, PROFESSOR, ALUNO E WHATSAPP
**Projeto:** DEMOSTRATIVO MTD (Juno Academy — Método Paulo)  
**Data da Auditoria:** 29 de Novembro de 2026  
**Responsável Técnico:** Engenheiro de Software Sênior & Arquiteto de Sistemas  
**Status do Trabalho:** Inspeção Técnica Não-Destrutiva Concluída  

---

## 1. ESTADO DO GIT E DEPLOY

### 1.1 Identificação do Repositório e Branches
* **Repositório Remoto:** `https://github.com/r71020142-eng/projetod1.git`
* **Branch Atual:** `main`
* **Commit Atual Local:** `382e712d99214bb54848d7950c05763943da0c03`
* **Commit Atual Remoto (`origin/main`):** `382e712d99214bb54848d7950c05763943da0c03` (Sincronizado)
* **Status do Diretório de Trabalho (`git status`):** Limpo (`nothing to commit, working tree clean`)
* **Arquivos Não Commitados:** Nenhum.
* **Commits Recentes:**
  1. `382e712` — *feat(materiais): suporte a multiplos anexos, selecao multipla, copiar e colar imagens do clipboard e visualizacao em galeria*
  2. `136d4ff` — *hotfix(exercicios): unifica geracao de conteudo com timeout estendido, fallback automatico para gpt-4o-mini e logs resilientes*
  3. `11b427b` — *feat(exercicios): integracao do gerador inteligente de exercicios com ia e tts elevenlabs em producao*
  4. `9a1ffbc` — *feat(exercicios): publicacao em producao do modulo de exercicios interativos integrado ao supabase real*

### 1.2 Ambientes Vercel e Deployments
* **Projeto Vercel:** `r71020142-6352s-projects/demonstrativo-mtd`
* **Ambiente de Produção (Production URL):** `https://demonstrativo-mtd-r71020142-6352s-projects.vercel.app`
* **Último Deployment Ativo em Produção:** `https://demonstrativo-g71cvhv34-r71020142-6352s-projects.vercel.app` (Status: ● Ready)
* **Deployments de Preview:** Deployments originados da branch `etapa-10-backend` (ex: `https://demonstrativo-mtd-git-etapa-10-backend-r71020142-6352s-projects.vercel.app`).

### 1.3 Variáveis de Ambiente Configuradas na Vercel
> *Conforme diretriz estrita de segurança, nenhum valor de chave, senha ou token é exposto neste documento.*

| Nome da Variável | Ambientes Configurados | Escopo / Branch |
| :--- | :--- | :--- |
| `ELEVENLABS_API_KEY` | Production | All branches |
| `OPENAI_API_KEY` | Production | All branches |
| `SUPABASE_SECRET_KEY` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_SUPABASE_URL` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_APP_URL` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_DEFAULT_TIMEZONE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_DEMO_MODE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_GAMIFICATION_DATA_SOURCE` | Production, Preview, Development | All branches |
| `GAMIFICATION_DATA_SOURCE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_COMMUNITY_DATA_SOURCE` | Production, Preview, Development | All branches |
| `COMMUNITY_DATA_SOURCE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_ACADEMIC_SELF_PRESENTATION_DATA_SOURCE` | Production, Preview, Development | All branches |
| `ACADEMIC_SELF_PRESENTATION_DATA_SOURCE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_ACADEMIC_FLASHCARDS_DATA_SOURCE` | Production, Preview, Development | All branches |
| `ACADEMIC_FLASHCARDS_DATA_SOURCE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_ACADEMIC_EVALUATIONS_DATA_SOURCE` | Production, Preview, Development | All branches |
| `ACADEMIC_EVALUATIONS_DATA_SOURCE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_ACADEMIC_CONTENT_DATA_SOURCE` | Production, Preview, Development | All branches |
| `ACADEMIC_CONTENT_DATA_SOURCE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_ACADEMIC_AGENDA_DATA_SOURCE` | Production, Preview, Development | All branches |
| `ACADEMIC_AGENDA_DATA_SOURCE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_ACADEMIC_CORE_DATA_SOURCE` | Production, Preview, Development | All branches |
| `ACADEMIC_CORE_DATA_SOURCE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_CORE_USERS_DATA_SOURCE` | Production, Preview, Development | All branches |
| `CORE_USERS_DATA_SOURCE` | Production, Preview, Development | All branches |
| `NEXT_PUBLIC_DATA_SOURCE` | Production, Preview, Development | All branches |
| `DATA_SOURCE` | Production, Preview, Development | All branches |
| `AUTH_MODE` | Production, Preview, Development | All branches |
| `APP_MODE` | Production, Preview, Development | All branches |

### 1.4 Fonte de Dados Ativa por Módulo
Em Produção, todas as variáveis de data source estão definidas como `supabase`.
* **Usuários e Perfis:** `supabase`
* **Turmas e Matrículas:** `supabase`
* **Agenda e Aulas Síncronas:** `supabase`
* **Materiais Didáticos:** `supabase`
* **Avaliações e Rubricas:** `supabase`
* **Exercícios Interativos:** `supabase`
* **Flashcards SRS:** `supabase`
* **Self-Presentation:** `supabase`
* **Comunidade e Espaços:** `supabase`
* **Gamificação e Placas:** `supabase`

### 1.5 Sincronismo de Migrações: Local vs. Supabase Remoto
* **Instância Remota:** Supabase ID `oaissugnjvrobhdrnain` (us-east-1, PostgreSQL 17).
* **Versão rastreada em `supabase_migrations.schema_migrations`:** Interrompida em `20261023000022`.
* **Migrações locais executadas via SQL direto sem registro na tabela de versionamento:**
  - `20261115000023_multiplos_professores_turmas.sql`
  - `20261115000024_exclusao_administrativa_entidades.sql`
  - `20261115000025_permitir_alterar_modalidade_turma.sql`
  - `20261115000026_liberar_exclusao_agenda_admin.sql`
  - `20261115000027_permitir_multiplas_turmas_mesmo_horario.sql`
  - `20261115000028_background_aluno_professores.sql`
  - `20261115000029_avaliacoes_aulas_professores.sql`
  - `20261119000030_exercicios_interativos.sql`
  - `20261120000031_exercicios_ia_audio.sql`
  - `20261120000032_materiais_multiplos_anexos.sql`
* **Divergência Crítica de Gestão:** Os esquemas existem no banco remoto porque foram aplicados manualmente ou por scripts, mas a tabela `schema_migrations` do Supabase CLI acusa 10 migrações pendentes. Se um desenvolvedor rodar `supabase db push`, ocorrerão conflitos de tabelas/colunas já existentes.

---

## 2. AUTENTICAÇÃO E CRIAÇÃO DE CONTAS

### 2.1 Fluxo de Login
1. **Página:** `src/app/login/page.tsx`
2. **Execução:** O formulário envia credenciais para `loginAction` (`src/app/login/actions.ts`), que chama `supabase.auth.signInWithPassword({ email, password })`.
3. **Persistência de Sessão:** `@supabase/ssr` armazena os tokens JWT em cookies HTTP-Only encriptados (`sb-*-auth-token`).
4. **Resolução de Papel e Redirecionamento:**
   - O middleware (`src/lib/supabase/middleware.ts`) intercepta as requisições subsequentes, valida `supabase.auth.getUser()`, consulta `public.perfis` e extrai `status` e `role`.
   - Se `status !== 'ativo'`, redireciona para `/acesso-negado?motivo=<status>`.
   - Se autenticado com sucesso:
     - `admin` -> `/admin`
     - `professor` -> `/admin/agenda` (dashboard padrão docente)
     - `aluno` -> `/aluno`

### 2.2 Fluxo de Logout
1. **Endpoint:** `GET/POST /api/auth/logout/route.ts` ou ação direta no Header.
2. **Execução:** Chama `supabase.auth.signOut()`, invalida os cookies da sessão e redireciona o navegador para `/login`.

### 2.3 Recuperação e Redefinição de Senha
1. **Solicitação:** `/esqueci-senha` -> `requestPasswordResetAction` dispara `supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/redefinir-senha` })`.
2. **Callback PKCE:** `/auth/callback/route.ts` troca o parâmetro `code` por uma sessão válida nos cookies via `exchangeCodeForSession(code)` e redireciona para `/redefinir-senha`.
3. **Redefinição:** `/redefinir-senha` -> `resetPasswordAction` executa `supabase.auth.updateUser({ password })`.
4. **Ativação Pós-Senha:** Se o usuário pertencer a um convite pendente, a trigger/RPC `ativar_acesso_pos_senha(user.id)` é acionada, alterando o status em `acessos_usuarios` e `perfis` para `'ativo'`.

### 2.4 Criação de Usuários pelo Administrador

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Administrador
    participant Modal as Modal Admin (Frontend)
    participant API as /api/admin/alunos ou /professores
    participant Auth as Supabase Auth (auth.users)
    participant Trigger as Trigger on_auth_user_created
    participant DB as public.perfis & public.alunos

    Admin->>Modal: Preenche Nome, E-mail, Telefone e Senha
    Modal->>API: POST com Payload JSON (HTTPS)
    API->>Auth: admin.auth.admin.createUser(email, password, email_confirm=true)
    Auth->>Trigger: INSERT em auth.users dispara handle_new_user()
    Trigger->>DB: Cria public.perfis (role='aluno', status='ativo')
    API->>DB: Cria public.alunos ou public.professores
    alt Se Professor
        API->>DB: UPDATE public.perfis SET role='professor'
    end
    API-->>Modal: 201 Created com IDs operacionais
```

* **Criação de Aluno:**
  - O administrador acessa `/admin/alunos` e abre o modal.
  - O administrador define o e-mail e **digita a senha inicial manualmente** no formulário.
  - A API `/api/admin/alunos` invoca `adminClient.auth.admin.createUser({ email, password, email_confirm: true })`.
  - A trigger cria `perfis` com `status='ativo'`, e a API insere a linha em `public.alunos`.
  - **Como a senha chega ao aluno:** Atualmente, a senha **NÃO é enviada automaticamente**. O administrador precisa informá-la manualmente (por WhatsApp ou e-mail externo).

* **Criação de Professor:**
  - Rota: `/admin/professores` -> `POST /api/admin/professores`.
  - O administrador define nome, e-mail e senha inicial.
  - A API cria a conta via `adminClient.auth.admin.createUser`, vincula em `public.professores` e promove o perfil para `role = 'professor'`.

* **Fluxo Alternativo por Convite:**
  - Rota: `POST /api/admin/acessos/convites`.
  - Utiliza `adminClient.auth.admin.inviteUserByEmail`, gerando token de convite por e-mail oficial do Supabase. O usuário define sua própria senha na chegada.

### 2.5 Autocadastro Público (Self-Signup) e Proteção contra Abusos
* **Interface Web:** **Não existe** tela ou botão de autocadastro discente na aplicação (não há rota `/cadastro` ou `/signup`).
* **Vulnerabilidade de Autocadastro na API do Supabase:** 
  - A trigger `public.handle_new_user()` foi configurada de modo que: se um e-mail não existir previamente na tabela `acessos_usuarios`, ela cria o perfil com `role = 'aluno'` e `status = 'ativo'`.
  - Se a configuração nativa do Supabase Auth estiver com `Enable Signups` ativado no projeto, qualquer pessoa com a chave pública anônima (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) pode fazer um `POST /auth/v1/signup` e obter acesso como discente ativo sem autorização da secretaria!
* **CAPTCHA / Rate Limit:** Não há Cloudflare Turnstile, hCaptcha ou reCAPTCHA configurado na aplicação.

---

## 3. PERFIS E ESTRUTURA DE ACESSO

### 3.1 Modelagem das Tabelas de Identidade e Acesso
O ecossistema divide identidade, autorização e entidades operacionais:

1. **`auth.users`:** Tabela interna do Supabase Auth (e-mail, hash bcrypt da senha, confirmação).
2. **`public.perfis`:** Dados de perfil acoplados a `auth.users.id` via chave primária `id UUID REFERENCES auth.users(id) ON DELETE CASCADE`.
   - Colunas: `id`, `email`, `nome_completo`, `role`, `status`, `avatar_url`, `telefone`, `aluno_id`, `professor_id`, `created_at`, `updated_at`.
3. **`public.alunos`:** Entidade operacional acadêmica discente (`id UUID PRIMARY KEY`, `perfil_id UUID REFERENCES public.perfis(id)`, `matricula`, `nivel`, etc.).
4. **`public.professores`:** Entidade operacional docente (`id UUID PRIMARY KEY`, `perfil_id UUID REFERENCES public.perfis(id)`, `bio`, `especialidades`, etc.).
5. **`public.acessos_usuarios`:** Tabela de convites e gestão administrativa de onboarding pré-registro.

### 3.2 Enums do Banco de Dados
* **`user_role`:** `'admin'`, `'professor'`, `'aluno'`.
* **`profile_status`:** `'ativo'`, `'inativo'`, `'bloqueado'` *(Nota: não existem os estados `pendente` ou `aguardando_aprovacao` no enum `profile_status`)*.
* **`status_acesso_usuario`:** `'sem_acesso'`, `'processando'`, `'convite_pendente'`, `'ativo'`, `'bloqueado'`, `'erro'`.
* **`tipo_acesso_usuario`:** `'aluno'`, `'professor'`.

### 3.3 Triggers e Funções Críticas
* **`public.handle_new_user()`:** Trigger disparada no `INSERT` de `auth.users`. Resolve o nome a partir de metadados, força `role = 'aluno'`, verifica se há convite pendente em `acessos_usuarios` (se houver, seta `status = 'inativo'`, senão `status = 'ativo'`).
* **`public.is_admin()`:** Função `SECURITY DEFINER` que avalia se `public.get_auth_role() = 'admin'`.
* **`public.get_current_professor_id()`:** Retorna o `id` da tabela `public.professores` onde `perfil_id = auth.uid()`.
* **`public.get_current_aluno_id()`:** Retorna o `id` da tabela `public.alunos` onde `perfil_id = auth.uid()`.

---

## 4. PAINEL DO PROFESSOR

### 4.1 Estrutura de Rotas e Navegação Compartilhada
A Juno Academy **não possui** um prefixo de rota exclusivo `/professor/*`. Os professores compartilham o diretório `/admin/*`. A diferenciação de acesso e interface ocorre através de:
- **Middleware:** `src/lib/supabase/middleware.ts` valida `isRouteAllowedForRole(pathname, role)`.
- **Sidebar:** `src/components/layout/AdminSidebar.tsx` oculta menus administrativos com base em `userRole`.

### 4.2 Matriz de Rotas do Professor: Permitidas vs. Proibidas

| Rota | Acesso do Professor | Comportamento Atual no Código |
| :--- | :--- | :--- |
| `/admin` | ❌ **PROIBIDO** | Redireciona via middleware para destino permitido (`/admin/agenda`). |
| `/admin/professores` | ❌ **PROIBIDO** | Bloqueado pelo middleware (`PROFESSOR_FORBIDDEN_ROUTES`). |
| `/admin/configuracoes` | ❌ **PROIBIDO** | Bloqueado pelo middleware (`PROFESSOR_FORBIDDEN_ROUTES`). |
| `/admin/conquistas` | ❌ **PROIBIDO** | Bloqueado pelo middleware (`PROFESSOR_FORBIDDEN_ROUTES`). |
| `/admin/agenda` | ✅ **PERMITIDO** | **Isolado:** Detecta `isProfessor`, trava o filtro no `professorId` do docente. Exclui aulas de terceiros da visualização padrão. |
| `/admin/turmas` | ✅ **PERMITIDO** | **Visual Parcial:** Lê identidade, mas exibe lista e ações sem travar estritamente a listagem completa no frontend. |
| `/admin/alunos` | ✅ **PERMITIDO** | ⚠️ **FALHA CRÍTICA DE ISOLAMENTO / RLS:** A página `/admin/alunos/page.tsx` não utiliza `useAdminIdentity()`. A query consulta `public.alunos`, mas a política RLS `alunos_select_policy` só permite `is_admin()` ou `perfil_id = auth.uid()`. **Resultado: o professor vê uma lista vazia ou erro.** Não há política para o professor ver apenas alunos de suas turmas. |
| `/admin/materiais` | ✅ **PERMITIDO** | O professor pode criar materiais atribuídos a si mesmo via modal, mas a listagem geral mostra materiais de outros autores. |
| `/admin/avaliacoes` | ✅ **PERMITIDO** | ⚠️ **MOCK / SIMULAÇÃO DETECTADA:** A página `/admin/avaliacoes/page.tsx` usa `const professorAtivo = professores[0]`, assumindo o primeiro professor retornado pela query em vez do professor logado. |
| `/admin/exercicios` | ✅ **PERMITIDO** | Funcional com Supabase real. Criação e edição de exercícios e visualização de tentativas. |
| `/admin/self-presentation` | ✅ **PERMITIDO** | ⚠️ **MOCK / HARDCODED:** Utiliza `const [professorAtivoId, setProfessorAtivoId] = useState("prof-001")`, simulando a identidade do avaliador. |
| `/admin/flashcards` | ✅ **PERMITIDO** | Gestão de baralhos e cartões compartilhados. |
| `/admin/comunidade` | ✅ **PERMITIDO** | Moderação e publicação em canais da comunidade. |

---

## 5. PORTAL DO ALUNO E ACESSIBILIDADE (WCAG 2.2 AA)

### 5.1 Catálogo de Rotas do Portal Discente
O portal do aluno está estruturado sob `/aluno/*` com 12 rotas principais:
1. `/aluno` — Dashboard principal discente (próximas aulas, metas, atalhos, frequência).
2. `/aluno/aulas` — Histórico de aulas síncronas, status de presença e links de chamada.
3. `/aluno/atividades` — Hub de atividades práticas e materiais pedagógicos.
4. `/aluno/exercicios` e `/aluno/exercicios/[id]` — Módulo interativo de exercícios (múltipla escolha, leitura com áudio sincronizado).
5. `/aluno/materiais` e `/aluno/materiais/[id]` — Visualização de apostilas, mídias e arquivos didáticos.
6. `/aluno/avaliacoes` e `/aluno/avaliacoes/[id]` — Avaliações práticas com rubricas de pronúncia e fluência.
7. `/aluno/flashcards`, `[id]` e `[id]/estudar` — Sistema SRS de repetição espaçada com cronômetro.
8. `/aluno/self-presentation` e `[id]` — Envio e acompanhamento de pitches orais em vídeo/áudio.
9. `/aluno/comunidade` e `[id]` — Publicações e interações entre alunos da turma.
10. `/aluno/conquistas` e `[id]` — Badges, horas de aula, streaks e solicitação de placas físicas.
11. `/aluno/jornada` — Visão macro da esteira pedagógica do Método Paulo (A1 até C2).
12. `/aluno/perfil` — Dados cadastrais, troca de idioma da plataforma e segurança.

### 5.2 Diagnóstico de Acessibilidade (WCAG 2.2 AA)

```
[AUDITORIA WCAG 2.2 AA - PORTAL DO ALUNO]
--------------------------------------------------------------------------------
Critério WCAG               Status         Diagnóstico no Código Atual
--------------------------------------------------------------------------------
1.4.3 Contraste Mínimo      ⚠️ PARCIAL     Uso frequente de `text-slate-400` em textos
                                           secundários sobre fundo branco/slate-50
                                           (taxa medida de ~2.4:1, abaixo dos 4.5:1 exigidos).
2.4.1 Ignorar Blocos        ❌ FALHA       Não existe link "Pular para o conteúdo principal"
(Skip to Content)                          em `AlunoLayoutClient.tsx` ou `AdminLayoutClient.tsx`.
1.3.1 Informações e Relações ⚠️ PARCIAL    Formulários com labels visíveis, mas alguns
                                           campos de pesquisa e modais usam apenas placeholder
                                           ou carecem de `aria-describedby` para erros.
4.1.2 Nome, Papel, Valor    ⚠️ PARCIAL     Botões de fechar modal (X) e botões de paginação
                                           em avaliações/conquistas possuem ícones Lucide
                                           sem `aria-label` explícito.
1.2.2 Legendas (Áudio)      ⚠️ PARCIAL     O player de áudio em `/aluno/exercicios/[id]`
                                           possui o texto transcrito na tela, mas não possui
                                           sincronismo WebVTT / Closed Captions no elemento `<audio>`.
2.1.1 Acessível por Teclado ✅ APROVADO    Navegação por tabulação funciona na sidebar, cards,
                                           modais com Focus Trap e botões do SRS (teclas 1, 2, 3, 4).
1.4.10 Redistribuição       ✅ APROVADO    Totalmente responsivo em 320px até 4K, drawer mobile
                                           com fechamento em backdrop e escape.
--------------------------------------------------------------------------------
```

---

## 6. WHATSAPP E INTEGRAÇÕES DE MENSAGERIA

### 6.1 Auditoria do Código-Fonte e Dependências
Uma varredura exaustiva por palavras-chave (`whatsapp`, `twilio`, `evolution`, `z-api`, `zapi`, `zenvia`, `meta`, `outbox`, `webhook`) confirmou que:
* **NÃO EXISTE nenhuma biblioteca de WhatsApp instalada no projeto.**
* **NÃO EXISTE nenhum provedor configurado (Twilio, Meta Cloud API, Evolution API, Z-API, Zenvia, etc.).**
* **NÃO EXISTE nenhum Webhook de mensageria em `src/app/api/`.**
* **Onde a palavra "WhatsApp" aparece atualmente:**
  1. No rótulo de campos de formulário: `Telefone / WhatsApp` (apenas input de texto).
  2. No arquivo `src/components/pwa/PwaInstallPrompt.tsx` para detectar se o usuário está no navegador embutido do WhatsApp ou Instagram.
  3. No dicionário de internacionalização `src/lib/i18n/translations.ts` (`phoneWhatsapp: "Telefone / WhatsApp"`).
  4. Em um comentário de placeholder de simulação em `GerenciarPlacaModal.tsx`.

### 6.2 Dispositivos e Celulares no Banco de Dados
A tabela `public.perfis` possui uma coluna `telefone TEXT NULL`. A coluna não possui formatação padronizada em código (ex: E.164 `+5511999999999`), aceitando valores em texto livre digitados pelo usuário ou administrador.

---

## 7. MATRIZ DE VIABILIDADE DE NOTIFICAÇÕES AUTOMÁTICAS

Mapeamento dos 14 principais eventos acadêmicos e operacionais da Juno Academy para envio via WhatsApp e canais complementares:

| # | Evento Acadêmico / Operacional | Gatilho Técnico no Sistema | Destinatário | Canal Atual | Canal Proposto (WhatsApp) | Complexidade Técnica | Dependências Prévias |
| :- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **01** | Aluno Convidado / Novo Acesso | `POST /api/admin/alunos` ou Convite | Aluno | Nenhum (Admin avisa manual) | Template WhatsApp com Link de Primeiro Acesso | Baixa | Padronização E.164 do telefone; API WhatsApp |
| **02** | Boas-vindas pós-primeiro acesso | Trigger em `ativar_acesso_pos_senha` | Aluno | In-App (Dashboard) | Mensagem de Boas-vindas + Vídeo do Método | Média | Webhook Supabase / Queue assíncrona |
| **03** | Aula síncrona agendada | `INSERT INTO public.aulas` | Aluno e Professor | In-App (Agenda) | Alerta com Data, Horário e Link Google Meet | Média | Outbox / Trigger na tabela `aulas` |
| **04** | Lembrete de aula (24 horas antes) | Job agendado (T - 24h) | Aluno | Nenhum | Template de lembrete com confirmação | Alta | Cron Job / Fila agendada (ex: Upstash QStash) |
| **05** | Lembrete de aula (1 hora antes) | Job agendado (T - 1h) | Aluno e Professor | Nenhum | Alerta de entrada na sala virtual | Alta | Cron Job de alta precisão (a cada 10-15 min) |
| **06** | Aula cancelada ou reagendada | `UPDATE public.aulas status='cancelada'` | Aluno | In-App (Agenda) | Notificação urgente de reagendamento | Média | Trigger de atualização em `aulas` |
| **07** | Falta registrada em aula | `INSERT INTO presencas_aulas presente=false` | Aluno | Nenhum | Alerta motivacional + link de reposição | Média | Trigger na chamada da aula |
| **08** | Novo material didático publicado | `INSERT INTO public.materiais` | Aluno(s) da Turma | In-App (Notificações) | Notificação com link direto do material | Média | Resolução dos telefones da turma vinculada |
| **09** | Nova atividade / exercício publicado | `INSERT INTO public.exercicios_interativos` | Alunos ativos | In-App | Notificação de novo desafio disponível | Média | Segmentação de alunos por nível CEFR |
| **10** | Feedback de avaliação emitido | `UPDATE public.avaliacoes status='concluida'` | Aluno | In-App (Avaliações) | Resumo da rubrica e nota alcançada | Média | Trigger na conclusão da correção docente |
| **11** | Lembrete de revisão SRS do dia | Job diário matinal (08:00) | Alunos com cards vencidos | In-App (Badge) | "Você tem X flashcards para revisar hoje!" | Alta | Cron Job diário + query no algoritmo SRS |
| **12** | Marco de streak / Gamificação | `INSERT INTO conquistas_concedidas` | Aluno | In-App (Modal/Confetti) | Parabéns + incentivo à sequência | Baixa | Trigger de gamificação |
| **13** | Solicitação de placa física | `INSERT INTO solicitacoes_placas` | Secretaria / Admin | In-App (Admin) | Alerta no WhatsApp da coordenação | Baixa | Roteamento para telefone institucional |
| **14** | Recuperação de senha solicitada | Chamada em `resetPasswordForEmail` | Usuário | E-mail Supabase | Link de redefinição via WhatsApp | Alta | Requer fluxo customizado de token OTP |

---

## 8. BACKGROUND JOBS E PROCESSAMENTO ASSÍNCRONO

### 8.1 Diagnóstico da Infraestrutura Atual
* **`vercel.json`:** **Inexistente.** Não há nenhum Cron Job configurado na Vercel (`crons: []`).
* **Supabase `pg_cron` / `pg_net`:** Não habilitados nem utilizados nas migrações.
* **Mecanismo de Fila / Worker:** Não há Redis, BullMQ, Celery, Inngest, Upstash ou Trigger.dev no projeto.
* **Tabela Outbox no Banco:** Não existe tabela para desacoplamento de envio de mensagens.

### 8.2 Arquitetura Recomendada para Processamento Assíncrono

```mermaid
flowchart TD
    subgraph Frontend_e_API[Next.js App Router]
        AdminApp[Admin / Professor Action] -->|Dispara Ação| RouteHandler[Next.js Route Handler]
    end

    subgraph Database[Supabase PostgreSQL]
        RouteHandler -->|1. Escreve Evento| OutboxTable[(public.mensagens_outbox)]
        CronTrigger[pg_cron ou Vercel Cron] -->|2. Polling de Mensagens Pendentes| WorkerRoute[/api/cron/processar-mensagens/]
    end

    subgraph Messaging[Serviço de Mensageria]
        WorkerRoute -->|3. Dispara Mensagem| ProviderAPI[Meta Cloud API / Z-API / Evolution]
        ProviderAPI -->|4. Entrega no Smartphone| WhatsAppApp((WhatsApp do Aluno/Professor))
        ProviderAPI -.->|Webhook de Status de Entrega| WebhookRoute[/api/webhooks/whatsapp/]
        WebhookRoute -.->|5. Atualiza Status 'entregue'| OutboxTable
    end
```

---

## 9. SEGURANÇA E DIVERGÊNCIAS NO BANCO REMOTO

### 9.1 As 10 Views e o Risco de `SECURITY DEFINER` Implícito
Em PostgreSQL, toda `VIEW` executa por padrão com as permissões do seu proprietário (`view owner`), a menos que seja explicitamente declarada com `WITH (security_invoker = true)`.
Todas as 10 views públicas do sistema foram criadas sem essa cláusula:
1. `public.vw_aluno_aulas`
2. `public.vw_aluno_presencas`
3. `public.vw_aluno_materiais`
4. `public.vw_aluno_atividades`
5. `public.materiais_didaticos`
6. `public.atividades_praticas`
7. `public.vw_aluno_avaliacoes`
8. `public.vw_aluno_baralhos`
9. `public.vw_aluno_self_presentations`
10. `public.vw_aluno_exercicios` *(possui `security_barrier = true`, mas omitiu `security_invoker = true`)*.

**Impacto de Segurança:** Se um usuário consultar a view diretamente via PostgREST/Supabase client, as políticas de RLS das tabelas subjacentes podem ser contornadas, dependendo exclusivamente dos filtros internos da view.

### 9.2 Funções com `SECURITY DEFINER` e Ausência de `search_path`
* Foram identificadas **87 funções** `SECURITY DEFINER` nas migrações.
* As migrações mais recentes criaram funções como `check_turma_integridade`, `professor_has_matricula`, `excluir_turma_admin`, `excluir_aula_admin`, `excluir_aluno_admin` e `excluir_professor_admin` **sem fixar `SET search_path = public, auth`** e **sem revogar permissões de execução de `PUBLIC` e `anon`**.
* **Risco:** Vetor conhecido de elevação de privilégios via sequestro de caminho de busca (search_path injection) alertado pelo Supabase Security Linter.

### 9.3 Rota de Upload de Arquivos Desprotegida
* Rota: `src/app/api/materiais/upload/route.ts`
* A rota utiliza internamente a chave mestre administrativa `SUPABASE_SECRET_KEY` para gravar no bucket `materiais`.
* **Vulnerabilidade:** A rota **não valida a sessão do usuário** (`supabase.auth.getUser()`) nem confere se o solicitante possui o papel de `admin` ou `professor`. Qualquer requisição HTTP `POST` com um `FormData` pode realizar upload de arquivos de até 50MB no bucket do projeto.

---

## 10. VARREDURA DE SEGREDOS E CREDENCIAIS

### 10.1 Arquivos `.env` e `.gitignore`
* `.gitignore` está configurado adequadamente para ignorar `.env*.local`, `*.secret` e caches.
* Nenhum arquivo `.env` local com segredos está comitado diretamente na raiz.

### 10.2 🚨 INCIDENTE DE SEGURANÇA: Token Privilegiado no Repositório
* **Arquivo:** `scripts/test-materiais-multiplos-anexos.mjs`
* **Status no Git:** Comitado no commit `382e712` e enviado para o GitHub.
* **Conteúdo Detectado:** O script contém uma chave JWT `service_role` completa codificada em texto claro no corpo do arquivo de teste.
* **Risco Severo:** O token `service_role` tem permissão total de superusuário no banco Supabase, bypassando completamente todas as regras de RLS e autenticação.
* **Ação Obrigatória:**
  1. Revogar e rotacionar imediatamente a `service_role key` no painel do Supabase.
  2. Remover a chave do script e sanitizar o histórico do Git (ou substituir a leitura por variável de ambiente).

---

## 11. SUÍTE DE TESTES E VALIDAÇÃO NÃO DESTRUTIVA

Todas as validações técnicas exigidas foram executadas no ambiente e concluíram com sucesso absoluto:

| Ferramenta / Teste | Comando Executado | Resultado | Detalhes |
| :--- | :--- | :--- | :--- |
| **TypeScript Compiler** | `npx tsc --noEmit` | ✅ **0 Erros** | Tipagem estrita validada em 100% dos arquivos do projeto. |
| **ESLint** | `npm run lint` (`next lint`) | ✅ **0 Warnings / 0 Erros** | Conformidade com as regras de estilo e linting do Next.js. |
| **Next.js Production Build** | `npm run build` | ✅ **Compilação Perfeita** | 41 rotas estáticas e dinâmicas geradas sem qualquer quebra. |
| **Scripts de Teste Automatizados** | `scripts/test-*.mjs` | 78 scripts catalogados | Suíte histórica cobrindo auth, RLS, turmas, agenda, materiais e exercícios. |

---

## 12. MAPA ARQUITETURAL, RISCOS E QUESTÕES DE DECISÃO

### 12.1 Mapa da Arquitetura Atual

```mermaid
graph TD
    ClientBrowser[Navegador / Dispositivo PWA] -->|HTTPS / Next.js SSR| NextServer[Next.js 14 App Router]
    
    subgraph Middleware_Security[Controle de Fronteira]
        NextServer --> Middleware[middleware.ts: @supabase/ssr]
        Middleware --> Permissoes[permissions.ts: RBAC Matrix]
    end

    subgraph App_Layers[Aplicações e Contextos]
        Middleware -->|role: admin| AdminPortal[/admin - Administrador]
        Middleware -->|role: professor| TeacherPortal[/admin/agenda, turmas, materiais - Docente]
        Middleware -->|role: aluno| StudentPortal[/aluno - Portal Discente]
    end

    subgraph Data_Layer[Acesso a Dados & Repositórios]
        AdminPortal & TeacherPortal & StudentPortal --> Repositories[Repository Factory]
        Repositories --> BrowserClient[Browser Supabase Client]
        Repositories -.-> FallbackLocal[Local Storage Fallback]
    end

    subgraph Supabase_Cloud[Supabase BaaS - PostgreSQL 17]
        BrowserClient -->|JWT com RLS| RLS_Policies[Políticas RLS Granulares]
        RLS_Policies --> Tables[(perfis, turmas, aulas, materiais, etc.)]
        NextServer -->|Server Key via Route Handlers| AdminClient[Supabase Admin Client]
        AdminClient --> Storage[Storage Buckets: materiais]
    end

    subgraph External_APIs[Serviços de Terceiros]
        NextServer -->|IA Generativa| OpenAI[OpenAI API]
        NextServer -->|TTS Vozes| ElevenLabs[ElevenLabs API]
    end
```

### 12.2 Funcionalidades Operacionais vs. Simulações / Mocks

| Funcionalidade | Estado Atual | O que falta para 100% Produção |
| :--- | :--- | :--- |
| **Login e Sessão Real** | ✅ 100% Operacional | Nenhuma pendência. |
| **Criação de Alunos / Professores** | ✅ Operacional | Envio automático das credenciais para o usuário. |
| **Autocadastro de Aluno** | ❌ Inexistente | Criar tela pública, aprovação de acesso ou compra integrada. |
| **Painel do Professor (Agenda)** | ✅ Operacional | Filtro já travado no professor autenticado. |
| **Painel do Professor (Alunos)** | ❌ Bloqueado por RLS | Criar política RLS para professor listar seus alunos. |
| **Painel do Professor (Avaliações)**| ⚠️ Parcial / Mock | Trocar `professores[0]` pela identidade real do professor. |
| **Portal do Aluno (Exercícios & IA)**| ✅ 100% Operacional | Áudio ElevenLabs e persistência no Supabase funcionando. |
| **Materiais Didáticos & Upload** | ✅ Operacional | Adicionar verificação de autenticação na rota de upload. |
| **Envio de WhatsApp** | ❌ Não existe | Contratar provedor, criar tabelas outbox e webhook. |
| **Lembretes de Aulas (24h/1h)** | ❌ Não existe | Implementar agendamento assíncrono (Cron / QStash). |

### 12.3 Riscos Críticos e Bloqueadores Identificados
1. **Risco de Segurança Máximo:** Presença do token `service_role` comitado no arquivo `scripts/test-materiais-multiplos-anexos.mjs`. Necessário revogação e rotação imediata no Supabase.
2. **Isolamento Docente em `/admin/alunos`:** Professores autenticados recebem lista vazia de alunos devido à restrição do RLS na tabela `alunos`.
3. **Simulação Residual em Avaliações:** `/admin/avaliacoes` e `/admin/self-presentation` contêm fallbacks para primeiro professor ou IDs mockados.
4. **Vulnerabilidade na Rota de Upload:** `/api/materiais/upload` aceita arquivos de clientes anônimos sem autenticação de sessão.

---

## 13. PERGUNTAS DE DECISÃO DE NEGÓCIO

Antes de prosseguirmos para o desenvolvimento, o corpo diretivo da Juno Academy precisa definir:

1. **Autocadastro Discente:**
   - O aluno deve poder se cadastrar diretamente pela internet (autocadastro aberto), ou o cadastro deve ser sempre gerado pela secretaria/coordenação após matrícula?
   - Se for aberto, deve haver aprovação manual prévia da administração antes de liberar o acesso às aulas?

2. **Provedor de WhatsApp:**
   - Qual infraestrutura de WhatsApp será adotada?
     - **Opção A (Oficial Meta Cloud API):** Cobrança por conversa da Meta, exige Business Manager verificado e aprovação de templates formais.
     - **Opção B (API Não-Oficial / Gateway tipo Z-API ou Evolution API):** Conexão via QR Code, custo fixo mensal, sem burocracia de templates, mas sujeita a desconexões se o aparelho descarregar.

3. **Credenciais Iniciais:**
   - Quando um aluno ou professor for cadastrado pela coordenação, o sistema deve disparar automaticamente uma mensagem de boas-vindas no WhatsApp dele com um link seguro para ele criar sua própria senha, ou a coordenação prefere continuar digitando a senha manualmente?

4. **Isolamento de Professores:**
   - Os professores devem ter permissão para ver todos os alunos matriculados na escola, ou estritamente os alunos que estão matriculados nas suas próprias turmas e aulas?

---
*Fim do Relatório Técnico. Nenhuma linha de código ou infraestrutura foi alterada nesta etapa.*
