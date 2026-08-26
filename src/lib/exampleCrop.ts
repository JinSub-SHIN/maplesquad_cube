export type CropRegion = {
  x: number
  y: number
  width: number
  height: number
}

/** 예시 이미지 기준 크기 (예시 모드 전용) */
export const EXAMPLE_WIDTH = 270
export const EXAMPLE_HEIGHT = 335
export const EXAMPLE_ASPECT = EXAMPLE_WIDTH / EXAMPLE_HEIGHT

/**
 * 지정한 영역을 원본 픽셀 그대로 캔버스에 복사합니다.
 * 리사이즈·크롭 없음.
 */
export function drawRegionToExampleCanvas(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  region: CropRegion,
): { width: number; height: number } {
  const width = Math.max(1, Math.round(region.width))
  const height = Math.max(1, Math.round(region.height))

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }

  const ctx = canvas.getContext('2d')
  if (ctx && width > 1 && height > 1) {
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(
      source,
      Math.round(region.x),
      Math.round(region.y),
      width,
      height,
      0,
      0,
      width,
      height,
    )
  }

  return { width, height }
}
