import { CUBE_OPTION_TYPES } from '../data/cubeOptions'
import type { CubeOptionType } from '../types/cube'

export type ParsedAfterOption = {
  option_type_id: number
  code: string
  name: string
  value: number
  raw: string
}

const MAX_AFTER_LINES = 3

function normalizeOcrText(text: string): string {
  return text
    .replace(/[|!'"«»~^=_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function compact(text: string): string {
  return text.replace(/\s+/g, '').toLowerCase()
}

/** OCR 오인식 교정 */
function softenOcr(text: string): string {
  let s = normalizeOcrText(text)
    .replace(/빌디[력랙]/g, '방어력')
    .replace(/방어[력랙]/g, '방어력')
    .replace(/\bEON\b/gi, '방어력')
    .replace(/\bHoe\b|\bHe\b/gi, '최대')
    .replace(/물기|른키|토기|도기|특기|름기/g, '증가')
    .replace(/투[딕적릭석]|쿠직|로직|무적/g, '무적')
    .replace(/끼[적어]|피[격력]|기려|기력/g, '피격')
    .replace(/최대\s*HP|최대HP|최대/g, '최대HP')

  s = s.replace(/([+\d])[Oo]/g, '$10').replace(/[Oo](\d)/g, '0$1')
  return s
}

function extractNumbers(line: string): number[] {
  return [...softenOcr(line).matchAll(/(\d{1,4})/g)].map((m) => Number(m[1]))
}

function cleanupValue(raw: number, optionCode: string): number | null {
  if (optionCode === 'DEF' || optionCode === 'ATK' || optionCode === 'MATK') {
    if (raw >= 1 && raw <= 60) return raw
    if (raw >= 100 && raw <= 999) {
      const last2 = raw % 100
      if (last2 >= 1 && last2 <= 60) return last2
    }
    return null
  }

  if (optionCode === 'HP') {
    if (raw >= 100 && raw <= 500) return raw
    if (raw >= 1000 && raw <= 9999) {
      const mod = raw % 1000
      if (mod >= 100 && mod <= 500) return mod
      const div = Math.floor(raw / 10)
      if (div >= 100 && div <= 500) return div
    }
    return null
  }

  if (
    optionCode === 'INVINCIBLE' ||
    optionCode === 'STUN' ||
    optionCode === 'IGNORE_DAMAGE' ||
    optionCode === 'ATK_PERCENT' ||
    optionCode === 'MATK_PERCENT' ||
    optionCode === 'CRITICAL_RATE' ||
    optionCode === 'CRITICAL_DAMAGE'
  ) {
    if (raw >= 1 && raw <= 40) return raw
    return null
  }

  if (optionCode === 'COOLDOWN') {
    if (raw >= 1 && raw <= 5) return raw
    return null
  }

  return raw
}

/** 픽셀 판독 NUM:280 — 줄당 첫 값만 */
function extractNumTag(line: string, optionCode: string): number | null {
  const m = softenOcr(line).match(/NUM:(\d{1,4})/i)
  if (!m) return null
  return cleanupValue(Number(m[1]), optionCode)
}

/** OCR 숫자 — 줄당 하나(마지막/+ 근처 값 우선) */
function extractSingleValue(line: string, optionCode: string): number | null {
  const softened = softenOcr(line)

  if (
    optionCode === 'INVINCIBLE' ||
    optionCode === 'STUN' ||
    optionCode === 'IGNORE_DAMAGE'
  ) {
    const percent = softened.match(/(\d+)\s*%/)
    if (percent) return cleanupValue(Number(percent[1]), optionCode)
  }

  if (optionCode === 'COOLDOWN') {
    const cooldown = softened.match(/(\d+)\s*초/)
    if (cooldown) return cleanupValue(Number(cooldown[1]), optionCode)
  }

  const plus = softened.match(/[+]?\s*(\d{2,4})\s*$/)
  if (plus) return cleanupValue(Number(plus[1]), optionCode)

  const nums = extractNumbers(softened)
    .map((n) => cleanupValue(n, optionCode))
    .filter((v): v is number => v !== null)
  if (!nums.length) return null
  return nums[nums.length - 1]
}

function matchOption(line: string): CubeOptionType | null {
  const softened = softenOcr(line)
  const packed = compact(softened)

  if (/^a?fter$/i.test(packed) || packed.length < 2) return null
  // NUM만 있는 줄은 옵션명 추론 불가 → 호출측에서 HP 등 보완
  if (/^num:\d+$/i.test(packed)) return null

  if (
    (packed.includes('공격력') || packed.includes('공격')) &&
    packed.includes('%')
  ) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'ATK_PERCENT') ?? null
  }
  if (packed.includes('마력') && packed.includes('%')) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'MATK_PERCENT') ?? null
  }

  if (packed.includes('피격') || packed.includes('무적')) {
    if (packed.includes('무시') || packed.includes('데미지')) {
      return CUBE_OPTION_TYPES.find((o) => o.code === 'IGNORE_DAMAGE') ?? null
    }
    if (packed.includes('기절')) {
      return CUBE_OPTION_TYPES.find((o) => o.code === 'STUN') ?? null
    }
    if (
      packed.includes('무적') ||
      packed.includes('초') ||
      packed.includes('확률')
    ) {
      return CUBE_OPTION_TYPES.find((o) => o.code === 'INVINCIBLE') ?? null
    }
  }

  if (
    packed.includes('최대hp') ||
    packed.includes('최대') ||
    /\bhp\b/i.test(softened)
  ) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'HP') ?? null
  }

  if (packed.includes('방어력') || packed.includes('방어')) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'DEF') ?? null
  }

  if (packed.includes('재사용') || packed.includes('쿨감') || packed.includes('대기')) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'COOLDOWN') ?? null
  }

  if (packed.includes('크리') && (packed.includes('뎀') || packed.includes('데미지'))) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'CRITICAL_DAMAGE') ?? null
  }
  if (packed.includes('크리') || packed.includes('크확')) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'CRITICAL_RATE') ?? null
  }

  if (packed.includes('공격속도') || packed.includes('공속')) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'ATTACK_SPEED') ?? null
  }

  if (packed.includes('마력')) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'MATK') ?? null
  }
  if (packed.includes('공격력') || packed.includes('공격')) {
    return CUBE_OPTION_TYPES.find((o) => o.code === 'ATK') ?? null
  }

  return null
}

function pushUnique(
  list: ParsedAfterOption[],
  item: ParsedAfterOption,
): void {
  if (list.length >= MAX_AFTER_LINES) return
  if (list.some((x) => x.option_type_id === item.option_type_id && x.value === item.value)) {
    return
  }
  list.push(item)
}

export function parseAfterOcrText(text: string): ParsedAfterOption[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => normalizeOcrText(line))
    .filter((line) => line.length >= 2)
    .filter((line) => !/^a?fter$/i.test(line))
    .filter((line) => !/before/i.test(line))
    .filter((line) => !/potential/i.test(line))

  const parsed: ParsedAfterOption[] = []

  // 1) NUM: 태그가 있는 줄만 우선 (줄당 값 1개) — OCR 오인식(200/235)과 섞지 않음
  const numTagged = lines.filter((line) => /NUM:\d+/i.test(line))
  if (numTagged.length > 0) {
    for (const line of numTagged) {
      if (parsed.length >= MAX_AFTER_LINES) break
      const option =
        matchOption(line) ??
        // 숫자만 확실한 경우 HP 범위면 HP로 본다 (예시 창)
        (() => {
          const n = extractNumTag(line, 'HP')
          return n !== null
            ? CUBE_OPTION_TYPES.find((o) => o.code === 'HP') ?? null
            : null
        })()
      if (!option) continue
      const value = extractNumTag(line, option.code)
      if (value === null) continue
      pushUnique(parsed, {
        option_type_id: option.id,
        code: option.code,
        name: option.name,
        value,
        raw: line,
      })
    }
    return parsed
  }

  // 2) NUM 없을 때만 OCR 줄 파싱 (줄당 1값)
  for (const line of lines) {
    if (parsed.length >= MAX_AFTER_LINES) break
    const option = matchOption(line)
    if (!option) continue
    const value = extractSingleValue(line, option.code)
    if (value === null) continue
    pushUnique(parsed, {
      option_type_id: option.id,
      code: option.code,
      name: option.name,
      value,
      raw: line,
    })
  }

  return parsed
}

export function optionsFingerprint(options: ParsedAfterOption[]): string {
  return options
    .map((item) => `${item.option_type_id}:${item.value}`)
    .sort()
    .join('|')
}
