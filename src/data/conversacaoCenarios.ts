export interface ConversacaoPapel {
  id: string;
  nome: string;
  rotuloPt: string;
  descricao: string;
}

export interface ConversacaoFala {
  id: string;
  papelId: string;
  papelLabel: string;
  texto: string;
  observacaoCena?: string;
}

export interface ConversacaoVocabularioItem {
  termo: string;
  traducao: string;
  nota?: string;
}

export interface ConversacaoCenario {
  id: string;
  ordem: number;
  titulo: string;
  tituloEn: string;
  categoria: "Restaurante" | "Aeroporto" | "Voo" | "Hotel";
  situacao: string;
  papelPadraoAlunoId: string;
  papeis: ConversacaoPapel[];
  falas: ConversacaoFala[];
  vocabulario: ConversacaoVocabularioItem[];
}

export const CONVERSACAO_CENARIOS: ConversacaoCenario[] = [
  {
    id: "restaurante",
    ordem: 1,
    titulo: "Conversa em restaurante",
    tituloEn: "Restaurant Conversations",
    categoria: "Restaurante",
    situacao:
      "Pedido de cardápio, recomendação de prato, bebida, entrega da refeição e fechamento da conta no restaurante.",
    papelPadraoAlunoId: "customer",
    papeis: [
      {
        id: "customer",
        nome: "Customer",
        rotuloPt: "Cliente (Você)",
        descricao: "Faz o pedido, escolhe prato e bebida e solicita a conta.",
      },
      {
        id: "waiter",
        nome: "Waiter",
        rotuloPt: "Garçom / Atendente",
        descricao: "Recepciona o cliente, recomenda pratos, serve e cobra a conta.",
      },
    ],
    falas: [
      {
        id: "rest-1",
        papelId: "waiter",
        papelLabel: "Waiter",
        texto: "Hi. How are you doing this afternoon?",
      },
      {
        id: "rest-2",
        papelId: "customer",
        papelLabel: "Customer",
        texto: "Fine, thank you. Can I see the menu, please?",
      },
      {
        id: "rest-3",
        papelId: "waiter",
        papelLabel: "Waiter",
        texto: "Sure, here you are.",
      },
      {
        id: "rest-4",
        papelId: "customer",
        papelLabel: "Customer",
        texto: "Thank you. What do you recommend?",
      },
      {
        id: "rest-5",
        papelId: "waiter",
        papelLabel: "Waiter",
        texto: "We have a fantastic carbonara.",
      },
      {
        id: "rest-6",
        papelId: "customer",
        papelLabel: "Customer",
        texto: "That sounds good. I'll have that.",
      },
      {
        id: "rest-7",
        papelId: "waiter",
        papelLabel: "Waiter",
        texto: "Would you like something to drink?",
      },
      {
        id: "rest-8",
        papelId: "customer",
        papelLabel: "Customer",
        texto: "Yes, I'd like a Coke.",
      },
      {
        id: "rest-9",
        papelId: "waiter",
        papelLabel: "Waiter",
        observacaoCena: "Returning with the food",
        texto: "Thank you. Here you are. Enjoy your meal!",
      },
      {
        id: "rest-10",
        papelId: "customer",
        papelLabel: "Customer",
        texto: "Thank you.",
      },
      {
        id: "rest-11",
        papelId: "waiter",
        papelLabel: "Waiter",
        observacaoCena: "After a while, the waiter returned to see if the customers needed anything else.",
        texto: "Can I get you anything else?",
      },
      {
        id: "rest-12",
        papelId: "customer",
        papelLabel: "Customer",
        texto: "No thanks. I'd like the check, please.",
      },
      {
        id: "rest-13",
        papelId: "waiter",
        papelLabel: "Waiter",
        texto: "That'll be $140.95.",
      },
      {
        id: "rest-14",
        papelId: "customer",
        papelLabel: "Customer",
        texto: "Here you are. Keep the change!",
      },
      {
        id: "rest-15",
        papelId: "waiter",
        papelLabel: "Waiter",
        texto: "Thank you! Have a good day!",
      },
    ],
    vocabulario: [
      { termo: "Sure", traducao: "Com certeza" },
      { termo: "Here you are", traducao: "Aqui está" },
      { termo: "That sounds good", traducao: "Isso parece bom" },
      { termo: "I'll (I will)", traducao: "Eu vou" },
      { termo: "I'd (I would)", traducao: "Eu gostaria" },
      { termo: "Anything else", traducao: "Alguma coisa a mais?" },
      { termo: "Change", traducao: "Troco", nota: "Nesse contexto" },
    ],
  },
  {
    id: "check-in-aeroporto",
    ordem: 2,
    titulo: "Check-in no aeroporto",
    tituloEn: "Airport Conversations — At the check-in desk",
    categoria: "Aeroporto",
    situacao:
      "Atendimento no balcão de check-in: destino, passaporte, despacho de bagagem, escala e informações de embarque.",
    papelPadraoAlunoId: "you",
    papeis: [
      {
        id: "you",
        nome: "You",
        rotuloPt: "Passageiro (Você)",
        descricao: "Informa o voo, apresenta documentos, despacha mala e tira dúvida sobre escala.",
      },
      {
        id: "agent",
        nome: "Agent",
        rotuloPt: "Atendente",
        descricao: "Confere passaporte, pesa a mala e entrega os cartões de embarque.",
      },
    ],
    falas: [
      {
        id: "air-1",
        papelId: "agent",
        papelLabel: "Agent",
        texto: "Good afternoon! Where are you flying to today?",
      },
      {
        id: "air-2",
        papelId: "you",
        papelLabel: "You",
        texto: "I'm flying to Los Angeles.",
      },
      {
        id: "air-3",
        papelId: "agent",
        papelLabel: "Agent",
        texto: "May I have your passport, please?",
      },
      {
        id: "air-4",
        papelId: "you",
        papelLabel: "You",
        texto: "Here you go.",
      },
      {
        id: "air-5",
        papelId: "agent",
        papelLabel: "Agent",
        texto: "Are you checking any bags?",
      },
      {
        id: "air-6",
        papelId: "you",
        papelLabel: "You",
        texto: "Just this one.",
      },
      {
        id: "air-7",
        papelId: "agent",
        papelLabel: "Agent",
        texto: "OK, please place your bag on the scale.",
      },
      {
        id: "air-8",
        papelId: "you",
        papelLabel: "You",
        texto: "OK, thanks. I have a layover in Chicago. Do I need to pick up my luggage there?",
      },
      {
        id: "air-9",
        papelId: "agent",
        papelLabel: "Agent",
        texto:
          "Your luggage goes straight to Los Angeles. Here are your boarding passes. It leaves from gate 15A, boarding starts at 3:20, and your seat is 26E.",
      },
      {
        id: "air-10",
        papelId: "you",
        papelLabel: "You",
        texto: "Thanks.",
      },
    ],
    vocabulario: [
      { termo: "Straight", traducao: "Reto" },
      { termo: "Through", traducao: "Através" },
      { termo: "Straight Through", traducao: "Direto" },
      { termo: "Flight", traducao: "Voo" },
      { termo: "Pick up", traducao: "Pegar" },
      { termo: "Leave", traducao: "Sair" },
      { termo: "Just", traducao: "Apenas" },
      { termo: "Scale", traducao: "Balança" },
      { termo: "Seat", traducao: "Assento" },
      { termo: "Stopover", traducao: "Escala" },
      { termo: "Boarding passes / Tickets", traducao: "Passagens" },
      { termo: "Place your bag", traducao: "Coloque sua mala" },
      { termo: "Gate", traducao: "Portão" },
      { termo: "Begin", traducao: "Iniciar" },
      { termo: "Just this one", traducao: "Apenas esse aqui" },
    ],
  },
  {
    id: "detector-metais-raio-x",
    ordem: 3,
    titulo: "Detector de metais e raio-X",
    tituloEn: "Metal Detector and X-Ray Conversations",
    categoria: "Aeroporto",
    situacao:
      "Passagem pela inspeção de segurança do aeroporto: bandeja de objetos, notebook, sapatos, cinto e detector de metais.",
    papelPadraoAlunoId: "you",
    papeis: [
      {
        id: "you",
        nome: "You",
        rotuloPt: "Passageiro (Você)",
        descricao: "Confirma retirada do notebook e objetos metálicos antes do detector.",
      },
      {
        id: "agent",
        nome: "Agent",
        rotuloPt: "Agente de Segurança",
        descricao: "Orienta sobre esteira, caixas de objetos e liberação no detector.",
      },
    ],
    falas: [
      {
        id: "xray-1",
        papelId: "agent",
        papelLabel: "Agent",
        texto: "Please lay your bags flat on the conveyor belt, and use the bins for small objects.",
      },
      {
        id: "xray-2",
        papelId: "you",
        papelLabel: "You",
        texto: "Do I need to take my laptop out of my bag?",
      },
      {
        id: "xray-3",
        papelId: "agent",
        papelLabel: "Agent",
        texto: "Yes, you do. Take off your hat and your shoes, too.",
      },
      {
        id: "xray-4",
        papelId: "agent",
        papelLabel: "Agent",
        observacaoCena: "You walk through the metal detector: [BEEP BEEP BEEP BEEP]",
        texto: "Please step back. Do you have anything in your pockets – keys, cell phone, loose change?",
      },
      {
        id: "xray-5",
        papelId: "you",
        papelLabel: "You",
        texto: "I don't think so. Let me try taking off my belt.",
      },
      {
        id: "xray-6",
        papelId: "agent",
        papelLabel: "Agent",
        texto: "Okay, come on through.",
      },
      {
        id: "xray-7",
        papelId: "agent",
        papelLabel: "Agent",
        observacaoCena: "You go through the metal detector again.",
        texto: "You're all set! Have a nice flight.",
      },
    ],
    vocabulario: [
      { termo: "Conveyor Belt", traducao: "Esteira automática" },
      { termo: "Bins", traducao: "Caixas ou recipientes" },
      { termo: "Step back", traducao: "Passo para trás" },
      { termo: "All set", traducao: "Pronto" },
      { termo: "Through", traducao: "Através / Atravessar" },
      { termo: "Take out", traducao: "Tirar de dentro" },
      { termo: "Take off", traducao: "Tirar" },
      { termo: "Belt", traducao: "Cinto" },
      { termo: "Hat", traducao: "Chapéu / Boné" },
    ],
  },
  {
    id: "comidas-bebidas-aviao",
    ordem: 4,
    titulo: "Comidas e bebidas no avião",
    tituloEn: "Food and Drinks On Board the Airplane",
    categoria: "Voo",
    situacao:
      "Serviço de bordo durante o voo: escolha entre opções de refeição e pedido de bebida.",
    papelPadraoAlunoId: "you",
    papeis: [
      {
        id: "you",
        nome: "You",
        rotuloPt: "Passageiro (Você)",
        descricao: "Escolhe a refeição, pergunta sobre refrigerantes e faz o pedido.",
      },
      {
        id: "attendant",
        nome: "Flight Attendant",
        rotuloPt: "Comissário(a) de Bordo",
        descricao: "Oferece opções de refeição e bebidas a bordo.",
      },
    ],
    falas: [
      {
        id: "flt-1",
        papelId: "attendant",
        papelLabel: "Flight Attendant",
        texto: "Chicken or pasta?",
      },
      {
        id: "flt-2",
        papelId: "you",
        papelLabel: "You",
        texto: "Sorry?",
      },
      {
        id: "flt-3",
        papelId: "attendant",
        papelLabel: "Flight Attendant",
        texto: "Would you like chicken or pasta?",
      },
      {
        id: "flt-4",
        papelId: "you",
        papelLabel: "You",
        texto: "I'll have the chicken.",
      },
      {
        id: "flt-5",
        papelId: "attendant",
        papelLabel: "Flight Attendant",
        texto: "Anything to drink?",
      },
      {
        id: "flt-6",
        papelId: "you",
        papelLabel: "You",
        texto: "What kind of soda do you have?",
      },
      {
        id: "flt-7",
        papelId: "attendant",
        papelLabel: "Flight Attendant",
        texto: "Coke, Diet Coke, Sprite, Orange, and Dr. Pepper.",
      },
      {
        id: "flt-8",
        papelId: "you",
        papelLabel: "You",
        texto: "A Diet Coke, no ice, please.",
      },
      {
        id: "flt-9",
        papelId: "attendant",
        papelLabel: "Flight Attendant",
        texto: "Here you go.",
      },
      {
        id: "flt-10",
        papelId: "you",
        papelLabel: "You",
        texto: "Thanks.",
      },
    ],
    vocabulario: [
      { termo: "Chicken", traducao: "Frango" },
      { termo: "Pasta", traducao: "Macarrão" },
      { termo: "Here you go", traducao: "Aqui está" },
      { termo: "Soda", traducao: "Refrigerante" },
      { termo: "What kind of", traducao: "Que tipo de" },
      { termo: "Drink", traducao: "Bebida" },
    ],
  },
  {
    id: "check-in-hotel",
    ordem: 5,
    titulo: "Check-in no hotel",
    tituloEn: "Hotel Check-In Conversation",
    categoria: "Hotel",
    situacao:
      "Chegada à recepção do hotel: confirmação da reserva, entrega de documento e cartão, ficha de registro e cartão-chave.",
    papelPadraoAlunoId: "you",
    papeis: [
      {
        id: "you",
        nome: "You",
        rotuloPt: "Hóspede (Você)",
        descricao: "Informa a reserva, entrega documento/cartão e preenche o registro.",
      },
      {
        id: "receptionist",
        nome: "Receptionist",
        rotuloPt: "Recepcionista",
        descricao: "Confirma reserva, solicita registro e informa andar e café da manhã.",
      },
    ],
    falas: [
      {
        id: "hci-1",
        papelId: "you",
        papelLabel: "You",
        texto: "Hello, I have a reservation under the name Smith.",
      },
      {
        id: "hci-2",
        papelId: "receptionist",
        papelLabel: "Receptionist",
        texto:
          "Good evening, Mr. Smith. Welcome to our hotel. May I please see your identification and the credit card you used to make the reservation?",
      },
      {
        id: "hci-3",
        papelId: "you",
        papelLabel: "You",
        texto: "Of course, here's my ID and credit card.",
      },
      {
        id: "hci-4",
        papelId: "receptionist",
        papelLabel: "Receptionist",
        texto: "Thank you, Mr. Smith. I see that you've reserved a deluxe room for three nights. Is that correct?",
      },
      {
        id: "hci-5",
        papelId: "you",
        papelLabel: "You",
        texto: "Yes, that's correct.",
      },
      {
        id: "hci-6",
        papelId: "receptionist",
        papelLabel: "Receptionist",
        texto:
          "Great. I'll just need you to fill out this registration form with your contact information and any special requests you may have during your stay.",
      },
      {
        id: "hci-7",
        papelId: "you",
        papelLabel: "You",
        texto: "Here you go. I've filled out the form.",
      },
      {
        id: "hci-8",
        papelId: "receptionist",
        papelLabel: "Receptionist",
        texto:
          "Perfect. Here is your room key card. Your room is on the 7th floor, and breakfast is served from 7 to 10 AM in our restaurant. Enjoy your stay, and if you need anything, don't hesitate to ask.",
      },
      {
        id: "hci-9",
        papelId: "you",
        papelLabel: "You",
        texto: "Thank you so much!",
      },
      {
        id: "hci-10",
        papelId: "receptionist",
        papelLabel: "Receptionist",
        texto: "You're welcome, Mr. Smith. Have a wonderful stay!",
      },
    ],
    vocabulario: [
      { termo: "Receptionist ou Front Desk", traducao: "Recepcionista" },
      { termo: "Registration form", traducao: "Formulário de registro" },
      { termo: "You are welcome", traducao: "Você é bem-vindo / De nada" },
      { termo: "Key card", traducao: "Cartão-chave" },
      { termo: "Stay", traducao: "Estadia", nota: "Nesse contexto" },
      { termo: "Wonderful", traducao: "Maravilhoso" },
      { termo: "Fill out", traducao: "Preencher" },
      { termo: "Requests", traducao: "Solicitações" },
      { termo: "Here you go", traducao: "Aqui está" },
      { termo: "Hesitate", traducao: "Hesitar" },
    ],
  },
  {
    id: "check-out-hotel",
    ordem: 6,
    titulo: "Check-out do hotel",
    tituloEn: "Hotel Check-Out Conversation",
    categoria: "Hotel",
    situacao:
      "Encerramento da estadia na recepção: conferência de despesas, recibo final, devolução do cartão-chave e despedida.",
    papelPadraoAlunoId: "you",
    papeis: [
      {
        id: "you",
        nome: "You",
        rotuloPt: "Hóspede (Você)",
        descricao: "Solicita check-out, confirma consumos e agradece pela estadia.",
      },
      {
        id: "receptionist",
        nome: "Receptionist",
        rotuloPt: "Recepcionista",
        descricao: "Confere a conta, entrega o recibo final e deseja boa viagem.",
      },
    ],
    falas: [
      {
        id: "hco-1",
        papelId: "you",
        papelLabel: "You",
        texto: "Good morning, I'd like to check out, please. My name is Smith, and I've been staying in room 704.",
      },
      {
        id: "hco-2",
        papelId: "receptionist",
        papelLabel: "Receptionist",
        texto: "Good morning, Mr. Smith. I hope you had a pleasant stay. Let me just check your bill and settle any outstanding charges.",
      },
      {
        id: "hco-3",
        papelId: "receptionist",
        papelLabel: "Receptionist",
        observacaoCena: "The receptionist reviews the guest's account.",
        texto:
          "It looks like everything is in order. Your room charges, as well as any additional expenses, have been settled. Is there anything from the minibar or any other services you'd like to pay for?",
      },
      {
        id: "hco-4",
        papelId: "you",
        papelLabel: "You",
        texto: "No, I believe I've taken care of everything.",
      },
      {
        id: "hco-5",
        papelId: "receptionist",
        papelLabel: "Receptionist",
        texto:
          "Great. Here's your final receipt, and I'll return your key card. Thank you for choosing to stay with us, Mr. Smith. We hope to see you again in the future.",
      },
      {
        id: "hco-6",
        papelId: "you",
        papelLabel: "You",
        texto: "Thank you. It was a lovely stay.",
      },
      {
        id: "hco-7",
        papelId: "receptionist",
        papelLabel: "Receptionist",
        texto:
          "You're very welcome. Have a safe journey, and please don't hesitate to return if you ever need accommodations in the future.",
      },
    ],
    vocabulario: [
      { termo: "Hope", traducao: "Espero", nota: "Nesse contexto" },
      { termo: "Bill", traducao: "Conta" },
      { termo: "Account", traducao: "Conta" },
      { termo: "Outstanding", traducao: "Fora do comum / Em aberto" },
      { termo: "Review", traducao: "Revisão" },
      { termo: "Charges", traducao: "Cobranças" },
      { termo: "Pleasant", traducao: "Prazerosa" },
      { termo: "Additional", traducao: "Adicional" },
      { termo: "Ever", traducao: "Sempre / Alguma vez" },
      { termo: "Guest", traducao: "Hóspede" },
      { termo: "Check", traducao: "Checar" },
      { termo: "Settle", traducao: "Resolver" },
      { termo: "Lovely", traducao: "Amável" },
      { termo: "Expenses", traducao: "Gastos" },
      { termo: "Safe journey", traducao: "Jornada segura" },
      { termo: "Take Care", traducao: "Cuidar" },
      { termo: "Accommodations", traducao: "Acomodações" },
      { termo: "Return", traducao: "Retornar" },
    ],
  },
];

export function getConversacaoCenarioById(id: string): ConversacaoCenario | undefined {
  return CONVERSACAO_CENARIOS.find((c) => c.id === id);
}
