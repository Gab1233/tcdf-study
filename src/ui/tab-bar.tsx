// Barra de abas da v2 (esboço): 5 abas com ícones de traço e, em cima, a faixa do cronômetro
// quando há um ativo. Na aba Hoje a faixa some, porque o cartão do cronômetro já está lá.
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clock, elapsedMs } from '@/domain/v2/timer';
import { useTimerBar } from '@/features/hoje/use-timer';
import { useStore } from '@/features/registrar/use-store';

import { Icon } from './icons';
import { visibleTabs } from './tabs';
import { createThemedStyles, fonts, useTheme, useThemedStyles } from './theme';

export function AppTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const current = state.routes[state.index];
  const tabs = visibleTabs(state.routes.map((r) => r.name));

  const go = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = navigation.emit({
      type: 'tabPress',
      target: route.key,
      canPreventDefault: true,
    });
    if (route.key !== current.key && !event.defaultPrevented) {
      navigation.navigate(route.name, route.params);
    }
  };

  return (
    <View>
      {current.name !== 'index' && state.routes.some((r) => r.name === 'index') ? (
        <TimerStrip routeKey={current.key} onOpen={() => go('index')} />
      ) : null}
      <View role="tablist" style={[s.bar, { paddingBottom: Math.max(insets.bottom, 8) + 4 }]}>
        <View style={s.row}>
          {tabs.map((t) => {
            const on = current.name === t.name;
            const color = on ? colors.primary : colors.muted;
            return (
              <Pressable
                key={t.name}
                role="tab"
                aria-selected={on}
                aria-label={t.title}
                onPress={() => go(t.name)}
                style={s.item}
              >
                <Icon name={t.icon} size={22} color={color} />
                <Text style={[s.label, { color, fontFamily: on ? fonts.bold : fonts.medium }]}>
                  {t.title}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** Faixa fixa do cronômetro: toque abre Hoje; o botão pausa ou continua. */
function TimerStrip({ routeKey, onOpen }: { routeKey: string; onOpen: () => void }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const { store } = useStore();
  const t = useTimerBar(store, routeKey);
  if (!t.timer) return null;
  const running = Boolean(t.timer.runningSince);
  const time = clock(elapsedMs(t.timer, t.now));
  return (
    <View style={s.strip}>
      <Pressable
        role="button"
        aria-label={`Cronômetro de ${t.timer.label}: ${time}${running ? '' : ', pausado'}. Abrir em Hoje`}
        onPress={onOpen}
        style={s.stripMain}
      >
        <View
          style={[
            s.stripDot,
            { backgroundColor: running ? colors.primaryLine : colors.orangeEdge },
          ]}
        />
        <Text style={s.stripLabel} numberOfLines={1}>
          {t.timer.label}
          {running ? '' : ' · pausado'}
        </Text>
        <Text style={s.stripClock}>{time}</Text>
      </Pressable>
      <Pressable
        role="button"
        aria-label={running ? 'Pausar' : 'Continuar'}
        onPress={running ? t.pause : t.resume}
        style={s.stripButton}
      >
        <Icon name={running ? 'pause' : 'play'} size={14} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = createThemedStyles((colors) => ({
  bar: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: 8,
    paddingHorizontal: 6,
  },
  row: { flexDirection: 'row', width: '100%', maxWidth: 560, alignSelf: 'center' },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 48 },
  label: { fontSize: 11 },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.panel,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  stripMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  stripDot: { width: 8, height: 8, borderRadius: 4 },
  stripLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: '#C9D1CD' },
  stripClock: {
    fontFamily: fonts.numbers,
    fontSize: 17,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  stripButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
