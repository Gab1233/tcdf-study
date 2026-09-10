import { StyleSheet, Text, View } from 'react-native';

import { AppScreen, SectionTitle } from '@/components/app-screen';
import { ContentCard } from '@/components/content-card';
import { SettingsLink } from '@/components/settings-link';
import { AppColors } from '@/constants/app-theme';

const sections = ['Horas', 'Questões', 'Retenção', 'Mini-simulado', 'Discursiva', 'Metas'];

export default function DiagnosisScreen() {
  return (
    <AppScreen
      title="Diagnóstico"
      description="Estrutura do diagnóstico semanal, ainda sem cálculos ou resultados."
      action={<SettingsLink />}>
      <View style={styles.period}>
        <Text style={styles.periodLabel}>Período semanal</Text>
        <Text style={styles.periodValue}>A definir</Text>
      </View>

      <SectionTitle>Resumo da semana</SectionTitle>
      <View style={styles.grid}>
        {sections.map((section) => (
          <ContentCard key={section} title={section} detail="Aguardando dados reais" />
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  period: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    padding: 18,
    borderRadius: 12,
    backgroundColor: AppColors.primarySoft,
  },
  periodLabel: {
    color: AppColors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  periodValue: {
    color: AppColors.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  grid: {
    gap: 12,
  },
});
