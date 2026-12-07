import { createClient } from "@supabase/supabase-js";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Variáveis já carregadas
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !secretKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SECRET_KEY ausente.");
  process.exit(1);
}

if (!globalThis.WebSocket) {
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = class {};
}

interface CartaoSeed {
  id: string;
  frente: string;
  verso: string;
  exemplo: string;
  traducao: string;
  dica?: string;
  pronuncia?: string;
  tags: string[];
  alternativas?: [string, string, string, string];
  respostaCorreta?: string;
}

interface BaralhoSeed {
  id: string;
  nome: string;
  descricao: string;
  categoria: string;
  nivelRecomendado: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  tags: string[];
  cartoes: CartaoSeed[];
}

const PACOTE_BARALHOS: BaralhoSeed[] = [
  // =========================================================================
  // A1 — Cotidiano, Família & Primeiras Frases
  // =========================================================================
  {
    id: "baralho-cefr-a1",
    nome: "A1 · Cotidiano & Primeiras Frases",
    descricao:
      "Expressões essenciais do dia a dia ligadas à rotina matinal, compras na feira e família (formato misto: múltipla escolha + clássico).",
    categoria: "Cotidiano",
    nivelRecomendado: "A1",
    tags: ["a1", "cotidiano", "rotina", "familia"],
    cartoes: [
      {
        id: "card-cefr-a1-01",
        frente: "wake up",
        verso: "Acordar (despertar do sono).",
        exemplo: "Every morning, Daniel has to wake up at seven o'clock.",
        traducao: "Todas as manhãs, Daniel precisa acordar às sete horas.",
        dica: "Verbo muito usado para o momento em que você abre os olhos pela manhã.",
        pronuncia: "/weɪk ʌp/",
        tags: ["rotina", "verbos"],
        alternativas: [
          "Acordar pela manhã",
          "Dormir tarde",
          "Almoçar em casa",
          "Trabalhar no escritório",
        ],
        respostaCorreta: "Acordar pela manhã",
      },
      {
        id: "card-cefr-a1-02",
        frente: "bus stop",
        verso: "Ponto de ônibus.",
        exemplo: "After breakfast, he walks to the bus stop near his house.",
        traducao: "Depois do café da manhã, ele caminha até o ponto de ônibus perto de casa.",
        dica: "Lugar na rua onde o ônibus para para os passageiros subirem.",
        pronuncia: "/bʌs stɑːp/",
        tags: ["transporte", "cidade"],
        alternativas: [
          "Estação de metrô",
          "Ponto de ônibus",
          "Portão de embarque",
          "Vaga de estacionamento",
        ],
        respostaCorreta: "Ponto de ônibus",
      },
      {
        id: "card-cefr-a1-03",
        frente: "street market",
        verso: "Feira livre de rua.",
        exemplo: "On Saturdays, Laura buys fresh fruit at the street market.",
        traducao: "Aos sábados, Laura compra frutas frescas na feira de rua.",
        pronuncia: "/striːt ˈmɑːrkɪt/",
        tags: ["compras", "bairro"],
        alternativas: [
          "Shopping center",
          "Farmácia do bairro",
          "Feira livre de rua",
          "Restaurante italiano",
        ],
        respostaCorreta: "Feira livre de rua",
      },
      {
        id: "card-cefr-a1-04",
        frente: "polite",
        verso: "Educado(a), cortês.",
        exemplo: "The fruit sellers at the market are always polite to customers.",
        traducao: "Os vendedores de frutas na feira são sempre educados com os clientes.",
        pronuncia: "/pəˈlaɪt/",
        tags: ["adjetivos", "convivencia"],
        alternativas: [
          "Apressado(a)",
          "Educado(a)",
          "Barulhento(a)",
          "Esquecido(a)",
        ],
        respostaCorreta: "Educado(a)",
      },
      {
        id: "card-cefr-a1-05",
        frente: "younger sister",
        verso: "Irmã mais nova.",
        exemplo: "Lucas lives in a green house with his parents and younger sister.",
        traducao: "Lucas mora em uma casa verde com os pais e a irmã mais nova.",
        pronuncia: "/ˈjʌŋɡər ˈsɪstər/",
        tags: ["familia"],
        alternativas: [
          "Irmã mais velha",
          "Tia materna",
          "Irmã mais nova",
          "Prima próxima",
        ],
        respostaCorreta: "Irmã mais nova",
      },
      {
        id: "card-cefr-a1-06",
        frente: "behind the counter",
        verso: "Atrás do balcão.",
        exemplo: "A friendly woman named Carla works behind the counter.",
        traducao: "Uma mulher simpática chamada Carla trabalha atrás do balcão.",
        pronuncia: "/bɪˈhaɪnd ðə ˈkaʊntər/",
        tags: ["preposicoes", "cafeteria"],
        alternativas: [
          "Em cima da mesa",
          "Atrás do balcão",
          "Em frente à porta",
          "Debaixo da cadeira",
        ],
        respostaCorreta: "Atrás do balcão",
      },
      // 2 cartões clássicos (sem alternativas)
      {
        id: "card-cefr-a1-07",
        frente: "in front of",
        verso: "Em frente a / na frente de.",
        exemplo: "They have a small garden in front of the house.",
        traducao: "Eles têm um pequeno jardim na frente da casa.",
        dica: "Preposição composta muito comum para localizar lugares na rua ou em casa.",
        pronuncia: "/ɪn frʌnt ʌv/",
        tags: ["preposicoes", "classico"],
      },
      {
        id: "card-cefr-a1-08",
        frente: "cloth bag",
        verso: "Sacola de pano / ecobag.",
        exemplo: "Many neighbors bring a big cloth bag to carry apples.",
        traducao: "Muitos vizinhos levam uma sacola grande de pano para carregar maçãs.",
        dica: "Use para compras sustentáveis sem sacola plástica.",
        pronuncia: "/klɔːθ bæɡ/",
        tags: ["compras", "classico"],
      },
    ],
  },

  // =========================================================================
  // A2 — Viagens, Aeroporto, Restaurante & Hotel
  // =========================================================================
  {
    id: "baralho-cefr-a2",
    nome: "A2 · Viagens, Aeroporto & Hotel",
    descricao:
      "Vocabulário prático dos roteiros de Conversação (restaurante, aeroporto, avião, hotel) e viagens básicas de trem.",
    categoria: "Viagens",
    nivelRecomendado: "A2",
    tags: ["a2", "viagens", "conversacao", "hotel", "aeroporto"],
    cartoes: [
      {
        id: "card-cefr-a2-01",
        frente: "boarding pass",
        verso: "Cartão de embarque.",
        exemplo: "Please show your passport and boarding pass at the check-in desk.",
        traducao: "Por favor, mostre seu passaporte e cartão de embarque no balcão de check-in.",
        dica: "Documento físico ou digital que informa portão, assento e horário do voo.",
        pronuncia: "/ˈbɔːrdɪŋ pæs/",
        tags: ["aeroporto", "conversacao"],
        alternativas: [
          "Cartão de embarque",
          "Seguro de viagem",
          "Chave do quarto",
          "Nota fiscal do jantar",
        ],
        respostaCorreta: "Cartão de embarque",
      },
      {
        id: "card-cefr-a2-02",
        frente: "window seat",
        verso: "Assento na janela.",
        exemplo: "Would you prefer a window seat or an aisle seat on this flight?",
        traducao: "Você prefere um assento na janela ou no corredor neste voo?",
        pronuncia: "/ˈwɪndoʊ siːt/",
        tags: ["aeroporto", "aviao"],
        alternativas: [
          "Assento no corredor",
          "Saída de emergência",
          "Assento na janela",
          "Bagageiro superior",
        ],
        respostaCorreta: "Assento na janela",
      },
      {
        id: "card-cefr-a2-03",
        frente: "ready to order",
        verso: "Pronto(a) para fazer o pedido.",
        exemplo: "Good evening! Are you ready to order your dinner now?",
        traducao: "Boa noite! Vocês estão prontos para pedir o jantar agora?",
        pronuncia: "/ˈredi tuː ˈɔːrdər/",
        tags: ["restaurante", "conversacao"],
        alternativas: [
          "Pronto para pagar a conta",
          "Pronto para fazer o pedido",
          "Esperando uma mesa livre",
          "Pedindo uma sobremesa extra",
        ],
        respostaCorreta: "Pronto para fazer o pedido",
      },
      {
        id: "card-cefr-a2-04",
        frente: "check out",
        verso: "Fazer o encerramento da hospedagem e deixar o quarto de hotel.",
        exemplo: "Guests must check out of the hotel before eleven o'clock.",
        traducao: "Os hóspedes devem encerrar a estadia no hotel antes das onze horas.",
        pronuncia: "/tʃek aʊt/",
        tags: ["hotel", "conversacao"],
        alternativas: [
          "Reservar o quarto por telefone",
          "Fazer a entrada ao chegar",
          "Pedir serviço de quarto",
          "Encerrar a hospedagem e sair",
        ],
        respostaCorreta: "Encerrar a hospedagem e sair",
      },
      {
        id: "card-cefr-a2-05",
        frente: "empty your pockets",
        verso: "Esvaziar os bolsos (no raio-X).",
        exemplo: "Please empty your pockets before walking through the metal detector.",
        traducao: "Por favor, esvazie os bolsos antes de passar pelo detector de metais.",
        pronuncia: "/ˈempti jʊr ˈpɑːkɪts/",
        tags: ["seguranca", "aeroporto"],
        alternativas: [
          "Fechar a mala grande",
          "Esvaziar os bolsos",
          "Guardar o passaporte",
          "Tirar os óculos escuros",
        ],
        respostaCorreta: "Esvaziar os bolsos",
      },
      {
        id: "card-cefr-a2-06",
        frente: "cheaper than",
        verso: "Mais barato que.",
        exemplo: "Buying train tickets online was cheaper than paying at the station.",
        traducao: "Comprar passagens de trem online foi mais barato do que pagar na estação.",
        pronuncia: "/ˈtʃiːpər ðæn/",
        tags: ["comparativos", "viagens"],
        alternativas: [
          "Mais caro que",
          "Mais lento que",
          "Mais barato que",
          "Tão longe quanto",
        ],
        respostaCorreta: "Mais barato que",
      },
      // 2 cartões clássicos
      {
        id: "card-cefr-a2-07",
        frente: "could I have the bill",
        verso: "Você poderia me trazer a conta?",
        exemplo: "Excuse me, could I have the bill when you have a moment?",
        traducao: "Com licença, você poderia me trazer a conta quando tiver um momento?",
        dica: "Forma educada e natural para pedir a conta ao garçom em inglês.",
        pronuncia: "/kʊd aɪ hæv ðə bɪl/",
        tags: ["restaurante", "classico"],
      },
      {
        id: "card-cefr-a2-08",
        frente: "cozy",
        verso: "Aconchegante, confortável e acolhedor.",
        exemplo: "They ate warm fish and chips at a cozy restaurant near the pier.",
        traducao: "Eles comeram peixe com batatas quentinho em um restaurante aconchegante perto do píer.",
        dica: "No inglês britânico também pode ser grafado como 'cosy'.",
        pronuncia: "/ˈkoʊzi/",
        tags: ["adjetivos", "classico"],
      },
    ],
  },

  // =========================================================================
  // B1 — Rotina, Trabalho, Hábitos & Comunidade
  // =========================================================================
  {
    id: "baralho-cefr-b1",
    nome: "B1 · Hábitos, Trabalho & Comunidade",
    descricao:
      "Conectores, phrasal verbs e vocabulário intermediário conectados aos textos de saúde, turismo e projetos de bairro.",
    categoria: "Negócios",
    nivelRecomendado: "B1",
    tags: ["b1", "trabalho", "habitos", "phrasal-verbs"],
    cartoes: [
      {
        id: "card-cefr-b1-01",
        frente: "give up",
        verso: "Desistir de algo / abrir mão de um hábito.",
        exemplo: "You do not have to give up technology completely to sleep better.",
        traducao: "Você não precisa abrir mão completamente da tecnologia para dormir melhor.",
        dica: "Sempre seguido de substantivo ou verbo com '-ing' (give up scrolling).",
        pronuncia: "/ɡɪv ʌp/",
        tags: ["phrasal-verbs", "habitos"],
        alternativas: [
          "Aumentar o ritmo",
          "Abrir mão / desistir",
          "Consertar rapidamente",
          "Adiar para amanhã",
        ],
        respostaCorreta: "Abrir mão / desistir",
      },
      {
        id: "card-cefr-b1-02",
        frente: "look up",
        verso: "Pesquisar / consultar uma informação específica.",
        exemplo: "Tourists can look up historical dates on their phones in seconds.",
        traducao: "Turistas podem pesquisar datas históricas no celular em segundos.",
        pronuncia: "/lʊk ʌp/",
        tags: ["phrasal-verbs", "turismo"],
        alternativas: [
          "Ignorar um detalhe",
          "Pesquisar / consultar",
          "Copiar um documento",
          "Esquecer uma data",
        ],
        respostaCorreta: "Pesquisar / consultar",
      },
      {
        id: "card-cefr-b1-03",
        frente: "switch off",
        verso: "Desligar-se mentalmente / desacelerar.",
        exemplo: "Reading a calm book helps your mind switch off before bedtime.",
        traducao: "Ler um livro tranquilo ajuda sua mente a se desligar antes de dormir.",
        pronuncia: "/swɪtʃ ɔːf/",
        tags: ["saude", "phrasal-verbs"],
        alternativas: [
          "Desligar-se e relaxar",
          "Ficar mais agitado",
          "Trocar de emprego",
          "Acordar de madrugada",
        ],
        respostaCorreta: "Desligar-se e relaxar",
      },
      {
        id: "card-cefr-b1-04",
        frente: "sense of belonging",
        verso: "Senso de pertencimento e conexão comunitária.",
        exemplo: "Shared gardens strengthen both nature and a sense of belonging.",
        traducao: "Hortas compartilhadas fortalecem tanto a natureza quanto o senso de pertencimento.",
        pronuncia: "/sens ʌv bɪˈlɔːŋɪŋ/",
        tags: ["comunidade", "expressao"],
        alternativas: [
          "Senso de urgência",
          "Sentimento de solidão",
          "Senso de pertencimento",
          "Conflito de interesse",
        ],
        respostaCorreta: "Senso de pertencimento",
      },
      {
        id: "card-cefr-b1-05",
        frente: "neglected",
        verso: "Negligenciado(a), abandonado(a) ou sem cuidado.",
        exemplo: "Neighbors turned neglected empty lots into green community spaces.",
        traducao: "Vizinhos transformaram terrenos vazios abandonados em espaços verdes comunitários.",
        pronuncia: "/nɪˈɡlektɪd/",
        tags: ["cidade", "adjetivos"],
        alternativas: [
          "Recém-reformado(a)",
          "Superlotado(a)",
          "Negligenciado(a) / abandonado(a)",
          "Altamente lucrativo(a)",
        ],
        respostaCorreta: "Negligenciado(a) / abandonado(a)",
      },
      {
        id: "card-cefr-b1-06",
        frente: "elaborate on",
        verso: "Detalhar ou explicar melhor um ponto.",
        exemplo: "Could you please elaborate on that timeline during our call?",
        traducao: "Você poderia detalhar melhor esse cronograma durante nossa reunião?",
        pronuncia: "/ɪˈlæbəreɪt ɒn/",
        tags: ["negocios", "reunioes"],
        alternativas: [
          "Encerrar a ligação",
          "Explicar com mais detalhes",
          "Discordar da proposta",
          "Repetir a mesma frase",
        ],
        respostaCorreta: "Explicar com mais detalhes",
      },
      // 2 cartões clássicos
      {
        id: "card-cefr-b1-07",
        frente: "touch base",
        verso: "Fazer um breve contato / alinhamento rápido de acompanhamento.",
        exemplo: "Let's touch base on Friday afternoon to confirm the flight times.",
        traducao: "Vamos nos falar rapidamente na sexta à tarde para confirmar os horários dos voos.",
        dica: "Idiom muito usado no ambiente profissional para follow-up cordial.",
        pronuncia: "/tʌtʃ beɪs/",
        tags: ["negocios", "classico"],
      },
      {
        id: "card-cefr-b1-08",
        frente: "side by side",
        verso: "Lado a lado / cooperando juntos.",
        exemplo: "Volunteers of different ages work side by side every Sunday.",
        traducao: "Voluntários de diferentes idades trabalham lado a lado todo domingo.",
        pronuncia: "/saɪd baɪ saɪd/",
        tags: ["comunidade", "classico"],
      },
    ],
  },

  // =========================================================================
  // B2 — Cultura, Linguagem, Negócios & Urbanismo
  // =========================================================================
  {
    id: "baralho-cefr-b2",
    nome: "B2 · Cultura, Negócios & Urbanismo",
    descricao:
      "Colocações e conectores analíticos para argumentação clara sobre livrarias, bilinguismo, trabalho remoto e cidades.",
    categoria: "Compreensão de texto",
    nivelRecomendado: "B2",
    tags: ["b2", "cultura", "argumentacao", "cidades"],
    cartoes: [
      {
        id: "card-cefr-b2-01",
        frente: "tailored to",
        verso: "Sob medida para / adaptado especificamente a.",
        exemplo: "Independent bookshops curate selections tailored to their local readers.",
        traducao: "Livrarias independentes montam seleções sob medida para seus leitores locais.",
        pronuncia: "/ˈteɪlərd tuː/",
        tags: ["negocios", "colocacoes"],
        alternativas: [
          "Copiadas sem critério de",
          "Adaptadas sob medida para",
          "Proibidas ao público de",
          "Vendidas com prejuízo em",
        ],
        respostaCorreta: "Adaptadas sob medida para",
      },
      {
        id: "card-cefr-b2-02",
        frente: "unhurried",
        verso: "Tranquilo, sem pressa, contemplativo.",
        exemplo: "Readers still value spaces designed for unhurried discovery.",
        traducao: "Leitores ainda valorizam espaços pensados para a descoberta sem pressa.",
        pronuncia: "/ʌnˈhɜːrid/",
        tags: ["cultura", "adjetivos"],
        alternativas: [
          "Extremamente apressado",
          "Sem pressa / tranquilo",
          "Totalmente automatizado",
          "Difícil de acessar",
        ],
        respostaCorreta: "Sem pressa / tranquilo",
      },
      {
        id: "card-cefr-b2-03",
        frente: "default to",
        verso: "Recorrer automaticamente (como escolha padrão).",
        exemplo: "When streets lack shade, residents naturally default to cars.",
        traducao: "Quando falta sombra nas ruas, moradores recorrem automaticamente aos carros.",
        pronuncia: "/dɪˈfɔːlt tuː/",
        tags: ["urbanismo", "verbos"],
        alternativas: [
          "Recorrer automaticamente a",
          "Evitar por completo",
          "Substituir por bicicletas",
          "Reclamar formalmente de",
        ],
        respostaCorreta: "Recorrer automaticamente a",
      },
      {
        id: "card-cefr-b2-04",
        frente: "linger",
        verso: "Permanecer mais tempo por prazer / demorar-se sem pressa.",
        exemplo: "Shaded sidewalks encourage pedestrians to linger outside local cafes.",
        traducao: "Calçadas sombreadas incentivam pedestres a permanecer mais tempo nos cafés locais.",
        pronuncia: "/ˈlɪŋɡər/",
        tags: ["urbanismo", "vocabulario"],
        alternativas: [
          "Atravessar correndo",
          "Permanecer por mais tempo sem pressa",
          "Fechar as portas mais cedo",
          "Evitar áreas comerciais",
        ],
        respostaCorreta: "Permanecer por mais tempo sem pressa",
      },
      {
        id: "card-cefr-b2-05",
        frente: "assumptions",
        verso: "Pressupostos, suposições dadas como certas.",
        exemplo: "Learning another language helps speakers question routine assumptions.",
        traducao: "Aprender outro idioma ajuda falantes a questionar pressupostos rotineiros.",
        pronuncia: "/əˈsʌmpʃənz/",
        tags: ["cognicao", "linguagem"],
        alternativas: [
          "Regras gramaticais fixas",
          "Erros de tradução literal",
          "Pressupostos / suposições prévias",
          "Documentos oficiais",
        ],
        respostaCorreta: "Pressupostos / suposições prévias",
      },
      {
        id: "card-cefr-b2-06",
        frente: "asynchronous",
        verso: "Assíncrono (que não exige resposta ou presença simultânea).",
        exemplo: "Clear documentation makes asynchronous teamwork far more productive.",
        traducao: "Documentação clara torna o trabalho em equipe assíncrono muito mais produtivo.",
        pronuncia: "/eɪˈsɪŋkrənəs/",
        tags: ["trabalho-remoto", "tecnologia"],
        alternativas: [
          "Exclusivamente presencial",
          "Sem necessidade de interação simultânea",
          "Feito em chamadas de vídeo longas",
          "Atrasado por falhas de rede",
        ],
        respostaCorreta: "Sem necessidade de interação simultânea",
      },
      // 2 cartões clássicos
      {
        id: "card-cefr-b2-07",
        frente: "whereas",
        verso: "Ao passo que / enquanto (contraste direto entre duas ideias).",
        exemplo: "Walkability focuses on pavements, whereas microclimate determines heat comfort.",
        traducao: "Caminhabilidade foca nas calçadas, ao passo que o microclima define o conforto térmico.",
        dica: "Excelente conector formal para ensaios B2/C1.",
        pronuncia: "/ˌwerˈæz/",
        tags: ["conectores", "classico"],
      },
      {
        id: "card-cefr-b2-08",
        frente: "vanish",
        verso: "Desaparecer por completo / sumir gradualmente.",
        exemplo: "Many analysts feared independent bookshops would soon vanish.",
        traducao: "Muitos analistas temiam que livrarias independentes fossem logo desaparecer.",
        pronuncia: "/ˈvænɪʃ/",
        tags: ["vocabulario", "classico"],
      },
    ],
  },

  // =========================================================================
  // C1 — Mídia, Produtividade & Ecologia Acústica
  // =========================================================================
  {
    id: "baralho-cefr-c1",
    nome: "C1 · Ensaios, Mídia & Precisão Lexical",
    descricao:
      "Vocabulário editorial e científico de nível avançado inspirado nos textos sobre produtividade, jornalismo lento e ecologia sonora.",
    categoria: "Compreensão de texto",
    nivelRecomendado: "C1",
    tags: ["c1", "editorial", "ciencia", "vocabulario"],
    cartoes: [
      {
        id: "card-cefr-c1-01",
        frente: "ostensibly",
        verso: "Aparentemente / supostamente (com sinal de contraste real).",
        exemplo: "Ostensibly, speed-listening apps free up hours for deep focus.",
        traducao: "Aparentemente, aplicativos para ouvir áudios acelerados liberam horas para foco profundo.",
        dica: "Usado quando algo parece ter um objetivo declarado, mas gera outro efeito na prática.",
        pronuncia: "/ɑːˈstensəbli/",
        tags: ["adverbios", "editorial"],
        alternativas: [
          "Comprovadamente sem exceções",
          "Aparentemente / no discurso declarado",
          "Em segredo absoluto",
          "Por acidente inevitável",
        ],
        respostaCorreta: "Aparentemente / no discurso declarado",
      },
      {
        id: "card-cefr-c1-02",
        frente: "erodes",
        verso: "Corrói, desgasta gradualmente.",
        exemplo: "Treating every minute as output often erodes mental clarity.",
        traducao: "Tratar cada minuto como produção frequentemente corrói a clareza mental.",
        pronuncia: "/ɪˈroʊdz/",
        tags: ["verbos", "ensaios"],
        alternativas: [
          "Fortalece rapidamente",
          "Desgasta / corrói gradualmente",
          "Substitui com vantagem",
          "Organiza de modo rígido",
        ],
        respostaCorreta: "Desgasta / corrói gradualmente",
      },
      {
        id: "card-cefr-c1-03",
        frente: "inadvertently",
        verso: "Inadvertidamente / sem intenção consciente.",
        exemplo: "Metrics focused on constant activity inadvertently reward shallow motion.",
        traducao: "Métricas focadas em agitação constante recompensam inadvertidamente ações superficiais.",
        pronuncia: "/ˌɪnədˈvɜːrtəntli/",
        tags: ["adverbios", "trabalho"],
        alternativas: [
          "De propósito calculado",
          "Sem perceber / de forma não intencional",
          "Com atraso burocrático",
          "Após intensa negociação",
        ],
        respostaCorreta: "Sem perceber / de forma não intencional",
      },
      {
        id: "card-cefr-c1-04",
        frente: "accountability",
        verso: "Responsabilização / prestação de contas institucional.",
        exemplo: "Investigative journalism examines root causes and institutional accountability.",
        traducao: "O jornalismo investigativo examina causas profundas e responsabilização institucional.",
        pronuncia: "/əˌkaʊntəˈbɪləti/",
        tags: ["midia", "sociedade"],
        alternativas: [
          "Velocidade de publicação",
          "Lucratividade financeira imediata",
          "Responsabilização / prestação de contas",
          "Entretenimento passageiro",
        ],
        respostaCorreta: "Responsabilização / prestação de contas",
      },
      {
        id: "card-cefr-c1-05",
        frente: "encroaches on",
        verso: "Invade gradualmente / avança sobre um espaço ou limite.",
        exemplo: "Highway noise encroaches on the frequency channels birds need.",
        traducao: "O ruído das rodovias invade as faixas de frequência de que os pássaros precisam.",
        pronuncia: "/ɪnˈkroʊtʃɪz ɒn/",
        tags: ["ecologia", "phrasal-verbs"],
        alternativas: [
          "Protege e isola",
          "Invade / avança sobre os limites de",
          "Imita com precisão",
          "Desaparece longe de",
        ],
        respostaCorreta: "Invade / avança sobre os limites de",
      },
      {
        id: "card-cefr-c1-06",
        frente: "falter",
        verso: "Vacilar, enfraquecer ou perder o ritmo.",
        exemplo: "Before a species vanishes, its vocal rhythms may quietly falter.",
        traducao: "Antes de uma espécie desaparecer, seus ritmos vocais podem enfraquecer silenciosamente.",
        pronuncia: "/ˈfɔːltər/",
        tags: ["ciencia", "verbos"],
        alternativas: [
          "Multiplicar-se depressa",
          "Vacilar / perder força ou firmeza",
          "Tornar-se agressivo",
          "Migrar para longe",
        ],
        respostaCorreta: "Vacilar / perder força ou firmeza",
      },
      // 2 cartões clássicos
      {
        id: "card-cefr-c1-07",
        frente: "devoid of",
        verso: "Desprovido de / completamente livre de.",
        exemplo: "Breakthrough ideas often emerge during a walk devoid of agenda.",
        traducao: "Ideias transformadoras costumam surgir durante uma caminhada livre de obrigações.",
        dica: "Equivalente mais elegante e literário de 'completely without'.",
        pronuncia: "/dɪˈvɔɪd ʌv/",
        tags: ["formal", "classico"],
      },
      {
        id: "card-cefr-c1-08",
        frente: "fleeting",
        verso: "Passageiro, fugaz, de curta duração.",
        exemplo: "Slow journalism looks past every fleeting twist in daily headlines.",
        traducao: "O jornalismo lento olha além de cada reviravolta passageira nas manchetes diárias.",
        pronuncia: "/ˈfliːtɪŋ/",
        tags: ["midia", "classico"],
      },
    ],
  },

  // =========================================================================
  // C2 — Ensaios Culturais, Estética & Tradução Literária
  // =========================================================================
  {
    id: "baralho-cefr-c2",
    nome: "C2 · Nuances Filosóficas & Literárias",
    descricao:
      "Expressões sofisticadas e vocabulário de maestria ligados aos ensaios de arquitetura da memória, arte algorítmica e tradução.",
    categoria: "Cultura",
    nivelRecomendado: "C2",
    tags: ["c2", "literatura", "filosofia", "ensaio"],
    cartoes: [
      {
        id: "card-cefr-c2-01",
        frente: "unwittingly",
        verso: "Inadvertidamente / sem dar-se conta das consequências.",
        exemplo: "Removing all worn textures unwittingly leaves a district feeling weightless.",
        traducao: "Remover todas as texturas gastas deixa um bairro sem peso sem que se perceba.",
        pronuncia: "/ʌnˈwɪtɪŋli/",
        tags: ["adverbios", "c2"],
        alternativas: [
          "Com ironia intencional",
          "Sem se dar conta / inadvertidamente",
          "Com aprovação unânime",
          "Por exigência legal",
        ],
        respostaCorreta: "Sem se dar conta / inadvertidamente",
      },
      {
        id: "card-cefr-c2-02",
        frente: "wholesale erasure",
        verso: "Apagamento completo / destruição indiscriminada.",
        exemplo: "Thoughtful urban stewardship avoids both stagnation and wholesale erasure.",
        traducao: "A boa gestão urbana evita tanto a estagnação quanto o apagamento completo.",
        pronuncia: "/ˈhoʊlseɪl ɪˈreɪʒər/",
        tags: ["arquitetura", "expressao"],
        alternativas: [
          "Preservação seletiva",
          "Reforma parcial de fachadas",
          "Apagamento total / em bloco",
          "Barateamento comercial",
        ],
        respostaCorreta: "Apagamento total / em bloco",
      },
      {
        id: "card-cefr-c2-03",
        frente: "recursive",
        verso: "Recursivo (que se alimenta de si mesmo em ciclo contínuo).",
        exemplo: "When feeds shape what gets seen, personal taste becomes subtly recursive.",
        traducao: "Quando os feeds moldam o que é visto, o gosto pessoal torna-se sutilmente recursivo.",
        pronuncia: "/rɪˈkɜːrsɪv/",
        tags: ["arte", "tecnologia"],
        alternativas: [
          "Totalmente aleatório",
          "Que retroalimenta a si próprio em ciclo",
          "Proibido por direitos autorais",
          "Incapaz de mudar ao longo do tempo",
        ],
        respostaCorreta: "Que retroalimenta a si próprio em ciclo",
      },
      {
        id: "card-cefr-c2-04",
        frente: "immediate legibility",
        verso: "Compreensão instantânea / digestão imediata sem esforço.",
        exemplo: "Platforms often favor artworks with immediate legibility over slow depth.",
        traducao: "Plataformas costumam favorecer obras de compreensão imediata em vez de profundidade lenta.",
        pronuncia: "/ɪˈmiːdiət ˌledʒəˈbɪləti/",
        tags: ["estetica", "critica"],
        alternativas: [
          "Complexidade hermética",
          "Facilidade de entendimento instantâneo",
          "Falta de acabamento técnico",
          "Tradição acadêmica clássica",
        ],
        respostaCorreta: "Facilidade de entendimento instantâneo",
      },
      {
        id: "card-cefr-c2-05",
        frente: "understated",
        verso: "Sutil, contido, elegante sem exagero retórico.",
        exemplo: "Translators work carefully to preserve a sentence's understated irony.",
        traducao: "Tradutores trabalham com cuidado para preservar a ironia contida de uma frase.",
        pronuncia: "/ˌʌndərˈsteɪtɪd/",
        tags: ["literatura", "estilo"],
        alternativas: [
          "Grosseiro e explícito",
          "Sutil e contido",
          "Faltando informações",
          "Repetitivo demais",
        ],
        respostaCorreta: "Sutil e contido",
      },
      {
        id: "card-cefr-c2-06",
        frente: "entrenched",
        verso: "Arraigado, solidamente enraizado (difícil de mudar).",
        exemplo: "Past critics frequently entrenched narrow canons of their own.",
        traducao: "Críticos do passado frequentemente cristalizaram cânones restritos próprios.",
        pronuncia: "/ɪnˈtrentʃt/",
        tags: ["critica", "verbos"],
        alternativas: [
          "Questionaram publicamente",
          "Consolidaram / enraizaram com firmeza",
          "Traduziram às pressas",
          "Substituíram por completo",
        ],
        respostaCorreta: "Consolidaram / enraizaram com firmeza",
      },
      // 2 cartões clássicos
      {
        id: "card-cefr-c2-07",
        frente: "palimpsest",
        verso: "Palimpsesto (superfície ou cidade marcada por múltiplas camadas históricas sobrepostas).",
        exemplo: "Theorists often describe lived-in neighborhoods as cultural palimpsests.",
        traducao: "Teóricos costumam descrever bairros vividos como palimpsestos culturais.",
        dica: "No plural ('palimpsests') ou singular, muito usado em crítica cultural e arquitetura.",
        pronuncia: "/ˈpælɪmpsest/",
        tags: ["cultura", "classico"],
      },
      {
        id: "card-cefr-c2-08",
        frente: "afterlife",
        verso: "Sobrevida / continuidade duradoura de uma obra além de seu contexto original.",
        exemplo: "A thoughtful translation extends a classic work's literary afterlife.",
        traducao: "Uma tradução cuidadosa estende a sobrevida literária de uma obra clássica.",
        pronuncia: "/ˈæftərlaɪf/",
        tags: ["traducao", "classico"],
      },
    ],
  },
];

async function main() {
  const sb = createClient(supabaseUrl!, secretKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Validação rigorosa local antes de persistir
  for (const baralho of PACOTE_BARALHOS) {
    for (const card of baralho.cartoes) {
      if (card.alternativas || card.respostaCorreta) {
        if (!card.alternativas || card.alternativas.length < 2) {
          throw new Error(`${card.id}: alternativas inválidas`);
        }
        const unique = new Set(card.alternativas.map((a) => a.trim().toLowerCase()));
        if (unique.size !== card.alternativas.length) {
          throw new Error(`${card.id}: alternativas duplicadas`);
        }
        if (!card.respostaCorreta || !card.alternativas.includes(card.respostaCorreta)) {
          throw new Error(`${card.id}: respostaCorreta ausente das alternativas`);
        }
      }
      if (!card.exemplo.toLowerCase().includes(card.frente.toLowerCase())) {
        throw new Error(
          `${card.id}: exemplo "${card.exemplo}" precisa conter "${card.frente}" para destaque visual`
        );
      }
    }
  }

  const { data: profRef, error: profErr } = await sb
    .from("professores")
    .select("id, nome_completo")
    .eq("status", "ativo")
    .limit(1)
    .single();
  if (profErr || !profRef) {
    throw new Error(`Professor ativo não encontrado: ${profErr?.message}`);
  }

  let totalBaralhos = 0;
  let totalCartoesMcq = 0;
  let totalCartoesClassicos = 0;

  for (const baralho of PACOTE_BARALHOS) {
    const { error: barErr } = await sb.from("baralhos").upsert(
      {
        id: baralho.id,
        nome: baralho.nome,
        descricao: baralho.descricao,
        categoria: baralho.categoria,
        nivel_recomendado: baralho.nivelRecomendado,
        idioma_origem: "Inglês",
        idioma_destino: "Português",
        professor_id: profRef.id,
        professor_nome: profRef.nome_completo,
        destino_tipo: "geral",
        destino_id: null,
        status: "publicado",
        limite_diario_novos: 20,
        tags: baralho.tags,
      },
      { onConflict: "id" }
    );
    if (barErr) {
      throw new Error(`Erro ao gravar baralho ${baralho.id}: ${barErr.message}`);
    }
    totalBaralhos++;

    const cardsPayload = baralho.cartoes.map((c) => {
      const isMcq = Boolean(c.alternativas && c.respostaCorreta);
      if (isMcq) totalCartoesMcq++;
      else totalCartoesClassicos++;

      return {
        id: c.id,
        baralho_id: baralho.id,
        frente: c.frente,
        verso: c.verso,
        exemplo: c.exemplo,
        traducao: c.traducao,
        dica: c.dica || null,
        pronuncia: c.pronuncia || null,
        alternativas: isMcq ? c.alternativas : null,
        resposta_correta: isMcq ? c.respostaCorreta : null,
        tags: c.tags,
        status: "ativo",
      };
    });

    const { error: cardsErr } = await sb
      .from("cartoes")
      .upsert(cardsPayload, { onConflict: "id" });
    if (cardsErr) {
      throw new Error(`Erro ao gravar cartões do baralho ${baralho.id}: ${cardsErr.message}`);
    }

    console.log(
      `✅ [${baralho.nivelRecomendado}] ${baralho.nome} -> ${baralho.cartoes.length} cartões`
    );
  }

  const { count: barCount } = await sb
    .from("baralhos")
    .select("*", { count: "exact", head: true })
    .eq("status", "publicado");
  const { count: cardCount } = await sb
    .from("cartoes")
    .select("*", { count: "exact", head: true })
    .eq("status", "ativo");

  console.log(
    `\n🎉 Pacote publicado! Baralhos: ${totalBaralhos} (total publicado: ${barCount}) | Cartões: ${totalCartoesMcq} MCQ + ${totalCartoesClassicos} clássicos (total ativo: ${cardCount})`
  );
}

main().catch((err) => {
  console.error("Erro fatal:", err);
  process.exit(1);
});
