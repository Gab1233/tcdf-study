// Aba Mais: concurso ativo e as seções Plano A/B, Metas e faixas, Diário, Exportar e Conta.
import * as Updates from 'expo-updates';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { activeContest as contest } from '@/contests';
import { PLAN_GOALS, sameGoals } from '@/contests/goals';
import type { Store } from '@/data/v2/store';
import { useGoals } from '@/features/registrar/use-store';
import { useAuth } from '@/providers/auth-provider';
import { Icon } from '@/ui/icons';
import { Button, Callout, Card, CardHeader, Screen, T } from '@/ui/kit';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from '@/ui/theme';

import { BackLink } from './back-link';
import { DiarioView } from './diario-view';
import { ExportarView } from './exportar-view';
import { contestCard, links, metas, planoAB, type SectionId } from './logic';
import { GoalsEditor } from './metas-edit';

export function MaisView({ store, error }: { store: Store | null; error: string | null }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const [section, setSection] = useState<SectionId | null>(null);
  const back = () => setSection(null);

  if (section === 'plano') return <PlanoView onBack={back} />;
  if (section === 'metas') return <MetasView store={store} onBack={back} />;
  if (section === 'diario') return <DiarioView store={store} error={error} onBack={back} />;
  if (section === 'exportar') return <ExportarView store={store} error={error} onBack={back} />;
  if (section === 'conta') return <ContaView onBack={back} />;

  const card = contestCard(contest);
  return (
    <Screen>
      <T v="h1">Mais</T>
      <Card style={{ gap: 12 }}>
        <View style={{ gap: 2 }}>
          <T v="label">CONCURSO ATIVO</T>
          <T v="h2">{card.title}</T>
          <T v="small">{card.line}</T>
        </View>
        <View style={s.dates}>
          {card.dates.map((d) => (
            <View key={d.label} style={s.date}>
              <Text style={s.dateLabel}>{d.label}</Text>
              <Text style={s.dateValue}>{d.date}</Text>
            </View>
          ))}
        </View>
      </Card>
      <Card style={{ padding: 0, gap: 0 }}>
        {links(contest).map((l, i) => (
          <Pressable
            key={l.id}
            role="button"
            aria-label={l.title}
            onPress={() => setSection(l.id)}
            style={[s.link, i > 0 && s.linkLine]}
          >
            <View style={s.badge}>
              <Text style={s.badgeText}>{l.badge}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T v="strong">{l.title}</T>
              <T v="small">{l.sub}</T>
            </View>
            <View style={{ transform: [{ rotate: '180deg' }] }}>
              <Icon name="chevron-left" size={16} color={colors.faint} />
            </View>
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}

function PlanoView({ onBack }: { onBack: () => void }) {
  const s = useThemedStyles(styles);
  return (
    <Screen>
      <BackLink onBack={onBack} />
      <View style={{ gap: 4 }}>
        <T v="h1">Plano A/B</T>
        <T v="small">{contest.ciclo.descricao}</T>
      </View>
      {planoAB(contest).map((d) => (
        <Card key={d.title} style={{ gap: 0 }}>
          <View style={s.dayHead}>
            <T v="strong">{d.title}</T>
            <Text style={s.total}>{d.total}</Text>
          </View>
          {d.items.map((i) => (
            <View key={i.key} style={s.row}>
              <View style={{ flex: 1, gap: 1 }}>
                <T>{i.label}</T>
                {i.detail ? <T v="small">{i.detail}</T> : null}
              </View>
              <Text style={s.minutes}>{i.minutes}</Text>
            </View>
          ))}
        </Card>
      ))}
      <T v="small">Fonte: {contest.fontes.plano}.</T>
    </Screen>
  );
}

function MetasView({ store, onBack }: { store: Store | null; onBack: () => void }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const goals = useGoals();
  const [editing, setEditing] = useState(false);
  if (editing) {
    return <GoalsEditor store={store} goals={goals} onDone={() => setEditing(false)} />;
  }
  const m = metas(contest, goals);
  const edited = !sameGoals(goals, PLAN_GOALS);
  return (
    <Screen>
      <BackLink onBack={onBack} />
      <View style={{ gap: 4 }}>
        <T v="h1">Metas e faixas</T>
        <T v="small">{m.daily}</T>
        {edited ? (
          <T v="small" style={{ color: colors.primary }}>
            Metas de questões editadas por você. Os números do plano ficam guardados.
          </T>
        ) : null}
      </View>

      <Card style={{ gap: 14 }}>
        <CardHeader title="Questões por fase" />
        {m.phases.map((p) => (
          <View key={p.title} style={{ gap: 6 }}>
            <View style={{ gap: 1 }}>
              <T v="strong">{p.title}</T>
              <T v="small">{p.dates}</T>
            </View>
            <View style={s.cells}>
              {p.cells.map((x) => (
                <View key={x.label} style={s.cell}>
                  <Text style={s.cellValue}>{x.value}</Text>
                  <Text style={s.cellLabel}>{x.label}</Text>
                </View>
              ))}
            </View>
            <T v="small">{p.entrega}</T>
          </View>
        ))}
        <T v="small">{m.total}</T>
        <Button
          kind="quiet"
          title="Editar metas"
          disabled={!store}
          onPress={() => setEditing(true)}
        />
      </Card>

      <Card style={{ gap: 10 }}>
        <CardHeader title="Faixas de acerto" />
        {m.faixas.map((f) => (
          <View key={f.range} style={s.row}>
            <Text style={s.range}>{f.range}</Text>
            <T style={{ flex: 1 }}>{f.acao}</T>
          </View>
        ))}
      </Card>

      <Card style={{ gap: 10 }}>
        <CardHeader title="Metas e alvos (líquido)" />
        {m.alvos.map((x) => (
          <View key={x.label} style={{ gap: 1 }}>
            <T v="strong">{x.label}</T>
            <T v="small">{x.value}</T>
          </View>
        ))}
        <T v="small" style={{ color: colors.faint }}>
          {m.floor}
        </T>
      </Card>

      <Card style={{ gap: 8 }}>
        <CardHeader title="Trajetória (pontos líquidos)" />
        <View style={s.row}>
          <Text style={[s.th, { flex: 1, textAlign: 'left' }]}>Data</Text>
          <Text style={s.th}>Competitivo</Text>
          <Text style={s.th}>Excelência</Text>
        </View>
        {m.trajetoria.map((r) => (
          <View key={r.date} style={s.row}>
            <Text style={[s.td, { flex: 1, textAlign: 'left' }]}>{r.date}</Text>
            <Text style={s.td}>{r.competitivo}</Text>
            <Text style={s.td}>{r.excelencia}</Text>
          </View>
        ))}
      </Card>

      <View style={{ gap: 4 }}>
        <T v="small">Fontes:</T>
        {m.fontes.map((f) => (
          <T key={f} v="small">
            · {f}
          </T>
        ))}
      </View>
    </Screen>
  );
}

function ContaView({ onBack }: { onBack: () => void }) {
  const { user, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    setBusy(true);
    const r = await signOut();
    setBusy(false);
    setError(r.error);
  };

  const checkUpdate = async () => {
    setCheckingUpdate(true);
    setError(null);
    setUpdateMsg(null);
    try {
      const check = await Updates.checkForUpdateAsync();
      if (!check.isAvailable) {
        setUpdateMsg('Você já está na versão mais recente.');
        return;
      }
      setUpdateMsg('Baixando atualização…');
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível verificar atualizações.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  return (
    <Screen>
      <BackLink onBack={onBack} />
      <T v="h1">Conta</T>
      <Card style={{ gap: 6 }}>
        <T v="label">CONECTADO COMO</T>
        <T v="strong">{user?.email ?? '—'}</T>
        <T v="small">
          Seus registros ficam salvos na sua conta e aparecem iguais no celular e na Web.
        </T>
      </Card>
      {Platform.OS !== 'web' && Updates.isEnabled ? (
        <Card style={{ gap: 8 }}>
          <T v="label">ATUALIZAÇÕES DO APP</T>
          <T v="small">
            Canal {Updates.channel ?? 'padrão'} · runtime {Updates.runtimeVersion ?? '—'}
          </T>
          <Button
            kind="pill"
            title={checkingUpdate ? 'Verificando…' : 'Verificar atualização'}
            disabled={checkingUpdate}
            onPress={() => void checkUpdate()}
          />
          {updateMsg ? <T v="small">{updateMsg}</T> : null}
        </Card>
      ) : null}
      {error ? (
        <Callout tone="danger" icon="x">
          {error}
        </Callout>
      ) : null}
      <Button
        kind="quiet"
        title={busy ? 'Saindo…' : 'Sair da conta'}
        disabled={busy}
        onPress={() => void leave()}
      />
    </Screen>
  );
}

const styles = createThemedStyles((colors) => ({
  dates: { flexDirection: 'row', gap: 6 },
  date: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.bg,
    alignItems: 'center',
    gap: 2,
  },
  dateLabel: { fontFamily: fonts.bold, fontSize: 9, color: colors.muted, letterSpacing: 0.3 },
  dateValue: { fontFamily: fonts.numbers, fontSize: 15, color: colors.ink },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  linkLine: { borderTopWidth: 1, borderTopColor: colors.divider },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, color: colors.primary },
  dayHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 8,
  },
  total: { fontFamily: fonts.numbers, fontSize: 16, color: colors.primary },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  minutes: { fontFamily: fonts.numbers, fontSize: 14, color: colors.ink },
  cells: { flexDirection: 'row', gap: 4 },
  cell: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.bg,
    alignItems: 'center',
  },
  cellValue: { fontFamily: fonts.numbers, fontSize: 14, color: colors.ink },
  cellLabel: { fontFamily: fonts.medium, fontSize: 9, color: colors.muted },
  range: { width: 64, fontFamily: fonts.numbers, fontSize: 13, color: colors.primary },
  th: { width: 84, fontFamily: fonts.bold, fontSize: 11, color: colors.muted, textAlign: 'right' },
  td: { width: 84, fontFamily: fonts.numbers, fontSize: 14, color: colors.ink, textAlign: 'right' },
}));
