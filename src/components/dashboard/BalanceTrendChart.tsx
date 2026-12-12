import { useId } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { Card, CardHeader, CardTitle, CardDescription } from '@appica/ui-react/card';
import { Skeleton } from '@appica/ui-react/skeleton';
import { Chart, ChartTooltip, chartColors, chartMarks, useChartMotion } from '@/components/chart';
import { formatCurrency } from '@/lib/currency';
import type { BalanceTrendPoint } from '@/lib/api';

interface BalanceTrendChartProps {
    data?: BalanceTrendPoint[];
    loading?: boolean;
}

export function BalanceTrendChart({ data, loading }: BalanceTrendChartProps) {
    const gradientId = useId();
    const motion = useChartMotion();

    const latestPoint = data && data.length > 0 ? data[data.length - 1] : null;
    const firstPoint = data && data.length > 0 ? data[0] : null;
    const delta = latestPoint && firstPoint ? latestPoint.balance - firstPoint.balance : null;

    return (
        <Card className="h-full">
            <CardHeader className="flex-col gap-2 pb-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <CardTitle render={<h2 />} className="text-base font-semibold">
                        過去六個月總餘額走勢
                    </CardTitle>
                    <CardDescription>
                        各區儲值帳號折合港幣（HKD）月末結餘變化
                    </CardDescription>
                </div>
                {latestPoint && (
                    <div className="sm:text-end">
                        <p className="font-mono text-sm font-semibold tabular-nums text-foreground-intense">
                            {formatCurrency(latestPoint.balance, 'HKD')}
                        </p>
                        {delta !== null && (
                            <p
                                className={`font-mono text-xs tabular-nums ${
                                    delta >= 0 ? 'text-success-emphasis' : 'text-error-emphasis'
                                }`}
                            >
                                {delta >= 0 ? '+' : ''}
                                {formatCurrency(delta, 'HKD')}（6 個月）
                            </p>
                        )}
                    </div>
                )}
            </CardHeader>

            <div className="px-4 pb-4 pt-2">
                {loading ? (
                    <Skeleton className="h-72 w-full rounded-md" />
                ) : !data || data.length === 0 ? (
                    <div className="flex h-72 items-center justify-center rounded-md border border-border-muted bg-background-subtle text-sm text-foreground-muted">
                        尚無歷史餘額走勢資料
                    </div>
                ) : (
                    <Chart className="h-72 w-full">
                        <AreaChart
                            responsive
                            data={data}
                            aria-label="過去六個月總餘額走勢"
                            style={{ width: '100%', height: '100%' }}
                            margin={{ top: 12, right: 12, left: 4, bottom: 0 }}
                        >
                            <defs>
                                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor={chartColors[0]} stopOpacity={0.28} />
                                    <stop offset="95%" stopColor={chartColors[0]} stopOpacity={0.02} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid vertical={false} strokeDasharray="3 3" />
                            <XAxis
                                dataKey="label"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={8}
                            />
                            <YAxis
                                width="auto"
                                tickLine={false}
                                axisLine={false}
                                tickMargin={8}
                                tickFormatter={(value) =>
                                    `HK$${Number(value).toLocaleString('zh-TW', { maximumFractionDigits: 0 })}`
                                }
                            />
                            <Tooltip
                                content={
                                    <ChartTooltip
                                        formatValue={(value) => formatCurrency(value, 'HKD')}
                                    />
                                }
                            />
                            <Area
                                type="monotone"
                                dataKey="balance"
                                name="折合港幣餘額"
                                stroke={chartColors[0]}
                                strokeWidth={2}
                                fill={`url(#${gradientId})`}
                                activeDot={chartMarks.activeDot}
                                {...motion.series}
                            />
                        </AreaChart>
                    </Chart>
                )}
            </div>
        </Card>
    );
}
