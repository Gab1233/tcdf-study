// Gráficos da aba Progresso: barra com marcas, rosca, trajetória e ritmo.
// Cores dos blocos validadas (CVD) com o verificador de paleta; rótulos sempre visíveis.
import { useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import type { Contest } from '@/contests';
import { dayMonth, daysBetween } from '@/domain/v2/dates';
import { createThemedStyles, fonts, useTheme, useThemedStyles, type Palette } from '@/ui/theme';

import type { TrajectoryPoint } from './logic';

/** Uma cor por bloco, na ordem dos blocos do concurso (nunca reciclada). */
const BLOCO_COLORS = ['#257de0', '#f47230', '#00b894'] as const;
export const blocoColor = (c: Contest, blocoId: string) =>
  BLOCO_COLORS[
    Math.max(
      0,
      c.blocos.findIndex((b) => b.id === blocoId),
    ) % BLOCO_COLORS.length
  ];

export function Meter({
  value,
  total,
  label,
  color,
  height = 8,
  marks = [],
}: {
  value: number;
  total: number;
  label: string;
  color?: string;
  height?: number;
  /** Linha vertical (padrão) ou ponto; `label` vai pequeno embaixo da barra, na mesma posição. */
  marks?: { at: number; color: string; kind?: 'line' | 'dot'; label?: string }[];
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const fill = color ?? colors.primary;
  const pct = total > 0 ? Math.max(0, Math.min(100, (100 * value) / total)) : 0;
  const pos = (at: number) => (total > 0 ? Math.max(0, Math.min(100, (100 * at) / total)) : 0);
  const labeled = marks.filter((m) => m.label);
  return (
    <View style={{ gap: 3 }}>
      <View
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        style={{ height, justifyContent: 'center' }}
      >
        <View style={[s.track, { height }]}>
          <View
            style={{
              width: `${value > 0 ? Math.max(2, pct) : 0}%`,
              height: '100%',
              backgroundColor: fill,
              borderRadius: 99,
            }}
          />
        </View>
        {marks.map((m, idx) =>
          m.kind === 'dot' ? (
            <View
              key={`${idx}-${m.at}-${m.color}-dot`}
              style={[
                s.dot,
                { left: `${pos(m.at)}%`, top: (height - 5) / 2, backgroundColor: m.color },
              ]}
            />
          ) : (
            <View
              key={`${idx}-${m.at}-${m.color}`}
              style={[
                s.mark,
                { left: `${pos(m.at)}%`, top: -3, height: height + 6, backgroundColor: m.color },
              ]}
            />
          ),
        )}
      </View>
      {labeled.length ? (
        <View style={s.markLabels}>
          {labeled.map((m, idx) => {
            const p = pos(m.at);
            const place =
              p > 88
                ? { right: 0, textAlign: 'right' as const }
                : p < 12
                  ? { left: 0, textAlign: 'left' as const }
                  : {
                      left: `${p}%` as const,
                      marginLeft: -30,
                      width: 60,
                      textAlign: 'center' as const,
                    };
            return (
              <Text
                key={`${idx}-${m.at}-${m.label}`}
                style={[s.markLabel, { color: m.color }, place]}
              >
                {m.label}
              </Text>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`;
}

/** Rosca: uma fatia por item positivo, com 2px de folga entre elas. */
export function Donut({
  slices,
  selected,
  size = 168,
  children,
}: {
  slices: { key: string; value: number; color: string }[];
  selected: string | null;
  size?: number;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const visible = slices.filter((x) => x.value > 0);
  const total = visible.reduce((n, x) => n + x.value, 0);
  const stroke = 26;
  const r = (size - stroke) / 2;
  const c = size / 2;
  const gap = visible.length > 1 ? 2 / r : 0;
  let a = 0;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={c} cy={c} r={r} stroke={colors.track} strokeWidth={stroke} fill="none" />
        {total > 0
          ? visible.map((x) => {
              const sweep = (2 * Math.PI * x.value) / total;
              const a0 = a + gap / 2;
              const a1 = a + sweep - gap / 2;
              a += sweep;
              const d =
                sweep >= 2 * Math.PI - 1e-6
                  ? `${arc(c, c, r, 0, Math.PI)} ${arc(c, c, r, Math.PI, 2 * Math.PI - 1e-4)}`
                  : arc(c, c, r, a0, Math.max(a0 + 0.001, a1));
              return (
                <Path
                  key={x.key}
                  d={d}
                  stroke={x.color}
                  strokeWidth={stroke}
                  fill="none"
                  opacity={selected === null || selected === x.key ? 1 : 0.28}
                />
              );
            })
          : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, s.center]}>{children}</View>
    </View>
  );
}

const trajColorsFor = (colors: Palette) => ({
  mine: colors.ink,
  exam: colors.blue,
  excelencia: colors.primary,
  marco: colors.orange,
  meta: colors.faint,
});

/** Cores das linhas de referência nas barras: as mesmas da trajetória. */
export const markColorsFor = (colors: Palette) => ({
  competitivo: colors.orange,
  excelencia: colors.primary,
  alvo: colors.ink,
});

/** Trajetória aspiracional: o plano inteiro, de 0 a 120 pontos líquidos. */
export function Trajectory({
  c,
  today,
  mine,
  exams,
}: {
  c: Contest;
  today: string;
  mine: TrajectoryPoint[];
  exams: TrajectoryPoint[];
}) {
  const { colors } = useTheme();
  const traj = trajColorsFor(colors);
  const [width, setWidth] = useState(0);
  const height = 200;
  const pad = { l: 28, r: 10, t: 18, b: 32 };
  const span = Math.max(1, daysBetween(c.datas.inicioPlano, c.datas.prova));
  const max = c.objetiva.itens;
  const x = (d: string) => {
    const offset = Math.max(0, Math.min(span, daysBetween(c.datas.inicioPlano, d)));
    return pad.l + ((width - pad.l - pad.r) * offset) / span;
  };
  const y = (v: number) =>
    pad.t + (height - pad.t - pad.b) * (1 - Math.max(0, Math.min(max, v)) / max);
  const pts = (list: readonly (readonly [string, number])[]) =>
    list.map(([d, v]) => `${x(d)},${y(v)}`).join(' ');
  const ticks = [0, 30, 60, 90, 120].filter((t) => t <= max);
  // Todas as datas dos marcos; a que ficaria colada na anterior desce uma linha.
  const dates: { d: string; row: number }[] = [];
  for (const d of [c.datas.inicioPlano, ...c.trajetoria.excelencia.map(([d]) => d)]) {
    const prev = dates.at(-1);
    const row = prev && prev.row === 0 && x(d) - x(prev.d) < 32 ? 1 : 0;
    dates.push({ d, row });
  }
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const minePts = mine.map((p) => [p.day, p.net] as const);
  return (
    <View
      onLayout={onLayout}
      style={{ height }}
      role="img"
      aria-label={`Trajetória: ${mine.length} semanas com questões e ${exams.length} simulados`}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          {ticks.map((t) => (
            <Line
              key={t}
              x1={pad.l}
              x2={width - pad.r}
              y1={y(t)}
              y2={y(t)}
              stroke={colors.divider}
              strokeWidth={1}
            />
          ))}
          {ticks.map((t) => (
            <SvgText
              key={`l${t}`}
              x={pad.l - 6}
              y={y(t) + 4}
              fontSize={10}
              fontFamily={fonts.regular}
              fill={colors.muted}
              textAnchor="end"
            >
              {t}
            </SvgText>
          ))}
          {dates.map(({ d, row }) => (
            <SvgText
              key={d}
              x={x(d)}
              y={height - 18 + 12 * row}
              fontSize={10}
              fontFamily={fonts.regular}
              fill={colors.muted}
              textAnchor="middle"
            >
              {dayMonth(d)}
            </SvgText>
          ))}
          <Line
            x1={pad.l}
            x2={width - pad.r}
            y1={y(c.objetiva.alvo)}
            y2={y(c.objetiva.alvo)}
            stroke={traj.meta}
            strokeDasharray="4 4"
            strokeWidth={1.5}
          />
          {today >= c.datas.inicioPlano && today <= c.datas.prova ? (
            <Line
              x1={x(today)}
              x2={x(today)}
              y1={pad.t}
              y2={height - pad.b}
              stroke={colors.lineStrong}
              strokeWidth={1}
            />
          ) : null}
          <Polyline
            points={pts(c.trajetoria.marcoCompetitivo)}
            stroke={traj.marco}
            strokeWidth={2}
            fill="none"
          />
          <Polyline
            points={pts(c.trajetoria.excelencia)}
            stroke={traj.excelencia}
            strokeWidth={2}
            fill="none"
          />
          {(
            [
              [c.trajetoria.excelencia, traj.excelencia, -7],
              [c.trajetoria.marcoCompetitivo, traj.marco, 13],
            ] as const
          ).flatMap(([list, color, dy]) =>
            list.map(([d, v]) => [
              <Circle
                key={`${color}${d}`}
                cx={x(d)}
                cy={y(v)}
                r={3}
                fill={color}
                stroke={colors.surface}
                strokeWidth={1.5}
              />,
              <SvgText
                key={`${color}${d}t`}
                x={x(d)}
                y={y(v) + dy}
                fontSize={9}
                fontFamily={fonts.medium}
                fill={colors.muted}
                textAnchor="middle"
              >
                {v}
              </SvgText>,
            ]),
          )}
          {minePts.length > 1 ? (
            <Polyline points={pts(minePts)} stroke={traj.mine} strokeWidth={2} fill="none" />
          ) : null}
          {minePts.map(([d, v], idx) => (
            <Circle
              key={`${d}-${idx}`}
              cx={x(d)}
              cy={y(v)}
              r={4}
              fill={traj.mine}
              stroke={colors.surface}
              strokeWidth={2}
            />
          ))}
          {exams.map((p, idx) => (
            <Rect
              key={`${p.day}-${p.net}-${idx}`}
              x={x(p.day) - 4.5}
              y={y(p.net) - 4.5}
              width={9}
              height={9}
              rx={2}
              fill={traj.exam}
              stroke={colors.surface}
              strokeWidth={2}
            />
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

export function TrajectoryLegend({ c }: { c: Contest }) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const traj = trajColorsFor(colors);
  const first = (l: [string, number][]) => (l.length ? `${l[0][1]} → ${l.at(-1)![1]}` : '—');
  const items = [
    { color: traj.mine, label: 'Sua trajetória (por semana)', shape: 'dot' },
    { color: traj.exam, label: 'Simulado', shape: 'square' },
    {
      color: traj.excelencia,
      label: `Excelência ${first(c.trajetoria.excelencia)}`,
      shape: 'line',
    },
    {
      color: traj.marco,
      label: `Marco competitivo ${first(c.trajetoria.marcoCompetitivo)}`,
      shape: 'line',
    },
    { color: traj.meta, label: `Meta ${c.objetiva.alvo}`, shape: 'dash' },
  ];
  return (
    <View style={s.legend}>
      {items.map((i) => (
        <View key={i.label} style={s.legendItem}>
          <View
            style={
              i.shape === 'dot'
                ? [s.legendDot, { backgroundColor: i.color, borderRadius: 99 }]
                : i.shape === 'square'
                  ? [s.legendDot, { backgroundColor: i.color }]
                  : [
                      s.legendLine,
                      i.shape === 'dash'
                        ? { borderStyle: 'dashed', borderColor: i.color, borderTopWidth: 2 }
                        : { backgroundColor: i.color },
                    ]
            }
          />
          <Text style={s.legendText}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Ritmo: uma coluna por dia; trilho = previsto, preenchimento = feito. */
export function PaceBars({
  days,
}: {
  days: { day: string; tag: string; done: number; planned: number; label: string }[];
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(styles);
  const top = Math.max(1, ...days.map((d) => Math.max(d.done, d.planned)));
  return (
    <View style={s.pace}>
      {days.map((d) => (
        <View
          key={d.day}
          style={s.paceCol}
          aria-label={`${dayMonth(d.day)}: ${d.label} de ${d.planned} min`}
        >
          <Text style={s.paceValue}>{d.label}</Text>
          <View style={s.paceTrackBox}>
            <View style={[s.paceTrack, { height: `${(100 * d.planned) / top}%` }]} />
            <View
              style={[
                s.paceFill,
                {
                  height: `${(100 * d.done) / top}%`,
                  backgroundColor:
                    d.planned > 0 && d.done < 0.75 * d.planned ? colors.orange : colors.primary,
                },
              ]}
            />
          </View>
          <Text style={s.paceTag}>{d.tag}</Text>
        </View>
      ))}
    </View>
  );
}

/** Barra empilhada (cobertura do edital). */
export function StackBar({ parts }: { parts: { key: string; n: number; color: string }[] }) {
  const s = useThemedStyles(styles);
  return (
    <View style={s.stack}>
      {parts
        .filter((p) => p.n > 0)
        .map((p) => (
          <View key={p.key} style={{ flex: p.n, backgroundColor: p.color }} />
        ))}
    </View>
  );
}

const styles = createThemedStyles((colors) => ({
  track: { backgroundColor: colors.track, borderRadius: 99, overflow: 'hidden' },
  // Linha de 2px com 1px de folga clara de cada lado, para aparecer também sobre o preenchimento.
  mark: {
    position: 'absolute',
    width: 4,
    marginLeft: -2,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.surface,
  },
  dot: { position: 'absolute', width: 5, height: 5, marginLeft: -2.5, borderRadius: 3 },
  markLabels: { height: 13 },
  markLabel: { position: 'absolute', top: 0, fontFamily: fonts.medium, fontSize: 10 },
  center: { alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  legendLine: { width: 16, height: 0, borderTopWidth: 2 },
  legendText: { fontFamily: fonts.regular, fontSize: 12, color: colors.ink },
  pace: {
    flexDirection: 'row',
    gap: 6,
    height: 150,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  paceCol: { flex: 1, maxWidth: 44, alignItems: 'center', gap: 4, height: '100%' },
  paceValue: { fontFamily: fonts.numbers, fontSize: 10, color: colors.ink },
  paceTrackBox: { flex: 1, width: '70%', justifyContent: 'flex-end' },
  paceTrack: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.track,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  paceFill: { width: '100%', borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  paceTag: { fontFamily: fonts.bold, fontSize: 11, color: colors.muted },
  stack: {
    flexDirection: 'row',
    height: 14,
    borderRadius: 99,
    overflow: 'hidden',
    gap: 2,
    backgroundColor: colors.surface,
  },
}));
