// Telegram 群組與帳單週期相關類型定義

export interface TelegramGroup {
  id: string;
  name: string;
  telegram_link: string | null;
  start_date: string; // 開始收款日期（錨點），跟 billing_cycle_type 一起決定往後的收款週期
  billing_cycle_type: 'monthly' | 'biannually' | 'yearly';
  // 這個群組實際聊天室的 chat_id，設定後繳費提醒會直接發到群組裡（不需要每個成員各自綁定）
  chat_id: string | null;
  notes: string | null;
  created_at: string;
  account_count?: number;
  // 後端列表 API 聚合回傳的當前進行中週期收款進度
  active_cycle_id?: string | null;
  paid_members?: number;
  total_members?: number;
  active_cycle_amount?: number | null;
}

export interface BillingCycle {
  id: string;
  telegram_group_id: string;
  start_date: string;
  end_date: string;
  amount_per_member: number;
  status: 'active' | 'completed' | 'refunded';
  created_at: string;
  last_group_reminded_at?: string | null;
  member_count?: number;
  member_payments?: MemberPayment[];
}

export interface MemberPayment {
  id: string;
  billing_cycle_id: string;
  member_id: string;
  account_id?: string;
  amount: number;
  paid: boolean | number;
  paid_at: string | null;
  refund_amount?: number | null;
  refunded_at?: string | null;
  // 成員在 Telegram bot 裡自己按「我已繳費」回報的時間；只是回報，不代表已確認收款，
  // 要靠管理員按「確認收款」才會真的變成 paid。
  payment_reported_at?: string | null;
  last_reminded_at?: string | null;
  created_at: string;
  member?: {
    id: string;
    email: string;
    memo?: string | null;
  };
}

export interface TelegramGroupDetail extends TelegramGroup {
  subscriptions: SubscriptionWithMembers[];
  billing_cycles: BillingCycle[];
}

export interface SubscriptionWithMembers {
  id: string;
  account_id: string;
  service_id: string;
  telegram_group_id: string | null;
  service_account: string | null;
  start_date: string | null;
  service_name: string;
  base_price: number;
  next_price?: number | null;
  effective_date?: string | null;
  currency: string;
  cycle: string;
  apple_id: string | null;
  account_balance: number;
  members: Member[];
}

export interface Member {
  id: string;
  subscription_id: string | null;
  email: string;
  payment_status: boolean | number;
  memo: string | null;
  telegram_chat_id: string | null;
  telegram_bound_at: string | null;
}

// API 請求類型
export interface CreateGroupRequest {
  name: string;
  telegram_link?: string;
  start_date: string;
  billing_cycle_type: 'monthly' | 'biannually' | 'yearly';
  chat_id?: string;
  notes?: string;
}

export interface UpdateGroupRequest {
  name?: string;
  telegram_link?: string;
  start_date?: string;
  billing_cycle_type?: 'monthly' | 'biannually' | 'yearly';
  chat_id?: string;
  notes?: string;
}

export interface CreateBillingCycleRequest {
  telegram_group_id: string;
  start_date: string;
  end_date: string;
  amount_per_member: number;
}

export interface UpdateBillingCycleRequest {
  start_date?: string;
  end_date?: string;
  amount_per_member?: number;
  status?: 'active' | 'completed' | 'refunded';
}
