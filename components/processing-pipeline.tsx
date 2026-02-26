"use client"

import {
  Download,
  Languages,
  AudioLines,
  FileVideo,
  Check,
  Loader2,
  Circle,
} from "lucide-react"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"

export interface PipelineStep {
  id: string
  label: string
  description: string
  status: "pending" | "active" | "complete"
}

interface ProcessingPipelineProps {
  steps: PipelineStep[]
  progress: number
  videoTitle?: string
}

const stepIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  download: Download,
  translate: Languages,
  voice: AudioLines,
  finalize: FileVideo,
}

function StepStatusIcon({ status }: { status: PipelineStep["status"] }) {
  if (status === "complete") {
    return (
      <div className="flex size-8 items-center justify-center rounded-full bg-success text-success-foreground">
        <Check className="size-4" />
      </div>
    )
  }
  if (status === "active") {
    return (
      <div className="flex size-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <Loader2 className="size-4 animate-spin" />
      </div>
    )
  }
  return (
    <div className="flex size-8 items-center justify-center rounded-full border-2 border-border bg-muted text-muted-foreground">
      <Circle className="size-3" />
    </div>
  )
}

export function ProcessingPipeline({
  steps,
  progress,
  videoTitle,
}: ProcessingPipelineProps) {
  return (
    <section className="px-4 py-12 md:px-6 md:py-16">
      <div className="mx-auto flex max-w-2xl flex-col gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            Processing Your Video
          </h2>
          {videoTitle && (
            <p className="max-w-md truncate text-sm text-muted-foreground">
              {videoTitle}
            </p>
          )}
        </div>

        {/* Progress bar */}
        <div className="flex flex-col gap-2">
          <Progress value={progress} className="h-2.5" />
          <p className="text-right text-xs tabular-nums text-muted-foreground">
            {Math.round(progress)}% complete
          </p>
        </div>

        {/* Steps */}
        <div className="flex flex-col gap-1">
          {steps.map((step, index) => {
            const Icon = stepIcons[step.id]
            return (
              <div key={step.id} className="flex flex-col">
                <div
                  className={cn(
                    "flex items-center gap-4 rounded-xl p-4 transition-all duration-300",
                    step.status === "active" &&
                      "bg-primary/5 ring-1 ring-primary/20",
                    step.status === "complete" && "opacity-70"
                  )}
                >
                  <StepStatusIcon status={step.status} />

                  <div className="flex flex-1 flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      {Icon && (
                        <Icon
                          className={cn(
                            "size-4",
                            step.status === "active"
                              ? "text-primary"
                              : step.status === "complete"
                                ? "text-success"
                                : "text-muted-foreground"
                          )}
                        />
                      )}
                      <span
                        className={cn(
                          "text-sm font-medium",
                          step.status === "active"
                            ? "text-foreground"
                            : step.status === "complete"
                              ? "text-muted-foreground"
                              : "text-muted-foreground/70"
                        )}
                      >
                        {step.label}
                      </span>
                    </div>
                    <span className="ml-6 text-xs text-muted-foreground/60">
                      {step.description}
                    </span>
                  </div>

                  {step.status === "active" && (
                    <span className="text-xs font-medium text-primary">
                      In progress
                    </span>
                  )}
                  {step.status === "complete" && (
                    <span className="text-xs font-medium text-success">
                      Done
                    </span>
                  )}
                </div>

                {/* Connector line */}
                {index < steps.length - 1 && (
                  <div className="ml-[1.9rem] h-4 w-px bg-border" />
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
