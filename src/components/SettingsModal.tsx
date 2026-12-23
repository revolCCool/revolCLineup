import { useEffect, useRef, useState } from "react";
import { X, Keyboard, RotateCcw } from "lucide-react";
import { setGlobalShortcut, setShortcutPaused } from "@/lib/api";

const DEFAULT_SHORTCUT = "Alt+L";

interface SettingsModalProps {
  open: boolean;
  shortcut: string | null;
  onClose: () => void;
  onShortcutChange: (next: string | null) => void;
}

const CODE_TO_KEY: Record<string, string> = {
  Space: "Space",
  Tab: "Tab",
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Insert: "Insert",
  Delete: "Delete",
};

function formatShortcutEvent(e: KeyboardEvent): {
  combo: string | null;
  error?: string;
} {
  // Ignore lone modifier presses
  if (
    e.key === "Control" ||
    e.key === "Shift" ||
    e.key === "Alt" ||
    e.key === "Meta"
  ) {
    return { combo: null };
  }

  let keyName: string | null = null;
  if (/^Key[A-Z]$/.test(e.code)) {
    keyName = e.code.slice(3);
  } else if (/^Digit[0-9]$/.test(e.code)) {
    keyName = e.code.slice(5);
  } else if (/^F([1-9]|1[0-2])$/.test(e.code)) {
    keyName = e.code;
  } else if (CODE_TO_KEY[e.code]) {
    keyName = CODE_TO_KEY[e.code];
  }

  if (!keyName) {
    return { combo: null, error: "Unsupported key. Try a letter, number, or F1–F12." };
  }

  const isFunctionKey = /^F([1-9]|1[0-2])$/.test(keyName);
  const modifiers: string[] = [];
  if (e.ctrlKey) modifiers.push("Ctrl");
  if (e.altKey) modifiers.push("Alt");
  if (e.shiftKey) modifiers.push("Shift");
  if (e.metaKey) modifiers.push("Super");

  if (modifiers.length === 0 && !isFunctionKey) {
    return {
      combo: null,
      error: "Include a modifier (Ctrl, Alt, or Shift) or use an F-key (F1–F12).",
    };
  }

  return { combo: [...modifiers, keyName].join("+") };
}

export function SettingsModal({
  open,
  shortcut,
  onClose,
  onShortcutChange,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      setError(null);
      setRecording(false);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      setRecording(false);
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [open]);

  // Pause active global hotkey while recording so pressing the current combo doesn't hide the app
  useEffect(() => {
    if (!recording) return;
    setShortcutPaused(true).catch(() => {});

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setRecording(false);
        setError(null);
        return;
      }

      const { combo, error: parseError } = formatShortcutEvent(e);
      if (parseError) {
        setError(parseError);
        return;
      }
      if (!combo) return;

      setRecording(false);
      setSaving(true);
      setError(null);
      setGlobalShortcut(combo)
        .then((saved) => {
          onShortcutChange(saved);
        })
        .catch((err) => {
          setError(
            err instanceof Error ? err.message : String(err)
          );
          setShortcutPaused(false).catch(() => {});
        })
        .finally(() => {
          setSaving(false);
        });
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      setShortcutPaused(false).catch(() => {});
    };
  }, [recording, onShortcutChange]);

  const applyShortcut = async (next: string | null) => {
    setRecording(false);
    setSaving(true);
    setError(null);
    try {
      const saved = await setGlobalShortcut(next);
      onShortcutChange(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="settings-modal-title"
      onClose={() => {
        const dialog = dialogRef.current;
        if (dialog) dialog.returnValue = "";
        setRecording(false);
        onClose();
      }}
      className="w-[min(94vw,420px)] rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <h1
          id="settings-modal-title"
          className="text-sm font-bold text-white"
        >
          Settings
        </h1>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close settings"
          className="rounded-xl border border-slate-800 bg-slate-950/70 p-1.5 text-slate-300 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Keyboard className="h-3.5 w-3.5 text-brand-400" />
            <span>Global Toggle Hotkey</span>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">
            Press this shortcut from anywhere to show or hide CS Lineups and
            focus the search bar.
          </p>

          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setError(null);
              setRecording((r) => !r);
            }}
            className={`mt-1 flex h-11 w-full items-center justify-center rounded-xl border font-mono text-sm font-semibold transition disabled:opacity-60 ${
              recording
                ? "border-brand-500 bg-brand-500/15 text-brand-200 ring-2 ring-brand-500/25"
                : "border-slate-800 bg-slate-950/80 text-white hover:border-brand-500/50 hover:bg-slate-950"
            }`}
          >
            {saving
              ? "Saving..."
              : recording
                ? "Press key combo... (Esc to cancel)"
                : shortcut ?? "Disabled"}
          </button>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-800 pt-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || shortcut === DEFAULT_SHORTCUT}
              onClick={() => applyShortcut(DEFAULT_SHORTCUT)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-800/70 px-2.5 text-[11px] font-medium text-slate-200 transition hover:bg-slate-800 hover:text-white disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              Reset to {DEFAULT_SHORTCUT}
            </button>

            {shortcut ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => applyShortcut(null)}
                className="inline-flex h-8 items-center rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-[11px] font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-40"
              >
                Disable
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => applyShortcut(DEFAULT_SHORTCUT)}
                className="inline-flex h-8 items-center rounded-lg border border-brand-500/35 bg-brand-500/15 px-2.5 text-[11px] font-medium text-brand-300 transition hover:bg-brand-500/25 disabled:opacity-40"
              >
                Enable ({DEFAULT_SHORTCUT})
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="inline-flex h-8 items-center rounded-lg border border-slate-800 bg-slate-950/70 px-3 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-800 hover:text-white"
          >
            Done
          </button>
        </div>
      </div>
    </dialog>
  );
}
