import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import DismissibleNotice from "./DismissibleNotice";

describe("DismissibleNotice", () => {
  afterEach(cleanup);

  it("calls the dismiss handler when its button is pressed", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(
      <DismissibleNotice kind="success" onDismiss={onDismiss} role="status">
        Pokémon saved.
      </DismissibleNotice>,
    );

    await user.click(screen.getByRole("button", { name: "Dismiss notification" }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
