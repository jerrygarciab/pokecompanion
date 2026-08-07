import { Stack } from 'expo-router';

export default function TeamBuilderLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[teamId]" options={{ headerShown: true, title: 'Team Builder Chat' }} />
    </Stack>
  );
}
