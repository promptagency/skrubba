// The session: the one module that holds the text, entities, word list and key
// and drives the engine. No React and no storage; memory only (see CLAUDE.md).
import { type Entity, type InitOptions, type Key, type Masker, type MaskInput, parseWordList, type RestoreResult } from "../engine/index.ts";
import { currentKey, initialSession, panelEntities, type SessionAction, sessionReducer, type SessionState } from "./session.ts";

export interface SessionView extends SessionState {
  /** How far the model has read `text`, or null when it is not reading. */
  scan: { text: string; pct: number } | null;
  /** True while Skrubba waits for the model. */
  scrubbing: boolean;
}

/** Quiet time after typing before the text is read. A paste is read at once. */
const DEBOUNCE_MS = 300;

export type Session = ReturnType<typeof createSession>;

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

export function createSession(masker: Masker) {
  let view: SessionView = { ...initialSession, scan: null, scrubbing: false };
  let detectTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  function set(next: Partial<SessionView>): void {
    view = { ...view, ...next };
    for (const listener of listeners) listener();
  }

  /** `delay` is how long detection waits, when the action gives it something new to read. */
  function dispatch(action: SessionAction, delay = DEBOUNCE_MS): void {
    const prev = view;
    const next = sessionReducer(prev, action);
    if (next === prev) return;
    set(next);
    if (
      next.text !== prev.text ||
      next.wordListRaw !== prev.wordListRaw ||
      next.manual !== prev.manual ||
      next.model.status !== prev.model.status
    ) {
      clearTimeout(detectTimer);
      detectTimer = setTimeout(detect, delay);
    }
  }

  const maskInput = (): MaskInput => ({ wordList: parseWordList(view.wordListRaw), manual: view.manual });

  /** Progress for a model run on `text`: starts at 0 % and only ever moves forward. */
  function trackScan(text: string): (done: number, total: number) => void {
    if (view.scan?.text !== text) set({ scan: { text, pct: 0 } });
    return (done, total) => {
      const pct = total ? Math.floor((done / total) * 100) : 100;
      if (view.scan?.text === text && pct > view.scan.pct) set({ scan: { text, pct } });
    };
  }
  function endScan(text: string): void {
    if (view.scan?.text === text) set({ scan: null });
  }

  /** Rules and word list at once, then the model when it is ready. */
  async function detect(): Promise<void> {
    const { text, model } = view;
    const input = maskInput();
    const rules = masker.maskRules(text, input);
    const showRules = () => dispatch({ type: "setEntities", text, entities: rules });
    if (model.status !== "ready" || !text) return showRules();
    // One task later: a text the model has already read answers before that, and
    // dropping its finds for a moment would take the focus from a row in Uppgifter.
    const rulesTimer = setTimeout(showRules);
    try {
      const entities = await masker.mask(text, input, { onProgress: trackScan(text) });
      clearTimeout(rulesTimer);
      dispatch({ type: "setEntities", text, entities });
    } catch (e) {
      clearTimeout(rulesTimer);
      // A stopped run leaves the progress alone: it belongs to the run that
      // replaced it, maybe for the same text.
      if (isAbort(e)) return;
      showRules();
    }
    endScan(text);
  }

  async function scrub(): Promise<string | null> {
    const { text, wordListRaw, manual, model } = view;
    if (model.status === "loading" || !text) return null;
    const input = maskInput();
    let entities: Entity[];
    if (model.status === "ready") {
      set({ scrubbing: true });
      try {
        entities = await masker.mask(text, input, { onProgress: trackScan(text) });
      } catch (e) {
        if (isAbort(e)) return null;
        endScan(text);
        throw e;
      } finally {
        set({ scrubbing: false });
      }
      endScan(text);
    } else entities = masker.maskRules(text, input);
    if (view.text !== text) return null; // edited while the model ran
    // Egna ord or a marked word changed while the model ran: mask again with
    // them, or the result would leak a word the user just asked to hide. The
    // model's reading of this text is reused, so this is quick.
    if (view.wordListRaw !== wordListRaw || view.manual !== manual) return scrub();
    dispatch({ type: "setEntities", text, entities });
    const { masked, key } = masker.applyMask(text, panelEntities(view), input.wordList);
    // The key is recorded now, not on copy: the result can be copied by hand too.
    dispatch({ type: "scrubbed", masked, entries: key.entries, at: key.createdAt });
    // The key may have new entries or new values ("anna" is now "Anna").
    if (view.restore) restore();
    return masked;
  }

  function restore(): RestoreResult | null {
    if (!view.answer) return null;
    const result = masker.restore(view.answer, currentKey(view), new Set(view.restore?.accepted));
    dispatch({ type: "restored", result });
    return result;
  }

  // The numbering in the engine and the key here must always start over
  // together: an old number next to a new key would restore the wrong value.
  function startOver(resetNumbering: () => void, action: SessionAction): void {
    resetNumbering();
    set({ scan: null });
    dispatch(action);
  }

  return {
    getState: () => view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Load the model in the background. If it cannot be loaded, the rules work alone. */
    async loadModel(options: Promise<InitOptions>): Promise<void> {
      try {
        await masker.init(
          ({ loaded, total }) => dispatch({ type: "model", model: { status: "loading", pct: Math.floor((loaded / total) * 100) } }),
          await options,
        );
        dispatch({ type: "model", model: { status: "ready" } });
      } catch {
        dispatch({ type: "model", model: { status: "rulesOnly" } });
      }
    },

    setText(text: string, pasted = false): void {
      dispatch({ type: "setText", text }, pasted ? 0 : DEBOUNCE_MS);
    },
    loadExample(text: string, wordList: string[]): void {
      dispatch({ type: "loadExample", text, wordList }, 0);
    },

    setWordList(raw: string): void {
      dispatch({ type: "setWordList", raw });
    },
    /** Mask a word the user marked in the text. */
    addManual(term: string): void {
      dispatch({ type: "addManual", term });
    },
    toggleKeep(placeholder: string): void {
      dispatch({ type: "toggleKeep", placeholder });
    },
    keep(placeholder: string): void {
      dispatch({ type: "keep", placeholder });
    },
    keepAll(): void {
      dispatch({ type: "keepAll" });
    },
    scrubAll(): void {
      dispatch({ type: "scrubAll" });
    },

    /**
     * Skrubba: mask the text as it is now (the highlights may be 300 ms old) and
     * record the key. Resolves to the masked text, or null when there is nothing
     * to mask yet or the text changed meanwhile. Rejects when the model failed.
     */
    scrub,

    /** A new case with a new kodnyckel, empty or with the text of a document. The user's own Egna ord stay. */
    newText(text = ""): void {
      startOver(() => masker.reset(), { type: "newText", mode: "scrub" });
      dispatch({ type: "setText", text }, 0);
    },
    /** Continue from a kodnyckel file. The AI answer stays. */
    loadKey(key: Key): void {
      startOver(() => masker.loadKey(key), { type: "loadKey", key });
    },
    /** The kodnyckel is saved as a file. */
    keyDownloaded(): void {
      dispatch({ type: "keyDownloaded" });
    },
    /** Rensa allt. */
    clearAll(): void {
      startOver(() => masker.reset(), { type: "clearAll" });
    },

    setAnswer(text: string): void {
      dispatch({ type: "setAnswer", text });
    },
    /** Ny text in Avskrubba. The kodnyckel stays. */
    newAnswer(): void {
      dispatch({ type: "newText", mode: "restore" });
    },
    /** The text turned out to be an AI answer: move it over to Avskrubba. */
    moveToRestore(): void {
      dispatch({ type: "moveToRestore" });
    },
    /**
     * Avskrubba: always from the answer as pasted, with the suggestions accepted
     * so far. Null without an answer. Done again by itself when the key changes.
     */
    restore,
    /** Ja or Nej to a suggestion under Avskrubba's result. */
    answerSuggestion(found: string, accept: boolean): void {
      dispatch({ type: "suggestion", found, accept });
      if (accept) restore();
    },

    toast(message: string | null): void {
      dispatch({ type: "toast", message });
    },
  };
}
