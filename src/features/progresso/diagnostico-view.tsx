// Progresso › Diagnóstico: texto do período, pronto para colar na conversa com a IA.
import * as Clipboard from 'expo-clipboard';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { JournalEntry } from '@/data/v2/types';
import { Icon } from '@/ui/icons';
import { Button, Callout, Card, Input, Screen, T } from '@/ui/kit';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from '@/ui/theme';

import {
  diagnosticHeader,
  diagnosticSections,
  diagnosticText,
  SECTIONS,
  type DiagnosticInput,
  type SectionId,
} from './diagnostico';
import { emptyPeriodText, type PeriodId, type ProgressData, type Range } from './logic';

export function DiagnosticoView({
  data,
  loading,
  error,
  range,
  period,
  today,
  picker,
  onBack,
}: {
  data: (ProgressData & { journal: JournalEntry[] }) | null;
  loading: boolean;
  error: string | null;
  range: Range | null;
  period: PeriodId;
  today: string;
  picker: ReactNode;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const [off, setOff] = useState<ReadonlySet<SectionId>>(new Set());
  const [question, setQuestion] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const flip = (id: SectionId) => {
    setCopied(false);
    setCopyError(null);
    setOff((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const input: DiagnosticInput | null =
    data && range
      ? {
          c: contest,
          data,
          journal: data.journal,
          range,
          period,
          today,
          sections: new Set(SECTIONS.map((x) => x.id).filter((id) => !off.has(id))),
          question: question.trim(),
        }
      : null;
  const header = input ? diagnosticHeader(input) : null;
  const sections = input ? diagnosticSections(input) : [];

  const copy = async () => {
    if (!input) return;
    setCopyError(null);
    try {
      await Clipboard.setStringAsync(diagnosticText(input));
      setCopied(true);
    } catch {
      setCopyError(
        'Não foi possível copiar para a área de transferência. Selecione e copie o texto da prévia.',
      );
    }
  };

  return (
    <Screen>
      <Pressable role="link" aria-label="Voltar para Progresso" onPress={onBack} style={s.back}>
        <Icon name="chevron-left" size={18} color={colors.primary} />
        <Text style={s.backText}>Progresso</Text>
      </Pressable>
      <View style={{ gap: 4 }}>
        <T v="h1">Diagnóstico</T>
        <T v="small">
          Um resumo do período, pronto para colar na conversa com a IA que acompanha seus estudos.
        </T>
      </View>

      <View style={{ gap: 8 }}>
        <T v="label">PERÍODO</T>
        {picker}
      </View>

      <View style={{ gap: 8 }}>
        <T v="label">INCLUIR</T>
        <View style={s.toggles}>
          {SECTIONS.map((x) => {
            const on = !off.has(x.id);
            return (
              <Pressable
                key={x.id}
                role="checkbox"
                aria-checked={on}
                aria-label={x.label}
                onPress={() => flip(x.id)}
                style={[s.toggle, on && s.toggleOn]}
              >
                {on ? <Icon name="check" size={14} color={colors.onPrimary} width={2.4} /> : null}
                <Text style={[s.toggleText, on && s.toggleTextOn]}>{x.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <T v="label">PERGUNTA PARA A IA (OPCIONAL)</T>
        <Input
          multiline
          value={question}
          onChangeText={(v) => {
            setQuestion(v);
            setCopied(false);
          }}
          placeholder="Ex.: o que devo ajustar na próxima semana?"
          aria-label="Pergunta para a IA"
        />
      </View>

      {loading && !data ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? (
        <Callout tone="danger" icon="x">
          {error}
        </Callout>
      ) : null}
      {!range ? <Callout tone="neutral">{emptyPeriodText(period)}</Callout> : null}

      {header ? (
        <Card style={{ gap: 12 }}>
          <T v="label">PRÉVIA DO TEXTO</T>
          <View style={{ gap: 2 }}>
            <Text selectable style={s.title}>
              {header.title}
            </Text>
            <Text selectable style={s.line}>
              {header.line}
            </Text>
          </View>
          {sections.map((x) => (
            <View key={x.title} style={{ gap: 4 }}>
              <Text selectable style={s.secTitle}>
                {x.title}
              </Text>
              {x.lines.map((l, k) => (
                <Text key={k} selectable style={s.line}>
                  – {l}
                </Text>
              ))}
            </View>
          ))}
          {question.trim() ? (
            <Text selectable style={s.line}>
              <Text style={s.secTitle}>PERGUNTA: </Text>
              {question.trim()}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {copyError ? (
        <Callout tone="danger" icon="x">
          {copyError}
        </Callout>
      ) : null}
      <Button
        title={copied ? 'Copiado. Cole na conversa' : 'Copiar diagnóstico'}
        icon={copied ? 'check' : 'doc'}
        disabled={!input}
        onPress={() => void copy()}
      />
      <T v="small" style={{ textAlign: 'center' }}>
        O texto vai sem nome nem e-mail. Você cola onde quiser.
      </T>
    </Screen>
  );
}

const styles = createThemedStyles((colors) => ({
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  backText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.primary },
  toggles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
  },
  toggleOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleText: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  toggleTextOn: { color: colors.onPrimary },
  title: { fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  secTitle: { fontFamily: fonts.bold, fontSize: 13, color: colors.ink },
  line: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.muted },
}));
