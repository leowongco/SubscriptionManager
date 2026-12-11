import { createElement } from 'react';
import { createToastManager } from '@appica/ui-react/toast';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

/**
 * 全域 Toast 管理器單例，供 ToastProvider 與非 React 工具模組（如 api.ts）共用
 */
export const toastManager = createToastManager();

function showToast(
    type: 'success' | 'error' | 'info' | 'warning',
    title: string,
    description?: string
) {
    const iconMap = {
        success: createElement(CheckCircle2, {
            size: 16,
            strokeWidth: 1.5,
            className: 'text-success-emphasis',
        }),
        error: createElement(AlertCircle, {
            size: 16,
            strokeWidth: 1.5,
            className: 'text-error-emphasis',
        }),
        info: createElement(Info, {
            size: 16,
            strokeWidth: 1.5,
            className: 'text-info-emphasis',
        }),
        warning: createElement(AlertTriangle, {
            size: 16,
            strokeWidth: 1.5,
            className: 'text-warning-emphasis',
        }),
    };

    return toastManager.add({
        title,
        description,
        type,
        timeout: type === 'error' ? 5000 : 3500,
        data: { icon: iconMap[type] },
    });
}

export const notify = {
    success: (title: string, description?: string) => showToast('success', title, description),
    error: (title: string, description?: string) => showToast('error', title, description),
    info: (title: string, description?: string) => showToast('info', title, description),
    warning: (title: string, description?: string) => showToast('warning', title, description),
};
