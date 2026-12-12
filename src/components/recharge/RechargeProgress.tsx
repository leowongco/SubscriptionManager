import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { Badge } from '@appica/ui-react/badge';
import { Button } from '@appica/ui-react/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@appica/ui-react/card';
import { Progress, ProgressLabel, ProgressValue } from '@appica/ui-react/progress';
import { Spinner } from '@appica/ui-react/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@appica/ui-react/table';
import { formatCurrency } from '@/lib/currency';
import type { RechargeProgress as RechargeProgressType } from '@/types/recharge';

interface RechargeProgressProps {
  progress: RechargeProgressType;
  onReset?: () => void;
}

export default function RechargeProgress({
  progress,
  onReset,
}: RechargeProgressProps) {
  const { total, completed, success, failed, results, isProcessing } = progress;
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;

  return (
    <Card frame={false} inset={false} className="border-border bg-background-subtle rounded-xl">
      <CardHeader className="border-b border-border p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            {isProcessing ? (
              <Spinner aria-label="加值處理中" />
            ) : (
              <CheckCircle2
                size={18}
                strokeWidth={1.5}
                className={failed > 0 ? 'text-warning-emphasis' : 'text-success-emphasis'}
              />
            )}
            <div>
              <CardTitle render={<h2 />} className="text-base font-semibold">
                {isProcessing ? '正在執行批次加值...' : '批次加值執行結果'}
              </CardTitle>
              <CardDescription className="text-xs">
                {isProcessing
                  ? '請稍候，系統正在寫入帳號餘額與交易明細。'
                  : '以下為各帳號的實際加值入帳狀態。'}
              </CardDescription>
            </div>
          </div>

          <Badge
            variant={
              isProcessing ? 'info' : failed === 0 ? 'success' : 'warning'
            }
            size="md"
            className="font-mono tabular-nums"
          >
            {completed} / {total}
          </Badge>
        </div>

        <div className="mt-4">
          <Progress value={percentage}>
            <ProgressLabel>執行進度</ProgressLabel>
            <ProgressValue className="font-mono tabular-nums" />
          </Progress>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-background p-3 text-center">
            <p className="text-xs text-foreground-muted">總筆數</p>
            <p className="mt-1 font-mono text-xl font-semibold text-foreground-intense tabular-nums">
              {total}
            </p>
          </div>
          <div className="rounded-lg border border-success-soft bg-success-subtle p-3 text-center">
            <p className="text-xs text-foreground-muted">成功</p>
            <p className="mt-1 font-mono text-xl font-semibold text-success-emphasis tabular-nums">
              {success}
            </p>
          </div>
          <div
            className={`rounded-lg border p-3 text-center ${
              failed > 0
                ? 'border-error-soft bg-error-subtle'
                : 'border-border bg-background'
            }`}
          >
            <p className="text-xs text-foreground-muted">失敗</p>
            <p
              className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                failed > 0 ? 'text-error-emphasis' : 'text-foreground-muted'
              }`}
            >
              {failed}
            </p>
          </div>
        </div>
      </CardHeader>

      {results.length > 0 && (
        <div className="overflow-x-auto">
          <Table size="md">
            <TableHeader>
              <TableRow>
                <TableHead>狀態</TableHead>
                <TableHead>帳號</TableHead>
                <TableHead>結果說明</TableHead>
                <TableHead className="text-right">最新餘額</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {results.map((result) => (
                <TableRow key={result.account_id}>
                  <TableCell>
                    {result.success ? (
                      <Badge variant="success" size="xs">
                        <CheckCircle2 size={11} data-icon="start" />
                        成功
                      </Badge>
                    ) : (
                      <Badge variant="error" size="xs">
                        <XCircle size={11} data-icon="start" />
                        失敗
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-sm font-medium text-foreground-intense">
                    {result.apple_id || '未知帳號'}
                  </TableCell>
                  <TableCell className="text-xs text-foreground-muted">
                    {result.success ? '已入帳並寫入稽核紀錄' : result.message || '操作失敗'}
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold text-foreground-intense tabular-nums">
                    {result.success && result.new_balance !== undefined
                      ? formatCurrency(result.new_balance, result.currency || 'HKD')
                      : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {!isProcessing && onReset && (
        <CardFooter className="justify-end border-t border-border p-5">
          <Button type="button" variant="outline" onClick={onReset}>
            <RotateCcw size={15} strokeWidth={1.5} data-icon="start" />
            完成並開始下一批加值
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
