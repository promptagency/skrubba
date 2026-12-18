import { Fragment, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import logoDark from "../../design/logo/skrubba-logotyp-negativ.svg";
import logoLight from "../../design/logo/skrubba-logotyp-positiv.svg";
import { type Entity, type EntityType, keyFileName, type MaskInput, parseKey, parseWordList, type RestoreResult, wholePlaceholder } from "../engine/index.ts";
import { currentKey, freshEntities, panelEntities } from "../state/session.ts";
import { useSession } from "../state/SessionContext.tsx";
import { copyText } from "./clipboard.ts";
import { AGENCY_URL, APP_NAME, FEEDBACK_EMAIL, KBBERT_URL, MASKERA_URL, REPO_URL, TOOLS_URL } from "../config.ts";
import { countLabel, EXAMPLE, t } from "./copy.ts";
import { APP_VERSION } from "./version.ts";
import { DropZone } from "./DropZone.tsx";
import { FilePicker } from "./FilePicker.tsx";
import { type FileJob, FileWindow } from "./FileWindow.tsx";
import { Editor, type EditorHandle, type PasteUndo } from "./Editor.tsx";
import { Gate } from "./Gate.tsx";
import { FaqDialog } from "./FaqDialog.tsx";
import { HowtoDialog } from "./HowtoDialog.tsx";
import { EntityPanel } from "./EntityPanel.tsx";
import { maybeMissed } from "./maybeMissed.ts";
import { KeyUpload } from "./KeyUpload.tsx";
import { KeyView } from "./KeyView.tsx";
import { Modal } from "./Modal.tsx";
import { ModelStatus } from "./ModelStatus.tsx";
import { RestoreNotes } from "./RestoreNotes.tsx";
import { firstPlaceholder, type Mark, placeholderMarks } from "./segments.ts";
import { controlledByServiceWorker } from "./serviceWorker.ts";
import { TextPane, type TextPaneHandle } from "./TextPane.tsx";
import { useShownAfter } from "./useShownAfter.ts";
import { Summary } from "./Summary.tsx";
import { Toast } from "./Toast.tsx";
import { WordList } from "./WordList.tsx";

type Mode = "scrub" | "restore";

const DEBOUNCE_MS = 300;
const SHOW_AFTER_MS = 400;
/** After this long a clipboard write is no longer tied to the key press that asked for it. */
const COPY_WAIT_MS = 3000;
const FLASH_MS = 1200;

export function App() {
  const { state, dispatch, masker } = useSession();
  const [flash, setFlash] = useState<string | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);
  const [howtoOpen, setHowtoOpen] = useState(false);
  const [itemsOpen, setItemsOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("scrub");
  const [fileJob, setFileJob] = useState<FileJob | null>(null);
  // Kopiera puts a line asking the AI to keep the placeholders before the text.
  const [instruct, setInstruct] = useState(true);

  // How far the model has read the current text, and whether Skrubba is waiting for it.
  const [scan, setScan] = useState<{ text: string; pct: number } | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const scrubbingNow = useRef(false);
  const showScan = useShownAfter(scan !== null && scan.text === state.text, SHOW_AFTER_MS);

  // What screen readers hear about a shown reading: its start, then the item
  // count once when it ends. Any later change clears it, so the count is not
  // said again on every edit.
  const [announce, setAnnounce] = useState("");
  const announcing = useRef(false);
  useEffect(() => {
    if (showScan) {
      announcing.current = true;
      setAnnounce(t("status.scanningStart"));
    } else if (announcing.current) {
      announcing.current = false;
      // Ended, or the text moved on: only a finished reading has a count to say.
      setAnnounce(scan === null ? countLabel(panelEntities(latest.current).length) : "");
    }
  }, [showScan]);
  useEffect(() => {
    if (!announcing.current) setAnnounce("");
  }, [state.text, state.wordListRaw, state.manual, mode]);

  /** Progress for a model run on `text`: starts the line at 0 % and only ever moves it forward. */
  const trackScan = useCallback((text: string) => {
    setScan((s) => (s?.text === text ? s : { text, pct: 0 }));
    return (done: number, total: number) => {
      const pct = total ? Math.floor((done / total) * 100) : 100;
      setScan((s) => (s?.text === text ? { text, pct: Math.max(s.pct, pct) } : s));
    };
  }, []);
  const endScan = useCallback((text: string) => setScan((s) => (s?.text === text ? null : s)), []);

  // A file dropped anywhere outside the panes would make the browser open it
  // and lose the session (text and kodnyckel live only in memory). Hold it.
  useEffect(() => {
    const hold = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files")) e.preventDefault();
    };
    window.addEventListener("dragover", hold);
    window.addEventListener("drop", hold);
    return () => {
      window.removeEventListener("dragover", hold);
      window.removeEventListener("drop", hold);
    };
  }, []);
  // Set after a paste whose broken lines were joined, for Ångra.
  const [pasteUndo, setPasteUndo] = useState<PasteUndo | null>(null);
  const editor = useRef<EditorHandle>(null);
  const answerPane = useRef<TextPaneHandle>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const focusCopy = useRef(false);
  const pasted = useRef(false);
  const latest = useRef(state);
  latest.current = state;

  const wordList = parseWordList(state.wordListRaw);
  const modelStatus = state.model.status;

  // Load the model in the background. The Skrubba card waits for it.
  useEffect(() => {
    controlledByServiceWorker()
      .then((controlled) =>
        masker.init(
          ({ loaded, total }) =>
            dispatch({ type: "model", model: { status: "loading", pct: Math.floor((loaded / total) * 100) } }),
          { browserCache: !controlled },
        ),
      )
      .then(
        () => dispatch({ type: "model", model: { status: "ready" } }),
        () => dispatch({ type: "model", model: { status: "rulesOnly" } }),
      );
  }, [masker, dispatch]);

  // Rules and word list first, then the model when it is ready. Immediately
  // after a paste, otherwise after 300 ms of quiet.
  useEffect(() => {
    const { text } = state;
    const input: MaskInput = { wordList: parseWordList(state.wordListRaw), manual: state.manual };
    const delay = pasted.current ? 0 : DEBOUNCE_MS;
    pasted.current = false;
    const timer = setTimeout(() => {
      dispatch({ type: "setEntities", text, entities: masker.maskRules(text, input) });
      if (modelStatus === "ready" && text) {
        masker
          .mask(text, input, { onProgress: trackScan(text) })
          .then(
            (entities) => dispatch({ type: "setEntities", text, entities }),
            () => {}, // a failed or outgrown NER run keeps the rule entities on screen
          )
          .finally(() => endScan(text));
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [masker, dispatch, state.text, state.wordListRaw, state.manual, modelStatus, trackScan, endScan]);

  // Warn before the tab closes with a key that only exists here.
  useEffect(() => {
    if (state.keyDownloaded) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = t("unload.warning"); // most browsers show their own text
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state.keyDownloaded]);

  // Skrubba masks the current text afresh (highlights may be 300 ms old),
  // records the key and shows the result on the right.
  const scrub = useCallback(async (): Promise<string | null> => {
    const s = latest.current;
    if (s.model.status === "loading" || !s.text) return null;
    const input: MaskInput = { wordList: parseWordList(s.wordListRaw), manual: s.manual };
    let entities: Entity[];
    if (s.model.status === "ready") {
      setScrubbing(true);
      scrubbingNow.current = true;
      try {
        entities = await masker.mask(s.text, input, { onProgress: trackScan(s.text) });
      } catch (e) {
        // A run stopped by a newer text is nothing to tell; a model that failed or hung is.
        if (!(e instanceof DOMException && e.name === "AbortError")) dispatch({ type: "toast", message: t("toast.modelFailed") });
        return null;
      } finally {
        setScrubbing(false);
        scrubbingNow.current = false;
        endScan(s.text);
      }
    } else entities = masker.maskRules(s.text, input);
    const now = latest.current;
    if (now.text !== s.text) return null; // edited while the model ran
    // Egna ord or a marked word changed while the model ran: mask again with
    // them, or the result would leak a word the user just asked to hide. The
    // model's reading of this text is reused, so this is quick.
    if (now.wordListRaw !== s.wordListRaw || now.manual !== s.manual) return scrub();
    dispatch({ type: "setEntities", text: s.text, entities });
    const withKept = entities.map((e) => ({ ...e, active: !latest.current.kept.has(e.placeholder) }));
    const { masked, key } = masker.applyMask(s.text, withKept, input.wordList);
    // The key is recorded now, not on copy: the result can be copied by hand too.
    dispatch({ type: "scrubbed", masked, entries: key.entries, at: key.createdAt });
    return masked;
  }, [masker, dispatch, trackScan, endScan]);

  // Avskrubba always starts from the answer as pasted, with the suggestions
  // accepted so far.
  const restore = useCallback(
    (accept?: string): RestoreResult | null => {
      const s = latest.current;
      if (!s.answer) return null;
      const accepted = new Set([...(s.restore?.accepted ?? []), ...(accept ? [accept] : [])]);
      const result = masker.restore(s.answer, currentKey(s), accepted);
      dispatch({ type: "restored", result });
      return result;
    },
    [masker, dispatch],
  );

  // A restore made with an older key is redone when the key grows.
  const keySize = state.keyEntries.length;
  useEffect(() => {
    if (latest.current.restore) restore();
  }, [keySize, restore]);

  /** The button between the panes. Focus moves on to Kopiera once there is a result. */
  const run = useCallback(async () => {
    // A second press while Skrubba waits for the model does nothing.
    if (mode === "scrub" && scrubbingNow.current) return;
    // Set before running: a reused model run can render the result before scrub() returns.
    focusCopy.current = true;
    const done = mode === "scrub" ? await scrub() : restore();
    if (!done) focusCopy.current = false;
  }, [mode, scrub, restore]);

  // The result is already in the right pane when copying fails, so the toast
  // says how to copy it by hand.
  const copyResult = useCallback(async () => {
    const s = latest.current;
    const copy = async (text: string, done: string) => {
      const ok = await copyText(text).then(
        () => true,
        () => false,
      );
      dispatch({ type: "toast", message: ok ? done : t("toast.copyFailed") });
    };
    if (mode === "scrub") {
      const started = Date.now();
      const masked = s.scrubbed ?? (await scrub());
      if (masked === null) return;
      // The browser lets a page write the clipboard only shortly after a key
      // press. After a long wait for the model the copy would fail, so hand
      // over to Kopiera: one more press copies.
      if (Date.now() - started > COPY_WAIT_MS) {
        setTimeout(() => copyButton.current?.focus());
        dispatch({ type: "toast", message: t("toast.pressCopy") });
        return;
      }
      // One per value, as the Uppgifter line counts: [FÖRNAMN_1] belongs to [NAMN_1].
      const n = new Set(placeholderMarks(masked).map((m) => wholePlaceholder(masked.slice(m.start, m.end)))).size;
      await copy(instruct ? `${t("copy.instruction")}\n\n${masked}` : masked, t("toast.copied", { n }));
    } else {
      const result = s.restore?.result ?? restore();
      if (!result) return;
      await copy(result.text, t("toast.copiedRestored", { n: result.restored.length }));
    }
  }, [mode, scrub, restore, dispatch, instruct]);

  const hasResult = mode === "scrub" ? state.scrubbed !== null : state.restore !== null;
  useEffect(() => {
    if (hasResult && focusCopy.current) copyButton.current?.focus();
    focusCopy.current = false;
  }, [hasResult]);

  const downloadKey = useCallback(() => {
    const s = latest.current;
    if (s.keyEntries.length === 0) return;
    const blob = new Blob([JSON.stringify(currentKey(s), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = keyFileName(new Date());
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    dispatch({ type: "keyDownloaded" });
  }, [dispatch]);

  // Egna ord as a text file, one per line: the only way a standing list survives the tab.
  const saveWords = useCallback(() => {
    const terms = parseWordList(latest.current.wordListRaw);
    if (terms.length === 0) return;
    const url = URL.createObjectURL(new Blob([`${terms.join("\n")}\n`], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "skrubba-egna-ord.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const loadWords = useCallback(
    async (file: File) => {
      const text = file.size > 1_000_000 ? "\0" : await file.text();
      if (/[\0\uFFFD]/.test(text)) return dispatch({ type: "toast", message: t("words.loadFailed") });
      const raw = latest.current.wordListRaw;
      const have = new Set(parseWordList(raw).map((w) => w.toLowerCase()));
      const fresh = parseWordList(text).filter((w) => !have.has(w.toLowerCase()));
      if (fresh.length === 0) return dispatch({ type: "toast", message: t("toast.wordsNone") });
      dispatch({ type: "setWordList", raw: [...(raw.trim() ? [raw.replace(/\n+$/, "")] : []), ...fresh].join("\n") });
      dispatch({ type: "toast", message: fresh.length === 1 ? t("toast.wordsLoaded.one") : t("toast.wordsLoaded", { n: fresh.length }) });
    },
    [dispatch],
  );

  const uploadKey = useCallback(
    (raw: string): "loaded" | "invalid" | "cancelled" => {
      const key = parseKey(raw);
      if (!key) return "invalid";
      const s = latest.current;
      // The AI answer is kept, so it does not count as work that would be lost.
      const hasWork = s.text || s.keyEntries.length > 0;
      if (hasWork && !window.confirm(t("key.uploadConfirm"))) return "cancelled";
      masker.loadKey(key);
      dispatch({ type: "loadKey", key });
      return "loaded";
    },
    [masker, dispatch],
  );

  /** Opens the file window for the first of the files, for the left pane of the mode. */
  function openFiles(files: File[], target: FileJob["target"]) {
    const current = target === "text" ? state.text : state.answer;
    setFileJob({ file: files[0], target, multiple: files.length > 1, replaces: current.trim() !== "" });
  }

  /**
   * "Använd texten": the read text goes into the pane the file was for. In
   * Skrubba a document is a new case, so it starts a new kodnyckel as Ny text
   * does, asking first when the key has entries (owner's decision,
   * 2026-10-14). Saying no leaves the window open. Avskrubba keeps the key.
   */
  function applyFileText(text: string) {
    if (fileJob?.target === "answer") {
      setFileJob(null);
      dispatch({ type: "setAnswer", text });
      setTimeout(() => answerPane.current?.focus());
      return;
    }
    if (state.keyEntries.length > 0 && !window.confirm(t("action.newTextConfirm"))) return;
    setFileJob(null);
    masker.reset();
    dispatch({ type: "newText", mode: "scrub" });
    pasted.current = true;
    dispatch({ type: "setText", text });
    setTimeout(() => editor.current?.focus());
  }

  const clearAll = useCallback(() => {
    if (!window.confirm(t("key.clearConfirm"))) return;
    masker.reset();
    dispatch({ type: "clearAll" });
  }, [masker, dispatch]);

  const reveal = useCallback((placeholder: string) => {
    editor.current?.reveal(placeholder);
    setFlash(placeholder);
    setTimeout(() => setFlash((f) => (f === placeholder ? null : f)), FLASH_MS);
  }, []);

  const closeToast = useCallback(() => dispatch({ type: "toast", message: null }), [dispatch]);

  // Shortcuts act on the current mode.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        void copyResult();
      } else if (mod && e.key === "Enter") {
        e.preventDefault();
        void run();
      } else if (e.key === "Escape" && latest.current.toast) {
        closeToast();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [copyResult, run, closeToast]);

  // Same arrays across renders (a toast, a scan tick), so the panel and the
  // Editor's highlight layer are not rebuilt for them.
  const entities = useMemo(() => panelEntities(state), [state.entities, state.kept]);
  // Only once the model has read the whole text: half-read, every name would look missed.
  const missed = useMemo(
    () => (scan === null && state.entitiesText === state.text ? maybeMissed(state.text, state.entities) : []),
    [scan, state.text, state.entitiesText, state.entities],
  );
  const fresh = useMemo(() => freshEntities(state), [state.entities, state.entitiesText, state.text, state.kept]);
  const wrongMode = firstPlaceholder(state.text);
  const restoredMarks: Mark<EntityType>[] = (state.restore?.result.restored ?? []).map((r) => ({
    start: r.start,
    end: r.end,
    data: r.placeholder.slice(1, r.placeholder.lastIndexOf("_")) as EntityType,
  }));

  return (
    <div className="site">
      <header className="masthead">
        <h1 className="logotype">
          <img className="logo-light" src={logoLight} alt={t("app.name")} />
          <img className="logo-dark" src={logoDark} alt={t("app.name")} />
        </h1>
      </header>

      <div className="controls">
        <div className="mode-switch" role="group" aria-label={t("mode.switch")}>
          {(["scrub", "restore"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m === "scrub" ? t("mode.scrub") : t("mode.restore")}
            </button>
          ))}
        </div>
        <div className="help-links">
          <button type="button" className="link" aria-haspopup="dialog" onClick={() => setFaqOpen(true)}>
            {t("faq.open")}
          </button>
          <span className="help-sep" aria-hidden="true" />
          <button type="button" className="link" aria-haspopup="dialog" onClick={() => setHowtoOpen(true)}>
            {t("howto.open")}
          </button>
        </div>
      </div>

      <main className="workspace">
        <section className="pane" aria-labelledby="pane-in">
          <div className="pane-head">
            <h2 id="pane-in">{mode === "scrub" ? t("pane.scrubIn") : t("pane.restoreIn")}</h2>
            <div className="pane-links">
              {mode === "scrub" && (
                <>
                  <button
                    type="button"
                    className="link"
                    disabled={state.model.status === "loading"}
                    onClick={() => {
                      dispatch({ type: "loadExample", text: EXAMPLE.text, wordList: EXAMPLE.wordList });
                      pasted.current = true;
                      editor.current?.focus();
                    }}
                  >
                    {t("editor.example")}
                  </button>
                  <span className="pane-sep" aria-hidden="true" />
                </>
              )}
              <FilePicker
                disabled={mode === "scrub" && state.model.status === "loading"}
                onFile={(file) => openFiles([file], mode === "scrub" ? "text" : "answer")}
              />
            </div>
          </div>
          {mode === "restore" ? (
            <DropZone onFiles={(files) => openFiles(files, "answer")}>
              <TextPane
                ref={answerPane}
                label={t("pane.restoreIn")}
                placeholder={t("restore.empty")}
                value={state.answer}
                marks={placeholderMarks(state.answer)}
                onChange={(text) => dispatch({ type: "setAnswer", text })}
              />
            </DropZone>
          ) : state.model.status === "loading" ? (
            <Gate pct={state.model.pct} />
          ) : (
            <DropZone onFiles={(files) => openFiles(files, "text")}>
              <Editor
                ref={editor}
                text={state.text}
                entities={fresh}
                flash={flash}
                onChange={(text, wasPaste) => {
                  pasted.current = wasPaste;
                  dispatch({ type: "setText", text });
                }}
                onPasteJoined={setPasteUndo}
                onScrubSelection={(term) => dispatch({ type: "addManual", term })}
                onToggleKeep={(placeholder) => dispatch({ type: "toggleKeep", placeholder })}
              />
            </DropZone>
          )}
          {mode === "restore" && state.keyEntries.length === 0 && (
            <div className="notice key-missing">
              <p>{t("key.missing")}</p>
              <KeyUpload onUpload={uploadKey} />
            </div>
          )}
          <ModelStatus model={state.model} />
          {mode === "scrub" && showScan && (
            <p className="notice scan-progress" aria-hidden="true">
              {t("status.scanning", { pct: scan?.pct ?? 0 })}
            </p>
          )}
          <p className="sr-only" role="status">
            {mode === "scrub" ? announce : ""}
          </p>
          {mode === "scrub" && pasteUndo?.cleaned === state.text && (
            <p className="notice paste-joined" role="status">
              <span>{t("paste.joined")}</span>{" "}
              <button
                type="button"
                onClick={() => {
                  pasted.current = true;
                  dispatch({ type: "setText", text: pasteUndo.original });
                  setPasteUndo(null);
                  editor.current?.focus();
                }}
              >
                {t("paste.undo")}
              </button>
            </p>
          )}
          {mode === "scrub" && wrongMode && (
            <p className="notice wrong-mode" role="status">
              <span>{t("wrongMode.notice", { found: wrongMode })}</span>{" "}
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: "moveToRestore" });
                  setMode("restore");
                  setTimeout(() => answerPane.current?.focus());
                }}
              >
                {t("wrongMode.move")}
              </button>
            </p>
          )}
          {mode === "scrub" && (
            <>
              {/* Nothing to count or act on before there is text. */}
              {state.text && (
                <div className="card-actions">
                  <Summary types={entities.map((e) => e.type)} label={countLabel(entities.length)} onOpen={() => setItemsOpen(true)} />
                </div>
              )}
              <p className="caveat">
                {t("caveat.short")} <a href={feedbackMailto()}>{t("feedback.link")}</a>
              </p>
              <WordList
                raw={state.wordListRaw}
                count={wordList.length}
                onChange={(raw) => dispatch({ type: "setWordList", raw })}
                onSave={saveWords}
                onLoad={(file) => void loadWords(file)}
              />
            </>
          )}
        </section>

        <div className="run-column">
          <button
            type="button"
            className="primary run"
            disabled={mode === "scrub" ? state.model.status === "loading" || !state.text : !state.answer}
            // Not disabled while it waits: a disabled button would drop keyboard focus.
            aria-disabled={mode === "scrub" && scrubbing ? true : undefined}
            onClick={() => void run()}
          >
            {mode === "scrub" ? (scrubbing && showScan ? t("action.scrubbing", { pct: scan?.pct ?? 0 }) : t("action.scrub")) : t("action.restore")}
            <span className="run-arrow" aria-hidden="true" />
          </button>
          {(mode === "scrub" ? state.text : state.answer) && (
            <button
              type="button"
              className="link new-text"
              onClick={() => {
                if (mode === "scrub") {
                  if (state.keyEntries.length > 0 && !window.confirm(t("action.newTextConfirm"))) return;
                  masker.reset();
                }
                dispatch({ type: "newText", mode });
                setTimeout(() => (mode === "scrub" ? editor.current : answerPane.current)?.focus());
              }}
            >
              {t("action.newText")}
            </button>
          )}
        </div>

        <section className="pane" aria-labelledby="pane-out">
          <div className="pane-head">
            <h2 id="pane-out">{mode === "scrub" ? t("pane.scrubOut") : t("pane.restoreOut")}</h2>
          </div>
          {mode === "scrub" ? (
            <TextPane
              label={t("pane.scrubOut")}
              placeholder={t("scrub.resultEmpty")}
              value={state.scrubbed ?? ""}
              marks={placeholderMarks(state.scrubbed ?? "")}
            />
          ) : (
            <TextPane
              label={t("pane.restoreOut")}
              placeholder={t("restore.resultEmpty")}
              value={state.restore?.result.text ?? ""}
              marks={restoredMarks}
            />
          )}
          {mode === "restore" && (
            <RestoreNotes
              restore={state.restore}
              onAnswer={(found, accept) => {
                dispatch({ type: "suggestion", found, accept });
                if (accept) restore(found);
              }}
            />
          )}
          {(hasResult || state.keyEntries.length > 0) && (
            <div className="card-actions">
              {state.keyEntries.length > 0 && (
                <Summary
                  types={state.keyEntries.map((e) => e.type)}
                  label={t("key.summary", { n: state.keyEntries.length })}
                  onOpen={() => setKeyOpen(true)}
                />
              )}
              {hasResult && (
                <button type="button" className="primary" ref={copyButton} onClick={() => void copyResult()}>
                  {t("action.copy")}
                </button>
              )}
              {hasResult && mode === "scrub" && (
                <label className="copy-instruct">
                  <input type="checkbox" checked={instruct} onChange={(e) => setInstruct(e.target.checked)} />
                  {t("copy.instructionToggle")}
                </label>
              )}
            </div>
          )}
        </section>
      </main>

      <footer className="site-footer">
        <p>
          {fill(t("footer.byline"), {
            app: <strong>{APP_NAME}</strong>,
            agency: (
              <ExternalLink href={AGENCY_URL}>
                {t("footer.agency")} <span className="sr-only">{t("footer.newTab")}</span>
              </ExternalLink>
            ),
            tools: (
              <ExternalLink href={TOOLS_URL}>
                {t("footer.tools")} <span className="sr-only">{t("footer.newTab")}</span>
              </ExternalLink>
            ),
          })}
        </p>
        <p>
          {fill(t("footer.credits"), {
            maskera: <ExternalLink href={MASKERA_URL}>{t("footer.maskera")}</ExternalLink>,
            kbbert: <ExternalLink href={KBBERT_URL}>{t("footer.kbbert")}</ExternalLink>,
            github: REPO_URL ? <ExternalLink href={REPO_URL}>{t("footer.github")}</ExternalLink> : t("footer.github"),
          })}
        </p>
        <p>
          <button type="button" className="link" aria-haspopup="dialog" onClick={() => setFaqOpen(true)}>
            {t("status.trust")}
          </button>
        </p>
        <p>
          {REPO_URL ? (
            // The list, not the version's own page: that page exists only once the tag's tests pass.
            <ExternalLink href={`${REPO_URL}/releases`} label={t("footer.whatsNew", { version: APP_VERSION })}>
              {t("footer.version", { version: APP_VERSION })}
            </ExternalLink>
          ) : (
            t("footer.version", { version: APP_VERSION })
          )}
        </p>
      </footer>

      {/* The items found, opened from the count under the pane. */}
      <Modal open={itemsOpen} onClose={() => setItemsOpen(false)} title={t("items.title")}>
        <EntityPanel
          entities={entities}
          onReveal={(placeholder) => {
            // Close the window first: the text behind it is inert while it is open.
            setItemsOpen(false);
            setTimeout(() => reveal(placeholder));
          }}
          onToggleKeep={(placeholder) => dispatch({ type: "toggleKeep", placeholder })}
          onKeep={(placeholder) => dispatch({ type: "keep", placeholder })}
          onScrubAll={() => dispatch({ type: "scrubAll" })}
          onKeepAll={() => dispatch({ type: "keepAll" })}
          missed={missed}
          onScrubWord={(term) => dispatch({ type: "addManual", term })}
        />
      </Modal>
      {/* The kodnyckel, opened from the link beside Kopiera. */}
      <Modal open={keyOpen} onClose={() => setKeyOpen(false)} title={t("mode.key")}>
        <p className="modal-lead">{t("key.explainer")}</p>
        <KeyView entries={state.keyEntries} wordList={wordList} entities={entities} onDownload={downloadKey} onUpload={uploadKey} onClear={clearAll} />
      </Modal>
      <FaqDialog open={faqOpen} onClose={() => setFaqOpen(false)} />
      <FileWindow job={fileJob} onUse={applyFileText} onClose={() => setFileJob(null)} />
      <HowtoDialog open={howtoOpen} onClose={() => setHowtoOpen(false)} />
      <Toast message={state.toast} onClose={closeToast} />
    </div>
  );
}

/** A copy string with {name} slots filled by elements. */
// The email only describes what was missed: the user's text never goes into it.
function feedbackMailto(): string {
  const subject = encodeURIComponent(t("feedback.subject", { version: APP_VERSION }));
  const body = encodeURIComponent(t("feedback.body"));
  return `mailto:${FEEDBACK_EMAIL}?subject=${subject}&body=${body}`;
}

function fill(template: string, parts: Record<string, ReactNode>): ReactNode[] {
  return template.split(/\{(\w+)\}/).map((piece, i) => (i % 2 ? <Fragment key={i}>{parts[piece]}</Fragment> : piece));
}

/** Opens in a new tab, so leaving never loses the text and kodnyckel in this one. */
function ExternalLink({ href, label, children }: { href: string; label?: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label}>
      {children}
    </a>
  );
}
