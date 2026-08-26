import { createWorker, PSM, type Worker } from 'tesseract.js'
import type { AbsoluteRegion } from './afterRegion'
import { matchOptionByTemplate } from './optionTemplateMatch'

/** OCR 전 확대 배율 */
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
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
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
 * AFTER 박스 영역 전체를 OCR용으로 확대 복사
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

function isJunkLine(text: string): boolean {
  const t = text.trim()
  if (!t) return true
  if (/^a?fter$/i.test(t)) return true
  if (/before|potential/i.test(t)) return true
  return false
}

function normalizeOcrText(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => !isJunkLine(line))
    .join('\n')
}

/** OCR 직전 입력 이미지 다운로드 (디버그용) */
function downloadOcrInputImage(canvas: HTMLCanvasElement, tag = 'ocr') {
  try {
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = `${tag}-${Date.now()}.png`
    a.click()
  } catch (err) {
    console.warn('OCR 디버그 이미지 저장 실패', err)
  }
}

/**
 * 이미지 속 AFTER UI 박스 전체를 OCR 대상으로 인식합니다.
 * 1) 줄 단위 템플릿 매칭 (가능하면)
 * 2) 실패 시 AFTER 박스 전체 3배 확대 OCR
 */
export async function recognizeAfterOptions(
  source: HTMLCanvasElement,
  region: AbsoluteRegion,
): Promise<string> {
  // OCR에 넣을 AFTER 박스 이미지 (확대본) — 인식 직전에 다운로드
  const prepared = prepareAfterCanvas(source, region, OCR_SCALE)
  downloadOcrInputImage(prepared, 'ocr-after')

  // AFTER 박스 안을 2줄로 나눠 템플릿 시도
  const bands = splitFixedLines(region, 2)
  const templateLines: string[] = []
  let templateOk = true
  for (const band of bands) {
    const matched = await matchOptionByTemplate(source, band)
    if (!matched) {
      templateOk = false
      break
    }
    templateLines.push(matched.name)
  }
  if (templateOk && templateLines.length > 0) {
    return templateLines.join('\n')
  }

  // AFTER 박스 전체 OCR
  const worker = await getOcrWorker()
  await worker.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
    preserve_interword_spaces: '1',
    tessedit_char_whitelist: '',
  })

  const {
    data: { text },
  } = await worker.recognize(prepared)

  return normalizeOcrText(text)
}
