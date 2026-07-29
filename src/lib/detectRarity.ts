import type { Rarity } from '../types/cube'
import type { AbsoluteRegion } from './afterRegion'

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  if (max === min) return { h: 0, s: 0, l }

  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0)
      break
    case gn:
      h = (bn - rn) / d + 2
      break
    default:
      h = (rn - gn) / d + 4
      break
  }
  h *= 60
  return { h, s, l }
}

/**
 * 등급 배너 색으로 UNIQUE(노랑) / LEGENDARY(초록) 판별.
 * 글자(흰색)는 버리고 채도 높은 픽셀만 샘플링합니다.
 */
export function detectRarityFromCanvas(
  source: HTMLCanvasElement,
  region: AbsoluteRegion,
): Rarity | null {
  if (region.width < 2 || region.height < 2) return null

  const canvas = document.createElement('canvas')
  const tw = Math.min(48, Math.max(8, Math.round(region.width)))
  const th = Math.min(16, Math.max(4, Math.round(region.height)))
  canvas.width = tw
  canvas.height = th
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  ctx.drawImage(
    source,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    tw,
    th,
  )

  const { data } = ctx.getImageData(0, 0, tw, th)
  let yellow = 0
  let green = 0

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const { h, s, l } = rgbToHsl(r, g, b)

    // 흰 글자·어두운 배경 제외
    if (s < 0.25 || l < 0.2 || l > 0.88) continue

    // 노랑·금색 (유니크)
    if (h >= 28 && h <= 70) {
      yellow += 1
      continue
    }
    // 초록 (레전더리)
    if (h >= 80 && h <= 165) {
      green += 1
    }
  }

  if (yellow === 0 && green === 0) return null
  return green > yellow ? 'LEGENDARY' : 'UNIQUE'
}
