import { useMemo } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Alert, AlertDescription, AlertIcon, AlertTitle } from '@appica/ui-react/alert';
import { Badge } from '@appica/ui-react/badge';
import { Button } from '@appica/ui-react/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@appica/ui-react/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@appica/ui-react/table';
import { formatCurrency } from '@/lib/currency';
import type { RechargePreview as RechargePreviewType } from '@/types/recharge';

interface RechargePreviewProps {
  previews: RechargePreviewType[];
  totalAmount: number;
  reason: string;
  operator: string;
  giftCard?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export default function RechargePreview({
  previews,
  totalAmount,
  reason,
  operator,
  giftCard,
  onConfirm,
  onCancel,
  loading = false,
}: RechargePreviewProps) {
  const distinctCurrencies = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of previews) {
      const code = p.currency || 'HKD';
      map.set(code, (map.get(code) ?? 0) + 1);
    }
    return [...map.entries()];
  }, [previews]);

  const hasCurrencyMismatch = distinctCurrencies.length > 1;
  const singleCurrency =
    distinctCurrencies.length === 1 ? distinctCurrencies[0][0] : 'HKD';

  if (previews.length === 0) {
    return (
      <Card frame={false} inset={false} className="border-border bg-background-subtle rounded-xl">
        <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
          <AlertCircle size={24} strokeWidth={1.5} className="text-warning-emphasis" />
          <p className="text-sm text-foreground-muted">請先選擇要加值的帳號</p>
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            返回選擇
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card frame={false} inset={false} className="border-border bg-background-subtle rounded-xl">
      <CardHeader className="border-b border-border p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle render={<h2 />} className="text-base font-semibold">
              確認批次加值預覽
            </CardTitle>
            <CardDescription className="text-xs">
              送出後將以交易式寫入更新帳號餘額、帳本明細與稽核紀錄。
            </CardDescription>
          </div>
          <Badge variant={hasCurrencyMismatch ? 'error' : 'success'} size="md" className="font-mono tabular-nums">
            {previews.length} 個帳號
          </Badge>
        </div>

        {/* 幣別不一致警示（前端雙重阻擋） */}
        {hasCurrencyMismatch && (
          <Alert variant="error" className="mt-3">
            <AlertIcon>
              <AlertCircle size={16} strokeWidth={1.5} />
            </AlertIcon>
            <AlertTitle>幣別不一致，無法執行批次加值</AlertTitle>
            <AlertDescription>
              本次選取包含不同地區貨幣：
              <span className="font-mono font-medium tabular-nums">
                {distinctCurrencies
                  .map(([code, count]) => `${code} (${count})`)
                  .join('、')}
              </span>
              。同一筆加值金額不可套用至不同幣別帳號，請返回修改選取。
            </AlertDescription>
          </Alert>
        )}

        {/* 批次參數摘要 */}
        <div className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-border bg-background p-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-foreground-muted">加值原因</p>
            <p className="mt-0.5 truncate text-sm font-medium text-foreground-intense">
              {reason}
            </p>
          </div>
          <div>
            <p className="text-xs text-foreground-muted">操作者</p>
            <p className="mt-0.5 truncate font-mono text-sm font-medium text-foreground-intense">
              {operator}
            </p>
          </div>
          <div>
            <p className="text-xs text-foreground-muted">禮品卡序號 / 備註</p>
            <p className="mt-0.5 truncate font-mono text-sm text-foreground">
              {giftCard?.trim() ? giftCard : '—'}
            </p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs text-foreground-muted">預計加值總額</p>
            <p className="mt-0.5 font-mono text-base font-semibold text-success-emphasis tabular-nums">
              {hasCurrencyMismatch
                ? '幣別不一致'
                : formatCurrency(totalAmount, singleCurrency)}
            </p>
          </div>
        </div>
      </CardHeader>

      <div className="overflow-x-auto">
        <Table size="md" hoverableRows>
          <TableHeader>
            <TableRow>
              <TableHead>帳號</TableHead>
              <TableHead>地區幣別</TableHead>
              <TableHead className="text-right">目前餘額</TableHead>
              <TableHead className="text-right">本次加值</TableHead>
              <TableHead className="text-right">加值後餘額</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {previews.map((preview) => {
              const curr = preview.currency || 'HKD';
              return (
                <TableRow key={preview.account_id}>
                  <TableCell className="font-mono text-sm font-medium text-foreground-intense">
                    {preview.apple_id || '未知帳號'}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" size="xs" className="font-mono">
                      {curr}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-foreground-muted tabular-nums">
                    {formatCurrency(preview.current_balance, curr)}
                  </TableCell>
                  <TableCell className="text-right font-mono font-medium text-success-emphasis tabular-nums">
                    +{formatCurrency(preview.recharge_amount, curr)}
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold text-foreground-intense tabular-nums">
                    {formatCurrency(preview.new_balance, curr)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <CardFooter className="justify-end gap-3 border-t border-border p-5">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={loading}
        >
          <ArrowLeft size={16} strokeWidth={1.5} data-icon="start" />
          返回修改
        </Button>
        <Button
          type="button"
          variant="primary"
          onClick={onConfirm}
          disabled={loading || hasCurrencyMismatch}
        >
          <CheckCircle2 size={16} strokeWidth={1.5} data-icon="start" />
          {loading ? '處理中...' : '確認執行加值'}
        </Button>
      </CardFooter>
    </Card>
  );
}
