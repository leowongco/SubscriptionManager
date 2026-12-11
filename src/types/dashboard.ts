import type { PricingSubscription } from '@/lib/pricing';
import type { AccountType } from '@/lib/accountType';

export interface DashboardMember {
    id: string;
    name?: string;
    email?: string;
}

export interface DashboardSubscription extends PricingSubscription {
    id: string;
    service_name: string;
    account_id?: string;
    telegram_group_id?: string | null;
    service_account?: string | null;
    currency: string;
    base_price: number;
    next_price?: number | null;
    effective_date?: string | null;
    cycle: 'monthly' | 'yearly' | string;
    members?: DashboardMember[];
}

export interface DashboardAccount {
    id: string;
    apple_id: string;
    account_type?: AccountType;
    balance: number;
    currency?: string;
    group_name?: string;
    subscriptions?: DashboardSubscription[];
}

export interface AccountWarningItem {
    account: DashboardAccount;
    monthlyBurn: number;
    monthsLeft: number;
    severity: 'critical' | 'warning';
}

export interface UpcomingPriceIncreaseItem {
    id: string;
    service_name: string;
    account_id: string;
    apple_id: string;
    currency: string;
    base_price: number;
    next_price: number;
    effective_date: string;
    cycle: string;
}
