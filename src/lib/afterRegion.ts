export type AbsoluteRegion = {
  x: number
  y: number
  width: number
  height: number
}

/**
 * 포텐셜 창 기준 AFTER 옵션은 항상 같은 상대 위치.
 * capture_example(270×335) 실측:
 * - BEFORE 글씨 ~x 132~146, AFTER 글씨 ~x 170~
 * - 옵션 1줄 y≈197~208, 2줄 y≈220~237
 */
export const AFTER_REGION_RATIO = {
  x: 0.63,
  y: 0.588,
  width: 0.2,
  height: 0.125,
} as const

export function getAfterRegionInCrop(
  cropWidth: number,
  cropHeight: number,
): AbsoluteRegion {
  return {
    x: Math.round(cropWidth * AFTER_REGION_RATIO.x),
    y: Math.round(cropHeight * AFTER_REGION_RATIO.y),
    width: Math.round(cropWidth * AFTER_REGION_RATIO.width),
    height: Math.round(cropHeight * AFTER_REGION_RATIO.height),
  }
}

/** 실측 비율 고정 (포텐셜 창만 크롭되면 AFTER는 항상 여기) */
export function resolveAfterRegion(
  canvas: HTMLCanvasElement,
  override: AbsoluteRegion | null,
): AbsoluteRegion {
  if (override) return override
  return getAfterRegionInCrop(canvas.width, canvas.height)
}

export function nudgeRegion(
  region: AbsoluteRegion,
  canvasW: number,
  canvasH: number,
  dx: number,
  dy: number,
  dW = 0,
  dH = 0,
): AbsoluteRegion {
  const next = {
    x: Math.max(0, Math.min(canvasW - 8, region.x + dx)),
    y: Math.max(0, Math.min(canvasH - 8, region.y + dy)),
    width: Math.max(24, region.width + dW),
    height: Math.max(24, region.height + dH),
  }
  if (next.x + next.width > canvasW) next.width = canvasW - next.x
  if (next.y + next.height > canvasH) next.height = canvasH - next.y
  return next
}
