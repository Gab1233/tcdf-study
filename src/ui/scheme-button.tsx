// Botão redondo do topo da aba Hoje: troca entre o modo claro e o escuro.
import { Pressable } from 'react-native';

import { Icon } from './icons';
import { setChosenScheme } from './scheme';
import { colors, currentScheme, themedStyles } from './theme';

export function SchemeButton() {
  const dark = currentScheme() === 'dark';
  return (
    <Pressable
      role="button"
      aria-label={dark ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'}
      onPress={() => setChosenScheme(dark ? 'light' : 'dark')}
      hitSlop={6}
      style={({ pressed }) => [s.round, pressed && { opacity: 0.7 }]}
    >
      <Icon name={dark ? 'sun' : 'moon'} size={18} color={colors.primary} />
    </Pressable>
  );
}

const s = themedStyles(() => ({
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
