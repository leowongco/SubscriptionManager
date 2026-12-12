import { ExternalLink, Send } from 'lucide-react';
import { Button } from '@appica/ui-react/button';
import { CopyButton } from '@appica/ui-react/copy-button';
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@appica/ui-react/dialog';
import { Input } from '@appica/ui-react/input';
import { notify } from '@/lib/toast';
import type { MappingMember } from './AccountMappingCard';

interface TelegramBindDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: MappingMember | null;
  bindUrl: string;
}

export function TelegramBindDialog({
  open,
  onOpenChange,
  member,
  bindUrl,
}: TelegramBindDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent frame={false} closeLabel="關閉對話框" className="w-full max-w-[460px]">
        <DialogHeader>
          <DialogTitle>Telegram 個人綁定連結</DialogTitle>
          <DialogDescription>
            請將以下一次性綁定連結傳送給成員{' '}
            <span className="font-mono font-medium text-foreground">
              {member?.email || '-'}
            </span>
            ，對方於 Telegram 開啟並點擊 Start 即完成綁定。
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              readOnly
              value={bindUrl}
              aria-label="Telegram 綁定連結"
              className="font-mono text-xs"
            />
            <CopyButton
              value={bindUrl}
              variant="primary"
              size="md"
              label="複製綁定連結"
              copiedLabel="已複製"
              onCopy={() =>
                notify.success(
                  '已複製綁定連結',
                  `請傳送給「${member?.email || ''}」完成綁定`
                )
              }
              onCopyError={() =>
                notify.error('複製失敗', '請手動選取連結進行複製')
              }
            >
              複製
            </CopyButton>
          </div>

          <div className="flex items-start gap-2 rounded-md border border-info-soft bg-info-subtle px-3 py-2.5 text-xs text-foreground">
            <Send
              size={14}
              strokeWidth={1.5}
              className="mt-0.5 shrink-0 text-info-emphasis"
            />
            <p>
              每次產生皆會更新綁定權杖，舊連結將失效；綁定完成後即可接收私訊催繳通知。
            </p>
          </div>
        </DialogBody>

        <DialogFooter className="sm:justify-between">
          {bindUrl ? (
            <a
              href={bindUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground-muted underline-offset-4 hover:text-foreground hover:underline"
            >
              <ExternalLink size={13} strokeWidth={1.5} />
              在 Telegram 中測試開啟
            </a>
          ) : (
            <span />
          )}
          <DialogClose render={<Button variant="outline">完成</Button>} />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
