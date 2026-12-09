import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsPage from "./SettingsPage";

const { deleteAccount, setTheme } = vi.hoisted(() => ({
  deleteAccount: vi.fn(),
  setTheme: vi.fn(),
}));

vi.mock("../lib/auth", () => ({
  useAuth: () => ({ deleteAccount }),
}));

vi.mock("../lib/theme", () => ({
  THEMES: [
    { id: "classic", name: "Poké Ball", description: "Warm orange on a dark slate." },
    { id: "ocean", name: "Ocean", description: "Cool blue with deep navy panels." },
    { id: "forest", name: "Forest", description: "Fresh green with earthy tones." },
    { id: "lavender", name: "Lavender", description: "Soft violet with a midnight base." },
  ],
  useTheme: () => ({ theme: "classic", setTheme, storageError: null }),
}));

describe("SettingsPage", () => {
  afterEach(cleanup);

  beforeEach(() => {
    deleteAccount.mockReset();
    setTheme.mockReset();
  });

  it("offers the available themes and applies the selected one", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    expect(screen.getAllByRole("radio")).toHaveLength(4);
    await user.click(screen.getByRole("radio", { name: /ocean/i }));

    expect(setTheme).toHaveBeenCalledWith("ocean");
  });

  it("only requests account deletion after exact confirmation", async () => {
    const user = userEvent.setup();
    render(<SettingsPage />);

    const deleteButton = screen.getByRole("button", { name: "Delete my account" });
    expect((deleteButton as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText("Type DELETE to confirm"), "delete");
    expect((deleteButton as HTMLButtonElement).disabled).toBe(true);
    await user.clear(screen.getByLabelText("Type DELETE to confirm"));
    await user.type(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
    expect((deleteButton as HTMLButtonElement).disabled).toBe(false);

    await user.click(deleteButton);
    await waitFor(() => expect(deleteAccount).toHaveBeenCalledOnce());
  });

  it("shows account deletion failures", async () => {
    deleteAccount.mockRejectedValue(new Error("Function unavailable"));
    render(<SettingsPage />);
    fireEvent.change(screen.getByLabelText("Type DELETE to confirm"), {
      target: { value: "DELETE" },
    });

    fireEvent.submit(screen.getByRole("button", { name: "Delete my account" }).closest("form")!);

    expect((await screen.findByRole("alert")).textContent).toContain("Function unavailable");
  });
});
