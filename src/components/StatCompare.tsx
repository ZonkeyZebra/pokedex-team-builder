import { useState } from "react";
import { STAT_KEYS, type StatKey, type TeamBaseStatSummary } from "../lib/teamBuilder";

const LABELS: Record<StatKey, string> = { hp: "HP", atk: "Atk", def: "Def", spa: "SpA", spd: "SpD", spe: "Spe" };

type Team = { name: string; summary: TeamBaseStatSummary | null };

/** Phone-friendly team comparison: one team at a time, with differences against the other. */
export default function StatCompare({ teams }: { teams: [Team, Team] }) {
  const [side, setSide] = useState<0 | 1>(0);
  const mine = teams[side];
  const other = teams[side === 0 ? 1 : 0];
  const a = mine.summary;
  const b = other.summary;
  if (!a || !b) return <p className="muted small-copy">Both teams need Pokémon to compare averages.</p>;

  const scale = Math.max(1, ...STAT_KEYS.flatMap((stat) => [a.averages[stat], b.averages[stat]]));
  const bstDiff = a.averageBST - b.averageBST;
  const signed = (value: number) => (value > 0 ? `+${value}` : String(value));

  return (
    <div className="compare-phone">
      <div aria-label="Team to show" className="compare-toggle" role="group">
        {teams.map((team, index) => (
          <button
            aria-pressed={side === index}
            className={side === index ? "active" : ""}
            key={index}
            onClick={() => setSide(index as 0 | 1)}
            type="button"
          >{team.name}</button>
        ))}
      </div>
      <p className="compare-caption">
        <span>Difference vs. {other.name}</span>
        <span>BST <strong>{a.averageBST}</strong> ({signed(bstDiff)})</span>
      </p>
      {STAT_KEYS.map((stat) => {
        const diff = a.averages[stat] - b.averages[stat];
        return (
          <div className="compare-row" key={stat}>
            <span>{LABELS[stat]}</span>
            <div className="team-stat-track"><i style={{ width: `${a.averages[stat] / scale * 100}%` }} /></div>
            <strong>{a.averages[stat]}</strong>
            <span className={`compare-diff${diff > 0 ? " up" : diff < 0 ? " down" : ""}`}>{signed(diff)}</span>
          </div>
        );
      })}
      <div className="team-stat-extremes">
        <span><strong>Fastest</strong> {a.fastest.name} <b>{a.fastest.speed}</b></span>
        <span><strong>Slowest</strong> {a.slowest.name} <b>{a.slowest.speed}</b></span>
      </div>
    </div>
  );
}
