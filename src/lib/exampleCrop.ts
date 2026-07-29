export type CropRegion = {
  x: number
  y: number
  width: number
  height: number
}

/** 레거시 예시 비율 (미리보기 기본값용) */
export const EXAMPLE_WIDTH = 270
export const EXAMPLE_HEIGHT = 335
export const EXAMPLE_ASPECT = EXAMPLE_WIDTH / EXAMPLE_HEIGHT

/**
 * 지정 ROI를 분석용 캔버스로 복사합니다.
 * - 사용자가 잡은 비율을 그대로 유지 (찌그러짐/강제 크롭 없음)
 * - 너무 작으면 키우고, 너무 크면 상한으로 줄임 (OCR용)
 */
export function drawRegionToExampleCanvas(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  region: CropRegion,
): { width: number; height: number } {
  const srcW = Math.max(1, region.width)
  const srcH = Math.max(1, region.height)
  const aspect = srcW / srcH

  const minH = 500
  const maxH = 1005
  const height = Math.round(Math.min(maxH, Math.max(minH, srcH)))
  const width = Math.round(height * aspect)

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }

  const ctx = canvas.getContext('2d')
  if (ctx && region.width > 1 && region.height > 1) {
    ctx.imageSmoothingEnabled = srcH > height
    ctx.imageSmoothingQuality = 'high'
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(
      source,
      region.x,
      region.y,
      region.width,
      region.height,
      0,
      0,
      width,
      height,
    )
  }

  return { width, height }
}
