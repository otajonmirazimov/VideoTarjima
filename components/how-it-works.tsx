import { Link, Languages, AudioLines, Download } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"

const steps = [
  {
    icon: Link,
    title: "Paste YouTube Link",
    description:
      "Copy any public YouTube video URL and paste it into the input field above.",
  },
  {
    icon: Languages,
    title: "AI Translates Subtitles",
    description:
      "Our AI extracts the audio, transcribes it, and translates the text into Uzbek.",
  },
  {
    icon: AudioLines,
    title: "Voice Synthesis",
    description:
      "Natural-sounding Uzbek voiceover is generated to match the original timing.",
  },
  {
    icon: Download,
    title: "Download Result",
    description:
      "Get your fully dubbed video with the original visuals and Uzbek audio track.",
  },
]

export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="border-t border-border/50 bg-muted/30 px-4 py-20 md:px-6 md:py-28"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-14 flex flex-col items-center gap-3 text-center">
          <h2 className="text-balance text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            How It Works
          </h2>
          <p className="max-w-md text-pretty text-muted-foreground">
            Four simple steps from YouTube link to Uzbek-dubbed video.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <Card
              key={step.title}
              className="group relative border-border/50 bg-card/60 backdrop-blur-sm transition-all hover:border-primary/30 hover:shadow-md hover:shadow-primary/5"
            >
              <CardContent className="flex flex-col gap-4 p-6">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
                    <step.icon className="size-5" />
                  </div>
                  <span className="text-xs font-medium text-muted-foreground">
                    Step {index + 1}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-semibold text-foreground">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {step.description}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}
