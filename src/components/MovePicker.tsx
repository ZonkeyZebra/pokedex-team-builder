import { useEffect, useMemo, useRef, useState } from "react";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { formatIdentifier } from "../lib/format";
import { PHONE_QUERY } from "./MatchupPopover";
import Sheet from "./Sheet";

export type PickerMove = {
  id: number;
  name: string;
  type_id: number;
  damage_class: string;
  power: number | null;
  accuracy?: number | null;
  learnMethods?: string[];
};

type Props = {
  label: string;
  current: PickerMove | null;
  /** True when this slot has a move saved, even if its details have not loaded yet. */
  hasValue: boolean;
  options: PickerMove[];
  /** Moves already chosen in the set's other slots. */
  takenIds: number[];
  types: Array<{ id: number; name: string }>;
  generation: number;
  error?: string;
  onChange: (moveId: number | null) => void;
};

const MAX_ROWS = 150;
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

export default function MovePicker({
  label, current, hasValue, options, takenIds, types, generation, error, onChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [learnMethodFilter, setLearnMethodFilterValue] = useState("");
  const isPhone = useMediaQuery(PHONE_QUERY);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setTypeFilter("");
    setClassFilter("");
    setLearnMethodFilterValue("");
    // On phones the keyboard would cover most of the list, so only focus search on larger screens.
    if (!isPhone) inputRef.current?.focus();
  }, [open, isPhone]);

  const typeName = (id: number) => types.find((type) => type.id === id)?.name ?? "unknown";

  const visible = useMemo(() => {
    const term = normalize(query);
    return options.filter((move) =>
      (!term || normalize(move.name).includes(term))
      && (!typeFilter || move.type_id === Number(typeFilter))
      && (!classFilter || move.damage_class === classFilter)
      && (!learnMethodFilter || move.learnMethods?.includes(learnMethodFilter) === true));
  }, [options, query, typeFilter, classFilter, learnMethodFilter]);

  const filtered = query.trim() !== "" || typeFilter !== "" || classFilter !== "" || learnMethodFilter !== "";

  function choose(moveId: number | null) {
    onChange(moveId);
    setOpen(false);
  }

  function setLearnMethodFilter(value: string): void {
    setLearnMethodFilterValue(value);
  }

  return (
    <div className="move-picker">
      <button
        aria-haspopup="dialog"
        className={`move-trigger${current ? "" : " empty"}`}
        onClick={() => setOpen(true)}
        type="button"
      >
        <span className="move-trigger-label">{label}</span>
        <span className="move-trigger-info">
          <span className="move-trigger-name">
            {current ? formatIdentifier(current.name) : hasValue ? "Loading…" : "Choose a move"}
          </span>
          {current && (
            <span className="move-trigger-details">
              <span>Power: {current.power ?? "—"}</span>
              <span>Accuracy: {current.accuracy == null ? "—" : `${current.accuracy}%`}</span>
              <span>{formatIdentifier(current.damage_class)}</span>
            </span>
          )}
        </span>
        {current && (
          <span className={`type-badge compact type-${typeName(current.type_id)}`}>
            {formatIdentifier(typeName(current.type_id))}
          </span>
        )}
        <span aria-hidden="true" className="move-trigger-chevron">›</span>
      </button>
      {error && <p className="field-error" role="alert">{error}</p>}

      <Sheet
        actions={hasValue ? (
          <button className="text-button" onClick={() => choose(null)} type="button">Clear move</button>
        ) : undefined}
        bodyClassName="flush"
        onClose={() => setOpen(false)}
        open={open}
        subtitle={`${options.length} learnable in Gen ${generation}`}
        title={label}
        toolbar={
          <div className="psearch-toolbar">
            <label className="search-field">
              <span aria-hidden="true">⌕</span>
              <span className="visually-hidden">Search moves</span>
              <input
                autoComplete="off"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search moves"
                ref={inputRef}
                type="search"
                value={query}
              />
            </label>
            <div className="picker-filters">
              <label>
                <span className="visually-hidden">Filter by type</span>
                <select className="picker-select" onChange={(event) => setTypeFilter(event.target.value)} value={typeFilter}>
                  <option value="">All types</option>
                  {types.map((type) => <option key={type.id} value={type.id}>{formatIdentifier(type.name)}</option>)}
                </select>
              </label>
              <label>
                <span className="visually-hidden">Filter by category</span>
                <select className="picker-select" onChange={(event) => setClassFilter(event.target.value)} value={classFilter}>
                  <option value="">All categories</option>
                  <option value="physical">Physical</option>
                  <option value="special">Special</option>
                  <option value="status">Status</option>
                </select>
              </label>
              <label>
                <span className="visually-hidden">Learn Method</span>
                <select className="picker-select" onChange={(event) => setLearnMethodFilter(event.target.value)} value={learnMethodFilter}>
                  <option value="">All methods</option>
                  <option value="level-up">Level Up</option>
                  <option value="egg">Egg</option>
                  <option value="tutor">Tutor</option>
                  <option value="machine">TM</option>
                </select>
              </label>
            </div>
          </div>
        }
        variant="dialog"
      >
        {options.length === 0 ? (
          <p className="sheet-empty">No moves are listed for this Pokémon in Generation {generation}. Try another move generation.</p>
        ) : visible.length === 0 ? (
          <div className="sheet-empty">
            <p>No moves match these filters.</p>
            {filtered && (
              <button className="button secondary" onClick={() => { setQuery(""); setTypeFilter(""); setClassFilter(""); setLearnMethodFilterValue(""); }} type="button">
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="move-options">
              {visible.slice(0, MAX_ROWS).map((move) => {
                const taken = takenIds.includes(move.id);
                const selected = current?.id === move.id;
                return (
                  <li key={move.id}>
                    <button
                      aria-current={selected ? "true" : undefined}
                      className="move-option"
                      disabled={taken}
                      onClick={() => choose(move.id)}
                      type="button"
                    >
                      <span className="mo-text">
                        <strong>{formatIdentifier(move.name)}{selected ? " ✓" : ""}</strong>
                        <small>
                          {formatIdentifier(move.damage_class)}
                          {" · "}Power {move.power ?? "—"}
                          {" · "}Acc. {move.accuracy == null ? "—" : `${move.accuracy}%`}
                          {taken ? " · Already on this set" : ""}
                        </small>
                      </span>
                      <span className={`type-badge compact type-${typeName(move.type_id)}`}>
                        {formatIdentifier(typeName(move.type_id))}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {visible.length > MAX_ROWS && (
              <p className="sheet-empty">Showing the first {MAX_ROWS} of {visible.length}. Search or filter to narrow it down.</p>
            )}
          </>
        )}
      </Sheet>
    </div>
  );
}
