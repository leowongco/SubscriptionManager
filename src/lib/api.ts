import { notify } from '@/lib/toast';

const API_BASE = '/api';

export interface HistoryRecord {
    id: string;
    account_id: string;
    type: 'recharge' | 'deduction' | 'adjustment';
    amount: number;
    created_at: string;
    memo: string | null;
    apple_id?: string | null;
    currency?: string | null;
}

export interface BalanceTrendPoint {
    month: string;
    label: string;
    balance: number;
    recharged: number;
    deducted: number;
}

export interface BalanceAdjustmentRecord {
    id: string;
    account_id: string;
    apple_id?: string | null;
    old_balance: number;
    new_balance: number;
    adjustment_amount: number;
    reason: string;
    operator: string;
    created_at: string;
}

export interface AuditLogRecord {
    id: string;
    action_type: string;
    entity_type: string;
    entity_id: string;
    old_value: Record<string, unknown> | null;
    new_value: Record<string, unknown> | null;
    reason: string | null;
    operator: string | null;
    created_at: string;
}

export interface PaginatedResponse<T> {
    data: T[];
    pagination: {
        total: number;
        limit: number;
        offset: number;
        has_more: boolean;
    };
}

// 錯誤處理函數
function handleApiError(error: Error, title: string = '操作失敗') {
    notify.error(title, error.message);
}

// session 過期時（API 回 401）呼叫，讓上層的 AuthProvider 把畫面切回登入頁。
// 這裡用一個可註冊的 callback 而不是直接 import AuthContext，避免 lib/ 反過來依賴 React context。
let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
    onUnauthorized = fn;
}

// 包裝 fetch 調用，自動處理錯誤
async function fetchWithErrorHandling<T = any>(
    url: string,
    options?: RequestInit,
    errorTitle?: string
): Promise<T> {
    try {
        const response = await fetch(url, { credentials: 'same-origin', ...options });
        if (response.status === 401) {
            onUnauthorized?.();
            throw new Error('登入已過期，請重新登入');
        }
        if (!response.ok) {
            const errorData = await response.json().catch(() => ({ error: '網絡錯誤' }));
            throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
        }
        return await response.json();
    } catch (error) {
        const err = error instanceof Error ? error : new Error(String(error));
        // 401 已經用切回登入頁的方式提示使用者了，不用再多跳一個 toast
        if (err.message !== '登入已過期，請重新登入') {
            handleApiError(err, errorTitle);
        }
        throw err;
    }
}

export const api = {
    // Auth
    // login 故意不走 fetchWithErrorHandling：帳密錯誤時的 401 是「這裡本來就該回的正常回應」，
    // 要讓登入頁自己顯示錯誤訊息，不是觸發全站的「session 過期」流程。
    login: async (username: string, password: string): Promise<{ ok: boolean; error?: string }> => {
        const response = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
        });
        if (response.ok) return { ok: true };
        const data = await response.json().catch(() => ({}));
        return { ok: false, error: data.error || '登入失敗' };
    },
    logout: () => fetchWithErrorHandling(`${API_BASE}/auth/logout`, { method: 'POST' }),
    getAuthStatus: (): Promise<{ authenticated: boolean; username: string | null }> =>
        fetch(`${API_BASE}/auth/me`, { credentials: 'same-origin' }).then((r) => r.json()),

    // Services
    getServices: () => fetchWithErrorHandling(`${API_BASE}/services`, undefined, '獲取服務列表失敗'),
    createService: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/services`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '創建服務失敗'
        ),
    updateService: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/services`,
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '更新服務失敗'
        ),
    deleteService: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/services?id=${encodeURIComponent(id)}`,
            {
                method: 'DELETE',
            },
            '刪除服務失敗'
        ),

    // Accounts
    getAccounts: () => fetchWithErrorHandling(`${API_BASE}/accounts`, undefined, '獲取帳號列表失敗'),
    createAccount: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/accounts`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '創建帳號失敗'
        ),
    updateAccount: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/accounts`,
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '更新帳號失敗'
        ),
    deleteAccount: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/accounts?id=${encodeURIComponent(id)}`,
            {
                method: 'DELETE',
            },
            '刪除帳號失敗'
        ),
    adjustAccountBalance: (
        accountId: string,
        data: { adjustment_amount: number; reason: string; operator: string }
    ) =>
        fetchWithErrorHandling(
            `${API_BASE}/accounts/${encodeURIComponent(accountId)}/balance`,
            {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '調整餘額失敗'
        ),

    // Members
    getMembers: () => fetchWithErrorHandling(`${API_BASE}/members`, undefined, '獲取成員列表失敗'),
    createMember: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/members`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '創建成員失敗'
        ),
    updateMember: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/members`,
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '更新成員失敗'
        ),
    deleteMember: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/members?id=${encodeURIComponent(id)}`,
            {
                method: 'DELETE',
            },
            '刪除成員失敗'
        ),
    getMemberTelegramBindLink: (id: string): Promise<{ bind_url: string }> =>
        fetchWithErrorHandling(
            `${API_BASE}/members/${encodeURIComponent(id)}/telegram-bind-link`,
            {
                method: 'POST',
            },
            '產生 Telegram 綁定連結失敗'
        ),
    removeMemberTelegramBind: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/members/${encodeURIComponent(id)}/telegram-bind`,
            {
                method: 'DELETE',
            },
            '解除 Telegram 綁定失敗'
        ),

    // History, Trend & Audit
    getHistory: (params?: { account_id?: string; limit?: number }): Promise<HistoryRecord[]> => {
        const search = new URLSearchParams();
        if (params?.account_id) search.append('account_id', params.account_id);
        if (params?.limit != null) search.append('limit', String(params.limit));
        const qs = search.toString();
        return fetchWithErrorHandling(
            `${API_BASE}/history${qs ? `?${qs}` : ''}`,
            undefined,
            '獲取歷史記錄失敗'
        );
    },
    getBalanceTrend: (months = 6): Promise<BalanceTrendPoint[]> =>
        fetchWithErrorHandling(
            `${API_BASE}/history/trend?months=${encodeURIComponent(String(months))}`,
            undefined,
            '獲取餘額趨勢失敗'
        ),
    getBalanceAdjustments: (
        accountId?: string
    ): Promise<PaginatedResponse<BalanceAdjustmentRecord>> => {
        const qs = accountId ? `?account_id=${encodeURIComponent(accountId)}` : '';
        return fetchWithErrorHandling(
            `${API_BASE}/balance-adjustments${qs}`,
            undefined,
            '獲取餘額調整紀錄失敗'
        );
    },
    getAuditLogs: (params?: {
        entity_type?: string;
        limit?: number;
    }): Promise<PaginatedResponse<AuditLogRecord>> => {
        const search = new URLSearchParams();
        if (params?.entity_type) search.append('entity_type', params.entity_type);
        if (params?.limit != null) search.append('limit', String(params.limit));
        const qs = search.toString();
        return fetchWithErrorHandling(
            `${API_BASE}/audit${qs ? `?${qs}` : ''}`,
            undefined,
            '獲取稽核日誌失敗'
        );
    },

    // Recharge
    batchRechargeByGroup: (data: {
        account_ids: string[];
        amount: number;
        reason: string;
        operator: string;
        gift_card?: string;
    }) =>
        fetchWithErrorHandling(
            `${API_BASE}/recharge`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '批次加值失敗'
        ),

    // Subscriptions
    getSubscriptions: (accountId?: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/subscriptions${accountId ? `?account_id=${encodeURIComponent(accountId)}` : ''}`,
            undefined,
            '獲取訂閱列表失敗'
        ),
    addSubscription: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/subscriptions`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '添加訂閱失敗'
        ),
    updateSubscription: (id: string, data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/subscriptions?id=${encodeURIComponent(id)}`,
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '更新訂閱失敗'
        ),
    removeSubscription: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/subscriptions?id=${encodeURIComponent(id)}`,
            {
                method: 'DELETE',
            },
            '移除訂閱失敗'
        ),

    // Telegram Groups
    getTelegramGroups: (filters?: { billing_cycle_type?: string }) => {
        const params = new URLSearchParams();
        if (filters?.billing_cycle_type) params.append('billing_cycle_type', filters.billing_cycle_type);
        const queryString = params.toString();
        return fetchWithErrorHandling(
            `${API_BASE}/telegram-groups${queryString ? `?${queryString}` : ''}`,
            undefined,
            '獲取 Telegram 群組列表失敗'
        );
    },
    getTelegramGroup: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/telegram-groups?id=${encodeURIComponent(id)}`,
            undefined,
            '獲取群組詳情失敗'
        ),
    createTelegramGroup: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/telegram-groups`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '創建群組失敗'
        ),
    updateTelegramGroup: (id: string, data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/telegram-groups?id=${encodeURIComponent(id)}`,
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '更新群組失敗'
        ),
    deleteTelegramGroup: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/telegram-groups?id=${encodeURIComponent(id)}`,
            {
                method: 'DELETE',
            },
            '刪除群組失敗'
        ),

    // Billing Cycles
    getBillingCycles: (filters?: { telegram_group_id?: string; status?: string }) => {
        const params = new URLSearchParams();
        if (filters?.telegram_group_id) params.append('telegram_group_id', filters.telegram_group_id);
        if (filters?.status) params.append('status', filters.status);
        const queryString = params.toString();
        return fetchWithErrorHandling(
            `${API_BASE}/billing-cycles${queryString ? `?${queryString}` : ''}`,
            undefined,
            '獲取帳單週期失敗'
        );
    },
    getBillingCycle: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/billing-cycles?id=${encodeURIComponent(id)}`,
            undefined,
            '獲取帳單週期詳情失敗'
        ),
    createBillingCycle: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/billing-cycles`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '創建帳單週期失敗'
        ),
    updateBillingCycle: (id: string, data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/billing-cycles?id=${encodeURIComponent(id)}`,
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '更新帳單週期失敗'
        ),
    deleteBillingCycle: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/billing-cycles?id=${encodeURIComponent(id)}`,
            {
                method: 'DELETE',
            },
            '刪除帳單週期失敗'
        ),

    // Member Payments
    getMemberPayments: (filters?: {
        billing_cycle_id?: string;
        account_id?: string;
        status?: string;
    }) => {
        const params = new URLSearchParams();
        if (filters?.billing_cycle_id) params.append('billing_cycle_id', filters.billing_cycle_id);
        if (filters?.account_id) params.append('account_id', filters.account_id);
        if (filters?.status) params.append('status', filters.status);
        const queryString = params.toString();
        return fetchWithErrorHandling(
            `${API_BASE}/member-payments${queryString ? `?${queryString}` : ''}`,
            undefined,
            '獲取付款記錄失敗'
        );
    },
    getMemberPayment: (id: string) =>
        fetchWithErrorHandling(
            `${API_BASE}/member-payments?id=${encodeURIComponent(id)}`,
            undefined,
            '獲取付款詳情失敗'
        ),
    createMemberPayment: (data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/member-payments`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '創建付款記錄失敗'
        ),
    updateMemberPayment: (id: string, data: any) =>
        fetchWithErrorHandling(
            `${API_BASE}/member-payments?id=${encodeURIComponent(id)}`,
            {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '更新付款記錄失敗'
        ),
    refundMemberPayment: (data: { member_payment_id: string; refund_amount: number }) =>
        fetchWithErrorHandling(
            `${API_BASE}/member-payments/refund`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            },
            '退款失敗'
        ),
};
