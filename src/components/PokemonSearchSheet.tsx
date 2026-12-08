import { useEffect, useRef, useState } from "react";
import { errorMessage } from "../lib/errors";
import { formatIdentifier } from "../lib/format";
import { supabase } from "../lib/supabase";
import DismissibleNotice from "./DismissibleNotice";
import Sheet from "./Sheet";

export type PokemonSummary = {
  id: number; dex_number: number; name: string; form_name: string | null; sprite_url: string | null;
  base_hp: number; base_atk: number; base_def: number; base_spa: number; base_spd: number; base_spe: number;
};

type TypeRow = { id: number; name: string };

type Props = {
  open: boolean;
  onClose: () => void;
  /** The slot the person tapped, or null to use the first open slot. */
  slot: number | null;
  openSlots: number;
  types: TypeRow[];
  /** Types already loaded for Pokémon on the team (used for the recent list). */
  knownTypes: Record<number, number[]>;
  recent: PokemonSummary[];
  /** Resolves to an error message, or null when the Pokémon was added. */
  onPick: (mon: PokemonSummary) => Promise<string | null>;
};

const COLUMNS = "id,dex_number,name,form_name,sprite_url,base_hp,base_atk,base_def,base_spa,base_spd,base_spe";
const RESULT_LIMIT = 40;

export default function PokemonSearchSheet({
  open, onClose, slot, openSlots, types, knownTypes, recent, onPick,
}: Props) {
  const [query, setQuery] = useState("");
  const [generation, setGeneration] = useState("");
  const [results, setResults] = useState<PokemonSummary[]>([]);
  const [resultTypes, setResultTypes] = useState<Record<number, number[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef(0);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setNotice(null);
    setError(null);
    inputRef.current?.focus();
  }, [open]);

  // Search as you type: wait briefly after the last keystroke, then query.
  useEffect(() => {
    if (!open || !supabase) return;
    const request = ++latest.current;
    const term = query.trim();
    if (!term && !generation) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        let search = supabase!
          .from("pokemon")
          .select(COLUMNS)
          .order("dex_number")
          .order("id")
          .limit(RESULT_LIMIT);
        if (term) {
          search = /^\d+$/.test(term)
            ? search.eq("dex_number", Number(term))
            : search.ilike("name", `%${term.toLowerCase().replace(/\s+/g, "-")}%`);
        }
        if (generation) search = search.eq("generation", Number(generation));
        const { data, error: searchError } = await search;
        if (request !== latest.current) return;
        if (searchError) throw searchError;
        const rows = (data ?? []) as PokemonSummary[];

        const typeMap: Record<number, number[]> = {};
        if (rows.length) {
          const { data: typeRows, error: typeError } = await supabase!
            .from("pokemon_type")
            .select("pokemon_id,type_id,slot")
            .in("pokemon_id", rows.map((row) => row.id))
            .order("slot");
          if (typeError) throw typeError;
          if (request !== latest.current) return;
          for (const row of (typeRows ?? []) as Array<{ pokemon_id: number; type_id: number }>) {
            (typeMap[row.pokemon_id] ??= []).push(row.type_id);
          }
        }
        setResults(rows);
        setResultTypes(typeMap);
        setError(null);
      } catch (searchError) {
        if (request === latest.current) setError(errorMessage(searchError, "Could not search Pokémon."));
      } finally {
        if (request === latest.current) setLoading(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [open, query, generation]);

  async function pick(mon: PokemonSummary) {
    if (pendingId !== null) return;
    setPendingId(mon.id);
    setError(null);
    setNotice(null);
    const failure = await onPick(mon);
    setPendingId(null);
    if (failure) setError(failure);
    else setNotice(`${formatIdentifier(mon.name)} added to the team.`);
  }

  const typeName = (id: number) => types.find((type) => type.id === id)?.name;
  const searching = query.trim() !== "" || generation !== "";

  const row = (mon: PokemonSummary) => {
    const typeIds = resultTypes[mon.id] ?? knownTypes[mon.id] ?? [];
    return (
      <li key={mon.id}>
        <button
          className="psearch-row"
          disabled={pendingId !== null}
          onClick={() => void pick(mon)}
          type="button"
        >
          {mon.sprite_url
            ? <img alt="" loading="lazy" src={mon.sprite_url} />
            : <span aria-hidden="true" className="psearch-placeholder">?</span>}
          <span className="psearch-name">
            <strong>{formatIdentifier(mon.name)}</strong>
            <span className="psearch-types">
              {typeIds.map((id) => {
                const name = typeName(id);
                return name ? <span className={`type-badge compact type-${name}`} key={id}>{formatIdentifier(name)}</span> : null;
              })}
              {mon.form_name && <small>{formatIdentifier(mon.form_name)} form</small>}
            </span>
          </span>
          <span className="psearch-num">{pendingId === mon.id ? "Adding…" : `#${mon.dex_number}`}</span>
        </button>
      </li>
    );
  };

  return (
    <Sheet
      bodyClassName="flush"
      onClose={onClose}
      open={open}
      subtitle={`${openSlots} open ${openSlots === 1 ? "slot" : "slots"}`}
      title={slot !== null ? `Add to slot ${slot}` : "Add a Pokémon"}
      toolbar={
        <div className="psearch-toolbar">
          <label className="search-field">
            <span aria-hidden="true">⌕</span>
            <span className="visually-hidden">Search Pokémon</span>
            <input
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Name or dex number"
              ref={inputRef}
              type="search"
              value={query}
            />
          </label>
          <label>
            <span className="visually-hidden">Filter by generation</span>
            <select className="picker-select" onChange={(event) => setGeneration(event.target.value)} value={generation}>
              <option value="">All generations</option>
              {Array.from({ length: 9 }, (_, index) => (
                <option key={index + 1} value={index + 1}>Generation {index + 1}</option>
              ))}
            </select>
          </label>
        </div>
      }
      variant="dialog"
    >
      {notice && <DismissibleNotice className="sheet-notice" kind="success" onDismiss={() => setNotice(null)} role="status">
        {notice}
      </DismissibleNotice>}
      {error && <DismissibleNotice className="sheet-notice" kind="error" onDismiss={() => setError(null)} role="alert">
        {error}
      </DismissibleNotice>}
      {searching ? (
        results.length ? (
          <ul className="psearch-list" aria-busy={loading}>{results.map(row)}</ul>
        ) : (
          <p className="sheet-empty">
            {loading ? "Searching…" : `No Pokémon match${query.trim() ? ` “${query.trim()}”` : ""}. Check the spelling or clear the generation filter.`}
          </p>
        )
      ) : recent.length ? (
        <>
          <p className="sheet-section-label">Recently added</p>
          <ul className="psearch-list">{recent.map(row)}</ul>
        </>
      ) : (
        <p className="sheet-empty">Search by name or dex number. Tap a result to add it; this panel stays open so you can add more.</p>
      )}
    </Sheet>
  );
}
