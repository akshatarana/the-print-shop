import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import AppLayout from '@/layouts/AppLayout';
import LoginPage from '@/pages/LoginPage';
import { Loading } from '@/components/common';
import { P } from '@/utils/constants';

const DashboardPage = lazy(() => import('@/pages/DashboardPage'));
const EnquiriesPage = lazy(() => import('@/pages/EnquiriesPage'));
const EnquiryDetailPage = lazy(() => import('@/pages/EnquiryDetailPage'));
const CustomersPage = lazy(() => import('@/pages/CustomersPage'));
const CustomerDetailPage = lazy(() => import('@/pages/CustomerDetailPage'));
const JobsPage = lazy(() => import('@/pages/JobsPage'));
const JobDetailPage = lazy(() => import('@/pages/JobDetailPage'));
const BoardPage = lazy(() => import('@/pages/BoardPage'));
const TasksPage = lazy(() => import('@/pages/TasksPage'));
const ApprovalsPage = lazy(() => import('@/pages/ApprovalsPage'));
const PhotosPage = lazy(() => import('@/pages/PhotosPage'));
const DeliveriesPage = lazy(() => import('@/pages/DeliveriesPage'));
const PaymentsPage = lazy(() => import('@/pages/PaymentsPage'));
const ExpensesPage = lazy(() => import('@/pages/ExpensesPage'));
const ReportsPage = lazy(() => import('@/pages/ReportsPage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
const StaffPage = lazy(() => import('@/pages/StaffPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const ActivityPage = lazy(() => import('@/pages/ActivityPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));
const ProductsAdminPage = lazy(() => import('@/pages/ProductsAdminPage'));
const PublicLayout = lazy(() => import('@/features/catalogue/PublicLayout'));
const CatalogPage = lazy(() => import('@/pages/CatalogPage'));
const ProductPage = lazy(() => import('@/pages/ProductPage'));

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading className="min-h-dvh" />;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  return <>{children}</>;
}

/** UX guard only – the API enforces the same permissions. */
function Guard({ any, children }: { any: string[]; children: ReactNode }) {
  const { canAny } = useAuth();
  return canAny(...any) ? <>{children}</> : <NotFoundPage />;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<Loading className="min-h-dvh" />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        {/* Public website catalogue – no sign-in */}
        <Route element={<PublicLayout />}>
          <Route path="/products" element={<CatalogPage />} />
          <Route path="/products/:slug" element={<ProductPage />} />
        </Route>
        <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
          <Route index element={<DashboardPage />} />
          <Route path="enquiries" element={<Guard any={[P.ENQUIRIES_VIEW]}><EnquiriesPage /></Guard>} />
          <Route path="enquiries/:id" element={<Guard any={[P.ENQUIRIES_VIEW]}><EnquiryDetailPage /></Guard>} />
          <Route path="catalogue" element={<Guard any={[P.PRODUCTS_MANAGE]}><ProductsAdminPage /></Guard>} />
          <Route path="customers" element={<Guard any={[P.CUSTOMERS_VIEW]}><CustomersPage /></Guard>} />
          <Route path="customers/:id" element={<Guard any={[P.CUSTOMERS_VIEW]}><CustomerDetailPage /></Guard>} />
          <Route path="jobs" element={<Guard any={[P.JOBS_VIEW_ALL, P.JOBS_VIEW_ASSIGNED]}><JobsPage /></Guard>} />
          <Route path="jobs/:id" element={<Guard any={[P.JOBS_VIEW_ALL, P.JOBS_VIEW_ASSIGNED]}><JobDetailPage /></Guard>} />
          <Route path="board" element={<Guard any={[P.JOBS_VIEW_ALL, P.JOBS_VIEW_ASSIGNED]}><BoardPage /></Guard>} />
          <Route path="tasks" element={<Guard any={[P.TASKS_MANAGE, P.TASKS_UPDATE_OWN]}><TasksPage /></Guard>} />
          <Route path="approvals" element={<Guard any={[P.ARTWORK_UPLOAD, P.ARTWORK_RECORD_APPROVAL]}><ApprovalsPage /></Guard>} />
          <Route path="photos" element={<Guard any={[P.JOBS_VIEW_ALL, P.JOBS_VIEW_ASSIGNED]}><PhotosPage /></Guard>} />
          <Route path="deliveries" element={<Guard any={[P.DELIVERY_MANAGE, P.DELIVERY_UPDATE, P.JOBS_VIEW_ALL]}><DeliveriesPage /></Guard>} />
          <Route path="payments" element={<Guard any={[P.FINANCE_VIEW]}><PaymentsPage /></Guard>} />
          <Route path="expenses" element={<Guard any={[P.EXPENSES_MANAGE]}><ExpensesPage /></Guard>} />
          <Route path="reports" element={<Guard any={[P.REPORTS_VIEW, P.REPORTS_FINANCE]}><ReportsPage /></Guard>} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="activity" element={<Guard any={[P.ACTIVITY_VIEW_ALL]}><ActivityPage /></Guard>} />
          <Route path="staff" element={<Guard any={[P.STAFF_MANAGE]}><StaffPage /></Guard>} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
