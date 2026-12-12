/*
 * Appica UI Chart Layer（適配 Recharts 3.8.x 與 Appica Role-based Design Tokens）
 * 提供 <Chart> 容器、<ChartTooltip>、<ChartLegend>、<useChartMotion> 與語義圖表色票 chartColors。
 */

import * as React from 'react';
import {
  type DefaultLegendContentProps,
  type TooltipContentProps,
} from 'recharts';
import { useDirection } from '@appica/ui-react/hooks/use-direction';
import { useReducedMotion } from '@appica/ui-react/hooks/use-reduced-motion';

/**
 * 固定順序的圖表序列色票（--chart-1 至 --chart-5）
 */
export const chartColors = [
  'var(--chart-1, var(--chart-fallback-1))',
  'var(--chart-2, var(--chart-fallback-2))',
  'var(--chart-3, var(--chart-fallback-3))',
  'var(--chart-4, var(--chart-fallback-4))',
  'var(--chart-5, var(--chart-fallback-5))',
] as const;

/** 圖表動態時序與緩動曲線設定 */
export const chartMotion = {
  reveal: 600,
  grow: 450,
  morph: 300,
  easeOut: 'ease-out',
  easeInOut: 'ease-in-out',
} as const;

/** 圖表標記幾何參數 */
export const chartMarks = {
  barRadius: 4,
  activeDot: { r: 5, stroke: 'var(--background)', strokeWidth: 2 },
} as const;

const frame = [
  '[--chart-fallback-1:var(--secondary-strong)] [--chart-fallback-2:var(--success-strong)] [--chart-fallback-3:var(--warning-strong)]',
  '[--chart-fallback-4:var(--info-strong)] [--chart-fallback-5:var(--error-strong)]',
  'dark:[--chart-fallback-1:var(--secondary-emphasis)] dark:[--chart-fallback-2:var(--success-emphasis)]',
  'dark:[--chart-fallback-3:var(--warning-emphasis)] dark:[--chart-fallback-4:var(--info-emphasis)]',
  'dark:[--chart-fallback-5:var(--error-emphasis)]',
  '[:where(&)]:h-64 [:where(&)]:w-full [:where(&)]:rounded-xs *:size-full',
  'outline-ring has-[.recharts-surface:focus-visible]:outline-3 [&_.recharts-surface]:outline-none',
  '[&_.recharts-cartesian-grid_line]:stroke-border',
  '[&_.recharts-cartesian-axis-tick-value]:fill-foreground-muted [&_.recharts-cartesian-axis-tick-value]:font-mono [&_.recharts-cartesian-axis-tick-value]:text-xs [&_.recharts-cartesian-axis-tick-value]:tabular-nums',
  '[&_.recharts-cartesian-axis-line]:stroke-border [&_.recharts-cartesian-axis-tick-line]:stroke-border',
  '[&_.recharts-reference-line-line]:stroke-foreground-subtle',
  '[&_.recharts-tooltip-cursor]:fill-background-muted',
  '[&_.recharts-tooltip-wrapper]:z-10 [&_.recharts-tooltip-wrapper]:transition-none!',
  'motion-safe:[&:hover_.recharts-tooltip-wrapper:has([data-following])]:transition-[transform]!',
  '[&_.recharts-rectangle.recharts-tooltip-cursor]:stroke-none',
  'motion-safe:[&:hover_.recharts-tooltip-cursor]:transition-[opacity,d] [&_.recharts-tooltip-cursor]:starting:opacity-0',
  '[&_.recharts-active-dot]:origin-center [&_.recharts-active-dot]:[transform-box:fill-box]',
  'motion-safe:[&:hover_.recharts-active-dot]:transition-[opacity,scale]',
  '[&_.recharts-active-dot]:starting:scale-50 [&_.recharts-active-dot]:starting:opacity-0',
  'motion-safe:supports-[d:none]:[&:hover_.recharts-active-dot_circle]:transition-[cx,cy]',
  "[&_.recharts-label[fill='var(--background)']]:fill-secondary-foreground!",
  'motion-safe:[&_:is(.recharts-bar,.recharts-area,.recharts-line,.recharts-radar,.recharts-scatter,.recharts-pie-sector)]:transition-opacity',
  '[@media(hover:hover)]:[&:has(:is(.recharts-bar,.recharts-area,.recharts-line,.recharts-radar,.recharts-scatter,.recharts-pie-sector):hover)_:is(.recharts-bar,.recharts-area,.recharts-line,.recharts-radar,.recharts-scatter,.recharts-pie-sector):not(:hover)]:opacity-30',
].join(' ');

/**
 * Recharts 圖表外框容器，提供自動尺寸適配、無障礙外框與 Appica 主題 Token
 */
export function Chart({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="chart"
      dir="ltr"
      className={className ? `${frame} ${className}` : frame}
      {...props}
    />
  );
}

/**
 * 圖表動畫屬性 Hook（遵循 ReducedMotionProvider 與系統偏好）
 */
export function useChartMotion() {
  const reduced = useReducedMotion();
  const [revealed, setRevealed] = React.useState(false);

  return React.useMemo(() => {
    const base = {
      isAnimationActive: reduced ? false : ('auto' as const),
      animationBegin: 0,
      onAnimationEnd: () => setRevealed(true),
    };
    const morph = {
      ...base,
      animationDuration: chartMotion.morph,
      animationEasing: chartMotion.easeInOut,
    };
    if (revealed) {
      return { series: morph, bars: morph };
    }
    return {
      series: {
        ...base,
        animationDuration: chartMotion.reveal,
        animationEasing: chartMotion.easeOut,
      },
      bars: {
        ...base,
        animationDuration: chartMotion.grow,
        animationEasing: chartMotion.easeOut,
      },
    };
  }, [reduced, revealed]);
}

type TooltipVariant = 'solid' | 'glass' | 'inverse';
type TooltipIndicator = 'dot' | 'line' | 'dashed';

const tooltipVariants: Record<TooltipVariant, string> = {
  solid: 'border-border-overlay bg-background text-foreground-intense rounded-xs border px-3 py-2 shadow-md',
  glass:
    'border-foreground/10 bg-background/70 text-foreground-intense rounded-xs border px-3 py-2 shadow-md backdrop-blur-md',
  inverse:
    'bg-background-inverse text-foreground-inverse rounded-xs px-3 py-2 **:data-[slot=chart-tooltip-name]:text-foreground-subtle',
};

const tooltipIndicators: Record<TooltipIndicator, string> = {
  dot: 'rounded-4xs size-2.5 bg-(--series)',
  line: 'w-1 self-stretch rounded-full bg-(--series)',
  dashed: 'self-stretch border-s-2 border-dashed border-(--series)',
};

const tooltipMotion = [
  'origin-top-left in-[.recharts-tooltip-wrapper-left]:origin-top-right in-[.recharts-tooltip-wrapper-top]:origin-bottom-left',
  'in-[.recharts-tooltip-wrapper-left.recharts-tooltip-wrapper-top]:origin-bottom-right',
  'motion-safe:ease-spring motion-safe:transition-[opacity,scale,display] motion-safe:transition-discrete motion-safe:duration-200',
  'starting:motion-safe:scale-90 starting:motion-safe:opacity-0',
  'not-data-open:hidden not-data-open:motion-safe:scale-95 not-data-open:motion-safe:opacity-0 not-data-open:motion-safe:duration-100 not-data-open:motion-safe:ease-out',
].join(' ');

interface ChartTooltipProps extends Partial<TooltipContentProps<number | string | ReadonlyArray<number | string>, number | string>> {
  variant?: TooltipVariant;
  indicator?: TooltipIndicator;
  hideLabel?: boolean;
  hideIndicator?: boolean;
  formatValue?: (value: number, name: string) => string;
  formatLabel?: (label: string | number) => string;
}

/**
 * Recharts Tooltip 自訂內容元件
 */
export function ChartTooltip({
  active,
  payload,
  label,
  variant = 'solid',
  indicator = 'dot',
  hideLabel,
  hideIndicator,
  formatValue,
  formatLabel,
}: ChartTooltipProps) {
  const direction = useDirection();
  const open = Boolean(active && payload?.length);

  const [last, setLast] = React.useState({ label, payload });
  if (open && (last.payload !== payload || last.label !== label)) {
    setLast({ label, payload });
  }
  const shown = open ? { label, payload } : last;

  const [following, setFollowing] = React.useState(false);
  if (!open && following) {
    setFollowing(false);
  }

  const format = (value: unknown, name: string): string =>
    Array.isArray(value)
      ? value.map((part) => format(part, name)).join(' - ')
      : typeof value === 'number' && formatValue
        ? formatValue(value, name)
        : String(value ?? '');

  return (
    <div
      data-slot="chart-tooltip"
      data-open={open ? '' : undefined}
      data-following={following ? '' : undefined}
      dir={direction}
      onTransitionEnd={(event) => open && event.target === event.currentTarget && setFollowing(true)}
      className={`visible grid w-max min-w-32 gap-1.5 text-xs ${tooltipMotion} ${tooltipVariants[variant]}`}
    >
      {!hideLabel && shown.label != null && (
        <p className="font-medium">{formatLabel?.(shown.label) ?? shown.label}</p>
      )}
      <ul className="grid gap-1">
        {shown.payload?.map((item, index) => (
          <li key={`${item.graphicalItemId ?? item.name}-${index}`} className="flex items-center gap-2">
            {!hideIndicator && (
              <span
                className={`shrink-0 ${tooltipIndicators[indicator]}`}
                style={{ '--series': item.color } as React.CSSProperties}
              />
            )}
            <span data-slot="chart-tooltip-name" className="text-foreground-muted">
              {item.name}
            </span>
            <span className="ms-auto ps-4 font-mono font-medium tabular-nums">
              {format(item.value, String(item.name ?? ''))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Recharts Legend 自訂內容元件
 */
export function ChartLegend({ payload, onClick }: DefaultLegendContentProps) {
  const direction = useDirection();
  return (
    <ul
      dir={direction}
      onFocus={(event) => event.stopPropagation()}
      className="text-foreground flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-3 text-xs"
    >
      {payload?.map((entry, index) => {
        const swatch = (
          <span
            className="rounded-4xs size-2.5 shrink-0 border-2 border-(--series) bg-(--series) group-aria-[pressed=false]:bg-transparent motion-safe:transition-colors"
            style={{ '--series': entry.color } as React.CSSProperties}
          />
        );
        return (
          <li key={`${entry.value}-${index}`} className="*:flex *:items-center *:gap-1.5">
            {onClick ? (
              <button
                type="button"
                aria-pressed={!entry.inactive}
                onClick={(event) => onClick(entry, index, event)}
                className="group outline-ring aria-[pressed=false]:text-foreground-subtle cursor-pointer rounded-xs motion-safe:transition-[color,scale] motion-safe:active:scale-97"
              >
                {swatch}
                {entry.value}
              </button>
            ) : (
              <span>
                {swatch}
                {entry.value}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
