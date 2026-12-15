import { useEffect, useState } from "react";

// Hash routes: GitHub Pages serves one index.html, so every page lives after "#/".
export type Route =
  | { page: "home" }
  | { page: "conditions" }
  | { page: "condition"; id: string; stratum: number }
  | { page: "drugs" }
  | { page: "drug"; inn: string }
  | { page: "ingredients" }
  | { page: "ingredient"; key: string }
  | { page: "countries" }
  | { page: "country"; iso: string }
  | { page: "gaps"; tab: "landscape" | "simulator" }
  | { page: "about" }
  | { page: "notfound"; path: string };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, "");
  const [p0 = "", p1, p2] = path.split("/").map((s) => decodeURIComponent(s));
  switch (p0) {
    case "":
      return { page: "home" };
    case "conditions":
      return { page: "conditions" };
    case "condition":
      return p1 ? { page: "condition", id: p1, stratum: Math.max(0, Number(p2) || 0) } : { page: "conditions" };
    case "drugs":
      return { page: "drugs" };
    case "drug":
      return p1 ? { page: "drug", inn: p1 } : { page: "drugs" };
    case "ingredients":
      return { page: "ingredients" };
    case "ingredient":
      return p1 ? { page: "ingredient", key: p1 } : { page: "ingredients" };
    case "countries":
      return { page: "countries" };
    case "country":
      return p1 ? { page: "country", iso: p1.toUpperCase() } : { page: "countries" };
    case "gaps":
      return { page: "gaps", tab: p1 === "simulator" ? "simulator" : "landscape" };
    case "about":
      return { page: "about" };
    default:
      return { page: "notfound", path };
  }
}

const enc = encodeURIComponent;

export function href(r: Route): string {
  switch (r.page) {
    case "home":
      return "#/";
    case "condition":
      return `#/condition/${enc(r.id)}${r.stratum ? `/${r.stratum}` : ""}`;
    case "drug":
      return `#/drug/${enc(r.inn)}`;
    case "ingredient":
      return `#/ingredient/${enc(r.key)}`;
    case "country":
      return `#/country/${enc(r.iso)}`;
    case "gaps":
      return r.tab === "simulator" ? "#/gaps/simulator" : "#/gaps";
    case "notfound":
      return `#/${r.path}`;
    default:
      return `#/${r.page}`;
  }
}

export const to = {
  condition: (id: string, stratum = 0) => href({ page: "condition", id, stratum }),
  drug: (inn: string) => href({ page: "drug", inn }),
  ingredient: (key: string) => href({ page: "ingredient", key }),
  country: (iso: string) => href({ page: "country", iso }),
};

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function sameSection(a: Route, page: Route["page"]): boolean {
  const parent: Partial<Record<Route["page"], Route["page"]>> = {
    condition: "conditions",
    drug: "drugs",
    ingredient: "ingredients",
    country: "countries",
  };
  return a.page === page || parent[a.page] === page;
}

/** Set the tab title for a page. */
export function useTitle(title: string | null) {
  useEffect(() => {
    document.title = title ? `${title}: Upstream` : "Upstream: where medicines come from";
  }, [title]);
}
