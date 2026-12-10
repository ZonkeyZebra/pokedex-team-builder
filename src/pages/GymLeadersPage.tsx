import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import games from "../../data/gym-leaders.json";
import { formatIdentifier } from "../lib/format";
import { supabase } from "../lib/supabase";
import { typeMultiplier } from "../lib/teamBuilder";
import "../GymLeadersPage.css";

type Leader = (typeof games)[number]["leaders"][number];
type Mon = { id: number; name: string; sprite_url: string | null; types: number[] };
type Mine = { label: string; types: number[]; attacks: number[] };

async function loadMons(column: "name" | "id", values: Array<string | number>): Promise<Mon[]> {
  const { data, error } = await supabase!.from("pokemon").select("id,name,sprite_url").in(column, values);
  if (error) throw error;
  const { data: types, error: typeError } = await supabase!.from("pokemon_type")
    .select("pokemon_id,type_id").in("pokemon_id", data.map((mon) => mon.id));
  if (typeError) throw typeError;
  return data.map((mon) => ({ ...mon, types: types.filter((t) => t.pokemon_id === mon.id).map((t) => t.type_id) }));
}

/** Move name -> type id, damaging moves only. */
async function loadAttackTypes(column: "name" | "id", values: Array<string | number>) {
  const { data, error } = await supabase!.from("move").select("id,name,type_id,damage_class").in(column, values);
  if (error) throw error;
  return data.filter((move) => move.damage_class !== "status");
}

function LeaderTeam({ leader, team, chart }: { leader: Leader; team: Mine[]; chart: Map<string, number> }) {
  const [mons, setMons] = useState<Mon[] | null>(null);
  const [attacks, setAttacks] = useState(new Map<string, number>());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      loadMons("name", leader.team.map((m) => m.pokemon)),
      loadAttackTypes("name", leader.team.flatMap((m) => m.moves)),
    ]).then(([found, moves]) => {
      setMons(found);
      setAttacks(new Map(moves.map((m) => [m.name, m.type_id])));
    }).catch((e) => setError(e.message));
  }, [leader]);

  if (error) return <p className="field-error" role="alert">Couldn’t load this team: {error}</p>;
  if (!mons) return <p className="muted">Loading team…</p>;

  return (
    <ul className="gym-team">
      {leader.team.map((entry, index) => {
        const mon = mons.find((m) => m.name === entry.pokemon);
        const good = mon ? team.filter((t) => t.attacks.some((a) => typeMultiplier(a, mon.types, chart) > 1)) : [];
        const risk = team.filter((t) => entry.moves.some((move) => {
          const type = attacks.get(move);
          return type !== undefined && typeMultiplier(type, t.types, chart) > 1;
        }));
        return (
          <li key={index}>
            {mon?.sprite_url && <img alt="" src={mon.sprite_url} />}
            <div>
              <strong>{mon ? <Link to={`/pokedex/${mon.id}`}>{formatIdentifier(entry.pokemon)}</Link>
                : formatIdentifier(entry.pokemon)}</strong>
              {entry.level && <span className="muted"> Lv. {entry.level}</span>}
              {entry.starter && <span className="muted"> (if you chose {formatIdentifier(entry.starter)})</span>}
              <p>{entry.moves.map(formatIdentifier).join(", ") || "Moves not listed"}</p>
              {team.length > 0 && <>
                <p className="gym-good">Can hit it super effectively: {good.map((t) => t.label).join(", ") || "no one"}</p>
                <p className="gym-risk">Weak to its moves: {risk.map((t) => t.label).join(", ") || "no one"}</p>
              </>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default function GymLeadersPage() {
  const [gameId, setGameId] = useState(games[0].id);
  const [openId, setOpenId] = useState<string | null>(null);
  const [teams, setTeams] = useState<Array<{ id: number; name: string }>>([]);
  const [teamId, setTeamId] = useState("");
  const [team, setTeam] = useState<Mine[]>([]);
  const [chart, setChart] = useState(new Map<string, number>());
  const [error, setError] = useState<string | null>(null);
  const game = games.find((g) => g.id === gameId)!;

  useEffect(() => {
    if (!supabase) return;
    void supabase.from("team").select("id,name").order("name").then(({ data, error: e }) => {
      if (e) setError(e.message); else setTeams(data);
    });
    void supabase.from("type_effectiveness").select("*").then(({ data, error: e }) => {
      if (e) setError(e.message);
      else setChart(new Map(data.map((r) => [`${r.attacking_type_id}:${r.defending_type_id}`, Number(r.multiplier)])));
    });
  }, []);

  useEffect(() => {
    setTeam([]);
    if (!supabase || !teamId) return;
    let active = true;
    async function load() {
      const { data: members, error: e } = await supabase!.from("team_member")
        .select("id,pokemon_id,nickname,team_member_move(move_id)").eq("team_id", Number(teamId)).order("slot");
      if (e) throw e;
      const mons = await loadMons("id", members.map((m) => m.pokemon_id));
      const moves = await loadAttackTypes("id", members.flatMap((m) => m.team_member_move.map((x) => x.move_id)));
      if (active) setTeam(members.map((member) => {
        const mon = mons.find((m) => m.id === member.pokemon_id)!;
        return {
          label: member.nickname || formatIdentifier(mon.name),
          types: mon.types,
          attacks: member.team_member_move.flatMap((x) => moves.find((m) => m.id === x.move_id)?.type_id ?? []),
        };
      }));
    }
    load().catch((e) => active && setError(e.message));
    return () => { active = false; };
  }, [teamId]);

  return (
    <main className="page">
      <h1>Gym leaders</h1>
      <div className="gym-controls">
        <label>Game
          <select className="picker-select" value={gameId}
            onChange={(e) => { setGameId(e.target.value); setOpenId(null); }}>
            {games.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        <label>Check my team
          <select className="picker-select" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
            <option value="">None</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {teamId && <p className="muted small-copy">Based on your saved attacking moves and the modern type chart. Levels, abilities and items aren’t considered.</p>}
      {game.leaders.map((leader) => {
        const key = `${game.id}-${leader.id}`;
        const open = openId === key;
        return (
          <section className="gym-card" key={key}>
            <button aria-expanded={open} onClick={() => setOpenId(open ? null : key)} type="button">
              <strong>{leader.name}</strong>
              {leader.type && <span className={`type-badge compact type-${leader.type}`}>{formatIdentifier(leader.type)}</span>}
            </button>
            {open && <LeaderTeam chart={chart} leader={leader} team={team} />}
          </section>
        );
      })}
    </main>
  );
}
