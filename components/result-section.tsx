"use client"

import { Download, RotateCcw, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useEffect, useRef, useState } from "react"

interface Subtitle {
  start_ms: number
  end_ms: number
  text: string
  translated?: string
}

interface JobInfo {
  status: string
  segment_count?: number
  yt_description?: string
  yt_description_uz?: string
  yt_url?: string
  yt_title?: string
}

interface ResultSectionProps {
  videoTitle: string
  onReset: () => void
  jobId: string
}

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

function msToTime(ms: number) {
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  const h = Math.floor(m / 60)
  return `${h > 0 ? h + ":" : ""}${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
}

// Havolalarni <a> tegiga aylantirish (tarjima qilinmaydi)
function linkify(text: string) {
  const urlRegex = /(https?:\/\/[^\s]+)/g
  const parts = text.split(urlRegex)
  return parts.map((part, i) =>
    urlRegex.test(part)
      ? <a key={i} href={part} target="_blank" rel="noopener noreferrer"
          className="text-primary hover:underline break-all inline-flex items-center gap-0.5">
          {part}<ExternalLink className="inline size-3 ml-0.5 shrink-0" />
        </a>
      : <span key={i}>{part}</span>
  )
}

export function ResultSection({ videoTitle, onReset, jobId }: ResultSectionProps) {
  const [subtitles, setSubtitles]   = useState<Subtitle[]>([])
  const [showSubs, setShowSubs]     = useState(false)
  const [jobInfo, setJobInfo]       = useState<JobInfo | null>(null)
  const [showDesc, setShowDesc]     = useState(true)
  const videoRef = useRef<HTMLVideoElement>(null)

  const downloadUrl = `${API}/api/download/${jobId}`
  const videoUrl    = `${API}/api/download/${jobId}`

  useEffect(() => {
    fetch(`${API}/api/subtitles/${jobId}`)
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setSubtitles(data) })
      .catch(() => {})

    fetch(`${API}/api/status/${jobId}`)
      .then(r => r.json())
      .then(data => setJobInfo(data))
      .catch(() => {})
  }, [jobId])

  return (
    <section className="px-4 py-12 md:px-6 md:py-16">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-8">

        <div className="flex flex-col items-center gap-3 text-center">
          <Badge variant="secondary" className="gap-1.5 border-success/20 bg-success/10 px-3 py-1 text-success">
            <span className="relative flex size-2">
              <span className="relative inline-flex size-2 rounded-full bg-success" />
            </span>
            Dublyaj Tayyor
          </Badge>
          <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Videongiz Tayyor!
          </h2>
          <p className="max-w-md text-sm text-muted-foreground truncate">{videoTitle}</p>
        </div>

        {/* ✅ Video player — native controls, seek ishlaydi */}
        <div className="w-full overflow-hidden rounded-2xl border border-border bg-black shadow-xl shadow-primary/5">
          <video
            ref={videoRef}
            src={videoUrl}
            controls
            controlsList="nodownload"
            preload="metadata"
            className="w-full"
            style={{ maxHeight: "460px", display: "block" }}
            onError={(e) => console.error("Video xato:", e)}
          >
            Brauzeringiz video tegini qo&apos;llab-quvvatlamaydi.
          </video>
        </div>

        {/* Download + Reset */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <a href={downloadUrl} download="uzbek_translated.mp4">
            <Button size="lg" className="gap-2 rounded-xl px-8 shadow-md shadow-primary/20">
              <Download className="size-4" />
              O&apos;zbek Videoini Yuklab Olish
            </Button>
          </a>
          <Button variant="outline" size="lg" onClick={onReset} className="gap-2 rounded-xl px-8">
            <RotateCcw className="size-4" />
            Yangi Video Tarjima Qilish
          </Button>
        </div>

        {/* ✅ YouTube tavsifi — havolalar saqlanadi, tarjima qilinmaydi */}
        {jobInfo?.yt_description_uz && (
          <div className="w-full rounded-xl border border-border/60 bg-card overflow-hidden">
            <button
              onClick={() => setShowDesc(!showDesc)}
              className="flex w-full items-center justify-between px-5 py-4 text-sm font-medium text-foreground hover:bg-muted/30 transition-colors"
            >
              <span className="flex items-center gap-2">
                📋 Video tavsifi
                {jobInfo.yt_url && (
                  <a href={jobInfo.yt_url} target="_blank" rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    className="text-xs text-primary hover:underline flex items-center gap-0.5">
                    YouTube <ExternalLink className="size-3" />
                  </a>
                )}
              </span>
              <span className="text-muted-foreground text-xs">{showDesc ? "▲" : "▼"}</span>
            </button>
            {showDesc && (
              <div className="border-t border-border/50 px-5 py-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                  {jobInfo.yt_description_uz.split(/(https?:\/\/[^\s]+)/).map((part, i) =>
                    /^https?:\/\//.test(part)
                      ? <a key={i} href={part} target="_blank" rel="noopener noreferrer"
                          className="text-primary hover:underline break-all inline-flex items-center gap-0.5">
                          {part}<ExternalLink className="inline size-3 ml-0.5 shrink-0" />
                        </a>
                      : <span key={i}>{part}</span>
                  )}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tarjima matni */}
        {subtitles.length > 0 && (
          <div className="w-full rounded-xl border border-border/60 bg-card overflow-hidden">
            <button
              onClick={() => setShowSubs(!showSubs)}
              className="flex w-full items-center justify-between px-5 py-4 text-sm font-medium text-foreground hover:bg-muted/30 transition-colors"
            >
              <span>📜 Tarjima matni ({subtitles.length} gap)</span>
              <span className="text-muted-foreground text-xs">{showSubs ? "▲" : "▼"}</span>
            </button>
            {showSubs && (
              <div className="max-h-72 overflow-y-auto border-t border-border/50 px-4 py-3 flex flex-col gap-2">
                {subtitles.map((s, i) => (
                  <div key={i} className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2">
                    <div className="mb-1 font-mono text-xs text-muted-foreground">
                      {msToTime(s.start_ms)} → {msToTime(s.end_ms)}
                    </div>
                    <div className="text-sm text-foreground">{s.translated ?? s.text}</div>
                    {s.translated && s.translated !== s.text && (
                      <div className="mt-1 text-xs italic text-muted-foreground/60">{s.text}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>
    </section>
  )
}
