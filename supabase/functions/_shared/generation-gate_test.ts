import { assertEquals, assert } from "jsr:@std/assert@1";
import { generationEnabled, GENERATED_PAGE_PUBLISHED, GENERATION_FLAG } from "./generation-gate.ts";

Deno.test("generation is off unless the flag is exactly \"true\"", () => {
  for (const v of [undefined, "", "false", "1", "TRUE", "True", " true", "yes"]) {
    assertEquals(generationEnabled(() => v), false, `value ${JSON.stringify(v)}`);
  }
  assertEquals(generationEnabled((n) => (n === GENERATION_FLAG ? "true" : undefined)), true);
});

Deno.test("generated pages are always written as drafts", () => {
  assertEquals(GENERATED_PAGE_PUBLISHED, false);
});

const read = (p: string) => Deno.readTextFileSync(new URL(p, import.meta.url));
const GENERATORS: [string, string][] = [
  ["../generate-knowledge-pages/index.ts", "knowledge_pages"],
  ["../generate-guides/index.ts", "guides"],
  ["../generate-comparisons/index.ts", "comparison_pages"],
];

Deno.test("each generator refuses a real run before the guard, any write or any AI call", () => {
  for (const [file] of GENERATORS) {
    const src = read(file);
    const gate = src.indexOf("if (!dryRun && !generationOn)");
    assert(gate > 0, `${file}: server-side gate missing`);
    for (const later of ["await evergreenGuard(", "await logGuard(", "await aiJson<", ".upsert("]) {
      const at = src.indexOf(later);
      assert(at > gate, `${file}: ${later} must come after the gate`);
    }
    // With generation off, the dry run uses the deterministic layers only.
    assert(src.includes("noAI: !generationOn"), `${file}: dry run must not call the AI gateway while generation is off`);
  }
});

Deno.test("each generator writes published: false explicitly", () => {
  for (const [file, table] of GENERATORS) {
    const src = read(file);
    const start = src.indexOf(`.from("${table}").upsert({`);
    assert(start > 0, `${file}: upsert not found`);
    const block = src.slice(start, src.indexOf("onConflict", start));
    assert(block.includes("published: GENERATED_PAGE_PUBLISHED"), `${file}: upsert must set published explicitly`);
    assert(!/published:\s*true/.test(src), `${file}: must never write published: true`);
  }
});

Deno.test("the orchestrator refuses execution before taking the run lock or claiming anything", () => {
  const src = read("../orchestrate-content/index.ts");
  const gate = src.indexOf("if (!generationEnabled())");
  assert(gate > 0);
  assert(gate > src.indexOf("if (dryRun) {"), "dry run is answered first and stays available");
  assert(gate < src.indexOf("await startRun("), "gate precedes the run lock");
  assert(gate < src.indexOf("dryRun: false"), "gate precedes dispatch");
});
