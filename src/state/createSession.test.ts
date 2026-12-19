import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Entity, Key, Masker, MaskInput, Span } from "../engine/index.ts";
import { MaskeraMasker } from "../engine/maskeraMasker.ts";
import { createSession } from "./createSession.ts";

const key: Key = {
  entries: [{ placeholder: "[ORD_4]", value: "Havsvind", type: "ORD" }],
  wordList: ["Havsvind"],
  createdAt: "2026-10-10T08:00:00.000Z",
  app: "skrubba",
  version: 1,
};

/** The real engine without a model: numbering is what these tests are about. */
function rulesMasker(init = () => Promise.resolve()): Masker {
  return new MaskeraMasker({ init, detect: () => Promise.resolve([] as Span[]) });
}

const entity = (value: string, source: Entity["source"]): Entity => ({
  id: value,
  value,
  type: "NAMN",
  placeholder: `[NAMN_${value}]`,
  occurrences: [],
  active: true,
  source,
});

/**
 * An engine whose model run the test ends by hand. Like the real one it has one
 * run at a time: a new text, a reset or a key stops it with an AbortError.
 */
function handMasker() {
  let run: { text: string; calls: Array<{ input: MaskInput; resolve(e: Entity[]): void; reject(e: unknown): void; progress?(d: number, t: number): void }> } | null = null;
  const stopped: Array<() => void> = [];
  const read: string[] = [];
  const stop = () => {
    const calls = run?.calls ?? [];
    run = null;
    // The real engine notices only when the part being read is done.
    stopped.push(() => calls.forEach((c) => c.reject(new DOMException("stopped", "AbortError"))));
  };
  const words = (input: MaskInput) => [...input.manual, ...input.wordList].map((w) => entity(w, "wordlist"));
  const masker: Masker = {
    init: () => Promise.resolve(),
    maskRules: (text, input) => (text ? [entity("regel", "rule"), ...words(input)] : []),
    mask(text, input, opts) {
      if (run?.text !== text) {
        stop();
        run = { text, calls: [] };
        read.push(text);
      }
      opts?.onProgress?.(0, 100);
      return new Promise((resolve, reject) => run!.calls.push({ input, resolve, reject, progress: opts?.onProgress }));
    },
    applyMask(_text, entities) {
      const entries = entities.filter((e) => e.active).map(({ placeholder, value, type }) => ({ placeholder, value, type }));
      return { masked: entries.map((e) => e.placeholder).join(" "), key: { ...key, entries } };
    },
    loadKey: stop,
    reset: stop,
    restore: (text) => ({ text, restored: [], suggestions: [], unknown: [] }),
  };
  const end = (how: (c: NonNullable<typeof run>["calls"][number]) => void) => {
    const calls = run!.calls;
    run = null;
    calls.forEach(how);
    return vi.advanceTimersByTimeAsync(0);
  };
  return {
    masker,
    /** Texts the model was started on. */
    read,
    progress: (done: number) => run!.calls.forEach((c) => c.progress?.(done, 100)),
    finish: () => end((c) => c.resolve([entity("modell", "model"), ...words(c.input)])),
    fail: () => end((c) => c.reject(new Error("model failed"))),
    /** Let the stopped runs reject. */
    settleStopped: () => {
      stopped.splice(0).forEach((f) => f());
      return vi.advanceTimersByTimeAsync(0);
    },
  };
}

async function readySession() {
  const hand = handMasker();
  const session = createSession(hand.masker);
  await session.loadModel(Promise.resolve({ browserCache: true }));
  await vi.advanceTimersByTimeAsync(300);
  const found = () => session.getState().entities.map((e) => e.value);
  return { ...hand, session, found };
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

describe("detection", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("waits for 300 ms of quiet, then shows the rules' finds, then the model's", async () => {
    const { session, read, found, finish } = await readySession();
    session.setText("An");
    await vi.advanceTimersByTimeAsync(299);
    session.setText("Anna");
    await vi.advanceTimersByTimeAsync(299);
    expect(found()).toEqual([]);
    // Detection at 300 ms, the rules' finds one task later.
    await vi.advanceTimersByTimeAsync(2);
    expect(found()).toEqual(["regel"]);
    await finish();
    expect(found()).toEqual(["modell"]);
    expect(read).toEqual(["Anna"]);
  });

  it("reads a paste at once", async () => {
    const { session, found } = await readySession();
    session.setText("Anna", true);
    await vi.advanceTimersByTimeAsync(1);
    expect(found()).toEqual(["regel"]);
  });

  it("looks again when Egna ord or a marked word changes", async () => {
    const { session, found, finish } = await readySession();
    session.setText("Anna", true);
    await vi.advanceTimersByTimeAsync(0);
    await finish();
    session.setWordList("Havsvind");
    session.addManual("Nordljus");
    await vi.advanceTimersByTimeAsync(301);
    expect(found()).toEqual(["regel", "Nordljus", "Havsvind"]);
    await finish();
    expect(found()).toEqual(["modell", "Nordljus", "Havsvind"]);
  });

  it("keeps the model's finds in the list while it looks again at a text already read", async () => {
    const name: Span = { start: 0, end: 15, type: "NAMN", source: "model" };
    const session = createSession(new MaskeraMasker({ init: () => Promise.resolve(), detect: () => Promise.resolve([name]) }));
    await session.loadModel(Promise.resolve({ browserCache: true }));
    session.setText("Johan Lindqvist ringde om Nordljus.");
    await session.scrub(); // before the 300 ms are over, so detection is still to come
    const lists: string[][] = [];
    session.subscribe(() => lists.push(session.getState().entities.map((e) => e.value)));
    await vi.advanceTimersByTimeAsync(310);
    session.setWordList("Nordljus");
    await vi.advanceTimersByTimeAsync(310);
    expect(lists.at(-1)).toEqual(["Johan Lindqvist", "Nordljus"]);
    expect(lists.filter((l) => !l.includes("Johan Lindqvist"))).toEqual([]);
  });

  it("reads a document again even when its text is the one already there", async () => {
    const { session, read, found, finish } = await readySession();
    session.setText("Anna", true);
    await vi.advanceTimersByTimeAsync(0);
    await finish();
    session.newText("Anna");
    expect(found()).toEqual([]);
    await vi.advanceTimersByTimeAsync(0);
    await finish();
    expect(found()).toEqual(["modell"]);
    expect(read).toEqual(["Anna", "Anna"]);
  });

  it("drops what the model found in a text that has since changed", async () => {
    const { session, found, finish } = await readySession();
    session.setText("Anna", true);
    await vi.advanceTimersByTimeAsync(1);
    session.setText("Anna B");
    await finish();
    expect(found()).toEqual(["regel"]);
  });

  it("keeps the rules' finds when the model fails, and when it could not be loaded", async () => {
    const { session, found, fail } = await readySession();
    session.setText("Anna", true);
    await vi.advanceTimersByTimeAsync(0);
    await fail();
    expect(found()).toEqual(["regel"]);
    expect(session.getState().scan).toBeNull();

    const { masker, read } = handMasker();
    const alone = createSession({ ...masker, init: () => Promise.reject(new Error("offline")) });
    await alone.loadModel(Promise.resolve({ browserCache: true }));
    expect(alone.getState().model).toEqual({ status: "rulesOnly" });
    alone.setText("Anna", true);
    await vi.advanceTimersByTimeAsync(0);
    expect(alone.getState().entities.map((e) => e.value)).toEqual(["regel"]);
    expect(read).toEqual([]);
  });

  it("shows progress that only moves forward, and none once the reading ends", async () => {
    const { session, progress, finish } = await readySession();
    session.setText("Anna", true);
    await vi.advanceTimersByTimeAsync(0);
    expect(session.getState().scan).toEqual({ text: "Anna", pct: 0 });
    progress(60);
    progress(40);
    expect(session.getState().scan?.pct).toBe(60);
    await finish();
    expect(session.getState().scan).toBeNull();
  });

  it("keeps the new reading's progress when the stopped one for the same text ends", async () => {
    const { session, settleStopped } = await readySession();
    session.setText("Anna", true);
    await vi.advanceTimersByTimeAsync(0);
    session.newText("Anna");
    expect(session.getState().scan).toBeNull();
    await vi.advanceTimersByTimeAsync(0);
    await settleStopped();
    expect(session.getState().scan).toEqual({ text: "Anna", pct: 0 });
  });
});

describe("Skrubba", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("masks the text as it is now and records the key", async () => {
    const { session, finish } = await readySession();
    session.setText("Anna");
    const done = session.scrub(); // before the 300 ms are up
    expect(session.getState().scrubbing).toBe(true);
    await finish();
    expect(await done).toBe("[NAMN_modell]");
    expect(session.getState()).toMatchObject({ scrubbing: false, scan: null, scrubbed: "[NAMN_modell]", keyDownloaded: false });
    expect(session.getState().keyEntries.map((e) => e.value)).toEqual(["modell"]);
  });

  it("has nothing to mask without text or before the model has loaded", async () => {
    const { session } = await readySession();
    expect(await session.scrub()).toBeNull();
    const loading = createSession(handMasker().masker);
    loading.setText("Anna");
    expect(await loading.scrub()).toBeNull();
    expect(loading.getState().scrubbed).toBeNull();
  });

  it("masks with the rules when the model could not be loaded", async () => {
    const { masker, read } = handMasker();
    const session = createSession({ ...masker, init: () => Promise.reject(new Error("offline")) });
    await session.loadModel(Promise.resolve({ browserCache: true }));
    session.setText("Anna");
    expect(await session.scrub()).toBe("[NAMN_regel]");
    expect(read).toEqual([]);
  });

  for (const [name, add] of [
    ["added to Egna ord", (s) => s.setWordList("Havsvind")],
    ["marked in the text", (s) => s.addManual("Havsvind")],
  ] as Array<[string, (s: ReturnType<typeof createSession>) => void]>) {
    it(`masks a word ${name} while it waits`, async () => {
      const { session, finish } = await readySession();
      session.setText("Anna på Havsvind");
      const done = session.scrub();
      add(session);
      await finish();
      expect(session.getState()).toMatchObject({ scrubbed: null, scrubbing: true });
      await finish();
      expect(await done).toBe("[NAMN_modell] [NAMN_Havsvind]");
    });
  }

  it("leaves what the user keeps, also when they say so while it waits", async () => {
    const { session, finish } = await readySession();
    session.setText("Anna");
    const done = session.scrub();
    session.toggleKeep("[NAMN_modell]");
    await finish();
    expect(await done).toBe("");
    expect(session.getState().keyEntries).toEqual([]);
  });

  it("gives no result when the text changed while it waited", async () => {
    const { session, finish } = await readySession();
    session.setText("Anna");
    const done = session.scrub();
    session.setText("Anna B");
    await finish();
    expect(await done).toBeNull();
    expect(session.getState()).toMatchObject({ scrubbed: null, keyEntries: [], scrubbing: false });
  });

  it("gives no result when the session started over with the same text", async () => {
    const { session, settleStopped } = await readySession();
    session.setText("Anna");
    const done = session.scrub();
    session.newText("Anna");
    await settleStopped();
    expect(await done).toBeNull();
    expect(session.getState()).toMatchObject({ scrubbed: null, keyEntries: [], scrubbing: false });
  });

  it("rejects when the model fails, and can be run again", async () => {
    const { session, fail, finish } = await readySession();
    session.setText("Anna");
    const failed = expect(session.scrub()).rejects.toThrow("model failed");
    await fail();
    await failed;
    expect(session.getState()).toMatchObject({ scrubbed: null, scrubbing: false, scan: null });
    const done = session.scrub();
    await finish();
    expect(await done).toBe("[NAMN_modell]");
  });
});

describe("Avskrubba", () => {
  const typed = (session: ReturnType<typeof createSession>, text: string, raw: string) => {
    session.setText(text);
    session.setWordList(raw);
  };
  /** The real engine with the rules alone, so a restore writes back real values. */
  async function rulesSession() {
    const session = createSession(rulesMasker(() => Promise.reject(new Error("offline"))));
    await session.loadModel(Promise.resolve({ browserCache: true }));
    return session;
  }
  const result = (session: ReturnType<typeof createSession>) => session.getState().restore?.result.text;

  it("does nothing without an answer", async () => {
    const session = await rulesSession();
    expect(session.restore()).toBeNull();
    expect(session.getState().restore).toBeNull();
  });

  it("is done again when the key gets the value it lacked", async () => {
    const session = await rulesSession();
    session.setAnswer("Hej [ORD_1]");
    session.restore();
    expect(result(session)).toBe("Hej [ORD_1]");
    typed(session, "Vi bygger Havsvind", "Havsvind");
    await session.scrub();
    expect(result(session)).toBe("Hej Havsvind");
  });

  it("is done again when a value in the key changes but the number of entries does not", async () => {
    const session = await rulesSession();
    typed(session, "vi bygger havsvind", "havsvind");
    await session.scrub();
    session.setAnswer("Hej [ORD_1]");
    session.restore();
    expect(result(session)).toBe("Hej havsvind");
    typed(session, "vi bygger Havsvind", "Havsvind");
    await session.scrub();
    expect(session.getState().keyEntries).toHaveLength(1);
    expect(result(session)).toBe("Hej Havsvind");
  });

  it("is not started by Skrubba when Avskrubba has not been pressed", async () => {
    const session = await rulesSession();
    session.setAnswer("Hej [ORD_1]");
    typed(session, "Vi bygger Havsvind", "Havsvind");
    await session.scrub();
    expect(session.getState().restore).toBeNull();
  });

  it("writes in the suggestions the user accepts, one after the other, and leaves the rest", async () => {
    const session = await rulesSession();
    typed(session, "Havsvind och Nordljus", "Havsvind\nNordljus");
    await session.scrub();
    session.setAnswer("ORD-1, ORD-2, ORD 2");
    session.restore();
    expect(result(session)).toBe("ORD-1, ORD-2, ORD 2");
    session.answerSuggestion("ORD-1", true);
    session.answerSuggestion("ORD 2", false);
    session.answerSuggestion("ORD-2", true);
    expect(result(session)).toBe("Havsvind, Nordljus, ORD 2");
    expect(session.getState().restore?.rejected).toEqual(["ORD 2"]);
  });

  it("keeps the kodnyckel for a new answer", async () => {
    const session = await rulesSession();
    typed(session, "Vi bygger Havsvind", "Havsvind");
    await session.scrub();
    session.setAnswer("Hej [ORD_1]");
    session.restore();
    session.newAnswer();
    expect(session.getState()).toMatchObject({ answer: "", restore: null });
    expect(session.getState().keyEntries).toHaveLength(1);
  });
});
