import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AuthLoadingScreen } from '@/components/auth-loading-screen';
import { palette } from '@/constants/design';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { ContestProvider } from '@/providers/contest-provider';
import { fontAssets } from '@/ui/theme';

export default function RootLayout() {
  // Fontes do esboço da v2 (Inter e Space Grotesk). Se falharem, fica a fonte do sistema.
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  if (!fontsLoaded && !fontError) return null;

  return (
    <AuthProvider>
      <ContestProvider><RootNavigator /></ContestProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { isLoading, session } = useAuth();

  if (isLoading) return <AuthLoadingScreen />;

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        key={`${session?.user.id ?? 'guest'}:TCEGO_A01_2026`}
        screenOptions={{
          contentStyle: { backgroundColor: palette.canvas },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: palette.surface },
          headerTintColor: palette.ink,
          headerTitleStyle: { fontWeight: '700' },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Protected guard={Boolean(session)}>
          <Stack.Screen name="metas" options={{ title: 'Diário geral' }} />
          <Stack.Screen name="questoes" options={{ title: 'Baterias de questões' }} />
          <Stack.Screen name="revisoes" options={{ title: 'Revisões' }} />
          <Stack.Screen name="simulados" options={{ title: 'Simulados' }} />
          <Stack.Screen name="discursivas" options={{ title: 'Redação' }} />
          <Stack.Screen name="historico" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

