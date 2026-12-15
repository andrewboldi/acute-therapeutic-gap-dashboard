import { type ReactNode, useState } from "react";
import { markParts } from "../lib/materials";

export function PageHeader({
  crumbs,
  title,
  children,
}: {
  crumbs?: { label: string; href: string }[];
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="pt-8 pb-6 md:pt-12">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2 text-sm text-fg3">
          {crumbs.map((c, i) => (
            <span key={c.href}>
              {i > 0 && <span className="mx-1.5 text-rule-strong">/</span>}
              <a className="plain" href={c.href}>
                {c.label}
              </a>
            </span>
          ))}
        </nav>
      )}
      <h1 className="text-4xl md:text-5xl font-extrabold leading-[1.05] tracking-[-0.01em] w-expanded break-words">{title}</h1>
      {children && <div className="mt-4 max-w-prose text-lg text-fg2">{children}</div>}
    </header>
  );
}

export function Section({
  title,
  id,
  aside,
  children,
}: {
  title: ReactNode;
  id?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="border-t border-rule py-8 scroll-mt-20">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-2xl font-bold w-semi">{title}</h2>
        {aside && <div className="text-sm text-fg3">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

/** Verbatim text from a source: serif, with where it came from underneath. */
/** A verbatim quote with its source. `marks` are names to pick out where the quote mentions them. */
export function Quote({ text, source, url, marks }: { text: string; source: string; url?: string | null; marks?: string[] }) {
  return (
    <figure className="border-l-2 border-rule-strong pl-4">
      <blockquote className="quote text-fg">
        {marks?.length
          ? markParts(text, marks).map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : part))
          : text}
      </blockquote>
      <figcaption className="mt-1 text-[13px] text-fg3">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer">
            {source}
          </a>
        ) : (
          source
        )}
      </figcaption>
    </figure>
  );
}

export function Gap({ children }: { children: ReactNode }) {
  return <p className="text-fg3">{children}</p>;
}

export function Stat({ value, label }: { value: ReactNode; label: ReactNode }) {
  return (
    <div>
      <div className="text-2xl font-bold w-semi num leading-tight">{value}</div>
      <div className="text-sm text-fg3">{label}</div>
    </div>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "amber" | "good" | "bad" }) {
  const color =
    tone === "amber" ? "var(--amber)" : tone === "good" ? "var(--gap-low)" : tone === "bad" ? "var(--gap-high)" : "var(--fg2)";
  return (
    <span
      className="inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap"
      style={{ color, borderColor: `color-mix(in oklab, ${color}, transparent 60%)` }}
    >
      {children}
    </span>
  );
}

export function StructureImage({ src, alt, size = 160 }: { src: string; alt: string; size?: number }) {
  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={Math.round((size * 200) / 280)}
      loading="lazy"
      className="rounded border border-rule bg-white"
    />
  );
}

/** A filter box for long lists. */
export function FilterInput({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <label className="block max-w-md">
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded border border-rule-strong bg-surface px-3 py-2 text-base placeholder:text-fg3 focus:border-cobalt focus:outline-none"
        style={{ borderColor: "var(--rule-strong)" }}
      />
    </label>
  );
}

/** A long list shows its first `limit` items until the reader asks for all. Children render each <li>. */
export function Clamped<T>({
  items,
  limit,
  className,
  children,
}: {
  items: T[];
  limit: number;
  className: string;
  children: (item: T) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, limit);
  return (
    <>
      <ul className={className}>{shown.map(children)}</ul>
      {shown.length < items.length && (
        <button type="button" onClick={() => setAll(true)} className="mt-3 text-cobalt hover:underline">
          Show all {items.length}
        </button>
      )}
    </>
  );
}
