import { CAPTURE_EXAMPLE } from '../data/captureExample'

export type CropRegion = {
  x: number
  y: number
  width: number
  height: number
}

export const EXAMPLE_WIDTH = CAPTURE_EXAMPLE.width
export const EXAMPLE_HEIGHT = CAPTURE_EXAMPLE.height
export const EXAMPLE_ASPECT = EXAMPLE_WIDTH / EXAMPLE_HEIGHT

/** 드래그 영역을 예시 비율에 맞게 가운데 기준으로 보정 */
export function fitRegionToExampleAspect(region: CropRegion): CropRegion {
  if (region.width < 8 || region.height < 8) return region
  const current = region.width / region.height
  if (Math.abs(current - EXAMPLE_ASPECT) < 0.01) return region

  if (current > EXAMPLE_ASPECT) {
    const width = region.height * EXAMPLE_ASPECT
    return {
      ...region,
      x: region.x + (region.width - width) / 2,
      width,
    }
  }

  const height = region.width / EXAMPLE_ASPECT
  return {
    ...region,
    y: region.y + (region.height - height) / 2,
    height,
  }
}

/** 지정 ROI를 분석용 캔버스로 정규화 (최소 2×, 원본이 더 크면 최대 3×까지 유지) */
export function drawRegionToExampleCanvas(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  region: CropRegion,
): { width: number; height: number } {
  const minH = EXAMPLE_HEIGHT * 2
  const maxH = EXAMPLE_HEIGHT * 3
  const srcH = Math.max(1, region.height)
  const height = Math.round(Math.min(maxH, Math.max(minH, srcH)))
  const width = Math.round(height * EXAMPLE_ASPECT)

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }

  const ctx = canvas.getContext('2d')
  if (ctx && region.width > 1 && region.height > 1) {
    // 다운스케일 시에만 부드럽게, 업스케일은 픽셀 유지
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
