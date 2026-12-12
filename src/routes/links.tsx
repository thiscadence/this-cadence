import { createFileRoute } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";

import { ManualList } from "@/components/manual-list";
import { PageHeader } from "@/components/ui-bits";
import { Button } from "@/components/ui/button";
import { pageHead } from "@/lib/head";
import { canvasLinksStore, DEFAULT_LINKS, linksStore } from "@/lib/store";

export const Route = createFileRoute("/links")({
  head: () => pageHead("School Links", "Quick access to the Student Portal, Canvas, Gmail, Clipboard and your own school links."),
  component: LinksPage,
});

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

function LinksPage() {
  const links = linksStore.use();
  const canvas = canvasLinksStore.use();

  return (
    <div>
      <PageHeader
        title="School Links"
        subtitle="Everything opens on the official site, where you sign in as usual."
        actions={<Button variant="outline" size="sm" onClick={() => linksStore.set(DEFAULT_LINKS)}>Restore school links</Button>}
      />
      <ul className="mb-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {links.map((l) => (
          <li key={l.id}>
            <a href={l["url"]} target="_blank" rel="noreferrer" className="panel grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4 transition-colors hover:bg-accent/40">
              <span className="min-w-0">
                <span className="block truncate font-medium">{l["label"]}</span>
                <span className="block truncate text-sm text-muted-foreground">{host(l["url"] ?? "")}</span>
              </span>
              <ExternalLink className="size-4 text-muted-foreground" />
            </a>
          </li>
        ))}
      </ul>
      <div className="grid gap-4 lg:grid-cols-2">
        <ManualList
          title="Manage links"
          description="Add, rename or remove links. They're saved in this browser."
          fields={[{ key: "label", label: "Name", required: true }, { key: "url", label: "Web address", type: "url", required: true }]}
          items={links}
          onChange={(items) => linksStore.set(items)}
          empty="No links. Use “Restore school links” to bring back the defaults."
          badge={false}
        />
        <ManualList
          title="Canvas pages"
          description="Paste the address of a Canvas page to keep it handy. Importing courses and assignments automatically needs an authorised Canvas connection, which isn't set up, and This Cadence never reads private Canvas content or asks for your password."
          fields={[{ key: "label", label: "Name", required: true }, { key: "url", label: "Canvas address", type: "url", required: true }]}
          items={canvas}
          onChange={(items) => canvasLinksStore.set(items)}
          empty="No Canvas pages saved."
        />
      </div>
    </div>
  );
}
