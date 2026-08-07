import { Redirect } from 'expo-router';

export default function Index() {
  // Will be replaced with auth-aware redirect in a later task
  return <Redirect href="/(app)/(tabs)/pokedex" />;
}
