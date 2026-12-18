// The session: the one module that holds the text, entities, word list and key
// and drives the engine. No React and no storage; memory only (see CLAUDE.md).
import { type InitOptions, type Key, type Masker, type MaskInput, parseWordList } from "../engine/index.ts";
import { initialSession, type SessionAction, sessionReducer, type SessionState } from "./session.ts";

export interface SessionView extends SessionState {
  /** How far the model has read `text`, or null when it is not reading. */
  scan: { text: string; pct: number } | null;
}

/** Quiet time after typing before the text is read. A paste is read at once. */
const DEBOUNCE_MS = 300;

export type Session = ReturnType<typeof createSession>;

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

export function createSession(masker: Masker) {
  let view: SessionView = { ...initialSession, scan: null };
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
    dispatch({ type: "setEntities", text, entities: masker.maskRules(text, input) });
    if (model.status !== "ready" || !text) return;
    try {
      const entities = await masker.mask(text, input, { onProgress: trackScan(text) });
      dispatch({ type: "setEntities", text, entities });
    } catch (e) {
      // The rule entities stay on screen. A stopped run leaves the progress
      // alone: it belongs to the run that replaced it, maybe for the same text.
      if (isAbort(e)) return;
    }
    endScan(text);
  }

  // The numbering in the engine and the key here must always start over
  // together: an old number next to a new key would restore the wrong value.
  function startOver(resetNumbering: () => void, action: SessionAction): void {
    resetNumbering();
    set({ scan: null });
    dispatch(action);
  }

  return {
    masker,
    dispatch,
    trackScan,
    endScan,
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

    /** A new case with a new kodnyckel, empty or with the text of a document. The user's own Egna ord stay. */
    newText(text = ""): void {
      startOver(() => masker.reset(), { type: "newText", mode: "scrub" });
      dispatch({ type: "setText", text }, 0);
    },
    /** Continue from a kodnyckel file. The AI answer stays. */
    loadKey(key: Key): void {
      startOver(() => masker.loadKey(key), { type: "loadKey", key });
    },
    /** Rensa allt. */
    clearAll(): void {
      startOver(() => masker.reset(), { type: "clearAll" });
    },
  };
}
