import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const appSource = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
const cssSource = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");

describe("TOKO MODE shared interaction contract", () => {
  it("gives every custom role=button surface Enter and Space activation", () => {
    const roleButtons = appSource.match(/role="button"/g) ?? [];
    const keyboardHandlers = appSource.match(/onKeyDown=\{handleRoleButtonKeyDown\}/g) ?? [];
    expect(roleButtons.length).toBeGreaterThan(0);
    expect(keyboardHandlers).toHaveLength(roleButtons.length);
  });

  it("exposes selected state for filter and segmented controls", () => {
    const selectedStates = appSource.match(/aria-pressed=\{/g) ?? [];
    expect(selectedStates.length).toBeGreaterThanOrEqual(16);
  });

  it("keeps the shared visual consistency rules in the final CSS layer", () => {
    expect(cssSource).toContain("--control-touch-min: 44px");
    expect(cssSource).toContain(".floating-dock");
    expect(cssSource).toContain("backdrop-filter: none !important");
  });
});
