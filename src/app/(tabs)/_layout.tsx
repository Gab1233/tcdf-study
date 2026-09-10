import { Tabs } from 'expo-router';

import { AppColors } from '@/constants/app-theme';

export default function MainTabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: AppColors.primary,
        tabBarInactiveTintColor: AppColors.textMuted,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
        tabBarItemStyle: {
          minHeight: 56,
          paddingVertical: 8,
        },
        tabBarStyle: {
          minHeight: 64,
          borderTopColor: AppColors.border,
          backgroundColor: AppColors.surface,
        },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Hoje' }} />
      <Tabs.Screen name="edital" options={{ title: 'Edital' }} />
      <Tabs.Screen name="registrar" options={{ title: 'Registrar' }} />
      <Tabs.Screen name="dashboard" options={{ title: 'Dashboard' }} />
      <Tabs.Screen name="diagnostico" options={{ title: 'Diagnóstico' }} />
    </Tabs>
  );
}
