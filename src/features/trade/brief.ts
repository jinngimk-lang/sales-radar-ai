import type { Locale } from './globalCopy'
import type { Role } from './planner'

export const labels = {
  en: {
    action: 'Draft a collaboration brief',
    title: 'Project title',
    offer: 'What can you offer?',
    need: 'Who or what do you need?',
    trial: 'What would you test first?',
    role: 'My role',
    buyer: 'I have an idea or a need',
    seller: 'I have skills or a product',
    broker: 'I have a channel or a test site',
    copy: 'Copy brief for my agent',
    copied: 'Brief copied',
    missing: 'Complete all four fields to continue.',
    next: 'Continue in Chinese editor',
    notice:
      'Prepare a draft here. Leave out private details and review roles and shares before publishing.',
    prompt:
      'Read public posts only. Compare possible partners, cite the original links and flag missing information. Do not publish, contact anyone or spend money.',
  },
  es: {
    action: 'Prepara una propuesta',
    title: 'Título del proyecto',
    offer: '¿Qué aportas?',
    need: '¿A quién o qué necesitas?',
    trial: '¿Qué probarías primero?',
    role: 'Mi perfil',
    buyer: 'Tengo una idea o una necesidad',
    seller: 'Ofrezco un producto o mis habilidades',
    broker: 'Tengo un canal o un lugar de prueba',
    copy: 'Copiar para mi agente',
    copied: 'Propuesta copiada',
    missing: 'Completa los cuatro campos para continuar.',
    next: 'Seguir en el editor en chino',
    notice:
      'Prepara un borrador sin datos privados. Revisa las funciones y el reparto antes de publicar.',
    prompt:
      'Lee solo publicaciones públicas. Compara posibles socios, cita los enlaces y señala las dudas. No publiques, contactes ni gastes dinero.',
  },
  pt: {
    action: 'Crie uma proposta',
    title: 'Título do projeto',
    offer: 'O que você oferece?',
    need: 'De quem ou do que precisa?',
    trial: 'O que testaria primeiro?',
    role: 'Meu perfil',
    buyer: 'Tenho uma ideia ou necessidade',
    seller: 'Tenho habilidades ou um produto',
    broker: 'Tenho um canal ou local de teste',
    copy: 'Copiar para meu agente',
    copied: 'Proposta copiada',
    missing: 'Preencha os quatro campos para continuar.',
    next: 'Continuar no editor em chinês',
    notice:
      'Crie um rascunho sem dados pessoais. Confira as funções e a divisão antes de publicar.',
    prompt:
      'Leia apenas publicações públicas. Compare parceiros, cite os links e indique o que falta. Não publique, não contate ninguém e não gaste dinheiro.',
  },
  fr: {
    action: 'Préparer un projet',
    title: 'Titre du projet',
    offer: 'Que proposez-vous ?',
    need: 'De qui ou de quoi avez-vous besoin ?',
    trial: 'Quel premier essai proposez-vous ?',
    role: 'Mon profil',
    buyer: 'J’ai une idée ou un besoin',
    seller: 'Je propose un produit ou un savoir-faire',
    broker: 'Je dispose d’un réseau ou d’un site pilote',
    copy: 'Copier pour mon agent',
    copied: 'Projet copié',
    missing: 'Remplissez les quatre champs pour continuer.',
    next: 'Continuer dans l’éditeur chinois',
    notice:
      'Préparez un brouillon sans données privées. Vérifiez les rôles et la répartition avant de publier.',
    prompt:
      'Consulte uniquement les annonces publiques. Compare les partenaires, cite les liens et indique les inconnues. Ne publie rien, ne contacte personne et ne dépense rien.',
  },
  ja: {
    action: '協力の提案を下書きする',
    title: 'プロジェクト名',
    offer: '提供できること',
    need: '必要な人やもの',
    trial: '最初に試したいこと',
    role: '自分の立場',
    buyer: 'アイデアや悩みがある',
    seller: '技術や製品がある',
    broker: '販路や試せる場所がある',
    copy: 'エージェント用にコピー',
    copied: '下書きをコピーしました',
    missing: '4つの項目を入力してください。',
    next: '中国語の編集画面へ',
    notice: '個人情報を省いて下書きを作り、公開前に役割と配分を確認してください。',
    prompt:
      '公開投稿だけを参照し、協力候補を比較してください。元のリンクと未確認点を示し、投稿、連絡、支払いは行わないでください。',
  },
  zh: {
    action: '起草合作需求',
    title: '项目名称',
    offer: '你能提供什么？',
    need: '想找谁，或缺什么？',
    trial: '第一步想怎么试？',
    role: '我的身份',
    buyer: '我有想法或需求',
    seller: '我有技术或产品',
    broker: '我有渠道或试用场地',
    copy: '复制给我的智能体',
    copied: '草稿已复制',
    missing: '请先填完四项内容。',
    next: '进入中文编辑器',
    notice: '先起草并省略隐私信息，发布前核对分工和分成。',
    prompt: '只查公开帖子。比较潜在搭档，附上原帖链接和待确认的条件。不要发布、联系他人或付款。',
  },
} as const
export const fields = { title: 64, offer: 400, need: 1200, trial: 300 } as const
export type Draft = Record<keyof typeof fields, string>
export function makeBrief(input: Draft, role: Role, lang: Locale, feed: string) {
  const t = labels[lang]
  const keys = Object.keys(fields) as (keyof Draft)[]
  if (keys.some((k) => !input[k].trim() || input[k].length > fields[k])) return null
  const kind = role === 'buyer' ? ('wish' as const) : ('team' as const)
  const text = [
    t.prompt,
    feed,
    '',
    t[role],
    ...keys.map((k) => t[k] + ' — ' + input[k].trim()),
  ].join('\n')
  return {
    role,
    kind,
    title: input.title.trim(),
    offer: input.offer.trim(),
    need: input.need.trim(),
    trial: input.trial.trim(),
    text,
  }
}
export type Brief = NonNullable<ReturnType<typeof makeBrief>>
