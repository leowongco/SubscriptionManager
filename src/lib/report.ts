import { getAccountTypeMeta } from './accountType';
import { convertToHKD } from './currency';
import {
    getAccountMonthlyBurn,
    getAccountRunwayMonths,
    getEffectiveSubscriptionPrice,
    type PricingSubscription,
} from './pricing';

export interface ReportSubscription extends PricingSubscription {
    id?: string;
    service_name?: string;
    currency?: string;
    cycle?: string;
}

export interface ReportAccount {
    id: string;
    apple_id?: string | null;
    account_type?: string | null;
    balance: number;
    currency?: string | null;
    subscriptions?: ReportSubscription[];
}

/**
 * 將單一儲存格內容轉義為合法 CSV 格式
 * 若內容包含逗號、雙引號、換行或歸位符，以雙引號包覆並將內部雙引號重複為兩個。
 */
function escapeCsvCell(value: string | number | null | undefined): string {
    const str = value == null ? '' : String(value);
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

/**
 * 產生帳號資產與訂閱明細的 UTF-8 BOM CSV 報表字串
 */
export function generateAccountsCsvReport(
    accounts: ReportAccount[],
    now: Date = new Date()
): string {
    const headers = [
        '帳號名稱',
        '帳號類型',
        '地區貨幣',
        '當前餘額',
        '折合港幣(HKD)',
        '訂閱數量',
        '預估月均消耗',
        '預估可用月數(Runway)',
        '訂閱服務明細',
    ];

    const rows = accounts.map((acc) => {
        const currency = acc.currency || 'HKD';
        const balance = Number(acc.balance) || 0;
        const hkdBalance = convertToHKD(balance, currency);
        const subs = acc.subscriptions || [];
        const monthlyBurn = getAccountMonthlyBurn({ subscriptions: subs }, now);
        const runway = getAccountRunwayMonths({ balance, subscriptions: subs }, now);

        const subSummary = subs
            .map((sub) => {
                const name = sub.service_name || '未命名服務';
                const price = getEffectiveSubscriptionPrice(sub, now).toFixed(2);
                const subCurrency = sub.currency || currency;
                const cycleLabel = sub.cycle === 'yearly' ? '年繳' : '月繳';
                return `${name} (${price} ${subCurrency}/${cycleLabel})`;
            })
            .join(' ; ');

        return [
            acc.apple_id || acc.id,
            getAccountTypeMeta(acc.account_type).label,
            currency,
            balance.toFixed(2),
            hkdBalance.toFixed(2),
            subs.length,
            monthlyBurn.toFixed(2),
            runway === null ? '無消耗' : runway.toFixed(1),
            subSummary || '無訂閱',
        ]
            .map(escapeCsvCell)
            .join(',');
    });

    const csvBody = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    // 加上 UTF-8 BOM 以確保 Excel 開啟繁體中文欄位不會亂碼
    return `\uFEFF${csvBody}`;
}

/**
 * 於瀏覽器端觸發下載帳號資產 CSV 報表
 */
export function downloadCsvReport(
    accounts: ReportAccount[],
    filename?: string
): void {
    const csvContent = generateAccountsCsvReport(accounts);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const dateSuffix = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `subscription-accounts-${dateSuffix}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
