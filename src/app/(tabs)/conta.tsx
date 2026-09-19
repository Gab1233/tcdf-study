import Constants from 'expo-constants';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AppScreen, Card, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';
import { exportPersonalData } from '@/data/repositories/data-export-repository';
import { DataExportController, runCurrentExportAction, type ExportResult } from '@/domain/data-export-controller';
import { saveOrShareExport } from '@/lib/data-export-file';
import { useAuth } from '@/providers/auth-provider';

type FormMode = 'SIGN_IN' | 'SIGN_UP';

export default function AccountScreen() {
  const { configurationError, session, signIn, signOut, signUp } = useAuth();
  const [mode, setMode] = useState<FormMode>('SIGN_IN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const exportController = useMemo(() => new DataExportController((accountId) => exportPersonalData(accountId, Constants.expoConfig?.version ?? '1.0.0')), []);
  const mountedRef = useRef(true);
  const accountIdRef = useRef<string | null>(session?.user.id ?? null);
  const uiOperationRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      uiOperationRef.current += 1;
      exportController.setAccount(null);
    };
  }, [exportController]);

  useEffect(() => {
    const accountId = session?.user.id ?? null;
    accountIdRef.current = accountId;
    uiOperationRef.current += 1;
    exportController.setAccount(accountId);
    setExportResult(null);
    setError(null);
    setMessage(null);
    setIsExporting(false);
    setIsSaving(false);
  }, [exportController, session?.user.id]);

  async function generateExport() {
    const operation = ++uiOperationRef.current;
    const accountId = session?.user.id ?? null;
    const isCurrent = () => mountedRef.current && accountIdRef.current === accountId && uiOperationRef.current === operation;
    setIsExporting(true); setError(null); setMessage(null); setExportResult(null);
    await runCurrentExportAction({ action: () => exportController.run(), isCurrent,
      onSuccess: (result) => { setExportResult(result); setMessage('Arquivo JSON gerado neste dispositivo. Confira o resumo antes de salvar ou compartilhar.'); },
      onError: (caught) => setError(caught instanceof Error ? caught.message : 'Não foi possível gerar a exportação. Tente novamente.'),
      onFinally: () => setIsExporting(false),
    });
  }

  async function saveExport() {
    if (!session) return;
    const operation = ++uiOperationRef.current;
    const accountId = session.user.id;
    const isCurrent = () => mountedRef.current && accountIdRef.current === accountId && uiOperationRef.current === operation;
    setIsSaving(true); setError(null); setMessage(null);
    await runCurrentExportAction({ action: async () => { const current = exportController.current(accountId); return saveOrShareExport(current, () => { if (!isCurrent()) throw new Error('A conta ou a operação mudou. Gere uma nova exportação.'); exportController.assertResult(current); }); }, isCurrent,
      onSuccess: (action) => setMessage(action.message),
      onError: (caught) => setError(caught instanceof Error ? caught.message : 'Não foi possível salvar ou compartilhar o arquivo. Tente novamente.'),
      onFinally: () => setIsSaving(false),
    });
  }

  async function submit() {
    setError(null);
    setMessage(null);
    if (!email.trim() || !password) {
      setError('Preencha email e senha.');
      return;
    }
    if (mode === 'SIGN_UP' && password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }

    setIsSubmitting(true);
    const result = mode === 'SIGN_IN'
      ? await signIn(email, password)
      : await signUp(email, password);
    setIsSubmitting(false);
    setError(result.error);
    setMessage(result.message);
    if (!result.error) setPassword('');
  }

  async function leaveAccount() {
    setError(null);
    setMessage(null);
    setIsSubmitting(true);
    const result = await signOut();
    setIsSubmitting(false);
    setError(result.error);
    setMessage(result.message);
  }

  if (session) {
    return (
      <AppScreen title="Sua conta" subtitle="Sessão protegida do TCE-GO Study" statusMessage="Sessão restaurada com segurança">
        <Card>
          <Text style={styles.eyebrow}>CONTA CONECTADA</Text>
          <Text style={styles.accountEmail}>{session.user.email ?? 'Email não informado'}</Text>
          <Text style={styles.helper}>Seus dados pessoais ficam isolados pela sua identidade no Supabase.</Text>
          {error && <Feedback kind="error" text={error} />}
          {message && <Feedback kind="success" text={message} />}
          <SubmitButton disabled={isSubmitting} label="Sair da conta" onPress={leaveAccount} />
        </Card>
        <Card style={styles.exportCard}>
          <Text style={styles.eyebrow}>EXPORTAÇÃO JSON</Text>
          <Text style={styles.exportTitle}>Exportar meus dados</Text>
          <Text style={styles.helper}>Inclui todos os seus planos, inclusive arquivados, seus registros históricos, referências necessárias do edital e preferências locais de domínio permitidas.</Text>
          <View style={styles.warning}><Text style={styles.feedbackText}>O arquivo é JSON legível e versionado, contém informações pessoais e preserva IDs, relações, estados, valores nulos, datas e durações em segundos.</Text></View>
          <Text style={styles.helper}>A coleta usa leituras sucessivas, não é uma fotografia atômica. Evite editar dados durante a geração. Nada é enviado automaticamente.</Text>
          <Text style={styles.restoreWarning}>Este arquivo contém seus registros. A restauração automática ainda não está implementada.</Text>
          {isExporting && <View style={styles.progress}><ActivityIndicator color={palette.primary} /><Text style={styles.feedbackText}>Lendo todas as páginas dos seus registros…</Text></View>}
          {exportResult && <View style={styles.summary}>
            <Text style={styles.summaryTitle}>Resumo da exportação</Text>
            <Text style={styles.feedbackText}>{Object.values(exportResult.data.counts_by_type).reduce((sum, count) => sum + count, 0)} registros pessoais em {exportResult.data.records.study_plans.length} plano(s).</Text>
            <Text style={styles.feedbackText}>{exportResult.data.catalog_references.syllabus_nodes.length} referência(s) do edital e {exportResult.data.local_preferences.entries.length} preferência(s) local(is).</Text>
          </View>}
          <SubmitButton disabled={isExporting || isSaving} label={exportResult ? 'Gerar novamente' : 'Gerar exportação JSON'} loading={isExporting} onPress={generateExport} />
          {exportResult && <SubmitButton disabled={isExporting || isSaving} label={Platform.OS === 'web' ? 'Baixar arquivo JSON' : 'Salvar ou compartilhar arquivo'} loading={isSaving} onPress={saveExport} />}
        </Card>
      </AppScreen>
    );
  }

  return (
    <AppScreen
      title="Acesse sua conta"
      subtitle="Entre para acessar suas áreas pessoais"
      statusMessage="O edital oficial continua disponível sem login">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Card style={styles.authCard}>
          <View accessibilityRole="tablist" style={styles.modeSelector}>
            <ModeButton active={mode === 'SIGN_IN'} label="Entrar" onPress={() => setMode('SIGN_IN')} />
            <ModeButton active={mode === 'SIGN_UP'} label="Criar conta" onPress={() => setMode('SIGN_UP')} />
          </View>

          <Text style={styles.formTitle}>{mode === 'SIGN_IN' ? 'Bem-vindo de volta' : 'Comece sua preparação'}</Text>
          <Text style={styles.helper}>
            {mode === 'SIGN_IN'
              ? 'Use o email e a senha cadastrados.'
              : 'Cadastre-se com email e uma senha de pelo menos 6 caracteres.'}
          </Text>

          <Text nativeID="email-label" style={styles.label}>Email</Text>
          <TextInput
            accessibilityLabelledBy="email-label"
            autoCapitalize="none"
            autoComplete="email"
            editable={!isSubmitting && !configurationError}
            inputMode="email"
            onChangeText={setEmail}
            placeholder="voce@exemplo.com"
            placeholderTextColor={palette.muted}
            style={styles.input}
            value={email}
          />

          <Text nativeID="password-label" style={styles.label}>Senha</Text>
          <TextInput
            accessibilityLabelledBy="password-label"
            autoCapitalize="none"
            autoComplete={mode === 'SIGN_IN' ? 'current-password' : 'new-password'}
            editable={!isSubmitting && !configurationError}
            onChangeText={setPassword}
            onSubmitEditing={() => void submit()}
            placeholder="Mínimo de 6 caracteres"
            placeholderTextColor={palette.muted}
            secureTextEntry
            style={styles.input}
            value={password}
          />

          {configurationError && <Feedback kind="warning" text={configurationError} />}
          {error && <Feedback kind="error" text={error} />}
          {message && <Feedback kind="success" text={message} />}

          <SubmitButton
            disabled={isSubmitting || Boolean(configurationError)}
            label={mode === 'SIGN_IN' ? 'Entrar' : 'Criar conta'}
            loading={isSubmitting}
            onPress={submit}
          />
        </Card>
      </KeyboardAvoidingView>
    </AppScreen>
  );
}

function ModeButton({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.modeButton, active && styles.modeButtonActive, pressed && styles.pressed]}>
      <Text style={[styles.modeText, active && styles.modeTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Feedback({ kind, text }: { kind: 'error' | 'success' | 'warning'; text: string }) {
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.feedback, styles[`${kind}Feedback`]]}>
      <Text style={[styles.feedbackText, kind === 'error' && styles.errorText]}>{text}</Text>
    </View>
  );
}

function SubmitButton({ disabled, label, loading, onPress }: { disabled: boolean; label: string; loading?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [sharedStyles.button, styles.submit, disabled && styles.disabled, pressed && styles.pressed]}>
      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={sharedStyles.buttonText}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  authCard: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22 },
  modeSelector: { flexDirection: 'row', backgroundColor: palette.canvas, borderRadius: 10, padding: 4, marginBottom: 24 },
  modeButton: { flex: 1, alignItems: 'center', borderRadius: 8, paddingVertical: 10 },
  modeButtonActive: { backgroundColor: palette.surface },
  modeText: { color: palette.muted, fontSize: 14, fontWeight: '700' },
  modeTextActive: { color: palette.primary },
  formTitle: { color: palette.ink, fontSize: 22, fontWeight: '700' },
  helper: { color: palette.muted, fontSize: 14, lineHeight: 21, marginTop: 6, marginBottom: 22 },
  label: { color: palette.ink, fontSize: 13, fontWeight: '700', marginBottom: 7 },
  input: { backgroundColor: '#FAFBFC', borderColor: palette.line, borderRadius: 9, borderWidth: 1, color: palette.ink, fontSize: 16, marginBottom: 16, minHeight: 48, paddingHorizontal: 13, paddingVertical: 11 },
  feedback: { borderRadius: 8, marginTop: 2, padding: 12 },
  errorFeedback: { backgroundColor: '#FBECEC' },
  successFeedback: { backgroundColor: palette.primarySoft },
  warningFeedback: { backgroundColor: palette.accentSoft },
  feedbackText: { color: palette.ink, fontSize: 13, lineHeight: 19 },
  errorText: { color: palette.danger },
  submit: { marginTop: 18, minHeight: 48, justifyContent: 'center' },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.72 },
  eyebrow: { color: palette.primary, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  accountEmail: { color: palette.ink, fontSize: 22, fontWeight: '700', marginTop: 12 },
  exportCard: { marginTop: 16 },
  exportTitle: { color: palette.ink, fontSize: 20, fontWeight: '700', marginTop: 10 },
  warning: { backgroundColor: palette.accentSoft, borderRadius: 8, padding: 12 },
  restoreWarning: { color: palette.ink, fontSize: 14, fontWeight: '700', lineHeight: 21 },
  progress: { alignItems: 'center', flexDirection: 'row', gap: 10, marginTop: 16 },
  summary: { backgroundColor: palette.primarySoft, borderRadius: 8, gap: 5, marginTop: 16, padding: 12 },
  summaryTitle: { color: palette.primary, fontSize: 14, fontWeight: '800' },
});
