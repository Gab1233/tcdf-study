// Registrar › Discursiva (esboço RegistrarDiscursiva.dc.html).
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { Store } from '@/data/v2/store';
import type { Essay } from '@/data/v2/types';
import { addDays, dayTitle } from '@/domain/v2/dates';
import { decimal, essayScore } from '@/domain/v2/exams';
import { DateField } from '@/ui/date-field';
import {
  Button,
  Callout,
  Card,
  CardHeader,
  DeleteButton,
  Field,
  Input,
  Row,
  Segmented,
  T,
} from '@/ui/kit';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from '@/ui/theme';
import { useToday } from '@/ui/use-today';
import { GRADERS } from './logic';
import type { Message } from './study-form';
import { messageOf, useAsync } from './use-store';

const d = contest.discursiva;
const SCALE = Array.from({ length: d.escala[1] - d.escala[0] + 1 }, (_, i) =>
  String(d.escala[0] + i),
);
const weight = (n: number) => decimal(n, Number.isInteger(n) ? 0 : 1);
const FORMULA = `[${d.criterios.map((c) => `(${c.sigla}×${weight(c.peso)})`).join(' + ')}] ÷ ${d.divisor}`;
type Grader = (typeof GRADERS)[number]['id'];

interface Props {
  store: Store;
  editId?: string;
  onDone?: (message: string) => void;
}

export function EssayForm({ store, editId, onDone }: Props) {
  const { colors } = useTheme();
  const loaded = useAsync(`discursiva:${editId ?? ''}`, () =>
    editId ? store.getEssay(editId) : Promise.resolve(null),
  );
  if (editId) {
    if (loaded.loading) return <ActivityIndicator color={colors.primary} style={{ padding: 24 }} />;
    if (loaded.error) return <Callout tone="danger">{loaded.error}</Callout>;
    if (!loaded.data) return <Callout tone="danger">Esta discursiva não existe mais.</Callout>;
  }
  return (
    <EssayBody key={editId ?? 'novo'} store={store} initial={loaded.data ?? null} onDone={onDone} />
  );
}

function EssayBody({ store, initial, onDone }: Omit<Props, 'editId'> & { initial: Essay | null }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const today = useToday();
  const [theme, setTheme] = useState(initial?.theme ?? '');
  const [date, setDate] = useState(initial?.essayDate ?? today);
  const [minutes, setMinutes] = useState(initial?.minutes != null ? String(initial.minutes) : '');
  const [lines, setLines] = useState(initial?.lines != null ? String(initial.lines) : '');
  const [grades, setGrades] = useState<Record<string, number | null>>(() =>
    Object.fromEntries(
      d.criterios.map((c) => {
        const saved = initial?.[c.id as 'cac' | 'ot' | 'dlp'];
        return [c.id, saved ?? null];
      }),
    ),
  );
  const [grader, setGrader] = useState<Grader | null>(
    (GRADERS.find((g) => g.id === initial?.correctedBy)?.id as Grader | undefined) ?? null,
  );
  const [body, setBody] = useState(initial?.body ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const score = essayScore(grades, d.criterios, d.divisor);
  const scoreColor =
    score === null
      ? colors.faint
      : score < d.minimo
        ? colors.orange
        : score >= d.seguranca
          ? colors.primary
          : colors.ink;

  async function save() {
    if (!theme.trim()) return setMessage({ tone: 'danger', text: 'Escreva o tema.' });
    if (theme.trim().length > 500) {
      return setMessage({ tone: 'danger', text: 'O tema pode ter até 500 caracteres.' });
    }
    const n = (t: string) => (t ? Number(t) : null);
    const m = n(minutes);
    const l = n(lines);
    if (m !== null && (!Number.isInteger(m) || m < 0 || m > 1440)) {
      return setMessage({ tone: 'danger', text: 'Os minutos ficam entre 0 e 1440.' });
    }
    if (l !== null && (!Number.isInteger(l) || l < 0 || l > 1000)) {
      return setMessage({ tone: 'danger', text: 'As linhas ficam entre 0 e 1000.' });
    }
    if (body.trim().length > 50000) {
      return setMessage({ tone: 'danger', text: 'O texto pode ter até 50.000 caracteres.' });
    }
    setBusy(true);
    setMessage(null);
    try {
      await store.saveEssay(
        {
          essayDate: date,
          theme: theme.trim(),
          minutes: m,
          lines: l,
          cac: grades.cac ?? null,
          ot: grades.ot ?? null,
          dlp: grades.dlp ?? null,
          score: score === null ? null : Math.round(score * 100) / 100,
          correctedBy: grader,
          body: body.trim() || null,
        },
        initial?.id,
      );
      if (initial) return onDone?.('Correção salva.');
      setTheme('');
      setMinutes('');
      setLines('');
      setGrades(Object.fromEntries(d.criterios.map((c) => [c.id, null])));
      setGrader(null);
      setBody('');
      setMessage({
        tone: 'primary',
        text: score === null ? 'Discursiva salva.' : `Discursiva salva: nota ${decimal(score)}.`,
      });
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
      await store.deleteEssay(initial.id);
      onDone?.('Discursiva apagada.');
    } catch (error) {
      setMessage({ tone: 'danger', text: messageOf(error) });
      setBusy(false);
    }
  }

  const numberField = (label: string, value: string, set: (v: string) => void) => (
    <Field label={label} style={{ flex: 1 }}>
      <Input
        value={value}
        onChangeText={(t) => set(t.replace(/\D/g, '').slice(0, 4))}
        keyboardType="number-pad"
        aria-label={label}
      />
    </Field>
  );

  return (
    <>
      {!d.liberada ? (
        <Callout tone="orange">
          Escrita suspensa no plano atual: ela só entra depois da sua liberação. O registro já fica
          pronto.
        </Callout>
      ) : null}
      <Card>
        <Field label="TEMA">
          <Input
            maxLength={500}
            value={theme}
            onChangeText={setTheme}
            aria-label="Tema"
            placeholder="Ex.: achado de auditoria em pagamento sem atesto"
            style={{ fontFamily: fonts.regular, fontSize: 15 }}
          />
        </Field>
        <Row>
          <Field label="DATA" style={{ flex: 1.4 }}>
            <DateField
              label="Data da discursiva"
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
          {numberField('MINUTOS', minutes, setMinutes)}
          {numberField('LINHAS', lines, setLines)}
        </Row>
        <T v="small">
          Edital: {d.linhas[0]} a {d.linhas[1]} linhas.
        </T>
      </Card>

      <Card>
        <CardHeader
          title="Correção"
          note={`critérios do edital, ${d.escala[0]} a ${d.escala[1]}`}
        />
        {d.criterios.map((c) => (
          <View key={c.id} style={{ gap: 6 }}>
            <T style={{ fontFamily: fonts.semibold, fontSize: 13 }}>
              {c.nome} ({c.sigla}){' '}
              <Text style={{ color: colors.muted }}>· peso {weight(c.peso)}</Text>
            </T>
            <Segmented
              label={`${c.nome} (${c.sigla})`}
              options={SCALE.map((v) => ({ id: v, label: v }))}
              value={grades[c.id] === null ? null : String(grades[c.id])}
              height={38}
              onChange={(v) => {
                const next = Number(v);
                setGrades({ ...grades, [c.id]: grades[c.id] === next ? null : next });
              }}
            />
          </View>
        ))}
        <View style={s.score}>
          <View style={{ flex: 1, gap: 2 }}>
            <T style={s.scoreLabel}>NOTA</T>
            <T style={s.formula}>{FORMULA}</T>
          </View>
          <Text style={[s.scoreValue, { color: scoreColor }]}>
            {score === null ? '—' : decimal(score)}
          </Text>
        </View>
        <T v="small">
          Mínimo {d.minimo} · segurança {d.seguranca} · alvo {d.alvo.join('–')}.
        </T>
        <Field label="QUEM CORRIGIU">
          <Segmented
            label="Quem corrigiu"
            options={GRADERS}
            value={grader}
            height={38}
            onChange={(v) => setGrader(grader === v ? null : v)}
          />
        </Field>
        <Field label="O QUE REESCREVER">
          <Input
            multiline
            maxLength={50000}
            value={body}
            onChangeText={setBody}
            aria-label="O que reescrever"
            placeholder="Ex.: faltou o efeito do achado e a recomendação com prazo."
          />
        </Field>
      </Card>

      {message ? <Callout tone={message.tone}>{message.text}</Callout> : null}
      <Button
        title={busy ? 'Salvando…' : initial ? 'Salvar correção' : 'Salvar discursiva'}
        onPress={save}
        disabled={busy}
      />
      {initial ? (
        <>
          <Button kind="quiet" title="Cancelar correção" onPress={() => onDone?.('')} />
          <DeleteButton title="Apagar esta discursiva" disabled={busy} onConfirm={remove} />
        </>
      ) : null}
    </>
  );
}

const styles = createThemedStyles((colors) => ({
  score: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.bg,
    borderRadius: 12,
    padding: 12,
  },
  scoreLabel: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted },
  formula: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  scoreValue: { fontFamily: fonts.display, fontSize: 30 },
}));
