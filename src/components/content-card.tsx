import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { AppColors } from '@/constants/app-theme';

type ContentCardProps = PropsWithChildren<{
  title: string;
  detail?: string;
  trailing?: ReactNode;
}>;

export function ContentCard({ title, detail, trailing, children }: ContentCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        </View>
        {trailing}
      </View>
      {children}
    </View>
  );
}

export function MetadataRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metadataRow}>
      <Text style={styles.metadataLabel}>{label}</Text>
      <Text style={styles.metadataValue}>{value}</Text>
    </View>
  );
}

export function StatusPill({ children }: PropsWithChildren) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 20,
    gap: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerText: {
    flex: 1,
    gap: 4,
  },
  title: {
    color: AppColors.text,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '700',
  },
  detail: {
    color: AppColors.textMuted,
    fontSize: 14,
    lineHeight: 20,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: AppColors.surfaceMuted,
  },
  metadataLabel: {
    flex: 1,
    color: AppColors.textMuted,
    fontSize: 14,
  },
  metadataValue: {
    color: AppColors.text,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
  },
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: AppColors.primarySoft,
  },
  pillText: {
    color: AppColors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
});
