import { expect, test, vi } from "vitest";
import { isUnverifiable } from "./cache";
import { countMarketedGenerics, firstAndaApprovalDate, inShortage } from "./openFda";

const ok = (results: unknown[]) =>
  new Response(JSON.stringify({ results }), { status: 200 });
const notFound = () =>
  new Response(JSON.stringify({ error: { code: "NOT_FOUND", message: "No matches found!" } }), {
    status: 404,
  });
const asFetch = (fn: () => Promise<Response>) => fn as unknown as typeof fetch;

test("counts only marketed ANDAs (not discontinued, not brand NDAs)", async () => {
  const results = [
    { application_number: "ANDA075001", products: [{ marketing_status: "Prescription" }] },
    { application_number: "ANDA075002", products: [{ marketing_status: "Prescription" }] },
    { application_number: "ANDA075003", products: [{ marketing_status: "Discontinued" }] },
    { application_number: "NDA021000", products: [{ marketing_status: "Prescription" }] },
    { application_number: "ANDA075004", products: [{ marketing_status: "Over-the-counter" }] },
  ];
  const r = await countMarketedGenerics("epinephrine", asFetch(async () => ok(results)));
  expect(isUnverifiable(r)).toBe(false);
  if (!isUnverifiable(r)) expect(r.n).toBe(3); // 075001, 075002, 075004
});

test("openFDA 404 NOT_FOUND → n=0 (valid empty, not unverifiable)", async () => {
  const r = await countMarketedGenerics("madeupdrug", asFetch(async () => notFound()));
  expect(isUnverifiable(r)).toBe(false);
  if (!isUnverifiable(r)) expect(r.n).toBe(0);
});

test("network failure → UNVERIFIABLE (flag, not guess)", async () => {
  const r = await countMarketedGenerics(
    "x",
    asFetch(async () => {
      throw new Error("down");
    }),
  );
  expect(isUnverifiable(r)).toBe(true);
});

test("inShortage extracts earliest start date + FDA note", async () => {
  const r = await inShortage(
    "epinephrine",
    asFetch(async () =>
      ok([
        { status: "Current", initial_posting_date: "06/01/2020", availability: "Available", related_info: "Check wholesalers" },
        { status: "Current", initial_posting_date: "10/14/2016" },
        { status: "Resolved", initial_posting_date: "01/01/2010" },
      ]),
    ),
  );
  if (isUnverifiable(r)) throw new Error("should be verifiable");
  expect(r.shortage).toBe(true);
  expect(r.since).toBe("2016-10-14"); // earliest CURRENT, not the resolved 2010
  expect(r.note).toMatch(/Available/);
});

test("firstAndaApprovalDate: earliest ORIG/AP ANDA date across applications (YYYYMMDD → ISO)", async () => {
  const results = [
    {
      application_number: "ANDA075972",
      submissions: [
        { submission_type: "ORIG", submission_status: "AP", submission_status_date: "20020124" },
        { submission_type: "SUPPL", submission_status: "AP", submission_status_date: "19990101" }, // ignored: not ORIG
      ],
    },
    {
      application_number: "ANDA076164",
      submissions: [
        { submission_type: "ORIG", submission_status: "TA", submission_status_date: "20010101" }, // ignored: tentative
        { submission_type: "ORIG", submission_status: "AP", submission_status_date: "20030701" },
      ],
    },
    {
      // brand NDA must be ignored even if it sneaks into results
      application_number: "NDA020357",
      submissions: [{ submission_type: "ORIG", submission_status: "AP", submission_status_date: "19950101" }],
    },
  ];
  const r = await firstAndaApprovalDate("metformin hydrochloride", asFetch(async () => ok(results)));
  if (isUnverifiable(r)) throw new Error("should be verifiable");
  expect(r.date).toBe("2002-01-24"); // earliest ORIG/AP ANDA, not the SUPPL/TA/NDA dates
  expect(r.application).toBe("ANDA075972");
});

test("firstAndaApprovalDate: no approved ANDA on record → date:null (leave unset, never invent)", async () => {
  const r = await firstAndaApprovalDate("madeupdrug", asFetch(async () => notFound()));
  if (isUnverifiable(r)) throw new Error("should be verifiable (empty is a valid answer)");
  expect(r.date).toBeNull();
});

test("firstAndaApprovalDate: network failure → UNVERIFIABLE (flag, not guess)", async () => {
  const r = await firstAndaApprovalDate(
    "x",
    asFetch(async () => {
      throw new Error("down");
    }),
  );
  expect(isUnverifiable(r)).toBe(true);
});

test("inShortage: Current → true, Resolved → false", async () => {
  const a = await inShortage("epinephrine", asFetch(async () => ok([{ status: "Current" }])));
  const b = await inShortage("epinephrine", asFetch(async () => ok([{ status: "Resolved" }])));
  if (!isUnverifiable(a)) expect(a.shortage).toBe(true);
  else throw new Error("a should be verifiable");
  if (!isUnverifiable(b)) expect(b.shortage).toBe(false);
  else throw new Error("b should be verifiable");
});
