import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MatchupPopover from "./MatchupPopover";

const entries = [
  { id: 1, name: "Rotom Wash", sprite: null, note: "2×" },
  { id: 2, name: "Gholdengo", sprite: null, note: "2×" },
];

describe("MatchupPopover", () => {
  afterEach(cleanup);

  it("lists the Pokémon behind the count and closes on Escape", async () => {
    const user = userEvent.setup();
    render(<MatchupPopover count={2} entries={entries} title="Weak to Ground" tone="weak" />);

    await user.click(screen.getByRole("button", { name: "Weak to Ground: 2" }));
    const dialog = screen.getByRole("dialog", { name: "Weak to Ground" });
    expect(dialog.textContent).toContain("Rotom Wash");
    expect(dialog.textContent).toContain("Gholdengo");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is not a button when no Pokémon are affected", () => {
    render(<MatchupPopover count={0} entries={[]} title="Weak to Ice" tone="weak" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
