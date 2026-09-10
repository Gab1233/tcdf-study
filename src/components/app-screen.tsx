import type { PropsWithChildren, ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppColors, ContentMaxWidth } from '@/constants/app-theme';

type AppScreenProps = PropsWithChildren<{
  title: string;
  description: string;
  action?: ReactNode;
}>;

export function AppScreen({ title, description, action, children }: AppScreenProps) {
  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          <View style={styles.headingRow}>
            <View style={styles.headingText}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.description}>{description}</Text>
            </View>
            {action}
          </View>
          <DemoBadge />
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function DemoBadge() {
  return (
    <View style={styles.demoBadge}>
      <Text style={styles.demoText}>DADOS DE DEMONSTRAÇÃO</Text>
    </View>
  );
}

export function SectionTitle({ children }: PropsWithChildren) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: AppColors.background,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 28,
    paddingBottom: 40,
  },
  content: {
    width: '100%',
    maxWidth: ContentMaxWidth,
    gap: 20,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 16,
  },
  headingText: {
    flex: 1,
    gap: 6,
  },
  title: {
    color: AppColors.text,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  description: {
    color: AppColors.textMuted,
    fontSize: 16,
    lineHeight: 23,
  },
  demoBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: AppColors.warningSoft,
  },
  demoText: {
    color: AppColors.warning,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  sectionTitle: {
    marginTop: 4,
    color: AppColors.text,
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '700',
  },
});
