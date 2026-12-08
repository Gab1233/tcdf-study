import type { PropsWithChildren, ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { demoNotice, palette } from '@/constants/design';

type AppScreenProps = PropsWithChildren<{
  title: string;
  subtitle: string;
  action?: ReactNode;
  statusMessage?: string;
}>;

export function AppScreen({ title, subtitle, action, statusMessage = demoNotice, children }: AppScreenProps) {
  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.header}>
            <View style={styles.heading}>
              <Text style={styles.brand}>CONFEF STUDY</Text>
              <Text accessibilityRole="header" style={styles.title}>
                {title}
              </Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
            </View>
            {action}
          </View>
          <StatusBadge message={statusMessage} />
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function StatusBadge({ message }: { message: string }) {
  return (
    <View accessibilityRole="text" style={styles.notice}>
      <View style={styles.noticeDot} />
      <Text style={styles.noticeText}>{message}</Text>
    </View>
  );
}

export function SectionTitle({ children }: PropsWithChildren) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export function ExpandableSection({ children, expanded, keepMounted = false, onToggle, subtitle, title }: PropsWithChildren<{
  expanded: boolean;
  keepMounted?: boolean;
  onToggle: () => void;
  subtitle?: string;
  title: string;
}>) {
  return <Card>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} aria-expanded={expanded} onPress={onToggle} style={({ pressed }) => [styles.expandButton, pressed && styles.pressed]}>
      <View style={styles.expandCopy}>
        <Text style={styles.expandTitle}>{title}</Text>
        {subtitle ? <Text style={styles.expandSubtitle}>{subtitle}</Text> : null}
      </View>
      <Text accessibilityElementsHidden importantForAccessibility="no" aria-hidden style={styles.expandIcon}>{expanded ? '−' : '+'}</Text>
    </Pressable>
    {(expanded || keepMounted) && <View
      style={[styles.expandBody, !expanded && styles.collapsedBody]}
      accessibilityElementsHidden={!expanded}
      importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
      aria-hidden={!expanded}
      pointerEvents={expanded ? 'auto' : 'none'}>
      {children}
    </View>}
  </Card>;
}

export function Card({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function MetricCard({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <Card style={sharedStyles.gridCard}>
      <Text style={sharedStyles.label}>{label}</Text>
      <Text style={sharedStyles.value}>{value}</Text>
      <Text style={sharedStyles.helper}>{detail}</Text>
    </Card>
  );
}

export const sharedStyles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  gridCard: {
    flexGrow: 1,
    flexBasis: 220,
  },
  label: {
    color: palette.muted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  value: {
    color: palette.ink,
    fontSize: 25,
    fontWeight: '700',
    marginTop: 6,
  },
  helper: {
    color: palette.muted,
    fontSize: 13,
    marginTop: 5,
  },
  body: {
    color: palette.muted,
    fontSize: 15,
    lineHeight: 22,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  divider: {
    height: 1,
    backgroundColor: palette.line,
    marginVertical: 16,
  },
  pill: {
    backgroundColor: palette.primarySoft,
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  pillText: {
    color: palette.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  button: {
    alignItems: 'center',
    backgroundColor: palette.primary,
    borderRadius: 10,
    paddingHorizontal: 18,
    paddingVertical: 13,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: palette.canvas,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  content: {
    width: '100%',
    maxWidth: 1080,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 16,
  },
  heading: {
    flex: 1,
  },
  contestSelector: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12, marginTop: 16 },
  contestOption: { backgroundColor: palette.surface, borderColor: palette.line, borderRadius: 99, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 8 },
  contestOptionSelected: { backgroundColor: palette.primarySoft, borderColor: palette.primary },
  contestText: { color: palette.ink, fontSize: 12, fontWeight: '700' },
  contestError: { color: palette.danger, fontSize: 12, marginBottom: 10 },
  brand: {
    color: palette.primary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  title: {
    color: palette.ink,
    fontSize: 32,
    lineHeight: 39,
    fontWeight: '700',
  },
  subtitle: {
    color: palette.muted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 4,
  },
  notice: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.accentSoft,
    borderRadius: 8,
    marginTop: 18,
    marginBottom: 26,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  noticeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: palette.accent,
    marginRight: 7,
  },
  noticeText: {
    flexShrink: 1,
    color: '#77551F',
    fontSize: 12,
    fontWeight: '600',
  },
  sectionTitle: {
    color: palette.ink,
    fontSize: 18,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 12,
  },
  card: {
    backgroundColor: palette.surface,
    borderColor: palette.line,
    borderWidth: 1,
    borderRadius: 14,
    padding: 18,
    marginBottom: 12,
  },
  expandButton: { alignItems: 'center', flexDirection: 'row', gap: 14, minHeight: 48 },
  expandCopy: { flex: 1, minWidth: 0 },
  expandTitle: { color: palette.ink, fontSize: 16, fontWeight: '700' },
  expandSubtitle: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 3 },
  expandIcon: { color: palette.primary, fontSize: 24, fontWeight: '600' },
  expandBody: { borderTopColor: palette.line, borderTopWidth: 1, marginTop: 14, paddingTop: 14 },
  collapsedBody: { display: 'none' },
  pressed: { opacity: .7 },
});
