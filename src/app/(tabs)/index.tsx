import { StyleSheet, Text, View } from 'react-native';

import { AppScreen, Card, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { SettingsLink } from '@/components/settings-link';
import { palette } from '@/constants/design';

export default function TodayScreen() {
  return (
    <AppScreen title="Hoje" subtitle="Seu plano de estudos para o dia" action={<SettingsLink />}>
      <Card style={styles.focusCard}><Text style={styles.focusLabel}>PRÓXIMO BLOCO</Text><Text style={styles.focusTitle}>Aguardando planejamento</Text><Text style={styles.focusDescription}>Nenhum bloco de estudo real foi programado.</Text></Card>

      <SectionTitle>Visão do dia</SectionTitle>
      <View style={sharedStyles.grid}>
        <MetricCard label="TEMPO PLANEJADO" value="—" detail="Aguardando dados" />
        <MetricCard label="TEMPO REALIZADO" value="—" detail="Aguardando dados" />
        <MetricCard label="QUESTÕES" value="—" detail="Aguardando dados" />
      </View>

      <SectionTitle>Agenda</SectionTitle><Card><Text style={styles.empty}>Nenhuma atividade planejada para hoje.</Text></Card>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  focusCard: {
    backgroundColor: '#123D38',
    borderColor: '#123D38',
    padding: 22,
  },
  focusLabel: {
    color: '#AAD2C8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  focusTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    marginTop: 24,
    marginBottom: 5,
  },
  focusDescription: {
    color: '#D5E7E2',
    fontSize: 15,
    lineHeight: 22,
  },
  empty: { color: palette.muted, fontSize: 14, lineHeight: 21 },
});
