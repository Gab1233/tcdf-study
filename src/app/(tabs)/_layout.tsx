import { Tabs } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions } from 'react-native';

import { palette } from '@/constants/design';
import { useAuth } from '@/providers/auth-provider';

const tabIcons: Record<string, string> = {
  index: '●',
  edital: '▤',
  registrar: '＋',
  progresso: '◔',
  mais: '⋯',
  dashboard: '▦',
  diagnostico: '◉',
  plano: '✓',
  conta: '♙',
};

export default function TabsLayout() {
  const { session } = useAuth();
  const { width } = useWindowDimensions();
  const usesSidebar = width >= 900;

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveBackgroundColor: usesSidebar ? palette.primarySoft : undefined,
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.muted,
        tabBarItemStyle: usesSidebar ? styles.sidebarItem : styles.bottomItem,
        tabBarLabelPosition: usesSidebar ? 'beside-icon' : 'below-icon',
        tabBarLabelStyle: usesSidebar ? styles.sidebarLabel : styles.bottomLabel,
        tabBarPosition: usesSidebar ? 'left' : 'bottom',
        tabBarStyle: usesSidebar ? styles.sidebar : styles.bottomBar,
        tabBarIcon: ({ color }) => (
          <Text accessibilityElementsHidden style={[styles.icon, { color }]}>
            {tabIcons[route.name]}
          </Text>
        ),
      })}>
      <Tabs.Protected guard={Boolean(session)}>
        <Tabs.Screen name="index" options={{ title: 'Hoje' }} />
        <Tabs.Screen name="plano" options={{ title: 'Plano' }} />
        <Tabs.Screen name="registrar" options={{ title: 'Registrar' }} />
        <Tabs.Screen name="progresso" options={{ title: 'Progresso' }} />
        <Tabs.Screen name="mais" options={{ title: 'Mais' }} />
        <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
        <Tabs.Screen name="diagnostico" options={{ title: 'Diagnóstico' }} />
      </Tabs.Protected>
      <Tabs.Screen name="edital" options={{ title: 'Edital' }} />
      <Tabs.Screen name="conta" options={{ title: 'Conta' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bottomBar: {
    backgroundColor: palette.surface,
    borderTopColor: palette.line,
    height: 70,
    paddingTop: 6,
    paddingBottom: 7,
  },
  bottomItem: {
    borderRadius: 10,
  },
  bottomLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  sidebar: {
    width: 210,
    paddingHorizontal: 12,
    paddingTop: 24,
    backgroundColor: palette.surface,
    borderRightColor: palette.line,
  },
  sidebarItem: {
    minHeight: 52,
    borderRadius: 10,
    marginVertical: 3,
    paddingHorizontal: 12,
  },
  sidebarLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  icon: {
    fontSize: 20,
    lineHeight: 23,
    fontWeight: '700',
  },
});
