import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useFavoritePokemon } from "./useFavoritePokemon";

const STORAGE_KEY = "pokedex-favorite-pokemon";

describe("useFavoritePokemon", () => {
  afterEach(cleanup);

  beforeEach(() => {
    window.localStorage.clear();
  });

  it("loads saved favorites and persists additions and removals", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([25, 6]));
    const { result } = renderHook(() => useFavoritePokemon());

    expect(result.current.favoriteIds).toEqual([25, 6]);
    act(() => result.current.toggleFavorite(25));
    expect(result.current.favoriteIds).toEqual([6]);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("[6]");
    act(() => result.current.toggleFavorite(9));
    expect(result.current.favoriteIds).toEqual([6, 9]);
  });

  it("ignores invalid entries in saved favorites", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([1, 0, "2", 1]));
    const { result } = renderHook(() => useFavoritePokemon());

    expect(result.current.favoriteIds).toEqual([1]);
  });
});
