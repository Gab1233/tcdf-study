import { StyleSheet, Switch, Text, View } from 'react-native';
import { AppScreen, Card, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';

export default function GoalsScreen() {
  return <AppScreen title="Metas e configurações" subtitle="Personalize sua rotina de preparação">
    <SectionTitle>Metas de estudo</SectionTitle><Card><Setting title="Meta semanal" detail="Não definida" /><Divider /><Setting title="Questões por semana" detail="Não definida" /><Divider /><Setting title="Dias de estudo" detail="Não definidos" /></Card>
    <SectionTitle>Preferências</SectionTitle><Card><Setting title="Lembretes diários" detail="Desativados" toggle /><Divider /><Setting title="Tema" detail="Claro" /><Divider /><Setting title="Duração padrão" detail="Não definida" /></Card>
    <SectionTitle>Sobre</SectionTitle><Card><Text style={styles.name}>TCDF Study</Text><Text style={styles.detail}>Versão de demonstração · V0.3</Text><Text style={styles.disclaimer}>Sua conta já pode ser autenticada. Metas, atividades, cálculos e demais dados de estudo ainda não são salvos nesta etapa.</Text></Card>
  </AppScreen>;
}
function Setting({ title, detail, toggle }: { title: string; detail: string; toggle?: boolean }) { return <View style={sharedStyles.row}><View style={{ flex: 1 }}><Text style={styles.name}>{title}</Text><Text style={styles.detail}>{detail}</Text></View>{toggle ? <Switch value trackColor={{ true: palette.primarySoft }} thumbColor={palette.primary} /> : <Text style={styles.chevron}>›</Text>}</View>; }
function Divider() { return <View style={sharedStyles.divider} />; }
const styles = StyleSheet.create({ name: { color: palette.ink, fontSize: 15, fontWeight: '700' }, detail: { color: palette.muted, fontSize: 13, marginTop: 4 }, chevron: { color: palette.muted, fontSize: 25 }, disclaimer: { color: palette.muted, fontSize: 13, lineHeight: 20, marginTop: 16 } });
