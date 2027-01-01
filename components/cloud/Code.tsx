'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import {
  ArrowRight,
  Camera,
  Check,
  Copy,
  Download,
  ImagePlus,
  ScanLine,
  Share2,
  X,
} from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import { useLanguage } from '../Language'
import { parseTicket, ticketURL, type Ticket } from '@/lib/cloud/links'

export function ShareCode({
  ticket,
  name,
  person,
  project,
}: {
  ticket: Ticket
  name: string
  person?: string
  project?: string
}) {
  const tr = useLanguage()
  const canvas = useRef<HTMLCanvasElement>(null)
  const [status, setStatus] = useState<'copied' | 'manual' | 'error' | ''>('')
  const href = ticketURL(ticket, location.origin)
  const qrLabel =
    ticket.kind === 'join'
      ? tr('Mã QR tham gia {0}', project || name)
      : tr('Mã QR kết nối với {0}', name)
  async function copy() {
    try {
      await navigator.clipboard.writeText(href)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }
  async function share() {
    try {
      await navigator.share({ title: qrLabel, url: href })
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setStatus('manual')
    }
  }
  function download() {
    canvas.current?.toBlob((blob) => {
      if (!blob) {
        setStatus('error')
        return
      }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.download = ticket.kind === 'join' ? 'purrgress-invite.png' : 'purrgress-connect.png'
      a.href = url
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 4000)
    })
  }
  return (
    <div className="pg-code">
      <div className="pg-code-square">
        <QRCodeCanvas
          ref={canvas}
          size={592}
          level="M"
          marginSize={4}
          value={href}
          role="img"
          title={qrLabel}
          aria-label={qrLabel}
          fgColor="#191b20"
          bgColor="#ffffff"
        />
      </div>
      <div className="pg-code-details">
        <strong data-user-content={ticket.kind !== 'join' || undefined}>
          {name}
          {person && <span data-user-content> · {person}</span>}
        </strong>
        {ticket.kind !== 'join' && <span>{tr('Bạn sẽ nhận lời mời ở chuông thông báo.')}</span>}
        <div className="pg-code-tools">
          <button type="button" className="pt-quiet" onClick={copy}>
            {status === 'copied' ? <Check size={15} /> : <Copy size={15} />}
            {status === 'copied' ? tr('Đã chép liên kết') : tr('Sao chép liên kết')}
          </button>
          {typeof navigator.share === 'function' && (
            <button
              type="button"
              className="pt-quiet"
              title={tr('Chia sẻ')}
              aria-label={tr('Chia sẻ')}
              onClick={share}
            >
              <Share2 size={16} />
            </button>
          )}
          <button
            type="button"
            className="pt-quiet"
            title={tr('Tải mã QR')}
            aria-label={tr('Tải mã QR')}
            onClick={download}
          >
            <Download size={16} />
          </button>
        </div>
        {status === 'manual' && (
          <label className="field">
            {tr('Chọn và sao chép liên kết')}
            <input
              data-user-content
              value={href}
              readOnly
              autoComplete="off"
              onFocus={(e) => e.target.select()}
            />
          </label>
        )}
        {status === 'error' && (
          <p role="alert">{tr('Không tải được mã QR. Hãy sao chép liên kết.')}</p>
        )}
        {status === 'copied' && (
          <span role="status" className="sr-only">
            {tr('Đã chép liên kết')}
          </span>
        )}
      </div>
    </div>
  )
}

// Decode locally, then admit only one of the two supported same-site links.
// No URL from the file or camera is ever fetched or opened.
async function decoder() {
  const { default: read } = await import('jsqr')
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no_canvas')
  return (image: ImageBitmap | HTMLVideoElement, w: number, h: number) => {
    if (!w || !h) return undefined
    const scale = Math.min(1, 1200 / Math.max(w, h))
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
    return read(frame.data, frame.width, frame.height)?.data
  }
}
function CameraReader({ onCode, fail }: { onCode: (s: string) => void; fail: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const tr = useLanguage()
  const scanned = useEffectEvent(onCode)
  const failed = useEffectEvent(fail)
  useEffect(() => {
    let cancelled = false
    const element = video.current
    let stream: MediaStream | undefined
    let timer = 0
    const stop = () => {
      cancelled = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
      if (element) element.srcObject = null
    }
    const quit = () => {
      if (!cancelled) {
        stop()
        failed()
      }
    }
    const hidden = () => {
      if (document.hidden) quit()
    }
    async function scan() {
      if (!element) return
      try {
        const decode = await decoder()
        if (cancelled) return
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (cancelled) {
          stop()
          return
        }
        stream.getVideoTracks().forEach((t) => t.addEventListener('ended', quit, { once: true }))
        element.srcObject = stream
        await element.play()
        function frame() {
          if (cancelled || !element) return
          try {
            const text =
              element.readyState >= 2 && decode(element, element.videoWidth, element.videoHeight)
            if (text) {
              stop()
              scanned(text)
              return
            }
            timer = window.setTimeout(frame, 240)
          } catch {
            quit()
          }
        }
        frame()
      } catch {
        quit()
      }
    }
    document.addEventListener('visibilitychange', hidden)
    void scan()
    return () => {
      stop()
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [])
  return (
    <video
      className="pg-camera"
      ref={video}
      autoPlay
      playsInline
      muted
      aria-label={tr('Quét mã QR')}
    />
  )
}

export function ScanCode({ select }: { select: (ticket: Ticket) => void }) {
  const tr = useLanguage()
  const [value, setValue] = useState('')
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)
  const [camera, setCamera] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const live = useRef(true)
  useEffect(() => {
    live.current = true
    return () => {
      live.current = false
    }
  }, [])
  function open(text: string) {
    setCamera(false)
    const ticket = parseTicket(text, location.origin)
    setIssue(ticket ? '' : 'Hãy dùng liên kết Purrgress hoặc mã mời dự án.')
    if (ticket) select(ticket)
  }
  async function image(file?: File) {
    if (!file || busy) return
    setIssue('')
    setBusy(true)
    let bitmap: ImageBitmap | undefined
    try {
      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        file.size > 12 * 1024 * 1024
      )
        throw new Error('file')
      const decode = await decoder()
      bitmap = await createImageBitmap(file)
      const value = decode(bitmap, bitmap.width, bitmap.height)
      if (!value) throw new Error('qr')
      if (live.current) open(value)
    } catch {
      if (live.current)
        setIssue('Chưa đọc được QR. Chọn ảnh PNG, JPG hoặc WebP rõ nét, tối đa 12 MB.')
    } finally {
      bitmap?.close()
      if (live.current) setBusy(false)
    }
  }
  return (
    <div className="pg-scan">
      {camera ? (
        <>
          <CameraReader
            onCode={open}
            fail={() => {
              setCamera(false)
              setIssue('Camera đã dừng. Bạn có thể chọn ảnh QR hoặc dán liên kết.')
            }}
          />
          <button type="button" className="pt-quiet" onClick={() => setCamera(false)}>
            <X size={16} />
            {tr('Tắt camera')}
          </button>
        </>
      ) : (
        <>
          <div className="pg-scan-actions">
            {typeof navigator.mediaDevices?.getUserMedia === 'function' && (
              <button
                type="button"
                className="pt-quiet"
                disabled={busy}
                onClick={() => {
                  setIssue('')
                  setCamera(true)
                }}
              >
                <Camera size={19} />
                {tr('Quét mã QR')}
              </button>
            )}
            <button
              type="button"
              className="pt-quiet"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
            >
              <ImagePlus size={19} />
              {tr('Chọn ảnh QR')}
            </button>
            <input
              hidden
              type="file"
              accept="image/jpeg,image/png,image/webp"
              ref={fileInput}
              onChange={(e) => {
                void image(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
          <form
            className="pg-scan-manual"
            onSubmit={(e) => {
              e.preventDefault()
              open(value)
            }}
          >
            <label className="field">
              {tr('Liên kết hoặc mã mời')}
              <textarea
                autoComplete="off"
                placeholder={tr('Dán liên kết hoặc mã bạn nhận được')}
                autoCapitalize="none"
                spellCheck={false}
                rows={3}
                maxLength={600}
                required
                value={value}
                onChange={(e) => {
                  setIssue('')
                  setValue(e.target.value)
                }}
              />
            </label>
            <small>
              <ScanLine size={15} />
              {tr('Ảnh QR chỉ được đọc trên thiết bị này.')}
            </small>
            <button type="submit" className="primary-action" disabled={!value.trim() || busy}>
              {tr('Xem trước')}
              <ArrowRight size={16} />
            </button>
          </form>
        </>
      )}
      {issue && (
        <p role="alert" className="form-error">
          {tr.message(issue)}
        </p>
      )}
    </div>
  )
}
