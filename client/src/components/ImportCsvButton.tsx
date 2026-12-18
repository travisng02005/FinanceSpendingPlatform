import { useRef, useState, type ChangeEvent } from "react";
import { api, type ImportResult } from "../api/client";

const BANK_LABELS: Record<ImportResult["format"], string> = {
  "chase-card": "Chase credit card",
  "chase-checking": "Chase checking",
  "capitalone-card": "Capital One credit card",
  "capitalone-checking": "Capital One checking",
};

function summarize(r: ImportResult): string {
  const parts = [`${BANK_LABELS[r.format]}: imported ${r.imported}`];
  if (r.duplicates) parts.push(`${r.duplicates} already imported`);
  for (const s of r.skipped) parts.push(`${s.count} skipped (${s.reason})`);
  if (r.uncategorized) parts.push(`${r.uncategorized} uncategorized (ML service offline?)`);
  return parts.join(" · ");
}

/** Uploads a Chase or Capital One transaction CSV. Several files can be picked at once. */
export function ImportCsvButton({ onImported }: { onImported: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<{ text: string; error: boolean }[]>([]);

  const onChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = ""; // allow picking the same file again
    if (files.length === 0) return;
    setBusy(true);
    const results: { text: string; error: boolean }[] = [];
    for (const file of files) {
      try {
        results.push({ text: `${file.name}: ${summarize(await api.importCsv(await file.text()))}`, error: false });
      } catch (err) {
        results.push({ text: `${file.name}: ${(err as Error).message}`, error: true });
      }
    }
    setMessages(results);
    setBusy(false);
    onImported();
  };

  return (
    <div className="import-csv">
      <button className="btn" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? "Importing…" : "Import CSV"}
      </button>
      <input ref={input} type="file" accept=".csv,text/csv" multiple hidden onChange={onChange} />
      {messages.map((m) => (
        <p key={m.text} className={m.error ? "error" : "muted small"}>{m.text}</p>
      ))}
    </div>
  );
}
