import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppScreen, Card, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';

export default function RegisterScreen() {
  return <AppScreen title="Registrar" subtitle="Registre uma sessão de estudo">
    <Card>
      <Field label="Disciplina" value="—" />
      <Field label="Assunto" value="—" />
      <View style={sharedStyles.grid}><View style={styles.half}><Field label="Tempo realizado" value="—" /></View><View style={styles.half}><Field label="Modalidade" value="—" /></View></View>
      <Text style={styles.label}>Observações</Text><TextInput editable={false} multiline value="" placeholder="Nenhum registro iniciado" style={[styles.input, styles.notes]} />
      <Pressable accessibilityState={{ disabled: true }} disabled style={[sharedStyles.button, styles.disabled]}><Text style={[sharedStyles.buttonText, { textAlign: 'center' }]}>Aguardando dados</Text></Pressable>
    </Card>
    <SectionTitle>Registros recentes</SectionTitle>
    <Card><Text style={styles.recentTitle}>Sem registros</Text><Text style={styles.muted}>As sessões realizadas aparecerão aqui.</Text></Card>
  </AppScreen>;
}
function Field({ label, value }: { label: string; value: string }) { return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput editable={false} value={value} style={styles.input} /></View>; }
const styles = StyleSheet.create({ field: { marginBottom: 16 }, half: { flexGrow: 1, flexBasis: 220 }, label: { color: palette.ink, fontSize: 13, fontWeight: '700', marginBottom: 7 }, input: { borderWidth: 1, borderColor: palette.line, borderRadius: 9, backgroundColor: '#FAFBFC', color: palette.ink, fontSize: 15, paddingHorizontal: 13, paddingVertical: 11 }, notes: { height: 86, textAlignVertical: 'top', marginBottom: 18 }, disabled: { opacity: 0.5 }, recentTitle: { color: palette.ink, fontSize: 15, fontWeight: '700' }, muted: { color: palette.muted, fontSize: 13, marginTop: 5 } });
