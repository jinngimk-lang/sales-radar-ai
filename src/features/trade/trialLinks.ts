import type { Draft } from './brief'
import { copy, type Locale } from './globalCopy'
import type { TrialKind } from './trialExamples'

export const examples = ['captions', 'cycle', 'resource'] as const
export type Example = TrialKind | 'resource'
export const contributions = ['site', 'experience', 'channel'] as const
type Contribution = (typeof contributions)[number]
type Idea = [label: string, title: string, offer: string, need: string, trial: string]
type Wording = {
  captions: string
  cycle: string
  resource: string
  title: string
  pick: string
  share: string
  privacy: string
  site: Idea
  experience: Idea
  channel: Idea
}

export const invitations: Record<Locale, Wording> = {
  zh: {
    captions: '工具能圈出重复的词。你来判断，哪一句是口误，哪一句是有意的强调。',
    cycle: '把每件用时从 12 秒改到 9 秒。算一算 1,200 件能省多久，再请懂现场的人来验证。',
    resource: '选一项你能提供的资源，看看可以请谁一起来试，怎么知道试得好不好。',
    title: '有资源，怎么找搭档？',
    pick: '我能提供',
    share: '复制体验链接',
    privacy: '链接只分享示例和语言，不含你填写的内容。',
    site: [
      '一处场地',
      '咖啡店点单试验',
      '能提供一家咖啡店的一个空闲时段和一份菜单。',
      '找一位能做多语言点单助手的开发者。',
      '用 10 笔模拟订单对比原流程和新流程，记录点错的品项和用时。',
    ],
    experience: [
      '一线经验',
      '让 AI 看懂特殊订单',
      '可以整理 5 个容易被误判的订单情形，去掉客户信息。',
      '找一位能调整订单识别流程的技术搭档。',
      '分别用人工和工具判断这 5 个情形，列出仍需人工确认的地方。',
    ],
    channel: [
      '一次引荐',
      '让一线人员试用原型',
      '可征得一位从业者同意，安排 20 分钟试用。',
      '找一位已有可操作原型、愿意听取反馈的产品作者。',
      '请对方独立完成一项任务，记录第一次卡住的地方并一起复测一次。',
    ],
  },
  en: {
    captions:
      'A tool can flag a repeated word. You decide whether it was a slip or a point worth making twice.',
    cycle:
      'Change 12 seconds per unit to 9. Estimate the time saved on 1,200 units, then find someone to check it on site.',
    resource:
      'Start with something you can offer. Turn it into a small test that someone else can join.',
    title: 'Can you start a project without a startup idea?',
    pick: 'I can offer',
    share: 'Copy example link',
    privacy: 'The link shares only the example and its language. Your entries stay here.',
    site: [
      'A place to test',
      'Café ordering trial',
      'A quiet hour at a café and its menu.',
      'A developer who can build a multilingual ordering assistant.',
      'Compare the old and new flows on 10 mock orders. Record incorrect items and time spent.',
    ],
    experience: [
      'Hands-on experience',
      'Handling unusual orders with AI',
      'Five tricky order scenarios with customer details removed.',
      'A technical partner who can improve order recognition.',
      'Compare human and automated decisions on all five cases. List what still needs human review.',
    ],
    channel: [
      'An introduction',
      'Put a prototype in front of a practitioner',
      'With their consent, I can arrange a 20-minute session with someone in the field.',
      'A maker with a working prototype who wants feedback.',
      'Let the participant complete a task independently. Record the first obstacle, then retest once.',
    ],
  },
  es: {
    captions:
      'Una herramienta marca una palabra repetida. Tú decides si es un error o si sirve para dar énfasis.',
    cycle:
      'Pasa de 12 a 9 segundos por unidad. Calcula el ahorro en 1.200 unidades y busca a alguien que lo compruebe en la planta.',
    resource: 'Elige lo que puedes aportar y conviértelo en una pequeña prueba con otra persona.',
    title: '¿Puedes iniciar un proyecto sin una idea de negocio?',
    pick: 'Puedo aportar',
    share: 'Copiar enlace del ejemplo',
    privacy: 'El enlace solo incluye el ejemplo y el idioma. Tus datos se quedan aquí.',
    site: [
      'Un lugar de prueba',
      'Pedidos en una cafetería',
      'Una hora tranquila en una cafetería y su carta.',
      'Alguien que pueda crear un asistente multilingüe para tomar pedidos.',
      'Comparar ambos procesos con 10 pedidos simulados. Anotar los productos incorrectos y el tiempo empleado.',
    ],
    experience: [
      'Experiencia práctica',
      'Pedidos atípicos con IA',
      'Cinco casos difíciles sin datos de clientes.',
      'Alguien que pueda mejorar la identificación de pedidos.',
      'Comparar las decisiones humanas y automáticas en los cinco casos. Identificar los que requieren revisión humana.',
    ],
    channel: [
      'Un contacto',
      'Prueba de un prototipo con un profesional',
      'Puedo organizar una sesión de 20 minutos con un profesional que acepte participar.',
      'Una persona que tenga un prototipo funcional y busque opiniones.',
      'Observar una tarea sin dar pistas, anotar el primer obstáculo y repetir la prueba una vez.',
    ],
  },
  pt: {
    captions:
      'A ferramenta destaca a palavra repetida. Você decide se foi um erro ou uma forma de dar ênfase.',
    cycle:
      'Passe de 12 para 9 segundos por unidade. Estime a economia em 1.200 unidades e encontre quem possa conferir o resultado no local.',
    resource: 'Escolha o que você pode oferecer e planeje um pequeno teste com outra pessoa.',
    title: 'Dá para iniciar um projeto sem uma ideia de negócio?',
    pick: 'Posso oferecer',
    share: 'Copiar link do exemplo',
    privacy: 'O link inclui apenas o exemplo e o idioma. Seus dados ficam aqui.',
    site: [
      'Um local de teste',
      'Pedidos em uma cafeteria',
      'Uma hora tranquila em uma cafeteria e o cardápio.',
      'Uma pessoa que desenvolva um assistente multilíngue para pedidos.',
      'Comparar os dois fluxos em 10 pedidos simulados. Registrar itens errados e o tempo gasto.',
    ],
    experience: [
      'Experiência prática',
      'Pedidos fora do padrão com IA',
      'Cinco casos difíceis sem dados de clientes.',
      'Uma pessoa que possa melhorar a identificação de pedidos.',
      'Comparar decisões humanas e automáticas nos cinco casos. Listar o que ainda precisa de revisão humana.',
    ],
    channel: [
      'Uma apresentação',
      'Teste de protótipo com um profissional',
      'Posso marcar 20 minutos com um profissional que aceite participar.',
      'Alguém com um protótipo funcional que queira ouvir opiniões.',
      'Observar uma tarefa sem dar dicas. Anotar o primeiro obstáculo e repetir o teste uma vez.',
    ],
  },
  fr: {
    captions:
      'Un outil repère un mot répété. À vous de dire si la personne a hésité ou voulu insister.',
    cycle:
      'Passez de 12 à 9 secondes par pièce. Estimez le gain sur 1 200 pièces et trouvez qui pourra le vérifier sur place.',
    resource: 'Choisissez ce que vous pouvez apporter et préparez un petit essai à mener à deux.',
    title: 'Peut-on lancer un projet sans idée d’entreprise ?',
    pick: 'Je peux proposer',
    share: 'Copier le lien de l’exemple',
    privacy: 'Le lien contient uniquement l’exemple et la langue. Vos saisies restent ici.',
    site: [
      'Un lieu de test',
      'Prise de commande au café',
      'Une heure creuse dans un café et sa carte.',
      'Une personne capable de créer un assistant de commande multilingue.',
      'Comparer les deux parcours sur 10 commandes fictives. Noter les erreurs et le temps passé.',
    ],
    experience: [
      'Mon expérience',
      'Commandes atypiques et IA',
      'Cinq cas difficiles sans données personnelles.',
      'Une personne capable d’améliorer la reconnaissance des commandes.',
      'Comparer les décisions humaines et automatiques sur ces cinq cas. Relever ce qui exige encore un contrôle humain.',
    ],
    channel: [
      'Une mise en relation',
      'Un prototype à l’épreuve du terrain',
      'Je peux organiser une séance de 20 minutes avec une personne du métier qui accepte de participer.',
      'Une personne qui souhaite recueillir des avis sur un prototype fonctionnel.',
      'Laisser la personne réaliser une tâche en autonomie. Noter le premier obstacle et refaire le test une fois.',
    ],
  },
  ja: {
    captions:
      '同じ言葉が続く箇所をツールが示します。言い間違いか、あえて強調したのかを判断してみましょう。',
    cycle:
      '1 個あたり 12 秒から 9 秒に短縮すると、1,200 個でどれだけ時間が浮くでしょう。現場で確かめる仲間も探せます。',
    resource: '提供できるものを一つ選んで、誰かと一緒に試せる小さな企画にしてみましょう。',
    title: '起業のアイデアがなくても、協力を呼びかけられる？',
    pick: '提供できるもの',
    share: '体験用リンクをコピー',
    privacy: 'リンクに含まれるのは例と言語だけです。入力内容は共有されません。',
    site: [
      '試せる場所',
      'カフェでの注文テスト',
      'カフェの空いている時間帯を 1 時間と、メニューを提供できます。',
      '多言語の注文アシスタントを作れる開発者を探しています。',
      '架空の注文 10 件で新旧の手順を比べ、品目の間違いと所要時間を記録します。',
    ],
    experience: [
      '現場の経験',
      'AI で例外的な注文に対応',
      '顧客情報を除いた判断の難しい注文例を 5 件用意できます。',
      '注文の認識精度を改善できる技術者を探しています。',
      '5 件について人とツールの判断を比べ、人の確認が必要な箇所を整理します。',
    ],
    channel: [
      '人の紹介',
      '現場の人に試作品を使ってもらう',
      '本人の同意を得た上で、現場の方に 20 分間試してもらえます。',
      '動く試作品があり、使い手の意見を聞きたい方を探しています。',
      '説明を挟まずに一つの作業をお願いし、最初につまずいた箇所を記録して再度試します。',
    ],
  },
}

export function idea(lang: Locale, contribution: Contribution): Draft {
  const [, title, offer, need, trial] = invitations[lang][contribution]
  return { title, offer, need, trial }
}

export function exampleTitle(lang: Locale, kind: Example) {
  return kind === 'resource'
    ? invitations[lang].title
    : kind === 'cycle'
      ? copy[lang].robot
      : copy[lang].subtitle
}

export function examplePath(lang: Locale, kind: Example) {
  return '/try/' + lang + '/' + kind + '.html'
}

export function exampleRoute(code?: string, file?: string) {
  const lang = (Object.keys(copy) as Locale[]).find((k) => k === code)
  const kind = examples.find((k) => k + '.html' === file)
  return lang && kind ? { lang, kind } : null
}
