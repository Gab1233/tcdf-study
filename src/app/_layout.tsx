import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AuthLoadingScreen } from '@/components/auth-loading-screen';
import { palette } from '@/constants/design';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { ContestProvider, useContest } from '@/providers/contest-provider';

export default function RootLayout() {
  return (
    <AuthProvider>
      <ContestProvider><RootNavigator /></ContestProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { isLoading, session } = useAuth();
  const { catalogKey, isRestoring } = useContest();

  if (isLoading || isRestoring) return <AuthLoadingScreen />;

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        key={`${session?.user.id ?? 'guest'}:${catalogKey}`}
        screenOptions={{
          contentStyle: { backgroundColor: palette.canvas },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: palette.surface },
          headerTintColor: palette.ink,
          headerTitleStyle: { fontWeight: '700' },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Protected guard={Boolean(session)}>
          <Stack.Screen name="metas" options={{ title: 'Metas e configurações' }} />
          <Stack.Screen name="questoes" options={{ title: 'Baterias de questões' }} />
          <Stack.Screen name="revisoes" options={{ title: 'Revisões' }} />
          <Stack.Screen name="simulados" options={{ title: 'Simulados' }} />
          <Stack.Screen name="discursivas" options={{ title: 'Discursivas' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
