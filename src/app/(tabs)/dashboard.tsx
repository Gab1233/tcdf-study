import { StyleSheet, Text, View } from 'react-native';

import { AppScreen, SectionTitle } from '@/components/app-screen';
import { SettingsLink } from '@/components/settings-link';
import { AppColors } from '@/constants/app-theme';

const metrics = ['Horas', 'Questões', 'Aproveitamento', 'Retenção', 'Cobertura', 'Domínio'];

export default function DashboardScreen() {
  return (
    <AppScreen
      title="Dashboard"
      description="Indicadores gerais da preparação. Os cálculos serão implementados futuramente."
      action={<SettingsLink />}>
      <SectionTitle>Indicadores</SectionTitle>
      <View style={styles.grid}>
        {metrics.map((metric) => (
          <View key={metric} style={styles.metricCard}>
            <Text style={styles.metricLabel}>{metric}</Text>
            <Text style={styles.placeholder}>—</Text>
            <Text style={styles.detail}>Sem dados reais</Text>
          </View>
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricCard: {
    minWidth: 145,
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: 140,
    justifyContent: 'space-between',
    padding: 18,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  metricLabel: {
    color: AppColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  placeholder: {
    color: AppColors.primary,
    fontSize: 32,
    fontWeight: '700',
  },
  detail: {
    color: AppColors.textMuted,
    fontSize: 12,
  },
});
