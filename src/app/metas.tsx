import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppScreen, Card, SectionTitle, sharedStyles } from '@/components/app-screen';
import { palette } from '@/constants/design';
import type { OfficialCatalog } from '@/data/repositories/catalog-repository';
import { getDailyJournalNote, saveDailyJournalNote } from '@/data/repositories/daily-journal-repository';
import { getStudyPlanSnapshot } from '@/data/repositories/study-plan-repository';
import { isValidCivilDate } from '@/domain/dashboard-metrics';
import { currentFortalezaDate } from '@/domain/diagnostic';
import { shiftJournalDate } from '@/domain/daily-journal';
import { createUuid } from '@/domain/uuid';
import type { StudyPlan, UUID } from '@/domain/models';
import { useOfficialCatalog } from '@/hooks/use-official-catalog';
import { useAuth } from '@/providers/auth-provider';

type JournalNote = NonNullable<Awaited<ReturnType<typeof getDailyJournalNote>>>;
type JournalDraft = {
  id: UUID;
  operationId: UUID;
  text: string;
  difficulties: string;
  baseUpdatedAt: string | null;
  dirty: boolean;
  attempted: boolean;
};

export default function JournalScreen() {
  const { user } = useAuth();
  const { catalog, isLoading: catalogLoading } = useOfficialCatalog();
  if (!user) return <AppScreen title="Diário geral" subtitle="Seu espaço de observações" statusMessage="Entre para consultar seus registros"><Card><Text style={styles.detail}>Entre na sua conta para abrir o diário.</Text></Card></AppScreen>;
  return <JournalWorkspace key={`${user.id}:${catalog.notice.id}`} userId={user.id as UUID} catalog={catalog} catalogLoading={catalogLoading}/>;
}

function JournalWorkspace({ userId, catalog, catalogLoading }: { userId: UUID; catalog: OfficialCatalog; catalogLoading: boolean }) {
  const [date, setDate] = useState(() => currentFortalezaDate());
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const requests = useRef(0);
  const drafts = useRef(new Map<string, JournalDraft>());
  const validDate = isValidCivilDate(date);

  const loadPlan = useCallback(async () => {
    const ticket = ++requests.current;
    setLoading(true);
    setError(null);
    try {
      const snapshot = await getStudyPlanSnapshot(userId, catalog.notice);
      if (requests.current === ticket) setPlan(snapshot.plan);
    } catch (caught) {
      if (requests.current === ticket) setError(message(caught));
    } finally {
      if (requests.current === ticket) setLoading(false);
    }
  }, [userId, catalog.notice]);

  useEffect(() => {
    if (!catalogLoading) void loadPlan();
    return () => { requests.current++; };
  }, [catalogLoading, loadPlan]);

  return <AppScreen title="Diário geral" subtitle="Onde parei, como continuar e o que planejo" statusMessage="Uma observação geral por dia · America/Fortaleza">
    <Card>
      <Text style={styles.detail}>Escreva livremente sobre seu dia de estudos e sua rotina. As observações salvas aparecem no diagnóstico do período escolhido.</Text>
      <Text style={styles.label}>Data da observação</Text>
      <TextInput accessibilityLabel="Data da observação" editable={!saving} inputMode="numeric" maxLength={10} onChangeText={setDate} placeholder="AAAA-MM-DD" style={styles.dateInput} value={date}/>
      <View style={styles.actions}>
        <Action disabled={saving || !validDate} label="← Anterior" onPress={() => setDate(shiftJournalDate(date, -1))}/>
        <Action disabled={saving} label="Hoje" onPress={() => setDate(currentFortalezaDate())}/>
        <Action disabled={saving || !validDate} label="Seguinte →" onPress={() => setDate(shiftJournalDate(date, 1))}/>
      </View>
      {validDate ? <Text style={styles.detail}>{formatDate(date)}</Text> : <Text accessibilityRole="alert" style={styles.error}>Informe uma data válida no formato AAAA-MM-DD.</Text>}
    </Card>
    {(loading || catalogLoading) && <Card><ActivityIndicator color={palette.primary}/><Text style={styles.detail}>Abrindo seu diário…</Text></Card>}
    {error && <Card><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Action label="Tentar novamente" onPress={() => void loadPlan()}/></Card>}
    {!loading && !catalogLoading && !error && !plan && <Card><Text style={styles.detail}>Configure seu plano em Meu Plano para registrar as observações.</Text><Action label="Atualizar" onPress={() => void loadPlan()}/></Card>}
    {!loading && !catalogLoading && !error && plan && validDate && <JournalEditor key={`${plan.id}:${date}`} planId={plan.id} date={date} drafts={drafts.current} onSavingChange={setSaving}/>}
  </AppScreen>;
}

function JournalEditor({ planId, date, drafts, onSavingChange }: { planId: UUID; date: string; drafts: Map<string, JournalDraft>; onSavingChange: (value: boolean) => void }) {
  const key = `${planId}:${date}`;
  const [draft, setDraft] = useState<JournalDraft | null>(() => drafts.get(key) ?? null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [conflict, setConflict] = useState<JournalNote | null>(null);
  const mounted = useRef(true);
  const requests = useRef(0);
  const savingGuard = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; requests.current++; onSavingChange(false); };
  }, [onSavingChange]);

  const load = useCallback(async () => {
    if (savingGuard.current) return;
    const ticket = ++requests.current;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      const note = await getDailyJournalNote(planId, date);
      if (!mounted.current || ticket !== requests.current) return;
      const local = drafts.get(key);
      if (local?.dirty) {
        setDraft(local);
        setConflict(note && local.baseUpdatedAt !== note.updatedAt ? note : null);
      } else {
        setDraft(fromNote(note));
        setConflict(null);
      }
    } catch (caught) {
      if (mounted.current && ticket === requests.current) setError(message(caught));
    } finally {
      if (mounted.current && ticket === requests.current) setLoading(false);
    }
  }, [planId, date, drafts, key]);

  useFocusEffect(useCallback(() => {
    void load();
    return () => { requests.current++; };
  }, [load]));

  function edit(text: string) {
    if (!draft || loading || savingGuard.current) return;
    const next = { ...draft, text, dirty: true, operationId: draft.attempted ? createUuid() : draft.operationId, attempted: false };
    drafts.set(key, next);
    setDraft(next);
    setSuccess(null);
  }

  function resolveConflict(useSaved: boolean) {
    if (!conflict || !draft) return;
    const next = fromNote(conflict);
    if (!useSaved) { next.text = draft.text; next.dirty = true; }
    // Difficulties belong to the diagnostic editor: always retain the confirmed remote value.
    if (next.dirty) drafts.set(key, next); else drafts.delete(key);
    setDraft(next);
    setConflict(null);
    setError(null);
    setSuccess(useSaved ? 'Versão salva carregada.' : 'Seu texto foi mantido. Clique em Salvar observação para confirmá-lo.');
  }

  async function save() {
    if (!draft?.dirty || loading || savingGuard.current || conflict) return;
    savingGuard.current = true;
    const sent = { ...draft, attempted: true };
    drafts.set(key, sent);
    setDraft(sent);
    setSaving(true);
    onSavingChange(true);
    setError(null);
    setSuccess(null);
    try {
      const confirmed = await saveDailyJournalNote({ planId, date, id: sent.id, operationId: sent.operationId, text: sent.text, difficulties: sent.difficulties, expectedUpdatedAt: sent.baseUpdatedAt });
      if (confirmed.text === sent.text) {
        if (drafts.get(key)?.operationId === sent.operationId) drafts.delete(key);
        if (mounted.current) { setDraft(fromNote(confirmed)); setSuccess('Observação salva.'); }
      } else if (mounted.current) {
        setConflict(confirmed);
        setError('A versão salva mudou. Compare os textos antes de continuar.');
      }
    } catch (caught) {
      if (!mounted.current) return;
      const text = message(caught);
      setError(text);
      if (text.startsWith('Conflito:')) {
        try {
          const remote = await getDailyJournalNote(planId, date);
          if (mounted.current && remote) setConflict(remote);
        } catch {
          if (mounted.current) setError(`${text} Não foi possível consultar a versão salva; use Atualizar para tentar novamente.`);
        }
      }
    } finally {
      savingGuard.current = false;
      if (mounted.current) { setSaving(false); onSavingChange(false); }
    }
  }

  return <>
    <SectionTitle>Minha observação geral</SectionTitle>
    {loading && <Card><ActivityIndicator color={palette.primary}/><Text style={styles.detail}>Consultando a observação deste dia…</Text></Card>}
    {error && <Card><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Action disabled={saving} label="Atualizar sem descartar meu texto" onPress={() => void load()}/></Card>}
    {success && <Text accessibilityRole="alert" style={styles.success}>{success}</Text>}
    {draft && <Card>
      <TextInput accessibilityLabel="Minha observação geral" editable={!loading && !saving} multiline maxLength={8000} onChangeText={edit} placeholder="Onde parei? Como quero continuar? O que planejo para os próximos dias?" style={styles.area} value={draft.text}/>
      <Text style={styles.detail}>{draft.text.length}/8000 caracteres · {draft.dirty ? 'Rascunho não salvo; mantido enquanto esta tela estiver aberta.' : draft.baseUpdatedAt ? 'Observação salva.' : 'Ainda não há observação para este dia.'}</Text>
      <Pressable accessibilityRole="button" disabled={loading || saving || !draft.dirty || Boolean(conflict)} onPress={() => void save()} style={[sharedStyles.button, styles.save, (loading || saving || !draft.dirty || Boolean(conflict)) && styles.disabled]}>
        <Text style={sharedStyles.buttonText}>{saving ? 'Salvando…' : 'Salvar observação'}</Text>
      </Pressable>
    </Card>}
    {conflict && draft && <Card>
      <Text style={styles.label}>Esta observação foi alterada em outro lugar</Text>
      <Text style={styles.detail}>Seu texto</Text><Text selectable style={styles.conflictText}>{draft.text || '(vazio)'}</Text>
      <Text style={styles.detail}>Texto salvo</Text><Text selectable style={styles.conflictText}>{conflict.text || '(vazio)'}</Text>
      <View style={styles.actions}><Action label="Usar salvo" onPress={() => resolveConflict(true)}/><Action label="Manter meu texto" onPress={() => resolveConflict(false)}/></View>
    </Card>}
    {!loading && !error && <Action disabled={saving} label="Atualizar" onPress={() => void load()}/>}
  </>;
}

function fromNote(note: JournalNote | null): JournalDraft {
  return { id: note?.id ?? createUuid(), operationId: createUuid(), text: note?.text ?? '', difficulties: note?.difficulties ?? '', baseUpdatedAt: note?.updatedAt ?? null, dirty: false, attempted: false };
}
function Action({ label, disabled, onPress }: { label: string; disabled?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.action, disabled && styles.disabled]}><Text style={styles.link}>{label}</Text></Pressable>;
}
function message(value: unknown) { return value instanceof Error ? value.message : 'Não foi possível concluir a operação. Seu texto foi preservado; tente novamente.'; }
function formatDate(value: string) { const [year, month, day] = value.split('-'); return `${day}/${month}/${year}`; }

const styles = StyleSheet.create({
  detail: { color: palette.muted, fontSize: 13, lineHeight: 20, marginVertical: 6 },
  label: { color: palette.ink, fontSize: 14, fontWeight: '700', marginTop: 10, marginBottom: 6 },
  dateInput: { borderColor: palette.line, borderWidth: 1, borderRadius: 9, color: palette.ink, fontSize: 16, padding: 12, maxWidth: 240 },
  area: { borderColor: palette.line, borderWidth: 1, borderRadius: 10, color: palette.ink, fontSize: 16, lineHeight: 24, minHeight: 240, padding: 14, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  action: { alignSelf: 'flex-start', borderColor: palette.line, borderWidth: 1, borderRadius: 9, justifyContent: 'center', minHeight: 44, paddingHorizontal: 13, paddingVertical: 10 },
  link: { color: palette.primary, fontSize: 13, fontWeight: '700' },
  save: { marginTop: 10 },
  disabled: { opacity: .45 },
  error: { color: palette.danger, fontSize: 13, lineHeight: 20, marginBottom: 10 },
  success: { color: palette.primary, fontSize: 14, lineHeight: 21, marginBottom: 12 },
  conflictText: { backgroundColor: palette.canvas, color: palette.ink, fontSize: 14, lineHeight: 21, padding: 12, borderRadius: 8 },
});
