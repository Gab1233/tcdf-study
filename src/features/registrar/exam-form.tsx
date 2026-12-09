// Registrar › Simulado (esboço RegistrarSimulado.dc.html).
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { Store } from '@/data/v2/store';
import type { PracticeExam } from '@/data/v2/types';
import { addDays, dayTitle } from '@/domain/v2/dates';
import { blockProblem, ERROR_CAUSES, examTotals } from '@/domain/v2/exams';
import { signed } from '@/domain/v2/questions';
import { DateField } from '@/ui/date-field';
import { Button, Callout, Card, CardHeader, DeleteButton, Field, Input, Row, T } from '@/ui/kit';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from '@/ui/theme';
import { useToday } from '@/ui/use-today';
import type { Message } from './study-form';
import { messageOf, useAsync } from './use-store';

type Cell = 'correct' | 'wrong' | 'blank';
const CELLS: { key: Cell; label: string; name: string }[] = [
  { key: 'correct', label: 'C', name: 'Certas' },
  { key: 'wrong', label: 'E', name: 'Erradas' },
  { key: 'blank', label: 'B', name: 'Brancos' },
];
const digits = (t: string) => t.replace(/\D/g, '').slice(0, 3);
const num = (t: string) => (t ? Number(t) : 0);

interface Props {
  store: Store;
  editId?: string;
  onDone?: (message: string) => void;
}

export function ExamForm({ store, editId, onDone }: Props) {
  const { colors } = useTheme();
  const loaded = useAsync(`simulado:${editId ?? ''}`, () =>
    editId ? store.getExam(editId) : Promise.resolve(null),
  );
  if (editId) {
    if (loaded.loading) return <ActivityIndicator color={colors.primary} style={{ padding: 24 }} />;
    if (loaded.error) return <Callout tone="danger">{loaded.error}</Callout>;
    if (!loaded.data) return <Callout tone="danger">Este simulado não existe mais.</Callout>;
  }
  return (
    <ExamBody key={editId ?? 'novo'} store={store} initial={loaded.data ?? null} onDone={onDone} />
  );
}

function ExamBody({
  store,
  initial,
  onDone,
}: Omit<Props, 'editId'> & { initial: PracticeExam | null }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const today = useToday();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [date, setDate] = useState(initial?.examDate ?? today);
  const [minutes, setMinutes] = useState(initial?.minutes != null ? String(initial.minutes) : '');
  const [cells, setCells] = useState<Record<string, Record<Cell, string>>>(() =>
    Object.fromEntries(
      contest.blocos.map((b) => {
        const saved = initial?.blocks.find((x) => x.bloco === b.id);
        return [
          b.id,
          {
            correct: saved ? String(saved.correct) : '',
            wrong: saved ? String(saved.wrong) : '',
            blank: saved ? String(saved.blank) : '',
          },
        ];
      }),
    ),
  );
  const [causes, setCauses] = useState<Record<string, number>>(initial?.errorCauses ?? {});
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const blocks = contest.blocos.map((b) => ({
    bloco: b.id,
    correct: num(cells[b.id].correct),
    wrong: num(cells[b.id].wrong),
    blank: num(cells[b.id].blank),
  }));
  const totals = examTotals(blocks);
  const classified = ERROR_CAUSES.reduce((sum, k) => sum + (causes[k.id] ?? 0), 0);
  const { itens, minimoLiquido, alvo, superacao } = contest.objetiva;
  const top = superacao.join('–');

  async function save() {
    if (!title.trim()) return setMessage({ tone: 'danger', text: 'Dê um título ao simulado.' });
    if (title.trim().length > 200) {
      return setMessage({ tone: 'danger', text: 'O título pode ter até 200 caracteres.' });
    }
    const m = minutes ? Number(minutes) : null;
    if (m !== null && (!Number.isInteger(m) || m < 0 || m > 1440)) {
      return setMessage({ tone: 'danger', text: 'Os minutos ficam entre 0 e 1440.' });
    }
    if (notes.trim().length > 10000) {
      return setMessage({
        tone: 'danger',
        text: 'As observações podem ter até 10.000 caracteres.',
      });
    }
    const problem = contest.blocos
      .map((b, i) => {
        const p = blockProblem(blocks[i], b.itens);
        return p ? `${b.curto}: ${p}.` : null;
      })
      .find(Boolean);
    if (problem) return setMessage({ tone: 'danger', text: problem });
    if (totals.answered === 0) {
      return setMessage({ tone: 'danger', text: 'Lance o resultado de ao menos um bloco.' });
    }
    setBusy(true);
    setMessage(null);
    try {
      await store.saveExam(
        {
          examDate: date,
          title: title.trim(),
          minutes: m,
          blocks: blocks.filter((b) => b.correct + b.wrong + b.blank > 0),
          errorCauses: Object.fromEntries(Object.entries(causes).filter(([, n]) => n > 0)),
          notes: notes.trim() || null,
        },
        initial?.id,
      );
      if (initial) return onDone?.('Correção salva.');
      setTitle('');
      setMinutes('');
      setCells(
        Object.fromEntries(
          contest.blocos.map((b) => [b.id, { correct: '', wrong: '', blank: '' }]),
        ),
      );
      setCauses({});
      setNotes('');
      setMessage({ tone: 'primary', text: `Simulado salvo: líquido ${signed(totals.net)}.` });
    } catch (error) {
      setMessage({ tone: 'danger', text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!initial) return;
    setBusy(true);
    try {
      await store.deleteExam(initial.id);
      onDone?.('Simulado apagado.');
    } catch (error) {
      setMessage({ tone: 'danger', text: messageOf(error) });
      setBusy(false);
    }
  }

  return (
    <>
      <Card>
        <Field label="TÍTULO DO SIMULADO">
          <Input
            maxLength={200}
            value={title}
            onChangeText={setTitle}
            placeholder="Ex.: IA nº 3 · AFO e Auditoria"
            aria-label="Título do simulado"
            style={{ fontFamily: fonts.regular, fontSize: 15 }}
          />
          <T v="small">
            Escreva como quiser identificar: se foi gerado por IA ou se é uma prova existente.
          </T>
        </Field>
        <Row>
          <Field label="DATA" style={{ flex: 1 }}>
            <DateField
              label="Data do simulado"
              value={date}
              onChange={setDate}
              display={(iso) => dayTitle(iso, today)}
              presets={[
                { label: 'Hoje', value: today },
                { label: 'Ontem', value: addDays(today, -1) },
              ]}
              max={today}
              referenceYear={Number(today.slice(0, 4))}
            />
          </Field>
          <Field label="MINUTOS" style={{ width: 96 }}>
            <Input
              value={minutes}
              onChangeText={(t) => setMinutes(t.replace(/\D/g, '').slice(0, 4))}
              keyboardType="number-pad"
              aria-label="Minutos do simulado"
            />
          </Field>
        </Row>
      </Card>

      <Card>
        <CardHeader title="Resultado por bloco" note={`${itens} itens, como na prova`} />
        <View style={s.tableHead}>
          <Text style={[s.th, { flex: 1, textAlign: 'left' }]}>BLOCO</Text>
          {CELLS.map((c) => (
            <Text key={c.key} style={[s.th, s.cellW]}>
              {c.label}
            </Text>
          ))}
          <Text style={[s.th, s.netW]}>LÍQ.</Text>
        </View>
        {contest.blocos.map((b, i) => {
          const blockNet = blocks[i].correct - blocks[i].wrong;
          const filled = blocks[i].correct + blocks[i].wrong + blocks[i].blank > 0;
          const problem = blockProblem(blocks[i], b.itens);
          return (
            <View key={b.id} style={{ gap: 4 }}>
              <View style={s.blockRow}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.blockName}>{b.curto}</Text>
                  <Text style={s.blockMeta}>
                    {b.itens} itens · alvo {b.alvo}
                  </Text>
                </View>
                {CELLS.map((c) => (
                  <TextInput
                    key={c.key}
                    aria-label={`${c.name} em ${b.curto}`}
                    value={cells[b.id][c.key]}
                    onChangeText={(t) =>
                      setCells({ ...cells, [b.id]: { ...cells[b.id], [c.key]: digits(t) } })
                    }
                    keyboardType="number-pad"
                    selectTextOnFocus
                    style={[s.cell, s.cellW]}
                  />
                ))}
                <Text style={[s.net, s.netW]}>{filled ? signed(blockNet) : '—'}</Text>
              </View>
              {problem ? <Text style={s.problem}>{problem}</Text> : null}
            </View>
          );
        })}
        <View style={s.totalRow}>
          <T style={{ fontFamily: fonts.bold, fontSize: 14 }}>Total líquido</T>
          <Text style={s.total}>
            {signed(totals.net)}{' '}
            <Text style={s.totalMeta}>
              / {itens} · meta {alvo}
            </Text>
          </Text>
        </View>
        <T v="small">
          {totals.answered === 0
            ? `Meta ${alvo} · superação ${top}.`
            : totals.net >= superacao[0]
              ? `Na faixa de superação (${top}).`
              : totals.net >= alvo
                ? `Meta de ${alvo} alcançada. Superação: ${top}.`
                : `Faltam ${alvo - totals.net} para a meta de ${alvo}. Superação: ${top}.`}
        </T>
        <T v="small" style={{ color: colors.faint }}>
          Mín. do edital: {minimoLiquido}.
        </T>
      </Card>

      <Card>
        <View style={{ gap: 2 }}>
          <T v="h2">De onde vieram os erros</T>
          <T v="small">Depois da correção. Vai para o diagnóstico.</T>
        </View>
        <View style={s.causes}>
          {ERROR_CAUSES.map((k, i) => {
            const value = causes[k.id] ?? 0;
            return (
              <View key={k.id} style={[s.cause, i > 0 && s.causeBorder]}>
                <T style={{ flex: 1, fontSize: 13, lineHeight: 18 }}>{k.label}</T>
                <View style={s.causeSteps}>
                  <Pressable
                    role="button"
                    aria-label={`Menos: ${k.label}`}
                    onPress={() => setCauses({ ...causes, [k.id]: Math.max(0, value - 1) })}
                    style={s.step}
                  >
                    <Text style={[s.stepText, { color: colors.muted }]}>−</Text>
                  </Pressable>
                  <Text style={s.causeValue}>{value}</Text>
                  <Pressable
                    role="button"
                    aria-label={`Mais: ${k.label}`}
                    onPress={() => setCauses({ ...causes, [k.id]: value + 1 })}
                    style={s.step}
                  >
                    <Text style={[s.stepText, { color: colors.primary }]}>+</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
        <Text
          style={[
            s.causeCheck,
            { color: classified === totals.wrong ? colors.primary : colors.orangeInk },
          ]}
        >
          {classified === totals.wrong
            ? `Todos os ${totals.wrong} erros classificados.`
            : `${classified} de ${totals.wrong} erros classificados.`}
        </Text>
      </Card>

      <Card style={{ gap: 8 }}>
        <View style={{ gap: 2 }}>
          <T v="h2">Observações</T>
          <T v="small">
            Opcional. Gestão de tempo, matérias que pesaram ou ajustes para o próximo.
          </T>
        </View>
        <Input
          multiline
          maxLength={10000}
          value={notes}
          onChangeText={setNotes}
          aria-label="Observações do simulado"
          placeholder="Ex.: perdi tempo na parte de contabilidade; acertei a estratégia de chute."
        />
      </Card>

      {message ? <Callout tone={message.tone}>{message.text}</Callout> : null}
      <Button
        title={busy ? 'Salvando…' : initial ? 'Salvar correção' : 'Salvar simulado'}
        onPress={save}
        disabled={busy}
      />
      {initial ? (
        <>
          <Button kind="quiet" title="Cancelar correção" onPress={() => onDone?.('')} />
          <DeleteButton title="Apagar este simulado" disabled={busy} onConfirm={remove} />
        </>
      ) : null}
    </>
  );
}

const styles = createThemedStyles((colors) => ({
  tableHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  th: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted, textAlign: 'center' },
  cellW: { width: 46 },
  netW: { width: 44 },
  blockRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  blockName: { fontFamily: fonts.bold, fontSize: 14, color: colors.ink },
  blockMeta: { fontFamily: fonts.regular, fontSize: 11, color: colors.muted },
  cell: {
    height: 44,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: 10,
    textAlign: 'center',
    fontFamily: fonts.numbers,
    fontSize: 17,
    color: colors.ink,
    backgroundColor: colors.surface,
    padding: 0,
  },
  net: { fontFamily: fonts.numbers, fontSize: 16, color: colors.ink, textAlign: 'right' },
  problem: { fontFamily: fonts.semibold, fontSize: 12, color: colors.danger },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 10,
  },
  total: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
  totalMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.muted },
  causes: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, overflow: 'hidden' },
  cause: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12, paddingRight: 4 },
  causeBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  causeSteps: { flexDirection: 'row', alignItems: 'center' },
  step: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: fonts.regular, fontSize: 20 },
  causeValue: {
    minWidth: 24,
    textAlign: 'center',
    fontFamily: fonts.numbers,
    fontSize: 17,
    color: colors.ink,
  },
  causeCheck: { fontFamily: fonts.bold, fontSize: 13 },
}));
