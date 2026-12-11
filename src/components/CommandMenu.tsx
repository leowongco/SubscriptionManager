import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import useSWR from 'swr';
import {
  Apple,
  CreditCard,
  Home,
  MessageCircle,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  CommandPalette,
  CommandPaletteCollection,
  CommandPaletteContent,
  CommandPaletteEmpty,
  CommandPaletteFooter,
  CommandPaletteGroup,
  CommandPaletteInput,
  CommandPaletteItem,
  CommandPaletteLabel,
  CommandPaletteList,
} from '@appica/ui-react/command-palette';
import { Kbd, KbdGroup } from '@appica/ui-react/kbd';
import { api } from '@/lib/api';
import { formatCurrency } from '@/lib/currency';
import { getAccountTypeMeta } from '@/lib/accountType';

export interface CommandMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface CommandItem {
  value: string;
  label: string;
  href: string;
  icon: LucideIcon;
  meta?: string;
  keywords?: string;
}

interface CommandGroup {
  value: string;
  items: CommandItem[];
}

interface AccountRecord {
  id: string;
  apple_id?: string | null;
  account_type?: string | null;
  balance: number;
  currency?: string | null;
}

interface GroupRecord {
  id: string;
  name: string;
  billing_cycle_type?: string | null;
}

const PAGE_ITEMS: CommandItem[] = [
  {
    value: 'page-dashboard',
    label: '綜合儀表板',
    href: '/',
    icon: Home,
    meta: '首頁總覽',
    keywords: 'dashboard home 總覽 趨勢',
  },
  {
    value: 'page-accounts',
    label: 'Apple ID 管理',
    href: '/accounts',
    icon: Apple,
    meta: '帳號與餘額',
    keywords: 'accounts apple google id 餘額 調帳',
  },
  {
    value: 'page-groups',
    label: 'Telegram 群組',
    href: '/groups',
    icon: MessageCircle,
    meta: '收款週期',
    keywords: 'telegram groups 群組 催繳 帳單',
  },
  {
    value: 'page-mapping',
    label: '訂閱關係對應',
    href: '/mapping',
    icon: Users,
    meta: '成員綁定',
    keywords: 'mapping subscriptions members 訂閱 成員',
  },
  {
    value: 'page-services',
    label: '服務與定價',
    href: '/services',
    icon: Settings,
    meta: '方案設定',
    keywords: 'services pricing 定價 調價 服務',
  },
  {
    value: 'page-recharge',
    label: '批次禮品卡加值',
    href: '/recharge',
    icon: CreditCard,
    meta: '儲值作業',
    keywords: 'recharge gift card 加值 禮品卡',
  },
];

/**
 * 全站快速指令與搜尋面板（支援 ⌘K / Ctrl+K）
 */
export function CommandMenu({ open, onOpenChange }: CommandMenuProps) {
  const navigate = useNavigate();

  // 僅在面板開啟或已有快取時載入帳號與群組列表
  const { data: accounts } = useSWR<AccountRecord[]>(
    open ? 'accounts' : null,
    api.getAccounts
  );
  const { data: groups } = useSWR<GroupRecord[]>(
    open ? 'telegram-groups' : null,
    () => api.getTelegramGroups()
  );

  const commandGroups = useMemo<CommandGroup[]>(() => {
    const sections: CommandGroup[] = [
      {
        value: '頁面導航',
        items: PAGE_ITEMS,
      },
    ];

    if (accounts && accounts.length > 0) {
      sections.push({
        value: '儲值帳號',
        items: accounts.map((acc) => {
          const displayName = acc.apple_id || acc.id;
          const currency = acc.currency || 'HKD';
          const typeLabel = getAccountTypeMeta(acc.account_type).label;
          return {
            value: `account-${acc.id}`,
            label: displayName,
            href: `/accounts?search=${encodeURIComponent(displayName)}`,
            icon: Wallet,
            meta: `${currency} ${formatCurrency(Number(acc.balance) || 0, currency)}`,
            keywords: `${displayName} ${typeLabel} ${currency}`,
          };
        }),
      });
    }

    if (groups && groups.length > 0) {
      sections.push({
        value: 'Telegram 群組',
        items: groups.map((group) => ({
          value: `group-${group.id}`,
          label: group.name,
          href: `/groups/${group.id}`,
          icon: MessageCircle,
          meta: '查看群組',
          keywords: `${group.name} telegram`,
        })),
      });
    }

    return sections;
  }, [accounts, groups]);

  return (
    <CommandPalette
      open={open}
      onOpenChange={onOpenChange}
      items={commandGroups}
      shortcut="k"
      itemToStringValue={(itemValue: unknown) => {
        const item = itemValue as CommandItem;
        return `${item.label} ${item.keywords ?? ''}`;
      }}
    >
      <CommandPaletteContent frame={false} label="全域快速搜尋">
        <CommandPaletteInput placeholder="搜尋頁面、儲值帳號或 Telegram 群組…" />
        <CommandPaletteList>
          {(group: CommandGroup) => (
            <CommandPaletteGroup key={group.value} items={group.items}>
              <CommandPaletteLabel>{group.value}</CommandPaletteLabel>
              <CommandPaletteCollection>
                {(item: CommandItem) => {
                  const ItemIcon = item.icon;
                  return (
                    <CommandPaletteItem
                      key={item.value}
                      value={item}
                      onClick={() => navigate(item.href)}
                      className="flex items-center gap-2.5"
                    >
                      <ItemIcon size={16} strokeWidth={1.5} className="shrink-0 text-foreground-muted" />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      {item.meta ? (
                        <span className="shrink-0 font-mono text-xs text-foreground-muted tabular-nums">
                          {item.meta}
                        </span>
                      ) : null}
                    </CommandPaletteItem>
                  );
                }}
              </CommandPaletteCollection>
            </CommandPaletteGroup>
          )}
        </CommandPaletteList>
        <CommandPaletteEmpty>找不到相符的頁面、帳號或群組。</CommandPaletteEmpty>
        <CommandPaletteFooter className="text-xs text-foreground-muted">
          <span className="flex items-center gap-1.5">
            <KbdGroup size="sm">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
            </KbdGroup>
            <span>選擇</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd size="sm">↵</Kbd>
            <span>前往</span>
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd size="sm">Esc</Kbd>
            <span>關閉</span>
          </span>
        </CommandPaletteFooter>
      </CommandPaletteContent>
    </CommandPalette>
  );
}
