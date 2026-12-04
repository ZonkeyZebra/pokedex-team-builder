import { formatIdentifier } from "../lib/format";
import { typeMultiplier } from "../lib/teamBuilder";
import { useMediaQuery } from "../hooks/useMediaQuery";
import MatchupPopover, { formatMultiplier, PHONE_QUERY, type PopoverEntry } from "./MatchupPopover";

export type HeatmapRow = {
  id: number;
  label: string;
  sprite: string | null;
  types: number[];
};

type Props = {
  rows: HeatmapRow[];
  types: Array<{ id: number; name: string }>;
  chart: Map<string, number>;
};

function describe(multiplier: number) {
  switch (multiplier) {
    case 0: return { text: "0", cls: "immune", words: "no damage" };
    case 0.25: return { text: "¼", cls: "resist-strong", words: "one quarter damage" };
    case 0.5: return { text: "½", cls: "resist", words: "half damage" };
    case 2: return { text: "2×", cls: "weak", words: "double damage" };
    case 4: return { text: "4×", cls: "weak-strong", words: "quadruple damage" };
    default: return multiplier === 1
      ? { text: "", cls: "neutral", words: "normal damage" }
      : { text: `${multiplier}×`, cls: "neutral", words: `${multiplier} times damage` };
  }
}

const LEGEND = [
  { cls: "weak-strong", text: "4×", label: "Very weak" },
  { cls: "weak", text: "2×", label: "Weak" },
  { cls: "resist", text: "½", label: "Resists" },
  { cls: "resist-strong", text: "¼", label: "Strongly resists" },
  { cls: "immune", text: "0", label: "Immune" },
];

export default function TypeHeatmap({ rows, types, chart }: Props) {
  const isPhone = useMediaQuery(PHONE_QUERY);
  const grid = rows.map((row) => types.map((type) => typeMultiplier(type.id, row.types, chart)));
  const totals = types.map((_, column) => ({
    weak: grid.filter((cells) => cells[column] > 1).length,
    resist: grid.filter((cells) => cells[column] < 1).length,
  }));

  /** The Pokémon whose multiplier against this attacking type passes `test`. */
  const entriesFor = (column: number, test: (multiplier: number) => boolean): PopoverEntry[] =>
    rows.flatMap((row, rowIndex) => test(grid[rowIndex][column])
      ? [{ id: row.id, name: row.label, sprite: row.sprite, note: formatMultiplier(grid[rowIndex][column]) }]
      : []);

  const counts = (column: number) => {
    const name = formatIdentifier(types[column].name);
    return (
      <>
        <MatchupPopover count={totals[column].weak} entries={entriesFor(column, (m) => m > 1)}
          title={`Weak to ${name}`} tone="weak" />
        <MatchupPopover count={totals[column].resist} entries={entriesFor(column, (m) => m < 1)}
          title={`Resists ${name}`} tone="resist" />
      </>
    );
  };

  return (
    <section className="analysis-card heatmap-card" id="analysis-matchups">
      <div className="analysis-section-heading">
        <div>
          <h3>Type Matchups By Pokémon</h3>
          {isPhone && <p className="muted small-copy">Tap a count to see which Pokémon it is.</p>}
        </div>
      </div>

      {!rows.length ? (
        <p className="muted">Add Pokémon to see how your team handles each type.</p>
      ) : (
        <>
          <div aria-label="Legend" className="heatmap-legend">
            {LEGEND.map((item) => (
              <span key={item.cls}>
                <i className={`heat-swatch heat-${item.cls}`}>{item.text}</i>{item.label}
              </span>
            ))}
          </div>

          {isPhone ? (
            <div className="heatmap-scroll">
              <table className="heat-phone">
                <caption className="visually-hidden">
                  Damage multiplier from each attacking type against each team member
                </caption>
                <thead>
                  <tr>
                    <th className="heat-type-col" scope="col">Type</th>
                    {rows.map((row) => (
                      <th key={row.id} scope="col">
                        {row.sprite
                          ? <img alt={row.label} loading="lazy" src={row.sprite} />
                          : <span aria-label={row.label} className="heat-no-sprite" role="img">?</span>}
                      </th>
                    ))}
                    <th className="heat-count-col" scope="col">
                      <span aria-hidden="true">Wk / Rs</span>
                      <span className="visually-hidden">Weak and resist counts</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {types.map((type, column) => (
                    <tr key={type.id}>
                      <th className="heat-type-col" scope="row">
                        <span className={`heat-type-label type-${type.name}`}>{formatIdentifier(type.name)}</span>
                      </th>
                      {rows.map((row, rowIndex) => {
                        const cell = describe(grid[rowIndex][column]);
                        return (
                          <td
                            aria-label={`${formatIdentifier(type.name)} against ${row.label}: ${cell.words}`}
                            className={`heat-cell heat-${cell.cls}`}
                            key={row.id}
                          >{cell.text}</td>
                        );
                      })}
                      <td className="heat-count-col"><div className="heat-counts">{counts(column)}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="heatmap-scroll">
              <table className="heatmap">
                <caption className="visually-hidden">
                  Damage multiplier from each attacking type against each team member
                </caption>
                <thead>
                  <tr>
                    <th className="heat-name" scope="col">Pokémon</th>
                    {types.map((type) => (
                      <th key={type.id} scope="col">
                        <span className={`heat-type type-${type.name}`} title={formatIdentifier(type.name)}>
                          {formatIdentifier(type.name).slice(0, 3)}
                          <span className="visually-hidden">{formatIdentifier(type.name).slice(3)}</span>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, rowIndex) => (
                    <tr key={row.id}>
                      <th className="heat-name" scope="row">
                        {row.sprite ? <img alt="" loading="lazy" src={row.sprite} /> : <span className="heat-no-sprite">?</span>}
                        <span>{row.label}</span>
                      </th>
                      {types.map((type, column) => {
                        const cell = describe(grid[rowIndex][column]);
                        return (
                          <td
                            aria-label={`${formatIdentifier(type.name)} against ${row.label}: ${cell.words}`}
                            className={`heat-cell heat-${cell.cls}`}
                            key={type.id}
                          >{cell.text}</td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th className="heat-name" scope="row">Weak</th>
                    {totals.map((total, column) => (
                      <td className={`heat-total${total.weak > 1 ? " hot" : ""}`} key={types[column].id}>
                        <MatchupPopover count={total.weak} entries={entriesFor(column, (m) => m > 1)}
                          title={`Weak to ${formatIdentifier(types[column].name)}`} tone="weak" />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th className="heat-name" scope="row">Resist</th>
                    {totals.map((total, column) => (
                      <td className="heat-total" key={types[column].id}>
                        <MatchupPopover count={total.resist} entries={entriesFor(column, (m) => m < 1)}
                          title={`Resists ${formatIdentifier(types[column].name)}`} tone="resist" />
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
