import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Link } from 'react-router-dom'
import {
  EQUIPMENT_LABEL,
  EQUIPMENT_TYPES,
  RARITY_LABEL,
} from '../data/cubeOptions'
import { CAPTURE_EXAMPLE } from '../data/captureExample'
import {
  nudgeRegion,
  resolveAfterRegion,
  type AbsoluteRegion,
} from '../lib/afterRegion'
import { detectRarityFromCanvas } from '../lib/detectRarity'
import {
  drawRegionToExampleCanvas,
  EXAMPLE_HEIGHT,
  EXAMPLE_WIDTH,
  fitRegionToExampleAspect,
} from '../lib/exampleCrop'
import { computeFrameHash, hashDistance } from '../lib/frameHash'
import { recognizeAfterOptions } from '../lib/ocrWorker'
import {
  optionsFingerprint,
  parseAfterOcrText,
  type ParsedAfterOption,
} from '../lib/parseAfterOcr'
import { getRarityRegionInCrop } from '../lib/rarityRegion'
import type { EquipmentType, Rarity } from '../types/cube'

type ShareStatus = 'idle' | 'sharing' | 'error'
type DetectStatus = 'idle' | 'watching' | 'changed' | 'reading' | 'ready'

type Region = {
  x: number
  y: number
  width: number
  height: number
}

type Point = { x: number; y: number }

type DetectedRoll = {
  id: string
  at: string
  equipment_type: EquipmentType
  rarity: Rarity
  options: ParsedAfterOption[]
  rawText: string
}

const HASH_CHANGE_THRESHOLD = 28
const STABLE_NEED = 2
const POLL_MS = 220
const MIN_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 0.25

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

function normalizeRect(a: Point, b: Point): Region {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x,
    y,
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  }
}

function formatElapsed(sec: number) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0')
  const s = String(sec % 60).padStart(2, '0')
  return `${m}:${s}`
}

function formatZoom(zoom: number) {
  return `${Math.round(zoom * 100)}%`
}

function SharePage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const cropCanvasRef = useRef<HTMLCanvasElement>(null)
  const afterOverlayRef = useRef<HTMLDivElement>(null)
  const rarityOverlayRef = useRef<HTMLDivElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const dragStartRef = useRef<Point | null>(null)
  const panDragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)
  const rafRef = useRef<number>(0)
  const rarityTickRef = useRef(0)
  const lastHashRef = useRef('')
  const pendingHashRef = useRef('')
  const stableCountRef = useRef(0)
  const lastFingerprintRef = useRef('')
  const busyRef = useRef(false)
  const monitorRef = useRef(false)

  const [status, setStatus] = useState<ShareStatus>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [elapsedSec, setElapsedSec] = useState(0)
  const [selecting, setSelecting] = useState(false)
  const [region, setRegion] = useState<Region | null>(null)
  const [draftRegion, setDraftRegion] = useState<Region | null>(null)
  const [viewTick, setViewTick] = useState(0)
  const [monitoring, setMonitoring] = useState(false)
  const [detectStatus, setDetectStatus] = useState<DetectStatus>('idle')
  const [equipment, setEquipment] = useState<EquipmentType>('WEAPON')
  const [detectedRarity, setDetectedRarity] = useState<Rarity | null>(null)
  const [latestOptions, setLatestOptions] = useState<ParsedAfterOption[]>([])
  const [lastRawText, setLastRawText] = useState('')
  const [detectedRolls, setDetectedRolls] = useState<DetectedRoll[]>([])
  const [ocrReady, setOcrReady] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [panning, setPanning] = useState(false)
  const [exampleDemo, setExampleDemo] = useState(false)
  const [exampleOcrOptions, setExampleOcrOptions] = useState<
    ParsedAfterOption[]
  >([])
  const [afterOverride, setAfterOverride] = useState<AbsoluteRegion | null>(
    null,
  )
  const afterOverrideRef = useRef<AbsoluteRegion | null>(null)
  const zoomRef = useRef(zoom)
  const panRef = useRef(pan)

  useEffect(() => {
    afterOverrideRef.current = afterOverride
  }, [afterOverride])

  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])

  useEffect(() => {
    panRef.current = pan
  }, [pan])

  const resetView = useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
    setPanning(false)
    panDragRef.current = null
  }, [])

  const clientToVideoPoint = useCallback(
    (clientX: number, clientY: number): Point | null => {
      const video = videoRef.current
      if (!video?.videoWidth || !video.videoHeight) return null
      const rect = video.getBoundingClientRect()
      if (rect.width < 1 || rect.height < 1) return null
      return {
        x: clamp(
          ((clientX - rect.left) / rect.width) * video.videoWidth,
          0,
          video.videoWidth,
        ),
        y: clamp(
          ((clientY - rect.top) / rect.height) * video.videoHeight,
          0,
          video.videoHeight,
        ),
      }
    },
    [],
  )

  const regionToViewport = useCallback((target: Region): Region | null => {
    const video = videoRef.current
    const viewport = viewportRef.current
    if (!video?.videoWidth || !video.videoHeight || !viewport) return null
    const vr = video.getBoundingClientRect()
    const pr = viewport.getBoundingClientRect()
    if (vr.width < 1 || vr.height < 1) return null
    return {
      x: vr.left - pr.left + (target.x / video.videoWidth) * vr.width,
      y: vr.top - pr.top + (target.y / video.videoHeight) * vr.height,
      width: (target.width / video.videoWidth) * vr.width,
      height: (target.height / video.videoHeight) * vr.height,
    }
  }, [])

  const refreshLayout = useCallback(() => {
    setViewTick((tick) => tick + 1)
  }, [])

  const placeCropOverlays = useCallback(() => {
    const canvas = cropCanvasRef.current
    if (!canvas || canvas.width < 2 || canvas.clientWidth < 1) return

    const w = canvas.width
    const h = canvas.height
    const after = resolveAfterRegion(canvas, afterOverrideRef.current)
    const rarityBox = getRarityRegionInCrop(w, h)
    const sx = canvas.clientWidth / w
    const sy = canvas.clientHeight / h

    const afterOverlay = afterOverlayRef.current
    if (afterOverlay) {
      afterOverlay.style.left = `${after.x * sx}px`
      afterOverlay.style.top = `${after.y * sy}px`
      afterOverlay.style.width = `${after.width * sx}px`
      afterOverlay.style.height = `${after.height * sy}px`
    }

    const rarityOverlay = rarityOverlayRef.current
    if (rarityOverlay) {
      rarityOverlay.style.left = `${rarityBox.x * sx}px`
      rarityOverlay.style.top = `${rarityBox.y * sy}px`
      rarityOverlay.style.width = `${rarityBox.width * sx}px`
      rarityOverlay.style.height = `${rarityBox.height * sy}px`
    }
  }, [])

  const getActiveAfterRegion = useCallback(() => {
    const canvas = cropCanvasRef.current
    if (!canvas || canvas.width < 2) return null
    return resolveAfterRegion(canvas, afterOverrideRef.current)
  }, [])

  const resetDetectState = useCallback(() => {
    lastHashRef.current = ''
    pendingHashRef.current = ''
    stableCountRef.current = 0
    lastFingerprintRef.current = ''
    busyRef.current = false
    setDetectStatus('idle')
    setLastRawText('')
    setLatestOptions([])
  }, [])

  const stopSharing = useCallback(() => {
    monitorRef.current = false
    setMonitoring(false)
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setStatus('idle')
    setElapsedSec(0)
    setSelecting(false)
    setRegion(null)
    setDraftRegion(null)
    dragStartRef.current = null
    setDetectedRarity(null)
    resetView()
    setExampleDemo(false)
    setExampleOcrOptions([])
    resetDetectState()
  }, [resetDetectState, resetView])

  const startSharing = async () => {
    setErrorMessage('')
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setStatus('error')
        setErrorMessage('이 브라우저에서는 화면 공유를 지원하지 않습니다.')
        return
      }

      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 30 },
        },
        audio: false,
      })

      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        refreshLayout()
      }

      const [videoTrack] = stream.getVideoTracks()
      videoTrack?.addEventListener('ended', () => {
        stopSharing()
      })

      setStatus('sharing')
      setElapsedSec(0)
      setRegion(null)
      setDraftRegion(null)
      setSelecting(true)
      setMonitoring(false)
      monitorRef.current = false
      resetView()
      setExampleDemo(false)
      setExampleOcrOptions([])
      resetDetectState()
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? '화면 공유가 취소되었거나 권한이 거부되었습니다.'
          : '화면 공유를 시작하지 못했습니다. 다시 시도해 주세요.'
      setStatus('error')
      setErrorMessage(message)
    }
  }

  useEffect(() => {
    if (status !== 'sharing') return undefined
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [status])

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      monitorRef.current = false
    }
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video || status !== 'sharing') return undefined

    const onMeta = () => refreshLayout()
    video.addEventListener('loadedmetadata', onMeta)
    video.addEventListener('resize', onMeta)
    window.addEventListener('resize', refreshLayout)

    const ro = new ResizeObserver(() => refreshLayout())
    ro.observe(video)

    return () => {
      video.removeEventListener('loadedmetadata', onMeta)
      video.removeEventListener('resize', onMeta)
      window.removeEventListener('resize', refreshLayout)
      ro.disconnect()
    }
  }, [status, refreshLayout])

  // ROI 미리보기 + AFTER 오버레이 위치
  useEffect(() => {
    if (exampleDemo || status !== 'sharing' || !region) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      return undefined
    }

    const draw = () => {
      const video = videoRef.current
      const canvas = cropCanvasRef.current
      if (
        video &&
        canvas &&
        video.readyState >= 2 &&
        region.width > 1 &&
        region.height > 1
      ) {
        // 확대 여부와 무관하게 분석 캔버스로 정규화 (최소 2×)

        const { width: w, height: h } = drawRegionToExampleCanvas(
          canvas,
          video,
          region,
        )

        placeCropOverlays()

        rarityTickRef.current += 1
        if (rarityTickRef.current % 18 === 0) {
          const rarityBox = getRarityRegionInCrop(w, h)
          const detected = detectRarityFromCanvas(canvas, rarityBox)
          if (detected) setDetectedRarity(detected)
        }
      }
      rafRef.current = requestAnimationFrame(draw)
    }

    rafRef.current = requestAnimationFrame(draw)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [status, region, exampleDemo, placeCropOverlays])

  // 예시 이미지 로드 → AFTER/등급 영역·정답 데이터 테스트
  useEffect(() => {
    if (!exampleDemo || !region) return undefined

    let cancelled = false

    const load = async () => {
      try {
        const img = new Image()
        img.src = CAPTURE_EXAMPLE.src
        await img.decode()
        if (cancelled) return

        const canvas = cropCanvasRef.current
        if (!canvas) return
        canvas.width = CAPTURE_EXAMPLE.width
        canvas.height = CAPTURE_EXAMPLE.height
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0)

        const rarityBox = getRarityRegionInCrop(canvas.width, canvas.height)
        const detected = detectRarityFromCanvas(canvas, rarityBox)
        setDetectedRarity(detected ?? CAPTURE_EXAMPLE.rarity)
        placeCropOverlays()
        window.setTimeout(() => placeCropOverlays(), 50)
      } catch (err) {
        console.error(err)
        setErrorMessage('예시 이미지를 불러오지 못했습니다.')
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [exampleDemo, region, placeCropOverlays])

  const startExampleTest = useCallback(() => {
    monitorRef.current = false
    setMonitoring(false)
    setSelecting(false)
    setExampleDemo(true)
    setExampleOcrOptions([])
    setLastRawText('')
    setDetectedRolls([])
    setDetectedRarity(CAPTURE_EXAMPLE.rarity)
    resetDetectState()
    setAfterOverride(null)
    setRegion({
      x: 0,
      y: 0,
      width: CAPTURE_EXAMPLE.width,
      height: CAPTURE_EXAMPLE.height,
    })
  }, [resetDetectState])

  const runExampleOcr = useCallback(async () => {
    const canvas = cropCanvasRef.current
    if (!canvas || canvas.width < 2) return

    busyRef.current = true
    setDetectStatus('reading')
    setOcrReady(true)
    try {
      const after = getActiveAfterRegion()
      if (!after) return
      const text = await recognizeAfterOptions(canvas, after)
      setLastRawText(text)
      const options = parseAfterOcrText(text)
      setExampleOcrOptions(options)
      setDetectStatus('ready')
    } catch (err) {
      console.error(err)
      setErrorMessage('예시 OCR에 실패했습니다.')
      setDetectStatus('idle')
    } finally {
      busyRef.current = false
    }
  }, [getActiveAfterRegion])

  const equipmentRef = useRef(equipment)
  const detectedRarityRef = useRef(detectedRarity)
  useEffect(() => {
    equipmentRef.current = equipment
  }, [equipment])
  useEffect(() => {
    detectedRarityRef.current = detectedRarity
  }, [detectedRarity])

  const runOcrOnce = useCallback(async () => {
    busyRef.current = true
    setDetectStatus('reading')
    setOcrReady(true)

    try {
      const canvas = cropCanvasRef.current
      if (!canvas || canvas.width < 2) {
        setDetectStatus(monitorRef.current ? 'watching' : 'idle')
        return
      }

      const after = getActiveAfterRegion()
      if (!after) {
        setDetectStatus(monitorRef.current ? 'watching' : 'idle')
        return
      }

      const rarityBox = getRarityRegionInCrop(canvas.width, canvas.height)
      const rarityFromColor =
        detectRarityFromCanvas(canvas, rarityBox) ??
        detectedRarityRef.current ??
        'UNIQUE'
      setDetectedRarity(rarityFromColor)

      const text = await recognizeAfterOptions(canvas, after)
      setLastRawText(text)
      const options = parseAfterOcrText(text)
      const fingerprint = optionsFingerprint(options)

      if (!options.length) {
        // 변화 감지는 계속하되, 파싱 실패는 raw 텍스트로 확인할 수 있게 둠
        setDetectStatus(monitorRef.current ? 'watching' : 'ready')
        return
      }

      setLatestOptions(options)

      if (fingerprint === lastFingerprintRef.current) {
        setDetectStatus('ready')
        return
      }

      lastFingerprintRef.current = fingerprint
      const roll: DetectedRoll = {
        id: `${Date.now()}`,
        at: new Date().toISOString(),
        equipment_type: equipmentRef.current,
        rarity: rarityFromColor,
        options,
        rawText: text,
      }
      setDetectedRolls((prev) => [roll, ...prev].slice(0, 30))
      setDetectStatus('ready')
    } catch (err) {
      console.error(err)
      setErrorMessage('OCR 인식에 실패했습니다. 잠시 후 다시 시도해 주세요.')
      setDetectStatus(monitorRef.current ? 'watching' : 'idle')
    } finally {
      busyRef.current = false
    }
  }, [getActiveAfterRegion])

  // AFTER 변화 감지 루프 (+ 시작 시 현재 옵션 1회 OCR)
  useEffect(() => {
    if (!monitoring || !region) return undefined
    monitorRef.current = true
    setDetectStatus('watching')

    // 이미 떠 있는 AFTER도 바로 읽기 (변화 대기만 하면 영원히 대기 중으로 보임)
    const boot = window.setTimeout(() => {
      if (!monitorRef.current || busyRef.current) return
      void runOcrOnce()
    }, 350)

    const timer = window.setInterval(() => {
      if (!monitorRef.current || busyRef.current) return
      const canvas = cropCanvasRef.current
      if (!canvas || canvas.width < 2) return

      const after = getActiveAfterRegion()
      if (!after) return
      const hash = computeFrameHash(canvas, after)
      if (!hash) return

      if (!lastHashRef.current) {
        lastHashRef.current = hash
        return
      }

      const distance = hashDistance(hash, lastHashRef.current)
      if (distance >= HASH_CHANGE_THRESHOLD) {
        setDetectStatus('changed')
        if (hash === pendingHashRef.current) {
          stableCountRef.current += 1
        } else {
          pendingHashRef.current = hash
          stableCountRef.current = 1
        }

        if (stableCountRef.current >= STABLE_NEED) {
          lastHashRef.current = hash
          pendingHashRef.current = ''
          stableCountRef.current = 0
          void runOcrOnce()
        }
      } else {
        pendingHashRef.current = ''
        stableCountRef.current = 0
        // 변화 없음 → 감시 상태 유지 (ready였다면 그대로 두되, changed 후에는 watching으로)
        setDetectStatus((prev) => (prev === 'changed' ? 'watching' : prev))
      }
    }, POLL_MS)

    return () => {
      window.clearTimeout(boot)
      window.clearInterval(timer)
      monitorRef.current = false
    }
  }, [monitoring, region, runOcrOnce, getActiveAfterRegion])

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (status !== 'sharing') return

    const wantPan =
      event.button === 1 ||
      event.button === 2 ||
      event.altKey ||
      (zoom > 1 && !selecting)

    if (wantPan) {
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      panDragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: pan.x,
        originY: pan.y,
      }
      setPanning(true)
      return
    }

    if (!selecting || event.button !== 0) return
    const start = clientToVideoPoint(event.clientX, event.clientY)
    if (!start) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragStartRef.current = start
    setDraftRegion({ x: start.x, y: start.y, width: 0, height: 0 })
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (panDragRef.current?.pointerId === event.pointerId) {
      const dx = event.clientX - panDragRef.current.startX
      const dy = event.clientY - panDragRef.current.startY
      setPan({
        x: panDragRef.current.originX + dx,
        y: panDragRef.current.originY + dy,
      })
      return
    }

    if (!selecting || !dragStartRef.current) return
    const current = clientToVideoPoint(event.clientX, event.clientY)
    if (!current) return
    setDraftRegion(normalizeRect(dragStartRef.current, current))
  }

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (panDragRef.current?.pointerId === event.pointerId) {
      panDragRef.current = null
      setPanning(false)
      return
    }

    if (!selecting || !dragStartRef.current) return
    const current = clientToVideoPoint(event.clientX, event.clientY)
    const start = dragStartRef.current
    dragStartRef.current = null
    if (!current) {
      setDraftRegion(null)
      return
    }

    const next = fitRegionToExampleAspect(normalizeRect(start, current))
    if (next.width < 8 || next.height < 8) {
      setDraftRegion(null)
      return
    }

    setRegion(next)
    setDraftRegion(null)
    setSelecting(false)
    setAfterOverride(null)
    resetDetectState()
  }

  // 공유 화면 위에서는 페이지 스크롤을 막고 확대만 처리 (passive: false 필요)
  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport || status !== 'sharing') return undefined

    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      event.stopPropagation()

      const rect = viewport.getBoundingClientRect()
      const mx = event.clientX - rect.left
      const my = event.clientY - rect.top
      const currentZoom = zoomRef.current
      const currentPan = panRef.current
      const contentX = (mx - currentPan.x) / currentZoom
      const contentY = (my - currentPan.y) / currentZoom
      const direction = event.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP
      const nextZoom = clamp(
        Math.round((currentZoom + direction) * 100) / 100,
        MIN_ZOOM,
        MAX_ZOOM,
      )

      if (nextZoom === currentZoom) return

      if (nextZoom === 1) {
        setZoom(1)
        setPan({ x: 0, y: 0 })
        return
      }

      setZoom(nextZoom)
      setPan({
        x: mx - contentX * nextZoom,
        y: my - contentY * nextZoom,
      })
    }

    viewport.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      viewport.removeEventListener('wheel', onWheel)
    }
  }, [status])

  const zoomBy = (delta: number) => {
    const viewport = viewportRef.current
    const nextZoom = clamp(
      Math.round((zoom + delta) * 100) / 100,
      MIN_ZOOM,
      MAX_ZOOM,
    )
    if (nextZoom === 1) {
      setZoom(1)
      setPan({ x: 0, y: 0 })
      return
    }
    if (!viewport) {
      setZoom(nextZoom)
      return
    }
    const rect = viewport.getBoundingClientRect()
    const mx = rect.width / 2
    const my = rect.height / 2
    const contentX = (mx - pan.x) / zoom
    const contentY = (my - pan.y) / zoom
    setZoom(nextZoom)
    setPan({
      x: mx - contentX * nextZoom,
      y: my - contentY * nextZoom,
    })
  }

  const activeOverlay = draftRegion ?? region
  // zoom/pan 변경 시 재렌더되며 getBoundingClientRect 기준으로 맞춤
  void zoom
  void pan
  void viewTick
  const overlayClient = activeOverlay ? regionToViewport(activeOverlay) : null

  const detectLabel: Record<DetectStatus, string> = {
    idle: '대기',
    watching: 'AFTER 감시 중',
    changed: '변화 감지 · 안정화 대기',
    reading: 'OCR 인식 중…',
    ready: '수집 완료',
  }

  return (
    <div className="page page--share">
      <header className="topbar">
        <Link className="brand-mark" to="/">
          <img src="/cube.png" alt="" width={28} height={28} />
          <span>MapleSquad Cube</span>
        </Link>
        <nav className="topbar__nav" aria-label="주요 메뉴">
          <Link to="/results">결과 보기</Link>
          <Link to="/">홈으로</Link>
        </nav>
      </header>

      <main className="share">
        <div className="share__intro">
          <p className="section__eyebrow">Screen Share</p>
          <h1 className="share__title">큐브 창 영역 지정</h1>
          <p className="share__lead">
            POTENTIAL 창을 지정한 뒤 AFTER 영역 변화를 감지해 옵션을 읽습니다.
          </p>
        </div>

        <aside className="share__example" aria-label="영역 지정 예시">
          <div className="share__example-copy">
            <p className="share__example-label">지정 예시</p>
            <h2 className="share__example-title">이렇게 잡아 주세요</h2>
            <p className="share__example-text">
              오른쪽처럼 <strong>POTENTIAL(잠재능력) 창 전체</strong>만
              드래그로 감싸면 됩니다. 지정 후 AFTER(오른쪽) 변화를 자동
              감시합니다.
            </p>
            <ul className="share__example-list">
              <li>제목(POTENTIAL)부터 하단 「재설정하기」 버튼까지</li>
              <li>BEFORE / AFTER 옵션 비교 영역이 모두 보이게</li>
              <li>창 바깥 여백은 최소화</li>
            </ul>
            <div className="share__example-answer">
              <p className="share__example-answer-title">AFTER 영역 정답 예시</p>
              <p>등급: {CAPTURE_EXAMPLE.rarityLabel}</p>
              <ul>
                {CAPTURE_EXAMPLE.afterLines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <button
                type="button"
                className="btn btn--primary"
                onClick={startExampleTest}
              >
                예시 이미지로 AFTER 테스트
              </button>
            </div>
          </div>
          <figure className="share__example-figure">
            <img
              src="/capture_example.png"
              alt="메이플스토리 POTENTIAL 잠재능력 창 캡처 예시"
              width={280}
              height={420}
            />
            <figcaption>올바른 영역 예시 · POTENTIAL 창만</figcaption>
          </figure>
        </aside>

        <ol className="share__steps" aria-label="진행 단계">
          <li className={status === 'sharing' ? 'is-done' : 'is-current'}>
            <span>1</span> 화면 공유
          </li>
          <li
            className={
              region
                ? 'is-done'
                : status === 'sharing'
                  ? 'is-current'
                  : undefined
            }
          >
            <span>2</span> 큐브 창 지정
          </li>
          <li
            className={
              monitoring ? 'is-done' : region ? 'is-current' : undefined
            }
          >
            <span>3</span> AFTER 감지
          </li>
        </ol>

        <div className="share__stage">
          {status === 'sharing' && (
            <div className="share__zoom-bar" role="toolbar" aria-label="화면 확대">
              <button
                type="button"
                className="share__zoom-btn"
                onClick={() => zoomBy(-ZOOM_STEP)}
                disabled={zoom <= MIN_ZOOM}
                aria-label="축소"
              >
                −
              </button>
              <span className="share__zoom-label">{formatZoom(zoom)}</span>
              <button
                type="button"
                className="share__zoom-btn"
                onClick={() => zoomBy(ZOOM_STEP)}
                disabled={zoom >= MAX_ZOOM}
                aria-label="확대"
              >
                +
              </button>
              <button
                type="button"
                className="share__zoom-btn share__zoom-btn--wide"
                onClick={resetView}
                disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
              >
                원래 크기
              </button>
              <p className="share__zoom-tip">
                휠로 확대 · Alt+드래그로 이동
                {selecting ? ' · 드래그로 영역 지정' : ''}
              </p>
            </div>
          )}

          <div
            ref={viewportRef}
            className={`share__viewport${status === 'sharing' ? ' is-live' : ''}${
              selecting ? ' is-selecting' : ''
            }${panning ? ' is-panning' : ''}${zoom > 1 ? ' is-zoomed' : ''}`}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              dragStartRef.current = null
              panDragRef.current = null
              setPanning(false)
              setDraftRegion(null)
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <div
              className="share__viewport-stage"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              }}
            >
              <video
                ref={videoRef}
                className="share__video"
                autoPlay
                playsInline
                muted
              />
            </div>

            {status !== 'sharing' && (
              <div className="share__placeholder">
                <p>아직 공유 중인 화면이 없습니다.</p>
                <p>화면 공유 후 큐브 UI만 드래그로 지정합니다.</p>
              </div>
            )}

            {status === 'sharing' && selecting && !draftRegion && (
              <div className="share__hint">
                확대한 뒤 POTENTIAL 창만 드래그해 지정하세요
              </div>
            )}

            {overlayClient &&
              overlayClient.width > 0 &&
              overlayClient.height > 0 && (
                <div
                  className={`share__roi${draftRegion ? ' is-draft' : ''}`}
                  style={{
                    left: overlayClient.x,
                    top: overlayClient.y,
                    width: overlayClient.width,
                    height: overlayClient.height,
                  }}
                />
              )}

            {status === 'sharing' && (
              <div className="share__badge" aria-live="polite">
                <span className="share__dot" />
                공유 중 · {formatElapsed(elapsedSec)}
                {region ? ' · 영역 지정됨' : ''}
                {zoom > 1 ? ` · ${formatZoom(zoom)}` : ''}
              </div>
            )}
          </div>

          {region && (
            <div className="share__crop">
              <div className="share__crop-head">
                <h2 className="share__crop-title">
                  {exampleDemo ? '예시 큐브 창 (테스트)' : '지정된 큐브 창'}
                </h2>
                <p className="share__crop-meta">
                  분석 고해상도(2~3×)
                  {exampleDemo
                    ? ' · 예시'
                    : ` · 원본 ${Math.round(region.width)}×${Math.round(region.height)}`}
                  {monitoring ? ` · ${detectLabel[detectStatus]}` : ''}
                </p>
              </div>
              <div
                className="share__crop-frame"
                style={
                  {
                    '--crop-aspect': `${EXAMPLE_WIDTH} / ${EXAMPLE_HEIGHT}`,
                  } as CSSProperties
                }
              >
                <canvas ref={cropCanvasRef} className="share__crop-canvas" />
                <div
                  ref={rarityOverlayRef}
                  className={`share__rarity-box${
                    detectedRarity
                      ? ` is-${detectedRarity.toLowerCase()}`
                      : ''
                  }`}
                >
                  <span className="share__overlay-tag">등급</span>
                </div>
                <div
                  ref={afterOverlayRef}
                  className={`share__after-box${
                    detectStatus === 'changed' ||
                    detectStatus === 'reading' ||
                    exampleDemo
                      ? ' is-active'
                      : ''
                  }`}
                >
                  <span className="share__overlay-tag">AFTER</span>
                </div>
              </div>
              <p className="share__crop-legend">
                <span className="share__crop-legend-item is-rarity">노란/초록 박스 = 등급</span>
                <span className="share__crop-legend-item is-after">파란 박스 = AFTER 옵션</span>
              </p>
              <div className="share__after-nudge" role="group" aria-label="AFTER 영역 미세 조정">
                <span>AFTER 박스 조정</span>
                <button
                  type="button"
                  onClick={() => {
                    const canvas = cropCanvasRef.current
                    if (!canvas) return
                    const current =
                      afterOverride ??
                      resolveAfterRegion(canvas, null)
                    const next = nudgeRegion(
                      current,
                      canvas.width,
                      canvas.height,
                      0,
                      -6,
                    )
                    setAfterOverride(next)
                    window.setTimeout(() => placeCropOverlays(), 0)
                  }}
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const canvas = cropCanvasRef.current
                    if (!canvas) return
                    const current =
                      afterOverride ??
                      resolveAfterRegion(canvas, null)
                    const next = nudgeRegion(
                      current,
                      canvas.width,
                      canvas.height,
                      0,
                      6,
                    )
                    setAfterOverride(next)
                    window.setTimeout(() => placeCropOverlays(), 0)
                  }}
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const canvas = cropCanvasRef.current
                    if (!canvas) return
                    const current =
                      afterOverride ??
                      resolveAfterRegion(canvas, null)
                    const next = nudgeRegion(
                      current,
                      canvas.width,
                      canvas.height,
                      0,
                      0,
                      0,
                      8,
                    )
                    setAfterOverride(next)
                    window.setTimeout(() => placeCropOverlays(), 0)
                  }}
                >
                  키우기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const canvas = cropCanvasRef.current
                    if (!canvas) return
                    const current =
                      afterOverride ??
                      resolveAfterRegion(canvas, null)
                    const next = nudgeRegion(
                      current,
                      canvas.width,
                      canvas.height,
                      0,
                      0,
                      0,
                      -8,
                    )
                    setAfterOverride(next)
                    window.setTimeout(() => placeCropOverlays(), 0)
                  }}
                >
                  줄이기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAfterOverride(null)
                    window.setTimeout(() => placeCropOverlays(), 0)
                  }}
                >
                  자동
                </button>
              </div>

              {exampleDemo && (
                <div className="share__example-compare">
                  <div>
                    <h3>정답 (예시 AFTER)</h3>
                    <p>등급: {CAPTURE_EXAMPLE.rarityLabel}</p>
                    <ul>
                      {CAPTURE_EXAMPLE.afterOptions.map((option) => (
                        <li key={`${option.value}-${option.raw}`}>
                          {option.name} · {option.value}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3>OCR 결과</h3>
                    <p>
                      감지 등급:{' '}
                      {detectedRarity
                        ? RARITY_LABEL[detectedRarity]
                        : '없음'}
                    </p>
                    {exampleOcrOptions.length === 0 ? (
                      <p className="share__muted">아직 OCR을 실행하지 않았습니다.</p>
                    ) : (
                      <ul>
                        {exampleOcrOptions.map((option) => (
                          <li key={`${option.option_type_id}-${option.value}-${option.raw}`}>
                            {option.name} · {option.value}
                          </li>
                        ))}
                      </ul>
                    )}
                    <button
                      type="button"
                      className="btn btn--primary"
                      disabled={detectStatus === 'reading'}
                      onClick={() => void runExampleOcr()}
                    >
                      예시 AFTER OCR 실행
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {region && !exampleDemo && (
            <div className="share__collect">
              <div className="share__collect-filters">
                <label className="share__field">
                  <span>장비</span>
                  <select
                    value={equipment}
                    onChange={(event) =>
                      setEquipment(event.target.value as EquipmentType)
                    }
                  >
                    {EQUIPMENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {EQUIPMENT_LABEL[type]}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="share__field share__field--grow">
                  <span>등급 · 큐브 값</span>
                  <div className="share__detect-result">
                    <p
                      className={`share__rarity-detected${
                        detectedRarity
                          ? ` is-${detectedRarity.toLowerCase()}`
                          : ''
                      }`}
                    >
                      {detectedRarity
                        ? RARITY_LABEL[detectedRarity]
                        : '배너 색 인식 중…'}
                    </p>
                    {latestOptions.length > 0 ? (
                      <ul className="share__latest-options" aria-live="polite">
                        {latestOptions.map((option) => (
                          <li
                            key={`${option.option_type_id}-${option.value}-${option.raw}`}
                          >
                            {option.name} {option.value}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="share__latest-empty">
                        {detectStatus === 'reading'
                          ? 'OCR 인식 중… (첫 실행은 모델 다운로드로 시간이 걸릴 수 있어요)'
                          : detectStatus === 'changed'
                            ? 'AFTER 변화 감지 · 안정화 후 읽습니다'
                            : monitoring
                              ? lastRawText
                                ? '글자는 읽었지만 옵션 매칭에 실패했습니다. 아래 raw 텍스트를 확인해 주세요.'
                                : '현재 AFTER를 읽는 중이거나, 다음 큐브 변화를 기다리는 중…'
                              : '감지되면 여기에 표시됩니다'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <div className="share__controls">
                {!monitoring ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => {
                      resetDetectState()
                      setLatestOptions([])
                      setMonitoring(true)
                    }}
                  >
                    AFTER 감지 시작
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      setMonitoring(false)
                      monitorRef.current = false
                      setDetectStatus('idle')
                    }}
                  >
                    감지 일시정지
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--ghost"
                  disabled={!region || detectStatus === 'reading'}
                  onClick={() => {
                    void runOcrOnce()
                  }}
                >
                  지금 OCR 한 번 실행
                </button>
              </div>

              <p className="share__detect-status" aria-live="polite">
                상태: {detectLabel[detectStatus]}
                {ocrReady
                  ? ''
                  : ' · 첫 OCR 시 한글 모델을 내려받습니다 (수십 초 걸릴 수 있음)'}
              </p>
            </div>
          )}

          <div className="share__controls">
            {status !== 'sharing' ? (
              <button
                type="button"
                className="btn btn--primary"
                onClick={startSharing}
              >
                화면 공유하기
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => {
                    setSelecting(true)
                    setRegion(null)
                    setDraftRegion(null)
                    setMonitoring(false)
                    monitorRef.current = false
                    setDetectedRarity(null)
                    setExampleDemo(false)
                    setExampleOcrOptions([])
                    resetDetectState()
                  }}
                >
                  {region ? '영역 다시 지정' : '영역 지정 모드'}
                </button>
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={stopSharing}
                >
                  공유 중지
                </button>
              </>
            )}
            <Link className="btn btn--ghost" to="/results">
              결과 보기
            </Link>
          </div>

          {errorMessage && (
            <p className="share__error" role="alert">
              {errorMessage}
            </p>
          )}

          {detectedRolls.length > 0 && (
            <section className="share__log" aria-labelledby="detect-log">
              <h2 id="detect-log" className="share__log-title">
                감지된 AFTER 결과
              </h2>
              <ul className="share__log-list">
                {detectedRolls.map((roll) => (
                  <li key={roll.id} className="share__log-item">
                    <div className="share__log-meta">
                      <span>
                        {EQUIPMENT_LABEL[roll.equipment_type]} ·{' '}
                        {RARITY_LABEL[roll.rarity]}
                      </span>
                      <time dateTime={roll.at}>
                        {new Date(roll.at).toLocaleTimeString('ko-KR')}
                      </time>
                    </div>
                    <ul className="share__log-options">
                      {roll.options.map((option) => (
                        <li key={`${roll.id}-${option.option_type_id}-${option.value}`}>
                          {option.name} · {option.value}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {lastRawText && (
            <details className="share__raw">
              <summary>최근 OCR 원문</summary>
              <pre>{lastRawText}</pre>
            </details>
          )}

          <ul className="share__tips">
            <li>
              공유 창에서 <strong>메이플스토리 게임 창</strong>을 선택하는 것을
              권장합니다.
            </li>
            <li>
              지정한 POTENTIAL 창은 확대와 관계없이{' '}
              <strong>고해상도(원본 비율 2~3×)</strong>로 맞춰 OCR합니다.
            </li>
            <li>
              영역 지정 시 예시 이미지와 같은 비율로 맞춰지고, 미리보기도
              창에 딱 맞게 표시됩니다.
            </li>
            <li>
              화면을 <strong>휠/버튼으로 확대</strong>한 뒤 영역을 지정하세요.
              Alt+드래그(또는 우클릭 드래그)로 이동합니다.
            </li>
            <li>
              가운데 배너가 <strong>노랑이면 유니크</strong>,{' '}
              <strong>초록이면 레전더리</strong>로 자동 저장됩니다.
            </li>
            <li>
              파란 박스가 AFTER 옵션 감시 영역, 노란/초록 박스가 등급 배너입니다.
            </li>
            <li>
              지금은 브라우저에만 쌓이며, 이후 <code>cube_result</code> insert로
              연결할 예정입니다.
            </li>
          </ul>
        </div>
      </main>
    </div>
  )
}

export default SharePage
