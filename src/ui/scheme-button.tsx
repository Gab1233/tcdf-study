// Botão redondo do topo da aba Hoje: troca entre o modo claro e o escuro.
import { Pressable } from 'react-native';

import { Icon } from './icons';
import { createThemedStyles, useTheme, useThemedStyles } from './theme';

export function SchemeButton() {
  const { colors, scheme, setScheme } = useTheme();
  const s = useThemedStyles(styles);
  const dark = scheme === 'dark';
  return (
    <Pressable
      role="button"
      aria-label={dark ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'}
      onPress={() => setScheme(dark ? 'light' : 'dark')}
      hitSlop={6}
      style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}
    >
      <Icon name={dark ? 'sun' : 'moon'} size={18} color={colors.primary} />
    </Pressable>
  );
}

const styles = createThemedStyles((colors) => ({
  round: {
    width: 36,
    height: 36,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
