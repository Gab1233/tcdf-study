import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import Head from 'expo-router/head';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Appearance, Platform } from 'react-native';

import { activeContest } from '@/contests';
import { cleanupExpiredExportFiles } from '@/lib/data-export-file';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { AuthLoadingScreen } from '@/ui/auth-loading-screen';
import { setChosenScheme, useChosenScheme } from '@/ui/scheme';
import { fontAssets, ThemeProvider, useTheme } from '@/ui/theme';

export default function RootLayout() {
  // Fontes do esboço da v2 (Inter e Space Grotesk). Se falharem, fica a fonte do sistema.
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // Modo claro/escuro escolhido no topo da aba Hoje.
  const scheme = useChosenScheme();

  useEffect(() => {
    // Avisos e seletores do sistema acompanham o modo do app.
    if (scheme) Appearance.setColorScheme?.(scheme);
  }, [scheme]);

  useEffect(() => {
    if (Platform.OS !== 'web') cleanupExpiredExportFiles();
  }, []);

  if ((!fontsLoaded && !fontError) || !scheme) return null;

  return (
    <AuthProvider>
      {/* Título da aba do navegador na Web; no celular não aparece. */}
      <Head>
        <title>CONFEF Study</title>
      </Head>
      <ThemeProvider scheme={scheme} setScheme={setChosenScheme}>
        <RootNavigator />
      </ThemeProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { isLoading, session } = useAuth();
  const { colors, scheme } = useTheme();

  if (isLoading) return <AuthLoadingScreen />;

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        key={`${session?.user.id ?? 'guest'}:${activeContest.id}`}
        screenOptions={{
          contentStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Protected guard={Boolean(session)}>
          <Stack.Screen name="historico" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
