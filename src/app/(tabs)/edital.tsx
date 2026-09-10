import { StyleSheet, View } from 'react-native';

import { AppScreen, SectionTitle } from '@/components/app-screen';
import { ContentCard, MetadataRow, StatusPill } from '@/components/content-card';
import { SettingsLink } from '@/components/settings-link';

const subjects = [
  { name: 'Direito Administrativo', difficulty: '4 de 5', volume: '4 de 5', state: 'Em aquisição' },
  { name: 'AFO', difficulty: '4 de 5', volume: '3 de 5', state: 'Em aquisição' },
  { name: 'Língua Portuguesa', difficulty: '3 de 5', volume: '4 de 5', state: 'Consolidando' },
  { name: 'Direito Constitucional', difficulty: '3 de 5', volume: '3 de 5', state: 'Não iniciado' },
];

export default function SyllabusScreen() {
  return (
    <AppScreen
      title="Edital"
      description="Organização preliminar de disciplinas e critérios de domínio."
      action={<SettingsLink />}>
      <SectionTitle>Disciplinas</SectionTitle>
      <View style={styles.grid}>
        {subjects.map((subject) => (
          <ContentCard
            key={subject.name}
            title={subject.name}
            trailing={<StatusPill>{subject.state}</StatusPill>}>
            <MetadataRow label="Dificuldade" value={subject.difficulty} />
            <MetadataRow label="Volume" value={subject.volume} />
            <MetadataRow label="Meta de domínio" value="A definir" />
          </ContentCard>
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: 14,
  },
});
