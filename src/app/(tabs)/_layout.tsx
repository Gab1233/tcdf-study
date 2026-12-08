// Abas da v2: Hoje, Registrar, Edital, Progresso e Mais, com a faixa do cronômetro em cima.
import { Tabs } from 'expo-router';

import { useAuth } from '@/providers/auth-provider';
import { AppTabBar } from '@/ui/tab-bar';
import { colors } from '@/ui/theme';

export default function TabsLayout() {
  const { session } = useAuth();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
      tabBar={(props) => <AppTabBar {...props} />}
    >
      <Tabs.Protected guard={Boolean(session)}>
        <Tabs.Screen name="index" options={{ title: 'Hoje' }} />
        <Tabs.Screen name="registrar" options={{ title: 'Registrar' }} />
        <Tabs.Screen name="progresso" options={{ title: 'Progresso' }} />
        <Tabs.Screen name="mais" options={{ title: 'Mais' }} />
        {/* Telas antigas: fora da barra até saírem do app. */}
        <Tabs.Screen name="plano" options={{ href: null }} />
        <Tabs.Screen name="dashboard" options={{ href: null }} />
        <Tabs.Screen name="diagnostico" options={{ href: null }} />
      </Tabs.Protected>
      <Tabs.Screen name="edital" options={{ title: 'Edital' }} />
      <Tabs.Screen name="conta" options={{ title: 'Conta' }} />
    </Tabs>
  );
}
