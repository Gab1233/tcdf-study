import { StyleSheet, Text, View } from 'react-native';
import { AppScreen, Card, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';

export default function DashboardScreen() {
  return <AppScreen title="Dashboard" subtitle="Uma visão simples da sua evolução">
    <View style={sharedStyles.grid}>{[['TEMPO NA SEMANA', '9h 20min', '+12%'], ['QUESTÕES', '184', '72% corretas'], ['TÓPICOS REVISTOS', '23', 'de 35 planejados']].map(([label, value, note]) => <Card key={label} style={sharedStyles.gridCard}><Text style={sharedStyles.label}>{label}</Text><Text style={sharedStyles.value}>{value}</Text><Text style={styles.good}>{note}</Text></Card>)}</View>
    <SectionTitle>Ritmo semanal</SectionTitle><Card><View style={styles.chart}>{[42, 70, 55, 86, 64, 34, 20].map((height, i) => <View key={i} style={styles.barGroup}><View style={[styles.bar, { height }]} /><Text style={styles.day}>{['S','T','Q','Q','S','S','D'][i]}</Text></View>)}</View></Card>
    <SectionTitle>Distribuição por disciplina</SectionTitle><Card>{[['Direito Constitucional','32%'],['Controle Externo','27%'],['Português','23%'],['Outras','18%']].map(([name, percent], i) => <View key={name} style={[sharedStyles.row, i > 0 && styles.item]}><Text style={styles.name}>{name}</Text><Text style={styles.percent}>{percent}</Text></View>)}</Card>
  </AppScreen>;
}
const styles = StyleSheet.create({ good: { color: palette.primary, fontSize: 13, fontWeight: '700', marginTop: 5 }, chart: { height: 130, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around' }, barGroup: { height: 120, flex: 1, alignItems: 'center', justifyContent: 'flex-end' }, bar: { width: '52%', maxWidth: 42, minWidth: 14, backgroundColor: palette.primary, borderRadius: 5 }, day: { color: palette.muted, fontSize: 11, fontWeight: '700', marginTop: 7 }, item: { borderTopWidth: 1, borderTopColor: palette.line, paddingTop: 14, marginTop: 14 }, name: { color: palette.ink, fontSize: 14, fontWeight: '600' }, percent: { color: palette.primary, fontSize: 14, fontWeight: '800' } });
