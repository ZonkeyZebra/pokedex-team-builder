import { useState } from "react";

const STORAGE_KEY = "pokedex-favorite-pokemon";

function loadFavoriteIds(): number[] {
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (!stored) return [];

  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed)
      ? [...new Set(parsed.filter((id): id is number => Number.isInteger(id) && id > 0))]
      : [];
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    window.localStorage.removeItem(STORAGE_KEY);
    return [];
  }
}

export function useFavoritePokemon() {
  const [favoriteIds, setFavoriteIds] = useState<number[]>(loadFavoriteIds);

  function toggleFavorite(id: number) {
    const next = favoriteIds.includes(id)
      ? favoriteIds.filter((favoriteId) => favoriteId !== id)
      : [...favoriteIds, id];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setFavoriteIds(next);
  }

  return { favoriteIds, isFavorite: (id: number) => favoriteIds.includes(id), toggleFavorite };
}
