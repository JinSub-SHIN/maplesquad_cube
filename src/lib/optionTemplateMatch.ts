import type { AbsoluteRegion } from './afterRegion'
import { CUBE_OPTION_TYPES } from '../data/cubeOptions'
import type { CubeOptionType } from '../types/cube'

/**
 * capture_example AFTER 박스(170,197,54×42) 2등분 줄.
 * 1줄은 선택(cyan), 2줄은 미선택(회색)이라 템플릿을 둘 다 둡니다.
 */
const EXAMPLE_LINE_TEMPLATES: {
  code: string
  region: AbsoluteRegion
}[] = [
  { code: 'HP', region: { x: 170, y: 197, width: 54, height: 21 } },
  { code: 'HP', region: { x: 170, y: 218, width: 54, height: 21 } },
]

type TemplateBitmap = {
  code: string
  width: number
  height: number
  bits: Float64Array
}

const TW = 54
const TH = 21

let templateCache: Promise<TemplateBitmap[]> | null = null

function isOptionInk(r: number, g: number, b: number): boolean {
  const lum = r * 0.25 + g * 0.4 + b * 0.35
  if (lum > 90) return true
  // 선택 옵션 cyan
  if (b > 150 && g > 120 && lum > 70) return true
  return false
}

function extractBits(
  source: HTMLCanvasElement,
  region: AbsoluteRegion,
  outW: number,
  outH: number,
): Float64Array {
  const tmp = document.createElement('canvas')
  tmp.width = outW
  tmp.height = outH
  const tctx = tmp.getContext('2d')
  if (!tctx) return new Float64Array(outW * outH)

  tctx.imageSmoothingEnabled = false
  tctx.drawImage(
    source,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    outW,
    outH,
  )
  const { data } = tctx.getImageData(0, 0, outW, outH)
  const bits = new Float64Array(outW * outH)
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    bits[p] = isOptionInk(data[i], data[i + 1], data[i + 2]) ? 1 : 0
  }
  return bits
}

function ncc(a: Float64Array, b: Float64Array): number {
  let ma = 0
  let mb = 0
  for (let i = 0; i < a.length; i += 1) {
    ma += a[i]
    mb += b[i]
  }
  ma /= a.length
  mb /= b.length
  let num = 0
  let da = 0
  let db = 0
  for (let i = 0; i < a.length; i += 1) {
    const xa = a[i] - ma
    const xb = b[i] - mb
    num += xa * xb
    da += xa * xa
    db += xb * xb
  }
  return num / Math.sqrt(da * db + 1e-9)
}

async function loadExampleImage(): Promise<HTMLCanvasElement> {
  const img = new Image()
  img.src = '/capture_example.png'
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas')
  ctx.drawImage(img, 0, 0)
  return canvas
}

async function getTemplates(): Promise<TemplateBitmap[]> {
  if (!templateCache) {
    templateCache = (async () => {
      const canvas = await loadExampleImage()
      return EXAMPLE_LINE_TEMPLATES.map((item) => ({
        code: item.code,
        width: TW,
        height: TH,
        bits: extractBits(canvas, item.region, TW, TH),
      }))
    })()
  }
  return templateCache
}

/**
 * 줄 이미지 ↔ 예시 옵션 템플릿 NCC 매칭.
 * (메이플 폰트는 Tesseract가 거의 못 읽어서 템플릿이 주력)
 */
export async function matchOptionByTemplate(
  source: HTMLCanvasElement,
  lineRegion: AbsoluteRegion,
): Promise<CubeOptionType | null> {
  const templates = await getTemplates()
  if (!templates.length) return null

  const live = extractBits(source, lineRegion, TW, TH)
  const liveInk = live.reduce((s, v) => s + v, 0)
  if (liveInk < 20) return null

  let bestCode: string | null = null
  let bestScore = -1
  for (const tpl of templates) {
    const score = ncc(live, tpl.bits)
    if (score > bestScore) {
      bestScore = score
      bestCode = tpl.code
    }
  }

  if (!bestCode || bestScore < 0.55) return null
  return CUBE_OPTION_TYPES.find((o) => o.code === bestCode) ?? null
}
