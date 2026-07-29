import type { ParsedAfterOption } from '../lib/parseAfterOcr'
import type { Rarity } from '../types/cube'

/** capture_example.png 기준 정답 (옵션 종류만) */
export const CAPTURE_EXAMPLE = {
  src: '/capture_example.png',
  width: 270,
  height: 335,
  rarity: 'UNIQUE' as Rarity,
  rarityLabel: '유니크',
  afterOptions: [
    {
      option_type_id: 1,
      code: 'HP',
      name: '최대 HP 증가',
      label: 'HP',
      raw: '최대 HP 증가 +280',
    },
    {
      option_type_id: 1,
      code: 'HP',
      name: '최대 HP 증가',
      label: 'HP',
      raw: '최대 HP 증가 +225',
    },
  ] satisfies ParsedAfterOption[],
  afterLines: ['HP', 'HP'],
  beforeLines: ['쿨감', '마력'],
  note: '예시 이미지 AFTER — 옵션 종류만 비교',
}
