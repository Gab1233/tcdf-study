import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppScreen, Card, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { SettingsLink } from '@/components/settings-link';
import { palette } from '@/constants/design';

const agenda = [
  { time: '08:00', subject: 'Direito Constitucional', activity: 'Revisão' },
  { time: '14:00', subject: 'Controle Externo', activity: 'Teoria' },
  { time: '19:30', subject: 'Língua Portuguesa', activity: 'Questões' },
];

export default function TodayScreen() {
  return (
    <AppScreen title="Hoje" subtitle="Seu plano de estudos para o dia" action={<SettingsLink />}>
      <Card style={styles.focusCard}>
        <View style={sharedStyles.row}>
          <Text style={styles.focusLabel}>PRÓXIMO BLOCO</Text>
          <View style={styles.timePill}>
            <Text style={styles.time}>50 min</Text>
          </View>
        </View>
        <Text style={styles.focusTitle}>Direito Constitucional</Text>
        <Text style={styles.focusDescription}>
          Controle de constitucionalidade · Revisão teórica
        </Text>
        <Link href="/registrar" asChild>
          <Pressable
            accessibilityHint="Abre a tela de registro demonstrativo"
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
            <Text style={sharedStyles.buttonText}>Registrar sessão</Text>
          </Pressable>
        </Link>
      </Card>

      <SectionTitle>Visão do dia</SectionTitle>
      <View style={sharedStyles.grid}>
        <MetricCard label="TEMPO PLANEJADO" value="2h 30min" detail="3 blocos de estudo" />
        <MetricCard label="QUESTÕES" value="40" detail="Meta demonstrativa" />
        <MetricCard label="SEQUÊNCIA" value="6 dias" detail="Ritmo ilustrativo" />
      </View>

      <SectionTitle>Agenda demonstrativa</SectionTitle>
      <Card>
        {agenda.map((item, index) => (
          <View key={`${item.time}-${item.subject}`} style={[styles.agendaRow, index > 0 && styles.agendaBorder]}>
            <Text style={styles.agendaTime}>{item.time}</Text>
            <View style={styles.agendaContent}>
              <Text style={styles.agendaSubject}>{item.subject}</Text>
              <Text style={styles.agendaActivity}>{item.activity}</Text>
            </View>
            <View accessibilityLabel="Atividade pendente" style={styles.check} />
          </View>
        ))}
      </Card>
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
  timePill: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 99,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  time: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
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
  primaryButton: {
    alignSelf: 'flex-start',
    backgroundColor: palette.accent,
    borderRadius: 10,
    marginTop: 20,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  pressed: {
    opacity: 0.75,
  },
  agendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
  },
  agendaBorder: {
    borderTopWidth: 1,
    borderTopColor: palette.line,
  },
  agendaTime: {
    width: 54,
    color: palette.primary,
    fontSize: 13,
    fontWeight: '800',
  },
  agendaContent: {
    flex: 1,
  },
  agendaSubject: {
    color: palette.ink,
    fontSize: 15,
    fontWeight: '700',
  },
  agendaActivity: {
    color: palette.muted,
    fontSize: 13,
    marginTop: 3,
  },
  check: {
    width: 19,
    height: 19,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#AAB6C1',
    marginLeft: 12,
  },
});
