import { useState } from 'react';
import { Lock, AlertCircle } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription } from '@appica/ui-react/card';
import { Field, FieldLabel, FieldError } from '@appica/ui-react/field';
import { Input } from '@appica/ui-react/input';
import { Button } from '@appica/ui-react/button';
import { Spinner } from '@appica/ui-react/spinner';
import { Alert, AlertIcon, AlertTitle, AlertDescription } from '@appica/ui-react/alert';
import { useAuth } from '@/context/AuthContext';

export default function Login() {
    const { login } = useAuth();
    const [username, setUsername] = useState('admin');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setSubmitting(true);
        try {
            const result = await login(username, password);
            if (!result.ok) {
                setError(result.error || '帳號或密碼不正確，請重新確認後再試。');
            }
        } catch {
            setError('無法連線至驗證伺服器，請稍後再試。');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
            <Card className="w-full max-w-sm">
                <CardHeader className="pb-4">
                    <div className="mb-2 flex size-9 items-center justify-center rounded-md border border-border bg-background-subtle text-foreground-intense">
                        <Lock size={16} strokeWidth={1.5} />
                    </div>
                    <CardTitle render={<h1 />} className="text-xl font-semibold tracking-tight">
                        登入 Subscription Master
                    </CardTitle>
                    <CardDescription>
                        請輸入管理員帳號與密碼以存取訂閱帳本
                    </CardDescription>
                </CardHeader>

                <form onSubmit={handleSubmit} className="space-y-4 px-4 pb-4">
                    <Field name="username">
                        <FieldLabel>管理員帳號</FieldLabel>
                        <Input
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            autoComplete="username"
                            autoFocus
                            required
                            className="font-mono"
                            placeholder="admin"
                        />
                        <FieldError />
                    </Field>

                    <Field name="password">
                        <FieldLabel>密碼</FieldLabel>
                        <Input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            autoComplete="current-password"
                            required
                            placeholder="請輸入密碼"
                        />
                        <FieldError />
                    </Field>

                    {error && (
                        <Alert variant="error">
                            <AlertIcon>
                                <AlertCircle size={16} strokeWidth={1.5} />
                            </AlertIcon>
                            <AlertTitle>登入失敗</AlertTitle>
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}

                    <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
                        {submitting && <Spinner currentColor data-icon="start" />}
                        {submitting ? '驗證中' : '登入帳本'}
                    </Button>
                </form>
            </Card>
        </main>
    );
}
