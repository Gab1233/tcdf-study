import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppScreen, SectionTitle } from '@/components/app-screen';
import { SettingsLink } from '@/components/settings-link';
import { AppColors } from '@/constants/app-theme';

const options = ['Sessão de estudo', 'Questões', 'Revisão', 'Discursiva', 'Simulado'];

export default function RegisterScreen() {
  return (
    <AppScreen
      title="Registrar"
      description="Escolha o tipo de atividade. O salvamento ainda não está disponível."
      action={<SettingsLink />}>
      <SectionTitle>Novo registro</SectionTitle>
      <View style={styles.grid}>
        {options.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityHint="Opção demonstrativa, ainda sem salvamento"
            onPress={() => undefined}
            style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
            <View style={styles.optionText}>
              <Text style={styles.title}>{option}</Text>
              <Text style={styles.detail}>Disponível em uma etapa futura</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: 12,
  },
  option: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: AppColors.border,
    backgroundColor: AppColors.surface,
  },
  pressed: {
    backgroundColor: AppColors.primarySoft,
  },
  optionText: {
    flex: 1,
    gap: 3,
  },
  title: {
    color: AppColors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  detail: {
    color: AppColors.textMuted,
    fontSize: 13,
  },
  arrow: {
    color: AppColors.primary,
    fontSize: 28,
  },
});
