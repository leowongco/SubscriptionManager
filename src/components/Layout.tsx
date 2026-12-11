import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  Apple,
  CreditCard,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Search,
  Settings,
  Sun,
  User,
  Users,
} from 'lucide-react';
import { Button } from '@appica/ui-react/button';
import {
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@appica/ui-react/drawer';
import { useTheme } from '@appica/ui-react/hooks/use-theme';
import { Kbd, KbdGroup } from '@appica/ui-react/kbd';
import {
  Navigation,
  NavigationItem,
  NavigationLink,
  NavigationList,
} from '@appica/ui-react/navigation';
import { CommandMenu } from '@/components/CommandMenu';
import { useAuth } from '@/context/AuthContext';
import pkg from '../../package.json';

const NAVIGATION_ITEMS = [
  { name: '綜合儀表板', href: '/', icon: Home },
  { name: 'Apple ID 管理', href: '/accounts', icon: Apple },
  { name: 'Telegram 群組', href: '/groups', icon: MessageCircle },
  { name: '訂閱關係對應', href: '/mapping', icon: Users },
  { name: '服務與定價', href: '/services', icon: Settings },
  { name: '批次禮品卡加值', href: '/recharge', icon: CreditCard },
] as const;

function resolveActiveHref(pathname: string): string {
  if (pathname.startsWith('/groups')) {
    return '/groups';
  }
  const matched = NAVIGATION_ITEMS.find((item) => item.href === pathname);
  return matched ? matched.href : '/';
}

function ThemeToggleButton() {
  const { resolvedTheme, setTheme, mounted } = useTheme();

  if (!mounted) {
    return (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="切換深淺色主題"
        disabled
      />
    );
  }

  const isDark = resolvedTheme === 'dark';

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="切換深淺色主題"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
    >
      {isDark ? <Sun size={16} strokeWidth={1.5} /> : <Moon size={16} strokeWidth={1.5} />}
    </Button>
  );
}

export default function Layout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const location = useLocation();
  const { username, logout } = useAuth();

  const activeHref = resolveActiveHref(location.pathname);

  const navList = (onItemClick?: () => void) => (
    <Navigation orientation="vertical" variant="pill" size="md" activeLink={activeHref}>
      <NavigationList className="flex flex-col gap-1">
        {NAVIGATION_ITEMS.map((item) => {
          const ItemIcon = item.icon;
          return (
            <NavigationItem key={item.href}>
              <NavigationLink
                value={item.href}
                onClick={onItemClick}
                render={<Link to={item.href} />}
                className="h-9 w-full justify-start gap-2.5 rounded-md border border-transparent px-3 text-sm text-foreground-muted data-active:border-border data-active:font-medium data-active:text-foreground-intense"
              >
                <ItemIcon size={16} strokeWidth={1.5} className="shrink-0" />
                <span className="truncate">{item.name}</span>
              </NavigationLink>
            </NavigationItem>
          );
        })}
      </NavigationList>
    </Navigation>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <CommandMenu open={commandOpen} onOpenChange={setCommandOpen} />

      {/* 桌面左側固定側邊欄 */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-background-subtle md:flex">
        <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-3">
          <Link
            to="/"
            className="truncate text-sm font-semibold tracking-tight text-foreground-intense outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Subscription Master
          </Link>
          <ThemeToggleButton />
        </div>

        <div className="px-3 pb-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCommandOpen(true)}
            className="h-9 w-full justify-between px-3 font-normal text-foreground-muted"
          >
            <span className="flex items-center gap-2 truncate">
              <Search size={14} strokeWidth={1.5} data-icon="start" />
              <span>快速搜尋</span>
            </span>
            <KbdGroup size="sm" data-icon="end">
              <Kbd>⌘</Kbd>
              <Kbd>K</Kbd>
            </KbdGroup>
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-1">{navList()}</div>

        <div className="border-t border-border px-3 py-3">
          <div className="mb-2 flex items-center gap-2 px-2 text-xs text-foreground-muted">
            <User size={14} strokeWidth={1.5} className="shrink-0" />
            <span className="truncate font-medium text-foreground">
              {username || '管理員'}
            </span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void logout()}
            className="h-9 w-full justify-start px-2 text-foreground-muted hover:text-error-emphasis"
          >
            <LogOut size={16} strokeWidth={1.5} data-icon="start" />
            登出系統
          </Button>
          <p className="mt-2 px-2 font-mono text-xs text-foreground-subtle tabular-nums">
            v{pkg.version}
          </p>
        </div>
      </aside>

      {/* 右側主工作區 */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* 行動端頂欄 */}
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background px-4 md:hidden">
          <Link
            to="/"
            className="truncate text-sm font-semibold tracking-tight text-foreground-intense"
          >
            Subscription Master
          </Link>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="開啟快速搜尋"
              onClick={() => setCommandOpen(true)}
            >
              <Search size={16} strokeWidth={1.5} />
            </Button>
            <ThemeToggleButton />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="開啟導航選單"
              onClick={() => setDrawerOpen(true)}
            >
              <Menu size={16} strokeWidth={1.5} />
            </Button>
          </div>
        </header>

        {/* 行動端側滑選單 */}
        <Drawer side="right" open={drawerOpen} onOpenChange={setDrawerOpen}>
          <DrawerContent frame={false} closeLabel="關閉選單" className="flex w-72 flex-col p-0">
            <DrawerHeader className="border-b border-border px-4 py-3">
              <DrawerTitle className="text-sm font-semibold text-foreground-intense">
                導航選單
              </DrawerTitle>
            </DrawerHeader>
            <DrawerBody className="flex-1 overflow-y-auto px-3 py-4">
              {navList(() => setDrawerOpen(false))}
            </DrawerBody>
            <DrawerFooter className="flex flex-col items-stretch gap-2 border-t border-border px-4 py-3">
              <div className="flex items-center gap-2 px-1 text-xs text-foreground-muted">
                <User size={14} strokeWidth={1.5} className="shrink-0" />
                <span className="truncate font-medium text-foreground">
                  {username || '管理員'}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDrawerOpen(false);
                  void logout();
                }}
                className="h-9 w-full justify-start px-2 text-foreground-muted hover:text-error-emphasis"
              >
                <LogOut size={16} strokeWidth={1.5} data-icon="start" />
                登出系統
              </Button>
              <p className="px-1 font-mono text-xs text-foreground-subtle tabular-nums">
                v{pkg.version}
              </p>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>

        {/* 頁面內容容器 */}
        <main className="flex-1 bg-background">
          <div className="mx-auto w-full max-w-[1440px] p-4 md:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
