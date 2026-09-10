import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { AppColors } from '@/constants/app-theme';

export function SettingsLink() {
  return (
    <Link href="/metas" asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Abrir metas e configurações"
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.label}>Metas</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  pressed: {
    opacity: 0.7,
  },
  label: {
    color: AppColors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
});
