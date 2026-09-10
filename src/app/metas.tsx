import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppScreen, SectionTitle } from '@/components/app-screen';
import { ContentCard, MetadataRow } from '@/components/content-card';
import { AppColors } from '@/constants/app-theme';

export default function GoalsScreen() {
  return (
    <AppScreen
      title="Metas e configurações"
      description="Área reservada para preferências e metas futuras."
      action={<BackLink />}>
      <SectionTitle>Metas</SectionTitle>
      <ContentCard title="Metas semanais" detail="Configuração ainda não disponível">
        <MetadataRow label="Horas" value="A definir" />
        <MetadataRow label="Questões" value="A definir" />
        <MetadataRow label="Revisões" value="A definir" />
      </ContentCard>

      <SectionTitle>Configurações</SectionTitle>
      <View style={styles.list}>
        <ContentCard title="Ciclo de estudo" detail="Dia A e Dia B" />
        <ContentCard title="Preferências" detail="Aparência e comportamento do aplicativo" />
        <ContentCard title="Dados pessoais" detail="Exportação será implementada futuramente" />
      </View>
    </AppScreen>
  );
}

function BackLink() {
  return (
    <Link href="/" asChild>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
        <Text style={styles.backLabel}>Voltar</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 12,
  },
  backButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: AppColors.primary,
  },
  pressed: {
    opacity: 0.75,
  },
  backLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
