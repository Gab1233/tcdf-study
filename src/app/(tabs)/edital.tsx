import { StyleSheet, Text, View } from 'react-native';
import { AppScreen, Card, MetricCard, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';

const subjects = [['Direito Constitucional', '18 de 32 tópicos', '56%'], ['Controle Externo', '11 de 24 tópicos', '46%'], ['Língua Portuguesa', '20 de 30 tópicos', '67%'], ['Auditoria Governamental', '8 de 22 tópicos', '36%']];

export default function NoticeScreen() {
  return (
    <AppScreen title="Edital" subtitle="Acompanhe a cobertura do conteúdo programático">
      <View style={sharedStyles.grid}>
        <MetricCard label="COBERTURA GERAL" value="51%" detail="57 de 112 tópicos" />
        <MetricCard label="DISCIPLINAS" value="12" detail="4 em foco nesta semana" />
      </View>
      <SectionTitle>Disciplinas prioritárias</SectionTitle>
      {subjects.map(([name, detail, percent]) => (
        <Card key={name}>
          <View style={sharedStyles.row}>
            <View style={styles.subjectContent}>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.helper}>{detail}</Text>
            </View>
            <Text style={styles.percent}>{percent}</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.progress, { width: percent as `${number}%` }]} />
          </View>
        </Card>
      ))}
    </AppScreen>
  );
}
const styles = StyleSheet.create({
  subjectContent: { flex: 1 },
  helper: { color: palette.muted, fontSize: 13, marginTop: 5 },
  name: { color: palette.ink, fontSize: 16, fontWeight: '700' },
  percent: { color: palette.primary, fontSize: 15, fontWeight: '800' },
  track: { height: 7, backgroundColor: '#E8ECEF', borderRadius: 4, marginTop: 16, overflow: 'hidden' },
  progress: { height: 7, backgroundColor: palette.primary, borderRadius: 4 },
});
