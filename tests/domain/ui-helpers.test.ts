import { describe, expect, it } from "vitest";
import {
  localDateKeyToIso,
  parseLocalDateKey,
  toLocalDateKey,
  yesterdayLocalDateKey,
} from "@/utils/localDate";
import {
  buildNormalizedUnitString,
  extractPackUnitLabel,
  formatCatalogUnitDisplay,
  hasLeadingPackCount,
  stripLeadingPackCount,
} from "@/utils/catalogUnits";

describe("localDate helpers", () => {
  it("formats local calendar dates without shifting to UTC date", () => {
    const localMorning = new Date(2026, 11, 3, 4, 54, 0, 0);
    expect(toLocalDateKey(localMorning)).toBe("2026-12-03");
    expect(yesterdayLocalDateKey(localMorning)).toBe("2026-12-02");
  });

  it("parses YYYY-MM-DD at local midday so ISO conversion stays inside the same local day", () => {
    const parsed = parseLocalDateKey("2026-12-03");
    expect(parsed).not.toBeNull();
    expect(parsed!.getFullYear()).toBe(2026);
    expect(parsed!.getMonth()).toBe(11);
    expect(parsed!.getDate()).toBe(3);

    const iso = localDateKeyToIso("2026-12-03", new Date(2026, 11, 5, 10, 0, 0));
    expect(iso).not.toBeNull();
    expect(toLocalDateKey(iso!)).toBe("2026-12-03");
  });

  it("rejects invalid calendar dates like February 30", () => {
    expect(parseLocalDateKey("2026-02-30")).toBeNull();
    expect(localDateKeyToIso("not-a-date")).toBeNull();
  });
});

describe("catalogUnits helpers", () => {
  it("cleans accidental leading pack counts from non-metric unit names", () => {
    expect(hasLeadingPackCount("15 Renceng")).toBe(true);
    expect(hasLeadingPackCount("1 pak")).toBe(true);
    expect(hasLeadingPackCount("500 gr")).toBe(false);
    expect(hasLeadingPackCount("Dus (24 pcs)")).toBe(false);

    expect(stripLeadingPackCount("15 Renceng")).toBe("Renceng");
    expect(stripLeadingPackCount("2 paks")).toBe("paks");
    expect(stripLeadingPackCount("500 gr")).toBe("500 gr");
  });

  it("extracts clean unit suffix and formats display strings", () => {
    expect(extractPackUnitLabel("Dus (24 pcs)")).toBe("Dus");
    expect(extractPackUnitLabel("15 Renceng")).toBe("Renceng");
    expect(extractPackUnitLabel("1 pak")).toBe("pak");
    expect(extractPackUnitLabel("Kg")).toBe("Kg");

    expect(formatCatalogUnitDisplay("15 Renceng", 10)).toBe("Renceng (10 pcs)");
    expect(formatCatalogUnitDisplay("Dus (24 pcs)", 24)).toBe("Dus (24 pcs)");
    expect(formatCatalogUnitDisplay("Pcs", 1)).toBe("Pcs");
  });

  it("normalizes custom packaging strings cleanly on save", () => {
    expect(buildNormalizedUnitString("15 Renceng", 10)).toBe("Renceng (10 pcs)");
    expect(buildNormalizedUnitString("Dus (24 pcs)", 12)).toBe("Dus (12 pcs)");
    expect(buildNormalizedUnitString("", 1)).toBe("Pcs");
  });
});
