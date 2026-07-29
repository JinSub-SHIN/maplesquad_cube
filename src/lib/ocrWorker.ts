import { createWorker, PSM, type Worker } from 'tesseract.js'
import type { AbsoluteRegion } from './afterRegion'
import { matchOptionByTemplate } from './optionTemplateMatch'

/** OCR 전 확대 배율 (2~3배가 효과 큼) */
export const OCR_SCALE = 3

let workerPromise: Promise<Worker> | null = null

export async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const worker = await createWorker('kor+eng', 1, {
        langPath: '/',
        gzip: false,
      })
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        preserve_interword_spaces: '1',
      })
      return worker
    })().catch((err) => {
      workerPromise = null
      throw err
    })
  }
  return workerPromise
}

/**
 * OCR용 크롭 3배 확대
 * canvas.width = cropWidth * scale
 * canvas.height = cropHeight * scale
 */
export function prepareAfterCanvas(
  source: HTMLCanvasElement,
  region: AbsoluteRegion,
  scale = OCR_SCALE,
): HTMLCanvasElement {
  const cropWidth = Math.max(1, Math.round(region.width))
  const cropHeight = Math.max(1, Math.round(region.height))

  const out = document.createElement('canvas')
  out.width = cropWidth * scale
  out.height = cropHeight * scale
  const ctx = out.getContext('2d')
  if (!ctx) return out

  ctx.imageSmoothingEnabled = false
  ctx.drawImage(
    source,
    region.x,
    region.y,
    cropWidth,
    cropHeight,
    0,
    0,
    out.width,
    out.height,
  )

  return out
}

function splitFixedLines(
  region: AbsoluteRegion,
  lineCount: number,
): AbsoluteRegion[] {
  const n = Math.max(1, Math.min(3, lineCount))
  const bands: AbsoluteRegion[] = []
  for (let i = 0; i < n; i += 1) {
    const y = region.y + Math.floor((region.height * i) / n)
    const bottom = region.y + Math.floor((region.height * (i + 1)) / n)
    bands.push({
      x: region.x,
      y,
      width: region.width,
      height: Math.max(8, bottom - y),
    })
  }
  return bands
}

async function ocrSingleLine(
  worker: Worker,
  canvas: HTMLCanvasElement,
): Promise<string> {
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_LINE,
    preserve_interword_spaces: '1',
    tessedit_char_whitelist: '',
  })
  const {
    data: { text },
  } = await worker.recognize(canvas)
  return text.replace(/\s+/g, ' ').trim()
}

function isJunkLine(text: string): boolean {
  const t = text.trim()
  if (!t) return true
  if (/^a?fter$/i.test(t)) return true
  if (/before|potential/i.test(t)) return true
  return false
}

/**
 * AFTER 옵션 인식
 * 1) 줄 단위 템플릿 매칭 (메이플 폰트는 Tesseract가 거의 못 읽음)
 * 2) 실패 시 3배 확대 OCR 폴백
 */
export async function recognizeAfterOptions(
  source: HTMLCanvasElement,
  region: AbsoluteRegion,
): Promise<string> {
  const bands = splitFixedLines(region, 2)
  const lines: string[] = []

  for (const band of bands) {
    const matched = await matchOptionByTemplate(source, band)
    if (matched) {
      lines.push(matched.name)
      continue
    }

    // 폴백: 3배 확대 후 OCR
    const worker = await getOcrWorker()
    const prepared = prepareAfterCanvas(source, band, OCR_SCALE)
    const text = await ocrSingleLine(worker, prepared)
    if (!isJunkLine(text)) lines.push(text)
  }

  return lines.join('\n')
}
