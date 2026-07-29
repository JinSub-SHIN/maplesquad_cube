export type AbsoluteRegion = {
  x: number
  y: number
  width: number
  height: number
}

/**
 * capture_live / capture_example(270×335) 실측
 * - AFTER 라벨 ≈ y 0.53
 * - 옵션 1줄 ≈ y 0.59
 * - 옵션 2줄 ≈ y 0.66~0.70
 * → 라벨 바로 아래부터 옵션 2~3줄까지
 */
export const AFTER_REGION_RATIO = {
  x: 0.505,
  y: 0.555,
  width: 0.43,
  height: 0.175,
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

function isAfterCyan(r: number, g: number, b: number): boolean {
  // AFTER 라벨 하늘색 (옵션 글씨 틴트와 구분: 더 선명한 cyan)
  return b > 150 && g > 140 && r < 200 && b >= r + 15 && g >= r
}

/**
 * 캔버스에서 AFTER 라벨(하늘색)을 찾아
 * 그 아래 옵션 텍스트 영역만 반환합니다.
 */
export function detectAfterRegionInCrop(
  canvas: HTMLCanvasElement,
): AbsoluteRegion | null {
  const w = canvas.width
  const h = canvas.height
  if (w < 8 || h < 8) return null

  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  const { data } = ctx.getImageData(0, 0, w, h)
  // 라벨은 비교 패널 상단(대략 0.48~0.58)에만 있음
  const x0 = Math.floor(w * 0.48)
  const x1 = Math.floor(w * 0.9)
  const y0 = Math.floor(h * 0.48)
  const y1 = Math.floor(h * 0.59)

  let bestY = -1
  let bestScore = 0

  for (let y = y0; y < y1; y += 1) {
    let score = 0
    for (let x = x0; x < x1; x += 1) {
      const i = (y * w + x) * 4
      if (isAfterCyan(data[i], data[i + 1], data[i + 2])) score += 1
    }
    if (score > bestScore) {
      bestScore = score
      bestY = y
    }
  }

  if (bestY < 0 || bestScore < 12) return null

  // 라벨 밴드 하단 찾기
  let labelBottom = bestY
  for (let y = bestY; y < Math.min(y1 + 8, h); y += 1) {
    let score = 0
    for (let x = x0; x < x1; x += 1) {
      const i = (y * w + x) * 4
      if (isAfterCyan(data[i], data[i + 1], data[i + 2])) score += 1
    }
    if (score < 8) break
    labelBottom = y
  }

  const x = Math.round(w * 0.505)
  const width = Math.round(w * 0.43)
  // 라벨 직후 ~ 재화 영역 직전
  const y = Math.min(h - 24, labelBottom + Math.max(4, Math.round(h * 0.012)))
  const maxBottom = Math.round(h * 0.735)
  const height = Math.max(Math.round(h * 0.12), maxBottom - y)

  return { x, y, width, height: Math.min(height, h - y) }
}

export function resolveAfterRegion(
  canvas: HTMLCanvasElement,
  override: AbsoluteRegion | null,
): AbsoluteRegion {
  if (override) return override
  return (
    detectAfterRegionInCrop(canvas) ??
    getAfterRegionInCrop(canvas.width, canvas.height)
  )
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
