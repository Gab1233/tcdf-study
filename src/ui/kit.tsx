// Peças de tela da v2, no visual do esboço aprovado.
import { useEffect, useState, type PropsWithChildren, type ReactNode, type Ref } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, type IconName } from './icons';
import {
  createThemedStyles,
  fonts,
  paletteOf,
  useTheme,
  useThemedStyles,
  type Palette,
  type Scheme,
} from './theme';

// Texto ------------------------------------------------------------------------------------------

type Variant = 'h1' | 'h2' | 'label' | 'body' | 'strong' | 'small' | 'number';

export function T({ v = 'body', style, ...rest }: TextProps & { v?: Variant }) {
  const tx = useThemedStyles(textStyles);
  return <Text {...rest} style={[tx[v], style]} />;
}

// Estrutura --------------------------------------------------------------------------------------

export function Screen({
  children,
  scrollRef,
}: PropsWithChildren<{ scrollRef?: Ref<ScrollView> }>) {
  const s = useThemedStyles(styles);
  return (
    <SafeAreaView edges={['top']} style={s.safe}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={s.content}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const s = useThemedStyles(styles);
  return <View style={[s.card, style]}>{children}</View>;
}

export function CardHeader({ title, note }: { title: string; note?: string }) {
  const s = useThemedStyles(styles);
  return (
    <View style={s.cardHeader}>
      <T v="h2" role="heading">
        {title}
      </T>
      {note ? <T style={s.headerNote}>{note}</T> : null}
    </View>
  );
}

export function Field({
  label,
  hint,
  children,
  style,
}: PropsWithChildren<{ label: string; hint?: string; style?: StyleProp<ViewStyle> }>) {
  const s = useThemedStyles(styles);
  return (
    <View style={[s.field, style]}>
      <T v="label">{label}</T>
      {hint ? <T v="small">{hint}</T> : null}
      {children}
    </View>
  );
}

export function Row({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const s = useThemedStyles(styles);
  return <View style={[s.row, style]}>{children}</View>;
}

// Escolhas ---------------------------------------------------------------------------------------

export interface Option<K extends string> {
  id: K;
  label: string;
  badge?: number;
}

/** Botões lado a lado num trilho cinza; o escolhido fica branco. */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
  label,
  columns = options.length,
  height = 40,
  colorOf,
}: {
  options: readonly Option<K>[];
  value: K | null;
  onChange: (id: K) => void;
  label: string;
  columns?: number;
  height?: number;
  /** Cor do escolhido, quando não é o branco padrão. */
  colorOf?: (id: K) => { bg: string; fg: string };
}) {
  const s = useThemedStyles(styles);
  const rows: Option<K>[][] = [];
  for (let i = 0; i < options.length; i += columns) rows.push(options.slice(i, i + columns));
  return (
    <View role="radiogroup" aria-label={label} style={s.track}>
      {rows.map((row, r) => (
        <View key={r} style={s.trackRow}>
          {row.map((o) => {
            const on = o.id === value;
            const tone = on && colorOf ? colorOf(o.id) : null;
            return (
              <Pressable
                key={o.id}
                role="radio"
                aria-label={o.badge ? `${o.label} (${o.badge})` : o.label}
                aria-checked={on}
                onPress={() => onChange(o.id)}
                style={[
                  s.segment,
                  { minHeight: height },
                  on && s.segmentOn,
                  tone && { backgroundColor: tone.bg },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[s.segmentText, on && s.segmentTextOn, tone && { color: tone.fg }]}
                >
                  {o.label}
                </Text>
                {o.badge ? (
                  <View style={s.badge}>
                    <Text style={s.badgeText}>{o.badge}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Fichas redondas; a escolhida fica escura. */
export function Chips<K extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly Option<K>[];
  value: K | null;
  onChange: (id: K) => void;
  label: string;
}) {
  const s = useThemedStyles(styles);
  return (
    <View role="radiogroup" aria-label={label} style={s.chips}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            role="radio"
            aria-label={o.label}
            aria-checked={on}
            onPress={() => onChange(o.id)}
            style={[s.chip, on && s.chipOn]}
          >
            <Text style={[s.chipText, on && s.chipTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Tick({ on }: { on: boolean }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  return (
    <View style={[s.tick, on && s.tickOn]}>
      {on ? <Icon name="check" size={14} color={colors.onPrimary} width={3} /> : null}
    </View>
  );
}

export function CheckRow({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
}) {
  const s = useThemedStyles(styles);
  return (
    <Pressable
      role="checkbox"
      aria-label={label}
      aria-checked={checked}
      onPress={onToggle}
      style={s.checkRow}
    >
      <Tick on={checked} />
      <T style={s.checkLabel}>{label}</T>
    </Pressable>
  );
}

// Números ----------------------------------------------------------------------------------------

const toInt = (text: string) => {
  const digits = text.replace(/\D/g, '').slice(0, 4);
  return digits ? Number(digits) : 0;
};

/** Contador de questões: o número também aceita digitação. */
export function Counter({
  label,
  value,
  onChange,
  compact = false,
  disabled = false,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  compact?: boolean;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const minus = (
    <Pressable
      role="button"
      aria-label={`Menos ${label}`}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(Math.max(0, value - 1))}
      style={[compact ? s.stepSmall : s.stepMinus, disabled && { opacity: 0.4 }]}
    >
      <Text style={[s.stepText, compact && { color: colors.muted }]}>−</Text>
    </Pressable>
  );
  const plus = (
    <Pressable
      role="button"
      aria-label={`Mais ${label}`}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(value + 1)}
      style={[compact ? s.stepSmall : s.stepPlus, disabled && { opacity: 0.4 }]}
    >
      <Text style={[s.stepText, { color: colors.primary }]}>+</Text>
    </Pressable>
  );
  const input = (
    <TextInput
      aria-label={label}
      editable={!disabled}
      // Zero fica como dica, para o número digitado substituir em vez de somar ao "0".
      value={value ? String(value) : ''}
      placeholder="0"
      placeholderTextColor={disabled ? colors.faint : colors.ink}
      onChangeText={(t) => onChange(toInt(t))}
      keyboardType="number-pad"
      selectTextOnFocus
      style={[s.counterValue, compact && s.counterValueSmall, disabled && { color: colors.faint }]}
    />
  );
  if (compact) {
    return (
      <View style={s.counterCompact}>
        <T style={s.counterCompactLabel}>{label}</T>
        <View style={s.counterCompactRow}>
          {minus}
          {input}
          {plus}
        </View>
      </View>
    );
  }
  return (
    <View style={s.counter}>
      <T v="label">{label}</T>
      {input}
      <View style={s.counterSteps}>
        {minus}
        {plus}
      </View>
    </View>
  );
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  const s = useThemedStyles(styles);
  return (
    <View style={s.stat}>
      <T style={s.statLabel}>{label}</T>
      <T style={s.statValue}>{value}</T>
      {note ? <T style={s.statNote}>{note}</T> : null}
    </View>
  );
}

// Campos -----------------------------------------------------------------------------------------

export function Input({ style, multiline, ...rest }: TextInputProps) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  return (
    <TextInput
      placeholderTextColor={colors.faint}
      multiline={multiline}
      {...rest}
      style={[multiline ? s.textArea : s.input, style]}
    />
  );
}

export interface SelectOption<K extends string> {
  id: K;
  label: string;
  /** Número em verde antes do texto (ex.: número do tópico). */
  lead?: string;
}

export function Select<K extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Escolher',
}: {
  label: string;
  value: K | null;
  options: readonly SelectOption<K>[];
  onChange: (id: K) => void;
  placeholder?: string;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.id === value);
  return (
    <>
      <Pressable
        role="button"
        aria-label={`${label}: ${current ? current.label : placeholder}`}
        onPress={() => setOpen(true)}
        style={s.select}
      >
        <Text style={[s.selectText, !current && { color: colors.faint }]} numberOfLines={2}>
          {current?.lead ? <Text style={{ color: colors.primary }}>{current.lead} </Text> : null}
          {current ? current.label : placeholder}
        </Text>
        <Icon name="chevron-down" color={colors.muted} />
      </Pressable>
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        {options.map((o) => {
          const on = o.id === value;
          return (
            <Pressable
              key={o.id}
              role="radio"
              aria-label={o.lead ? `${o.lead} ${o.label}` : o.label}
              aria-checked={on}
              onPress={() => {
                onChange(o.id);
                setOpen(false);
              }}
              style={[s.option, on && s.optionOn]}
            >
              <Text style={s.optionText}>
                {o.lead ? <Text style={{ color: colors.primary }}>{o.lead} </Text> : null}
                {o.label}
              </Text>
              {on ? <Icon name="check" color={colors.primary} width={2.6} /> : null}
            </Pressable>
          );
        })}
      </Sheet>
    </>
  );
}

/** Janela por cima da tela, com título e botão de fechar. */
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: PropsWithChildren<{ visible: boolean; title: string; onClose: () => void }>) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <Pressable aria-label="Fechar" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.sheetHeader}>
            <T v="h2" style={{ flex: 1 }}>
              {title}
            </T>
            <Pressable role="button" aria-label="Fechar" onPress={onClose} style={s.close}>
              <Icon name="x" color={colors.muted} width={2.4} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheetBody}>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// Botões e avisos --------------------------------------------------------------------------------

type ButtonKind = 'primary' | 'dashed' | 'pill' | 'quiet' | 'danger';

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled = false,
  style,
  ariaLabel,
}: {
  title: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Nome para leitor de tela, quando o título sozinho não basta. */
  ariaLabel?: string;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const kinds = useThemedStyles(buttonKindStyles);
  const texts = useThemedStyles(buttonTextStyles);
  const fg =
    kind === 'primary' ? colors.onPrimary : kind === 'danger' ? colors.danger : colors.primary;
  return (
    <Pressable
      role="button"
      aria-label={ariaLabel ?? title}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        kinds[kind],
        disabled && { opacity: 0.5 },
        pressed && { opacity: 0.75 },
        style,
      ]}
    >
      {icon ? <Icon name={icon} color={fg} width={kind === 'dashed' ? 2.4 : 2} /> : null}
      <Text style={[s.buttonText, texts[kind]]}>{title}</Text>
    </Pressable>
  );
}

/** Apagar pede um segundo toque (o Alert do React Native não funciona na Web). */
export function DeleteButton({
  title,
  onConfirm,
  disabled = false,
}: {
  title: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed || disabled) return;
    const id = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(id);
  }, [armed, disabled]);
  return (
    <Button
      kind="danger"
      disabled={disabled}
      title={armed ? 'Toque de novo para apagar' : title}
      onPress={() => {
        if (disabled) return;
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
    />
  );
}

type Tone = 'primary' | 'orange' | 'blue' | 'neutral' | 'danger';

const tonesFor = (c: Palette): Record<Tone, { bg: string; fg: string }> => ({
  primary: { bg: c.primarySoft, fg: c.primaryDark },
  orange: { bg: c.orangeSoft, fg: c.orangeInk },
  blue: { bg: c.blueSoft, fg: c.blueInk },
  neutral: { bg: c.bg, fg: c.ink },
  danger: { bg: c.dangerSoft, fg: c.danger },
});

export const toneOf = (tone: Tone, scheme: Scheme = 'light') => tonesFor(paletteOf(scheme))[tone];

export function Callout({
  tone = 'primary',
  icon,
  lead,
  children,
}: {
  tone?: Tone;
  icon?: IconName;
  lead?: string;
  children?: ReactNode;
}) {
  const { scheme } = useTheme();
  const s = useThemedStyles(styles);
  const t = toneOf(tone, scheme);
  return (
    <View style={[s.callout, { backgroundColor: t.bg }]}>
      {icon ? <Icon name={icon} size={18} color={t.fg} /> : null}
      <Text style={[s.calloutText, { color: t.fg }]}>
        {lead ? <Text style={{ fontFamily: fonts.bold }}>{lead} </Text> : null}
        {children}
      </Text>
    </View>
  );
}

/** Explicação de como ler um cartão: fica guardada e abre ao tocar em "Como ler". */
export function HowToRead({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        role="button"
        aria-label="Como ler"
        aria-expanded={open}
        hitSlop={6}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [s.howTo, pressed && { opacity: 0.7 }]}
      >
        <Icon name="info" size={14} color={colors.primary} />
        <Text style={s.howToText}>Como ler</Text>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Icon name="chevron-down" size={14} color={colors.primary} />
        </View>
      </Pressable>
      {open ? <T v="small">{children}</T> : null}
    </View>
  );
}

// Estilos ----------------------------------------------------------------------------------------

const lift = { boxShadow: '0 1px 2px rgba(23,33,30,0.12)' } as const;

const textStyles = createThemedStyles((colors) => ({
  h1: {
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  h2: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: colors.ink },
  label: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, color: colors.muted },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink },
  strong: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink },
  small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: colors.muted },
  number: { fontFamily: fonts.numbers, fontSize: 20, color: colors.ink },
}));

const buttonKindStyles = createThemedStyles((colors) => ({
  primary: { minHeight: 52, borderRadius: 12, backgroundColor: colors.primary },
  dashed: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primaryLine,
    backgroundColor: colors.primaryWash,
  },
  pill: {
    minHeight: 40,
    borderRadius: 99,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
  },
  quiet: { minHeight: 44, borderRadius: 10 },
  danger: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    backgroundColor: colors.surface,
  },
}));

const buttonTextStyles = createThemedStyles((colors) => ({
  primary: { color: colors.onPrimary, fontSize: 16 },
  dashed: { color: colors.primary, fontSize: 14 },
  pill: { color: colors.primary, fontSize: 14, fontFamily: fonts.semibold },
  quiet: { color: colors.primary, fontSize: 14 },
  danger: { color: colors.danger, fontSize: 14 },
}));

const styles = createThemedStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1 },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    padding: 20,
    paddingBottom: 40,
    gap: 14,
  },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  headerNote: { fontFamily: fonts.regular, fontSize: 12, color: colors.muted },
  field: { gap: 6 },
  row: { flexDirection: 'row', gap: 10 },
  track: { backgroundColor: colors.track, padding: 4, borderRadius: 12, gap: 4 },
  trackRow: { flexDirection: 'row', gap: 4 },
  segment: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  segmentOn: { backgroundColor: colors.surface, ...lift },
  segmentText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  segmentTextOn: { color: colors.ink, fontFamily: fonts.bold },
  badge: {
    backgroundColor: colors.orange,
    borderRadius: 99,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 10, color: '#FFFFFF' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: 36,
    minWidth: 48,
    paddingHorizontal: 12,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { borderColor: colors.ink, backgroundColor: colors.ink },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  chipTextOn: { color: colors.onInk },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.box,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tickOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  checkLabel: { flex: 1, fontFamily: fonts.semibold, fontSize: 14 },
  counter: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 6,
  },
  counterValue: {
    fontFamily: fonts.numbers,
    fontSize: 28,
    lineHeight: 32,
    color: colors.ink,
    textAlign: 'center',
    minWidth: 56,
    padding: 0,
  },
  counterSteps: { flexDirection: 'row', gap: 6 },
  stepMinus: {
    width: 42,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepPlus: {
    width: 42,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSmall: { width: 30, height: 44, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: fonts.regular, fontSize: 20, color: colors.ink },
  counterCompact: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingTop: 6,
    alignItems: 'center',
  },
  counterCompactLabel: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.muted,
    textAlign: 'center',
  },
  counterCompactRow: { flexDirection: 'row', alignItems: 'center' },
  counterValueSmall: { fontSize: 18, lineHeight: 22, minWidth: 34 },
  stat: { flex: 1, gap: 2 },
  statLabel: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted },
  statValue: { fontFamily: fonts.numbers, fontSize: 20, color: colors.ink },
  statNote: { fontFamily: fonts.regular, fontSize: 10, color: colors.muted },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  textArea: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: 12,
    padding: 12,
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
    backgroundColor: colors.surface,
    textAlignVertical: 'top',
  },
  select: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    borderRadius: 10,
    backgroundColor: colors.surface,
  },
  selectText: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,33,30,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '85%',
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  sheetBody: { padding: 8, gap: 2 },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
  },
  optionOn: { backgroundColor: colors.primaryWash },
  optionText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 20,
    color: colors.ink,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  buttonText: { fontFamily: fonts.bold },
  callout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  calloutText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  howTo: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primaryWash,
  },
  howToText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.primary },
}));
