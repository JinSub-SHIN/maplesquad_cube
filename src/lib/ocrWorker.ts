import { createWorker, PSM, type Worker } from 'tesseract.js'
import type { AbsoluteRegion } from './afterRegion'
import { readMapleLineValue } from './mapleDigits'

let workerPromise: Promise<Worker> | null = null

export async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const worker = await createWorker('kor+eng')
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        preserve_interword_spaces: '1',
      })
      return worker
    })()
  }
  return workerPromise
}

function dilateBlack(data: Uint8ClampedArray, w: number, h: number) {
  const src = new Uint8ClampedArray(data)
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = (y * w + x) * 4
      if (src[i] < 128) continue
      let hit = false
      for (let dy = -1; dy <= 1 && !hit; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const j = ((y + dy) * w + (x + dx)) * 4
          if (src[j] < 128) {
            hit = true
            break
          }
        }
      }
      if (hit) {
        data[i] = 0
        data[i + 1] = 0
        data[i + 2] = 0
      }
    }
  }
}

/**
 * 메이플 UI 글씨용 전처리:
 * 확대 → 흰 배경 + 검정 글씨 이진화 → 살짝 두껍게
 */
export function prepareAfterCanvas(
  source: HTMLCanvasElement,
  region: AbsoluteRegion,
  scale = 5,
  pad = 16,
  thicken = true,
): HTMLCanvasElement {
  const contentW = Math.max(1, Math.round(region.width * scale))
  const contentH = Math.max(1, Math.round(region.height * scale))
  const w = contentW + pad * 2
  const h = contentH + pad * 2

  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const ctx = out.getContext('2d')
  if (!ctx) return out

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(
    source,
    region.x,
    region.y,
    region.width,
    region.height,
    pad,
    pad,
    contentW,
    contentH,
  )

  const image = ctx.getImageData(0, 0, w, h)
  const { data } = image
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const lum = r * 0.2 + g * 0.35 + b * 0.45
    const ink = lum > 110 ? 0 : 255
    data[i] = ink
    data[i + 1] = ink
    data[i + 2] = ink
  }
  // 숫자 OCR에서는 thicken 금지 (8 구멍이 메워져 0으로 보임)
  if (thicken) dilateBlack(data, w, h)
  ctx.putImageData(image, 0, 0)
  return out
}

/** 밝은 글씨 행을 찾아 옵션 줄 구간을 추정 (줄마다 분리) */
function findTextLineBands(
  source: HTMLCanvasElement,
  region: AbsoluteRegion,
): AbsoluteRegion[] {
  const ctx = source.getContext('2d', { willReadFrequently: true })
  if (!ctx) return []

  const { data } = ctx.getImageData(
    region.x,
    region.y,
    region.width,
    region.height,
  )
  const w = region.width
  const h = region.height
  const scores: number[] = []

  for (let y = 0; y < h; y += 1) {
    let score = 0
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4
      const lum = data[i] * 0.2 + data[i + 1] * 0.35 + data[i + 2] * 0.45
      if (lum > 120) score += 1
    }
    scores.push(score)
  }

  const threshold = Math.max(6, Math.round(w * 0.05))
  const rawBands: { start: number; end: number }[] = []
  let start = -1

  for (let y = 0; y <= h; y += 1) {
    const active = y < h && scores[y] >= threshold
    if (active && start < 0) start = y
    if (!active && start >= 0) {
      rawBands.push({ start, end: y })
      start = -1
    }
  }

  // AFTER 라벨(짧은 상단 밴드) 제거 후 옵션 줄만
  const optionBands = rawBands
    .filter((b, idx) => {
      const bandH = b.end - b.start
      if (bandH < 7) return false
      if (idx === 0 && bandH <= Math.max(8, region.height * 0.12)) return false
      return true
    })
    .slice(0, 3)

  // 밴드가 1개로 합쳐진 경우(두 줄이 붙어 보임) → 균등 2분할
  if (optionBands.length === 1) {
    const b = optionBands[0]
    const bandH = b.end - b.start
    if (bandH >= Math.round(region.height * 0.28)) {
      const mid = b.start + Math.floor(bandH / 2)
      return [
        {
          x: region.x,
          y: region.y + b.start,
          width: region.width,
          height: mid - b.start,
        },
        {
          x: region.x,
          y: region.y + mid,
          width: region.width,
          height: b.end - mid,
        },
      ]
    }
  }

  return optionBands.map((b) => ({
    x: region.x,
    y: region.y + Math.max(0, b.start - 1),
    width: region.width,
    height: Math.min(h, b.end - b.start + 2),
  }))
}

async function ocrCanvas(
  worker: Worker,
  canvas: HTMLCanvasElement,
  psm: PSM,
): Promise<string> {
  await worker.setParameters({
    tessedit_pageseg_mode: psm,
    preserve_interword_spaces: '1',
  })
  const {
    data: { text },
  } = await worker.recognize(canvas)
  return text.replace(/\s+/g, ' ').trim()
}

/** AFTER 옵션 OCR — 줄별 한글 + 숫자 인식 */
export async function recognizeAfterOptions(
  source: HTMLCanvasElement,
  region: AbsoluteRegion,
): Promise<string> {
  const worker = await getOcrWorker()
  const lines: string[] = []

  let targets = findTextLineBands(source, region)
  // 노이즈로 줄이 3개 넘게 쪼개지면 상위 2~3개만 (유니크 2줄 / 레전 3줄)
  if (targets.length > 3) {
    targets = [...targets]
      .sort((a, b) => b.height - a.height)
      .slice(0, 3)
      .sort((a, b) => a.y - b.y)
  }
  if (targets.length < 2) {
    // 폴백: 영역을 2등분 (AFTER 2줄 가정)
    const half = Math.floor(region.height / 2)
    targets = [
      { x: region.x, y: region.y, width: region.width, height: half },
      {
        x: region.x,
        y: region.y + half,
        width: region.width,
        height: region.height - half,
      },
    ]
  }

  for (const band of targets.slice(0, 3)) {
    const prepared = prepareAfterCanvas(source, band, 6, 18)
    const text = await ocrCanvas(worker, prepared, PSM.SINGLE_LINE)
    const pixelValue = readMapleLineValue(source, band)
    // 줄당 결과 하나: 픽셀 숫자 우선, OCR은 옵션명 힌트용
    const merged = [text, pixelValue !== null ? `NUM:${pixelValue}` : '']
      .filter(Boolean)
      .join(' ')
    if (merged && !/^a?fter$/i.test(merged)) lines.push(merged)
  }

  // 블록 OCR은 옵션명 보조용으로만 (숫자 중복 파싱 방지 위해 NUM 없이 별도 표시하지 않음)
  // 줄 파싱이 비었을 때만 사용
  if (!lines.some((l) => /NUM:\d+/i.test(l))) {
    const blockPrepared = prepareAfterCanvas(source, region, 5, 16)
    const blockText = await ocrCanvas(worker, blockPrepared, PSM.SINGLE_BLOCK)
    if (blockText) lines.push(blockText)
  }

  return lines.filter(Boolean).join('\n')
}
