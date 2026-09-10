import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { palette } from '@/constants/design';

export function SettingsLink() {
  return (
    <Link href="/metas" asChild>
      <Pressable accessibilityLabel="Abrir metas e configurações" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text accessibilityElementsHidden style={styles.icon}>⚙︎</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  button: { width: 42, height: 42, borderRadius: 12, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, alignItems: 'center', justifyContent: 'center' },
  icon: { color: palette.ink, fontSize: 19 },
  pressed: { opacity: 0.65 },
});
