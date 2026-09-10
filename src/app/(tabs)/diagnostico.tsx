import { StyleSheet, Text } from 'react-native';
import { AppScreen, Card, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';

export default function DiagnosisScreen() {
  return <AppScreen title="Diagnóstico" subtitle="Identifique prioridades para o próximo ciclo">
    <Card style={styles.highlight}><Text style={styles.overline}>NÍVEL GERAL ESTIMADO</Text><Text style={styles.score}>—</Text><Text style={styles.light}>Sem dados suficientes</Text></Card>
    <SectionTitle>Pontos de atenção</SectionTitle>
    <Card><Text style={styles.name}>Aguardando dados</Text><Text style={[sharedStyles.body, { marginTop: 7 }]}>Os pontos de atenção aparecerão após registros reais suficientes.</Text></Card>
    <SectionTitle>Próxima ação sugerida</SectionTitle><Card><Text style={styles.name}>—</Text><Text style={[sharedStyles.body, { marginTop: 7 }]}>Nenhuma recomendação foi gerada.</Text></Card>
  </AppScreen>;
}
const styles = StyleSheet.create({ highlight: { backgroundColor: '#123D38', borderColor: '#123D38' }, overline: { color: '#AAD2C8', fontSize: 11, letterSpacing: 1.2, fontWeight: '800' }, score: { color: '#FFFFFF', fontSize: 27, fontWeight: '700', marginTop: 12 }, light: { color: '#D5E7E2', fontSize: 14, lineHeight: 21, marginTop: 5 }, name: { color: palette.ink, fontSize: 16, fontWeight: '700' } });
