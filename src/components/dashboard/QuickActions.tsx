import { useNavigate } from 'react-router-dom';
import { Plus, CreditCard, Download } from 'lucide-react';
import { Button } from '@appica/ui-react/button';
import { downloadCsvReport, type ReportAccount } from '@/lib/report';
import { notify } from '@/lib/toast';

interface QuickActionsProps {
    accounts?: ReportAccount[];
}

export function QuickActions({ accounts = [] }: QuickActionsProps) {
    const navigate = useNavigate();

    const handleExportReport = () => {
        if (!accounts.length) {
            notify.info('目前無帳號資料可匯出');
            return;
        }
        downloadCsvReport(accounts);
        notify.success('已匯出財務報表');
    };

    return (
        <div className="flex flex-wrap items-center gap-2">
            <Button
                variant="primary"
                size="md"
                onClick={() => navigate('/recharge')}
            >
                <Plus size={16} strokeWidth={1.5} data-icon="start" />
                批次加值
            </Button>

            <Button
                variant="outline"
                size="md"
                onClick={() => navigate('/accounts')}
            >
                <CreditCard size={16} strokeWidth={1.5} data-icon="start" />
                新增帳號
            </Button>

            <Button
                variant="outline"
                size="md"
                onClick={handleExportReport}
                disabled={accounts.length === 0}
            >
                <Download size={16} strokeWidth={1.5} data-icon="start" />
                匯出 CSV 報表
            </Button>
        </div>
    );
}
