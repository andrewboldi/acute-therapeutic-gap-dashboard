import type { CSSProperties } from "react";
import { TIER_TITLE, type Tier, type TierKey } from "../lib/chain";
import { formName, ingredientName, materialName, plural } from "../lib/names";
import { to } from "../lib/router";
import { ingredientEntries, supply, tiersOf } from "../lib/supply";
import { CountryBar } from "./CountryBar";

type Variant = "hero" | "full" | "compact";

const ORDER: TierKey[] = ["source", "active", "finished"];

const GAP_TEXT: Record<TierKey, string> = {
  source: "Not named in the records we read",
  active: "No maker or supplier on record",
  finished: "No label we read names the factory",
};

function placeSummary(t: Tier): string | null {
  if (t.firmCount === 0) return null;
  const known = t.places.filter((p) => p.iso).length;
  const unit = t.key === "finished" ? "site" : "firm";
  const unknown = t.places.find((p) => !p.iso)?.firms.length ?? 0;
  const head = `${plural(t.firmCount, unit)} in ${plural(known, "country", "countries")}`;
  return unknown ? `${head}, ${unknown} with no country given` : head;
}

function displayName(t: Tier, text: string): string {
  if (t.key === "source") return materialName(text);
  if (t.key === "finished") return formName(text);
  return ingredientName(text);
}

function linkable(key: string | undefined): key is string {
  return !!key && (ingredientEntries().has(key) || !!supply.substances[key]);
}

function Station({ tier, variant, index, rowGap }: { tier: Tier; variant: Variant; index: number; rowGap: string }) {
  const known = tier.names.length > 0 || tier.firmCount > 0;
  const [first, ...more] = tier.names;
  const nameClass =
    variant === "hero"
      ? "text-2xl md:text-[1.75rem] leading-tight font-bold w-semi"
      : variant === "full"
        ? "text-xl leading-snug font-bold w-semi"
        : "text-base leading-snug font-semibold";
  const summary = placeSummary(tier);
  const delay: CSSProperties | undefined =
    variant === "hero" ? { animationDelay: `${300 + index * 380}ms` } : undefined;

  return (
    <li className={`relative min-w-0 pl-6 md:pl-0 md:pt-7 ${variant === "hero" ? "strand-stop" : ""}`} style={delay}>
      {/* on narrow screens the strand runs down the left, from this node to the next */}
      {index < ORDER.length - 1 && (
        <span aria-hidden className="absolute left-[5px] top-3 w-[2px] bg-fg md:hidden" style={{ bottom: `calc(-1 * ${rowGap} - 4px)` }} />
      )}
      {/* node: filled when the records name something at this step, hollow when they don't */}
      <span
        aria-hidden
        className="absolute left-0 top-1 md:top-0 h-3 w-3 rounded-full border-2 border-fg"
        style={{ background: known ? "var(--fg)" : "var(--paper)" }}
      />
      <div className="text-[13px] text-fg3">{TIER_TITLE[tier.key]}</div>
      {first ? (
        <div className={`${nameClass} break-words`}>
          {linkable(first.key) ? (
            <a className="plain" href={to.ingredient(first.key)}>
              {displayName(tier, first.text)}
            </a>
          ) : (
            displayName(tier, first.text)
          )}
          {more.length > 0 && (
            <span className="ml-1.5 text-sm font-normal text-fg3 w-narrow">
              and {more.length} more
            </span>
          )}
        </div>
      ) : (
        <div className={`${variant === "compact" ? "text-sm" : "text-base"} text-fg3 leading-snug`}>
          {GAP_TEXT[tier.key]}
        </div>
      )}
      {tier.firmCount > 0 && (
        <div className={variant === "compact" ? "mt-1.5" : "mt-2.5"}>
          <CountryBar places={tier.places} height={variant === "hero" ? 12 : variant === "full" ? 10 : 8} labels={variant === "compact" ? 2 : 3} />
        </div>
      )}
      {summary && variant !== "compact" && <div className="mt-1 text-[13px] text-fg3">{summary}</div>}
      {first && tier.firmCount === 0 && variant !== "compact" && (
        <div className="mt-1 text-[13px] text-fg3">No country on record for this step</div>
      )}
    </li>
  );
}

/**
 * The dependency chain of one drug, left to right: what it is made from, the
 * active ingredient, the finished drug. Each step names the material and the
 * countries of the firms the records tie to it.
 */
export function ChainStrand({ inn, variant = "full" }: { inn: string; variant?: Variant }) {
  const t = tiersOf(inn);
  if (!t) {
    return <p className="text-sm text-fg3">FDA's product directory has no listing for this treatment, so its chain is unknown here.</p>;
  }
  const gap = variant === "compact" ? "1.25rem" : "2rem";
  const rowGap = variant === "compact" ? "0.9rem" : "1.5rem";
  return (
    <div className="relative" style={{ ["--gap" as string]: gap }}>
      {/* the strand: through the three nodes on wide screens, down the left on narrow ones */}
      <span
        aria-hidden
        className={`pointer-events-none absolute hidden h-[2px] origin-left bg-fg md:block ${variant === "hero" ? "strand-draw" : ""}`}
        style={{ left: 6, top: 5, width: "calc((100% + var(--gap)) * 2 / 3)" }}
      />
      <ol
        className="relative grid grid-cols-1 md:grid-cols-3"
        style={{ columnGap: "var(--gap)", rowGap }}
        aria-label="Dependency chain: made from, active ingredient, finished drug"
      >
        {ORDER.map((k, i) => (
          <Station key={k} tier={t[k]} variant={variant} index={i} rowGap={rowGap} />
        ))}
      </ol>
    </div>
  );
}
