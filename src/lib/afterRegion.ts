export type AbsoluteRegion = {
  x: number
  y: number
  width: number
  height: number
}

/**
 * AFTER 옵션 글씨 영역 기본 비율 (라벨 제외, 옵션 줄만).
 * capture_example 실측: 약 137,195 90×45 / 270×335
 */
export const AFTER_REGION_RATIO = {
  x: 0.507,
  y: 0.582,
  width: 0.333,
  height: 0.134,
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

function isAfterLabelCyan(r: number, g: number, b: number): boolean {
  return b > 160 && g > 145 && r < 185 && b >= r + 25 && g >= r + 10
}

function lum(r: number, g: number, b: number): number {
  return r * 0.25 + g * 0.4 + b * 0.35
}

/** AFTER 옵션 글씨 (선택 cyan / 미선택 밝은 회색·흰색) */
function isOptionInk(r: number, g: number, b: number): boolean {
  if (isAfterLabelCyan(r, g, b)) return true
  const l = lum(r, g, b)
  return l > 105
}

/**
 * 빨간 박스처럼 AFTER 라벨은 빼고, 옵션 글씨 줄만 딱 맞게 잡습니다.
 */
export function detectAfterRegionInCrop(
  canvas: HTMLCanvasElement,
): AbsoluteRegion | null {
  const w = canvas.width
  const h = canvas.height
  if (w < 40 || h < 40) return null

  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  const { data } = ctx.getImageData(0, 0, w, h)

  // 1) AFTER 라벨 위치
  const y0 = Math.floor(h * 0.5)
  const y1 = Math.floor(h * 0.58)
  const xL = Math.floor(w * 0.5)
  const xR = Math.floor(w * 0.95)

  let bestScore = 0
  let labelBot = 0
  let labelCx = 0

  for (let y = y0; y < y1; y += 1) {
    let score = 0
    let minX = w
    let maxX = 0
    for (let x = xL; x < xR; x += 1) {
      const i = (y * w + x) * 4
      if (!isAfterLabelCyan(data[i], data[i + 1], data[i + 2])) continue
      score += 1
      if (x < minX) minX = x
      if (x > maxX) maxX = x
    }
    if (score < 6) continue
    if (score > bestScore) {
      bestScore = score
      labelBot = y
      labelCx = Math.round((minX + maxX) / 2)
    }
    // 라벨 밴드의 맨 아래 갱신
    if (score >= 6) labelBot = Math.max(labelBot, y)
  }

  if (bestScore < 8) return null

  // 2) 라벨 아래 옵션 글씨 bbox만 (AFTER 글자 제외)
  const searchX0 = Math.floor(w * 0.52)
  const searchX1 = Math.floor(w * 0.97)
  const searchY0 = Math.min(h - 2, labelBot + Math.max(4, Math.round(h * 0.012)))
  const searchY1 = Math.min(h - 2, labelBot + Math.round(h * 0.2))

  let minX = searchX1
  let maxX = searchX0
  let minY = searchY1
  let maxY = searchY0
  let hits = 0

  for (let y = searchY0; y <= searchY1; y += 1) {
    let rowHits = 0
    let rowMin = w
    let rowMax = 0
    for (let x = searchX0; x <= searchX1; x += 1) {
      const i = (y * w + x) * 4
      if (!isOptionInk(data[i], data[i + 1], data[i + 2])) continue
      rowHits += 1
      if (x < rowMin) rowMin = x
      if (x > rowMax) rowMax = x
    }
    // 노이즈 줄: 너무 희소한 행 무시
    if (rowHits < 8) continue
    // 옵션 글씨는 보통 라벨 중심 근처에 모임 — 너무 오른쪽 끝 점 노이즈 컷
    if (rowMax - rowMin > w * 0.42) {
      // 양 끝 노이즈 가능성이 있으면 라벨 중심 기준 근접 픽셀만
      rowMin = w
      rowMax = 0
      rowHits = 0
      for (let x = searchX0; x <= searchX1; x += 1) {
        if (Math.abs(x - labelCx) > w * 0.22) continue
        const i = (y * w + x) * 4
        if (!isOptionInk(data[i], data[i + 1], data[i + 2])) continue
        rowHits += 1
        if (x < rowMin) rowMin = x
        if (x > rowMax) rowMax = x
      }
      if (rowHits < 8) continue
    }
    hits += rowHits
    if (rowMin < minX) minX = rowMin
    if (rowMax > maxX) maxX = rowMax
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }

  if (hits < 40 || maxX <= minX || maxY <= minY) return null

  const padX = Math.max(3, Math.round(w * 0.012))
  const padY = Math.max(2, Math.round(h * 0.006))
  const x = Math.max(0, minX - padX)
  const y = Math.max(0, minY - padY)
  const width = Math.min(w - x, maxX - minX + padX * 2)
  const height = Math.min(h - y, maxY - minY + padY * 2)

  if (width < w * 0.12 || width > w * 0.45) return null
  if (height < h * 0.06 || height > h * 0.22) return null
  if (x < w * 0.48) return null
  if (y < h * 0.52 || y > h * 0.7) return null

  return { x, y, width, height }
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
