import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "./auth";

export const THEMES = [
  { id: "classic", name: "Poké Ball", description: "Warm orange on a dark slate." },
  { id: "ocean", name: "Ocean", description: "Cool blue with deep navy panels." },
  { id: "forest", name: "Forest", description: "Fresh green with earthy tones." },
  { id: "lavender", name: "Lavender", description: "Soft violet with a midnight base." },
] as const;

export type AppTheme = (typeof THEMES)[number]["id"];

type ThemeContextValue = {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
  storageError: string | null;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_PREFIX = "pokedex-theme:";

function isAppTheme(value: string | null): value is AppTheme {
  return THEMES.some((theme) => theme.id === value);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const userId = session?.user.id ?? null;
  const [theme, setThemeState] = useState<AppTheme>("classic");
  const [loadedUserId, setLoadedUserId] = useState<string | null | undefined>();
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;

    try {
      const savedTheme = userId
        ? window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`)
        : null;
      setThemeState(isAppTheme(savedTheme) ? savedTheme : "classic");
    } catch {
      setStorageError("Your theme preference could not be loaded from this browser.");
      setThemeState("classic");
    }
    setLoadedUserId(userId);
  }, [loading, userId]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (loading || loadedUserId !== userId || !userId) return;

    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, theme);
    } catch {
      setStorageError("Your theme is active but could not be saved in this browser.");
    }
  }, [loading, loadedUserId, theme, userId]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme: (nextTheme) => {
        setStorageError(null);
        setThemeState(nextTheme);
      },
      storageError,
    }),
    [theme, storageError],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider.");
  return context;
}
