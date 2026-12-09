// Tela de carregamento ao restaurar a sessão, usando o tema claro/escuro da v2.
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { activeContest } from '@/contests';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from './theme';

export function AuthLoadingScreen() {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const title = activeContest.nome.split('—')[0]?.trim() || 'Study';
  return (
    <SafeAreaView style={s.safeArea}>
      <View accessibilityLiveRegion="polite" style={s.content}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={s.title}>{title.toUpperCase()} STUDY</Text>
        <Text style={s.message}>Restaurando sua sessão…</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = createThemedStyles((colors) => ({
  safeArea: { flex: 1, backgroundColor: colors.bg },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  title: { color: colors.primary, fontFamily: fonts.bold, fontSize: 13, letterSpacing: 1.5 },
  message: { color: colors.muted, fontFamily: fonts.regular, fontSize: 15 },
}));
