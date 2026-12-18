import { expect, test } from "bun:test";
import { findRelevantTool, scoreTools, type ToolMatchArticle } from "../src/lib/tools/contextualTool";
import { COMPOUND_INTEREST_SLUG, SALARY_SLUG, SAVINGS_GOAL_SLUG, TOOLS } from "../src/lib/tools/registry";

const slugOf = (a: ToolMatchArticle | null | undefined) => findRelevantTool(a)?.slug ?? null;

test("sterke treff: renters rente, sparemål og timelønn gir hver sin kalkulator", () => {
  expect(slugOf({ title: "Slik virker renters rente på fondssparing", content: "Med renters rente vokser beløpet." })).toBe(COMPOUND_INTEREST_SLUG);
  expect(slugOf({ title: "Slik når du sparemålet raskere", meta_description: "Sett et sparemål og fast månedlig sparing." })).toBe(SAVINGS_GOAL_SLUG);
  expect(slugOf({ title: "Hva tilsvarer årslønnen i timelønn?", content: "Overtid og feriepenger kommer i tillegg." })).toBe(SALARY_SLUG);
});

test("brede enkeltord utløser ingen kalkulator", () => {
  for (const word of ["Rente", "Styringsrente", "BNI", "Inflasjon", "Sysselsetting", "Formue", "Finans", "Økonomi"]) {
    const article = { title: `${word}: dette betyr tallene`, meta_description: `${word} i Norge.`, tags: [word], topics: [{ name: word }], content: `${word} ${word} ${word}` };
    expect(slugOf(article)).toBeNull();
  }
});

test("rentebeslutning fra sentralbanken gir ingen renters rente-kalkulator", () => {
  expect(slugOf({
    title: "Styringsrenten holdes uendret på 4,5 prosent",
    meta_description: "Norges Bank holder renten i ro. Inflasjonen er fortsatt over målet.",
    tags: ["Norges Bank", "Rente", "Inflasjon"],
    content: "Komiteen viser til prisveksten, lønnsveksten og kronekursen. Rentene på boliglån ventes å ligge stille.",
  })).toBeNull();
});

test("inflasjonssak gir ingen lønnskalkulator", () => {
  expect(slugOf({ title: "Inflasjonen falt til 3,1 prosent", content: "Reallønnen øker når lønnsveksten er høyere enn prisveksten." })).toBeNull();
});

test("omtale bare i brødteksten er ikke nok", () => {
  expect(slugOf({ title: "Nvidia la frem kvartalstall", content: "Ansatte jobber overtid. Timelønn, årslønn og feriepenger ble nevnt i en bisetning." })).toBeNull();
});

test("ett svakt treff i tittelen uten støtte er tvetydig og gir null", () => {
  expect(slugOf({ title: "Overtid i Premier League-oppgjøret" })).toBeNull();
});

test("urelaterte teknologi-, krypto- og sikkerhetssaker forblir uten kalkulator", () => {
  expect(slugOf({ title: "OpenAI lanserer ny språkmodell", tags: ["AI"], content: "Modellen er raskere og billigere i drift." })).toBeNull();
  expect(slugOf({ title: "Bitcoin passerte 100 000 dollar", tags: ["Krypto"], content: "Kursen steg etter nye ETF-innskudd." })).toBeNull();
  expect(slugOf({ title: "Løsepengevirus rammet norsk kommune", tags: ["Cybersikkerhet"], content: "Angrepet slo ut flere systemer." })).toBeNull();
});

test("delord gir ikke treff: «absurd» er ikke BSU og «overtidig» er ikke overtid", () => {
  const scores = scoreTools({ title: "Et absurd og overtidig forslag om årslønnsvekst og sparemålsetting" });
  expect(Object.values(scores).every((s) => s === 0)).toBe(true);
});

test("like sterke treff for to kalkulatorer gir null", () => {
  expect(slugOf({ title: "Sparemål og timelønn: to ting å sjekke i januar", content: "Sparemål. Timelønn." })).toBeNull();
});

test("det klart sterkeste treffet vinner når flere kalkulatorer nevnes", () => {
  expect(slugOf({
    title: "Slik regner du timelønn og overtid",
    meta_description: "Regn om månedslønn til timelønn.",
    content: "Noen bruker overtidsbetalingen til å nå et sparemål.",
  })).toBe(SALARY_SLUG);
});

test("norske varianter: bindestrek, bestemt form, store bokstaver og linjeskift", () => {
  expect(slugOf({ title: "RENTERS-RENTE: derfor lønner tidlig sparing seg", content: "Rentesrenteeffekten er størst sent.\nRentesrenten virker over tid." })).toBe(COMPOUND_INTEREST_SLUG);
  expect(slugOf({ title: "Bufferkontoen bør dekke tre måneder", tags: ["Buffersparing"] })).toBe(SAVINGS_GOAL_SLUG);
  expect(slugOf({ title: "Feriepengene kommer i juni", meta_description: "Slik beregnes feriepenger av fjorårets månedslønn." })).toBe(SALARY_SLUG);
});

test("samme uttrykk gjentatt i flere felt er bare ett signal", () => {
  expect(slugOf({ title: "Krypto åpnes for pensjonssparing", meta_description: "Pensjonssparing i USA.", tags: ["pensjonssparing"], content: "Pensjonssparing." })).toBeNull();
});

test("selskapers «langsiktige investering» er ikke privat sparing", () => {
  expect(slugOf({ title: "Spillselskaper kjøper Bitcoin", meta_description: "Analytikere ser på dette som en langsiktig investering.", content: "En langsiktig investering med forventet kursvekst." })).toBeNull();
});

test("emner og stikkord teller som støtte", () => {
  expect(slugOf({ title: "Flere unge sparer i fond", topics: [{ name: "Fondssparing" }], tags: null })).toBe(COMPOUND_INTEREST_SLUG);
});

test("manglende metadata gir null uten å kaste", () => {
  expect(slugOf(null)).toBeNull();
  expect(slugOf(undefined)).toBeNull();
  expect(slugOf({})).toBeNull();
  expect(slugOf({ title: null, meta_description: null, tags: [null], topics: [{ name: null }], content: null })).toBeNull();
});

test("samme artikkel gir samme svar hver gang, og alltid høyst én kalkulator fra registeret", () => {
  const article = { title: "Sparerate og sparemål for husholdningene", tags: ["Sparing"], content: "Husholdningenes sparing økte." };
  const first = findRelevantTool(article);
  for (let i = 0; i < 5; i += 1) expect(findRelevantTool(article)).toBe(first);
  expect(first?.status).toBe("live");
  expect(TOOLS.filter((t) => t.status === "live" && t.slug === first?.slug)).toHaveLength(1);
});
