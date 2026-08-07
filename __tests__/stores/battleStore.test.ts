import { describe, it, expect, beforeEach } from 'vitest';

import { useBattleStore } from '../../stores/battleStore';

describe('battleStore', () => {
  beforeEach(() => {
    useBattleStore.setState({ battleState: null, sessionId: null });
  });

  describe('startSession', () => {
    it('initializes battle state with empty fields', () => {
      useBattleStore.getState().startSession('team-123');

      const state = useBattleStore.getState();
      expect(state.sessionId).toBe('team-123');
      expect(state.battleState).not.toBeNull();
      expect(state.battleState!.userTeam).toEqual([]);
      expect(state.battleState!.opponentRevealed).toEqual([]);
      expect(state.battleState!.fieldConditions.weather).toBe('none');
      expect(state.battleState!.fieldConditions.terrain).toBe('none');
      expect(state.battleState!.fieldConditions.hazards).toEqual({
        userSide: [],
        opponentSide: [],
      });
      expect(state.battleState!.fieldConditions.screens).toEqual({
        userSide: [],
        opponentSide: [],
      });
      expect(state.battleState!.fieldConditions.speedModifiers).toEqual([]);
      expect(state.battleState!.activeUserPokemon).toBeNull();
      expect(state.battleState!.activeOpponentPokemon).toBeNull();
    });
  });

  describe('updateOpponent', () => {
    beforeEach(() => {
      useBattleStore.getState().startSession('team-123');
    });

    it('adds a new opponent Pokémon', () => {
      useBattleStore.getState().updateOpponent({
        name: 'Garchomp',
        knownMoves: ['Earthquake'],
        estimatedHpPercent: 100,
      });

      const revealed = useBattleStore.getState().battleState!.opponentRevealed;
      expect(revealed).toHaveLength(1);
      expect(revealed[0].name).toBe('Garchomp');
      expect(revealed[0].knownMoves).toEqual(['Earthquake']);
      expect(revealed[0].estimatedHpPercent).toBe(100);
    });

    it('merges moves for existing Pokémon without duplicates', () => {
      const { updateOpponent } = useBattleStore.getState();
      updateOpponent({
        name: 'Garchomp',
        knownMoves: ['Earthquake', 'Dragon Claw'],
        estimatedHpPercent: 100,
      });
      updateOpponent({
        name: 'Garchomp',
        knownMoves: ['Earthquake', 'Swords Dance'],
        estimatedHpPercent: 75,
      });

      const revealed = useBattleStore.getState().battleState!.opponentRevealed;
      expect(revealed).toHaveLength(1);
      expect(revealed[0].knownMoves).toEqual(['Earthquake', 'Dragon Claw', 'Swords Dance']);
      expect(revealed[0].estimatedHpPercent).toBe(75);
    });

    it('does not allow more than 6 opponent Pokémon', () => {
      const { updateOpponent } = useBattleStore.getState();

      for (let i = 1; i <= 6; i++) {
        updateOpponent({
          name: `Pokemon${i}`,
          knownMoves: ['Tackle'],
          estimatedHpPercent: 100,
        });
      }

      // Attempt to add a 7th
      updateOpponent({
        name: 'Pokemon7',
        knownMoves: ['Splash'],
        estimatedHpPercent: 100,
      });

      const revealed = useBattleStore.getState().battleState!.opponentRevealed;
      expect(revealed).toHaveLength(6);
      expect(revealed.find((p) => p.name === 'Pokemon7')).toBeUndefined();
    });

    it('limits known moves to max 4 per Pokémon', () => {
      const { updateOpponent } = useBattleStore.getState();
      updateOpponent({
        name: 'Garchomp',
        knownMoves: ['Earthquake', 'Dragon Claw'],
        estimatedHpPercent: 100,
      });
      updateOpponent({
        name: 'Garchomp',
        knownMoves: ['Swords Dance', 'Scale Shot', 'Iron Head'],
        estimatedHpPercent: 80,
      });

      const revealed = useBattleStore.getState().battleState!.opponentRevealed;
      expect(revealed[0].knownMoves).toHaveLength(4);
    });

    it('clamps HP to 0-100 range', () => {
      const { updateOpponent } = useBattleStore.getState();

      updateOpponent({
        name: 'Snorlax',
        knownMoves: [],
        estimatedHpPercent: 150,
      });
      expect(useBattleStore.getState().battleState!.opponentRevealed[0].estimatedHpPercent).toBe(
        100,
      );

      updateOpponent({
        name: 'Snorlax',
        knownMoves: [],
        estimatedHpPercent: -20,
      });
      expect(useBattleStore.getState().battleState!.opponentRevealed[0].estimatedHpPercent).toBe(0);
    });

    it('does nothing if no session is active', () => {
      useBattleStore.setState({ battleState: null, sessionId: null });

      useBattleStore.getState().updateOpponent({
        name: 'Pikachu',
        knownMoves: ['Thunderbolt'],
        estimatedHpPercent: 100,
      });

      expect(useBattleStore.getState().battleState).toBeNull();
    });
  });

  describe('updateField', () => {
    beforeEach(() => {
      useBattleStore.getState().startSession('team-123');
    });

    it('updates weather', () => {
      useBattleStore.getState().updateField({ weather: 'sun' });
      expect(useBattleStore.getState().battleState!.fieldConditions.weather).toBe('sun');
    });

    it('updates terrain', () => {
      useBattleStore.getState().updateField({ terrain: 'electric' });
      expect(useBattleStore.getState().battleState!.fieldConditions.terrain).toBe('electric');
    });

    it('updates hazards', () => {
      useBattleStore.getState().updateField({
        hazards: { userSide: ['Stealth Rock'], opponentSide: ['Spikes'] },
      });
      expect(useBattleStore.getState().battleState!.fieldConditions.hazards).toEqual({
        userSide: ['Stealth Rock'],
        opponentSide: ['Spikes'],
      });
    });

    it('updates screens', () => {
      useBattleStore.getState().updateField({
        screens: { userSide: ['Light Screen'], opponentSide: [] },
      });
      expect(useBattleStore.getState().battleState!.fieldConditions.screens).toEqual({
        userSide: ['Light Screen'],
        opponentSide: [],
      });
    });

    it('updates speed modifiers', () => {
      useBattleStore.getState().updateField({
        speedModifiers: ['Tailwind', 'Trick Room'],
      });
      expect(useBattleStore.getState().battleState!.fieldConditions.speedModifiers).toEqual([
        'Tailwind',
        'Trick Room',
      ]);
    });

    it('preserves other field conditions when updating one', () => {
      useBattleStore.getState().updateField({ weather: 'rain' });
      useBattleStore.getState().updateField({ terrain: 'grassy' });

      const { fieldConditions } = useBattleStore.getState().battleState!;
      expect(fieldConditions.weather).toBe('rain');
      expect(fieldConditions.terrain).toBe('grassy');
    });

    it('does nothing if no session is active', () => {
      useBattleStore.setState({ battleState: null, sessionId: null });
      useBattleStore.getState().updateField({ weather: 'sand' });
      expect(useBattleStore.getState().battleState).toBeNull();
    });
  });

  describe('endSession', () => {
    it('clears battle state and session ID', () => {
      useBattleStore.getState().startSession('team-123');
      useBattleStore.getState().updateOpponent({
        name: 'Garchomp',
        knownMoves: ['Earthquake'],
        estimatedHpPercent: 100,
      });
      useBattleStore.getState().updateField({ weather: 'sand' });

      useBattleStore.getState().endSession();

      const state = useBattleStore.getState();
      expect(state.battleState).toBeNull();
      expect(state.sessionId).toBeNull();
    });
  });
});
