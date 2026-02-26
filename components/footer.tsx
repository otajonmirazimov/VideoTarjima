import Image from "next/image"

export function Footer() {
  return (
    <footer className="border-t border-border/50 bg-muted/20 px-4 py-10 md:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 md:flex-row md:justify-between">
        <div className="flex items-center gap-2.5">
          <Image src="/logo.png" alt="VideoTarjimon" width={28} height={28} className="rounded-md" />
          <span className="text-sm font-semibold tracking-tight text-foreground">
            VideoTarjimon
          </span>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          YouTube videolarni o&apos;zbek tiliga AI dublyaj. Gemini AI bilan ishlaydi.
        </p>

        <p className="text-xs text-muted-foreground/60">
          {new Date().getFullYear()} VideoTarjimon
        </p>
      </div>
    </footer>
  )
}
