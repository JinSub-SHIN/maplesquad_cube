import type { CubeOptionType, EquipmentType } from '../types/cube'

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
