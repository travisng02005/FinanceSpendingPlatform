import { useEffect, useRef } from "react";
import type { Facets } from "../api/client";
import { DEFAULT_SELECTION, isDefaultSelection, RANGE_LABELS, today, type RangePreset, type ScopeSelection } from "../scope";

const PRESETS: RangePreset[] = ["30d", "3m", "12m", "ytd", "all", "custom"];

/** Controls for the slice of data the whole dashboard shows: period, accounts and categories. */
export function ScopeBar({ selection, facets, onChange }: {
  selection: ScopeSelection; facets: Facets; onChange: (s: ScopeSelection) => void;
}) {
  const set = (patch: Partial<ScopeSelection>) => onChange({ ...selection, ...patch });

  const pickRange = (range: RangePreset) =>
    range === "custom" && !selection.customFrom
      ? set({ range, customFrom: facets.firstDate ?? "", customTo: today() })
      : set({ range });

  return (
    <div className="card scope-bar span-12" role="group" aria-label="Data shown on the dashboard">
      <div className="segmented" role="radiogroup" aria-label="Period">
        {PRESETS.map((p) => (
          <button
            key={p}
            role="radio"
            aria-checked={selection.range === p}
            className={selection.range === p ? "active" : ""}
            onClick={() => pickRange(p)}
          >
            {RANGE_LABELS[p]}
          </button>
        ))}
      </div>

      {selection.range === "custom" && (
        <div className="custom-range">
          <input type="date" aria-label="From" value={selection.customFrom} max={selection.customTo || undefined}
            onChange={(e) => set({ customFrom: e.target.value })} />
          <span className="muted">to</span>
          <input type="date" aria-label="To" value={selection.customTo} min={selection.customFrom || undefined}
            onChange={(e) => set({ customTo: e.target.value })} />
        </div>
      )}

      <Checklist
        label="Accounts"
        options={facets.accounts}
        excluded={selection.excludedAccounts}
        onChange={(excludedAccounts) => set({ excludedAccounts })}
      />
      <Checklist
        label="Categories"
        options={facets.categories}
        excluded={selection.excludedCategories}
        onChange={(excludedCategories) => set({ excludedCategories })}
      />

      {!isDefaultSelection(selection) && (
        <button className="btn link" onClick={() => onChange(DEFAULT_SELECTION)}>Reset</button>
      )}
    </div>
  );
}

function Checklist({ label, options, excluded, onChange }: {
  label: string; options: string[]; excluded: string[]; onChange: (excluded: string[]) => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const included = options.filter((o) => !excluded.includes(o));
  const summary = included.length === options.length ? "All" : included.length === 0 ? "None" : `${included.length} of ${options.length}`;

  // Close when clicking anywhere else, like a regular dropdown.
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  // Keep exclusions for options not currently present (e.g. Transfers before any import).
  const others = excluded.filter((e) => !options.includes(e));
  const toggle = (o: string) => onChange(excluded.includes(o) ? excluded.filter((e) => e !== o) : [...excluded, o]);

  return (
    <details className="checklist" ref={ref}>
      <summary className="btn">{label}: {summary}</summary>
      <div className="checklist-menu card">
        <div className="checklist-actions">
          <button className="btn link" onClick={() => onChange(others)}>All</button>
          <button className="btn link" onClick={() => onChange([...others, ...options])}>None</button>
        </div>
        {options.length === 0 && <p className="muted small">Nothing imported yet.</p>}
        {options.map((o) => (
          <label key={o}>
            <input type="checkbox" checked={!excluded.includes(o)} onChange={() => toggle(o)} />
            {o}
          </label>
        ))}
      </div>
    </details>
  );
}
