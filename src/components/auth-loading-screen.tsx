import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@/constants/design';

export function AuthLoadingScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View accessibilityLiveRegion="polite" style={styles.content}>
        <ActivityIndicator color={palette.primary} size="large" />
        <Text style={styles.title}>CONFEF STUDY</Text>
        <Text style={styles.message}>Restaurando sua sessão…</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.canvas },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  title: { color: palette.primary, fontSize: 13, fontWeight: '800', letterSpacing: 1.5 },
  message: { color: palette.muted, fontSize: 15 },
});
