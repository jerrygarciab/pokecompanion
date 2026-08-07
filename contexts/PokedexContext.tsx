import { createContext, useContext } from 'react';

export interface PokedexContextValue {
  selectedPokemonId: string | null;
  setSelectedPokemonId: (id: string | null) => void;
  isDesktop: boolean;
}

export const PokedexContext = createContext<PokedexContextValue>({
  selectedPokemonId: null,
  setSelectedPokemonId: () => {},
  isDesktop: false,
});

export function usePokedexContext() {
  return useContext(PokedexContext);
}
