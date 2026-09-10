import { StyleSheet, Text, View } from 'react-native';
import { AppScreen, Card, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';

export default function DashboardScreen() {
  return <AppScreen title="Dashboard" subtitle="Uma visão simples da sua evolução">
    <View style={sharedStyles.grid}>{['TEMPO REALIZADO', 'QUESTÕES', 'TÓPICOS REVISTOS'].map((label) => <Card key={label} style={sharedStyles.gridCard}><Text style={sharedStyles.label}>{label}</Text><Text style={sharedStyles.value}>—</Text><Text style={styles.waiting}>Aguardando dados</Text></Card>)}</View>
    <SectionTitle>Ritmo semanal</SectionTitle><EmptyState />
    <SectionTitle>Distribuição por disciplina</SectionTitle><EmptyState />
  </AppScreen>;
}
function EmptyState() { return <Card><Text style={styles.emptyTitle}>Sem dados suficientes</Text><Text style={styles.emptyText}>Registre atividades reais para visualizar este indicador.</Text></Card>; }
const styles = StyleSheet.create({ waiting: { color: palette.muted, fontSize: 13, fontWeight: '600', marginTop: 5 }, emptyTitle: { color: palette.ink, fontSize: 16, fontWeight: '700' }, emptyText: { color: palette.muted, fontSize: 14, lineHeight: 21, marginTop: 6 } });
