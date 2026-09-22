import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { palette } from '@/constants/design';

export function SettingsLink() {
  return (
    <Link href="/metas" asChild>
      <Pressable accessibilityLabel="Abrir diário geral" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.label}>Diário geral</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' },
  label: { color: palette.primary, fontSize: 13, fontWeight: '700' },
  pressed: { opacity: 0.65 },
});
