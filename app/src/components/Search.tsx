import { useEffect, useId, useMemo, useRef, useState } from "react";
import { countryDrugs, tcrsByDisease } from "../lib/chain";
import { dashboard } from "../lib/data";
import { drugsByInn } from "../lib/drugs";
import { cap, ingredientName, plural } from "../lib/names";
import { to } from "../lib/router";
import { KIND_LABEL, type SearchEntry, entry, search } from "../lib/search";
import { countryEntries, countryName, drugUses, ingredientEntries, supply } from "../lib/supply";

let cached: SearchEntry[] | null = null;
function index(): SearchEntry[] {
  if (cached) return cached;
  const out: SearchEntry[] = [];
  const built = tcrsByDisease(dashboard);
  for (const n of dashboard.ontology) {
    if (!built.has(n.id)) continue;
    out.push(entry({ kind: "condition", label: n.name, sub: n.system, href: to.condition(n.id), weight: 3 }));
  }
  const inns = new Set([...Object.keys(supply.drugs), ...drugsByInn.keys()]);
  for (const inn of inns) {
    const n = drugUses(inn).length;
    const brands = drugsByInn.get(inn)?.brands.map((b) => b.brand_name) ?? [];
    out.push(
      entry({
        kind: "drug",
        label: cap(inn),
        sub: n ? `Treats ${plural(n, "condition")} here` : "Drug",
        href: to.drug(inn),
        weight: 2 + n,
        also: brands,
      }),
    );
  }
  for (const e of ingredientEntries().values()) {
    const sub = [
      e.active.length ? `active in ${plural(e.active.length, "drug")}` : null,
      e.inactive.length ? `inactive in ${plural(e.inactive.length, "drug")}` : null,
    ]
      .filter(Boolean)
      .join(", ");
    out.push(
      entry({
        kind: "ingredient",
        label: ingredientName(e.name),
        sub: cap(sub),
        href: to.ingredient(e.key),
        weight: e.active.length * 2 + e.inactive.length,
        also: e.unii ? [e.unii] : [],
      }),
    );
  }
  for (const c of countryEntries().values()) {
    const n = countryDrugs(c).size;
    out.push(
      entry({
        kind: "country",
        label: countryName(c.iso),
        sub: `${plural(n, "drug")} with a step here`,
        href: to.country(c.iso),
        weight: n,
        also: [c.iso, supply.countries[c.iso] ?? ""],
      }),
    );
  }
  cached = out;
  return out;
}

export function Search({ autoFocus = false, large = false }: { autoFocus?: boolean; large?: boolean }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const hits = useMemo(() => search(index(), q, 12), [q]);

  useEffect(() => setActive(0), [q]);

  useEffect(() => {
    if (large) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.key === "/" && target?.tagName !== "INPUT" && target?.tagName !== "TEXTAREA") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [large]);

  const go = (h: SearchEntry | undefined) => {
    if (!h) return;
    window.location.hash = h.href;
    setQ("");
    setOpen(false);
    input.current?.blur();
  };

  const showList = open && q.trim().length > 0;

  return (
    <div className="relative w-full">
      <input
        ref={input}
        type="search"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && hits[active] ? `${listId}-${active}` : undefined}
        aria-label="Search conditions, drugs, ingredients and countries"
        autoFocus={autoFocus}
        value={q}
        placeholder={large ? "Try pulmonary embolism, heparin, India…" : "Search"}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, hits.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            go(hits[active]);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className={`w-full rounded border bg-surface text-fg placeholder:text-fg3 focus:border-cobalt focus:outline-none ${
          large ? "px-4 py-3 text-lg" : "px-3 py-1.5 text-[15px]"
        }`}
        style={{ borderColor: "var(--rule-strong)" }}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-1 max-h-[70vh] overflow-auto rounded border border-rule bg-surface py-1 shadow-lg"
        >
          {hits.length === 0 && <li className="px-3 py-2 text-sm text-fg3">Nothing matches "{q.trim()}".</li>}
          {hits.map((h, i) => (
            <li
              key={`${h.kind}-${h.href}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                go(h);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-baseline justify-between gap-3 px-3 py-1.5 ${i === active ? "bg-sunk" : ""}`}
            >
              <span className="min-w-0">
                <span className="font-medium">{h.label}</span>
                {h.sub && <span className="ml-2 text-sm text-fg3 w-narrow">{h.sub}</span>}
              </span>
              <span className="shrink-0 text-xs text-fg3">{KIND_LABEL[h.kind]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
