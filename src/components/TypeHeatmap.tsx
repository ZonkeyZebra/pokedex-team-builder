import { formatIdentifier } from "../lib/format";
import { typeMultiplier } from "../lib/teamBuilder";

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
    const grid = rows.map((row) => types.map((type) => typeMultiplier(type.id, row.types, chart)));
    const totals = types.map((_, column) => ({
        weak: grid.filter((cells) => cells[column] > 1).length,
        resist: grid.filter((cells) => cells[column] < 1).length,
    }));

    return (
        <section className="analysis-card heatmap-card">
            <div className="analysis-section-heading">
                <div>
                    <h3>Type Matchups By Pokémon</h3>
                </div>
            </div>

            {!rows.length ? (
                <p className="muted">Add Pokémon to see how your team handles each type.</p>
            ) : (
                <>
                    <div className="heatmap-legend" aria-label="Legend">
                        {LEGEND.map((item) => (
                            <span key={item.cls}>
                                <i className={`heat-swatch heat-${item.cls}`}>{item.text}</i>{item.label}
                            </span>
                        ))}
                    </div>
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
                                            {total.weak || "–"}
                                        </td>
                                    ))}
                                </tr>
                                <tr>
                                    <th className="heat-name" scope="row">Resist</th>
                                    {totals.map((total, column) => (
                                        <td className="heat-total" key={types[column].id}>{total.resist || "–"}</td>
                                    ))}
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </>
            )}
        </section>
    );
}