// Settings > Interface: try a theme and accent in a preview, then apply it. Accessibility options apply at once.
import { Check } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Toggle } from "@/components/settings-bits";
import { Panel, Segmented } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import {
  ACCENTS, APPEARANCES, DEFAULT_INTERFACE, interfaceAttributes, pickInterface, sameInterface, TEXT_SIZES, type InterfacePrefs,
} from "@/lib/interface";
import { prefsStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/** A small picture of the app drawn with one set of interface choices, without changing the page around it. */
export function ThemePreview({ look, large = false }: { look: InterfacePrefs; large?: boolean }) {
  const attrs = interfaceAttributes(look);
  return (
    <div
      className={cn("overflow-hidden rounded-xl border text-foreground", look.theme === "dark" ? "dark" : "theme-light")}
      {...(attrs["data-appearance"] ? { "data-appearance": attrs["data-appearance"] } : {})}
      {...(attrs["data-accent"] ? { "data-accent": attrs["data-accent"] } : {})}
      {...(attrs["data-contrast"] ? { "data-contrast": attrs["data-contrast"] } : {})}
      aria-hidden="true"
    >
      <div className={cn("preview-frame flex gap-1.5 bg-background p-1.5", large ? "min-h-40" : "min-h-24")}>
        <div className={cn("preview-nav flex shrink-0 flex-col gap-1 rounded-lg p-1.5", large ? "w-24" : "w-10")}>
          <span className="h-1.5 w-full rounded-full bg-highlight" />
          <span className="h-1.5 w-3/4 rounded-full bg-muted-foreground/50" />
          <span className="h-1.5 w-2/3 rounded-full bg-muted-foreground/50" />
          {large ? <span className="mt-1 text-[0.65rem] font-medium text-muted-foreground">Menu</span> : null}
        </div>
        <div className="min-w-0 flex-1 rounded-lg border bg-surface p-2">
          {large ? <p className="font-display text-base leading-tight">Good morning, <span className="italic text-info">Alex</span></p> : <span className="block h-2 w-1/2 rounded-full bg-foreground/70" />}
          <div className="mt-1.5 rounded-md border bg-card p-1.5">
            {large ? (
              <>
                <p className="text-xs font-semibold">Period 3 · Mathematics <span className="rounded-full bg-highlight/60 px-1.5 py-0.5 text-[0.65rem]">Now</span></p>
                <p className="mt-0.5 text-[0.7rem] text-muted-foreground">Room 108 · ends 12:25 pm</p>
                <p className="mt-1 text-[0.7rem] font-medium text-info">All homework</p>
              </>
            ) : (
              <>
                <span className="block h-1.5 w-3/4 rounded-full bg-muted-foreground/60" />
                <span className="mt-1 block h-1.5 w-1/3 rounded-full bg-info" />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const option = "rounded-2xl border p-2 text-left transition-colors hover:bg-accent/40";
const chosen = "border-info ring-2 ring-info/40";

export function InterfaceSettings() {
  const prefs = prefsStore.use();
  const saved = pickInterface(prefs);
  // What the student is trying out. Nothing changes until they choose Apply.
  const [draft, setDraft] = useState<InterfacePrefs | null>(null);
  const look = draft ?? saved;
  const changed = draft !== null && !sameInterface(draft, saved);
  const edit = (p: Partial<InterfacePrefs>) => setDraft({ ...look, ...p });
  const apply = (next: InterfacePrefs, message: string) => {
    prefsStore.update((p) => ({ ...p, ...next }));
    setDraft(null);
    toast.success(message);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Theme" className="lg:col-span-2">
        <p className="-mt-1 mb-3 text-sm text-muted-foreground">Try a theme and an accent colour in the preview. Your current look stays as it is until you choose Apply.</p>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-medium">Mode</span>
              <Segmented label="Light or dark" value={look.theme} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} onChange={(theme) => edit({ theme })} />
            </div>
            <div role="radiogroup" aria-label="Theme" className="grid gap-2 sm:grid-cols-3">
              {APPEARANCES.map((a) => (
                <button key={a.value} type="button" role="radio" aria-checked={look.appearance === a.value} className={cn(option, look.appearance === a.value && chosen)} onClick={() => edit({ appearance: a.value })}>
                  <ThemePreview look={{ ...look, appearance: a.value }} />
                  <span className="mt-2 flex items-center gap-1.5 px-1 font-medium">{a.label}{saved.appearance === a.value ? <span className="text-xs font-normal text-muted-foreground">(current)</span> : null}</span>
                  <span className="block px-1 text-sm text-muted-foreground">{a.text}</span>
                </button>
              ))}
            </div>
            <div>
              <p className="mb-2 font-medium">Accent colour</p>
              <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap gap-2">
                {ACCENTS.map((c) => (
                  <button key={c.value} type="button" role="radio" aria-checked={look.accent === c.value} className={cn("inline-flex items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 text-sm font-medium hover:bg-accent/40", look.accent === c.value && chosen)} onClick={() => edit({ accent: c.value })}>
                    <span className="flex size-6 items-center justify-center rounded-full text-white" style={{ backgroundColor: c.swatch }}>{look.accent === c.value ? <Check className="size-3.5" strokeWidth={3} /> : null}</span>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-muted-foreground">{changed ? "Preview (not applied yet)" : "Your current look"}</p>
            <ThemePreview look={look} large />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button disabled={!changed} onClick={() => apply(look, "Appearance applied.")}>Apply</Button>
              <Button variant="outline" disabled={!changed} onClick={() => setDraft(null)}>Keep my current look</Button>
            </div>
            <Button variant="ghost" size="sm" className="mt-2" disabled={sameInterface(saved, DEFAULT_INTERFACE) && !changed} onClick={() => apply(DEFAULT_INTERFACE, "Appearance reset to the default.")}>Reset to the default appearance</Button>
          </div>
        </div>
      </Panel>

      <Panel title="Accessibility">
        <div className="flex flex-wrap items-center justify-between gap-3 py-2">
          <span>
            <span className="block font-medium">Text size</span>
            <span className="block text-sm text-muted-foreground">Makes everything in the app smaller or larger.</span>
          </span>
          <Segmented label="Text size" value={prefs.textSize} options={TEXT_SIZES} onChange={(textSize) => prefsStore.update((p) => ({ ...p, textSize }))} />
        </div>
        <Toggle label="Higher contrast" hint="Darker text and stronger lines between sections." checked={prefs.highContrast} onChange={(highContrast) => prefsStore.update((p) => ({ ...p, highContrast }))} />
        <Toggle label="Reduce motion" hint="Turns off animations and sliding effects." checked={prefs.reducedMotion} onChange={(reducedMotion) => prefsStore.update((p) => ({ ...p, reducedMotion }))} />
        <Toggle label="Clear focus indicators" hint="A thick outline around whatever the keyboard is on." checked={prefs.strongFocus} onChange={(strongFocus) => prefsStore.update((p) => ({ ...p, strongFocus }))} />
      </Panel>

      <Panel title="About these settings">
        <p className="text-sm text-muted-foreground">
          Every theme and accent keeps text dark on light pages and light on dark pages, so they all stay readable. These choices are saved in this browser with your other preferences, and are included when you export a backup.
        </p>
      </Panel>
    </div>
  );
}
