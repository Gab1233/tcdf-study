import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { Appearance } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AuthLoadingScreen } from '@/components/auth-loading-screen';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { ContestProvider } from '@/providers/contest-provider';
import { useChosenScheme } from '@/ui/scheme';
import { applyScheme, colors, currentScheme, fontAssets } from '@/ui/theme';

export default function RootLayout() {
  // Fontes do esboço da v2 (Inter e Space Grotesk). Se falharem, fica a fonte do sistema.
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // Modo claro/escuro escolhido no topo da aba Hoje. Trocar refaz as telas (key) com as cores novas.
  const scheme = useChosenScheme();
  if (scheme) applyScheme(scheme);
  useEffect(() => {
    // Avisos e seletores do sistema acompanham o modo do app.
    if (scheme) Appearance.setColorScheme?.(scheme);
  }, [scheme]);
  if ((!fontsLoaded && !fontError) || !scheme) return null;

  return (
    <AuthProvider>
      <ContestProvider><RootNavigator key={scheme} /></ContestProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { isLoading, session } = useAuth();

  if (isLoading) return <AuthLoadingScreen />;

  return (
    <>
      <StatusBar style={currentScheme() === 'dark' ? 'light' : 'dark'} />
      <Stack
        key={`${session?.user.id ?? 'guest'}:TCEGO_A01_2026`}
        screenOptions={{
          contentStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.ink,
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

