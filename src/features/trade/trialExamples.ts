import type { Draft } from './brief'
import type { Locale } from './globalCopy'
export const trials = {
  en: {
    sample: 'We we go live at eight.',
    captionLabel: 'Try a subtitle line on this device',
    repeat: 'Possible repeat',
    remove: 'Remove one copy',
    ok: 'No obvious repeat in this line.',
    before: 'Current (s/unit)',
    after: 'Trial (s/unit)',
    count: 'Batch size',
    saved: 'Time saved',
    added: 'Extra time',
    same: 'No time change',
    caveat: 'One station running continuously. Downtime and rejects are excluded.',
    invalid:
      'Use positive numbers up to 1,000,000. Enter whole units and up to three decimals for seconds.',
    reset: 'Reset example',
    start: 'Start a brief from this example',
    replace: 'Replace the current brief with this example? Your previous draft will be lost.',
    captionTitle: 'Subtitle review pilot',
    captionOffer: 'A small set of sample subtitles to review together.',
    captionNeed: 'An editor to tell accidental repeats from intentional ones.',
    captionTrial: 'Review ten lines and record any incorrect flags.',
    cycleTitle: 'Robot loading trial',
    cycleOffer: 'A cycle time comparison for one workstation.',
    cycleNeed: 'A robotics integrator to validate the estimate on a test run.',
    cycleTrial:
      'Compare {a} and {b} s/unit for {n} units. Measure stoppages and rejected units separately.',
  },
  es: {
    sample: 'Vamos a a empezar a las ocho.',
    captionLabel: 'Prueba una línea de subtítulos en este dispositivo',
    repeat: 'Posible repetición',
    remove: 'Quitar una copia',
    ok: 'No se detectan repeticiones evidentes.',
    before: 'Actual (s/unidad)',
    after: 'Prueba (s/unidad)',
    count: 'Unidades del lote',
    saved: 'Tiempo ahorrado',
    added: 'Tiempo adicional',
    same: 'Sin cambios',
    caveat: 'Una estación en marcha continua. No incluye paradas ni piezas rechazadas.',
    invalid:
      'Usa números positivos hasta 1.000.000. Indica unidades enteras y hasta tres decimales para los segundos.',
    reset: 'Restablecer ejemplo',
    start: 'Crear una propuesta con este ejemplo',
    replace: '¿Quieres reemplazar la propuesta actual? Se perderá el borrador anterior.',
    captionTitle: 'Prueba de revisión de subtítulos',
    captionOffer: 'Una muestra de subtítulos para revisar en conjunto.',
    captionNeed: 'Un editor para distinguir los errores de las repeticiones intencionadas.',
    captionTrial: 'Revisar diez líneas y registrar las alertas erróneas.',
    cycleTitle: 'Prueba de carga con robot',
    cycleOffer: 'Una comparación de tiempos de ciclo en una estación.',
    cycleNeed: 'Un integrador de robótica para comprobar la estimación en una prueba.',
    cycleTrial:
      'Comparar {a} y {b} s/unidad en un lote de {n} unidades. Registrar por separado las paradas y los rechazos.',
  },
  pt: {
    sample: 'A transmissão começa começa às oito.',
    captionLabel: 'Teste uma linha de legenda neste dispositivo',
    repeat: 'Possível repetição',
    remove: 'Remover uma ocorrência',
    ok: 'Nenhuma repetição óbvia nesta linha.',
    before: 'Atual (s/unidade)',
    after: 'Teste (s/unidade)',
    count: 'Unidades por lote',
    saved: 'Tempo economizado',
    added: 'Tempo extra',
    same: 'Sem alteração',
    caveat: 'Uma estação em operação contínua. Exclui paradas e peças rejeitadas.',
    invalid:
      'Use números positivos até 1.000.000. Informe unidades inteiras e até três casas decimais para os segundos.',
    reset: 'Restaurar exemplo',
    start: 'Criar uma proposta com este exemplo',
    replace: 'Substituir a proposta atual? O rascunho anterior será perdido.',
    captionTitle: 'Teste de revisão de legendas',
    captionOffer: 'Uma amostra de legendas para revisarmos juntos.',
    captionNeed: 'Um editor para distinguir erros de repetições intencionais.',
    captionTrial: 'Revisar dez linhas e registrar falsos alertas.',
    cycleTitle: 'Teste de carga com robô',
    cycleOffer: 'Uma comparação de tempos de ciclo em uma estação.',
    cycleNeed: 'Um integrador de robótica para testar a estimativa.',
    cycleTrial:
      'Comparar {a} e {b} s/unidade em um lote de {n} unidades. Anotar paradas e rejeições separadamente.',
  },
  fr: {
    sample: 'Le direct commence à à huit heures.',
    captionLabel: 'Testez un sous-titre sur cet appareil',
    repeat: 'Répétition possible',
    remove: 'Supprimer un doublon',
    ok: 'Pas de répétition évidente dans cette ligne.',
    before: 'Actuel (s/pièce)',
    after: 'Essai (s/pièce)',
    count: 'Taille du lot',
    saved: 'Temps gagné',
    added: 'Temps supplémentaire',
    same: 'Durée inchangée',
    caveat: 'Un poste en fonctionnement continu. Arrêts et rebuts exclus.',
    invalid:
      'Utilisez des valeurs positives jusqu’à 1 000 000. Indiquez un nombre entier de pièces et trois décimales au maximum pour les secondes.',
    reset: 'Réinitialiser',
    start: 'Préparer un projet avec cet exemple',
    replace: 'Remplacer le projet en cours ? Le brouillon précédent sera perdu.',
    captionTitle: 'Essai de relecture des sous-titres',
    captionOffer: 'Un échantillon de sous-titres à relire ensemble.',
    captionNeed:
      'Une personne capable de distinguer les doublons accidentels des répétitions volontaires.',
    captionTrial: 'Relire dix lignes et noter les fausses alertes.',
    cycleTitle: 'Essai de chargement robotisé',
    cycleOffer: 'Une comparaison de temps de cycle sur un poste.',
    cycleNeed: 'Un intégrateur en robotique pour vérifier cette estimation sur le terrain.',
    cycleTrial:
      'Comparer {a} et {b} s/pièce sur un lot de {n} pièces. Relever séparément les arrêts et les rebuts.',
  },
  ja: {
    sample: '今夜は八時に配信を配信を始めます。',
    captionLabel: 'この端末で字幕を1行チェック',
    repeat: '重複の可能性',
    remove: '重複を1つ削除',
    ok: '明らかな重複は見つかりません。',
    before: '現在（秒/個）',
    after: '試験（秒/個）',
    count: 'ロット数（個）',
    saved: '短縮時間',
    added: '増加時間',
    same: '時間の変化なし',
    caveat: '1つの作業台で連続稼働した場合の試算です。停止時間や不良品は含みません。',
    invalid: '100万以下の正の数を入力してください。個数は整数、秒数は小数第3位までです。',
    reset: '例に戻す',
    start: 'この例から下書きを作る',
    replace: '今の下書きをこの例に置き換えますか？元の内容は失われます。',
    captionTitle: '字幕チェックの試行',
    captionOffer: '一緒に確認する字幕のサンプル。',
    captionNeed: '意図的な繰り返しとミスを見分けられる編集者。',
    captionTrial: '字幕を10行確認し、誤検出を記録する。',
    cycleTitle: 'ロボットによる投入作業の試験',
    cycleOffer: '1つの作業台でのサイクルタイムの比較。',
    cycleNeed: '実機で試算を検証できるロボットシステムの専門家。',
    cycleTrial: '1個あたり{a}秒と{b}秒を{n}個で比較し、停止時間と不良品の数を別途記録する。',
  },
  zh: {
    sample: '我们我们今晚八点开播。',
    captionLabel: '试着输入一行字幕，仅在本机检查',
    repeat: '疑似重复',
    remove: '删去一处重复',
    ok: '这一行没有明显的重复词。',
    before: '当前秒数 / 件',
    after: '试点秒数 / 件',
    count: '批量（件）',
    saved: '预计节省',
    added: '预计增加',
    same: '用时不变',
    caveat: '按单工位连续运行试算，未计入停机和不良品。',
    invalid: '请输入不超过 100 万的正数。件数须为整数，秒数最多保留三位小数。',
    reset: '重置示例',
    start: '用示例起草合作需求',
    replace: '用示例替换当前草稿？替换后，原有内容将丢失。',
    captionTitle: '字幕校对试点',
    captionOffer: '可共同复核的一组字幕样例。',
    captionNeed: '能区分刻意重复与编辑失误的剪辑师。',
    captionTrial: '先校对十行字幕，记录误报。',
    cycleTitle: '机械臂上料试点',
    cycleOffer: '一份单工位作业节拍对比。',
    cycleNeed: '能在现场核实试算结果的机器人集成商。',
    cycleTrial: '比较每件 {a} 秒与 {b} 秒两种情况，样本量为 {n} 件。另行记录停机时间和不良品数量。',
  },
} as const

export type TrialKind = 'captions' | 'cycle'
export const initialCycle = { before: '12', after: '9', count: '1200' }

export function captionRepeat(line: string) {
  const western = /(^|[^\p{L}\p{M}])([\p{L}\p{M}]+)\s+\2(?=$|[^\p{L}\p{M}])/iu
  const cjk = /([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{2,6})\1/u
  const match = western.exec(line) ?? cjk.exec(line)
  if (!match) return null
  return {
    word: match[2] ?? match[1],
    suggestion: line.replace(match[2] ? western : cjk, match[2] ? '$1$2' : '$1'),
  }
}

export function cycleEstimate(input: typeof initialCycle) {
  function read(raw: string, integer = false) {
    const text = raw.normalize('NFKC').trim().replace(',', '.')
    if (!(integer ? /^\d+$/ : /^(?:\d+|\d*\.\d{1,3})$/).test(text)) return 0
    const value = Number(text)
    return value <= 1000000 ? value : 0
  }
  const before = read(input.before)
  const after = read(input.after)
  const count = read(input.count, true)
  if (!before || !after || !count) return null
  const deltaMs = Math.round(before * 1000) - Math.round(after * 1000)
  return { before, after, count, secondsSaved: (deltaMs * count) / 1000 }
}

export function trialDraft(
  kind: TrialKind,
  lang: Locale,
  input: typeof initialCycle,
): Draft | null {
  const t = trials[lang]
  // Leave subtitle source text on the device, including when a brief is copied.
  if (kind === 'captions')
    return {
      title: t.captionTitle,
      offer: t.captionOffer,
      need: t.captionNeed,
      trial: t.captionTrial,
    }

  const result = cycleEstimate(input)
  if (!result) return null
  const number = new Intl.NumberFormat(lang)
  return {
    title: t.cycleTitle,
    offer: t.cycleOffer,
    need: t.cycleNeed,
    trial: t.cycleTrial
      .replace('{a}', number.format(result.before))
      .replace('{b}', number.format(result.after))
      .replace('{n}', number.format(result.count)),
  }
}
