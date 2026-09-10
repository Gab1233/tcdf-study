import { StyleSheet, Text, View } from 'react-native';

import { AppScreen, SectionTitle } from '@/components/app-screen';
import { ContentCard, StatusPill } from '@/components/content-card';
import { SettingsLink } from '@/components/settings-link';
import { AppColors } from '@/constants/app-theme';

const studyPlan = [
  { subject: 'Direito Administrativo', duration: '2h20', topic: 'Atos administrativos' },
  { subject: 'AFO', duration: '2h10', topic: 'Orçamento Público' },
  {
    subject: 'RLM e Matemática Financeira',
    duration: '1h35',
    topic: 'Lógica proposicional',
  },
];

export default function TodayScreen() {
  return (
    <AppScreen
      title="Hoje"
      description="Visão do ciclo e das atividades planejadas para o dia."
      action={<SettingsLink />}>
      <View style={styles.cycleRow}>
        <Text style={styles.cycleLabel}>Ciclo de estudo</Text>
        <Text style={styles.cycleValue}>Dia A</Text>
      </View>

      <SectionTitle>Plano do dia</SectionTitle>
      <View style={styles.grid}>
        {studyPlan.map((item) => (
          <ContentCard
            key={item.subject}
            title={item.subject}
            detail={item.topic}
            trailing={<Text style={styles.duration}>{item.duration}</Text>}>
            <StatusPill>Prioridade alta</StatusPill>
          </ContentCard>
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  cycleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 18,
    borderRadius: 12,
    backgroundColor: AppColors.primary,
  },
  cycleLabel: {
    color: '#D9E6F2',
    fontSize: 14,
    fontWeight: '600',
  },
  cycleValue: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  grid: {
    gap: 14,
  },
  duration: {
    color: AppColors.primary,
    fontSize: 16,
    fontWeight: '700',
  },
});
