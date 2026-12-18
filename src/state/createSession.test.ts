import { describe, expect, it } from "vitest";
import { MaskeraMasker } from "../engine/maskeraMasker.ts";
import type { Key, Masker, Span } from "../engine/index.ts";
import { createSession } from "./createSession.ts";

const key: Key = {
  entries: [{ placeholder: "[ORD_4]", value: "Havsvind", type: "ORD" }],
  wordList: ["Havsvind"],
  createdAt: "2026-10-10T08:00:00.000Z",
  app: "skrubba",
  version: 1,
};

/** The real engine without a model: numbering is what these tests are about. */
function rulesMasker(): Masker {
  return new MaskeraMasker({ init: () => Promise.resolve(), detect: () => Promise.resolve([] as Span[]) });
}

const placeholders = (masker: Masker, word: string) =>
  masker.maskRules(word, { wordList: [word], manual: [] }).map((e) => e.placeholder);

describe("starting over", () => {
  for (const [name, startOver] of [
    ["Ny text", (s) => s.newText()],
    ["a document", (s) => s.newText("En annan text")],
    ["Rensa allt", (s) => s.clearAll()],
  ] as Array<[string, (s: ReturnType<typeof createSession>) => void]>) {
    it(`resets numbering and key together: ${name}`, () => {
      const masker = rulesMasker();
      const session = createSession(masker);
      session.loadKey(key);
      expect(placeholders(masker, "Nordljus")).toEqual(["[ORD_5]"]);
      startOver(session);
      expect(session.getState().keyEntries).toEqual([]);
      expect(placeholders(masker, "Nordljus")).toEqual(["[ORD_1]"]);
    });
  }

  it("continues numbering and key together from a key file", () => {
    const masker = rulesMasker();
    const session = createSession(masker);
    session.loadKey(key);
    expect(session.getState().keyEntries).toEqual(key.entries);
    expect(placeholders(masker, "Havsvind")).toEqual(["[ORD_4]"]);
  });

  it("starts a new round even when the document has the same text", () => {
    const session = createSession(rulesMasker());
    session.newText("Anna");
    const { round } = session.getState();
    session.newText("Anna");
    expect(session.getState()).toMatchObject({ text: "Anna", entities: [], round: round + 1 });
  });

  it("tells listeners until they unsubscribe", () => {
    const session = createSession(rulesMasker());
    let calls = 0;
    const stop = session.subscribe(() => calls++);
    session.newText("Anna");
    expect(calls).toBeGreaterThan(0);
    const before = calls;
    stop();
    session.clearAll();
    expect(calls).toBe(before);
  });
});
