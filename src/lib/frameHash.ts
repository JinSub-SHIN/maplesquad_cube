/** 다운샘플 그레이스케일 해시 — AFTER 영역 변화 감지용 */
export function computeFrameHash(
  source: CanvasImageSource,
  region: { x: number; y: number; width: number; height: number },
  sampleSize = 16,
): string {
  const canvas = document.createElement('canvas')
  canvas.width = sampleSize
  canvas.height = sampleSize
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx || region.width < 2 || region.height < 2) return ''

  ctx.drawImage(
    source,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    sampleSize,
    sampleSize,
  )

  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize)
  const levels: number[] = []
  for (let i = 0; i < data.length; i += 4) {
    levels.push(Math.round((data[i] + data[i + 1] + data[i + 2]) / 3 / 16))
  }
  return levels.join(',')
}

export function hashDistance(a: string, b: string): number {
  if (!a || !b || a === b) return a === b ? 0 : 999
  const aa = a.split(',')
  const bb = b.split(',')
  if (aa.length !== bb.length) return 999
  let diff = 0
  for (let i = 0; i < aa.length; i += 1) {
    diff += Math.abs(Number(aa[i]) - Number(bb[i]))
  }
  return diff
}
