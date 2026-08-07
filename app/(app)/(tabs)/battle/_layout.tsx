import { Stack } from 'expo-router';

export default function BattleLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[sessionId]" options={{ headerShown: true, title: 'Battle Assistant' }} />
    </Stack>
  );
}
