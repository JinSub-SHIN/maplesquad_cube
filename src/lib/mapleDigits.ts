import type { AbsoluteRegion } from './afterRegion'

type DigitBox = { x0: number; x1: number; y0: number; y1: number }

function lumAt(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
): number {
  const i = (y * width + x) * 4
  return data[i] * 0.2 + data[i + 1] * 0.35 + data[i + 2] * 0.45
}

function isInk(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  thr = 115,
): boolean {
  return lumAt(data, width, x, y) > thr
}

function countHoles(bin: Uint8Array, w: number, h: number): number {
  const seen = new Uint8Array(w * h)
  const stack: number[] = []
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const i = y * w + x
    if (seen[i] || bin[i]) return
    seen[i] = 1
    stack.push(i)
  }

  for (let x = 0; x < w; x += 1) {
    push(x, 0)
    push(x, h - 1)
  }
  for (let y = 0; y < h; y += 1) {
    push(0, y)
    push(w - 1, y)
  }

  while (stack.length) {
    const i = stack.pop()!
    const x = i % w
    const y = (i / w) | 0
    push(x + 1, y)
    push(x - 1, y)
    push(x, y + 1)
    push(x, y - 1)
  }

  let holes = 0
  for (let i = 0; i < bin.length; i += 1) {
    if (bin[i] || seen[i]) continue
    holes += 1
    const q = [i]
    seen[i] = 1
    while (q.length) {
      const cur = q.pop()!
      const x = cur % w
      const y = (cur / w) | 0
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = x + dx
        const ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const ni = ny * w + nx
        if (seen[ni] || bin[ni]) continue
        seen[ni] = 1
        q.push(ni)
      }
    }
  }
  return holes
}

/** nearest-neighbor 확대 후 이진화 (구멍 보존, dilate 없음) */
function upscaleBand(
  data: Uint8ClampedArray,
  srcW: number,
  box: AbsoluteRegion,
  scale: number,
): { bin: Uint8Array; w: number; h: number } {
  const w = Math.max(1, box.width * scale)
  const h = Math.max(1, box.height * scale)
  const bin = new Uint8Array(w * h)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const sx = box.x + Math.floor(x / scale)
      const sy = box.y + Math.floor(y / scale)
      bin[y * w + x] = isInk(data, srcW, sx, sy) ? 1 : 0
    }
  }
  return { bin, w, h }
}

function classifyUpscaledDigit(bin: Uint8Array, w: number, h: number): number | null {
  let ink = 0
  for (let i = 0; i < bin.length; i += 1) ink += bin[i]
  if (ink < 8) return null

  const holes = countHoles(bin, w, h)
  const density = ink / (w * h)
  const aspect = h / Math.max(1, w)
  const midY = (h / 2) | 0
  let top = 0
  let bot = 0
  let midRow = 0
  for (let y = 0; y < h; y += 1) {
    let row = 0
    for (let x = 0; x < w; x += 1) row += bin[y * w + x]
    if (y < midY) top += row
    else bot += row
    if (Math.abs(y - midY) <= 1) midRow += row
  }
  const midBar = midRow / Math.max(1, w * 3)

  // 8: 구멍 2개 (핵심 — 0과 구분)
  if (holes >= 2) return 8
  if (holes === 1) {
    if (bot > top * 1.35) return 6
    if (top > bot * 1.35) return 9
    if (midBar > 0.55 && density > 0.38) return 4
    return 0
  }

  // holes === 0
  if (aspect > 2.4 && density < 0.32) return 1
  if (w <= Math.max(6, h * 0.35) && aspect > 1.8) return 1

  let right = 0
  let left = 0
  const midX = (w / 2) | 0
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (!bin[y * w + x]) continue
      if (x >= midX) right += 1
      else left += 1
    }
  }

  if (top > bot * 1.45 && midBar < 0.3) return 7
  if (midBar > 0.45 && right > left * 1.1) return 3
  if (midBar > 0.45 && left >= right) return 5
  if (top > ink * 0.25 && bot > ink * 0.25) return 2
  if (midBar > 0.4) return 5
  return 2
}

function segmentUpscaled(
  bin: Uint8Array,
  w: number,
  h: number,
): DigitBox[] {
  const colInk = new Array<number>(w).fill(0)
  for (let x = 0; x < w; x += 1) {
    for (let y = 0; y < h; y += 1) colInk[x] += bin[y * w + x]
  }
  const thr = Math.max(2, Math.round(h * 0.15))

  // 오른쪽에서 숫자 덩어리만
  let last = -1
  for (let x = w - 1; x >= 0; x -= 1) {
    if (colInk[x] >= thr) {
      last = x
      break
    }
  }
  if (last < 0) return []

  let first = last
  let gap = 0
  for (let x = last; x >= 0; x -= 1) {
    if (colInk[x] >= thr) {
      first = x
      gap = 0
    } else {
      gap += 1
      if (gap >= Math.max(4, Math.round(w * 0.03))) break
    }
  }

  // valley split: 국소 최소로 숫자 경계
  const boxes: DigitBox[] = []
  let start = -1
  for (let x = first; x <= last + 1; x += 1) {
    const active = x <= last && colInk[x] >= thr
    if (active && start < 0) start = x
    if (!active && start >= 0) {
      let y0 = h
      let y1 = 0
      for (let y = 0; y < h; y += 1) {
        for (let xx = start; xx < x; xx += 1) {
          if (!bin[y * w + xx]) continue
          if (y < y0) y0 = y
          if (y > y1) y1 = y
        }
      }
      const bw = x - start
      const bh = y1 - y0 + 1
      if (bw >= 3 && bh >= 8) {
        boxes.push({ x0: start, x1: x - 1, y0, y1 })
      }
      start = -1
    }
  }

  // 너무 넓은 박스는 반으로 (2+8이 붙은 경우)
  const refined: DigitBox[] = []
  for (const b of boxes) {
    const bw = b.x1 - b.x0 + 1
    const expected = Math.round(h * 0.45)
    if (bw > expected * 1.7) {
      const mid = b.x0 + Math.floor(bw / 2)
      refined.push({ ...b, x1: mid })
      refined.push({ ...b, x0: mid + 1 })
    } else {
      refined.push(b)
    }
  }

  return refined.slice(-3)
}

/**
 * AFTER 한 줄 오른쪽 숫자를 픽셀로 읽습니다.
 * dilate 없이 확대해 8의 구멍을 보존 → 8↔0 혼동 감소
 */
export function readMapleLineValue(
  source: HTMLCanvasElement,
  region: AbsoluteRegion,
): number | null {
  const ctx = source.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  const { data, width } = ctx.getImageData(0, 0, source.width, source.height)

  // 줄의 오른쪽 55%만 (숫자/+ 위치)
  const digitRegion: AbsoluteRegion = {
    x: region.x + Math.floor(region.width * 0.45),
    y: region.y,
    width: Math.max(10, Math.ceil(region.width * 0.55)),
    height: region.height,
  }

  const scale = 5
  const { bin, w, h } = upscaleBand(data, width, digitRegion, scale)
  const boxes = segmentUpscaled(bin, w, h)
  if (!boxes.length) return null

  const digits: number[] = []
  for (const box of boxes) {
    const dw = box.x1 - box.x0 + 1
    const dh = box.y1 - box.y0 + 1
    const pad = 2
    const cw = dw + pad * 2
    const ch = dh + pad * 2
    const crop = new Uint8Array(cw * ch)
    for (let y = 0; y < ch; y += 1) {
      for (let x = 0; x < cw; x += 1) {
        const sx = box.x0 + x - pad
        const sy = box.y0 + y - pad
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue
        crop[y * cw + x] = bin[sy * w + sx]
      }
    }
    const d = classifyUpscaledDigit(crop, cw, ch)
    if (d !== null) digits.push(d)
  }

  if (!digits.length) return null
  // '+' 오인식으로 앞에 붙은 1자리 제거: 4자리면 뒤 3자리
  const use = digits.length > 3 ? digits.slice(-3) : digits
  return use.reduce((acc, d) => acc * 10 + d, 0)
}

/**
 * OCR이 280→200처럼 8을 0으로 읽었을 때
 * 픽셀 판독값으로 교정합니다.
 */
export function preferPixelNumber(
  ocrValue: number,
  pixelValue: number | null,
): number {
  if (pixelValue === null) return ocrValue
  if (ocrValue === pixelValue) return ocrValue

  // 같은 자릿수이고 가운데만 다른 경우(200 vs 280) → 픽셀 우선
  const o = String(ocrValue)
  const p = String(pixelValue)
  if (o.length === p.length && o.length === 3 && o[0] === p[0] && o[2] === p[2]) {
    return pixelValue
  }

  // 픽셀이 합리적 HP/스탯 범위면 픽셀 우선
  if (pixelValue >= 10 && pixelValue <= 500) return pixelValue
  return ocrValue
}
