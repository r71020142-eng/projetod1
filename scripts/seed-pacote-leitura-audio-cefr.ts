import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { computeTextHash, normalizeAudioText } from "../src/lib/audioFidelity";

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

const EDGE_TTS_BIN =
  "/Users/raypires/.gemini/antigravity/brain/a58cdfc3-defb-4b97-b470-30f53b4a770e/scratch/tts_venv/bin/edge-tts";
const TMP_AUDIO_DIR =
  "/Users/raypires/.gemini/antigravity/brain/a58cdfc3-defb-4b97-b470-30f53b4a770e/scratch/cefr_audio_tmp";

interface QuestaoSeed {
  id: string;
  tipo: "multipla_escolha";
  enunciado: string;
  pontos: number;
  alternativas: Array<{ id: string; texto: string }>;
  alternativaCorretaId: string;
  explicacao: string;
}

interface AtividadeCefrSeed {
  titulo: string;
  descricao: string;
  instrucoes: string;
  nivel: "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
  categoria: string;
  tempoEstimadoMinutos: number;
  voz: { id: string; nome: string; rate: string; velocidade: number };
  textoConteudo: string;
  dicaPedagogica: string;
  vocabularioDestacado: Array<{ termo: string; traducao: string; contexto: string }>;
  questoes: QuestaoSeed[];
}

const VOICES = {
  usFemaleSlow: {
    id: "en-US-JennyNeural",
    nome: "Jenny (US Female)",
    rate: "-12%",
    velocidade: 0.88,
  },
  usMaleSlow: {
    id: "en-US-AndrewNeural",
    nome: "Andrew (US Male)",
    rate: "-12%",
    velocidade: 0.88,
  },
  ukFemaleSlow: {
    id: "en-GB-SoniaNeural",
    nome: "Sonia (UK Female)",
    rate: "-12%",
    velocidade: 0.88,
  },
  usFemaleMed: {
    id: "en-US-JennyNeural",
    nome: "Jenny (US Female)",
    rate: "-6%",
    velocidade: 0.94,
  },
  usMaleMed: {
    id: "en-US-AndrewNeural",
    nome: "Andrew (US Male)",
    rate: "-6%",
    velocidade: 0.94,
  },
  ukMaleMed: {
    id: "en-GB-RyanNeural",
    nome: "Ryan (UK Male)",
    rate: "-6%",
    velocidade: 0.94,
  },
  usFemaleNatural: {
    id: "en-US-JennyNeural",
    nome: "Jenny (US Female)",
    rate: "+0%",
    velocidade: 1.0,
  },
  usMaleNatural: {
    id: "en-US-AndrewNeural",
    nome: "Andrew (US Male)",
    rate: "+0%",
    velocidade: 1.0,
  },
  ukFemaleNatural: {
    id: "en-GB-SoniaNeural",
    nome: "Sonia (UK Female)",
    rate: "+0%",
    velocidade: 1.0,
  },
  ukMaleNatural: {
    id: "en-GB-RyanNeural",
    nome: "Ryan (UK Male)",
    rate: "+0%",
    velocidade: 1.0,
  },
};

function makeMcq(
  prefix: string,
  enunciado: string,
  options: [string, string, string, string],
  correctIdx: 0 | 1 | 2 | 3,
  pontos: number,
  explicacao: string
): QuestaoSeed {
  const letters = ["a", "b", "c", "d"] as const;
  return {
    id: prefix,
    tipo: "multipla_escolha",
    enunciado,
    pontos,
    alternativas: options.map((texto, idx) => ({
      id: `${prefix}-${letters[idx]}`,
      texto,
    })),
    alternativaCorretaId: `${prefix}-${letters[correctIdx]}`,
    explicacao,
  };
}

const PACOTE_CEFR: AtividadeCefrSeed[] = [
  // =========================================================================
  // NÍVEL A1 — Iniciante (frases curtas, Present Simple, vocabulário cotidiano)
  // =========================================================================
  {
    titulo: "Morning Coffee at the Corner Cafe",
    descricao: "Rotina matinal simples no presente com vocabulário de cafeteria e horários.",
    instrucoes: "Ouça a narração acompanhando o texto e responda às 4 perguntas literais.",
    nivel: "A1",
    categoria: "Cotidiano",
    tempoEstimadoMinutos: 8,
    voz: VOICES.usFemaleSlow,
    textoConteudo: `Every morning, Daniel wakes up at seven o'clock. He washes his face and puts on clean clothes. At seven thirty, he leaves his small apartment and walks to the corner cafe.

The cafe is warm and quiet. A friendly woman named Carla works behind the counter. Daniel always orders one black coffee and a cheese sandwich. He sits near the window and reads the news on his phone for fifteen minutes.

At eight o'clock, Daniel thanks Carla and walks to the bus stop. His office is twenty minutes away by bus. This short morning routine helps him feel calm and ready for work.`,
    dicaPedagogica:
      "Observe os verbos na 3ª pessoa do singular no Present Simple (wakes, washes, leaves, walks, orders, sits) e as expressões de hora com 'at'.",
    vocabularioDestacado: [
      { termo: "wakes up", traducao: "acorda", contexto: "Daniel wakes up at seven o'clock." },
      { termo: "corner cafe", traducao: "cafeteria da esquina", contexto: "walks to the corner cafe." },
      { termo: "behind the counter", traducao: "atrás do balcão", contexto: "Carla works behind the counter." },
      { termo: "near the window", traducao: "perto da janela", contexto: "He sits near the window." },
      { termo: "bus stop", traducao: "ponto de ônibus", contexto: "walks to the bus stop." },
    ],
    questoes: [
      makeMcq(
        "a1-coffee-q1",
        "What time does Daniel wake up every morning?",
        ["At six o'clock", "At seven o'clock", "At seven thirty", "At eight o'clock"],
        1,
        2.5,
        "A primeira frase informa diretamente: 'Daniel wakes up at seven o'clock'."
      ),
      makeMcq(
        "a1-coffee-q2",
        "What does Daniel always order at the cafe?",
        [
          "Tea and chocolate cake",
          "Orange juice and fruit",
          "One black coffee and a cheese sandwich",
          "Cold milk and toast",
        ],
        2,
        2.5,
        "No segundo parágrafo, lemos que Daniel sempre pede 'one black coffee and a cheese sandwich'."
      ),
      makeMcq(
        "a1-coffee-q3",
        "Who works behind the counter?",
        ["Daniel", "His sister", "A woman named Carla", "The bus driver"],
        2,
        2.5,
        "O texto apresenta Carla: 'A friendly woman named Carla works behind the counter'."
      ),
      makeMcq(
        "a1-coffee-q4",
        "How does Daniel go to his office?",
        ["By car", "By bus", "By train", "On foot"],
        1,
        2.5,
        "O último parágrafo diz: 'His office is twenty minutes away by bus'."
      ),
    ],
  },
  {
    titulo: "The Saturday Street Market",
    descricao: "Compras simples de frutas, flores e pães em uma feira de bairro.",
    instrucoes: "Leia e ouça o texto devagar. Depois, escolha a resposta correta para cada item.",
    nivel: "A1",
    categoria: "Cotidiano",
    tempoEstimadoMinutos: 8,
    voz: VOICES.ukFemaleSlow,
    textoConteudo: `Every Saturday morning, there is a street market near Laura's house. The market opens at eight and closes at one in the afternoon. Many neighbors go there with big cloth bags.

Laura likes to buy fresh food at the market. First, she visits the fruit stand. She buys red apples, yellow bananas, and sweet oranges. Next, she stops at a small bakery table and chooses two loaves of brown bread.

Sometimes Laura also buys fresh flowers for her kitchen table. The prices are good, and the sellers are always polite. Laura loves Saturday mornings because the market is colorful and lively.`,
    dicaPedagogica:
      "Note o uso de 'there is' para existência no singular e conectores simples de sequência como 'First' e 'Next'.",
    vocabularioDestacado: [
      { termo: "street market", traducao: "feira livre", contexto: "there is a street market near Laura's house." },
      { termo: "neighbors", traducao: "vizinhos", contexto: "Many neighbors go there." },
      { termo: "cloth bags", traducao: "sacolas de pano", contexto: "with big cloth bags." },
      { termo: "loaves of bread", traducao: "pães (unidades/formas)", contexto: "chooses two loaves of brown bread." },
      { termo: "polite", traducao: "educados", contexto: "the sellers are always polite." },
    ],
    questoes: [
      makeMcq(
        "a1-market-q1",
        "When does the street market open?",
        ["On Friday night", "Every Saturday at eight", "On Sunday at noon", "Every Monday at nine"],
        1,
        2.5,
        "O texto diz: 'Every Saturday morning... The market opens at eight'."
      ),
      makeMcq(
        "a1-market-q2",
        "Which fruits does Laura buy first?",
        [
          "Grapes and pears",
          "Apples, bananas, and oranges",
          "Melons and lemons",
          "Strawberries and peaches",
        ],
        1,
        2.5,
        "Na barraca de frutas ela compra 'red apples, yellow bananas, and sweet oranges'."
      ),
      makeMcq(
        "a1-market-q3",
        "Where does Laura put the fresh flowers she sometimes buys?",
        ["In her bedroom", "In her garden", "On her kitchen table", "At her office"],
        2,
        2.5,
        "O terceiro parágrafo afirma: 'buys fresh flowers for her kitchen table'."
      ),
      makeMcq(
        "a1-market-q4",
        "Why does Laura love Saturday mornings?",
        [
          "Because she stays in bed all day",
          "Because the market is colorful and lively",
          "Because her house is very quiet",
          "Because she works at the bakery",
        ],
        1,
        2.5,
        "A frase final explica: 'because the market is colorful and lively'."
      ),
    ],
  },
  {
    titulo: "Lucas and His Two Pets",
    descricao: "Descrição simples da casa, da família e dos animais de estimação de Lucas.",
    instrucoes: "Acompanhe o áudio e identifique os detalhes principais sobre Lucas e seus animais.",
    nivel: "A1",
    categoria: "Cotidiano",
    tempoEstimadoMinutos: 8,
    voz: VOICES.usMaleSlow,
    textoConteudo: `Lucas lives in a bright green house with his parents and his younger sister, Sofia. They have a small garden in front of the house. In the garden, there are three tall trees and many blue flowers.

Lucas has two pets: a brown dog namedMax and a white cat named Luna. Max is very energetic. Every afternoon, Lucas takes Max to the park to run and play with a yellow ball. Luna prefers to stay inside. She sleeps on the sofa near Sofia's books.

In the evening, the whole family eats dinner together in the dining room. Both pets wait quietly under the table until dinner is over.`,
    dicaPedagogica:
      "Atenção às preposições de lugar básicas: 'in front of', 'to the park', 'on the sofa', 'under the table'.",
    vocabularioDestacado: [
      { termo: "younger sister", traducao: "irmã mais nova", contexto: "his parents and his younger sister, Sofia." },
      { termo: "in front of", traducao: "em frente a", contexto: "a small garden in front of the house." },
      { termo: "energetic", traducao: "cheio de energia", contexto: "Max is very energetic." },
      { termo: "prefers", traducao: "prefere", contexto: "Luna prefers to stay inside." },
      { termo: "under the table", traducao: "embaixo da mesa", contexto: "wait quietly under the table." },
    ],
    questoes: [
      makeMcq(
        "a1-pets-q1",
        "Who does Lucas live with?",
        [
          "His grandparents",
          "His parents and his younger sister",
          "Two university friends",
          "He lives alone",
        ],
        1,
        2.5,
        "Logo no início: 'Lucas lives in a bright green house with his parents and his younger sister, Sofia'."
      ),
      makeMcq(
        "a1-pets-q2",
        "What does Max like to do in the park?",
        ["Sleep on a bench", "Run and play with a yellow ball", "Climb tall trees", "Eat grass"],
        1,
        2.5,
        "Lucas leva Max ao parque 'to run and play with a yellow ball'."
      ),
      makeMcq(
        "a1-pets-q3",
        "Where does Luna sleep?",
        ["In the garden", "Under the bed", "On the sofa", "In the kitchen"],
        2,
        2.5,
        "Sobre a gata Luna: 'She sleeps on the sofa near Sofia's books'."
      ),
      makeMcq(
        "a1-pets-q4",
        "What do Max and Luna do while the family eats dinner?",
        [
          "They bark loudly",
          "They wait quietly under the table",
          "They run outside",
          "They play with Sofia",
        ],
        1,
        2.5,
        "A última frase mostra: 'Both pets wait quietly under the table until dinner is over'."
      ),
    ],
  },

  // =========================================================================
  // NÍVEL A2 — Básico (Past Simple, comparativos, planos futuros simples)
  // =========================================================================
  {
    titulo: "A Rainy Train Trip to Brighton",
    descricao: "Relato no passado sobre uma viagem de trem com mudança de planos por causa do tempo.",
    instrucoes: "Leia a história no Past Simple, ouça a narração e responda às questões.",
    nivel: "A2",
    categoria: "Viagens",
    tempoEstimadoMinutos: 10,
    voz: VOICES.ukMaleMed,
    textoConteudo: `Last month, Pedro and his friend Maya decided to visit Brighton for the day. They bought their train tickets online because it was cheaper than buying them at the station. Their train left London at nine fifteen and arrived about an hour later.

When they walked out of the station, gray clouds covered the sky. Ten minutes later, it started to rain. At first, they felt disappointed because they wanted to walk along the beach. However, they soon found a good alternative.

They spent the morning inside the Royal Pavilion, a historic palace with colorful rooms. For lunch, they ate warm fish and chips at a cozy restaurant near the pier. By two o'clock, the rain stopped, and the sun appeared. They finally walked by the sea and took great photos before taking the evening train back.`,
    dicaPedagogica:
      "Repare nos verbos irregulares do Past Simple usados em narrativas de viagem: bought, left, found, spent, ate, took.",
    vocabularioDestacado: [
      { termo: "cheaper than", traducao: "mais barato que", contexto: "it was cheaper than buying them at the station." },
      { termo: "disappointed", traducao: "desapontados / frustrados", contexto: "they felt disappointed because it started to rain." },
      { termo: "cozy", traducao: "aconchegante", contexto: "at a cozy restaurant near the pier." },
      { termo: "along the beach", traducao: "ao longo da praia", contexto: "walk along the beach." },
      { termo: "by two o'clock", traducao: "por volta das duas horas", contexto: "By two o'clock, the rain stopped." },
    ],
    questoes: [
      makeMcq(
        "a2-train-q1",
        "Why did Pedro and Maya buy their train tickets online?",
        [
          "Because the station was closed",
          "Because online tickets were cheaper",
          "Because they lost their cash",
          "Because they wanted first-class seats",
        ],
        1,
        2.5,
        "O texto explica: 'because it was cheaper than buying them at the station'."
      ),
      makeMcq(
        "a2-train-q2",
        "Why did they change their morning plan?",
        [
          "The beach was closed for repairs",
          "The train arrived too late",
          "It started raining soon after they arrived",
          "Maya forgot her walking shoes",
        ],
        2,
        2.5,
        "Dez minutos após saírem da estação, começou a chover e frustrou o plano inicial da praia."
      ),
      makeMcq(
        "a2-train-q3",
        "What did they do during the rainy morning?",
        [
          "They visited a historic palace called the Royal Pavilion",
          "They went straight back to London",
          "They watched two movies at a cinema",
          "They stayed inside the train station",
        ],
        0,
        2.5,
        "Para escapar da chuva, eles passaram a manhã dentro do 'Royal Pavilion, a historic palace'."
      ),
      makeMcq(
        "a2-train-q4",
        "When did they walk by the sea?",
        [
          "Early in the morning",
          "Before eating fish and chips",
          "In the afternoon after the rain stopped",
          "They never saw the sea",
        ],
        2,
        2.5,
        "Às duas da tarde a chuva parou, o sol apareceu e eles finalmente caminharam à beira-mar."
      ),
    ],
  },
  {
    titulo: "Cooking Homemade Tacos for Friends",
    descricao: "Preparação de um jantar entre amigos usando sequência lógica e quantidades simples.",
    instrucoes: "Observe a sequência das ações e o vocabulário de cozinha durante a leitura.",
    nivel: "A2",
    categoria: "Cotidiano",
    tempoEstimadoMinutos: 10,
    voz: VOICES.usFemaleMed,
    textoConteudo: `On Friday evening, Camila invited three coworkers to her apartment for dinner. She decided to cook homemade tacos because everyone could choose their own toppings. Earlier in the afternoon, she went to the supermarket and bought tomatoes, onions, avocados, cheese, and soft corn tortillas.

At five thirty, Camila started preparing the food in her kitchen. First, she washed the vegetables and cut them into small pieces. Next, she cooked seasoned beans in a pot and mashed the avocados with lime juice and a little salt. That made a fresh guacamole!

When her friends arrived at seven, the kitchen smelled wonderful. Everyone sat around the table, built their own tacos, and talked about their week. Camila realized that simple homemade meals are often better than expensive restaurant dinners.`,
    dicaPedagogica:
      "Note os marcadores de sequência ('Earlier', 'First', 'Next') e a comparação 'better than'.",
    vocabularioDestacado: [
      { termo: "coworkers", traducao: "colegas de trabalho", contexto: "Camila invited three coworkers." },
      { termo: "homemade", traducao: "feito em casa / caseiro", contexto: "decided to cook homemade tacos." },
      { termo: "toppings", traducao: "recheios / acompanhamentos", contexto: "choose their own toppings." },
      { termo: "seasoned", traducao: "temperados", contexto: "cooked seasoned beans in a pot." },
      { termo: "mashed", traducao: "amassou", contexto: "mashed the avocados with lime juice." },
    ],
    questoes: [
      makeMcq(
        "a2-tacos-q1",
        "Why did Camila choose to make tacos for her friends?",
        [
          "Because she didn't have time to shop",
          "Because each guest could pick their own toppings",
          "Because tacos do not need any cooking",
          "Because a restaurant recommended the recipe",
        ],
        1,
        2.5,
        "Ela escolheu tacos caseiros 'because everyone could choose their own toppings'."
      ),
      makeMcq(
        "a2-tacos-q2",
        "What did she mix with the mashed avocados?",
        ["Cheese and onions", "Tomatoes and beans", "Lime juice and a little salt", "Pepper and olive oil"],
        2,
        2.5,
        "Camila amassou os abacates 'with lime juice and a little salt' para fazer guacamole."
      ),
      makeMcq(
        "a2-tacos-q3",
        "What time did her coworkers arrive?",
        ["At five thirty", "At six o'clock", "At seven o'clock", "At eight thirty"],
        2,
        2.5,
        "O terceiro parágrafo diz: 'When her friends arrived at seven'."
      ),
      makeMcq(
        "a2-tacos-q4",
        "What conclusion did Camila reach at the end of the evening?",
        [
          "Restaurants are always faster than cooking",
          "Simple homemade meals can be better than expensive restaurants",
          "She should buy frozen food next Friday",
          "Tacos are too difficult to prepare alone",
        ],
        1,
        2.5,
        "A última frase resume: 'simple homemade meals are often better than expensive restaurant dinners'."
      ),
    ],
  },
  {
    titulo: "Starting a Weekend Photography Hobby",
    descricao: "História sobre como aprender fotografia ao ar livre e comparar progresso ao longo do tempo.",
    instrucoes: "Leia e ouça atentamente como Bruno começou seu novo hobby e o que aprendeu.",
    nivel: "A2",
    categoria: "Cultura",
    tempoEstimadoMinutos: 10,
    voz: VOICES.usMaleMed,
    textoConteudo: `Six months ago, Bruno felt tired of spending all his free time looking at screens. He wanted a hobby that took him outdoors. After watching a few beginner videos online, he bought a used camera from a local shop and joined a small weekend photography group.

At the first meeting, Bruno was nervous because most members had more experience than him. His first photos were either too dark or slightly blurry. Fortunately, the group leader taught him two easy rules: look at the direction of the sunlight and take your time before pressing the button.

Now Bruno wakes up early on Sundays to photograph bridges, parks, and old buildings in better light. Next month, he is going to enter two pictures in a neighborhood art fair. Even if he does not win a prize, he enjoys noticing small details around the city.`,
    dicaPedagogica:
      "Repare na diferença entre ações passadas ('bought', 'joined', 'taught') e planos futuros com 'be going to' ('is going to enter').",
    vocabularioDestacado: [
      { termo: "outdoors", traducao: "ao ar livre", contexto: "a hobby that took him outdoors." },
      { termo: "blurry", traducao: "borradas / desfocadas", contexto: "either too dark or slightly blurry." },
      { termo: "fortunately", traducao: "felizmente", contexto: "Fortunately, the group leader taught him." },
      { termo: "is going to enter", traducao: "vai inscrever / participar com", contexto: "he is going to enter two pictures." },
      { termo: "noticing", traducao: "reparando em / percebendo", contexto: "enjoys noticing small details." },
    ],
    questoes: [
      makeMcq(
        "a2-photo-q1",
        "Why did Bruno decide to look for a new hobby?",
        [
          "He needed a job at a camera store",
          "He was tired of looking at screens all the time",
          "His doctor told him to stop walking",
          "He wanted to sell expensive photos online",
        ],
        1,
        2.5,
        "Bruno estava cansado de passar todo o tempo livre olhando para telas e queria sair de casa."
      ),
      makeMcq(
        "a2-photo-q2",
        "What problem did Bruno have with his first photos?",
        [
          "The camera battery never worked",
          "They were too dark or slightly blurry",
          "The shop sold him the wrong memory card",
          "He lost all his files at the meeting",
        ],
        1,
        2.5,
        "O segundo parágrafo relata: 'His first photos were either too dark or slightly blurry'."
      ),
      makeMcq(
        "a2-photo-q3",
        "What advice did the group leader give Bruno?",
        [
          "Buy a much newer camera immediately",
          "Take photos only inside museums",
          "Watch the sunlight direction and take his time",
          "Edit every picture in black and white",
        ],
        2,
        2.5,
        "As duas regras simples foram observar a direção da luz solar e ir com calma antes de clicar."
      ),
      makeMcq(
        "a2-photo-q4",
        "What is Bruno going to do next month?",
        [
          "Teach a course for beginners",
          "Open a local camera shop",
          "Enter two photos in a neighborhood art fair",
          "Travel abroad for a year",
        ],
        2,
        2.5,
        "No último parágrafo: 'Next month, he is going to enter two pictures in a neighborhood art fair'."
      ),
    ],
  },

  // =========================================================================
  // NÍVEL B1 — Intermediário (Present Perfect, modais, condicionais, conectores)
  // =========================================================================
  {
    titulo: "Balancing Screen Time and Sleep Quality",
    descricao: "Artigo informativo sobre hábitos digitais noturnos e estratégias práticas para dormir melhor.",
    instrucoes: "Analise causas, consequências e recomendações apresentadas no artigo antes de responder.",
    nivel: "B1",
    categoria: "Compreensão de texto",
    tempoEstimadoMinutos: 12,
    voz: VOICES.usFemaleNatural,
    textoConteudo: `Over the past decade, smartphones have changed how people relax before going to sleep. Many adults say they only plan to check one message in bed, yet they often end up scrolling through videos for almost an hour. Although this habit feels harmless, sleep researchers have found that late-night screen use affects rest in two ways.

First, bright blue light sends a confusing signal to the brain, making it believe that daytime has not ended. As a result, the body delays releasing melatonin, the natural hormone that prepares us for sleep. Second, fast-moving content and work emails keep the mind alert when it actually needs to slow down.

Fortunately, you do not have to give up technology completely to rest well. If you put your phone on a desk across the room thirty minutes before bedtime, you will avoid mindless scrolling. Replacing those final minutes with a paperback book or calm music allows your mind to switch off naturally and improves how energetic you feel the next morning.`,
    dicaPedagogica:
      "Observe o uso de Present Perfect ('have changed', 'have found') para efeitos que continuam até hoje e a 1ª condicional ('If you put..., you will avoid...').",
    vocabularioDestacado: [
      { termo: "harmless", traducao: "inofensivo", contexto: "Although this habit feels harmless..." },
      { termo: "delays", traducao: "atrasa", contexto: "the body delays releasing melatonin." },
      { termo: "give up", traducao: "abrir mão de / desistir", contexto: "you do not have to give up technology completely." },
      { termo: "mindless scrolling", traducao: "rolar a tela no piloto automático", contexto: "you will avoid mindless scrolling." },
      { termo: "switch off", traducao: "desacelerar / desligar-se", contexto: "allows your mind to switch off naturally." },
    ],
    questoes: [
      makeMcq(
        "b1-sleep-q1",
        "According to the text, what often happens when adults check 'just one message' in bed?",
        [
          "They immediately fall asleep faster",
          "They continue watching content for nearly an hour",
          "Their phones run out of battery every night",
          "They wake up earlier than planned",
        ],
        1,
        2.5,
        "O primeiro parágrafo afirma que muitos planejam ver só uma mensagem, mas acabam rolando vídeos por quase uma hora."
      ),
      makeMcq(
        "b1-sleep-q2",
        "How does bright blue light interfere with sleep?",
        [
          "It increases room temperature during the night",
          "It tricks the brain into thinking it is still daytime and delays melatonin",
          "It permanently damages eyesight within ten days",
          "It makes people hungry late at night",
        ],
        1,
        2.5,
        "A luz azul confunde o cérebro, que atrasa a liberação de melatonina."
      ),
      makeMcq(
        "b1-sleep-q3",
        "Why does the author suggest placing the phone across the room before bed?",
        [
          "To prevent mindless scrolling during the final 30 minutes",
          "To charge the phone battery more rapidly",
          "To hear the morning alarm at lower volume",
          "To test whether work emails are urgent",
        ],
        0,
        2.5,
        "Deixar o celular longe da cama 30 minutos antes evita a rolagem automática e abre espaço para relaxar."
      ),
      makeMcq(
        "b1-sleep-q4",
        "What is the overall tone of the author's advice?",
        [
          "Strict, demanding a total ban on smartphones",
          "Practical and balanced, suggesting small evening changes",
          "Skeptical that sleep research can help adults",
          "Focused solely on children and teenagers",
        ],
        1,
        2.5,
        "O autor deixa claro que não é preciso abandonar a tecnologia, bastando pequenas mudanças práticas à noite."
      ),
    ],
  },
  {
    titulo: "Working as a Tour Guide in a Historic City",
    descricao: "Experiência profissional de uma guia turística lidando com perguntas inesperadas e grupos diversos.",
    instrucoes: "Leia a entrevista resumida com Hannah e avalie os desafios e aprendizados da profissão.",
    nivel: "B1",
    categoria: "Negócios",
    tempoEstimadoMinutos: 12,
    voz: VOICES.ukFemaleNatural,
    textoConteudo: `For the past four years, Hannah has led walking tours through the old stone streets of Edinburgh. When she first started, she thought the hardest part of the job would be memorizing centuries of dates and royal names. However, she quickly realized that facts alone do not keep visitors engaged.

"People can look up dates on their phones in seconds," Hannah explains. "What they really remember is a vivid story about how ordinary citizens lived." To keep groups interested, she combines historical landmarks with surprising details about local food, architecture, and daily life in the past.

The job also requires patience and quick thinking. Sudden rainstorms, crowded streets, and unexpected questions happen almost every week. Once, a traveler asked why a particular church clock was missing a handle on its side door, something Hannah had never noticed before. Instead of guessing, she promised to research it and emailed the visitor the answer that evening. That honesty, she believes, builds genuine trust.`,
    dicaPedagogica:
      "Note o contraste introduzido por 'However' e 'Instead of', além da construção 'had never noticed before' (Past Perfect para evento anterior no passado).",
    vocabularioDestacado: [
      { termo: "landmarks", traducao: "pontos turísticos / marcos históricos", contexto: "she combines historical landmarks with surprising details." },
      { termo: "look up", traducao: "pesquisar / consultar", contexto: "People can look up dates on their phones." },
      { termo: "vivid", traducao: "vívida / envolvente", contexto: "What they really remember is a vivid story." },
      { termo: "crowded", traducao: "lotadas", contexto: "Sudden rainstorms, crowded streets..." },
      { termo: "instead of guessing", traducao: "em vez de chutar / adivinhar", contexto: "Instead of guessing, she promised to research it." },
    ],
    questoes: [
      makeMcq(
        "b1-guide-q1",
        "What did Hannah initially think would be the most difficult part of her job?",
        [
          "Walking long distances in cold weather",
          "Memorizing many historical dates and names",
          "Speaking slowly to international tourists",
          "Managing online ticket reservations",
        ],
        1,
        2.5,
        "No início, ela pensava que o mais difícil seria memorizar séculos de datas e nomes da realeza."
      ),
      makeMcq(
        "b1-guide-q2",
        "According to Hannah, what makes a walking tour memorable for visitors?",
        [
          "Receiving a printed list of every year and ruler",
          "Vivid stories about how everyday people lived",
          "Finishing the route as quickly as possible",
          "Visiting only modern shopping centers",
        ],
        1,
        2.5,
        "Hannah destaca que turistas lembram principalmente de histórias envolventes sobre a vida das pessoas comuns."
      ),
      makeMcq(
        "b1-guide-q3",
        "How did Hannah handle the unexpected question about the church door?",
        [
          "She invented an amusing explanation",
          "She ignored the traveler and continued walking",
          "She admitted she didn't know, researched it, and sent an email later",
          "She asked another tourist in the group to answer",
        ],
        2,
        2.5,
        "Em vez de adivinhar, ela pesquisou e enviou a resposta por e-mail na mesma noite."
      ),
      makeMcq(
        "b1-guide-q4",
        "Which qualities does Hannah say are important for a tour guide?",
        [
          "Patience, quick thinking, and honesty",
          "Strict silence and formal clothing",
          "Academic degrees in architecture only",
          "Avoiding questions from curious travelers",
        ],
        0,
        2.5,
        "O último parágrafo cita diretamente paciência, raciocínio rápido e honestidade para gerar confiança."
      ),
    ],
  },
  {
    titulo: "How Community Gardens Transform Neighborhoods",
    descricao: "Reportagem acessível sobre hortas comunitárias urbanas e seus benefícios sociais e ambientais.",
    instrucoes: "Ouça a reportagem e analise de que forma terrenos vazios mudam a rotina de um bairro.",
    nivel: "B1",
    categoria: "Cultura",
    tempoEstimadoMinutos: 12,
    voz: VOICES.usMaleNatural,
    textoConteudo: `In many growing cities, empty lots between apartment buildings often gather trash and attract little attention. Over the last few years, however, residents in several neighborhoods have turned these neglected spaces into thriving community gardens.

Starting a shared garden takes more than seeds and water. Volunteers first have to clear old bricks, test the soil to make sure it is safe for growing vegetables, and organize a fair schedule for watering plants. Because neighbors of different ages work side by side, people who previously never spoke in the elevator suddenly become friends.

Beyond providing fresh herbs and tomatoes, community gardens cool down warm city blocks and absorb heavy rainwater. Local schools also bring students to learn where food comes from and why insects like bees matter. While a small urban plot cannot feed an entire city, it clearly strengthens both the local environment and the sense of belonging.`,
    dicaPedagogica:
      "Repare em estruturas modais ('have to clear'), orações com 'While...' para conceder limites com equilíbrio e vocabulário ambiental acessível.",
    vocabularioDestacado: [
      { termo: "empty lots", traducao: "terrenos vazios / lotes baldios", contexto: "empty lots between apartment buildings..." },
      { termo: "neglected", traducao: "abandonados / negligenciados", contexto: "turned these neglected spaces into thriving gardens." },
      { termo: "side by side", traducao: "lado a lado", contexto: "neighbors of different ages work side by side." },
      { termo: "absorb", traducao: "absorver", contexto: "absorb heavy rainwater." },
      { termo: "sense of belonging", traducao: "senso de pertencimento", contexto: "strengthens... the sense of belonging." },
    ],
    questoes: [
      makeMcq(
        "b1-garden-q1",
        "What do volunteers need to do before planting vegetables in an empty lot?",
        [
          "Build a tall concrete wall around the street",
          "Remove debris and check whether the soil is safe",
          "Ask supermarkets to donate packaged food",
          "Close nearby apartment elevators",
        ],
        1,
        2.5,
        "O segundo parágrafo explica que primeiro precisam limpar tijolos antigos e testar o solo para segurança."
      ),
      makeMcq(
        "b1-garden-q2",
        "What social benefit of community gardens is mentioned in the second paragraph?",
        [
          "Neighbors who never talked before become friends",
          "Apartment rents immediately decrease by half",
          "Residents stop cooking inside their homes",
          "City buses change their routes to stop there",
        ],
        0,
        2.5,
        "Trabalhando lado a lado, vizinhos que antes nem se falavam no elevador acabam fazendo amizade."
      ),
      makeMcq(
        "b1-garden-q3",
        "Why do local schools bring students to the gardens?",
        [
          "To sell herbs during lunch breaks",
          "To learn where food comes from and why bees are important",
          "To replace all science classrooms with parks",
          "To water the plants every morning",
        ],
        1,
        2.5,
        "Escolas levam alunos para aprender de onde vêm os alimentos e a importância de insetos como abelhas."
      ),
      makeMcq(
        "b1-garden-q4",
        "What realistic limitation does the author acknowledge at the end?",
        [
          "Vegetables cannot grow near buildings",
          "Volunteers lose interest after two weeks",
          "A small urban garden cannot feed an entire city",
          "Rainwater ruins every plant in summer",
        ],
        2,
        2.5,
        "Com equilíbrio, o texto reconhece: 'While a small urban plot cannot feed an entire city...'."
      ),
    ],
  },

  // =========================================================================
  // NÍVEL B2 — Intermediário Avançado (argumentação clara, passiva, contrastes)
  // =========================================================================
  {
    titulo: "The Quiet Revival of Independent Bookshops",
    descricao: "Análise equilibrada sobre como livrarias independentes voltaram a crescer apesar do comércio digital.",
    instrucoes: "Leia e ouça o artigo observando contrastes entre conveniência online e curadoria presencial.",
    nivel: "B2",
    categoria: "Negócios",
    tempoEstimadoMinutos: 15,
    voz: VOICES.ukMaleNatural,
    textoConteudo: `Fifteen years ago, many market analysts predicted that independent bookshops would soon vanish. Facing lower prices from online giants and the rapid rise of e-readers, small neighborhood stores appeared unable to compete. Yet across numerous cities today, independent booksellers are not merely surviving; many are expanding.

This unexpected recovery cannot be explained by nostalgia alone. Instead, successful shop owners recognized that trying to beat massive warehouses on delivery speed or discounts was a losing strategy. Rather than stocking tens of thousands of titles indiscriminately, independent stores began curating smaller, thoughtful selections tailored to their communities. Handwritten staff notes tucked onto shelves offer personal recommendations that algorithms rarely replicate.

Furthermore, modern bookshops have reinvented themselves as cultural gathering spaces. By hosting author readings, translation clubs, and weekend workshops for children, they transform book buying from a solitary transaction into a shared social ritual. While online retail remains dominant for convenience, readers increasingly value places where curiosity is rewarded through human conversation and unhurried discovery.`,
    dicaPedagogica:
      "Observe expressões de contraste e foco argumentativo como 'not merely..., but...', 'Rather than + -ing' e 'While + cláusula concessiva'.",
    vocabularioDestacado: [
      { termo: "vanish", traducao: "desaparecer", contexto: "independent bookshops would soon vanish." },
      { termo: "indiscriminately", traducao: "sem critério / aleatoriamente", contexto: "stocking tens of thousands of titles indiscriminately." },
      { termo: "tailored to", traducao: "adaptadas / moldadas para", contexto: "thoughtful selections tailored to their communities." },
      { termo: "tucked onto", traducao: "encaixadas / colocadas em", contexto: "Handwritten staff notes tucked onto shelves." },
      { termo: "unhurried", traducao: "sem pressa / tranquilo", contexto: "unhurried discovery." },
    ],
    questoes: [
      makeMcq(
        "b2-books-q1",
        "What strategic mistake did independent bookshops decide to avoid?",
        [
          "Selling books written in foreign languages",
          "Competing directly with large online retailers on speed and discounts",
          "Writing personal notes for customers",
          "Allowing children inside on weekends",
        ],
        1,
        2,
        "O segundo parágrafo mostra que tentar vencer grandes armazéns em prazo de entrega e desconto era uma estratégia perdida."
      ),
      makeMcq(
        "b2-books-q2",
        "How do handwritten staff notes help independent stores stand out?",
        [
          "They lower printing costs compared to digital screens",
          "They provide personal, curated recommendations algorithms seldom match",
          "They replace price tags on new releases",
          "They prevent customers from browsing multiple shelves",
        ],
        1,
        2,
        "Os bilhetes escritos à mão oferecem recomendações pessoais que algoritmos raramente replicam."
      ),
      makeMcq(
        "b2-books-q3",
        "In the third paragraph, what role do author readings and workshops play?",
        [
          "They turn purchasing books into a shared community experience",
          "They guarantee that online retail disappears completely",
          "They allow publishers to eliminate physical stores",
          "They restrict entry only to local writers",
        ],
        0,
        2,
        "Eventos culturais transformam a compra de livros de uma transação solitária em um ritual social compartilhado."
      ),
      makeMcq(
        "b2-books-q4",
        "Which phrase is closest in meaning to 'thoughtful selections' in paragraph 2?",
        [
          "Randomly discounted clearance items",
          "Carefully chosen collections",
          "Outdated second-hand textbooks",
          "Automatically generated bestsellers",
        ],
        1,
        2,
        "'Thoughtful selections' significa coleções selecionadas com cuidado e critério curatorial."
      ),
      makeMcq(
        "b2-books-q5",
        "What does the concluding sentence suggest about online retail vs. physical bookshops?",
        [
          "Online stores are convenient, while physical stores fulfill a need for human discovery",
          "Readers have completely stopped ordering books online",
          "Physical bookshops are cheaper than digital marketplaces",
          "Conversation is unnecessary when choosing what to read",
        ],
        0,
        2,
        "O texto equilibra ambos os lados: o comércio online domina pela conveniência, mas livrarias oferecem descoberta humana sem pressa."
      ),
    ],
  },
  {
    titulo: "Why Bilingual Speakers Switch Perspectives",
    descricao: "Texto de divulgação científica sobre cognição, contexto cultural e alternância de idiomas.",
    instrucoes: "Identifique os argumentos científicos sem confundir correlação cultural com determinismo linguístico.",
    nivel: "B2",
    categoria: "Compreensão de texto",
    tempoEstimadoMinutos: 15,
    voz: VOICES.usFemaleNatural,
    textoConteudo: `Have you ever noticed that a bilingual friend sounds slightly different—perhaps more formal, direct, or expressive—depending on which language they are speaking? Psycholinguists who study multilingual minds suggest this impression is not merely in the listener's imagination. Language does not force people to hold completely different personalities, yet it can gently steer how they frame everyday situations.

In a well-known series of experiments, bilingual participants were asked to describe ambiguous short films or respond to everyday workplace dilemmas in each of their two languages. Researchers observed subtle shifts in emphasis. When speaking a language associated with structured social roles, speakers tended to highlight group harmony and context. When switching to a language learned in an individualistic environment, the same participants focused more strongly on personal goals.

Crucially, experts warn against exaggerating these findings. Vocabulary and grammar do not trap anyone inside rigid thoughts. Rather, each language acts as a familiar mental lens linked to memories, cultural norms, and emotional habits. Mastering a second language, therefore, offers more than practical travel skills: it invites speakers to step slightly outside routine assumptions and view familiar experiences from a fresh angle.`,
    dicaPedagogica:
      "Atenção às nuances de mitigação acadêmica ('not merely', 'gently steer', 'subtle shifts', 'warn against exaggerating').",
    vocabularioDestacado: [
      { termo: "steer", traducao: "direcionar / orientar", contexto: "gently steer how they frame everyday situations." },
      { termo: "ambiguous", traducao: "ambíguos / abertos a interpretação", contexto: "describe ambiguous short films." },
      { termo: "crucially", traducao: "de forma decisiva / importante destacar", contexto: "Crucially, experts warn against exaggerating." },
      { termo: "rigid", traducao: "rígidos", contexto: "trap anyone inside rigid thoughts." },
      { termo: "assumptions", traducao: "pressupostos / suposições", contexto: "step slightly outside routine assumptions." },
    ],
    questoes: [
      makeMcq(
        "b2-bil-q1",
        "What do psycholinguists say about personality differences in bilingual speakers?",
        [
          "Each language creates an entirely separate, unrecognizable personality",
          "Language gently influences how situations are framed rather than forcing new personalities",
          "Listeners only imagine differences due to accent",
          "Bilingual people forget their goals when switching languages",
        ],
        1,
        2,
        "O texto ressalta o equilíbrio: o idioma não força personalidades distintas, mas orienta sutilmente como situações são enquadradas."
      ),
      makeMcq(
        "b2-bil-q2",
        "What did researchers observe when bilingual participants switched languages in experiments?",
        [
          "They answered significantly slower in their native tongue",
          "They shifted emphasis between group harmony and personal goals depending on cultural associations",
          "They refused to discuss workplace dilemmas",
          "They invented new grammatical rules mid-sentence",
        ],
        1,
        2,
        "As respostas variavam sutilmente em ênfase conforme o contexto cultural associado a cada idioma."
      ),
      makeMcq(
        "b2-bil-q3",
        "What caution do experts emphasize in the third paragraph?",
        [
          "People should learn only one language before age twenty",
          "Grammar rules strictly trap speakers inside rigid thoughts",
          "Findings should not be exaggerated into linguistic determinism",
          "Emotional habits are unrelated to language learning",
        ],
        2,
        2,
        "Os especialistas alertam contra exageros: vocabulário e gramática não aprisionam pensamentos."
      ),
      makeMcq(
        "b2-bil-q4",
        "In the passage, comparing a language to a 'mental lens' implies that it:",
        [
          "Distorts reality permanently",
          "Brings specific cultural memories and angles into focus",
          "Blocks speakers from seeing visual details",
          "Replaces practical travel communication",
        ],
        1,
        2,
        "A metáfora da lente indica um enquadramento ligado a memórias, normas culturais e hábitos emocionais."
      ),
      makeMcq(
        "b2-bil-q5",
        "According to the conclusion, what broader value does learning a second language bring?",
        [
          "Higher salaries in every industry",
          "The ability to question routine assumptions from another perspective",
          "Guaranteed fluency within six weeks",
          "Elimination of workplace conflicts",
        ],
        1,
        2,
        "A frase final destaca o ganho de olhar experiências familiares sob um novo ângulo."
      ),
    ],
  },
  {
    titulo: "Designing Cities for Walkability and Shade",
    descricao: "Reportagem sobre planejamento urbano, ilhas de calor e soluções sustentáveis para pedestres.",
    instrucoes: "Observe como medidas simples de urbanismo combinam conforto térmico e vida econômica de bairro.",
    nivel: "B2",
    categoria: "Cultura",
    tempoEstimadoMinutos: 15,
    voz: VOICES.ukFemaleNatural,
    textoConteudo: `During hot summer afternoons, two streets only a block apart can feel like entirely different worlds. On a wide avenue dominated by dark asphalt and parked cars, heat radiates from the pavement long after sunset. Just around the corner, a narrower street lined with mature trees, wide sidewalks, and awning-covered shops can feel several degrees cooler.

Urban planners increasingly focus on this contrast when redesigning neighborhoods for pedestrian comfort. Walkability is often discussed solely in terms of pavement width or crosswalk safety, whereas microclimate plays an equally decisive role. When walking becomes physically exhausting under harsh sun, residents naturally default to air-conditioned vehicles, which further raises street-level temperatures.

Fortunately, creating shade-friendly cities rarely requires tearing down existing districts. Planting drought-tolerant street trees, replacing concrete medians with permeable greenery, and allowing cafes to install light canopies can steadily lower surface heat. Cities that have invested in continuous shaded corridors report not only fewer heat-related health risks, but also livelier local businesses as pedestrians linger comfortably along the way.`,
    dicaPedagogica:
      "Preste atenção em expressões de causa e efeito ('which further raises...') e correlação dupla ('not only..., but also...').",
    vocabularioDestacado: [
      { termo: "radiates", traducao: "irradia / emana", contexto: "heat radiates from the pavement long after sunset." },
      { termo: "whereas", traducao: "ao passo que / enquanto", contexto: "whereas microclimate plays an equally decisive role." },
      { termo: "default to", traducao: "recorrer automaticamente a", contexto: "residents naturally default to air-conditioned vehicles." },
      { termo: "drought-tolerant", traducao: "resistentes à seca", contexto: "Planting drought-tolerant street trees." },
      { termo: "linger", traducao: "permanecer / ficar mais tempo sem pressa", contexto: "as pedestrians linger comfortably." },
    ],
    questoes: [
      makeMcq(
        "b2-shade-q1",
        "Why can two nearby streets feel very different in temperature on a summer afternoon?",
        [
          "Because one street uses dark heat-retaining asphalt while the other has shade and trees",
          "Because wind speeds double every single block",
          "Because parked cars absorb heat and cool the pavement",
          "Because narrow streets ban all commercial shops",
        ],
        0,
        2,
        "Asfalto escuro e ausência de sombra irradiam calor, enquanto árvores, calçadas largas e toldos reduzem a temperatura."
      ),
      makeMcq(
        "b2-shade-q2",
        "What cycle does the second paragraph describe?",
        [
          "More sidewalks lead directly to fewer local cafes",
          "Uncomfortable sunny streets push people into cars, which makes streets even hotter",
          "Crosswalks slow down buses and eliminate shade",
          "Microclimates cannot be measured accurately in cities",
        ],
        1,
        2,
        "O calor excessivo leva moradores a usar carros com ar-condicionado, o que aquece ainda mais as ruas."
      ),
      makeMcq(
        "b2-shade-q3",
        "Which solution is highlighted in the third paragraph?",
        [
          "Demolishing historic buildings to build underground tunnels",
          "Using drought-tolerant trees, permeable greenery, and light canopies",
          "Installing outdoor air conditioners on every corner",
          "Banning pedestrians from shopping streets at noon",
        ],
        1,
        2,
        "Não é preciso demolir bairros: árvores resistentes à seca, canteiros permeáveis e coberturas leves resolvem o problema."
      ),
      makeMcq(
        "b2-shade-q4",
        "What economic benefit do shaded corridors bring alongside health improvements?",
        [
          "Higher property taxes for parking lots",
          "Increased activity for local businesses as pedestrians stay longer",
          "Lower electricity costs for highway billboards",
          "Fewer deliveries during evening hours",
        ],
        1,
        2,
        "Com pedestres caminhando confortavelmente e permanecendo mais tempo ('linger'), o comércio local fica mais movimentado."
      ),
      makeMcq(
        "b2-shade-q5",
        "What does 'microclimate' in paragraph 2 refer to?",
        [
          "National weather forecasts for an entire season",
          "Localized atmospheric and thermal conditions of a specific street or area",
          "Indoor air conditioning settings inside offices",
          "Global rainfall averages over a century",
        ],
        1,
        2,
        "O contexto compara quarteirões específicos lado a lado, referindo-se às condições térmicas locais de uma rua."
      ),
    ],
  },

  // =========================================================================
  // NÍVEL C1 — Avançado (registro editorial, inferência sutil, precisão lexical)
  // =========================================================================
  {
    titulo: "The Paradox of Perpetual Productivity",
    descricao: "Ensaio analítico sobre otimização obsessiva do tempo, fadiga cognitiva e o valor da ociosidade.",
    instrucoes: "Leia criticamente os argumentos sobre eficiência e identifique as implicações implícitas.",
    nivel: "C1",
    categoria: "Compreensão de texto",
    tempoEstimadoMinutos: 16,
    voz: VOICES.usMaleNatural,
    textoConteudo: `Modern work culture rarely presents exhaustion as a virtue outright; instead, it disguises overwork beneath the polished vocabulary of optimization. Calendars are color-coded to the quarter hour, podcasts are played at double speed during morning commutes, and even leisure is frequently audited for measurable self-improvement. Ostensibly, these habits liberate time for what matters most. Yet in practice, treating every waking minute as an asset to be extracted often erodes the very clarity it promises to deliver.

Cognitive scientists distinguish sharply between narrow task execution and restorative mental wandering. While focused efficiency excels at clearing routine checklists, deeper problem-solving depends heavily on unscheduled intervals when the brain synthesizes seemingly unrelated impressions. Rarely do breakthrough insights arrive while answering back-to-back messages; more often, they surface during an unhurried walk or a quiet conversation devoid of agenda.

None of this implies that discipline or structure lacks value. Rather, the paradox lies in assuming that output scales linearly with constant stimulation. Organizations that equate visible busyness with commitment inadvertently incentivize shallow motion over thoughtful judgment. Reclaiming unmonitored time, far from signaling complacency, may be the prerequisite for work that genuinely endures.`,
    dicaPedagogica:
      "Note a inversão negativa em 'Rarely do breakthrough insights arrive...' e os contrastes conceituais ('Ostensibly... Yet in practice', 'far from signaling...').",
    vocabularioDestacado: [
      { termo: "ostensibly", traducao: "aparentemente / supostamente", contexto: "Ostensibly, these habits liberate time." },
      { termo: "erodes", traducao: "corrói / desgasta", contexto: "often erodes the very clarity it promises." },
      { termo: "devoid of agenda", traducao: "livre de pauta ou cobrança", contexto: "a quiet conversation devoid of agenda." },
      { termo: "inadvertently", traducao: "sem perceber / inadvertidamente", contexto: "inadvertently incentivize shallow motion." },
      { termo: "complacency", traducao: "acomodação / complacência", contexto: "far from signaling complacency..." },
    ],
    questoes: [
      makeMcq(
        "c1-prod-q1",
        "According to paragraph 1, how does modern work culture promote overwork?",
        [
          "By openly celebrating physical illness from stress",
          "By framing relentless self-optimization as a way to gain freedom",
          "By prohibiting employees from using digital calendars",
          "By discouraging people from listening to educational podcasts",
        ],
        1,
        2,
        "O excesso de trabalho é disfarçado pelo vocabulário polido de otimização, aparentemente prometendo liberar tempo."
      ),
      makeMcq(
        "c1-prod-q2",
        "Why are unscheduled intervals important from a cognitive perspective?",
        [
          "They help employees memorize longer task checklists",
          "They allow the brain to integrate disparate ideas for deeper insight",
          "They eliminate the need for disciplined scheduling altogether",
          "They ensure faster replies to urgent messages",
        ],
        1,
        2,
        "Pausas não programadas permitem que o cérebro sintetize impressões aparentemente desconexas, gerando insights profundos."
      ),
      makeMcq(
        "c1-prod-q3",
        "What flaw do organizations make when they equate visible busyness with commitment?",
        [
          "They promote excessive leisure time across departments",
          "They encourage superficial activity at the expense of careful judgment",
          "They systematically reject technological calendar tools",
          "They fail to monitor employee working hours closely enough",
        ],
        1,
        2,
        "Valorizar agitação visível acaba incentivando movimento superficial ('shallow motion') em vez de julgamento ponderado."
      ),
      makeMcq(
        "c1-prod-q4",
        "What does the sentence 'Rarely do breakthrough insights arrive while answering back-to-back messages' accomplish rhetorically?",
        [
          "It provides statistical proof of software defects",
          "It uses inverted syntax to emphasize how unlikely creative clarity is under constant interruption",
          "It criticizes remote workers who refuse to reply promptly",
          "It argues that written communication should be banned in offices",
        ],
        1,
        2,
        "A inversão com 'Rarely do...' dá ênfase estilística à improbabilidade de ideias originais surgirem sob bombardeio contínuo."
      ),
      makeMcq(
        "c1-prod-q5",
        "Which statement best captures the author's balanced thesis?",
        [
          "Structure is useful, but meaningful work also requires protected periods free from optimization",
          "All productivity methods are harmful and should be abandoned",
          "Walking outdoors is a substitute for professional skill",
          "High output depends exclusively on working longer hours",
        ],
        0,
        2,
        "O autor reconhece o valor da disciplina, mas defende que trabalho duradouro exige tempo não monitorado."
      ),
    ],
  },
  {
    titulo: "Slow Journalism in an Era of Breaking Alerts",
    descricao: "Reflexão sobre jornalismo investigativo, velocidade informacional e construção de confiança com leitores.",
    instrucoes: "Observe a relação entre modelo financeiro da mídia, velocidade de publicação e rigor editorial.",
    nivel: "C1",
    categoria: "Cultura",
    tempoEstimadoMinutos: 16,
    voz: VOICES.ukFemaleNatural,
    textoConteudo: `Within minutes of any major public event, digital feeds overflow with urgent headlines, speculative commentary, and fragmented video clips. Speed has long been prized in newsrooms, yet the economics of real-time attention have turned immediacy into an almost overwhelming imperative. Under relentless pressure to publish first, outlets risk mistaking rapid reaction for genuine reporting.

In response, a growing cohort of editors and readers has gravitated toward "slow journalism." Rather than chasing every fleeting twist in a daily news cycle, slow-journalism publications deliberately step back from the rush. Reporters may spend months interviewing affected residents, cross-checking public records, and revisiting stories long after trending hashtags have faded from view.

Skeptics sometimes dismiss this model as an elite luxury ill-suited to fast-moving crises. However, its practitioners argue that speed and depth need not be adversaries. Breaking alerts serve a clear purpose when emergencies unfold, informing citizens of immediate risks. Still, without patient follow-up to examine root causes and institutional accountability, audiences are left emotionally exhausted yet curiously underinformed. Slow journalism endures not by rejecting urgency altogether, but by restoring proportion to how complex reality is narrated.`,
    dicaPedagogica:
      "Note a oposição articulada sem extremismos: os praticantes não rejeitam notícias urgentes ('not by rejecting urgency altogether'), mas buscam proporção.",
    vocabularioDestacado: [
      { termo: "overflow with", traducao: "transbordar de", contexto: "digital feeds overflow with urgent headlines." },
      { termo: "imperative", traducao: "exigência urgente / imperativo", contexto: "turned immediacy into an almost overwhelming imperative." },
      { termo: "fleeting twist", traducao: "reviravolta passageira", contexto: "chasing every fleeting twist in a daily news cycle." },
      { termo: "accountability", traducao: "responsabilização / prestação de contas", contexto: "examine root causes and institutional accountability." },
      { termo: "underinformed", traducao: "pouco informados (em substância)", contexto: "emotionally exhausted yet curiously underinformed." },
    ],
    questoes: [
      makeMcq(
        "c1-journ-q1",
        "What danger does the first paragraph identify in real-time news competition?",
        [
          "Journalists rarely cover major public events anymore",
          "Pressure to publish first can blur the line between fast reactions and thorough reporting",
          "Readers prefer silent video clips without headlines",
          "Newsrooms refuse to adopt digital publishing feeds",
        ],
        1,
        2,
        "Sob pressão para publicar antes de todos, veículos arriscam confundir reação rápida com apuração jornalística real."
      ),
      makeMcq(
        "c1-journ-q2",
        "What distinguishes slow-journalism reporting practices in paragraph 2?",
        [
          "Focusing exclusively on historical topics from previous centuries",
          "Taking months to verify records, interview sources, and revisit stories past peak hype",
          "Eliminating all interviews with everyday citizens",
          "Publishing short summaries every hour on social media",
        ],
        1,
        2,
        "O modelo dedica meses a entrevistas, cruzamento de registros e acompanhamento mesmo após a queda dos assuntos do momento."
      ),
      makeMcq(
        "c1-journ-q3",
        "How do defenders of slow journalism address skeptics who call it impractical in crises?",
        [
          "They claim breaking news alerts should be legally banned",
          "They argue breaking alerts and patient follow-up fulfill complementary roles",
          "They acknowledge that readers no longer care about emergencies",
          "They propose charging readers per individual word",
        ],
        1,
        2,
        "Alertas rápidos cumprem seu papel em emergências, mas exigem apuração paciente posterior para explicar causas profundas."
      ),
      makeMcq(
        "c1-journ-q4",
        "What paradox is conveyed by the phrase 'emotionally exhausted yet curiously underinformed'?",
        [
          "Constant exposure to dramatic alerts produces fatigue without deep understanding",
          "Reading long articles prevents audiences from feeling empathy",
          "People ignore urgent news because headlines are too technical",
          "Investigations make citizens less interested in local politics",
        ],
        0,
        2,
        "O excesso de estímulos rápidos cansa emocionalmente sem entregar compreensão substantiva das causas."
      ),
      makeMcq(
        "c1-journ-q5",
        "What is the primary purpose of the passage?",
        [
          "To promote a specific newspaper subscription",
          "To evaluate how slower investigative reporting complements fast news",
          "To argue that social media platforms should replace newsrooms",
          "To teach technical skills for editing live video",
        ],
        1,
        2,
        "O texto avalia com equilíbrio como o jornalismo lento complementa a cobertura urgente."
      ),
    ],
  },
  {
    titulo: "Acoustic Ecology: Listening to Changing Landscapes",
    descricao: "Texto científico acessível sobre paisagens sonoras, biodiversidade e poluição acústica.",
    instrucoes: "Acompanhe como biólogos interpretam sons naturais e ruídos humanos para medir a saúde ambiental.",
    nivel: "C1",
    categoria: "Compreensão auditiva",
    tempoEstimadoMinutos: 16,
    voz: VOICES.ukMaleNatural,
    textoConteudo: `When conservationists assess the health of a forest or wetland, they traditionally rely on visual surveys: counting birds through binoculars, tracking mammals, or mapping vegetation from satellites. Over recent decades, however, acoustic ecologists have argued that an ecosystem's soundscape reveals vital clues that sight alone frequently misses. Long before a species disappears entirely, the rhythms of its voice may quietly falter.

A healthy habitat operates much like a finely tuned orchestra. Insects occupy high-frequency bands at dusk, amphibians claim lower registers after rain, and songbirds weave between the two at dawn. Biologists call this natural spacing the "acoustic niche" hypothesis—a biological arrangement that minimizes overlap so animals can still locate mates and detect predators.

Yet human infrastructure introduces a steady, low-frequency roar—from highways, shipping lanes, and machinery—that encroaches directly on those fragile channels. Species unable to shift their pitch or alter their calling hours often struggle to reproduce, even when trees and water remain intact. Encouragingly, researchers installing automated microphones are discovering that modest interventions—such as quieter road surfaces or seasonal speed reductions—can swiftly restore acoustic space, reminding us that protecting nature means preserving silence as well as soil.`,
    dicaPedagogica:
      "Atente para analogias explicativas ('finely tuned orchestra', 'acoustic niche') e inferências de causa ambiental sem perda visível imediata.",
    vocabularioDestacado: [
      { termo: "soundscape", traducao: "paisagem sonora", contexto: "an ecosystem's soundscape reveals vital clues." },
      { termo: "falter", traducao: "vacilar / enfraquecer", contexto: "the rhythms of its voice may quietly falter." },
      { termo: "minimizes overlap", traducao: "reduz sobreposição", contexto: "a biological arrangement that minimizes overlap." },
      { termo: "encroaches on", traducao: "invade / avança sobre", contexto: "encroaches directly on those fragile channels." },
      { termo: "swiftly", traducao: "rapidamente", contexto: "can swiftly restore acoustic space." },
    ],
    questoes: [
      makeMcq(
        "c1-acoust-q1",
        "Why do acoustic ecologists consider soundscapes valuable alongside visual surveys?",
        [
          "Visual cameras cannot operate in forested wetlands",
          "Changes in animal vocal patterns can signal decline before species vanish physically",
          "Satellites measure bird songs inaccurately",
          "Sound recordings cost nothing to analyze manually",
        ],
        1,
        2,
        "O ritmo das vocalizações pode falhar bem antes de uma espécie desaparecer visualmente por completo."
      ),
      makeMcq(
        "c1-acoust-q2",
        "What is the 'acoustic niche' hypothesis?",
        [
          "Animals compete by imitating human highway noises",
          "Different species use distinct frequency bands and times to avoid drowning each other out",
          "Predators locate prey exclusively during daytime",
          "Insects sing louder only when amphibians stop calling",
        ],
        1,
        2,
        "Insetos, anfíbios e pássaros dividem faixas de frequência e horários como numa orquestra para evitar sobreposição."
      ),
      makeMcq(
        "c1-acoust-q3",
        "Why can wildlife struggle even in habitats where trees and water appear intact?",
        [
          "Low-frequency human noise blocks the sound channels animals need to communicate",
          "Microphones installed by researchers disturb nesting birds",
          "Rain alters the temperature of wetlands too rapidly",
          "Amphibians stop singing in forests with tall trees",
        ],
        0,
        2,
        "O ruído humano de baixa frequência invade os canais acústicos usados para encontrar parceiros e detectar predadores."
      ),
      makeMcq(
        "c1-acoust-q4",
        "What hopeful finding does the final sentence present?",
        [
          "Highways no longer affect coastal shipping lanes",
          "Practical steps like quieter pavement or speed limits can quickly help restore soundscapes",
          "Animals easily adapt their pitch within a single generation",
          "Conservationists will replace visual surveys completely",
        ],
        1,
        2,
        "Medidas modestas — como asfalto mais silencioso e redução sazonal de velocidade — recuperam rapidamente o espaço acústico."
      ),
      makeMcq(
        "c1-acoust-q5",
        "Which phrase best describes the author's closing message?",
        [
          "Preserving soundscapes is an essential, overlooked layer of conservation",
          "Noise pollution is impossible to mitigate near modern infrastructure",
          "Human cities should relocate away from all forests",
          "Visual mapping of vegetation has lost scientific relevance",
        ],
        0,
        2,
        "Proteger a natureza inclui preservar também o silêncio e os canais sonoros, não só o solo ou árvores."
      ),
    ],
  },

  // =========================================================================
  // NÍVEL C2 — Proficiente (sintaxe sofisticada, nuances filosóficas e literárias)
  // =========================================================================
  {
    titulo: "Memory, Nostalgia, and the Architecture of Everyday Places",
    descricao: "Ensaio reflexivo sobre espaços urbanos comuns, memória afetiva e os riscos de romantizar o passado.",
    instrucoes: "Analise as distinções conceituais entre memória genuína, arquitetura cotidiana e nostalgia idealizada.",
    nivel: "C2",
    categoria: "Cultura",
    tempoEstimadoMinutos: 18,
    voz: VOICES.ukFemaleNatural,
    textoConteudo: `Cities rarely preserve what inhabitants actually loved most; instead, they tend to monumentalize what looked grand in stone. While palaces and civic statues are meticulously catalogued as heritage, the modest corner bakeries, worn train platforms, and neighborhood cinemas where ordinary lives unfolded vanish quietly under the banner of renewal. Yet when citizens mourn the disappearance of a familiar street, their grief seldom attaches to architectural prestige; rather, it clings to the unremarkable textures that once anchored daily habit.

Memory, it turns out, is notoriously indifferent to aesthetic hierarchy. A chipped tile hallway or the creak of a wooden staircase can summon an entire decade with an immediacy that celebrated landmarks rarely achieve. Urban theorists sometimes describe lived-in districts as palimpsests—surfaces written over repeatedly, where traces of earlier eras persist beside contemporary life. Stripping away every imperfection in pursuit of sterile uniformity may satisfy commercial efficiency, yet it unwittingly leaves neighborhoods curiously weightless, stripped of the friction that makes a place feel inhabited.

Still, honoring vernacular spaces demands vigilance against sentimentalism. Nostalgia becomes deceptive the moment it portrays past streets as harmonious havens devoid of exclusion or hardship. Preserving continuity need not mean freezing cities in amber or rejecting necessary housing. At its best, thoughtful urban stewardship seeks neither museum-like stagnation nor wholesale erasure, allowing communities to build forward while retaining enough familiar landmarks for memory to recognize itself.`,
    dicaPedagogica:
      "Atente ao rigor lexical ('monumentalize', 'palimpsests', 'vernacular spaces', 'wholesale erasure') e à rejeição simultânea de dois extremos (estagnação vs. apagamento).",
    vocabularioDestacado: [
      { termo: "unremarkable", traducao: "comuns / aparentemente triviais", contexto: "clings to the unremarkable textures that anchored habit." },
      { termo: "palimpsests", traducao: "palimpsestos (camadas sobrepostas)", contexto: "describe lived-in districts as palimpsests." },
      { termo: "unwittingly", traducao: "sem querer / inadvertidamente", contexto: "it unwittingly leaves neighborhoods curiously weightless." },
      { termo: "freezing cities in amber", traducao: "congelar cidades no tempo", contexto: "need not mean freezing cities in amber." },
      { termo: "wholesale erasure", traducao: "apagamento completo", contexto: "neither museum-like stagnation nor wholesale erasure." },
    ],
    questoes: [
      makeMcq(
        "c2-mem-q1",
        "According to paragraph 1, what irony shapes urban preservation?",
        [
          "Grand stone monuments attract no attention from historians",
          "Formal heritage favors prestigious buildings while everyday spaces of lived memory disappear",
          "Citizens prefer sterile modern buildings over historic bakeries",
          "Neighborhood cinemas are legally protected more often than civic statues",
        ],
        1,
        2,
        "As cidades preservam monumentos imponentes, enquanto lugares modestos onde a vida comum aconteceu desaparecem silenciosamente."
      ),
      makeMcq(
        "c2-mem-q2",
        "Why does the author call memory 'notoriously indifferent to aesthetic hierarchy'?",
        [
          "Because minor, imperfect sensory details often evoke past eras more vividly than grand monuments",
          "Because people forget all architectural details after leaving a city",
          "Because expensive architecture always destroys neighborhood habits",
          "Because modern residents dislike traditional stone buildings",
        ],
        0,
        2,
        "Um azulejo lascado ou rangido de escada traz décadas à tona com mais força imediata do que grandes marcos oficiais."
      ),
      makeMcq(
        "c2-mem-q3",
        "What risk does 'sterile uniformity' pose in paragraph 2?",
        [
          "It makes construction materials deteriorate faster",
          "It removes the lived texture that gives a neighborhood depth and identity",
          "It violates international copyright laws on heritage",
          "It increases traffic congestion near train platforms",
        ],
        1,
        2,
        "Eliminar todas as imperfeições deixa o bairro sem peso histórico nem a fricção cotidiana que transmite sensação de lugar vivido."
      ),
      makeMcq(
        "c2-mem-q4",
        "What nuance does the third paragraph introduce regarding nostalgia?",
        [
          "Sentimentalism can falsely romanticize past streets by ignoring earlier hardships",
          "Housing development should be halted to keep neighborhoods unchanged",
          "Exclusion and hardship occur only in newly constructed districts",
          "Urban planners must choose strictly between museums and complete demolition",
        ],
        0,
        2,
        "A nostalgia engana quando retrata o passado como idílico, apagando exclusões ou dificuldades reais da época."
      ),
      makeMcq(
        "c2-mem-q5",
        "Which phrase best encapsulates the essay's view of 'thoughtful urban stewardship'?",
        [
          "Balancing forward development with enough continuity for collective memory to endure",
          "Reconstructing identical copies of vanished nineteenth-century bakeries",
          "Prioritizing commercial efficiency above architectural texture",
          "Eliminating landmarks so communities can invent new habits freely",
        ],
        0,
        2,
        "A gestão urbana equilibrada evita tanto a estagnação de museu quanto o apagamento total, permitindo construir o futuro preservando referências."
      ),
    ],
  },
  {
    titulo: "The Ethics of Algorithmic Taste in Modern Art",
    descricao: "Debate sofisticado sobre curadoria algorítmica, risco criativo e homogeneização estética.",
    instrucoes: "Avalie com precisão como sistemas de recomendação moldam preferências culturais sem cair em catastrofismo.",
    nivel: "C2",
    categoria: "Compreensão de texto",
    tempoEstimadoMinutos: 18,
    voz: VOICES.usMaleNatural,
    textoConteudo: `Recommendation engines seldom present themselves as arbiters of culture; their stated ambition is merely to spare audiences the tedium of searching. By analyzing millions of micro-gestures—a paused track, a skipped chapter, a lingering glance—platforms assemble portraits of desire more granular than most listeners could articulate themselves. In purely functional terms, the convenience is undeniable. Yet when predictive models move from indexing preferences to shaping which artworks earn visibility in the first place, taste ceases to be purely personal and becomes subtly recursive.

At issue is not that algorithms harbor aesthetic malice, nor that past gatekeepers were paragons of open-mindedness. Traditional critics and record executives frequently entrenched narrow canons of their own. What distinguishes algorithmic curation, however, is its quiet bias toward immediate legibility. Work that rewards patience—an album that initially unsettles, a film reluctant to declare its thesis within thirty seconds—fares poorly in metrics calibrated around frictionless engagement. Over time, creators attuned to survival may begin optimizing for prompt recognition, rounding off ambiguities before an audience even encounters them.

Nonetheless, it would be overly fatalistic to assume audiences willingly surrender curiosity forever. Whenever automated streams grow conspicuously predictable, counter-movements emerge: listener-supported radio, curated newsletters, and word-of-mouth film clubs thrive precisely because human recommendation preserves the thrill of productive friction. Technology can map what we already recognize, yet genuine cultural discovery still depends on encounters slightly outside the perimeter of what we knew to ask for.`,
    dicaPedagogica:
      "Observe concessões sutis ('nor that past gatekeepers were paragons...', 'Nonetheless, it would be overly fatalistic...') e precisão terminológica ('recursive', 'immediate legibility').",
    vocabularioDestacado: [
      { termo: "arbiters", traducao: "árbitros / juízes", contexto: "seldom present themselves as arbiters of culture." },
      { termo: "recursive", traducao: "recursivo / que se retroalimenta", contexto: "taste ceases to be purely personal and becomes subtly recursive." },
      { termo: "entrenched", traducao: "consolidaram / cristalizaram", contexto: "frequently entrenched narrow canons." },
      { termo: "immediate legibility", traducao: "compreensão imediata / digestão instantânea", contexto: "quiet bias toward immediate legibility." },
      { termo: "productive friction", traducao: "estranhamento fértil / fricção produtiva", contexto: "the thrill of productive friction." },
    ],
    questoes: [
      makeMcq(
        "c2-art-q1",
        "Why does the author describe algorithmic taste as 'subtly recursive'?",
        [
          "Because algorithms erase users' listening histories every month",
          "Because predictive systems both reflect preferences and shape which works get seen next",
          "Because listeners explicitly program mathematical formulas for recommendations",
          "Because digital platforms refuse to track paused tracks or skipped chapters",
        ],
        1,
        2,
        "Os modelos deixam de apenas registrar preferências e passam a definir o que ganha visibilidade, retroalimentando o gosto."
      ),
      makeMcq(
        "c2-art-q2",
        "How does the author avoid idealizing pre-algorithmic cultural gatekeepers?",
        [
          "By noting that traditional critics and executives also reinforced narrow canons",
          "By arguing that modern algorithms are objectively fairer than human editors",
          "By claiming record executives invented predictive engagement metrics",
          "By dismissing traditional cinema as artistically inferior",
        ],
        0,
        2,
        "O autor pondera que críticos e executivos tradicionais também consolidavam cânones restritos."
      ),
      makeMcq(
        "c2-art-q3",
        "What kind of creative work is disadvantaged by metrics centered on frictionless engagement?",
        [
          "Art that unfolds gradually or resists instant comprehension",
          "Short musical tracks designed for background playlists",
          "Works heavily promoted by word-of-mouth clubs",
          "Any artwork created without digital editing tools",
        ],
        0,
        2,
        "Obras que exigem paciência ou incomodam inicialmente perdem espaço diante de métricas de engajamento imediato."
      ),
      makeMcq(
        "c2-art-q4",
        "Why does the author reject fatalism in the third paragraph?",
        [
          "Because human-curated spaces keep resurfacing whenever automated feeds feel predictable",
          "Because predictive algorithms will soon stop analyzing user clicks",
          "Because creators have agreed to stop optimizing works for platforms",
          "Because audiences no longer value convenience when searching",
        ],
        0,
        2,
        "Sempre que fluxos automatizados ficam previsíveis demais, ressurgem rádios independentes, newsletters e indicações humanas."
      ),
      makeMcq(
        "c2-art-q5",
        "In the closing sentence, what enables 'genuine cultural discovery'?",
        [
          "Refining micro-gesture tracking for greater precision",
          "Eliminating every unfamiliar element from artistic works",
          "Encountering works just beyond what we already knew to seek",
          "Removing curated newsletters in favor of automated playlists",
        ],
        2,
        2,
        "A descoberta genuína depende de encontros fora do perímetro exato do que já sabíamos pedir."
      ),
    ],
  },
  {
    titulo: "What Translators Lose — and Discover — Between Languages",
    descricao: "Ensaio literário sobre os dilemas da tradução, perdas inevitáveis e a criação de sentido entre línguas.",
    instrucoes: "Explore a crítica ao clichê de que traduzir é apenas perder e identifique onde ocorre o ganho criativo.",
    nivel: "C2",
    categoria: "Cultura",
    tempoEstimadoMinutos: 18,
    voz: VOICES.ukMaleNatural,
    textoConteudo: `Few observations about literature are repeated as reflexively as the claim that "poetry is what gets lost in translation." Implicit in that remark is an enticing but misleading metaphor: a text as a sealed vessel whose original essence spills out the moment anyone pours it into another tongue. Veteran translators, however, tend to regard loss not as an embarrassing accident to be concealed, but as the inescapable condition that makes translation an interpretive art rather than mechanical copying.

Every language divides experience along slightly asymmetrical seams. A single verb may bundle physical posture with emotional hesitation; a pronoun may subtly encode intimacy or social distance without ever naming it explicitly. Confronted with such asymmetries, a translator cannot simply swap equivalent labels as though exchanging currencies at a fixed rate. To preserve a sentence's cadence or understated irony, one must constantly decide which dimension—literal denotation, acoustic rhythm, or cultural resonance—deserves priority in a given passage.

Yet focusing exclusively on what vanishes misses what translation quietly brings into view. Reading an author across linguistic borders illuminates structural habits that native speakers seldom notice precisely because those habits feel as transparent as air. When a metaphor must be rebuilt from unfamiliar materials, hidden assumptions surface and unforeseen harmonies emerge. Far from being a pale imitation of an untouched original, a thoughtful translation extends a work's afterlife, proving that meaning survives best not by remaining static, but by learning to inhabit another voice.`,
    dicaPedagogica:
      "Repare no uso refinado de comparações ('as though exchanging currencies', 'as transparent as air') e na inversão do ponto de vista no último parágrafo.",
    vocabularioDestacado: [
      { termo: "reflexively", traducao: "automaticamente / por hábito irrefletido", contexto: "repeated as reflexively as the claim..." },
      { termo: "asymmetrical seams", traducao: "costuras ou divisões assimétricas", contexto: "divides experience along slightly asymmetrical seams." },
      { termo: "understated", traducao: "sutil / contida", contexto: "preserve a sentence's cadence or understated irony." },
      { termo: "unforeseen harmonies", traducao: "harmonias imprevistas", contexto: "hidden assumptions surface and unforeseen harmonies emerge." },
      { termo: "afterlife", traducao: "sobrevida / continuidade", contexto: "a thoughtful translation extends a work's afterlife." },
    ],
    questoes: [
      makeMcq(
        "c2-trans-q1",
        "Why does the author question the 'sealed vessel' metaphor in paragraph 1?",
        [
          "Because texts contain fixed essences that computers copy effortlessly",
          "Because it reduces translation to clumsy leakage instead of recognizing it as interpretive art",
          "Because poetry can never be understood even in its original language",
          "Because translators rarely admit that anything changes across languages",
        ],
        1,
        2,
        "A metáfora do recipiente trata a mudança como mero vazamento ou defeito, ignorando que traduzir é uma arte interpretativa."
      ),
      makeMcq(
        "c2-trans-q2",
        "What does comparing languages to 'asymmetrical seams' illustrate?",
        [
          "Languages package grammar, nuance, and social cues differently, preventing one-to-one swaps",
          "Most dictionaries contain deliberate factual errors",
          "Pronouns are identical across unrelated language families",
          "Acoustic rhythm is always more important than literal meaning",
        ],
        0,
        2,
        "Cada língua recorta a experiência de forma própria, impedindo trocas automáticas como câmbio de taxa fixa."
      ),
      makeMcq(
        "c2-trans-q3",
        "According to paragraph 2, what continuous judgment must a translator make?",
        [
          "Which languages should be excluded from literary anthologies",
          "Whether literal sense, rhythm, or cultural resonance takes precedence in each line",
          "How to replace every metaphor with a scientific footnote",
          "How to keep word counts identical to the source edition",
        ],
        1,
        2,
        "O tradutor decide constantemente qual dimensão — denotação, ritmo acústico ou ressonância cultural — priorizar em cada trecho."
      ),
      makeMcq(
        "c2-trans-q4",
        "What unexpected insight can translation reveal to native readers?",
        [
          "That original works contain no cultural assumptions",
          "Structural habits and hidden assumptions that usually feel invisible in one's native tongue",
          "That translated books should never be read alongside originals",
          "That linguistic metaphors cannot survive historical change",
        ],
        1,
        2,
        "Reconstruir metáforas em outra língua expõe hábitos estruturais que para falantes nativos passam despercebidos."
      ),
      makeMcq(
        "c2-trans-q5",
        "What is the central thesis of the concluding sentence?",
        [
          "Good translations weaken original literature over time",
          "Meaning endures and evolves when re-embodied in another linguistic voice",
          "Static preservation is preferable to cross-cultural exchange",
          "Translators should preserve word order at the expense of natural cadence",
        ],
        1,
        2,
        "O sentido sobrevive melhor não permanecendo estático, mas aprendendo a habitar outra voz."
      ),
    ],
  },
];

function synthesizeMp3(texto: string, voiceId: string, rate: string, outPath: string): {
  buffer: Buffer;
  durationSeconds: number;
} {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  execFileSync(
    EDGE_TTS_BIN,
    ["--voice", voiceId, `--rate=${rate}`, "--text", texto, "--write-media", outPath],
    { stdio: "pipe" }
  );

  const buffer = fs.readFileSync(outPath);
  if (!buffer || buffer.length < 1024) {
    throw new Error(`MP3 vazio ou inválido gerado em ${outPath}`);
  }

  let durationSeconds = 0;
  try {
    const info = execFileSync("/usr/bin/afinfo", [outPath], { encoding: "utf8" });
    const m = info.match(/estimated duration:\s*([\d.]+)\s*sec/i);
    if (m) {
      durationSeconds = Math.max(5, Math.round(Number(m[1])));
    }
  } catch {
    // fallback abaixo
  }
  if (!durationSeconds) {
    const words = texto.trim().split(/\s+/).filter(Boolean).length;
    durationSeconds = Math.max(5, Math.round(words / 2.2));
  }

  return { buffer, durationSeconds };
}

async function uploadAudioToStorage(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sb: SupabaseClient<any, any, any>,
  slug: string,
  buffer: Buffer,
  textoHash: string
): Promise<{ publicUrl: string; fileName: string }> {
  const safeSlug = slug.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 42);
  const fileName = `exercicio_${safeSlug}_${textoHash.slice(0, 10)}.mp3`;
  const storagePath = `exercicios_ia_audio/${fileName}`;

  const { error } = await sb.storage
    .from("materiais")
    .upload(storagePath, buffer, {
      contentType: "audio/mpeg",
      upsert: true,
    });

  if (error) {
    throw new Error(`Upload falhou (${storagePath}): ${error.message}`);
  }

  const { data } = sb.storage.from("materiais").getPublicUrl(storagePath);
  if (!data?.publicUrl) {
    throw new Error(`Public URL ausente para ${storagePath}`);
  }

  return { publicUrl: data.publicUrl, fileName };
}

async function main() {
  const sb = createClient(supabaseUrl!, secretKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Corrige eventual espaçamento no seed A1 antes de gerar
  const lucasIdx = PACOTE_CEFR.findIndex((x) => x.titulo === "Lucas and His Two Pets");
  if (lucasIdx >= 0) {
    PACOTE_CEFR[lucasIdx].textoConteudo = PACOTE_CEFR[lucasIdx].textoConteudo.replace(
      "namedMax",
      "named Max"
    );
  }

  // Referência de professor existente
  const { data: profRef, error: profErr } = await sb
    .from("professores")
    .select("id, nome_completo")
    .eq("status", "ativo")
    .limit(1)
    .single();
  if (profErr || !profRef) {
    throw new Error(`Professor ativo não encontrado para vincular atividades: ${profErr?.message}`);
  }

  console.log(`Professor autor referência: ${profRef.nome_completo} (${profRef.id})`);

  // Carrega existentes por título para evitar duplicação
  const { data: existingRows, error: exErr } = await sb
    .from("exercicios_interativos")
    .select("id, titulo, texto_conteudo, audio_url, nivel, tipo");
  if (exErr) throw exErr;

  const existingByTitle = new Map(
    (existingRows || []).map((r) => [r.titulo.trim().toLowerCase(), r])
  );

  // 1. Anexa áudio também aos 2 textos pré-existentes de leitura que ainda estão sem áudio
  const existingMissingAudio = (existingRows || []).filter(
    (r) => r.tipo === "leitura_audio" && r.texto_conteudo && !r.audio_url
  );
  for (const row of existingMissingAudio) {
    const cleanText = normalizeAudioText(row.texto_conteudo);
    const hash = computeTextHash(cleanText);
    const voice =
      row.nivel === "A2"
        ? VOICES.ukFemaleSlow
        : VOICES.usMaleNatural;
    const tmpFile = path.join(TMP_AUDIO_DIR, `${row.id}.mp3`);
    console.log(`🔊 Gerando áudio complementar para existente [${row.nivel}] "${row.titulo}"...`);
    const { buffer, durationSeconds } = synthesizeMp3(cleanText, voice.id, voice.rate, tmpFile);
    const { publicUrl, fileName } = await uploadAudioToStorage(sb, row.titulo, buffer, hash);

    const { error: updErr } = await sb
      .from("exercicios_interativos")
      .update({
        audio_url: publicUrl,
        audio_nome: fileName,
        audio_duracao_segundos: durationSeconds,
        audio_texto_hash: hash,
        audio_status: "sincronizado",
        audio_provedor: "edge_neural",
        audio_voz_id: voice.id,
        audio_voz_nome: voice.nome,
        audio_velocidade: voice.velocidade,
        audio_gerado_em: new Date().toISOString(),
        audio_is_ia: true,
      })
      .eq("id", row.id);
    if (updErr) throw updErr;
    console.log(`   ✅ Áudio anexado (${durationSeconds}s) -> ${fileName}`);
  }

  // 2. Insere as 18 atividades equilibradas CEFR (A1..C2)
  let inserted = 0;
  let skipped = 0;

  for (const item of PACOTE_CEFR) {
    const key = item.titulo.trim().toLowerCase();
    if (existingByTitle.has(key)) {
      console.log(`⏭️  Já existe [${item.nivel}]: ${item.titulo}`);
      skipped++;
      continue;
    }

    const cleanText = normalizeAudioText(item.textoConteudo);
    const hash = computeTextHash(cleanText);
    const tmpFile = path.join(
      TMP_AUDIO_DIR,
      `${item.nivel}_${crypto.createHash("md5").update(item.titulo).digest("hex").slice(0, 8)}.mp3`
    );

    console.log(
      `🔊 [${item.nivel}] Sintetizando "${item.titulo}" (${cleanText.split(/\s+/).length} palavras, ${item.voz.nome}, rate ${item.voz.rate})...`
    );
    const { buffer, durationSeconds } = synthesizeMp3(
      cleanText,
      item.voz.id,
      item.voz.rate,
      tmpFile
    );
    const { publicUrl, fileName } = await uploadAudioToStorage(sb, item.titulo, buffer, hash);

    const { error: insErr } = await sb.from("exercicios_interativos").insert({
      titulo: item.titulo,
      descricao: item.descricao,
      instrucoes: item.instrucoes,
      tipo: "leitura_audio",
      nivel: item.nivel,
      categoria: item.categoria,
      texto_conteudo: cleanText,
      audio_url: publicUrl,
      audio_nome: fileName,
      audio_duracao_segundos: durationSeconds,
      audio_texto_hash: hash,
      audio_status: "sincronizado",
      audio_provedor: "edge_neural",
      audio_voz_id: item.voz.id,
      audio_voz_nome: item.voz.nome,
      audio_velocidade: item.voz.velocidade,
      audio_gerado_em: new Date().toISOString(),
      audio_is_ia: true,
      conteudo_gerado_por_ia: true,
      questoes: item.questoes,
      vocabulario_destacado: item.vocabularioDestacado,
      dica_pedagogica: item.dicaPedagogica,
      tempo_estimado_minutos: item.tempoEstimadoMinutos,
      destino_tipo: "geral",
      professor_id: profRef.id,
      professor_nome: profRef.nome_completo,
      status: "publicado",
      nota_maxima: 10,
      nota_minima_aprovacao: 7,
      politica_gabarito: "apos_tentativa",
      limite_tentativas: 3,
      versao: 1,
    });

    if (insErr) {
      throw new Error(`Erro ao inserir "${item.titulo}": ${insErr.message}`);
    }

    inserted++;
    console.log(`   ✅ Publicada (${durationSeconds}s, ${(buffer.length / 1024).toFixed(0)} KB)`);
  }

  // Limpa arquivos temporários locais após upload no Supabase Storage
  fs.rmSync(TMP_AUDIO_DIR, { recursive: true, force: true });

  // Relatório final por nível
  const { data: finalRows } = await sb
    .from("exercicios_interativos")
    .select("nivel, status, audio_url")
    .eq("status", "publicado");

  const summary: Record<string, { total: number; comAudio: number }> = {
    A1: { total: 0, comAudio: 0 },
    A2: { total: 0, comAudio: 0 },
    B1: { total: 0, comAudio: 0 },
    B2: { total: 0, comAudio: 0 },
    C1: { total: 0, comAudio: 0 },
    C2: { total: 0, comAudio: 0 },
  };
  for (const r of finalRows || []) {
    if (summary[r.nivel]) {
      summary[r.nivel].total += 1;
      if (r.audio_url) summary[r.nivel].comAudio += 1;
    }
  }

  console.log(`\n🎉 Concluído! Inseridas: ${inserted} | Puladas: ${skipped}`);
  console.log("📊 Distribuição publicada em exercicios_interativos:", summary);
}

main().catch((err) => {
  console.error("Erro fatal:", err);
  process.exit(1);
});
