import {
  CUBE_OPTION_TYPES,
  OPTION_ALIASES,
  shortOptionLabel,
} from '../data/cubeOptions'
import type { CubeOptionType } from '../types/cube'

export type ParsedAfterOption = {
  option_type_id: number
  code: string
  name: string
  /** 화면용 짧은 이름 (HP, 방어력 등) */
  label: string
  raw: string
}

const MAX_AFTER_LINES = 3
/** 후보 매칭 최소 유사도 (0~1) */
const MIN_SCORE = 0.42

function normalizeOcrText(text: string): string {
  return text
    .replace(/[|!'"«»~^=_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 수치·기호 제거하고 종류 비교용 문자열로 */
export function normalizeForMatch(text: string): string {
  return normalizeOcrText(text)
    // HP 오인식: GH, HN, IH, NP 등
    .replace(/\bG\s*H\b/gi, 'HP')
    .replace(/\bH\s*N\b/gi, 'HP')
    .replace(/\bI\s*H\b/gi, 'HP')
    .replace(/\bN\s*P\b/gi, 'HP')
    .replace(/[ＨｈНн]/g, 'H')
    .replace(/[ＰｐРр]/g, 'P')
    .replace(/\+\s*\d+(?:\.\d+)?%?/g, ' ')
    .replace(/[eE]\s*\d+/g, ' ') // e280 → +280 오인
    .replace(/\d+(?:\.\d+)?%/g, ' ')
    .replace(/\d+/g, ' ')
    .replace(/%/g, '%')
    .replace(/통기|증기|중가|중기|즘가|름기|물기/g, '증가')
    .replace(/치대|쵀대|Hoe|He\b/gi, '최대')
    .replace(/공격시/g, '공격시')
    .replace(/공격\s*시/g, '공격시')
    .replace(/데미쥐|데미치|데미시/g, '데미지')
    .replace(/방여력|방여|빌디력/g, '방어력')
    .replace(/[^\w가-힣%]/gi, '')
    .toLowerCase()
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  const row = new Array<number>(b.length + 1)
  for (let j = 0; j <= b.length; j += 1) row[j] = j

  for (let i = 1; i <= a.length; i += 1) {
    let prev = i - 1
    row[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const cur = row[j]
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost)
      prev = cur
    }
  }
  return row[b.length]
}

function similarity(a: string, b: string): number {
  if (!a || !b) return 0
  if (a === b) return 1
  if (a.includes(b) || b.includes(a)) {
    const shorter = Math.min(a.length, b.length)
    const longer = Math.max(a.length, b.length)
    return 0.72 + (shorter / longer) * 0.28
  }
  const dist = levenshtein(a, b)
  return 1 - dist / Math.max(a.length, b.length)
}

function candidateKeys(option: CubeOptionType): string[] {
  const aliases = OPTION_ALIASES[option.code] ?? []
  return [option.name, ...aliases].map((item) => normalizeForMatch(item))
}

function scoreAgainstOption(ocrNorm: string, option: CubeOptionType): number {
  if (!ocrNorm || ocrNorm.length < 2) return 0

  let best = 0
  for (const key of candidateKeys(option)) {
    best = Math.max(best, similarity(ocrNorm, key))
  }

  // 키워드 보너스 (깨진 OCR에서도 핵심어가 남으면 가산)
  const packed = ocrNorm
  const hasHpLetters = /hp|gh|hn|ih/.test(packed)
  const hasIncrease = /증가|통기|증기/.test(packed)
  const hasMax = /최대|치대/.test(packed)

  if (option.code === 'HP') {
    if (hasHpLetters) best = Math.max(best, 0.9)
    if (hasHpLetters && hasIncrease) best = Math.max(best, 0.95)
    if (hasMax && hasIncrease) best = Math.max(best, 0.88)
    if (hasMax || (hasIncrease && hasHpLetters)) best = Math.max(best, 0.85)
  }
  if (option.code === 'CRITICAL_DAMAGE' && /크리|크뎀|데미지/.test(packed)) {
    if (/크리/.test(packed) && /데미지|뎀/.test(packed)) best = Math.max(best, 0.82)
  }
  if (option.code === 'CRITICAL_RATE' && /크리|크확|확률/.test(packed)) {
    if (/확률/.test(packed) || (/크리/.test(packed) && !/데미지|뎀/.test(packed))) {
      best = Math.max(best, 0.78)
    }
  }
  if (option.code === 'ATK_PERCENT' && /공격/.test(packed) && /%/.test(ocrNorm + packed)) {
    best = Math.max(best, 0.88)
  }
  if (option.code === 'ATK' && /공격력|공격/.test(packed) && !/%/.test(ocrNorm)) {
    best = Math.max(best, 0.75)
  }
  if (option.code === 'MATK_PERCENT' && /마력/.test(packed) && /%/.test(ocrNorm)) {
    best = Math.max(best, 0.88)
  }
  if (option.code === 'DEF' && /방어/.test(packed)) best = Math.max(best, 0.8)
  if (option.code === 'COOLDOWN' && /재사용|쿨|대기/.test(packed)) {
    best = Math.max(best, 0.8)
  }
  if (option.code === 'ATTACK_SPEED' && /공속|공격속도/.test(packed)) {
    best = Math.max(best, 0.8)
  }
  if (option.code === 'STUN' && /기절/.test(packed)) best = Math.max(best, 0.85)
  if (option.code === 'INVINCIBLE' && /무적/.test(packed)) best = Math.max(best, 0.85)
  if (option.code === 'IGNORE_DAMAGE' && /무시/.test(packed)) {
    best = Math.max(best, 0.8)
  }

  // % 유무로 평타/퍼센트 옵션 구분
  const hasPercent = /%/.test(ocrNorm) || /퍼센트|percent/i.test(ocrNorm)
  if (hasPercent && option.category !== 'PERCENT' && option.code !== 'IGNORE_DAMAGE') {
    best *= 0.7
  }
  if (!hasPercent && (option.code === 'ATK_PERCENT' || option.code === 'MATK_PERCENT')) {
    best *= 0.65
  }

  return best
}

/** OCR 한 줄 → 후보 DB에서 가장 가까운 옵션 */
export function matchOptionCandidate(line: string): CubeOptionType | null {
  const cleaned = normalizeOcrText(line)
  if (cleaned.length < 2) return null
  if (/^a?fter$/i.test(cleaned)) return null
  if (/^before$/i.test(cleaned)) return null

  const ocrNorm = normalizeForMatch(cleaned)
  if (ocrNorm.length < 2) return null

  let best: CubeOptionType | null = null
  let bestScore = 0

  for (const option of CUBE_OPTION_TYPES) {
    const score = scoreAgainstOption(ocrNorm, option)
    if (score > bestScore) {
      bestScore = score
      best = option
    }
  }

  if (!best || bestScore < MIN_SCORE) return null
  return best
}

function toParsed(option: CubeOptionType, raw: string): ParsedAfterOption {
  return {
    option_type_id: option.id,
    code: option.code,
    name: option.name,
    label: shortOptionLabel(option),
    raw,
  }
}

/**
 * 줄 단위 OCR 결과 → 옵션 종류만 파싱.
 * 각 줄은 후보 DB에 퍼지 매칭되어 자동 보정됩니다.
 */
export function parseAfterOcrText(text: string): ParsedAfterOption[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => normalizeOcrText(line))
    .filter((line) => line.length >= 2)
    .filter((line) => !/^a?fter$/i.test(line))
    .filter((line) => !/^before$/i.test(line))
    .slice(0, MAX_AFTER_LINES)

  const parsed: ParsedAfterOption[] = []
  for (const line of lines) {
    const option = matchOptionCandidate(line)
    if (!option) continue
    parsed.push(toParsed(option, line))
  }
  return parsed
}

export function optionsFingerprint(options: ParsedAfterOption[]): string {
  return options
    .map((item) => String(item.option_type_id))
    .sort()
    .join('|')
}
