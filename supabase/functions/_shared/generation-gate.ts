// Server-side switches for evergreen AI generation. Both are off unless the
// function environment sets them to the exact string "true"; a missing, empty
// or misspelt value keeps generation off (fail closed). The frontend cannot
// override either one.
export const GENERATION_FLAG = "EVERGREEN_GENERATION_ENABLED";

type Env = (name: string) => string | undefined;
const denoEnv: Env = (name) => Deno.env.get(name);

/** True only when the operator has switched evergreen generation on. */
export function generationEnabled(env: Env = denoEnv): boolean {
  return env(GENERATION_FLAG) === "true";
}

/**
 * Publication state for every page an evergreen generator writes. There is no
 * approved publishing gate for generated evergreen pages, so they are always
 * stored as drafts, whatever the column default is; an editor publishes them.
 * A regenerated page (allow_update) also returns to draft until reviewed.
 */
export const GENERATED_PAGE_PUBLISHED = false as const;

export const GENERATION_DISABLED_BODY = {
  ok: false,
  generation_disabled: true,
  generated: 0,
  error: `AI generation is switched off on the server (${GENERATION_FLAG} is not "true"). Dry run is still available.`,
} as const;
