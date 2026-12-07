export type SaveState =
  | { status: "idle" | "saving" | "saved" }
  | { status: "error"; message: string; inline: boolean; retry: () => void };

/** Tiny status line for the set editor: saving, saved, or failed with a retry. */
export default function SaveStatus({ state }: { state: SaveState }) {
  if (state.status === "error") {
    return (
      <span className="save-status error">
        <span role="status">Couldn’t save</span>
        <button className="save-retry" onClick={state.retry} type="button">Retry</button>
      </span>
    );
  }
  const text = state.status === "saving"
    ? "Saving…"
    : state.status === "saved" ? "Saved ✓" : "Changes save automatically";
  return <span className={`save-status ${state.status}`} role="status">{text}</span>;
}
