import { describe, expect, it } from "vitest";
import {
  mergeMyCompetitions,
  partitionByOngoing,
  recentPastCompetitions,
  type RawCompetition,
} from "./competitions.js";

const comp = (id: string, start: string, end = start): RawCompetition => ({
  id,
  name: `Comp ${id}`,
  start_date: start,
  end_date: end,
});

const pastComp = (id: string, start: string, end = start) => ({
  id,
  name: `Comp ${id}`,
  startDate: start,
  endDate: end,
  ongoing: false,
  announced: true,
});

describe("mergeMyCompetitions", () => {
  it("lists ongoing competitions before upcoming, each sorted by start date", () => {
    const result = mergeMyCompetitions(
      [comp("Live2", "2026-06-13"), comp("Live1", "2026-06-12")],
      [comp("Soon2", "2026-08-01"), comp("Soon1", "2026-07-01")],
    );
    expect(result.map((c) => c.id)).toEqual(["Live1", "Live2", "Soon1", "Soon2"]);
    expect(result.map((c) => c.ongoing)).toEqual([true, true, false, false]);
  });

  it("dedupes a competition present in both lists, keeping it as ongoing", () => {
    const result = mergeMyCompetitions([comp("WC2026", "2026-06-13")], [comp("WC2026", "2026-06-13")]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: "WC2026", ongoing: true });
  });

  it("marks only comps WCA reports as not visible as unannounced", () => {
    const result = mergeMyCompetitions(
      [],
      [
        { ...comp("Draft", "2026-07-01"), "visible?": false },
        { ...comp("Public", "2026-07-02"), "visible?": true },
        comp("NoFlag", "2026-07-03"),
      ],
    );
    expect(result.map((c) => [c.id, c.announced])).toEqual([
      ["Draft", false],
      ["Public", true],
      ["NoFlag", true],
    ]);
  });

  it("returns an empty list when there are no competitions", () => {
    expect(mergeMyCompetitions([], [])).toEqual([]);
  });

  it("appends recent past competitions after upcoming, marked not ongoing", () => {
    const result = mergeMyCompetitions(
      [comp("Live", "2026-06-13")],
      [comp("Soon", "2026-07-01")],
      [pastComp("Done", "2026-06-01", "2026-06-02")],
    );
    expect(result.map((c) => c.id)).toEqual(["Live", "Soon", "Done"]);
    expect(result.find((c) => c.id === "Done")).toMatchObject({ ongoing: false });
  });

  it("does not duplicate a comp that appears in both future and past lists", () => {
    const result = mergeMyCompetitions(
      [],
      [comp("WC2026", "2026-07-01")],
      [pastComp("WC2026", "2026-07-01")],
    );
    expect(result).toHaveLength(1);
  });
});

describe("recentPastCompetitions", () => {
  const today = "2026-06-18";

  it("keeps comps that ended within the window and drops older ones", () => {
    const past = [
      comp("Recent", "2026-06-01", "2026-06-02"), // 16 days ago
      comp("Old", "2026-01-01", "2026-01-02"), // far outside
    ];
    const result = recentPastCompetitions(past, today, 45);
    expect(result.map((c) => c.id)).toEqual(["Recent"]);
    expect(result[0]).toMatchObject({ ongoing: false });
  });

  it("sorts most-recently-ended first", () => {
    const past = [
      comp("Older", "2026-05-20", "2026-05-21"),
      comp("Newer", "2026-06-10", "2026-06-11"),
    ];
    expect(recentPastCompetitions(past, today, 45).map((c) => c.id)).toEqual(["Newer", "Older"]);
  });

  it("honours a custom window length", () => {
    const past = [comp("TwoWeeks", "2026-06-03", "2026-06-04")];
    expect(recentPastCompetitions(past, today, 7)).toEqual([]);
    expect(recentPastCompetitions(past, today, 30).map((c) => c.id)).toEqual(["TwoWeeks"]);
  });
});

describe("partitionByOngoing", () => {
  const today = "2026-06-13";

  it("treats a competition spanning today as ongoing", () => {
    const { ongoing, upcoming } = partitionByOngoing([comp("Live", "2026-06-12", "2026-06-14")], today);
    expect(ongoing.map((c) => c.id)).toEqual(["Live"]);
    expect(upcoming).toEqual([]);
  });

  it("treats a future competition as upcoming", () => {
    const { ongoing, upcoming } = partitionByOngoing([comp("Soon", "2026-07-01", "2026-07-02")], today);
    expect(upcoming.map((c) => c.id)).toEqual(["Soon"]);
    expect(ongoing).toEqual([]);
  });

  it("treats the first and last day of a competition as ongoing (inclusive bounds)", () => {
    const { ongoing } = partitionByOngoing(
      [comp("StartsToday", today, "2026-06-15"), comp("EndsToday", "2026-06-10", today)],
      today,
    );
    expect(ongoing.map((c) => c.id).sort()).toEqual(["EndsToday", "StartsToday"]);
  });
});
