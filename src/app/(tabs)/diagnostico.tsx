import { StyleSheet, Text, View } from 'react-native';
import { AppScreen, Card, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';

export default function DiagnosisScreen() {
  return <AppScreen title="Diagnóstico" subtitle="Identifique prioridades para o próximo ciclo">
    <Card style={styles.highlight}><Text style={styles.overline}>NÍVEL GERAL ESTIMADO</Text><Text style={styles.score}>Intermediário</Text><Text style={styles.light}>Leitura ilustrativa baseada apenas em dados de demonstração.</Text></Card>
    <SectionTitle>Pontos de atenção</SectionTitle>
    {[['Auditoria Governamental','Prioridade alta','Reforce conceitos e resolva um bloco de questões.'],['Administração Financeira','Prioridade média','Retome os tópicos com menor cobertura.'],['Direito Administrativo','Em evolução','Mantenha o ritmo atual de revisões.']].map(([name, priority, note], i) => <Card key={name}><View style={sharedStyles.row}><Text style={styles.name}>{name}</Text><View style={[sharedStyles.pill, i === 0 && styles.alert]}><Text style={[sharedStyles.pillText, i === 0 && styles.alertText]}>{priority}</Text></View></View><Text style={[sharedStyles.body, { marginTop: 10 }]}>{note}</Text></Card>)}
    <SectionTitle>Próxima ação sugerida</SectionTitle><Card><Text style={styles.name}>Revisar Auditoria Governamental</Text><Text style={[sharedStyles.body, { marginTop: 7 }]}>Separe 40 minutos para uma revisão guiada do conteúdo já estudado.</Text></Card>
  </AppScreen>;
}
const styles = StyleSheet.create({ highlight: { backgroundColor: '#123D38', borderColor: '#123D38' }, overline: { color: '#AAD2C8', fontSize: 11, letterSpacing: 1.2, fontWeight: '800' }, score: { color: '#FFFFFF', fontSize: 27, fontWeight: '700', marginTop: 12 }, light: { color: '#D5E7E2', fontSize: 14, lineHeight: 21, marginTop: 5 }, name: { flex: 1, color: palette.ink, fontSize: 16, fontWeight: '700' }, alert: { backgroundColor: '#FBE8E8' }, alertText: { color: palette.danger } });
