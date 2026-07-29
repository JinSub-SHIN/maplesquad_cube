export type OptionCategory =
  | 'STAT'
  | 'PERCENT'
  | 'CRITICAL'
  | 'ETC'
  | 'STATUS'

export type EquipmentType = 'WEAPON' | 'HAT' | 'GLOVE' | 'SHOES'

export type Rarity = 'UNIQUE' | 'LEGENDARY'

export type CubeOptionType = {
  idx: number
  id: number
  code: string
  name: string
  category: OptionCategory
}

/** cube_result 테이블 행 — 옵션 종류만 저장 (수치는 없음) */
export type CubeResult = {
  id: number
  equipment_type: EquipmentType
  rarity: Rarity
  option_type_id: number
  created_at: string
}

export type CubeResultView = CubeResult & {
  option: CubeOptionType
}
