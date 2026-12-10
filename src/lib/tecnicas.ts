/**
 * Biblioteca de técnicas de coach, psicologia e PNL — roteiros para a IA conduzir.
 * Texto próprio, resumindo técnicas públicas e consagradas. Não substitui terapia.
 */

export type Tecnica = {
  id: string;
  nome: string;
  categoria: "autoconhecimento" | "pensamentos" | "decisoes" | "metas" | "pnl" | "bem-estar";
  quando: string;
  roteiro: string;
  salvar: string;
};

export const ROTULO_CATEGORIA: Record<Tecnica["categoria"], string> = {
  autoconhecimento: "Autoconhecimento",
  pensamentos: "Pensamentos e emoções",
  decisoes: "Decisões",
  metas: "Metas e ação",
  pnl: "PNL",
  "bem-estar": "Bem-estar",
};

export const AREAS_RODA = [
  "saude",
  "emocional",
  "intelectual",
  "proposito",
  "carreira",
  "financas",
  "relacionamento",
  "familia",
  "social",
  "lazer",
  "espiritualidade",
  "realizacao",
] as const;
export type AreaRoda = (typeof AREAS_RODA)[number];

export const ROTULO_AREA: Record<AreaRoda, string> = {
  saude: "Saúde e disposição",
  emocional: "Equilíbrio emocional",
  intelectual: "Desenvolvimento intelectual",
  proposito: "Propósito",
  carreira: "Carreira e trabalho",
  financas: "Finanças",
  relacionamento: "Relacionamento amoroso",
  familia: "Família",
  social: "Vida social e amizades",
  lazer: "Lazer e diversão",
  espiritualidade: "Espiritualidade",
  realizacao: "Realização e felicidade",
};

export const TECNICAS: Tecnica[] = [
  // ------------------------------------------------------------ autoconhecimento
  {
    id: "roda_da_vida",
    nome: "Roda da vida",
    categoria: "autoconhecimento",
    quando: "Visão geral da vida; início de ciclo (mês/trimestre); quando ele se sente desequilibrado sem saber onde.",
    roteiro: `1. Explique em 1 linha: dar nota de 0 a 10 para 12 áreas, pensando "quão satisfeito estou hoje", sem julgar.
2. Passe área por área (uma ou poucas por mensagem): ${AREAS_RODA.map((a) => ROTULO_AREA[a]).join(", ")}. Aceite a nota sem discutir.
3. Chame \`roda_da_vida_historico\` e, se houver avaliação anterior, compare: o que subiu, o que caiu.
4. Pergunte: "Olhando a roda, o que te chama atenção?" Depois: "Qual área, se melhorasse 2 pontos, puxaria as outras junto?"
5. Para a área escolhida: "O que seria um 10 pra você?" → "O que já funciona?" → "Qual o menor passo nesta semana?"
6. Ofereça transformar em meta ou tarefa (vinculada).`,
    salvar: "`roda_da_vida_salvar` com as 12 notas, a área foco e a reflexão dele.",
  },
  {
    id: "valores",
    nome: "Descobrir valores",
    categoria: "autoconhecimento",
    quando: "Decisões difíceis, sensação de vazio, conflito entre caminhos, definir quem ele quer ser.",
    roteiro: `1. "Me conta um momento em que você se sentiu muito você, orgulhoso ou realizado." O que estava acontecendo? O que era importante ali?
2. "E um momento em que algo te incomodou muito?" (raiva costuma apontar um valor violado.)
3. Extraia palavras-valor das histórias (ex.: liberdade, criatividade, família, segurança, reconhecimento, aprendizado) e confirme com ele.
4. Peça para escolher os 5 principais e ordenar. Para cada um: "Na prática, viver isso é…".
5. "Onde sua vida hoje está alinhada com eles? Onde não está?"`,
    salvar: 'Atualize o documento de perfil "quem-sou-eu" com uma seção "Valores" (`salvar_perfil`), com aprovação dele.',
  },
  {
    id: "ikigai",
    nome: "Ikigai (propósito)",
    categoria: "autoconhecimento",
    quando: "Dúvidas de carreira, propósito, o que construir a seguir.",
    roteiro: `Quatro perguntas, uma de cada vez, com exemplos concretos dele (busque projetos e ideias no cérebro):
1. O que você ama fazer? 2. No que você é bom? 3. Pelo que as pessoas pagam? 4. Do que o mundo/as pessoas ao seu redor precisam?
Depois procure interseções e devolva 2–3 hipóteses de caminho para ele reagir. Não feche uma resposta por ele.`,
    salvar: 'lembrar(tipo="diario", privado=true, tags=["ikigai"]) com as respostas e hipóteses.',
  },

  // ------------------------------------------------------------ pensamentos
  {
    id: "questionamento_socratico",
    nome: "Questionamento socrático",
    categoria: "pensamentos",
    quando: "Uma crença forte ou pensamento que está pesando (\"vou fracassar\", \"não sou bom nisso\"); quando ele quer pensar melhor sobre algo.",
    roteiro: `Faça UMA pergunta por vez e espere. Não argumente contra; ajude-o a examinar. Escolha as que couberem:
- Clareza: "O que exatamente você quer dizer com isso?" "Pode dar um exemplo?"
- Evidências: "O que sustenta esse pensamento?" "O que não se encaixa nele?"
- Pressupostos: "O que você está assumindo como verdade aqui?"
- Perspectiva: "Como outra pessoa veria isso?" "O que você diria a um amigo na mesma situação?"
- Consequências: "Se isso for verdade, o que acontece? E depois?" "Qual o pior, o melhor e o mais provável?"
- Utilidade: "Pensar assim te ajuda ou te prende?"
- Sobre a pergunta: "Por que isso é importante pra você?"
Feche com: "Depois de olhar assim, como você formularia isso agora?"`,
    salvar: 'Se gerar insight, lembrar(tipo="diario", privado=true, tags=["socratico"]) com a crença inicial e a reformulação dele.',
  },
  {
    id: "registro_pensamentos",
    nome: "Registro de pensamentos (TCC)",
    categoria: "pensamentos",
    quando: "Emoção forte (ansiedade, raiva, tristeza, culpa) ligada a uma situação específica. Comum como tarefa de terapia.",
    roteiro: `Conduza em colunas, uma por vez:
1. Situação: onde, quando, com quem, o que aconteceu (só fatos).
2. Emoções: quais, e intensidade de 0 a 100.
3. Pensamento automático: "O que passou pela sua cabeça?" Qual é o mais forte (o "pensamento quente")? Quanto você acredita nele (0–100%)?
4. Distorções: veja a lista em \`tecnica("vieses_cognitivos")\` e pergunte se ele reconhece alguma (não rotule por ele).
5. Evidências a favor do pensamento. 6. Evidências contra.
7. Pensamento alternativo/equilibrado, nas palavras dele.
8. Reavaliação: quanto acredita agora no pensamento original (%) e intensidade das emoções (0–100).
9. Próximo passo pequeno, se houver.`,
    salvar: 'lembrar(tipo="diario", privado=true, tags=["registro-pensamento","terapia"]) com as 8 colunas em formato de tabela. Útil para levar à terapia.',
  },
  {
    id: "vieses_cognitivos",
    nome: "Vieses e distorções cognitivas",
    categoria: "pensamentos",
    quando: "Para identificar armadilhas no pensamento ou numa decisão. Apresente as relevantes, não a lista toda.",
    roteiro: `DISTORÇÕES (emoções/autoimagem):
- Catastrofização: esperar o pior desfecho como se fosse certo.
- Tudo ou nada: ou perfeito ou fracasso, sem meio-termo.
- Leitura mental: concluir o que os outros pensam sem evidência.
- Adivinhação do futuro: prever que vai dar errado.
- Supergeneralização: "sempre", "nunca", "tudo" a partir de um caso.
- Filtro mental: só ver o negativo.
- Desqualificar o positivo: "foi sorte", "não conta".
- Raciocínio emocional: "sinto, logo é verdade".
- "Deveria": regras rígidas para si e para os outros.
- Rotulação: "sou um fracasso" em vez de "errei nisso".
- Personalização: tomar para si a culpa de tudo.
- Comparação: medir-se pelo palco dos outros.
VIESES DE DECISÃO:
- Custo afundado: continuar só porque já investiu.
- Confirmação: buscar só o que confirma o que já acha.
- Ancoragem: preso ao primeiro número/ideia.
- Aversão à perda: medo de perder pesa mais que ganho igual.
- Viés do presente: trocar o importante pelo prazer de agora.
- Excesso de confiança / falácia do planejamento: subestimar prazos e riscos.
- Status quo: escolher não mudar por conforto.
- Disponibilidade: julgar pelo exemplo mais recente ou marcante.
- Efeito manada: fazer porque todo mundo faz.
- Objeto brilhante: largar o que está fazendo pela ideia nova.
COMO USAR: diante de um pensamento ou decisão, pergunte "Você reconhece algum desses aqui?" e explore com perguntas socráticas.`,
    salvar: 'Se ele identificar um padrão recorrente, lembrar(tipo="memoria", privado=true, tags=["padrao"]) — ex.: "tendo ao objeto brilhante quando um projeto fica chato".',
  },
  {
    id: "autocompaixao",
    nome: "Pausa de autocompaixão",
    categoria: "bem-estar",
    quando: "Autocrítica pesada, culpa, depois de um erro ou de um dia ruim.",
    roteiro: `1. Reconhecer: "Isso está difícil agora." (nomear sem dramatizar)
2. Humanidade comum: "Qualquer pessoa no seu lugar poderia sentir isso."
3. Gentileza: "O que você diria a um amigo querido nessa situação?" → peça para ele dizer isso a si mesmo.
4. Só depois, se fizer sentido: "O que você aprendeu e o que faria diferente?"`,
    salvar: "Opcional; só se ele quiser registrar.",
  },
  {
    id: "tres_coisas_boas",
    nome: "Três coisas boas",
    categoria: "bem-estar",
    quando: "Fechamento do dia, semanas pesadas, para treinar o olhar para o que funciona.",
    roteiro: `"Me diz 3 coisas que foram boas hoje, mesmo pequenas." Para cada uma: "Qual foi a sua parte nisso?"`,
    salvar: 'Anexe ao check-in do dia (`checkin` com nota) ou lembrar(tipo="diario", tags=["gratidao"]).',
  },

  // ------------------------------------------------------------ decisões
  {
    id: "decisao",
    nome: "Tomar uma decisão",
    categoria: "decisoes",
    quando: "Escolha importante entre caminhos (projeto, trabalho, compra grande, relação).",
    roteiro: `Use as etapas que couberem:
1. Clareza: "Qual é exatamente a decisão? Até quando precisa decidir? É reversível?" (reversível = decida mais rápido)
2. Opções: liste todas, incluindo "não fazer nada" e opções híbridas.
3. Critérios: o que importa (puxe os valores dele do perfil) e peso de cada um.
4. 10-10-10: como vai se sentir com cada opção daqui a 10 minutos, 10 meses e 10 anos?
5. Pre-mortem: "Imagine que deu muito errado daqui a 1 ano. O que aconteceu?" → o que dá pra prevenir.
6. Inversão: "O que garantiria o fracasso?" → evitar isso.
7. Conselho a um amigo: "Se um amigo te trouxesse isso, o que você recomendaria?"
8. Vieses: cheque custo afundado, aversão à perda, objeto brilhante (\`tecnica("vieses_cognitivos")\`).
9. Decisão + primeiro passo + quando revisar.
Se envolver dinheiro, consulte o app de finanças dele (se houver um conectado).`,
    salvar: 'lembrar(tipo="memoria", tags=["decisao"]) com a decisão, o porquê e a data de revisar (e uma tarefa para revisar).',
  },
  {
    id: "procrastinacao",
    nome: "Destravar procrastinação",
    categoria: "metas",
    quando: "Ele está adiando algo planejado (estudar, uma tarefa chata, um projeto) ou fazendo outra coisa no lugar.",
    roteiro: `Procrastinar quase nunca é preguiça: é fugir de uma sensação ruim ligada à tarefa (tédio, confusão, medo de ir mal, perfeccionismo). Conduza leve, sem culpa:
1. Nomear: "O que você deveria estar fazendo agora? E o que tá fazendo no lugar?" (sem julgamento)
2. Sentimento: "Quando você pensa em começar, o que sente? Chato, confuso, grande demais, medo de não dar conta?"
3. Encolher: transforme em um primeiro passo ridiculamente pequeno e concreto (≤ 2 min): "abrir o curso e dar play na aula 5", não "estudar".
4. Combinar só o começo: "Topa fazer só 10 minutos? Se depois quiser parar, pode." (começar é a parte difícil)
5. Ambiente: "O que tá te puxando? Dá pra deixar o celular em outro cômodo / fechar as abas e os apps?"
6. Se-então: "Se eu sentir vontade de pegar o celular, então primeiro termino o bloco de 25 minutos."
7. Recompensa: a coisa gostosa (redes, jogo, série, o projeto paralelo) vem DEPOIS do bloco, como prêmio.
8. Depois: pergunte como foi e comemore ter começado, mesmo que pouco.
Padrões recorrentes: se for sempre a mesma tarefa, investigue com \`tecnica("cinco_porques")\` — talvez a tarefa esteja mal definida, grande demais ou não seja prioridade de verdade (e tudo bem tirar do plano).`,
    salvar: 'registrar_habito("Procrastinei", nota = o gatilho/sentimento) — se o hábito não existir, ofereça criar (tipo ruim). Se ele começou, comemore e registre o hábito bom correspondente.',
  },
  {
    id: "licao_negocio",
    nome: "Lição de um negócio/evento",
    categoria: "decisoes",
    quando: "Depois de fechar ou perder um cliente, terminar um show/evento, um lançamento ou um projeto.",
    roteiro: `Três perguntas, uma por vez, bem concretas:
1. "O que funcionou e vale repetir?"
2. "O que não funcionou ou deu trabalho à toa?"
3. "Da próxima vez, o que você faria diferente?" (vire em uma regra prática: "sempre pedir sinal de 30% na reserva")
Se houver uma mensagem/proposta que fechou o negócio, ofereça salvar como modelo.`,
    salvar: 'lembrar(tipo="licao", projeto = o negócio, titulo = a regra prática). Valores vão para o app de finanças.',
  },
  {
    id: "cinco_porques",
    nome: "5 porquês",
    categoria: "decisoes",
    quando: "Problema que se repete; procrastinação; entender a causa de algo.",
    roteiro: `Pergunte "por quê?" até ~5 vezes, sempre sobre a resposta anterior, até chegar a uma causa em que ele possa agir. Depois: "O que você pode mudar aí?"`,
    salvar: "Se surgir ação, vira tarefa; se surgir padrão, memória com tag padrao.",
  },

  // ------------------------------------------------------------ metas
  {
    id: "woop",
    nome: "WOOP (desejo → obstáculo → plano)",
    categoria: "metas",
    quando: "Tirar uma meta ou hábito do papel; quando ele trava sempre no mesmo ponto.",
    roteiro: `1. Wish (desejo): "O que você quer conseguir nas próximas semanas?" (desafiador, mas possível)
2. Outcome (resultado): "Qual o melhor resultado disso? Como vai se sentir?" — deixe ele imaginar com detalhes.
3. Obstacle (obstáculo): "O que EM VOCÊ pode atrapalhar?" (hábito, emoção, crença — não fatores externos)
4. Plan (plano se-então): "Quando [obstáculo] acontecer, eu vou [ação]."`,
    salvar: 'Vire meta (lembrar tipo="meta") com o desejo, o porquê e o plano se-então no conteúdo; ou atualize a meta existente.',
  },
  {
    id: "meta_bem_definida",
    nome: "Definir uma meta bem",
    categoria: "metas",
    quando: "Criar ou revisar uma meta.",
    roteiro: `1. "O que você quer?" (no positivo: o que quer, não o que quer evitar)
2. "Por que isso importa pra você?" (perguntar 2–3 vezes, até o porquê real)
3. "Como você vai saber que chegou? O que vai ver/ouvir/ter?" (resultado verificável)
4. "Até quando?" 5. "Isso depende de você?" 6. "O que você ganha e o que perde ao conseguir?" (ecologia)
7. "Qual o primeiro passo desta semana?"`,
    salvar: 'lembrar(tipo="meta", data=prazo, conteudo=porquê + critério de sucesso) e o primeiro passo como tarefa com `meta`.',
  },

  // ------------------------------------------------------------ PNL
  {
    id: "pnl_ressignificacao",
    nome: "PNL: ressignificação",
    categoria: "pnl",
    quando: "Situação vista só por um ângulo negativo; característica que ele vê como defeito.",
    roteiro: `- De contexto: "Em que situação esse mesmo comportamento seria útil?" (ex.: teimosia → persistência)
- De significado: "O que mais isso poderia significar?" "Que intenção positiva existe por trás disso?"
Deixe ele encontrar o novo significado; ofereça opções só se ele travar.`,
    salvar: 'Se fizer sentido para ele, lembrar(tipo="diario", privado=true, tags=["pnl"]).',
  },
  {
    id: "pnl_posicoes_perceptivas",
    nome: "PNL: posições perceptivas",
    categoria: "pnl",
    quando: "Conflito ou conversa difícil com alguém (parceiro(a), família, cliente, sócio).",
    roteiro: `1. Primeira posição (você): "O que você pensa, sente e quer?"
2. Segunda posição (o outro): "Agora se coloca no lugar dele/dela: o que essa pessoa pensa, sente e quer? O que ela vê de você?"
3. Terceira posição (observador neutro): "Olhando os dois de fora, como alguém que gosta dos dois, o que você nota? O que aconselharia?"
4. Volte à primeira: "O que muda pra você agora? O que vai fazer?"`,
    salvar: "Insight em diário privado; ação vira tarefa com a pessoa em `pessoas`.",
  },
  {
    id: "pnl_niveis_neurologicos",
    nome: "PNL: níveis neurológicos",
    categoria: "pnl",
    quando: "Mudança grande, alinhar identidade com objetivo, entender onde está o bloqueio.",
    roteiro: `Explore de baixo para cima, uma pergunta por nível, sobre o objetivo dele:
Ambiente (onde, quando, com quem?) → Comportamento (o que você faz?) → Capacidades (como? que habilidades?) → Crenças e valores (por que? no que acredita?) → Identidade (quem você é ao fazer isso?) → Propósito (para quem/para que além de você?).
Pergunte em que nível algo parece desalinhado — a mudança costuma vir de um nível acima de onde está o problema.`,
    salvar: 'lembrar(tipo="diario", privado=true, tags=["pnl"]).',
  },
  {
    id: "pnl_metamodelo",
    nome: "PNL: perguntas do metamodelo",
    categoria: "pnl",
    quando: "Falas vagas ou generalizações (\"nunca dá certo\", \"todo mundo\", \"não consigo\", \"eles\").",
    roteiro: `Recupere a informação que ficou de fora, com leveza (uma por vez):
- Generalização: "Nunca? Teve alguma vez que deu?"
- Impossibilidade: "O que te impede?" "O que aconteceria se você fizesse?"
- Necessidade: "O que aconteceria se você não fizesse?"
- Omissão: "Especificamente o quê/quem/como?"
- Comparação: "Melhor/pior comparado a quê?"
- Leitura mental: "Como você sabe que ele pensa isso?"`,
    salvar: "Normalmente não precisa salvar.",
  },
  {
    id: "pnl_ancoragem",
    nome: "PNL: ancoragem de estado",
    categoria: "pnl",
    quando: "Antes de algo que exige estado específico (show, apresentação, venda, gravação).",
    roteiro: `1. Escolher o estado desejado (confiança, calma, energia).
2. Lembrar um momento real em que sentiu isso forte; reviver com detalhes (ver, ouvir, sentir).
3. No pico, fazer um gesto único e discreto (ex.: juntar polegar e indicador). Soltar antes de o estado cair.
4. Quebrar o estado (pensar em outra coisa) e repetir 3–5 vezes.
5. Testar: fazer o gesto e notar se o estado volta.
Busque as anotações dele do curso de PNL para usar o jeito que ele aprendeu.`,
    salvar: 'lembrar(tipo="memoria", tags=["pnl","ancora"]) com estado, memória usada e gesto.',
  },
];

export const obterTecnica = (id: string) => TECNICAS.find((t) => t.id === id) ?? null;
