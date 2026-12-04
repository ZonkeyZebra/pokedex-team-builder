import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMediaQuery } from "../hooks/useMediaQuery";

export type PopoverEntry = {
  id: number | string;
  name: string;
  sprite: string | null;
  note?: string;
};

type Props = {
  count: number;
  entries: PopoverEntry[];
  title: string;
  tone: "weak" | "resist";
};

const POPOVER_WIDTH = 260;
export const PHONE_QUERY = "(max-width: 620px)";

export function formatMultiplier(multiplier: number) {
  if (multiplier === 0) return "0";
  if (multiplier === 0.25) return "¼";
  if (multiplier === 0.5) return "½";
  return `${multiplier}×`;
}

/**
 * A count you can tap. Opens a small popover on desktop and a bottom sheet on
 * phones, listing the Pokémon behind the number.
 */
export default function MatchupPopover({ count, entries, title, tone }: Props) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function toggle() {
    if (open) return close(true);
    if (triggerRef.current && !isPhone) {
      // The popover is position: fixed so the heatmap's scroll box cannot clip it.
      const rect = triggerRef.current.getBoundingClientRect();
      const height = Math.min(360, 56 + entries.length * 44);
      const left = Math.max(12, Math.min(rect.left + rect.width / 2 - POPOVER_WIDTH / 2, window.innerWidth - POPOVER_WIDTH - 12));
      const below = rect.bottom + 8;
      const top = below + height > window.innerHeight ? Math.max(12, rect.top - 8 - height) : below;
      setPosition({ top, left });
    }
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    const onScroll = (event: Event) => {
      if (isPhone) return;
      if (event.target instanceof Node && dialogRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onResize = () => { if (!isPhone) setOpen(false); };
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, isPhone]);

  if (count === 0) return <span className="mp-none" aria-label={`${title}: none`}>–</span>;

  return (
    <>
      <button
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${title}: ${count}`}
        className={`mp-trigger ${tone}`}
        onClick={toggle}
        ref={triggerRef}
        type="button"
      >{count}</button>
      {open && createPortal(
        <>
          <div className="mp-backdrop" onClick={() => close(true)} />
          <div
            aria-labelledby={titleId}
            className={`mp-pop ${tone}`}
            ref={dialogRef}
            role="dialog"
            style={isPhone || !position ? undefined : { top: position.top, left: position.left }}
            tabIndex={-1}
          >
            <p className="mp-title" id={titleId}>{title}</p>
            <ul className="mp-list">
              {entries.map((entry) => (
                <li className="mp-item" key={entry.id}>
                  {entry.sprite
                    ? <img alt="" src={entry.sprite} />
                    : <span aria-hidden="true" className="mp-fallback">{entry.name.charAt(0)}</span>}
                  <span>{entry.name}</span>
                  {entry.note && <span className="mp-note">{entry.note}</span>}
                </li>
              ))}
            </ul>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
