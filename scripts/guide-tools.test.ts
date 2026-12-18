import { expect, test } from "bun:test";
import { GUIDE_TOOLS, toolForGuide } from "../src/lib/tools/guideTools";
import { COMPOUND_INTEREST_SLUG, getLiveTool } from "../src/lib/tools/registry";

test("indeksfond-guiden peker til renters rente-kalkulatoren", () => {
  expect(toolForGuide("slik-investerer-du-i-indeksfond")?.slug).toBe(COMPOUND_INTEREST_SLUG);
});

test("renters rente-guiden peker til renters rente-kalkulatoren", () => {
  expect(toolForGuide("renters-rente")?.slug).toBe(COMPOUND_INTEREST_SLUG);
});

test("guider som ikke er oppført, får ingen kalkulator", () => {
  for (const slug of ["slik-lanserer-du-en-saas", "slik-bygger-du-en-ai-bedrift", "slik-starter-du-en-startup-i-norge", "slik-bruker-du-ai-til-markedsforing", "slik-validerer-du-en-forretningside", "toString", "", null, undefined]) {
    expect(toolForGuide(slug)).toBeNull();
  }
});

test("hver oppført guide peker til en kalkulator som er live", () => {
  for (const toolSlug of Object.values(GUIDE_TOOLS)) expect(getLiveTool(toolSlug)).toBeDefined();
});
