// Link "‹ Mais" (ou outro rótulo) no topo das seções da aba Mais.
import { Pressable, Text } from 'react-native';

import { Icon } from '@/ui/icons';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from '@/ui/theme';

export function BackLink({ onBack, label = 'Mais' }: { onBack: () => void; label?: string }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  return (
    <Pressable role="link" aria-label={`Voltar para ${label}`} onPress={onBack} style={s.back}>
      <Icon name="chevron-left" size={18} color={colors.primary} />
      <Text style={s.backText}>{label}</Text>
    </Pressable>
  );
}

const styles = createThemedStyles((colors) => ({
  back: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
  backText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.primary },
}));
