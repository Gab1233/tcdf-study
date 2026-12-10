// Ícones de traço do esboço (24×24).
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName =
  | 'calendar'
  | 'check'
  | 'chevron-down'
  | 'chevron-left'
  | 'clock'
  | 'doc'
  | 'info'
  | 'dots'
  | 'list'
  | 'pause'
  | 'play'
  | 'plus'
  | 'plus-circle'
  | 'refresh'
  | 'sun'
  | 'moon'
  | 'bars'
  | 'user'
  | 'x';

export function Icon({
  name,
  size = 16,
  color,
  width = 2,
}: {
  name: IconName;
  size?: number;
  color: string;
  width?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {name === 'calendar' && (
        <>
          <Rect x={3} y={5} width={18} height={16} rx={3} />
          <Path d="M3 10h18M8 3v4M16 3v4" />
        </>
      )}
      {name === 'check' && <Path d="M5 12l5 5 9-10" />}
      {name === 'chevron-down' && <Path d="M6 9l6 6 6-6" />}
      {name === 'chevron-left' && <Path d="M15 18l-6-6 6-6" />}
      {name === 'clock' && (
        <>
          <Circle cx={12} cy={12} r={9} />
          <Path d="M12 7v5l3 2" />
        </>
      )}
      {name === 'doc' && (
        <>
          <Path d="M6 3h8l4 4v14H6z" />
          <Path d="M9 11h6M9 15h6M9 19h4" />
        </>
      )}
      {name === 'info' && (
        <>
          <Circle cx={12} cy={12} r={9} />
          <Path d="M12 11v5M12 8h.01" />
        </>
      )}
      {name === 'pause' && (
        <>
          <Rect x={6} y={5} width={4} height={14} rx={1} fill={color} stroke="none" />
          <Rect x={14} y={5} width={4} height={14} rx={1} fill={color} stroke="none" />
        </>
      )}
      {name === 'play' && <Path d="M7.5 5.25v13.5L19 12z" fill={color} stroke="none" />}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" />}
      {name === 'refresh' && (
        <>
          <Path d="M20 12a8 8 0 1 1-2.3-5.6" />
          <Path d="M20 4v5h-5" />
        </>
      )}
      {name === 'x' && <Path d="M6 6l12 12M18 6L6 18" />}
      {name === 'plus-circle' && (
        <>
          <Circle cx={12} cy={12} r={9} />
          <Path d="M12 8v8M8 12h8" />
        </>
      )}
      {name === 'list' && (
        <>
          <Rect x={5} y={3} width={14} height={18} rx={2} />
          <Path d="M9 8h6M9 12h6M9 16h4" />
        </>
      )}
      {name === 'sun' && (
        <>
          <Circle cx={12} cy={12} r={4} />
          <Path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      )}
      {name === 'moon' && <Path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />}
      {name === 'bars' && <Path d="M5 20V11M12 20V5M19 20v-6" />}
      {name === 'dots' && (
        <>
          <Circle cx={5} cy={12} r={1.5} />
          <Circle cx={12} cy={12} r={1.5} />
          <Circle cx={19} cy={12} r={1.5} />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle cx={12} cy={8} r={4} />
          <Path d="M4 21a8 8 0 0 1 16 0" />
        </>
      )}
    </Svg>
  );
}
