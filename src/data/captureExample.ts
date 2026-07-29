import type { ParsedAfterOption } from '../lib/parseAfterOcr'
import type { Rarity } from '../types/cube'

/** capture_example.png 기준 정답 데이터 (AFTER 창에 보이는 값) */
export const CAPTURE_EXAMPLE = {
  src: '/capture_example.png',
  width: 270,
  height: 335,
  rarity: 'UNIQUE' as Rarity,
  rarityLabel: '유니크',
  /** AFTER 박스에 실제로 적힌 옵션 */
  afterOptions: [
    {
      option_type_id: 1,
      code: 'HP',
      name: '최대 HP 증가',
      value: 280,
      raw: '최대 HP 증가 +280',
    },
    {
      option_type_id: 1,
      code: 'HP',
      name: '최대 HP 증가',
      value: 225,
      raw: '최대 HP 증가 +225',
    },
  ] satisfies ParsedAfterOption[],
  afterLines: ['최대 HP 증가 +280', '최대 HP 증가 +225'],
  beforeLines: ['스킬 재사용 대기시간 감소 1초', '마력 +11'],
  note: '예시 이미지 AFTER 영역 정답 — OCR 결과와 비교용',
}
