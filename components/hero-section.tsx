"use client"

import { ArrowRight, Loader2, Link2, FolderOpen, Music } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { useRef } from "react"

interface HeroSectionProps {
  url: string; onUrlChange: (url: string) => void
  onSubmit: () => void; isProcessing: boolean; error: string | null
  mode: "youtube" | "file"; onModeChange: (mode: "youtube" | "file") => void
  lang: string; onLangChange: (lang: string) => void
  model: string; onModelChange: (model: string) => void
  vocalSeparation: boolean; onVocalSeparationChange: (v: boolean) => void
  onFilesSelected: (video: File, subtitle: File) => void
  videoFileName: string; subtitleFileName: string
}

const LANGS = [
  {value:"en",label:"🇬🇧 Ingliz"},{value:"ru",label:"🇷🇺 Rus"},
  {value:"ko",label:"🇰🇷 Koreys"},{value:"de",label:"🇩🇪 Nemis"},
  {value:"fr",label:"🇫🇷 Fransuz"},{value:"es",label:"🇪🇸 Ispan"},
  {value:"ja",label:"🇯🇵 Yapon"},{value:"zh",label:"🇨🇳 Xitoy"},
  {value:"ar",label:"🇸🇦 Arab"},{value:"tr",label:"🇹🇷 Turk"},
]
const MODELS = [
  {value:"models/gemini-2.5-flash", label:"Gemini 2.5 Flash (tez)"},
  {value:"models/gemini-2.5-pro",   label:"Gemini 2.5 Pro (sifatli)"},
]

export function HeroSection({
  url, onUrlChange, onSubmit, isProcessing, error,
  mode, onModeChange, lang, onLangChange, model, onModelChange,
  vocalSeparation, onVocalSeparationChange,
  onFilesSelected, videoFileName, subtitleFileName,
}: HeroSectionProps) {
  const videoInputRef = useRef<HTMLInputElement>(null)
  const srtInputRef   = useRef<HTMLInputElement>(null)
  const videoFile = useRef<File|null>(null)
  const srtFile   = useRef<File|null>(null)
  const tryFire = () => {
    if (videoFile.current && srtFile.current)
      onFilesSelected(videoFile.current, srtFile.current)
  }

  return (
    <section className="relative flex flex-col items-center px-4 pb-20 pt-24 md:px-6 md:pb-32 md:pt-36">
      <div className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2" aria-hidden>
        <div className="h-[400px] w-[600px] rounded-full bg-primary/8 blur-[120px]" />
      </div>

      <div className="relative z-10 flex max-w-3xl flex-col items-center gap-6 text-center">
        <Badge variant="secondary" className="gap-1.5 px-3 py-1">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-success" />
          </span>
          AI Dublyaj Tizimi
        </Badge>

        <h1 className="text-balance text-4xl font-bold leading-tight tracking-tight text-foreground md:text-5xl lg:text-6xl">
          YouTube Videolarni
          <br />
          <span className="text-primary">O&apos;zbek Tilida</span> Ko&apos;ring
        </h1>

        <p className="max-w-xl text-pretty text-base leading-relaxed text-muted-foreground md:text-lg">
          Gemini AI dublyaj • Parallel TTS • Local Demucs BGM ajratish
        </p>

        {/* Mode tabs */}
        <div className="mt-2 flex w-full max-w-xl rounded-xl border border-border/60 bg-card p-1">
          {(["youtube", "file"] as const).map((m) => (
            <button key={m} onClick={() => onModeChange(m)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all ${
                mode === m ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}>
              {m === "youtube"
                ? <><Link2 className="size-4" />YouTube</>
                : <><FolderOpen className="size-4" />Fayl yuklash</>}
            </button>
          ))}
        </div>

        {/* YouTube mode */}
        {mode === "youtube" && (
          <div className="flex w-full max-w-xl gap-2">
            <Input type="url" placeholder="https://youtube.com/watch?v=..."
              value={url} onChange={(e) => onUrlChange(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !isProcessing) onSubmit() }}
              disabled={isProcessing}
              className="h-12 rounded-xl border-border/60 bg-card px-4 text-base shadow-sm placeholder:text-muted-foreground/60" />
            <select value={lang} onChange={(e) => onLangChange(e.target.value)} disabled={isProcessing}
              className="h-12 rounded-xl border border-border/60 bg-card px-3 text-sm text-foreground outline-none focus:border-primary">
              {LANGS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </div>
        )}

        {/* File mode */}
        {mode === "file" && (
          <div className="flex w-full max-w-xl flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <input ref={videoInputRef} type="file" accept=".mp4,.mkv,.avi,.mov,.webm" className="hidden"
                  onChange={(e) => { videoFile.current = e.target.files?.[0] ?? null; tryFire() }} />
                <button onClick={() => videoInputRef.current?.click()} disabled={isProcessing}
                  className="flex h-20 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border/60 bg-card text-sm text-muted-foreground transition-all hover:border-primary/50 hover:text-foreground disabled:opacity-50">
                  <span className="text-xl">🎬</span>
                  {videoFileName
                    ? <span className="max-w-full truncate px-2 text-xs text-success font-medium">{videoFileName}</span>
                    : <span>Video tanlang (.mp4)</span>}
                </button>
              </div>
              <div>
                <input ref={srtInputRef} type="file" accept=".srt,.txt" className="hidden"
                  onChange={(e) => { srtFile.current = e.target.files?.[0] ?? null; tryFire() }} />
                <button onClick={() => srtInputRef.current?.click()} disabled={isProcessing}
                  className="flex h-20 w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border/60 bg-card text-sm text-muted-foreground transition-all hover:border-primary/50 hover:text-foreground disabled:opacity-50">
                  <span className="text-xl">📄</span>
                  {subtitleFileName
                    ? <span className="max-w-full truncate px-2 text-xs text-success font-medium">{subtitleFileName}</span>
                    : <span>SRT fayl tanlang</span>}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Vocal separation toggle — faqat switch, izohsiz */}
        <div className="flex w-full max-w-xl items-center justify-between rounded-xl border border-border/60 bg-card px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Music className="size-4 text-primary" />
            <p className="text-sm font-medium text-foreground">Fon musiqani saqlash</p>
          </div>
          <button
            onClick={() => onVocalSeparationChange(!vocalSeparation)}
            disabled={isProcessing}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${
              vocalSeparation ? "bg-primary" : "bg-muted"
            }`}>
            <span className={`pointer-events-none inline-block size-5 rounded-full bg-white shadow-lg transition-transform ${
              vocalSeparation ? "translate-x-5" : "translate-x-0"
            }`} />
          </button>
        </div>

        {/* Model + Submit */}
        <div className="flex w-full max-w-xl flex-col gap-3 sm:flex-row">
          <select value={model} onChange={(e) => onModelChange(e.target.value)} disabled={isProcessing}
            className="h-12 flex-1 rounded-xl border border-border/60 bg-card px-3 text-sm text-foreground outline-none focus:border-primary">
            {MODELS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <Button size="lg" onClick={onSubmit} disabled={isProcessing}
            className="h-12 gap-2 rounded-xl px-6 text-base font-medium shadow-md shadow-primary/20">
            {isProcessing
              ? <><Loader2 className="size-4 animate-spin" />Ishlanmoqda...</>
              : <>Dublyaj Qilish<ArrowRight className="size-4" /></>}
          </Button>
        </div>

        {error && <p className="text-sm text-destructive-foreground" role="alert">{error}</p>}
      </div>
    </section>
  )
}
