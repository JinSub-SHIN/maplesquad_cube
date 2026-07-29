import type { CubeOptionType, EquipmentType } from '../types/cube'

/**
 * 메이플 큐브 AFTER에 등장 가능한 후보 옵션 (종류만).
 * OCR 오타는 이 목록에 가장 가까운 항목으로 보정합니다.
 * ※ 이 목록 외 옵션은 등장하지 않음 — 추가/삭제 금지
 */
export const CUBE_OPTION_TYPES: CubeOptionType[] = [
  { idx: 0, id: 1, code: 'HP', name: '최대 HP 증가', category: 'STAT' },
  { idx: 1, id: 2, code: 'DEF', name: '방어력 증가', category: 'STAT' },
  { idx: 2, id: 3, code: 'ATK', name: '공격력 증가', category: 'STAT' },
  { idx: 3, id: 4, code: 'ATK_PERCENT', name: '공격력% 증가', category: 'PERCENT' },
  { idx: 4, id: 5, code: 'MATK', name: '마력 증가', category: 'STAT' },
  { idx: 5, id: 6, code: 'MATK_PERCENT', name: '마력% 증가', category: 'PERCENT' },
  { idx: 6, id: 7, code: 'CRITICAL_RATE', name: '크리티컬 확률 증가', category: 'CRITICAL' },
  { idx: 7, id: 8, code: 'CRITICAL_DAMAGE', name: '크리티컬 데미지 증가', category: 'CRITICAL' },
  { idx: 8, id: 9, code: 'ATTACK_SPEED', name: '공격속도 증가', category: 'ETC' },
  { idx: 9, id: 10, code: 'COOLDOWN', name: '스킬 재사용 대기시간 감소', category: 'ETC' },
  { idx: 10, id: 11, code: 'STUN', name: '피격 시 일정 확률로 기절', category: 'STATUS' },
  {
    idx: 11,
    id: 12,
    code: 'IGNORE_DAMAGE',
    name: '피격 시 일정 확률로 데미지 % 무시',
    category: 'STATUS',
  },
  {
    idx: 12,
    id: 13,
    code: 'INVINCIBLE',
    name: '피격 시 일정 확률로 무적',
    category: 'STATUS',
  },
]

/** OCR 매칭용 별칭 (표기 변형) — 위 TYPES에 대응하는 것만 */
export const OPTION_ALIASES: Record<string, string[]> = {
  HP: ['최대HP증가', '최대HP', 'HP증가'],
  DEF: ['방어력증가', '방어력'],
  ATK: ['공격력증가', '공격력'],
  ATK_PERCENT: ['공격력%증가', '공격력증가%', '공격력%'],
  MATK: ['마력증가', '마력'],
  MATK_PERCENT: ['마력%증가', '마력증가%', '마력%'],
  CRITICAL_RATE: ['크리티컬확률증가', '크리확률', '크확'],
  CRITICAL_DAMAGE: ['크리티컬데미지증가', '크리데미지', '크뎀'],
  ATTACK_SPEED: ['공격속도증가', '공속'],
  COOLDOWN: ['스킬재사용대기시간감소', '재사용대기시간감소', '쿨감'],
  STUN: ['피격시일정확률로기절', '기절'],
  IGNORE_DAMAGE: ['피격시일정확률로데미지%무시', '데미지무시'],
  INVINCIBLE: ['피격시일정확률로무적', '무적'],
}

export const CUBE_OPTION_BY_ID = Object.fromEntries(
  CUBE_OPTION_TYPES.map((option) => [option.id, option]),
) as Record<number, CubeOptionType>

export const RARITY_LABEL: Record<string, string> = {
  UNIQUE: '유니크',
  LEGENDARY: '레전드리',
}

export const EQUIPMENT_TYPES: EquipmentType[] = [
  'WEAPON',
  'HAT',
  'GLOVE',
  'SHOES',
]

export const EQUIPMENT_LABEL: Record<EquipmentType, string> = {
  WEAPON: '무기',
  HAT: '모자',
  GLOVE: '장갑',
  SHOES: '신발',
}

/** 결과 화면 옵션 표시 순서 (작을수록 위) */
export const OPTION_DISPLAY_ORDER: Record<number, number> = {
  4: 1, // 공격력% 증가
  6: 2, // 마력% 증가
  3: 3, // 공격력 증가
  5: 4, // 마력 증가
  7: 5, // 크리티컬 확률 증가
  8: 6, // 크리티컬 데미지 증가
  10: 7, // 스킬 재사용 대기시간 감소
  2: 8, // 방어력 증가
  // 그 외(HP, 공속, 상태이상 등)는 뒤로
}

export function getOptionDisplayOrder(optionId: number): number {
  return OPTION_DISPLAY_ORDER[optionId] ?? 100 + optionId
}

export function shortOptionLabel(option: CubeOptionType): string {
  switch (option.code) {
    case 'HP':
      return 'HP'
    case 'DEF':
      return '방어력'
    case 'ATK':
      return '공격력'
    case 'ATK_PERCENT':
      return '공퍼'
    case 'MATK':
      return '마력'
    case 'MATK_PERCENT':
      return '마퍼'
    case 'CRITICAL_RATE':
      return '크확'
    case 'CRITICAL_DAMAGE':
      return '크뎀'
    case 'ATTACK_SPEED':
      return '공속'
    case 'COOLDOWN':
      return '쿨감'
    case 'STUN':
      return '기절'
    case 'IGNORE_DAMAGE':
      return '뎀무'
    case 'INVINCIBLE':
      return '무적'
    default:
      return option.name
  }
}
