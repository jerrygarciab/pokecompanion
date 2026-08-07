import { Stack, Slot } from 'expo-router';
import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';

import PokemonDetailPanel from '../../../../components/PokemonDetailPanel';
import { ResponsiveLayout } from '../../../../components/ResponsiveLayout';
import type { PokedexContextValue } from '../../../../contexts/PokedexContext';
import { PokedexContext } from '../../../../contexts/PokedexContext';
import { useBreakpoint } from '../../../../hooks/useBreakpoint';

export default function PokedexLayout() {
  const [selectedPokemonId, setSelectedPokemonId] = useState<string | null>(null);
  const { isDesktop } = useBreakpoint();

  const contextValue: PokedexContextValue = {
    selectedPokemonId,
    setSelectedPokemonId,
    isDesktop,
  };

  // Mobile: use normal stack navigation
  if (!isDesktop) {
    return (
      <PokedexContext.Provider value={contextValue}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="[id]" options={{ headerShown: true, title: '' }} />
        </Stack>
      </PokedexContext.Provider>
    );
  }

  // Desktop: master-detail layout with ResponsiveLayout
  const detailContent = selectedPokemonId ? (
    <PokemonDetailPanel id={selectedPokemonId} />
  ) : (
    <View style={styles.placeholderContainer}>
      <Text style={styles.placeholderText}>Select a Pokémon from the list to view its details</Text>
    </View>
  );

  return (
    <PokedexContext.Provider value={contextValue}>
      <ResponsiveLayout
        desktopLayout="master-detail"
        masterContent={<Slot />}
        detailContent={detailContent}
      />
    </PokedexContext.Provider>
  );
}

const styles = StyleSheet.create({
  placeholderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#fafafa',
  },
  placeholderText: {
    fontSize: 16,
    color: '#888',
    textAlign: 'center',
  },
});
