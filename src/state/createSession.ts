// The session: the one module that holds the text, entities, word list and key
// and drives the engine. No React and no storage; memory only (see CLAUDE.md).
import type { Key, Masker } from "../engine/index.ts";
import { initialSession, type SessionAction, sessionReducer, type SessionState } from "./session.ts";

export interface SessionView extends SessionState {
  /** Goes up each time the session starts over, so detection runs again even for the same text. */
  round: number;
}

export type Session = ReturnType<typeof createSession>;

export function createSession(masker: Masker) {
  let view: SessionView = { ...initialSession, round: 0 };
  const listeners = new Set<() => void>();

  function set(next: Partial<SessionView>): void {
    view = { ...view, ...next };
    for (const listener of listeners) listener();
  }

  function dispatch(action: SessionAction): void {
    const next = sessionReducer(view, action);
    if (next !== view) set(next);
  }

  // The numbering in the engine and the key here must always start over
  // together: an old number next to a new key would restore the wrong value.
  function startOver(resetNumbering: () => void, action: SessionAction): void {
    resetNumbering();
    dispatch(action);
    set({ round: view.round + 1 });
  }

  return {
    masker,
    dispatch,
    getState: () => view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** A new case with a new kodnyckel, empty or with the text of a document. The user's own Egna ord stay. */
    newText(text = ""): void {
      startOver(() => masker.reset(), { type: "newText", mode: "scrub" });
      dispatch({ type: "setText", text });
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
