import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { formatIdentifier } from "../lib/format";
import { errorMessage } from "../lib/errors";
import {
  analyzeTeam, calculateStats, exportShowdownTeam, parseShowdownTeams, STAT_KEYS, summarizeTeamBaseStats,
  type BaseStats, type Nature, type ShowdownSet, type StatKey, type StatValues, type TeamBaseStatSummary,
} from "../lib/teamBuilder";
import AnalysisSectionNav from "../components/AnalysisSectionNav";
import MatchupPopover, { formatMultiplier } from "../components/MatchupPopover";
import MovePicker, { type PickerMove } from "../components/MovePicker";
import PokemonSearchSheet, { type PokemonSummary } from "../components/PokemonSearchSheet";
import SaveStatus, { type SaveState } from "../components/SaveStatus";
import Sheet from "../components/Sheet";
import TypeHeatmap from "../components/TypeHeatmap";
import DismissibleNotice from "../components/DismissibleNotice";

type Team = { id: number; name: string; generation: number };
type Member = {
  id: number; slot: number; pokemon_id: number; nickname: string | null; level: number;
  nature_id: number | null; ability_id: number | null; item_id: number | null;
  ev_hp: number; ev_atk: number; ev_def: number; ev_spa: number; ev_spd: number; ev_spe: number;
  iv_hp: number; iv_atk: number; iv_def: number; iv_spa: number; iv_spd: number; iv_spe: number;
  moves: Array<number | null>;
};
type Pokemon = PokemonSummary;
type Type = { id: number; name: string };
type Move = PickerMove;
type Named = { id: number; name: string };
type NatureRow = Named & Nature;
type ComparisonMember = { member: Member; pokemon: Pokemon; types: number[] };
type EditorTab = "details" | "stats" | "moves";

const GENERATIONS = [3, 4, 5, 6, 7, 8, 9];
const STAT_LABELS: Record<StatKey, string> = {
  hp: "HP", atk: "Attack", def: "Defense", spa: "Sp. Atk", spd: "Sp. Def", spe: "Speed",
};
const TEAM_AVERAGE_LABELS: Record<StatKey, string> = {
  hp: "HP", atk: "Atk", def: "Def", spa: "SpA", spd: "SpD", spe: "Spe",
};
const EDITOR_TABS: Array<{ id: EditorTab; label: string }> = [
  { id: "details", label: "Details" },
  { id: "stats", label: "Stats" },
  { id: "moves", label: "Moves" },
];
const EV_PRESETS: Array<{ label: string; evs: Partial<StatValues> }> = [
  { label: "Physical sweeper", evs: { hp: 4, atk: 252, spe: 252 } },
  { label: "Special sweeper", evs: { hp: 4, spa: 252, spe: 252 } },
  { label: "Bulky (Def)", evs: { hp: 252, def: 252, spd: 4 } },
  { label: "Bulky (Sp. Def)", evs: { hp: 252, def: 4, spd: 252 } },
  { label: "Clear EVs", evs: {} },
];
// Only these columns are written when a set is edited. Slot and team are changed by their own actions.
const EDITABLE_FIELDS = [
  "nickname", "level", "nature_id", "ability_id", "item_id",
  "ev_hp", "ev_atk", "ev_def", "ev_spa", "ev_spd", "ev_spe",
  "iv_hp", "iv_atk", "iv_def", "iv_spa", "iv_spd", "iv_spe",
] as const;

function baseStats(mon: Pokemon): BaseStats {
  return { hp: mon.base_hp, atk: mon.base_atk, def: mon.base_def, spa: mon.base_spa, spd: mon.base_spd, spe: mon.base_spe };
}

function toIdentifier(value: string) {
  return value.toLowerCase().replace(/[.'’]/g, "").replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

function evTotal(member: Member) {
  return STAT_KEYS.reduce((sum, stat) => sum + member[`ev_${stat}`], 0);
}

export default function TeamBuilderPage() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamId, setTeamId] = useState<number | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [pokemon, setPokemon] = useState<Record<number, Pokemon>>({});
  const [types, setTypes] = useState<Type[]>([]);
  const [pokemonTypes, setPokemonTypes] = useState<Record<number, number[]>>({});
  const [comparisonTeamId, setComparisonTeamId] = useState<number | null>(null);
  const [comparisonMembers, setComparisonMembers] = useState<ComparisonMember[]>([]);
  const [comparisonLoading, setComparisonLoading] = useState(false);
  const [chart, setChart] = useState<Map<string, number>>(new Map());
  const [natures, setNatures] = useState<NatureRow[]>([]);
  const [abilities, setAbilities] = useState<Named[]>([]);
  const [availableAbilityIds, setAvailableAbilityIds] = useState<number[]>([]);
  const [items, setItems] = useState<Named[]>([]);
  const [moves, setMoves] = useState<Record<number, Move>>({});
  const [activeMember, setActiveMember] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorTab>("details");
  const [learnableMoves, setLearnableMoves] = useState<Move[]>([]);
  const [panel, setPanel] = useState<"build" | "analysis" | "import-export">("build");
  const [teamName, setTeamName] = useState("");
  const [renamingTeam, setRenamingTeam] = useState(false);
  const [editedTeamName, setEditedTeamName] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [recentPicks, setRecentPicks] = useState<Pokemon[]>([]);
  const [targetSlot, setTargetSlot] = useState<number | null>(null);
  const [showdownText, setShowdownText] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>({ status: "idle" });
  const [moveErrors, setMoveErrors] = useState<Record<number, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const membersRef = useRef<Member[]>([]);
  const pendingSaves = useRef(new Map<number, number>());
  const inflightSaves = useRef(0);
  const savedTimer = useRef<number | undefined>(undefined);
  const selectedTeam = teams.find((team) => team.id === teamId);
  membersRef.current = members;

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let active = true;
    async function load() {
      try {
        const [teamResult, typeResult, chartResult, natureResult, abilityResult, itemResult] = await Promise.all([
          supabase!.from("team").select("id,name,generation").order("updated_at", { ascending: false }),
          supabase!.from("type").select("id,name").order("id"),
          supabase!.from("type_effectiveness").select("attacking_type_id,defending_type_id,multiplier"),
          supabase!.from("nature").select("id,name,increased_stat,decreased_stat").order("name"),
          supabase!.from("ability").select("id,name").order("name"),
          supabase!.from("item").select("id,name").order("name"),
        ]);
        if (!active) return;
        const failed = [teamResult, typeResult, chartResult, natureResult, abilityResult, itemResult].find((result) => result.error);
        if (failed?.error) throw failed.error;
        const loadedTeams = (teamResult.data ?? []) as Team[];
        setTeams(loadedTeams);
        setTeamId(loadedTeams[0]?.id ?? null);
        setTypes((typeResult.data ?? []) as Type[]);
        setNatures((natureResult.data ?? []) as NatureRow[]);
        setAbilities((abilityResult.data ?? []) as Named[]);
        setItems((itemResult.data ?? []) as Named[]);
        setChart(new Map((chartResult.data ?? []).map((row) => {
          const value = row as { attacking_type_id: number; defending_type_id: number; multiplier: number | string };
          return [`${value.attacking_type_id}:${value.defending_type_id}`, Number(value.multiplier)];
        })));
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load team builder data.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    // Switching teams: save anything still waiting, and close the editor for the old team.
    flushAllPending();
    setEditorOpen(false);
    setSearchOpen(false);
    if (!supabase || teamId === null) { setMembers([]); setPokemon({}); setPokemonTypes({}); return; }
    let active = true;
    async function loadMembers() {
      try {
        const { data: memberRows, error: memberError } = await supabase!
          .from("team_member").select("*").eq("team_id", teamId).order("slot");
        if (memberError) throw memberError;
        const loaded = (memberRows ?? []).map((row) => ({ ...(row as Omit<Member, "moves">), moves: [] }));
        const ids = loaded.map((member) => member.pokemon_id);
        if (!ids.length) {
          if (active) { setMembers([]); setPokemon({}); setPokemonTypes({}); setMoves({}); }
          return;
        }
        const memberIds = loaded.map((member) => member.id);
        const [pokemonResult, typeResult, moveRowsResult] = await Promise.all([
          supabase!.from("pokemon").select("id,dex_number,name,form_name,sprite_url,base_hp,base_atk,base_def,base_spa,base_spd,base_spe").in("id", ids),
          supabase!.from("pokemon_type").select("pokemon_id,type_id").in("pokemon_id", ids),
          supabase!.from("team_member_move").select("team_member_id,slot,move_id").in("team_member_id", memberIds).order("slot"),
        ]);
        const failure = [pokemonResult, typeResult, moveRowsResult].find((result) => result.error);
        if (failure?.error) throw failure.error;
        const loadedPokemon = (pokemonResult.data ?? []) as Pokemon[];
        const moveRows = (moveRowsResult.data ?? []) as Array<{ team_member_id: number; slot: number; move_id: number }>;
        const nextMembers = loaded.map((member) => ({
          ...member,
          moves: moveRows.filter((move) => move.team_member_id === member.id)
            .reduce<Array<number | null>>((slots, move) => {
              slots[move.slot - 1] = move.move_id;
              return slots;
            }, [null, null, null, null]),
        }));
        const moveIds = [...new Set(moveRows.map((row) => row.move_id))];
        let moveData: Move[] = [];
        if (moveIds.length) {
          const { data, error: moveError } = await supabase!.from("move").select("id,name,type_id,damage_class,power,accuracy").in("id", moveIds);
          if (moveError) throw moveError;
          moveData = (data ?? []) as Move[];
        }
        if (!active) return;
        setMembers(nextMembers);
        setPokemon(Object.fromEntries(loadedPokemon.map((mon) => [mon.id, mon])));
        setPokemonTypes(Object.fromEntries(ids.map((id) => [
          id, ((typeResult.data ?? []) as Array<{ pokemon_id: number; type_id: number }>)
            .filter((row) => row.pokemon_id === id).map((row) => row.type_id),
        ])));
        setMoves(Object.fromEntries(moveData.map((move) => [move.id, move])));
        setActiveMember((current) => current && nextMembers.some((member) => member.id === current)
          ? current : nextMembers[0]?.id ?? null);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load this team's Pokémon.");
      }
    }
    void loadMembers();
    return () => { active = false; };
  }, [teamId]);

  // Save anything still waiting if the page is left.
  useEffect(() => () => flushAllPending(), []);

  useEffect(() => {
    if (comparisonTeamId === teamId) {
      setComparisonTeamId(null);
      return;
    }
    if (!supabase || comparisonTeamId === null) {
      setComparisonMembers([]);
      setComparisonLoading(false);
      return;
    }
    let active = true;
    async function loadComparison() {
      setComparisonLoading(true);
      setComparisonMembers([]);
      try {
        const { data: memberRows, error: memberError } = await supabase!
          .from("team_member").select("*").eq("team_id", comparisonTeamId).order("slot");
        if (memberError) throw memberError;
        const loadedMembers = (memberRows ?? []).map((row) => ({
          ...(row as Omit<Member, "moves">), moves: [],
        }));
        const ids = loadedMembers.map((member) => member.pokemon_id);
        if (!ids.length) {
          if (active) setComparisonMembers([]);
          return;
        }
        const [pokemonResult, typeResult] = await Promise.all([
          supabase!.from("pokemon").select("id,dex_number,name,form_name,sprite_url,base_hp,base_atk,base_def,base_spa,base_spd,base_spe").in("id", ids),
          supabase!.from("pokemon_type").select("pokemon_id,type_id").in("pokemon_id", ids),
        ]);
        const failure = [pokemonResult, typeResult].find((result) => result.error);
        if (failure?.error) throw failure.error;
        const pokemonById = new Map(((pokemonResult.data ?? []) as Pokemon[]).map((mon) => [mon.id, mon]));
        const typeRows = (typeResult.data ?? []) as Array<{ pokemon_id: number; type_id: number }>;
        const loadedComparison = loadedMembers.map((member) => {
          const mon = pokemonById.get(member.pokemon_id);
          if (!mon) throw new Error("A Pokémon on the comparison team could not be found.");
          return {
            member,
            pokemon: mon,
            types: typeRows.filter((row) => row.pokemon_id === mon.id).map((row) => row.type_id),
          };
        });
        if (active) setComparisonMembers(loadedComparison);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load the comparison team.");
      } finally {
        if (active) setComparisonLoading(false);
      }
    }
    void loadComparison();
    return () => { active = false; };
  }, [comparisonTeamId, teamId]);

  const selectedMember = members.find((member) => member.id === activeMember);
  const selectedPokemon = selectedMember ? pokemon[selectedMember.pokemon_id] : null;

  useEffect(() => {
    if (!supabase || !selectedMember || !selectedTeam || !editorOpen) { setLearnableMoves([]); return; }
    let active = true;
    async function loadMoves() {
      const { data: learnset, error: learnsetError } = await supabase!
        .from("pokemon_move").select("move_id,learn_method").eq("pokemon_id", selectedMember!.pokemon_id)
        .eq("generation", selectedTeam!.generation);
      if (learnsetError) { if (active) setError(learnsetError.message); return; }
      const learnsetRows = (learnset ?? []) as Array<{ move_id: number; learn_method: string }>;
      const methodsByMove = new Map<number, string[]>();
      for (const row of learnsetRows) {
        const methods = methodsByMove.get(row.move_id) ?? [];
        if (!methods.includes(row.learn_method)) methods.push(row.learn_method);
        methodsByMove.set(row.move_id, methods);
      }
      const ids = [...methodsByMove.keys()];
      if (!ids.length) { if (active) setLearnableMoves([]); return; }
      const { data, error: movesError } = await supabase!.from("move")
        .select("id,name,type_id,damage_class,power,accuracy").in("id", ids).order("name");
      if (!active) return;
      if (movesError) setError(movesError.message);
      else setLearnableMoves(((data ?? []) as Move[]).map((move) => ({
        ...move,
        learnMethods: methodsByMove.get(move.id) ?? [],
      })));
    }
    void loadMoves();
    return () => { active = false; };
  }, [selectedMember?.id, selectedMember?.pokemon_id, selectedTeam?.generation, editorOpen]);

  useEffect(() => {
    if (!supabase || !selectedMember || !editorOpen) { setAvailableAbilityIds([]); return; }
    let active = true;
    async function loadAbilities() {
      const { data, error: abilityError } = await supabase!.from("pokemon_ability")
        .select("ability_id").eq("pokemon_id", selectedMember!.pokemon_id);
      if (!active) return;
      if (abilityError) setError(abilityError.message);
      else setAvailableAbilityIds([...new Set((data ?? []).map((row) => (row as { ability_id: number }).ability_id))]);
    }
    void loadAbilities();
    return () => { active = false; };
  }, [selectedMember?.id, selectedMember?.pokemon_id, editorOpen]);

  useEffect(() => {
    if (panel === "import-export") setShowdownText(buildExport());
  }, [panel, members, pokemon, moves, natures, items, abilities]);

  useEffect(() => {
    // Moves picked for one Pokémon do not carry over to the next one.
    setMoveErrors({});
  }, [activeMember, editorOpen]);

  function buildExport() {
    return exportShowdownTeam(members.map((member) => {
      const mon = pokemon[member.pokemon_id];
      const nature = natures.find((row) => row.id === member.nature_id);
      const ability = abilities.find((row) => row.id === member.ability_id);
      const item = items.find((row) => row.id === member.item_id);
      return {
        pokemon: mon?.name ?? "Unknown", nickname: member.nickname, item: item ? formatIdentifier(item.name) : null,
        ability: ability ? formatIdentifier(ability.name) : null, level: member.level,
        nature: nature ? formatIdentifier(nature.name) : null,
        evs: Object.fromEntries(STAT_KEYS.map((stat) => [stat, member[`ev_${stat}`]])) as StatValues,
        ivs: Object.fromEntries(STAT_KEYS.map((stat) => [stat, member[`iv_${stat}`]])) as StatValues,
        moves: member.moves.map((id) => id ? moves[id]?.name : undefined)
          .filter((name): name is string => Boolean(name)).map(formatIdentifier),
      };
    }));
  }

  // ---------------------------------------------------------------- saving

  /** Runs a save, keeping the status line (saving / saved / failed with retry) up to date. */
  async function runSave(task: () => Promise<void>, retry: () => void, onError?: (message: string) => void) {
    window.clearTimeout(savedTimer.current);
    inflightSaves.current += 1;
    setSaveState({ status: "saving" });
    try {
      await task();
      inflightSaves.current -= 1;
      if (inflightSaves.current === 0 && pendingSaves.current.size === 0) {
        setSaveState({ status: "saved" });
        savedTimer.current = window.setTimeout(() => setSaveState({ status: "idle" }), 2500);
      }
    } catch (saveError) {
      inflightSaves.current -= 1;
      const text = errorMessage(saveError, "Could not save your changes.");
      onError?.(text);
      setSaveState({ status: "error", message: text, inline: Boolean(onError), retry });
    }
  }

  async function persistMember(member: Member) {
    if (!supabase) return;
    const values = Object.fromEntries(EDITABLE_FIELDS.map((field) => [field, member[field]]));
    const { error: updateError } = await supabase.from("team_member").update(values).eq("id", member.id);
    if (updateError) throw updateError;
  }

  function flushSave(memberId: number): Promise<void> {
    const member = membersRef.current.find((entry) => entry.id === memberId);
    if (!member) {
      setSaveState({ status: "idle" });
      return Promise.resolve();
    }
    return runSave(() => persistMember(member), () => void flushSave(memberId));
  }

  /** Waits briefly after the last change, then saves the whole set once. */
  function queueSave(memberId: number, delay = 400) {
    const existing = pendingSaves.current.get(memberId);
    if (existing !== undefined) window.clearTimeout(existing);
    window.clearTimeout(savedTimer.current);
    setSaveState({ status: "saving" });
    const timer = window.setTimeout(() => {
      pendingSaves.current.delete(memberId);
      void flushSave(memberId);
    }, delay);
    pendingSaves.current.set(memberId, timer);
  }

  function flushAllPending() {
    const ids = [...pendingSaves.current.keys()];
    for (const timer of pendingSaves.current.values()) window.clearTimeout(timer);
    pendingSaves.current.clear();
    for (const id of ids) void flushSave(id);
  }

  function editMember(id: number, patch: Partial<Member>) {
    setMembers((current) => current.map((member) => member.id === id ? { ...member, ...patch } : member));
  }

  function changeMember(id: number, patch: Partial<Member>, delay = 400) {
    editMember(id, patch);
    queueSave(id, delay);
  }

  function closeEditor() {
    flushAllPending();
    setEditorOpen(false);
  }

  function openEditor(memberId: number) {
    setActiveMember(memberId);
    setEditorOpen(true);
  }

  // ---------------------------------------------------------------- team actions

  async function createTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !teamName.trim()) return;
    setSaving(true); setError(null);
    try {
      const { data, error: insertError } = await supabase.from("team")
        .insert({ name: teamName.trim() }).select("id,name,generation").single();
      if (insertError) throw insertError;
      const team = data as Team;
      setTeams((current) => [team, ...current]); setTeamId(team.id); setTeamName("");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not create team.");
    } finally { setSaving(false); }
  }

  async function renameTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !selectedTeam || !editedTeamName.trim()) return;
    setSaving(true); setError(null);
    try {
      const name = editedTeamName.trim();
      const { error: updateError } = await supabase.from("team").update({ name }).eq("id", selectedTeam.id);
      if (updateError) throw updateError;
      setTeams((current) => current.map((team) => team.id === selectedTeam.id ? { ...team, name } : team));
      setRenamingTeam(false);
      setMessage(`Renamed team to "${name}".`);
    } catch (renameError) {
      setError(renameError instanceof Error ? renameError.message : "Could not rename team.");
    } finally { setSaving(false); }
  }

  async function deleteTeam() {
    if (!supabase || !selectedTeam || saving) return;
    if (!window.confirm(`Delete "${selectedTeam.name}" and all of its Pokémon? This cannot be undone.`)) return;
    setSaving(true); setError(null); setMessage(null);
    try {
      const { error: deleteError } = await supabase.from("team").delete().eq("id", selectedTeam.id);
      if (deleteError) throw deleteError;
      const remainingTeams = teams.filter((team) => team.id !== selectedTeam.id);
      setTeams(remainingTeams);
      setTeamId(remainingTeams[0]?.id ?? null);
      if (comparisonTeamId === selectedTeam.id) {
        setComparisonTeamId(null);
        setComparisonMembers([]);
      }
      setRenamingTeam(false);
      setMessage(`Deleted "${selectedTeam.name}".`);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete team.");
    } finally { setSaving(false); }
  }

  async function loadPokemonTypes(id: number) {
    if (pokemonTypes[id]) return pokemonTypes[id];
    const { data, error: queryError } = await supabase!.from("pokemon_type").select("type_id").eq("pokemon_id", id).order("slot");
    if (queryError) throw queryError;
    const result = (data ?? []).map((row) => (row as { type_id: number }).type_id);
    setPokemonTypes((current) => ({ ...current, [id]: result }));
    return result;
  }

  /** Adds a Pokémon from the search sheet. Resolves to an error message, or null on success. */
  async function addPokemon(mon: Pokemon): Promise<string | null> {
    if (!supabase || teamId === null) return "Choose or create a team first.";
    if (members.length >= 6) return "This team is full. Remove a Pokémon to add another.";
    try {
      const occupied = new Set(members.map((member) => member.slot));
      const slot = targetSlot !== null && !occupied.has(targetSlot)
        ? targetSlot : [1, 2, 3, 4, 5, 6].find((value) => !occupied.has(value));
      if (slot === undefined) return "This team is full. Remove a Pokémon to add another.";
      const { data, error: insertError } = await supabase.from("team_member")
        .insert({ team_id: teamId, slot, pokemon_id: mon.id }).select("*").single();
      if (insertError) throw insertError;
      await loadPokemonTypes(mon.id);
      setPokemon((current) => ({ ...current, [mon.id]: mon }));
      setMembers((current) => [...current, { ...(data as Omit<Member, "moves">), moves: [null, null, null, null] }].sort((a, b) => a.slot - b.slot));
      setActiveMember((data as Member).id);
      setTargetSlot(null);
      setRecentPicks((current) => [mon, ...current.filter((entry) => entry.id !== mon.id)].slice(0, 8));
      if (members.length + 1 >= 6) {
        setSearchOpen(false);
        setMessage(`${formatIdentifier(mon.name)} added. Your team is full.`);
      }
      return null;
    } catch (saveError) {
      return errorMessage(saveError, "Could not add Pokémon.");
    }
  }

  async function removeMember(member: Member) {
    if (!supabase) return;
    if (!window.confirm(`Remove ${formatIdentifier(pokemon[member.pokemon_id]?.name ?? "Pokémon")} from this team?`)) return;
    const pending = pendingSaves.current.get(member.id);
    if (pending !== undefined) {
      window.clearTimeout(pending);
      pendingSaves.current.delete(member.id);
    }
    const { error: deleteError } = await supabase.from("team_member").delete().eq("id", member.id);
    if (deleteError) { setError(deleteError.message); return; }
    setMembers((current) => current.filter((entry) => entry.id !== member.id));
    if (activeMember === member.id) {
      setActiveMember(members.find((entry) => entry.id !== member.id)?.id ?? null);
      setEditorOpen(false);
    }
    setSaveState({ status: "idle" });
  }

  async function moveMember(member: Member, destinationSlot: number) {
    if (!supabase || !selectedTeam || member.slot === destinationSlot || saving) return;
    setSaving(true); setError(null); setMessage(null);
    const destination = members.find((entry) => entry.slot === destinationSlot);
    try {
      if (destination) {
        const occupiedSlots = new Set(members.map((entry) => entry.slot));
        const temporarySlot = [1, 2, 3, 4, 5, 6].find((slot) => !occupiedSlots.has(slot));
        if (temporarySlot !== undefined) {
          const updateSlot = async (memberId: number, slot: number) => {
            const { error: updateError } = await supabase!.from("team_member").update({ slot })
              .eq("id", memberId).eq("team_id", selectedTeam.id).select("id").single();
            if (updateError) throw updateError;
          };
          await updateSlot(member.id, temporarySlot);
          try {
            await updateSlot(destination.id, member.slot);
            await updateSlot(member.id, destinationSlot);
          } catch (swapError) {
            try {
              await updateSlot(destination.id, destination.slot);
              await updateSlot(member.id, member.slot);
            } catch (rollbackError) {
              throw new Error(`Swap failed and could not be rolled back. Reload the page before editing this team. ${rollbackError instanceof Error ? rollbackError.message : ""}`);
            }
            throw swapError;
          }
        } else {
          const { error: swapError } = await supabase.rpc("swap_team_member_slots", {
            p_team_id: selectedTeam.id,
            p_first_slot: member.slot,
            p_second_slot: destinationSlot,
          });
          if (swapError) {
            throw new Error(`Could not swap full-team slots. Check that the database migration was applied: db/migrations/20261123_team_slot_swap.sql. ${swapError.message}`);
          }
        }
        setMembers((current) => current.map((entry) => entry.id === member.id
          ? { ...entry, slot: destinationSlot }
          : entry.id === destination.id ? { ...entry, slot: member.slot } : entry).sort((a, b) => a.slot - b.slot));
        setMessage(`Swapped slots ${member.slot} and ${destinationSlot}.`);
      } else {
        const { error: moveError } = await supabase.from("team_member")
          .update({ slot: destinationSlot }).eq("id", member.id).eq("team_id", selectedTeam.id);
        if (moveError) throw moveError;
        setMembers((current) => current.map((entry) => entry.id === member.id
          ? { ...entry, slot: destinationSlot } : entry).sort((a, b) => a.slot - b.slot));
        setMessage(`Moved ${formatIdentifier(pokemon[member.pokemon_id]?.name ?? "Pokémon")} to slot ${destinationSlot}.`);
      }
      setActiveMember(member.id);
    } catch (moveError) {
      setError(moveError instanceof Error ? moveError.message : "Could not move Pokémon to that slot.");
    } finally { setSaving(false); }
  }

  function selectOpenSlot(slot: number) {
    setTargetSlot(slot);
    setError(null);
    setSearchOpen(true);
  }

  async function setMemberMove(member: Member, slot: number, moveId: number | null) {
    if (!supabase) return;
    setMoveErrors((current) => ({ ...current, [slot]: undefined }));
    const selected = moveId ? learnableMoves.find((move) => move.id === moveId) : undefined;
    const attempt = () => void setMemberMove(member, slot, moveId);
    await runSave(async () => {
      if (moveId) {
        const { error: moveError } = await supabase!.from("team_member_move")
          .upsert({ team_member_id: member.id, slot: slot + 1, move_id: moveId });
        if (moveError) throw moveError;
      } else {
        const { error: deleteError } = await supabase!.from("team_member_move")
          .delete().eq("team_member_id", member.id).eq("slot", slot + 1);
        if (deleteError) throw deleteError;
      }
      if (selected) setMoves((current) => ({ ...current, [selected.id]: selected }));
      setMembers((current) => current.map((entry) => entry.id === member.id
        ? { ...entry, moves: entry.moves.map((id, index) => index === slot ? moveId : id) }
        : entry));
    }, attempt, (text) => setMoveErrors((current) => ({ ...current, [slot]: `Couldn’t save this move: ${text}` })));
  }

  async function changeGeneration(generation: number) {
    if (!supabase || !selectedTeam) return;
    setError(null);
    setMessage(null);
    const { error: updateError } = await supabase.from("team").update({ generation }).eq("id", selectedTeam.id);
    if (updateError) setError(updateError.message);
    else {
      setTeams((current) => current.map((team) => team.id === selectedTeam.id ? { ...team, generation } : team));
      if (!members.length) return;
      const { data, error: learnsetError } = await supabase.from("pokemon_move").select("pokemon_id,move_id")
        .in("pokemon_id", members.map((member) => member.pokemon_id)).eq("generation", generation);
      if (learnsetError) { setError(learnsetError.message); return; }
      const learned = new Set((data ?? []).map((row) => `${(row as { pokemon_id: number }).pokemon_id}:${(row as { move_id: number }).move_id}`));
      let removedCount = 0;
      const updates = members.map(async (member) => {
        const invalid = member.moves.map((id, slot) => ({ id, slot })).filter(({ id }) => id !== null
          && !learned.has(`${member.pokemon_id}:${id}`));
        if (!invalid.length) return;
        removedCount += invalid.length;
        for (const move of invalid) {
          const { error: deleteError } = await supabase!.from("team_member_move").delete()
            .eq("team_member_id", member.id).eq("slot", move.slot + 1);
          if (deleteError) throw deleteError;
        }
        editMember(member.id, {
          moves: member.moves.map((id) => id !== null
            && !learned.has(`${member.pokemon_id}:${id}`) ? null : id)
        });
      });
      try { await Promise.all(updates); }
      catch (moveError) { setError(moveError instanceof Error ? moveError.message : "Could not remove moves unavailable in this generation."); }
      if (removedCount) setMessage(`Removed ${removedCount} move${removedCount === 1 ? "" : "s"} not learnable in Gen ${generation}.`);
    }
  }

  async function importShowdown(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || teamId === null) return;
    let sets: ShowdownSet[];
    try { sets = parseShowdownTeams(showdownText); }
    catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Could not parse the Showdown text.");
      return;
    }
    if (!sets.length || sets.length + members.length > 6) {
      setError(`There are only ${6 - members.length} open team slots. Remove Pokémon or import fewer sets.`); return;
    }
    setSaving(true); setError(null); setMessage(null);
    const warnings: string[] = [];
    const currentMembers = [...members];
    try {
      for (const set of sets) {
        const identifier = toIdentifier(set.species);
        const { data: found, error: findError } = await supabase.from("pokemon")
          .select("id,dex_number,name,form_name,sprite_url,base_hp,base_atk,base_def,base_spa,base_spd,base_spe")
          .ilike("name", identifier).limit(1).maybeSingle();
        if (findError) throw findError;
        if (!found) throw new Error(`Pokémon "${set.species}" was not found.`);
        const mon = found as Pokemon;
        const [nature, ability, item] = await Promise.all([
          set.nature ? supabase.from("nature").select("id").ilike("name", toIdentifier(set.nature)).maybeSingle() : Promise.resolve({ data: null, error: null }),
          set.ability ? supabase.from("ability").select("id").ilike("name", toIdentifier(set.ability)).maybeSingle() : Promise.resolve({ data: null, error: null }),
          set.item ? supabase.from("item").select("id").ilike("name", toIdentifier(set.item)).maybeSingle() : Promise.resolve({ data: null, error: null }),
        ]);
        const lookupFailure = [nature, ability, item].find((result) => result.error);
        if (lookupFailure?.error) throw lookupFailure.error;
        if (set.nature && !nature.data) warnings.push(`Unknown nature "${set.nature}" on ${set.name}.`);
        if (set.ability && !ability.data) warnings.push(`Unknown ability "${set.ability}" on ${set.name}.`);
        if (set.item && !item.data) warnings.push(`Unknown item "${set.item}" on ${set.name}.`);
        const occupied = new Set(currentMembers.map((member) => member.slot));
        const slot = [1, 2, 3, 4, 5, 6].find((value) => !occupied.has(value));
        if (slot === undefined) throw new Error("The team has no open slots.");
        const evs = Object.fromEntries(STAT_KEYS.map((stat) => [`ev_${stat}`, Math.min(252, Math.max(0, set.evs[stat] ?? 0))]));
        const ivs = Object.fromEntries(STAT_KEYS.map((stat) => [`iv_${stat}`, Math.min(31, Math.max(0, set.ivs[stat] ?? 31))]));
        const { data: inserted, error: insertError } = await supabase.from("team_member").insert({
          team_id: teamId, slot, pokemon_id: mon.id, nickname: set.name === set.species ? null : set.name,
          level: Math.min(100, Math.max(1, set.level)), nature_id: nature.data?.id ?? null,
          ability_id: ability.data?.id ?? null, item_id: item.data?.id ?? null, ...evs, ...ivs,
        }).select("*").single();
        if (insertError) throw insertError;
        const member: Member = { ...(inserted as Omit<Member, "moves">), moves: [null, null, null, null] };
        currentMembers.push(member);
        setPokemon((current) => ({ ...current, [mon.id]: mon }));
        await loadPokemonTypes(mon.id);
        const { data: learnset, error: learnError } = await supabase.from("pokemon_move").select("move_id")
          .eq("pokemon_id", mon.id).eq("generation", selectedTeam?.generation);
        if (learnError) throw learnError;
        const learnableIds = (learnset ?? []).map((row) => (row as { move_id: number }).move_id);
        const { data: candidates, error: moveError } = await supabase.from("move").select("id,name,type_id,damage_class,power,accuracy").in("id", learnableIds);
        if (moveError) throw moveError;
        const normalized = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");
        const byName = new Map(((candidates ?? []) as Move[]).map((move) => [normalized(move.name), move]));
        const selectedMoves = set.moves.map((name) => byName.get(normalized(name))).filter((move): move is Move => Boolean(move)).slice(0, 4);
        const skippedMoves = set.moves.filter((name) => !byName.has(normalized(name)));
        if (skippedMoves.length) warnings.push(`${set.name}: skipped unavailable moves ${skippedMoves.join(", ")}.`);
        if (selectedMoves.length) {
          const { error: addMovesError } = await supabase.from("team_member_move").insert(
            selectedMoves.map((move, moveIndex) => ({ team_member_id: member.id, slot: moveIndex + 1, move_id: move.id })),
          );
          if (addMovesError) throw addMovesError;
          selectedMoves.forEach((move, moveIndex) => { member.moves[moveIndex] = move.id; });
          setMoves((current) => ({ ...current, ...Object.fromEntries(selectedMoves.map((move) => [move.id, move])) }));
        }
      }
      setMembers(currentMembers.sort((a, b) => a.slot - b.slot));
      setActiveMember(currentMembers[currentMembers.length - 1]?.id ?? null);
      setMessage(`Imported ${sets.length} set${sets.length === 1 ? "" : "s"}.`
        + (warnings.length ? ` ${warnings.join(" ")}` : ""));
    } catch (importError) {
      setMembers(currentMembers.sort((a, b) => a.slot - b.slot));
      setActiveMember(currentMembers[currentMembers.length - 1]?.id ?? null);
      setError(importError instanceof Error ? importError.message : "Could not import team.");
    } finally { setSaving(false); }
  }

  const analysisMembers = useMemo(() => members.flatMap((member) => {
    const mon = pokemon[member.pokemon_id];
    if (!mon) return [];
    const nature = natures.find((row) => row.id === member.nature_id);
    const speed = calculateStats(baseStats(mon), member.level,
      Object.fromEntries(STAT_KEYS.map((stat) => [stat, member[`ev_${stat}`]])) as StatValues,
      Object.fromEntries(STAT_KEYS.map((stat) => [stat, member[`iv_${stat}`]])) as StatValues, nature ?? null).spe;
    return [{
      name: member.nickname || formatIdentifier(mon.name), types: pokemonTypes[mon.id] ?? [], speed,
      moveTypes: member.moves.map((id) => id ? moves[id]?.type_id : undefined)
        .filter((id): id is number => id !== undefined)
    }];
  }), [members, pokemon, natures, pokemonTypes, moves]);
  const analysis = useMemo(() => analyzeTeam(analysisMembers, types.map((type) => type.id), chart),
    [analysisMembers, types, chart]);

  const [creatingTeam, setCreatingTeam] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <main className="page">
      <section className="page-heading">
        <div>
          <h1>Team builder</h1>
        </div>
      </section>
      {error && <DismissibleNotice kind="error" onDismiss={() => setError(null)} role="alert">{error}</DismissibleNotice>}
      {message && <DismissibleNotice kind="success" onDismiss={() => setMessage(null)} role="status">{message}</DismissibleNotice>}
      <section className="team-workspace">
        <aside className="team-sidebar">
          <div className="team-sidebar-heading">
            <h2>Your teams</h2>
            <button aria-expanded={creatingTeam} className="button secondary compact-button"
              onClick={() => setCreatingTeam((open) => !open)} type="button">
              {creatingTeam ? "Cancel" : "+ New"}
            </button>
          </div>
          {loading ? <p className="muted">Loading teams…</p> : teams.length === 0
            ? <p className="muted small-copy">No teams yet. Give your first lineup a name.</p>
            : <div className="team-list">{teams.map((team) => (
              <button aria-pressed={teamId === team.id}
                className={`team-list-item${teamId === team.id ? " selected" : ""}`} key={team.id}
                onClick={() => { setError(null); setTeamId(team.id); }} type="button">
                <span className="team-list-name">{team.name}</span>
                <span className="team-gen-badge">Gen {team.generation}</span>
              </button>
            ))}</div>}
          {(creatingTeam || (!loading && teams.length === 0)) && (
            <form className="create-team-form" onSubmit={createTeam}>
              <label className="visually-hidden" htmlFor="team-name">Team name</label>
              <input autoFocus id="team-name" maxLength={60} onChange={(event) => setTeamName(event.target.value)}
                placeholder="e.g. Kanto favorites" required value={teamName} />
              <button className="button primary full" disabled={saving} type="submit">Create team</button>
            </form>
          )}
        </aside>
        <section className="roster-panel">
          {selectedTeam ? <>
            <div className="roster-heading">
              <div className="roster-title">
                {renamingTeam ? <form className="rename-team-form" onSubmit={(event) => void renameTeam(event)}>
                  <input aria-label="Team name" autoFocus maxLength={60}
                    onChange={(event) => setEditedTeamName(event.target.value)} required value={editedTeamName} />
                  <button className="button primary" disabled={saving} type="submit">Save</button>
                  <button className="button secondary" disabled={saving} onClick={() => setRenamingTeam(false)} type="button">Cancel</button>
                </form> : <>
                  <div className="team-name-row">
                    <h2>{selectedTeam.name}</h2>
                    <div className="team-menu">
                      <button aria-expanded={menuOpen} aria-haspopup="menu" aria-label="Team options"
                        className="team-menu-button" onClick={() => setMenuOpen((open) => !open)}
                        onKeyDown={(event) => event.key === "Escape" && setMenuOpen(false)} type="button">⋯</button>
                      {menuOpen && <>
                        <div className="mp-backdrop" onClick={() => setMenuOpen(false)} />
                        <div className="team-menu-list" role="menu">
                          <button role="menuitem" type="button" onClick={() => {
                            setMenuOpen(false);
                            setEditedTeamName(selectedTeam.name);
                            setRenamingTeam(true);
                          }}>Rename</button>
                          <button className="danger-text" role="menuitem" type="button" onClick={() => {
                            setMenuOpen(false);
                            void deleteTeam();
                          }}>Delete team</button>
                        </div>
                      </>}
                    </div>
                  </div>
                  <div className="slot-pips" role="img" aria-label={`${members.length} of 6 slots filled`}>
                    {Array.from({ length: 6 }, (_, index) => <i className={index < members.length ? "filled" : ""} key={index} />)}
                    <span>{members.length} / 6</span>
                  </div>
                </>}
              </div>
              <label className="generation-control">Moves from
                <select aria-label="Move generation" value={selectedTeam.generation}
                  onChange={(event) => void changeGeneration(Number(event.target.value))}>
                  {GENERATIONS.map((generation) => <option key={generation} value={generation}>Gen {generation}</option>)}
                </select>
              </label>
            </div>
            <div className="team-tabs" role="tablist" aria-label="Team sections">
              {([["build", "Build"], ["analysis", "Analysis"], ["import-export", "Import / Export"]] as const).map(([key, label]) =>
                <button aria-selected={panel === key} className={panel === key ? "active" : ""}
                  key={key} onClick={() => setPanel(key)} role="tab">{label}</button>)}
            </div>
            {panel === "build" ? <>
              <div className="roster-grid">
                {Array.from({ length: 6 }, (_, index) => {
                  const member = members.find((entry) => entry.slot === index + 1);
                  const mon = member ? pokemon[member.pokemon_id] : null;
                  return <article className={`roster-slot${member ? " filled" : ""}${member?.id === activeMember ? " active-slot" : ""}`}
                    draggable={Boolean(member) && !saving}
                    key={index}
                    onDragStart={(event) => {
                      if (!member) return;
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", String(member.id));
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const memberId = Number(event.dataTransfer.getData("text/plain"));
                      const dragged = members.find((entry) => entry.id === memberId);
                      if (dragged) void moveMember(dragged, index + 1);
                    }}>
                    <span className="slot-number">0{index + 1}</span>
                    <button className="roster-slot-select" type="button"
                      aria-haspopup="dialog"
                      aria-label={member ? `Edit ${member.nickname || formatIdentifier(mon?.name ?? "Pokémon")}, slot ${index + 1}` : `Add a Pokémon to slot ${index + 1}`}
                      onClick={() => member ? openEditor(member.id) : selectOpenSlot(index + 1)}>
                      {member && mon ? <>
                        {mon.sprite_url && <img alt="" src={mon.sprite_url} />}
                        <h3>{member.nickname || formatIdentifier(mon.name)}</h3>
                        <p>#{String(mon.dex_number).padStart(3, "0")} · Lv. {member.level}</p>
                      </> : <><span className="slot-plus">+</span></>}
                    </button>
                  </article>;
                })}
              </div>
              {/* {members.length < 6 && <button className="button secondary add-pokemon-button" onClick={() => {
                setTargetSlot(null);
                setError(null);
                setSearchOpen(true);
              }} type="button">+ Add a Pokémon</button>} */}
              {members.length > 0 && <p className="muted small-copy roster-hint">Tap a Pokémon to edit its set.</p>}
            </> : panel === "analysis" ? <TeamAnalysis analysis={analysis} types={types} members={members}
              pokemon={pokemon} pokemonTypes={pokemonTypes} chart={chart}
              team={selectedTeam} teams={teams} comparisonTeamId={comparisonTeamId}
              comparisonMembers={comparisonMembers} comparisonLoading={comparisonLoading}
              onComparisonChange={(id) => {
                setError(null);
                setComparisonMembers([]);
                setComparisonLoading(Boolean(id));
                setComparisonTeamId(id ? Number(id) : null);
              }} /> : <section className="showdown-panel">
              <h3>Showdown-style team text</h3>
              <p className="muted small-copy">Import sets into open slots. Moves unavailable to that Pokémon in the selected generation are skipped.</p>
              <form onSubmit={importShowdown}>
                <textarea aria-label="Showdown team text" onChange={(event) => setShowdownText(event.target.value)}
                  placeholder={"Pikachu @ Light Ball\nAbility: Static\nLevel: 50\nTimid Nature\nEVs: 4 HP / 252 SpA / 252 Spe\n- Thunderbolt\n- Volt Switch"} value={showdownText} />
                <div className="showdown-actions">
                  <button className="button primary" disabled={saving} type="submit">Import sets</button>
                  <button className="button secondary" onClick={() => setShowdownText(buildExport())} type="button">Refresh export</button>
                </div>
              </form>
            </section>}
          </> : <div className="empty-state team-empty"><span className="empty-icon">✳</span>
            <h2>Your next team starts here</h2><p>Create a team to save your first lineup.</p></div>}
        </section>
      </section>

      <PokemonSearchSheet
        knownTypes={pokemonTypes}
        onClose={() => { setSearchOpen(false); setTargetSlot(null); }}
        onPick={addPokemon}
        open={searchOpen && selectedTeam !== undefined}
        openSlots={6 - members.length}
        recent={recentPicks}
        slot={targetSlot}
        types={types}
      />

      {selectedTeam && (
        <SetEditorSheet
          abilityOptions={abilities.filter((ability) => availableAbilityIds.includes(ability.id))}
          busy={saving}
          generation={selectedTeam.generation}
          items={items}
          learnableMoves={learnableMoves}
          member={selectedMember}
          members={members}
          moveErrors={moveErrors}
          moves={moves}
          natures={natures}
          onChange={(patch, delay) => selectedMember && changeMember(selectedMember.id, patch, delay)}
          onClose={closeEditor}
          onMoveToSlot={(slot) => selectedMember && void moveMember(selectedMember, slot)}
          onRemove={() => selectedMember && void removeMember(selectedMember)}
          onSelectMember={(id) => { flushAllPending(); setActiveMember(id); }}
          onSetMove={(slot, moveId) => selectedMember && void setMemberMove(selectedMember, slot, moveId)}
          onTabChange={setEditorTab}
          open={editorOpen && Boolean(selectedMember)}
          pokemon={selectedPokemon}
          saveState={saveState}
          tab={editorTab}
          types={types}
        />
      )}
    </main>
  );
}

// ---------------------------------------------------------------------------
// Set editor: side drawer on desktop, bottom sheet on phones
// ---------------------------------------------------------------------------

type EditorProps = {
  open: boolean;
  onClose: () => void;
  tab: EditorTab;
  onTabChange: (tab: EditorTab) => void;
  member: Member | undefined;
  pokemon: Pokemon | null | undefined;
  members: Member[];
  onSelectMember: (id: number) => void;
  generation: number;
  types: Type[];
  natures: NatureRow[];
  abilityOptions: Named[];
  items: Named[];
  learnableMoves: Move[];
  moves: Record<number, Move>;
  saveState: SaveState;
  moveErrors: Record<number, string | undefined>;
  busy: boolean;
  onChange: (patch: Partial<Member>, delay?: number) => void;
  onSetMove: (slot: number, moveId: number | null) => void;
  onMoveToSlot: (slot: number) => void;
  onRemove: () => void;
};

function SetEditorSheet(props: EditorProps) {
  const {
    open, onClose, tab, onTabChange, member, pokemon, members, onSelectMember, generation, types,
    natures, abilityOptions, items, learnableMoves, moves, saveState, moveErrors,
    onChange, onSetMove, onRemove,
  } = props;
  const [saveNoticeDismissed, setSaveNoticeDismissed] = useState(false);

  useEffect(() => {
    setSaveNoticeDismissed(false);
  }, [saveState]);
  if (!member || !pokemon) return null;

  const position = members.findIndex((entry) => entry.id === member.id);
  const previous = members[position - 1];
  const next = members[position + 1];
  const nature = natures.find((entry) => entry.id === member.nature_id) ?? null;
  const name = member.nickname || formatIdentifier(pokemon.name);

  return (
    <Sheet
      actions={<>
        <button aria-label="Previous Pokémon" className="sheet-icon-button" disabled={!previous}
          onClick={() => previous && onSelectMember(previous.id)} type="button">‹</button>
        <button aria-label="Next Pokémon" className="sheet-icon-button" disabled={!next}
          onClick={() => next && onSelectMember(next.id)} type="button">›</button>
      </>}
      onClose={onClose}
      open={open}
      subtitle={<>Slot {member.slot} · <SaveStatus state={saveState} /></>}
      title={name}
      toolbar={
        <div aria-label="Set sections" className="pd-seg sheet-tabs" role="tablist">
          {EDITOR_TABS.map((item) => (
            <button
              aria-controls={`set-panel-${item.id}`}
              aria-selected={tab === item.id}
              className={tab === item.id ? "active" : ""}
              id={`set-tab-${item.id}`}
              key={item.id}
              onClick={() => onTabChange(item.id)}
              role="tab"
              type="button"
            >{item.label}</button>
          ))}
        </div>
      }
      variant="drawer"
    >
      {saveState.status === "error" && !saveState.inline && !saveNoticeDismissed && (
        <DismissibleNotice className="sheet-notice" kind="error" onDismiss={() => setSaveNoticeDismissed(true)} role="alert">
          <p>Your last change wasn’t saved: {saveState.message}</p>
          <button className="button secondary" onClick={saveState.retry} type="button">Try again</button>
        </DismissibleNotice>
      )}

      {tab === "details" && (
        <div aria-labelledby="set-tab-details" id="set-panel-details" role="tabpanel">
          <div className="editor-fields">
            <label>Nickname<input maxLength={30}
              onChange={(event) => onChange({ nickname: event.target.value || null }, 700)}
              placeholder={formatIdentifier(pokemon.name)} value={member.nickname ?? ""} /></label>
            <label>Level<input max={100} min={1}
              onChange={(event) => onChange({ level: Math.min(100, Math.max(1, Number(event.target.value) || 1)) }, 600)}
              type="number" value={member.level} /></label>
            <label>Nature<select value={member.nature_id ?? ""}
              onChange={(event) => onChange({ nature_id: event.target.value ? Number(event.target.value) : null }, 60)}>
              <option value="">Hardy (neutral)</option>
              {natures.map((entry) => <option key={entry.id} value={entry.id}>
                {formatIdentifier(entry.name)}
                {entry.increased_stat && entry.decreased_stat
                  ? ` (+${TEAM_AVERAGE_LABELS[entry.increased_stat as StatKey]} −${TEAM_AVERAGE_LABELS[entry.decreased_stat as StatKey]})`
                  : " (neutral)"}
              </option>)}
            </select></label>
            <label>Ability<select value={member.ability_id ?? ""}
              onChange={(event) => onChange({ ability_id: event.target.value ? Number(event.target.value) : null }, 60)}>
              <option value="">Choose ability</option>
              {abilityOptions.map((ability) => <option key={ability.id} value={ability.id}>{formatIdentifier(ability.name)}</option>)}
            </select></label>
            <label>Held item<select value={member.item_id ?? ""}
              onChange={(event) => onChange({ item_id: event.target.value ? Number(event.target.value) : null }, 60)}>
              <option value="">No item</option>
              {items.map((item) => <option key={item.id} value={item.id}>{formatIdentifier(item.name)}</option>)}
            </select></label>
          </div>
          <div className="slot-actions">
            <Link className="button secondary" to={`/pokedex/${pokemon.id}`}>Pokédex entry</Link>
            <button className="button secondary danger-button" onClick={onRemove} type="button">Remove from team</button>
          </div>
        </div>
      )}

      {tab === "stats" && (
        <div aria-labelledby="set-tab-stats" id="set-panel-stats" role="tabpanel">
          <StatsPanel member={member} nature={nature} onChange={onChange} pokemon={pokemon} />
        </div>
      )}

      {tab === "moves" && (
        <div aria-labelledby="set-tab-moves" id="set-panel-moves" role="tabpanel">
          <p className="muted small-copy">Moves {formatIdentifier(pokemon.name)} can learn in Gen {generation}.</p>
          <div className="move-picker-list">
            {Array.from({ length: 4 }, (_, index) => {
              const moveId = member.moves[index];
              const current = moveId ? moves[moveId] ?? learnableMoves.find((move) => move.id === moveId) ?? null : null;
              return (
                <MovePicker
                  current={current}
                  error={moveErrors[index]}
                  generation={generation}
                  hasValue={Boolean(moveId)}
                  key={index}
                  label={`Move ${index + 1}`}
                  onChange={(id) => onSetMove(index, id)}
                  options={learnableMoves}
                  takenIds={member.moves.filter((id, slot): id is number => id !== null && slot !== index)}
                  types={types}
                />
              );
            })}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function StatsPanel({ member, pokemon, nature, onChange }: {
  member: Member; pokemon: Pokemon; nature: Nature | null;
  onChange: (patch: Partial<Member>, delay?: number) => void;
}) {
  const evs = Object.fromEntries(STAT_KEYS.map((key) => [key, member[`ev_${key}`]])) as StatValues;
  const ivs = Object.fromEntries(STAT_KEYS.map((key) => [key, member[`iv_${key}`]])) as StatValues;
  const total = evTotal(member);
  const finals = calculateStats(baseStats(pokemon), member.level, evs, ivs, nature);

  function setEv(stat: StatKey, value: number, delay = 350) {
    const usedElsewhere = total - member[`ev_${stat}`];
    const next = Math.max(0, Math.min(252, 510 - usedElsewhere, Math.round(value)));
    onChange({ [`ev_${stat}`]: next } as Partial<Member>, delay);
  }

  function applyPreset(preset: Partial<StatValues>) {
    onChange(Object.fromEntries(STAT_KEYS.map((key) => [`ev_${key}`, preset[key] ?? 0])) as Partial<Member>, 100);
  }

  return (
    <>
      <details className="iv-details">
        <summary>Individual values (IVs)</summary>
        <div className="iv-grid">
          {STAT_KEYS.map((stat) => (
            <label key={stat}>{TEAM_AVERAGE_LABELS[stat]}
              <input aria-label={`${STAT_LABELS[stat]} IVs`} inputMode="numeric" max={31} min={0}
                onChange={(event) => onChange({ [`iv_${stat}`]: Math.min(31, Math.max(0, Number(event.target.value) || 0)) } as Partial<Member>, 600)}
                type="number" value={member[`iv_${stat}`]} /></label>
          ))}
        </div>
        <div className="button-actions">
          <button className="button secondary" onClick={() => onChange(
            Object.fromEntries(STAT_KEYS.map((key) => [`iv_${key}`, 31])) as Partial<Member>, 100,
          )} type="button">Set all to 31</button>
          <button className="button secondary" onClick={() => onChange(
            Object.fromEntries(STAT_KEYS.map((key) => [`iv_${key}`, 0])) as Partial<Member>, 100,
          )} type="button">Set all to 0</button>
        </div>
      </details>
      <div className="ev-summary">
        <div className="ev-summary-line">
          <span>EV budget</span>
          <strong>{total}<small> / 510</small></strong>
        </div>
        <progress aria-label="Total EVs used" max={510} value={total} />
        <span className="ev-remaining">{510 - total} remaining · max 252 per stat</span>
      </div>
      <div aria-label="EV presets" className="ev-presets" role="group">
        {EV_PRESETS.map((preset) => (
          <button key={preset.label} onClick={() => applyPreset(preset.evs)} type="button">{preset.label}</button>
        ))}
      </div>
      {STAT_KEYS.map((stat) => {
        const boosted = nature?.increased_stat === stat;
        const lowered = nature?.decreased_stat === stat;
        const percent = Math.min(100, finals[stat] / (member.level * (stat === "hp" ? 7.2 : 4.6)) * 100);
        return (
          <div className="ev-row" key={stat}>
            <div className="ev-row-head">
              <strong>{STAT_LABELS[stat]}</strong>
              <span className="ev-base">Base {baseStats(pokemon)[stat]}</span>
              <output className="ev-final" aria-label={`${STAT_LABELS[stat]} at level ${member.level}`}>
                {finals[stat]}
                {boosted && <span aria-label="boosted by nature" className="nature-up"> ▲</span>}
                {lowered && <span aria-label="lowered by nature" className="nature-down"> ▼</span>}
              </output>
            </div>
            <div aria-hidden="true" className="ev-bar"><i style={{ width: `${percent}%` }} /></div>
            <div className="ev-controls">
              <button aria-label={`Decrease ${STAT_LABELS[stat]} EVs by 4`} disabled={member[`ev_${stat}`] === 0}
                onClick={() => setEv(stat, member[`ev_${stat}`] - 4, 250)} type="button">−</button>
              <input aria-label={`${STAT_LABELS[stat]} EVs slider`} max={252} min={0}
                onChange={(event) => setEv(stat, Number(event.target.value))} step={4}
                type="range" value={member[`ev_${stat}`]} />
              <button aria-label={`Increase ${STAT_LABELS[stat]} EVs by 4`}
                disabled={member[`ev_${stat}`] >= 252 || total >= 510}
                onClick={() => setEv(stat, member[`ev_${stat}`] + 4, 250)} type="button">+</button>
              <input aria-label={`${STAT_LABELS[stat]} EVs`} inputMode="numeric" max={252} min={0}
                onChange={(event) => setEv(stat, Number(event.target.value) || 0, 600)}
                type="number" value={member[`ev_${stat}`]} />
            </div>
          </div>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Analysis
// ---------------------------------------------------------------------------

const ANALYSIS_SECTIONS = [
  { id: "analysis-overview", label: "Overview" },
  { id: "analysis-coverage", label: "Coverage" },
  { id: "analysis-weaknesses", label: "Weaknesses" },
  { id: "analysis-resistances", label: "Resistances" },
  { id: "analysis-averages", label: "Averages" },
  { id: "analysis-matchups", label: "Matchups" },
  { id: "analysis-compare", label: "Compare" },
];

function TeamAnalysis({
  analysis, types, members, pokemon, pokemonTypes, chart, team, teams,
  comparisonTeamId, comparisonMembers, comparisonLoading, onComparisonChange,
}: {
  analysis: ReturnType<typeof analyzeTeam>; types: Type[]; members: Member[]; pokemon: Record<number, Pokemon>;
  pokemonTypes: Record<number, number[]>; chart: Map<string, number>;
  team: Team; teams: Team[]; comparisonTeamId: number | null;
  comparisonMembers: ComparisonMember[]; comparisonLoading: boolean;
  onComparisonChange: (id: string) => void;
}) {
  const typeName = (id: number) => formatIdentifier(types.find((type) => type.id === id)?.name ?? "Unknown");
  const resistances = analysis.defenses.filter((entry) => entry.resist > 1);
  const roster = members.flatMap((member) => {
    const mon = pokemon[member.pokemon_id];
    return mon ? [{ member, pokemon: mon, types: pokemonTypes[mon.id] ?? [] }] : [];
  });
  const comparisonTeam = teams.find((entry) => entry.id === comparisonTeamId);
  const topDefenseTypes = (key: "weak" | "resist") => {
    const highest = Math.max(0, ...analysis.defenses.map((entry) => entry[key]));
    return highest ? analysis.defenses.filter((entry) => entry[key] === highest) : [];
  };
  const weakestTypes = topDefenseTypes("weak");
  const mostResistedTypes = topDefenseTypes("resist");
  const statSummary = summarizeRosterBaseStats(roster);
  const comparisonStatSummary = comparisonTeam && !comparisonLoading
    ? summarizeRosterBaseStats(comparisonMembers) : null;
  const statScale = Math.max(1, ...(statSummary ? STAT_KEYS.map((stat) => statSummary.averages[stat]) : []));
  const toEntries = (typeId: number, list: ComparisonMember[]) =>
    list.map(({ member, pokemon: mon, types: memberTypes }) => ({
      id: member.id,
      name: member.nickname || formatIdentifier(mon.name),
      sprite: mon.sprite_url,
      note: formatMultiplier(typeMultiplierForTeam(typeId, memberTypes, chart)),
    }));
  return <section className="analysis-panel">
    <AnalysisSectionNav sections={ANALYSIS_SECTIONS} />
    <header className="analysis-hero" id="analysis-overview">
      <div className="analysis-sprite-row" aria-label={`${members.length} Pokémon on this team`}>
        {roster.map(({ member, pokemon: mon }) => <span className="analysis-sprite" key={member.id}>
          {mon.sprite_url ? <img alt="" loading="lazy" src={mon.sprite_url} /> : <span aria-hidden="true">?</span>}
        </span>)}
      </div>
      <div className="analysis-summary">
        <div>
          <span>Weakest to</span>
          <div className="analysis-summary-types">
            {weakestTypes.length ? weakestTypes.map((entry) => {
              const type = types.find((candidate) => candidate.id === entry.typeId);
              return <span aria-label={`${entry.weak} Pokémon weak to ${typeName(entry.typeId)}`}
                className="analysis-summary-match" key={entry.typeId}>
                <span className={`type-badge compact${type ? ` type-${type.name}` : ""}`}>{typeName(entry.typeId)}</span>
                <strong>{entry.weak}</strong>
              </span>;
            }) : <span className="analysis-summary-empty">None yet</span>}
          </div>
        </div>
        <div>
          <span>Resists most</span>
          <div className="analysis-summary-types">
            {mostResistedTypes.length ? mostResistedTypes.map((entry) => {
              const type = types.find((candidate) => candidate.id === entry.typeId);
              return <span aria-label={`${entry.resist} Pokémon resist ${typeName(entry.typeId)}`}
                className="analysis-summary-match" key={entry.typeId}>
                <span className={`type-badge compact${type ? ` type-${type.name}` : ""}`}>{typeName(entry.typeId)}</span>
                <strong>{entry.resist}</strong>
              </span>;
            }) : <span className="analysis-summary-empty">None yet</span>}
          </div>
        </div>
      </div>
    </header>
    <div className="analysis-grid">
      <article className="analysis-card" id="analysis-coverage">
        <div className="coverage-card-heading">
          <div><h3>Move Coverage</h3></div>
          <span className="coverage-count">{analysis.coverage.length}/{types.length}</span>
        </div>
        <div aria-label="Move coverage by type" className="type-chip-list coverage-type-list" role="list">
          {types.map((type) => {
            const covered = analysis.coverage.includes(type.id);
            return <span aria-label={`${typeName(type.id)}${covered ? ", covered" : ", not covered"}`}
              className={`type-chip coverage-chip${covered ? ` covered type-${type.name}` : ""}`} key={type.id} role="listitem">
              {covered && <span aria-hidden="true">✓</span>}{typeName(type.id)}
            </span>;
          })}
        </div>
        {!analysis.coverage.length && <p className="muted small-copy coverage-empty">Add moves to see which types your team can hit super-effectively.</p>}
      </article>
      <article className="analysis-card" id="analysis-weaknesses">
        <h3>Team Weaknesses</h3>
        {analysis.threats.length ? analysis.threats.map((entry) => {
          const affected = roster.filter(({ types: memberTypes }) =>
            typeMultiplierForTeam(entry.typeId, memberTypes, chart) > 1);
          return <div className="defense-row defense-icon-row" key={entry.typeId}>
            <strong>{typeName(entry.typeId)}</strong>
            <MatchupPokemonIcons members={affected} typeName={typeName(entry.typeId)} relation="weak to" />
            <MatchupPopover count={affected.length} entries={toEntries(entry.typeId, affected)}
              title={`Weak to ${typeName(entry.typeId)}`} tone="weak" />
          </div>;
        }) : <p className="muted">No shared type threats identified.</p>}
      </article>
      <article className="analysis-card" id="analysis-resistances">
        <h3>Team Resistances</h3>
        {resistances.length ? resistances.map((entry) => {
          const affected = roster.filter(({ types: memberTypes }) =>
            typeMultiplierForTeam(entry.typeId, memberTypes, chart) < 1);
          return <div className="defense-row defense-icon-row" key={entry.typeId}>
            <strong>{typeName(entry.typeId)}</strong>
            <MatchupPokemonIcons members={affected} typeName={typeName(entry.typeId)} relation="resist" />
            <MatchupPopover count={affected.length} entries={toEntries(entry.typeId, affected)}
              title={`Resists ${typeName(entry.typeId)}`} tone="resist" />
          </div>;
        }) : <p className="muted">No shared type resistances identified.</p>}
      </article>
    </div>
    <section className="analysis-card team-stat-distribution" id="analysis-averages">
      <div className="team-stat-card-heading">
        <h3>Team Averages</h3>
        <p className="muted small-copy">Each stat also shows the Pokémon with the highest base value.</p>
      </div>
      <div className="team-stat-profiles">
        <TeamStatProfile teamName={team.name} summary={statSummary} scale={statScale} roster={roster} />
      </div>
    </section>
    <TypeHeatmap chart={chart} types={types}
      rows={roster.map(({ member, pokemon: mon, types: memberTypes }) => ({
        id: member.id,
        label: member.nickname || formatIdentifier(mon.name),
        sprite: mon.sprite_url,
        types: memberTypes,
      }))} />
    <section className="analysis-card team-comparison" id="analysis-compare">
      <div className="comparison-heading">
        <div><h3>Compare Teams</h3></div>
        <label>Compare with
          <select aria-label="Compare with team" disabled={teams.length < 2}
            onChange={(event) => onComparisonChange(event.target.value)} value={comparisonTeamId ?? ""}>
            <option value="">Choose a team</option>
            {teams.filter((entry) => entry.id !== team.id).map((entry) =>
              <option key={entry.id} value={entry.id}>{entry.name}</option>)}
          </select>
        </label>
      </div>
      {teams.length < 2 ? <p className="comparison-empty">Create another team to compare its matchups here.</p>
        : comparisonLoading ? <p className="comparison-empty" role="status">Loading team matchups…</p>
          : comparisonTeam ? <>
            <div className="comparison-grid">
              <TeamComparisonColumn teamName={team.name} roster={roster} types={types} chart={chart} />
              <TeamComparisonColumn teamName={comparisonTeam.name}
                roster={comparisonMembers} types={types} chart={chart} />
            </div>
            <TeamMatchupComparison
              teams={[
                { name: team.name, roster },
                { name: comparisonTeam.name, roster: comparisonMembers },
              ]}
              types={types}
              chart={chart}
            />
            <div className="comparison-stat-distribution">
              <h4>Stat Comparison</h4>
              <p className="muted small-copy">Each stat shows its highest-value Pokémon; Δ is the first team minus the second.</p>
              <TeamStatComparison
                teams={[
                  { name: team.name, summary: statSummary, roster },
                  { name: comparisonTeam.name, summary: comparisonStatSummary, roster: comparisonMembers },
                ]}
              />
            </div>
          </> : <p className="comparison-empty">Choose one of your saved teams to compare its lineup and type matchups.</p>}
    </section>
  </section>;
}

function TeamStatComparison({ teams }: {
  teams: [
    { name: string; summary: TeamBaseStatSummary | null; roster: ComparisonMember[] },
    { name: string; summary: TeamBaseStatSummary | null; roster: ComparisonMember[] },
  ];
}) {
  const [first, second] = teams;
  const firstSummary = first.summary;
  const secondSummary = second.summary;
  if (!firstSummary || !secondSummary) {
    return <p className="muted small-copy">Both teams need Pokémon to compare averages.</p>;
  }
  const scale = Math.max(1, ...STAT_KEYS.flatMap((stat) => [
    firstSummary.averages[stat], secondSummary.averages[stat],
  ]));
  const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

  return <div className="stat-comparison">
    <div className="stat-comparison-legend">
      <span><i className="stat-comparison-swatch first" />{first.name}</span>
      <span><i className="stat-comparison-swatch second" />{second.name}</span>
      <span className="stat-comparison-bst">Avg. BST <strong>{firstSummary.averageBST}</strong> vs <strong>{secondSummary.averageBST}</strong></span>
    </div>
    {STAT_KEYS.map((stat) => {
      const firstValue = firstSummary.averages[stat];
      const secondValue = secondSummary.averages[stat];
      const diff = firstValue - secondValue;
      return <div className="stat-comparison-row" key={stat}>
        <strong className="stat-comparison-label">{TEAM_AVERAGE_LABELS[stat]}</strong>
        <div className="stat-comparison-bars">
          {[
            { value: firstValue, side: "first", roster: first.roster },
            { value: secondValue, side: "second", roster: second.roster },
          ].map(({ value, side, roster }) =>
            <div className={`stat-comparison-team-stat ${side}`} key={side}>
              <div className={`stat-comparison-bar ${side}`}>
                <span className="team-stat-track"><i style={{ width: `${value / scale * 100}%` }} /></span>
                <strong>{value}</strong>
              </div>
              <StatMemberLeaders roster={roster} stat={stat} />
            </div>)}
        </div>
        <span className={`stat-comparison-diff${diff > 0 ? " up" : diff < 0 ? " down" : ""}`}>
          {signed(diff)}
        </span>
      </div>;
    })}
    <div className="team-stat-extremes">
      {[
        { name: first.name, summary: firstSummary },
        { name: second.name, summary: secondSummary },
      ].map(({ name, summary }, index) => <span key={`${name}-${index}`}>
        <strong>{name} speed</strong> {summary.fastest.name} <b>{summary.fastest.speed}</b>
        <span aria-hidden="true"> · </span>
        {summary.slowest.name} <b>{summary.slowest.speed}</b> slowest
      </span>)}
    </div>
  </div>;
}

function TeamMatchupComparison({ teams, types, chart }: {
  teams: [{ name: string; roster: ComparisonMember[] }, { name: string; roster: ComparisonMember[] }];
  types: Type[];
  chart: Map<string, number>;
}) {
  return <section aria-label="Defensive type comparison" className="team-matchup-comparison">
    <div className="team-matchup-heading">
      <h4>Type Strengths &amp; Weaknesses</h4>
      <p>Counts show Pokémon weak to, resisting, or immune to each attacking type.</p>
    </div>
    <div className="team-matchup-table">
      <div className="team-matchup-header">
        <span>Attacking type</span>
        {teams.map((team, index) =>
          <strong className={`team-matchup-team team-${index + 1}`} key={`${team.name}-${index}`}>{team.name}</strong>)}
      </div>
      {types.map((type) => <div className="team-matchup-row" key={type.id}>
        <strong className={`team-matchup-type type-${type.name}`}>{formatIdentifier(type.name)}</strong>
        {teams.map((team, index) => {
          const outcomes = team.roster.map(({ types: defenses }) => typeMultiplierForTeam(type.id, defenses, chart));
          const weak = outcomes.filter((value) => value > 1).length;
          const resist = outcomes.filter((value) => value < 1 && value > 0).length;
          const immune = outcomes.filter((value) => value === 0).length;
          const hasMatchup = weak + resist + immune > 0;
          return <div aria-label={`${team.name}: ${weak} weak, ${resist} resist, ${immune} immune to ${formatIdentifier(type.name)}`}
            className="team-matchup-outcomes" key={`${type.id}-${index}`} role="group">
            {weak > 0 && <span className="matchup-count weak">{weak} weak</span>}
            {resist > 0 && <span className="matchup-count resist">{resist} resist</span>}
            {immune > 0 && <span className="matchup-count immune">{immune} immune</span>}
            {!team.roster.length ? <span className="matchup-neutral">No Pokémon</span>
              : !hasMatchup && <span className="matchup-neutral">Neutral</span>}
          </div>;
        })}
      </div>)}
    </div>
  </section>;
}

function summarizeRosterBaseStats(roster: ComparisonMember[]) {
  return summarizeTeamBaseStats(roster.map(({ member, pokemon: mon }) => ({
    name: getTeamPokemonName(member, mon),
    base: baseStats(mon),
  })));
}

function getTeamPokemonName(member: Member, mon: Pokemon) {
  if (member.nickname) return member.nickname;
  const name = formatIdentifier(mon.name);
  if (!mon.form_name) return name;
  const form = formatIdentifier(mon.form_name);
  const formLabel = /forme$/i.test(form) ? form : `${form} Forme`;
  const formSuffix = formLabel.replace(/\s+forme$/i, "");
  const baseName = name.toLowerCase().endsWith(` ${formSuffix.toLowerCase()}`)
    ? name.slice(0, -formSuffix.length - 1) : name;
  return `${baseName} (${formLabel})`;
}

function TeamStatProfile({ teamName, summary, scale, roster }: {
  teamName: string; summary: TeamBaseStatSummary | null; scale: number; roster: ComparisonMember[];
}) {
  return <article className="team-stat-profile">
    <div className="team-stat-profile-heading">
      <h4>{teamName}</h4>
      {summary && <span>BST <strong>{summary.averageBST}</strong></span>}
    </div>
    {summary ? <>
      <div className="team-stat-rows">{STAT_KEYS.map((stat) =>
        <div className="team-stat-stat" key={stat}>
          <div className="team-stat-row">
            <span>{TEAM_AVERAGE_LABELS[stat]}</span>
            <div className="team-stat-track"><i style={{ width: `${Math.min(100, summary.averages[stat] / scale * 100)}%` }} /></div>
            <strong>{summary.averages[stat]}</strong>
          </div>
          <StatMemberLeaders roster={roster} stat={stat} />
        </div>)}</div>
      <div className="team-stat-extremes">
        <span><strong>Fastest</strong> {summary.fastest.name} <b>{summary.fastest.speed}</b></span>
        <span><strong>Slowest</strong> {summary.slowest.name} <b>{summary.slowest.speed}</b></span>
      </div>
    </> : <p className="muted small-copy">Add Pokémon to see team averages.</p>}
  </article>;
}

function StatMemberLeaders({ roster, stat }: {
  roster: ComparisonMember[]; stat: StatKey;
}) {
  if (!roster.length) return null;
  const highest = Math.max(...roster.map(({ pokemon: mon }) => baseStats(mon)[stat]));
  const leaders = roster.filter(({ pokemon: mon }) => baseStats(mon)[stat] === highest);

  return <div aria-label={`${STAT_LABELS[stat]} highest base stat`} className="stat-member-leaders">
    <strong>Highest</strong>
    {leaders.map(({ member, pokemon: mon }, index) =>
      <span className="stat-member-chip" key={`${member.id}-${index}`}>
        {getTeamPokemonName(member, mon)} <b>{highest}</b>
      </span>)}
  </div>;
}

function MatchupPokemonIcons({ members, typeName, relation }: {
  members: ComparisonMember[]; typeName: string; relation: "weak to" | "resist";
}) {
  const accessibleRelation = relation === "weak to" ? "weak to" : "resisting";
  return <div aria-label={`Pokémon ${accessibleRelation} ${typeName}`}
    className="defense-member-icons" role="list">
    {members.map(({ member, pokemon: mon }) => {
      const name = member.nickname || formatIdentifier(mon.name);
      return <span className="defense-member-icon" key={member.id} role="listitem" title={name}>
        {mon.sprite_url ? <img alt={name} loading="lazy" src={mon.sprite_url} />
          : <span aria-label={name} className="defense-member-fallback" role="img">{name.charAt(0)}</span>}
      </span>;
    })}
  </div>;
}

function TeamComparisonColumn({ teamName, roster, types, chart }: {
  teamName: string; roster: ComparisonMember[]; types: Type[]; chart: Map<string, number>;
}) {
  const profile = types.map((type) => ({
    type,
    weak: roster.filter((entry) => typeMultiplierForTeam(type.id, entry.types, chart) > 1).length,
  }));
  const sharedWeaknesses = profile.filter((entry) => entry.weak > 1).length;
  const weaknessHits = profile.reduce((total, entry) => total + entry.weak, 0);
  return <article className="comparison-team">
    <h4>{teamName}</h4>
    <div className="comparison-stats">
      <span><strong>{roster.length}</strong> members</span>
      <span><strong>{sharedWeaknesses}</strong> shared weaknesses</span>
      <span><strong>{weaknessHits}</strong> weakness hits</span>
    </div>
    <div className="comparison-roster">{roster.map(({ member, pokemon: mon, types: memberTypes }) => {
      const weaknesses = types.filter((type) => typeMultiplierForTeam(type.id, memberTypes, chart) > 1);
      return <div className="comparison-member" key={member.id}>
        {mon.sprite_url ? <img alt="" loading="lazy" src={mon.sprite_url} /> : <span className="analysis-sprite-fallback">?</span>}
        <div><strong>{member.nickname || formatIdentifier(mon.name)}</strong>
          <span>{weaknesses.length ? weaknesses.map((type) => formatIdentifier(type.name)).join(" · ") : "No weaknesses"}</span></div>
      </div>;
    })}</div>
  </article>;
}

function typeMultiplierForTeam(attack: number, defenses: number[], chart: Map<string, number>) {
  return defenses.reduce((value, defense) => value * (chart.get(`${attack}:${defense}`) ?? 1), 1);
}
