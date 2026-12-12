import { Download, Upload } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

/** Export and import buttons for JSON files. onImport returns a message to show. */
export function JsonButtons({ onExport, onImport }: { onExport: () => void; onImport: (data: unknown) => string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        aria-label="Choose a JSON file to import"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            toast.success(onImport(JSON.parse(await file.text())));
          } catch {
            toast.error("That file isn't valid JSON.");
          }
        }}
      />
      <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
        <Upload /> Import
      </Button>
      <Button variant="outline" size="sm" onClick={onExport}>
        <Download /> Export
      </Button>
    </>
  );
}
