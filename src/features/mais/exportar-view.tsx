// Mais › Exportar dados: backup de todos os seus registros da v2 num arquivo JSON.
import Constants from 'expo-constants';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import type { Store } from '@/data/v2/store';
import { messageOf } from '@/features/registrar/use-store';
import { saveOrShareExport } from '@/lib/data-export-file';
import { Button, Callout, Card, CardHeader, Screen, T } from '@/ui/kit';
import { createThemedStyles, fonts, useThemedStyles } from '@/ui/theme';

import { BackLink } from './back-link';
import { buildExport } from './export';

export function ExportarView({
  store,
  error,
  onBack,
}: {
  store: Store | null;
  error: string | null;
  onBack: () => void;
}) {
  const s = useThemedStyles(styles);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<{
    counts: { table: string; label: string; n: number }[];
    message: string;
  } | null>(null);

  const run = async () => {
    if (!store) return;
    setBusy(true);
    setFailure(null);
    try {
      const file = buildExport(await store.exportAll(), {
        contestId: contest.id,
        contestName: contest.nome,
        app: Constants.expoConfig?.version ?? '',
        now: new Date(),
      });
      const action = await saveOrShareExport(
        { json: file.json, fileName: file.fileName, operationId: Date.now() },
        () => {},
      );
      setDone({ counts: file.counts, message: action.message });
    } catch (e) {
      setFailure(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <BackLink onBack={onBack} />
      <View style={{ gap: 4 }}>
        <T v="h1">Exportar dados</T>
        <T v="small">
          Um arquivo JSON com todos os seus registros deste concurso: dias, estudos, questões,
          revisões, simulados, discursivas, diário, situação do edital e ajustes. Serve de backup.
        </T>
      </View>
      {error || failure ? (
        <Callout tone="danger" icon="x">
          {error ?? failure}
        </Callout>
      ) : null}
      <Button
        icon="doc"
        title={
          busy
            ? 'Gerando…'
            : Platform.OS === 'web'
              ? 'Baixar arquivo JSON'
              : 'Salvar ou compartilhar arquivo'
        }
        disabled={!store || busy}
        onPress={() => void run()}
      />
      {done ? (
        <Card style={{ gap: 0 }}>
          <CardHeader title="ARQUIVO GERADO" />
          {done.counts.map((c) => (
            <View key={c.table} style={s.row}>
              <T style={{ flex: 1 }}>{c.label}</T>
              <Text style={s.n}>{c.n}</Text>
            </View>
          ))}
          <T v="small" style={{ paddingTop: 8 }}>
            {done.message}
          </T>
        </Card>
      ) : null}
      <T v="small">O arquivo tem os seus registros. Guarde num lugar seu e não publique.</T>
    </Screen>
  );
}

const styles = createThemedStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  n: { fontFamily: fonts.numbers, fontSize: 15, color: colors.ink },
}));
