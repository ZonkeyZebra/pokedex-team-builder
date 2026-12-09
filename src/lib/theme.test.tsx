import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider, useTheme } from "./theme";

const { authState } = vi.hoisted(() => ({
  authState: {
    session: { user: { id: "trainer-1" } },
    loading: false,
  },
}));

vi.mock("./auth", () => ({
  useAuth: () => authState,
}));

function ThemePicker() {
  const { theme, setTheme } = useTheme();
  return (
    <button onClick={() => setTheme("ocean")} type="button">
      {theme}
    </button>
  );
}

describe("ThemeProvider", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    delete document.documentElement.dataset.theme;
  });

  it("restores a user's saved theme and applies it to the document", async () => {
    window.localStorage.setItem("pokedex-theme:trainer-1", "forest");
    render(<ThemeProvider><ThemePicker /></ThemeProvider>);

    await waitFor(() => expect(screen.getByRole("button").textContent).toBe("forest"));
    expect(document.documentElement.dataset.theme).toBe("forest");
  });

  it("persists theme changes to that user's preference", async () => {
    const user = userEvent.setup();
    render(<ThemeProvider><ThemePicker /></ThemeProvider>);
    await user.click(screen.getByRole("button"));

    await waitFor(() => {
      expect(window.localStorage.getItem("pokedex-theme:trainer-1")).toBe("ocean");
      expect(document.documentElement.dataset.theme).toBe("ocean");
    });
  });
});
