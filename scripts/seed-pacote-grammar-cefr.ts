/**
 * Seed do Pacote Equilibrado de Grammar (A1 a C2) — 100% Original Juno Academy
 * 12 exercícios (2 por nível CEFR), 10 questões de lacuna cada (120 questões),
 * 3 alternativas por questão, política de correção imediata e explicação clara.
 */

import { createClient } from "@supabase/supabase-js";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Variáveis carregadas pelo shell
}

if (!globalThis.WebSocket) {
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = class {};
}

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://oaissugnjvrobhdrnain.supabase.co";
const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!secretKey) {
  console.error("Erro: SUPABASE_SECRET_KEY não definida no ambiente.");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const PROFESSOR_ID = "003f3ff1-57fe-4d7b-b051-35b01ccdb701";
const PROFESSOR_NOME = "Paulo Miranda";

interface RawGrammarQuestion {
  enunciado: string;
  opcoes: [string, string, string];
  corretaIdx: 0 | 1 | 2;
  explicacao: string;
}

interface RawGrammarDrill {
  id: string;
  nivel: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  titulo: string;
  descricao: string;
  instrucoes: string;
  questoes: RawGrammarQuestion[];
}

const DRILLS: RawGrammarDrill[] = [
  // ── A1 (1) ─────────────────────────────────────────────────────────────────
  {
    id: "aa100001-0000-4000-8000-000000000001",
    nivel: "A1",
    titulo: "Verb To Be & Subject Pronouns",
    descricao: "Complete frases do dia a dia escolhendo am, is, are ou o pronome correto.",
    instrucoes: "Selecione a forma correta para preencher cada lacuna.",
    questoes: [
      {
        enunciado: "I ___ a new student in the evening English group.",
        opcoes: ["am", "is", "are"],
        corretaIdx: 0,
        explicacao: "Com o pronome 'I' (eu), o verbo to be no presente é sempre 'am'.",
      },
      {
        enunciado: "My sister and I ___ from Curitiba, in southern Brazil.",
        opcoes: ["am", "is", "are"],
        corretaIdx: 2,
        explicacao: "'My sister and I' equivale a 'we' (nós), que exige 'are'.",
      },
      {
        enunciado: "Lucas is a pilot, and ___ works for an international airline.",
        opcoes: ["he", "him", "his"],
        corretaIdx: 0,
        explicacao: "Antes do verbo 'works', precisamos do pronome sujeito 'he'.",
      },
      {
        enunciado: "These coffee cups ___ very hot, so please be careful.",
        opcoes: ["is", "are", "am"],
        corretaIdx: 1,
        explicacao: "'These coffee cups' está no plural, por isso usamos 'are'.",
      },
      {
        enunciado: "___ your parents at home right now?",
        opcoes: ["Is", "Are", "Am"],
        corretaIdx: 1,
        explicacao: "Em perguntas com sujeito plural ('your parents'), inicia-se com 'Are'.",
      },
      {
        enunciado: "Helena speaks three languages. ___ is our conversation tutor.",
        opcoes: ["Her", "Hers", "She"],
        corretaIdx: 2,
        explicacao: "'She' atua como sujeito da oração; 'her' indica posse ou objeto.",
      },
      {
        enunciado: "No, thank you — the music ___ too loud for me.",
        opcoes: ["aren't", "isn't", "am not"],
        corretaIdx: 1,
        explicacao: "'The music' é incontável/singular, então a forma negativa é 'isn't'.",
      },
      {
        enunciado: "Where ___ the nearest subway station?",
        opcoes: ["is", "are", "am"],
        corretaIdx: 0,
        explicacao: "'The nearest subway station' está no singular; logo, 'Where is...'.",
      },
      {
        enunciado: "Pedro and Carla are classmates. ___ study together on Tuesdays.",
        opcoes: ["Them", "Their", "They"],
        corretaIdx: 2,
        explicacao: "Substituindo 'Pedro and Carla' na posição de sujeito, usa-se 'They'.",
      },
      {
        enunciado: "Today ___ Monday, and the museum is closed.",
        opcoes: ["is", "are", "am"],
        corretaIdx: 0,
        explicacao: "Para falar de dias da semana no singular ('Today'), usamos 'is'.",
      },
    ],
  },

  // ── A1 (2) ─────────────────────────────────────────────────────────────────
  {
    id: "aa100002-0000-4000-8000-000000000002",
    nivel: "A1",
    titulo: "Prepositions of Time & Place (In, On, At)",
    descricao: "Pratique o uso essencial de in, on e at com horários, datas e lugares.",
    instrucoes: "Escolha a preposição adequada para completar a frase.",
    questoes: [
      {
        enunciado: "Our conversation class starts ___ 8:30 p.m.",
        opcoes: ["in", "on", "at"],
        corretaIdx: 2,
        explicacao: "Para horários exatos no relógio (8:30 p.m.), usa-se sempre 'at'.",
      },
      {
        enunciado: "We usually go to the farmers' market ___ Saturday mornings.",
        opcoes: ["on", "in", "at"],
        corretaIdx: 0,
        explicacao: "Com dias da semana ('Saturday' ou 'Saturday mornings'), usamos 'on'.",
      },
      {
        enunciado: "My brother's birthday is ___ October.",
        opcoes: ["at", "on", "in"],
        corretaIdx: 2,
        explicacao: "Meses isolados sem dia específico exigem a preposição 'in'.",
      },
      {
        enunciado: "Please leave the package ___ the table near the door.",
        opcoes: ["on", "in", "at"],
        corretaIdx: 0,
        explicacao: "Para superfícies (sobre a mesa), usa-se 'on'.",
      },
      {
        enunciado: "I left my umbrella ___ the car earlier today.",
        opcoes: ["at", "in", "on"],
        corretaIdx: 1,
        explicacao: "Quando algo está dentro de um espaço fechado ('the car'), usa-se 'in'.",
      },
      {
        enunciado: "Let's meet ___ the entrance of the theater at seven.",
        opcoes: ["at", "in", "on"],
        corretaIdx: 0,
        explicacao: "'At' indica um ponto específico de encontro ('at the entrance').",
      },
      {
        enunciado: "Most shops in this neighborhood close early ___ night.",
        opcoes: ["in", "on", "at"],
        corretaIdx: 2,
        explicacao: "A expressão fixa para 'à noite' em inglês é 'at night'.",
      },
      {
        enunciado: "We are planning a short trip to Porto ___ July 14th.",
        opcoes: ["in", "on", "at"],
        corretaIdx: 1,
        explicacao: "Quando a data inclui mês e dia específico ('July 14th'), usa-se 'on'.",
      },
      {
        enunciado: "Many families have lunch together ___ the afternoon.",
        opcoes: ["in", "on", "at"],
        corretaIdx: 0,
        explicacao: "Partes do dia como 'morning', 'afternoon' e 'evening' usam 'in the...'.",
      },
      {
        enunciado: "Her office is ___ the fifth floor of that building.",
        opcoes: ["in", "at", "on"],
        corretaIdx: 2,
        explicacao: "Para andares de um prédio ('the fifth floor'), a preposição correta é 'on'.",
      },
    ],
  },

  // ── A2 (1) ─────────────────────────────────────────────────────────────────
  {
    id: "aa200001-0000-4000-8000-000000000001",
    nivel: "A2",
    titulo: "Past Simple: Regular & Irregular Stories",
    descricao: "Treine verbos no passado simples, perguntas com did e uso de was/were.",
    instrucoes: "Complete cada relato no passado escolhendo a opção correta.",
    questoes: [
      {
        enunciado: "Where ___ you go after the workshop yesterday?",
        opcoes: ["were", "did", "was"],
        corretaIdx: 1,
        explicacao: "Em perguntas no Past Simple com verbo principal ('go'), usa-se o auxiliar 'did'.",
      },
      {
        enunciado: "We ___ very tired after the long train ride back home.",
        opcoes: ["were", "did", "was"],
        corretaIdx: 0,
        explicacao: "Com 'we' e adjetivo ('tired'), sem verbo de ação, usa-se 'were'.",
      },
      {
        enunciado: "Daniela ___ her keys on the kitchen counter before leaving.",
        opcoes: ["leave", "left", "leaving"],
        corretaIdx: 1,
        explicacao: "O passado simples do verbo irregular 'leave' é 'left'.",
      },
      {
        enunciado: "I didn't ___ the email because my internet connection dropped.",
        opcoes: ["received", "receiving", "receive"],
        corretaIdx: 2,
        explicacao: "Após 'didn't', o verbo principal permanece na forma base ('receive').",
      },
      {
        enunciado: "Last summer, our family ___ a quiet cabin near the lake.",
        opcoes: ["rented", "rent", "rents"],
        corretaIdx: 0,
        explicacao: "Para ação concluída no passado ('Last summer'), usa-se o Past Simple 'rented'.",
      },
      {
        enunciado: "___ the café open when you arrived at 7:00 a.m.?",
        opcoes: ["Did", "Was", "Were"],
        corretaIdx: 1,
        explicacao: "'The café' está no singular e 'open' funciona como adjetivo; logo, usa-se 'Was'.",
      },
      {
        enunciado: "Bruno ___ two cups of coffee and then walked to the station.",
        opcoes: ["drink", "drank", "drunk"],
        corretaIdx: 1,
        explicacao: "'Drank' é a forma de Past Simple de 'drink' ('drunk' é o particípio).",
      },
      {
        enunciado: "She ___ me an encouraging message right before the presentation.",
        opcoes: ["sent", "send", "sended"],
        corretaIdx: 0,
        explicacao: "'Send' é irregular: seu passado simples é 'sent'.",
      },
      {
        enunciado: "They ___ not watch the match because they had an early flight.",
        opcoes: ["were", "are", "did"],
        corretaIdx: 2,
        explicacao: "Para negar o verbo de ação 'watch' no passado, usa-se 'did not' (didn't).",
      },
      {
        enunciado: "When I ___ ten years old, I learned how to ride a bicycle.",
        opcoes: ["did", "was", "were"],
        corretaIdx: 1,
        explicacao: "Idade no passado com 'I' usa 'was' ('When I was ten...').",
      },
    ],
  },

  // ── A2 (2) ─────────────────────────────────────────────────────────────────
  {
    id: "aa200002-0000-4000-8000-000000000002",
    nivel: "A2",
    titulo: "Quantifiers: Much, Many, Some, Any & A Few",
    descricao: "Diferencie substantivos contáveis e incontáveis em compras e diálogos reais.",
    instrucoes: "Selecione o quantificador correto para cada contexto.",
    questoes: [
      {
        enunciado: "How ___ bottles of sparkling water did you buy for the picnic?",
        opcoes: ["much", "many", "little"],
        corretaIdx: 1,
        explicacao: "'Bottles' está no plural contável, por isso perguntamos com 'How many'.",
      },
      {
        enunciado: "Is there ___ orange juice left in the fridge?",
        opcoes: ["any", "many", "few"],
        corretaIdx: 0,
        explicacao: "Em perguntas com substantivos incontáveis ('juice'), usa-se normalmente 'any'.",
      },
      {
        enunciado: "We only have ___ minutes left before the boarding gate closes.",
        opcoes: ["a little", "much", "a few"],
        corretaIdx: 2,
        explicacao: "'Minutes' é contável no plural, então usamos 'a few' (alguns).",
      },
      {
        enunciado: "He didn't spend ___ money on souvenirs during his weekend trip.",
        opcoes: ["many", "much", "a few"],
        corretaIdx: 1,
        explicacao: "'Money' é incontável em inglês; em frases negativas usa-se 'much'.",
      },
      {
        enunciado: "I brought ___ fresh fruit to share with the team after lunch.",
        opcoes: ["some", "any", "many"],
        corretaIdx: 0,
        explicacao: "Em frases afirmativas, usamos 'some' para quantidade indefinida de algo incontável/plural.",
      },
      {
        enunciado: "Could you add just ___ salt to the soup? It needs a touch more.",
        opcoes: ["a few", "a little", "many"],
        corretaIdx: 1,
        explicacao: "'Salt' é incontável, portanto usamos 'a little' (um pouco).",
      },
      {
        enunciado: "There aren't ___ chairs in the meeting room for twelve visitors.",
        opcoes: ["enough", "much", "a little"],
        corretaIdx: 0,
        explicacao: "'Enough' indica suficiência e precede substantivos contáveis ou incontáveis.",
      },
      {
        enunciado: "She has ___ experience with audio editing, so she finished quickly.",
        opcoes: ["a lot of", "many", "a few"],
        corretaIdx: 0,
        explicacao: "'Experience' (neste sentido) é incontável, combinando com 'a lot of'.",
      },
      {
        enunciado: "Were there ___ questions from the clients after the demo?",
        opcoes: ["much", "any", "a little"],
        corretaIdx: 1,
        explicacao: "Em perguntas abertas sobre quantidade indefinida plural, usa-se 'any'.",
      },
      {
        enunciado: "Wait a second — there is too ___ traffic on the bridge today.",
        opcoes: ["many", "few", "much"],
        corretaIdx: 2,
        explicacao: "'Traffic' é incontável, exigindo 'too much' (trânsito demais).",
      },
    ],
  },

  // ── B1 (1) ─────────────────────────────────────────────────────────────────
  {
    id: "bb100001-0000-4000-8000-000000000001",
    nivel: "B1",
    titulo: "Who, Whom or Whose?",
    descricao: "Domine a diferença entre sujeito, objeto de preposição e posse em perguntas e frases.",
    instrucoes: "Preencha a lacuna escolhendo who, whom ou whose.",
    questoes: [
      {
        enunciado: "With ___ did the coordinator discuss the updated syllabus?",
        opcoes: ["who", "whom", "whose"],
        corretaIdx: 1,
        explicacao: "Logo após preposição ('With'), o pronome objeto formal correto é 'whom'.",
      },
      {
        enunciado: "___ laptop was left plugged in next to the projector?",
        opcoes: ["Whom", "Who", "Whose"],
        corretaIdx: 2,
        explicacao: "'Whose' indica posse: queremos saber a quem pertence o notebook.",
      },
      {
        enunciado: "Would you mind telling me ___ answered the client's message first?",
        opcoes: ["who", "whom", "whose"],
        corretaIdx: 0,
        explicacao: "Quem realizou a ação de responder ('answered') é o sujeito; logo, usa-se 'who'.",
      },
      {
        enunciado: "The colleague to ___ I forwarded the contract replied immediately.",
        opcoes: ["whose", "whom", "who"],
        corretaIdx: 1,
        explicacao: "Após a preposição 'to' em oração relativa ('to whom I forwarded'), usa-se 'whom'.",
      },
      {
        enunciado: "___ backpack is resting beside the reception desk?",
        opcoes: ["Whose", "Whom", "Who"],
        corretaIdx: 0,
        explicacao: "Para perguntar de quem é a mochila (posse), usa-se 'Whose'.",
      },
      {
        enunciado: "Do you happen to know ___ organized the charity concert?",
        opcoes: ["whom", "whose", "who"],
        corretaIdx: 2,
        explicacao: "O termo funciona como sujeito do verbo 'organized', exigindo 'who'.",
      },
      {
        enunciado: "The candidate for ___ we reserved the afternoon slot just arrived.",
        opcoes: ["who", "whom", "whose"],
        corretaIdx: 1,
        explicacao: "Depois da preposição 'for' ('for whom we reserved'), usa-se 'whom'.",
      },
      {
        enunciado: "We interviewed an engineer ___ solar project won three awards.",
        opcoes: ["whose", "who", "whom"],
        corretaIdx: 0,
        explicacao: "'Whose' conecta o engenheiro ao projeto que pertence a ele ('his/her solar project').",
      },
      {
        enunciado: "From ___ did you borrow that illustrated grammar guide?",
        opcoes: ["who", "whose", "whom"],
        corretaIdx: 2,
        explicacao: "Após a preposição 'From', emprega-se a forma objeto 'whom'.",
      },
      {
        enunciado: "___ is taking notes during today's product review?",
        opcoes: ["Whom", "Whose", "Who"],
        corretaIdx: 2,
        explicacao: "Perguntando quem é o sujeito que executa a ação ('is taking notes'), usa-se 'Who'.",
      },
    ],
  },

  // ── B1 (2) ─────────────────────────────────────────────────────────────────
  {
    id: "bb100002-0000-4000-8000-000000000002",
    nivel: "B1",
    titulo: "Present Perfect vs. Past Simple",
    descricao: "Escolha entre ações conectadas ao presente e eventos fechados no passado.",
    instrucoes: "Complete cada frase com o tempo verbal ou marcador adequado.",
    questoes: [
      {
        enunciado: "Clara ___ in Lisbon since 2022, and she enjoys the coastal lifestyle.",
        opcoes: ["lived", "has lived", "is live"],
        corretaIdx: 1,
        explicacao: "Ação iniciada no passado que continua até agora ('since 2022') pede Present Perfect.",
      },
      {
        enunciado: "Have you checked the revised flight schedule ___?",
        opcoes: ["yet", "already", "since"],
        corretaIdx: 0,
        explicacao: "No final de perguntas no Present Perfect significando 'já', usa-se 'yet'.",
      },
      {
        enunciado: "We ___ that documentary two months ago in our film club.",
        opcoes: ["have watched", "watched", "watch"],
        corretaIdx: 1,
        explicacao: "Com marcador de tempo passado definido ('two months ago'), usa-se Past Simple.",
      },
      {
        enunciado: "I've studied Japanese ___ nearly three years without skipping a week.",
        opcoes: ["since", "during", "for"],
        corretaIdx: 2,
        explicacao: "Para indicar duração ('nearly three years'), usamos 'for', e não 'since'.",
      },
      {
        enunciado: "No need to call the supplier — Tomas has ___ sent the confirmation.",
        opcoes: ["already", "yet", "ever"],
        corretaIdx: 0,
        explicacao: "'Already' aparece em frases afirmativas indicando que algo ocorreu antes do esperado.",
      },
      {
        enunciado: "___ you ever tried making sourdough bread from scratch?",
        opcoes: ["Did", "Have", "Were"],
        corretaIdx: 1,
        explicacao: "Experiências de vida sem data definida ('ever') pedem 'Have you ever...'.",
      },
      {
        enunciado: "My uncle ___ from his job as a school principal last December.",
        opcoes: ["has retired", "retired", "retires"],
        corretaIdx: 1,
        explicacao: "'Last December' situa o evento totalmente no passado; usa-se 'retired'.",
      },
      {
        enunciado: "The train hasn't left the platform ___, so we still have time.",
        opcoes: ["already", "just", "yet"],
        corretaIdx: 2,
        explicacao: "Em frases negativas significando 'ainda', usa-se 'yet' no final da oração.",
      },
      {
        enunciado: "They have known each other ___ their first semester at university.",
        opcoes: ["for", "since", "ago"],
        corretaIdx: 1,
        explicacao: "Como indicamos o ponto exato de início ('their first semester'), usa-se 'since'.",
      },
      {
        enunciado: "Look at the floor — someone has ___ spilled coffee near the printer.",
        opcoes: ["just", "yet", "ago"],
        corretaIdx: 0,
        explicacao: "'Just' com Present Perfect indica algo que acabou de acontecer há instantes.",
      },
    ],
  },

  // ── B2 (1) ─────────────────────────────────────────────────────────────────
  {
    id: "bb200001-0000-4000-8000-000000000001",
    nivel: "B2",
    titulo: "Conditionals: Zero, First, Second & Third",
    descricao: "Pratique hipóteses reais, improváveis e situações passadas não realizadas.",
    instrucoes: "Escolha a estrutura condicional coerente com o restante da frase.",
    questoes: [
      {
        enunciado: "If I had checked the weather forecast, I ___ a waterproof jacket.",
        opcoes: ["would bring", "would have brought", "brought"],
        corretaIdx: 1,
        explicacao: "Third Conditional: condição irreal no passado ('had checked') pede 'would have + particípio'.",
      },
      {
        enunciado: "Unless we leave the hotel right now, we ___ the early ferry.",
        opcoes: ["will miss", "would miss", "missed"],
        corretaIdx: 0,
        explicacao: "First Conditional com 'Unless' + presente simples pede futuro ('will miss') para resultado real.",
      },
      {
        enunciado: "If my studio were closer to downtown, I ___ walk to work every morning.",
        opcoes: ["will", "would", "can"],
        corretaIdx: 1,
        explicacao: "Second Conditional ('were' no passado hipotético) combina com 'would + verbo base'.",
      },
      {
        enunciado: "Whenever you heat water to 100 degrees Celsius at sea level, it ___.",
        opcoes: ["boils", "boiled", "would boil"],
        corretaIdx: 0,
        explicacao: "Zero Conditional (fatos científicos/gerais) usa Present Simple em ambas as orações.",
      },
      {
        enunciado: "She wouldn't have missed the announcement if she ___ attention.",
        opcoes: ["paid", "would pay", "had paid"],
        corretaIdx: 2,
        explicacao: "Resultado passado ('wouldn't have missed') exige Past Perfect ('had paid') na cláusula 'if'.",
      },
      {
        enunciado: "Provided that the clients ___ the draft today, we can print tomorrow.",
        opcoes: ["approve", "approved", "will approve"],
        corretaIdx: 0,
        explicacao: "Após conectivos condicionais ('Provided that') com sentido futuro, usa-se o presente simples.",
      },
      {
        enunciado: "What would you say if they ___ you to lead the Lisbon branch?",
        opcoes: ["offer", "offered", "had offered"],
        corretaIdx: 1,
        explicacao: "A pergunta usa 'would you say' (Second Conditional), pedindo Past Simple ('offered').",
      },
      {
        enunciado: "If you ___ any technical trouble during the webinar, click the help icon.",
        opcoes: ["will have", "had", "have"],
        corretaIdx: 2,
        explicacao: "Imperativo na oração principal ('click') combina com Present Simple na condição ('If you have').",
      },
      {
        enunciado: "He might have caught the earlier flight if his taxi ___ on time.",
        opcoes: ["arrived", "had arrived", "would arrive"],
        corretaIdx: 1,
        explicacao: "'Might have caught' expressa hipótese passada (Third Conditional), pedindo 'had arrived'.",
      },
      {
        enunciado: "As long as everyone ___ the checklist, the launch will run smoothly.",
        opcoes: ["follows", "followed", "will follow"],
        corretaIdx: 0,
        explicacao: "'As long as' introduz condição real no presente para um resultado futuro ('will run').",
      },
    ],
  },

  // ── B2 (2) ─────────────────────────────────────────────────────────────────
  {
    id: "bb200002-0000-4000-8000-000000000002",
    nivel: "B2",
    titulo: "Modals of Deduction & Past Criticism",
    descricao: "Expresse certeza, possibilidade e arrependimento no passado com verbos modais.",
    instrucoes: "Selecione o modal que traduz melhor a dedução lógica da frase.",
    questoes: [
      {
        enunciado: "All the office lights are off and the door is locked; everyone ___ gone home.",
        opcoes: ["must have", "should have", "can't have"],
        corretaIdx: 0,
        explicacao: "'Must have + particípio' expressa dedução lógica forte sobre algo que certamente aconteceu.",
      },
      {
        enunciado: "That ___ be Rafael at the gate — he is currently in a meeting in Madrid.",
        opcoes: ["mustn't", "can't", "shouldn't"],
        corretaIdx: 1,
        explicacao: "Para impossibilidade lógica no presente ('não pode ser'), usa-se 'can't', nunca 'mustn't'.",
      },
      {
        enunciado: "You ___ told me earlier that the presentation moved to Room B!",
        opcoes: ["must have", "can't have", "could have"],
        corretaIdx: 2,
        explicacao: "'Could have + particípio' é usado para apontar que alguém teve a chance de agir diferente.",
      },
      {
        enunciado: "Look at the wet pavement — it ___ rained heavily overnight.",
        opcoes: ["must have", "would have", "shall have"],
        corretaIdx: 0,
        explicacao: "Evidência clara no presente ('wet pavement') leva à dedução 'must have rained'.",
      },
      {
        enunciado: "We ___ booked the train tickets sooner; now only expensive seats remain.",
        opcoes: ["might", "should have", "must have"],
        corretaIdx: 1,
        explicacao: "'Should have + particípio' expressa arrependimento ou crítica construtiva sobre o passado.",
      },
      {
        enunciado: "I'm not completely sure, but Elena ___ still be working on the translation.",
        opcoes: ["might", "must", "can't"],
        corretaIdx: 0,
        explicacao: "Como há dúvida ('not completely sure'), usamos 'might' para possibilidade.",
      },
      {
        enunciado: "He ___ forgotten about our call — I reminded him just ten minutes ago.",
        opcoes: ["must have", "shouldn't have", "can't have"],
        corretaIdx: 2,
        explicacao: "'Can't have + particípio' expressa descrença lógica ('é impossível que tenha esquecido').",
      },
      {
        enunciado: "You ___ brought a paper copy; the whole form is digital now.",
        opcoes: ["needn't have", "mustn't have", "wouldn't have"],
        corretaIdx: 0,
        explicacao: "'Needn't have + particípio' indica algo feito no passado que não era necessário.",
      },
      {
        enunciado: "They left an hour ago with light traffic, so they ___ arrive any minute now.",
        opcoes: ["ought", "should", "had to"],
        corretaIdx: 1,
        explicacao: "'Should' expressa expectativa razoável de que algo aconteça conforme previsto.",
      },
      {
        enunciado: "She ___ spoken to the wrong department, which explains why nobody replied.",
        opcoes: ["may have", "mustn't have", "couldn't"],
        corretaIdx: 0,
        explicacao: "'May have + particípio' apresenta uma explicação provável para um fato passado.",
      },
    ],
  },

  // ── C1 (1) ─────────────────────────────────────────────────────────────────
  {
    id: "cc100001-0000-4000-8000-000000000001",
    nivel: "C1",
    titulo: "Negative Inversion & Emphatic Structures",
    descricao: "Domine inversões formais com adverbiais negativos para ênfase e estilo avançado.",
    instrucoes: "Escolha a ordem correta do verbo auxiliar após expressões negativas iniciais.",
    questoes: [
      {
        enunciado: "Not only ___ the project ahead of schedule, but she also trimmed costs.",
        opcoes: ["she finished", "did she finish", "finished she"],
        corretaIdx: 1,
        explicacao: "Quando 'Not only' inicia a frase, ocorre inversão sujeito-auxiliar: 'did she finish'.",
      },
      {
        enunciado: "Hardly ___ the boarding area when our flight was called.",
        opcoes: ["had we reached", "we had reached", "did we reached"],
        corretaIdx: 0,
        explicacao: "'Hardly... when' no início da oração pede inversão com Past Perfect: 'had we reached'.",
      },
      {
        enunciado: "Never before ___ such remarkable acoustic clarity in a small hall.",
        opcoes: ["I have heard", "have I heard", "did I heard"],
        corretaIdx: 1,
        explicacao: "'Never before' na posição inicial exige inversão do auxiliar 'have' antes do sujeito 'I'.",
      },
      {
        enunciado: "Seldom ___ a policy update receive unanimous praise from every department.",
        opcoes: ["does", "do", "is"],
        corretaIdx: 0,
        explicacao: "Com o advérbio negativo 'Seldom' no início e sujeito singular ('a policy update'), usa-se 'does'.",
      },
      {
        enunciado: "Under no circumstances ___ confidential client data on personal drives.",
        opcoes: ["employees must store", "must store employees", "must employees store"],
        corretaIdx: 2,
        explicacao: "Após 'Under no circumstances', inverte-se o modal ('must') com o sujeito ('employees').",
      },
      {
        enunciado: "Little ___ that the quiet cafe would soon become their main studio.",
        opcoes: ["did they know", "they knew", "knew they"],
        corretaIdx: 0,
        explicacao: "'Little' com sentido negativo ('nem imaginavam') inicia a inversão 'did they know'.",
      },
      {
        enunciado: "No sooner had the keynote ended ___ attendees gathered near the stage.",
        opcoes: ["when", "than", "that"],
        corretaIdx: 1,
        explicacao: "A correlação fixa obrigatória de 'No sooner...' é sempre com 'than' (e não 'when').",
      },
      {
        enunciado: "Only after reading the appendix ___ the subtle flaw in the calculation.",
        opcoes: ["he noticed", "did he notice", "noticed he"],
        corretaIdx: 1,
        explicacao: "Em expressões com 'Only after...', a inversão ocorre na oração principal ('did he notice').",
      },
      {
        enunciado: "Scarcely ___ to rain when the outdoor crew covered all the instruments.",
        opcoes: ["it had begun", "did it began", "had it begun"],
        corretaIdx: 2,
        explicacao: "'Scarcely' funciona como 'Hardly', invertendo para 'had it begun'.",
      },
      {
        enunciado: "At no point ___ to compromise the safety checks for faster delivery.",
        opcoes: ["the team agreed", "did the team agree", "was agreed the team"],
        corretaIdx: 1,
        explicacao: "'At no point' no início da oração obriga a inversão 'did the team agree'.",
      },
    ],
  },

  // ── C1 (2) ─────────────────────────────────────────────────────────────────
  {
    id: "cc100002-0000-4000-8000-000000000002",
    nivel: "C1",
    titulo: "Mixed Conditionals, Wishes & Unreal Past",
    descricao: "Combine tempos passados e presentes em hipóteses mistas, desejos e inversões condicionais.",
    instrucoes: "Complete as frases avaliando a relação temporal entre hipótese e consequência.",
    questoes: [
      {
        enunciado: "If Marcos had accepted that fellowship in 2023, he ___ in Vienna now.",
        opcoes: ["would have lived", "would be living", "is living"],
        corretaIdx: 1,
        explicacao: "Mixed Conditional: condição passada ('had accepted') com consequência presente ('now' -> 'would be living').",
      },
      {
        enunciado: "I wish I ___ more attention during last year's financial modeling seminar.",
        opcoes: ["had paid", "paid", "would pay"],
        corretaIdx: 0,
        explicacao: "Para lamentar algo que não fizemos no passado após 'I wish', usa-se Past Perfect ('had paid').",
      },
      {
        enunciado: "___ her calm leadership during the outage, we would have lost key records.",
        opcoes: ["Had it not been for", "Were it not to", "If there wasn't for"],
        corretaIdx: 0,
        explicacao: "'Had it not been for...' equivale a 'If it hadn't been for...' em registro culto.",
      },
      {
        enunciado: "If she weren't so afraid of public speaking, she ___ applied for that panel.",
        opcoes: ["will have", "would have", "would"],
        corretaIdx: 1,
        explicacao: "Traço permanente no presente ('weren't') afetando uma decisão passada ('would have applied').",
      },
      {
        enunciado: "It's high time we ___ our backup protocol before the quarterly audit.",
        opcoes: ["upgrade", "will upgrade", "upgraded"],
        corretaIdx: 2,
        explicacao: "A estrutura 'It's high time + sujeito' exige verbo no Past Simple ('upgraded') com sentido atual.",
      },
      {
        enunciado: "___ the board to reject the proposal today, we have a leaner alternative ready.",
        opcoes: ["Were", "Had", "Should"],
        corretaIdx: 0,
        explicacao: "Inversão da Second Conditional formal com infinitivo ('Were the board to reject...').",
      },
      {
        enunciado: "If only you ___ stop interrupting while the candidate finishes her point.",
        opcoes: ["will", "would", "did"],
        corretaIdx: 1,
        explicacao: "'If only + sujeito + would' expressa desejo ou pedido enfático de mudança de comportamento.",
      },
      {
        enunciado: "I'd rather you ___ the final figures until legal counsel reviews them.",
        opcoes: ["didn't publish", "don't publish", "haven't published"],
        corretaIdx: 0,
        explicacao: "Quando o sujeito muda após 'would rather' ('you'), o verbo fica no Past Simple ('didn't publish').",
      },
      {
        enunciado: "Suppose they ___ us an extra two weeks; how would we reorganize the sprint?",
        opcoes: ["grant", "granted", "had granted"],
        corretaIdx: 1,
        explicacao: "'Suppose' seguido de consequência com 'would' pede Past Simple ('granted').",
      },
      {
        enunciado: "___ you notice any discrepancy in the invoice, please notify accounting.",
        opcoes: ["Should", "Had", "Were"],
        corretaIdx: 0,
        explicacao: "'Should you notice...' equivale formalmente a 'If you should happen to notice...'.",
      },
    ],
  },

  // ── C2 (1) ─────────────────────────────────────────────────────────────────
  {
    id: "cc200001-0000-4000-8000-000000000001",
    nivel: "C2",
    titulo: "Subjunctive, Cleft Sentences & Syntax Precision",
    descricao: "Refinamento sintático em inglês avançado com subjuntivo formal e frases clivadas.",
    instrucoes: "Escolha a construção gramatical mais precisa para o nível C2.",
    questoes: [
      {
        enunciado: "The ethics committee insisted that every participant ___ informed in writing.",
        opcoes: ["was", "be", "is"],
        corretaIdx: 1,
        explicacao: "O subjuntivo mandativo após verbos como 'insist that' utiliza o infinitivo sem 'to' ('be').",
      },
      {
        enunciado: "It was only after cross-checking both ledgers ___ the auditor caught the gap.",
        opcoes: ["that", "when", "which"],
        corretaIdx: 0,
        explicacao: "Em frases clivadas ('It was only after...'), o conector canônico é 'that', evitando 'when'.",
      },
      {
        enunciado: "Strange ___ it may seem, stepping away from the problem often yields clarity.",
        opcoes: ["even", "as", "despite"],
        corretaIdx: 1,
        explicacao: "A construção concessiva avançada 'Adjetivo + as + sujeito + verbo' significa 'por mais estranho que pareça'.",
      },
      {
        enunciado: "It is imperative that the director ___ present when the treaty is signed.",
        opcoes: ["remain", "remains", "remained"],
        corretaIdx: 0,
        explicacao: "Após adjetivos de urgência/necessidade ('It is imperative that'), usa-se o subjuntivo ('remain').",
      },
      {
        enunciado: "What surprised the reviewers most ___ not the conclusion, but the method.",
        opcoes: ["were", "was", "did"],
        corretaIdx: 1,
        explicacao: "Em pseudoclivadas com 'What...', o predicativo singular ('not the conclusion') concorda com 'was'.",
      },
      {
        enunciado: "___ as she tried to remain impartial, her enthusiasm for the design showed.",
        opcoes: ["Much", "Hard", "Even"],
        corretaIdx: 0,
        explicacao: "A expressão idiomática formal de concessão é 'Much as + sujeito + verb' ('por mais que').",
      },
      {
        enunciado: "We drafted the clause early, lest the ambiguity ___ misread by partners.",
        opcoes: ["be", "is", "would be"],
        corretaIdx: 0,
        explicacao: "A conjunção formal 'lest' ('para evitar que') é seguida tradicionalmente pelo subjuntivo ('be').",
      },
      {
        enunciado: "Be that ___ it may, the committee still owes the public a transparent report.",
        opcoes: ["how", "what", "as"],
        corretaIdx: 2,
        explicacao: "A fórmula fixa em inglês formal é 'Be that as it may' ('seja como for').",
      },
      {
        enunciado: "All ___ she ever asked for was an honest assessment of the manuscript.",
        opcoes: ["what", "that", "which"],
        corretaIdx: 1,
        explicacao: "Com 'All' no sentido de 'a única coisa', usa-se 'that' (ou elipse), nunca 'what'.",
      },
      {
        enunciado: "Far ___ it from me to question your data, yet one variable looks incomplete.",
        opcoes: ["be", "is", "was"],
        corretaIdx: 0,
        explicacao: "'Far be it from me to...' é uma expressão subjuntiva consagrada de polidez formal.",
      },
    ],
  },

  // ── C2 (2) ─────────────────────────────────────────────────────────────────
  {
    id: "cc200002-0000-4000-8000-000000000002",
    nivel: "C2",
    titulo: "Formal Register & Prepositional Precision",
    descricao: "Colocações preposicionais, conectivos cultos e regência verbal de alta precisão.",
    instrucoes: "Selecione o item que garante naturalidade e exatidão em registro culto.",
    questoes: [
      {
        enunciado: "Her monograph is remarkably devoid ___ unnecessary academic jargon.",
        opcoes: ["from", "of", "with"],
        corretaIdx: 1,
        explicacao: "O adjetivo 'devoid' rege obrigatoriamente a preposição 'of' ('desprovido de').",
      },
      {
        enunciado: "The panel endorsed the reform, ___ minor reservations over the timeline.",
        opcoes: ["notwithstanding", "despite of", "albeit of"],
        corretaIdx: 0,
        explicacao: "'Notwithstanding' atua como preposição formal ('não obstante'); 'despite' e 'albeit' não levam 'of'.",
      },
      {
        enunciado: "The newly released memo seems completely at odds ___ last month's statement.",
        opcoes: ["against", "to", "with"],
        corretaIdx: 2,
        explicacao: "A colocação idiomática fixa é 'at odds with' ('em desacordo com').",
      },
      {
        enunciado: "Such reckless speculation is wholly incompatible ___ rigorous journalism.",
        opcoes: ["to", "with", "for"],
        corretaIdx: 1,
        explicacao: "'Incompatible' rege tradicionalmente a preposição 'with'.",
      },
      {
        enunciado: "The curator attributed the painting's survival ___ a forgotten cellar vault.",
        opcoes: ["to", "on", "with"],
        corretaIdx: 0,
        explicacao: "O verbo 'attribute something to' exige a preposição 'to'.",
      },
      {
        enunciado: "We must refrain ___ drawing sweeping conclusions from a tiny sample.",
        opcoes: ["of", "against", "from"],
        corretaIdx: 2,
        explicacao: "'Refrain from + -ing' é a regência correta para 'abster-se de'.",
      },
      {
        enunciado: "Her concise opening remarks set a tone conducive ___ constructive dialogue.",
        opcoes: ["for", "to", "with"],
        corretaIdx: 1,
        explicacao: "O adjetivo formal 'conducive' ('propício a') combina sempre com 'to'.",
      },
      {
        enunciado: "The spokesperson distanced herself ___ the unverified figures circulated online.",
        opcoes: ["of", "against", "from"],
        corretaIdx: 2,
        explicacao: "'Distance oneself from' usa 'from' para indicar afastamento ou dissociação.",
      },
      {
        enunciado: "___ the intricate footnotes, the argument remains remarkably accessible.",
        opcoes: ["Albeit", "Notwithstanding", "Whereas"],
        corretaIdx: 1,
        explicacao: "Antes de sintagma nominal ('the intricate footnotes'), 'Notwithstanding' funciona como preposição concessiva.",
      },
      {
        enunciado: "Success in simultaneous interpreting hinges ___ sustained mental agility.",
        opcoes: ["in", "on", "at"],
        corretaIdx: 1,
        explicacao: "O verbo frasal formal 'hinge on/upon' significa 'depender crucialmente de'.",
      },
    ],
  },
];

async function run() {
  console.log(`Semeadura do Pacote Grammar CEFR (A1–C2): ${DRILLS.length} exercícios...`);

  const nowIso = new Date().toISOString();

  for (const drill of DRILLS) {
    const questoesJson = drill.questoes.map((q, qIdx) => {
      const qNum = qIdx + 1;
      const alts = q.opcoes.map((texto, altIdx) => ({
        id: `${drill.id.slice(0, 8)}-q${qNum}-alt${altIdx + 1}`,
        texto,
        ordem: altIdx + 1,
      }));
      return {
        id: `${drill.id.slice(0, 8)}-q${qNum}`,
        enunciado: q.enunciado,
        ordem: qNum,
        pontos: 1,
        alternativaCorretaId: alts[q.corretaIdx].id,
        explicacao: q.explicacao,
        alternativas: alts,
      };
    });

    const payload = {
      id: drill.id,
      titulo: drill.titulo,
      descricao: drill.descricao,
      instrucoes: drill.instrucoes,
      tipo: "multipla_escolha",
      nivel: drill.nivel,
      categoria: "Grammar",
      texto_conteudo: null,
      audio_url: null,
      audio_nome: null,
      audio_duracao_segundos: null,
      audio_status: "manual",
      audio_is_ia: false,
      conteudo_gerado_por_ia: false,
      questoes: questoesJson,
      vocabulario_destacado: [],
      destino_tipo: "geral",
      destino_turma_id: null,
      destino_aluno_id: null,
      professor_id: PROFESSOR_ID,
      professor_nome: PROFESSOR_NOME,
      status: "publicado",
      nota_maxima: 10,
      nota_minima_aprovacao: 7,
      politica_gabarito: "imediato",
      tempo_estimado_minutos: 8,
      limite_tentativas: 5,
      data_publicacao: nowIso,
      versao: 1,
      updated_at: nowIso,
    };

    const { error } = await supabase
      .from("exercicios_interativos")
      .upsert(payload, { onConflict: "id" });

    if (error) {
      console.error(`Erro ao inserir [${drill.nivel}] ${drill.titulo}:`, error.message);
      process.exit(1);
    }

    console.log(`  ✅ [${drill.nivel}] ${drill.titulo} (${questoesJson.length} questões)`);
  }

  const { count } = await supabase
    .from("exercicios_interativos")
    .select("id", { count: "exact", head: true })
    .eq("categoria", "Grammar")
    .eq("status", "publicado");

  console.log(`\nConcluído! Total de exercícios na categoria 'Grammar': ${count}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
