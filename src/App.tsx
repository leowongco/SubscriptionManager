import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AlertCircle, RotateCw } from 'lucide-react';
import { Button } from '@appica/ui-react/button';
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@appica/ui-react/card';
import { Loader } from '@appica/ui-react/loader';
import Layout from './components/Layout';
import Login from './pages/Login';
import { AuthProvider, useAuth } from './context/AuthContext';

// 各頁面改用 lazy 載入，首次進站只需要下載當前頁面的程式碼，
// 而不是把 Dashboard/Mapping/Services/Recharge/TelegramGroups 全部打包進同一個 JS 檔。
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Mapping = lazy(() => import('./pages/Mapping'));
const Services = lazy(() => import('./pages/Services'));
const Recharge = lazy(() => import('./pages/Recharge'));
const Accounts = lazy(() => import('./pages/Accounts'));
const TelegramGroups = lazy(() => import('./pages/TelegramGroups'));
const TelegramGroupDetail = lazy(() => import('./pages/TelegramGroupDetail'));

function PageLoading() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
      <Loader aria-label="載入頁面內容" className="w-40" />
      <p className="text-xs text-foreground-muted">載入資料中</p>
    </div>
  );
}

// 應用程式錯誤邊界元件
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error?: Error }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Application error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: undefined });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-background p-6">
          <Card frame="solid" className="w-full max-w-md border border-border">
            <CardHeader>
              <div className="mb-2 flex size-9 items-center justify-center rounded-md bg-error-subtle text-error-emphasis">
                <AlertCircle size={18} strokeWidth={1.5} />
              </div>
              <CardTitle render={<h1 />} className="text-lg font-semibold text-foreground-intense">
                發生未預期的錯誤
              </CardTitle>
              <CardDescription className="text-sm text-foreground-muted">
                {this.state.error?.message || '頁面渲染發生異常，請嘗試重新整理頁面。'}
              </CardDescription>
            </CardHeader>
            <CardFooter className="justify-end">
              <Button variant="primary" size="md" onClick={this.handleReset}>
                <RotateCw size={16} strokeWidth={1.5} data-icon="start" />
                重新整理頁面
              </Button>
            </CardFooter>
          </Card>
        </div>
      );
    }
    return this.props.children;
  }
}

function Gate() {
  const { status } = useAuth();

  if (status === 'loading') {
    return <PageLoading />;
  }

  if (status === 'unauthenticated') {
    return <Login />;
  }

  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="mapping" element={<Mapping />} />
        <Route path="services" element={<Services />} />
        <Route path="recharge" element={<Recharge />} />
        <Route path="groups" element={<TelegramGroups />} />
        <Route path="groups/:id" element={<TelegramGroupDetail />} />
      </Route>
    </Routes>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<PageLoading />}>
            <Gate />
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
