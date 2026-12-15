import { useMemo, useState } from "react";
import type { TCR } from "@acute/shared";
import { PageHeader } from "../components/ui";
import { tcrsByDisease } from "../lib/chain";
import { dashboard } from "../lib/data";
import { plural } from "../lib/names";
import { to, useTitle } from "../lib/router";
import { filterLifestyle, lifestyleCount } from "../lib/selectors";
import { FormularySimulator } from "../views/FormularySimulator";
import { GapLandscape } from "../views/GapLandscape";

export function Gaps({ tab }: { tab: "landscape" | "simulator" }) {
  useTitle("Treatment gaps");
  const [lifestyle, setLifestyle] = useState(false);
  const dash = useMemo(() => filterLifestyle(dashboard, lifestyle), [lifestyle]);
  const lifestyleN = lifestyleCount(dashboard);

  const open = (t: TCR) => {
    const i = (tcrsByDisease(dashboard).get(t.disease_id) ?? []).indexOf(t);
    window.location.hash = to.condition(t.disease_id, Math.max(0, i));
  };

  const Tab = ({ id, href, children }: { id: typeof tab; href: string; children: string }) => (
    <a
      href={href}
      aria-current={tab === id ? "page" : undefined}
      className={`plain rounded border px-3 py-1.5 text-[15px] ${tab === id ? "border-fg bg-fg font-semibold" : "border-rule-strong bg-surface text-fg2"}`}
      style={tab === id ? { color: "var(--paper)" } : undefined}
    >
      {children}
    </a>
  );

  return (
    <>
      <PageHeader title="Treatment gaps">
        <p>
          Where the best treatment is still under patent, how much of its benefit you keep with generics alone. Each
          comparison is built from cited trials and guidelines.
        </p>
      </PageHeader>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <nav className="flex gap-2" aria-label="Views">
          <Tab id="landscape" href="#/gaps">
            Gap by condition
          </Tab>
          <Tab id="simulator" href="#/gaps/simulator">
            Generics-only formulary
          </Tab>
        </nav>
        {lifestyleN > 0 && (
          <label className="flex items-center gap-2 text-sm text-fg2">
            <input type="checkbox" checked={lifestyle} onChange={(e) => setLifestyle(e.target.checked)} />
            Include {plural(lifestyleN, "condition")} mainly managed by diet and lifestyle
          </label>
        )}
      </div>
      <div className="-mx-4">
        {tab === "landscape" ? <GapLandscape dashboard={dash} onSelect={open} /> : <FormularySimulator dashboard={dash} />}
      </div>
    </>
  );
}
