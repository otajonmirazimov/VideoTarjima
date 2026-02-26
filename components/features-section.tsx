import { Zap, Shield, Globe, Clock } from "lucide-react"

const features = [
  {
    icon: Zap,
    title: "Lightning Fast",
    description:
      "Process videos in minutes, not hours. Our optimized pipeline handles transcription, translation, and synthesis in parallel.",
  },
  {
    icon: Shield,
    title: "High Quality Output",
    description:
      "Natural-sounding Uzbek voiceover with precise timing synchronization that matches the original video.",
  },
  {
    icon: Globe,
    title: "Any YouTube Video",
    description:
      "Works with any public YouTube video -- lectures, tutorials, entertainment, news, and more.",
  },
  {
    icon: Clock,
    title: "Preserves Original",
    description:
      "Keep the original video quality and visuals intact. Only the audio track is replaced with the Uzbek dub.",
  },
]

export function FeaturesSection() {
  return (
    <section id="features" className="px-4 py-20 md:px-6 md:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="mb-14 flex flex-col items-center gap-3 text-center">
          <h2 className="text-balance text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            Built for Quality
          </h2>
          <p className="max-w-md text-pretty text-muted-foreground">
            Advanced AI technology ensures accurate translation and
            natural-sounding Uzbek voiceover.
          </p>
        </div>

        <div className="grid gap-8 sm:grid-cols-2">
          {features.map((feature) => (
            <div key={feature.title} className="flex gap-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <feature.icon className="size-5" />
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="font-semibold text-foreground">
                  {feature.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {feature.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
