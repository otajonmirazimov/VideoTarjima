"use client"

import { useState, useCallback, useRef } from "react"
import { Navbar } from "@/components/navbar"
import { HeroSection } from "@/components/hero-section"
import { HowItWorks } from "@/components/how-it-works"
import { FeaturesSection } from "@/components/features-section"
import { ProcessingPipeline, type PipelineStep } from "@/components/processing-pipeline"
import { ResultSection } from "@/components/result-section"
import { Footer } from "@/components/footer"

type AppState = "idle" | "processing" | "complete"
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"

const INITIAL_STEPS: PipelineStep[] = [
  { id:"download",  label:"Video & Subtitle yuklanmoqda",       description:"YouTube dan video va subtitle olinmoqda",             status:"pending" },
  { id:"translate", label:"Gemini dublyaj tarjimasi",           description:"Gaplar birlashtiriladi, dublyaj standarti bo'yicha",  status:"pending" },
  { id:"voice",     label:"Parallel TTS ovoz yaratilmoqda",     description:"Barcha gaplar bir vaqtda ovozlanmoqda",               status:"pending" },
  { id:"finalize",  label:"BGM + TTS mix, video birlashtirish", description:"Anti-overlap timeline, vcodec=copy bilan tayyor",     status:"pending" },
]

function progressToSteps(p: number): PipelineStep[] {
  const ranges = [[1,18],[18,52],[52,80],[80,100]]
  return INITIAL_STEPS.map((step, i) => ({
    ...step,
    status: p >= ranges[i][1] ? "complete" : p >= ranges[i][0] ? "active" : "pending"
  }))
}

export default function Home() {
  const [appState, setAppState]       = useState<AppState>("idle")
  const [url, setUrl]                 = useState("")
  const [error, setError]             = useState<string|null>(null)
  const [steps, setSteps]             = useState<PipelineStep[]>(INITIAL_STEPS)
  const [progress, setProgress]       = useState(0)
  const [progressMsg, setProgressMsg] = useState("")
  const [videoTitle, setVideoTitle]   = useState("")
  const [jobId, setJobId]             = useState("")
  const [mode, setMode]               = useState<"youtube"|"file">("youtube")
  const [lang, setLang]               = useState("en")
  const [model, setModel]             = useState("models/gemini-2.5-flash")
  const [vocalSeparation, setVocalSeparation] = useState(false)
  const [videoFile, setVideoFile]     = useState<File|null>(null)
  const [srtFile, setSrtFile]         = useState<File|null>(null)
  const [videoFileName, setVideoFileName]       = useState("")
  const [subtitleFileName, setSubtitleFileName] = useState("")
  const pollRef = useRef<ReturnType<typeof setInterval>|null>(null)

  const resetState = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current)
    setAppState("idle"); setUrl(""); setError(null)
    setSteps(INITIAL_STEPS); setProgress(0); setProgressMsg("")
    setVideoTitle(""); setJobId("")
    setVideoFile(null); setSrtFile(null)
    setVideoFileName(""); setSubtitleFileName("")
  }, [])

  const startTranslation = useCallback(async () => {
    setError(null)
    if (mode === "youtube") {
      if (!url.trim()) { setError("YouTube havolasini kiriting!"); return }
      if (!/^https?:\/\/(www\.)?(youtube\.com\/watch|youtu\.be\/|youtube\.com\/shorts\/)/.test(url.trim())) {
        setError("To'g'ri YouTube havolasini kiriting."); return
      }
    } else {
      if (!videoFile || !srtFile) { setError("Video va SRT fayllarni tanlang!"); return }
    }

    setVideoTitle(mode === "youtube" ? url.trim() : videoFile!.name)
    setAppState("processing"); setProgress(1); setSteps(INITIAL_STEPS)

    const fd = new FormData()
    fd.append("mode", mode)
    fd.append("model", model)
    fd.append("vocal_separation", vocalSeparation ? "true" : "false")
    if (mode === "youtube") { fd.append("yt_url", url.trim()); fd.append("yt_lang", lang) }
    else { fd.append("video_file", videoFile!); fd.append("subtitle_file", srtFile!) }

    let jid = ""
    try {
      const res = await fetch(`${API}/api/translate`, { method: "POST", body: fd })
      const data = await res.json()
      if (data.error) { setError(data.error); setAppState("idle"); return }
      jid = data.job_id; setJobId(jid)
    } catch {
      setError("Backend bilan ulanib bo'lmadi. Server ishlaayotganligini tekshiring.")
      setAppState("idle"); return
    }

    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`${API}/api/status/${jid}`)
        const job = await res.json()
        const p = job.progress ?? 0
        setProgress(p); setProgressMsg(job.message ?? ""); setSteps(progressToSteps(p))
        if (job.status === "done") {
          clearInterval(pollRef.current!); setProgress(100)
          setSteps(progressToSteps(100)); setAppState("complete")
        } else if (job.status === "error") {
          clearInterval(pollRef.current!); setError(job.message); setAppState("idle")
        }
      } catch {}
    }, 1500)
  }, [mode, url, lang, model, vocalSeparation, videoFile, srtFile])

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="flex-1">
        {appState !== "complete" && (
          <HeroSection
            url={url} onUrlChange={setUrl}
            onSubmit={startTranslation}
            isProcessing={appState === "processing"} error={error}
            mode={mode} onModeChange={setMode}
            lang={lang} onLangChange={setLang}
            model={model} onModelChange={setModel}
            vocalSeparation={vocalSeparation} onVocalSeparationChange={setVocalSeparation}
            onFilesSelected={(v, s) => {
              setVideoFile(v); setVideoFileName(v.name)
              setSrtFile(s); setSubtitleFileName(s.name)
            }}
            videoFileName={videoFileName} subtitleFileName={subtitleFileName}
          />
        )}
        {appState === "idle" && <><HowItWorks /><FeaturesSection /></>}
        {appState === "processing" && (
          <ProcessingPipeline steps={steps} progress={progress} videoTitle={progressMsg || videoTitle} />
        )}
        {appState === "complete" && (
          <ResultSection videoTitle={videoTitle} onReset={resetState} jobId={jobId} />
        )}
      </main>
      <Footer />
    </div>
  )
}
