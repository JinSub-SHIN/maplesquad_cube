import type { AbsoluteRegion } from './afterRegion'

/**
 * POTENTIAL 창 가운데 등급 배너 (유니크=노랑 / 레전더리=초록)
 * capture_example 실측: y 148~162 / 335 → 약 0.442~0.484
 * 박스는 배너보다 아래로 조금 더 크게 잡음 (여유)
 */
export const RARITY_REGION_RATIO = {
  x: 0.03,
  y: 0.448,
  width: 0.94,
  height: 0.072,
} as const

export function getRarityRegionInCrop(
  cropWidth: number,
  cropHeight: number,
): AbsoluteRegion {
  return {
    x: Math.round(cropWidth * RARITY_REGION_RATIO.x),
    y: Math.round(cropHeight * RARITY_REGION_RATIO.y),
    width: Math.round(cropWidth * RARITY_REGION_RATIO.width),
    height: Math.round(cropHeight * RARITY_REGION_RATIO.height),
  }
}
