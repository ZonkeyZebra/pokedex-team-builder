import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MovePicker, { type PickerMove } from "./MovePicker";

const options: PickerMove[] = [
  { id: 1, name: "ember", type_id: 1, damage_class: "special", power: 40, learnMethods: ["level-up", "machine"] },
  { id: 2, name: "quick-attack", type_id: 1, damage_class: "physical", power: 40, learnMethods: ["level-up"] },
  { id: 3, name: "toxic", type_id: 2, damage_class: "status", power: null, learnMethods: ["machine"] },
];

describe("MovePicker", () => {
  afterEach(cleanup);

  it("filters moves by any of their learn methods", async () => {
    const user = userEvent.setup();
    render(
      <MovePicker
        current={null}
        generation={9}
        hasValue={false}
        label="Move 1"
        onChange={() => {}}
        options={options}
        takenIds={[]}
        types={[{ id: 1, name: "normal" }, { id: 2, name: "poison" }]}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Choose a move/ }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Learn Method" }), "machine");

    expect(screen.getByRole("button", { name: /Ember/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Toxic/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Quick Attack/ })).toBeNull();
  });

  it("shows the selected move's power, accuracy, category, and type", () => {
    render(
      <MovePicker
        current={{ ...options[0], accuracy: 100 }}
        generation={9}
        hasValue
        label="Move 1"
        onChange={() => {}}
        options={options}
        takenIds={[]}
        types={[{ id: 1, name: "fire" }, { id: 2, name: "poison" }]}
      />,
    );

    const trigger = screen.getByRole("button", { name: /Move 1 Ember Power: 40 Accuracy: 100% Special Fire/ });
    expect(trigger).toBeTruthy();
  });

  it("shows unavailable move values when the move has no power or accuracy", () => {
    render(
      <MovePicker
        current={options[2]}
        generation={9}
        hasValue
        label="Move 1"
        onChange={() => {}}
        options={options}
        takenIds={[]}
        types={[{ id: 1, name: "normal" }, { id: 2, name: "poison" }]}
      />,
    );

    expect(screen.getByRole("button", { name: /Toxic Power: — Accuracy: — Status Poison/ })).toBeTruthy();
  });
});
