import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { lazy, Suspense } from 'react';
import { Skeleton } from '@/components/ui/States';
import { RouteError } from './RouteError';
import { AppLayout } from '@/layouts/AppLayout';
import { PlatformLayout } from '@/layouts/PlatformLayout';
import { AuthGate } from '@/layouts/AuthGate';
import { RequirePermission } from '@/layouts/RequirePermission';
import { HomeRedirect } from './HomeRedirect';

// Every page is loaded when it is opened (the menu and header are there at once), so the first
// load is small; layouts wrap the pages in Suspense.
const AttendancePage = lazy(() =>
  import('@/features/checkin/AttendancePage').then((m) => ({ default: m.AttendancePage })),
);
const CheckinPage = lazy(() =>
  import('@/features/checkin/CheckinPage').then((m) => ({ default: m.CheckinPage })),
);
const ReceptionPage = lazy(() =>
  import('@/features/checkin/ReceptionPage').then((m) => ({ default: m.ReceptionPage })),
);
const KioskPage = lazy(() =>
  import('@/features/checkin/KioskPage').then((m) => ({ default: m.KioskPage })),
);
const RatingsPage = lazy(() =>
  import('@/features/ratings/RatingsPage').then((m) => ({ default: m.RatingsPage })),
);
const PtRequestsPage = lazy(() =>
  import('@/features/classes/PtRequestsPage').then((m) => ({ default: m.PtRequestsPage })),
);
const SchedulePage = lazy(() =>
  import('@/features/classes/SchedulePage').then((m) => ({ default: m.SchedulePage })),
);
const TrainersPage = lazy(() =>
  import('@/features/classes/TrainersPage').then((m) => ({ default: m.TrainersPage })),
);
const LockersPage = lazy(() =>
  import('@/features/lockers/LockersPage').then((m) => ({ default: m.LockersPage })),
);
const AlertsPage = lazy(() =>
  import('@/features/alerts/AlertsPage').then((m) => ({ default: m.AlertsPage })),
);
const AnnouncementsPage = lazy(() =>
  import('@/features/alerts/AnnouncementsPage').then((m) => ({ default: m.AnnouncementsPage })),
);
const LoyaltyPage = lazy(() =>
  import('@/features/loyalty/LoyaltyPage').then((m) => ({ default: m.LoyaltyPage })),
);
const PromosPage = lazy(() =>
  import('@/features/loyalty/PromosPage').then((m) => ({ default: m.PromosPage })),
);
const ClubPage = lazy(() =>
  import('@/features/club/ClubPage').then((m) => ({ default: m.ClubPage })),
);
const CafeMenuPage = lazy(() =>
  import('@/features/cafe/CafeMenuPage').then((m) => ({ default: m.CafeMenuPage })),
);
const CafeOrdersPage = lazy(() =>
  import('@/features/cafe/CafeOrdersPage').then((m) => ({ default: m.CafeOrdersPage })),
);
const CafeSetupPage = lazy(() =>
  import('@/features/cafe/CafeSetupPage').then((m) => ({ default: m.CafeSetupPage })),
);
const EarningsPage = lazy(() =>
  import('@/features/services/EarningsPage').then((m) => ({ default: m.EarningsPage })),
);
const ServicesPage = lazy(() =>
  import('@/features/services/ServicesPage').then((m) => ({ default: m.ServicesPage })),
);
const SchedulePlanner = lazy(() =>
  import('@/features/staff/SchedulePlanner').then((m) => ({ default: m.SchedulePlanner })),
);
const StaffPage = lazy(() =>
  import('@/features/staff/StaffPage').then((m) => ({ default: m.StaffPage })),
);
const MyShiftsPage = lazy(() =>
  import('@/features/shifts/MyShiftsPage').then((m) => ({ default: m.MyShiftsPage })),
);
const ShiftsPage = lazy(() =>
  import('@/features/shifts/ShiftsPage').then((m) => ({ default: m.ShiftsPage })),
);
const OpenGymPage = lazy(() =>
  import('@/features/clubs/OpenGymPage').then((m) => ({ default: m.OpenGymPage })),
);
const PlatformOverview = lazy(() =>
  import('@/features/platform/OverviewPage').then((m) => ({ default: m.OverviewPage })),
);
const PlatformGyms = lazy(() =>
  import('@/features/platform/GymsPage').then((m) => ({ default: m.GymsPage })),
);
const PlatformGym = lazy(() =>
  import('@/features/platform/GymPage').then((m) => ({ default: m.GymPage })),
);
const PlatformPayments = lazy(() =>
  import('@/features/platform/PaymentsPage').then((m) => ({ default: m.PaymentsPage })),
);
const PlatformSystem = lazy(() =>
  import('@/features/platform/SystemPage').then((m) => ({ default: m.SystemPage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const FinancePage = lazy(() =>
  import('@/features/purchases/FinancePage').then((m) => ({ default: m.FinancePage })),
);
const BusinessPage = lazy(() =>
  import('@/features/business/BusinessPage').then((m) => ({ default: m.BusinessPage })),
);
const NutritionPage = lazy(() =>
  import('@/features/nutrition/NutritionPage').then((m) => ({ default: m.NutritionPage })),
);
const ClientsPage = lazy(() =>
  import('@/features/workouts/ClientsPage').then((m) => ({ default: m.ClientsPage })),
);
const TemplatesPage = lazy(() =>
  import('@/features/workouts/TemplatesPage').then((m) => ({ default: m.TemplatesPage })),
);
const ExercisesPage = lazy(() =>
  import('@/features/workouts/ExercisesPage').then((m) => ({ default: m.ExercisesPage })),
);
const EquipmentPage = lazy(() =>
  import('@/features/facility/EquipmentPage').then((m) => ({ default: m.EquipmentPage })),
);
const MaintenancePage = lazy(() =>
  import('@/features/facility/MaintenancePage').then((m) => ({ default: m.MaintenancePage })),
);
const MemberDetailPage = lazy(() =>
  import('@/features/members/MemberDetailPage').then((m) => ({ default: m.MemberDetailPage })),
);
const ImportMembersPage = lazy(() =>
  import('@/features/members/ImportMembersPage').then((m) => ({ default: m.ImportMembersPage })),
);
const MembersPage = lazy(() =>
  import('@/features/members/MembersPage').then((m) => ({ default: m.MembersPage })),
);
const PaymentsPage = lazy(() =>
  import('@/features/payments/PaymentsPage').then((m) => ({ default: m.PaymentsPage })),
);
const LoansPage = lazy(() =>
  import('@/features/loans/LoansPage').then((m) => ({ default: m.LoansPage })),
);
const PlansPage = lazy(() =>
  import('@/features/plans/PlansPage').then((m) => ({ default: m.PlansPage })),
);
// Charts (recharts) and the map editor are the heaviest.
const MapEditorPage = lazy(() =>
  import('@/features/facility/MapEditorPage').then((m) => ({ default: m.MapEditorPage })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);

const router = createBrowserRouter([
  {
    element: <AuthGate />,
    errorElement: <RouteError />,
    children: [
      // Entry screen for a tablet at the door: full screen, no menu.
      {
        path: 'kiosk',
        element: (
          <RequirePermission permission="attendance.checkin">
            <Suspense fallback={<Skeleton className="h-96" />}>
              <KioskPage />
            </Suspense>
          </RequirePermission>
        ),
      },
      // Metis Fit platform: a separate screen, not inside any gym's admin.
      {
        element: <PlatformLayout />,
        children: [
          { path: 'platform', element: <PlatformOverview /> },
          { path: 'platform/gyms', element: <PlatformGyms /> },
          { path: 'platform/gyms/:id', element: <PlatformGym /> },
          { path: 'platform/payments', element: <PlatformPayments /> },
          { path: 'platform/system', element: <PlatformSystem /> },
        ],
      },
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <HomeRedirect /> },
          {
            path: 'dashboard',
            element: (
              <RequirePermission permission="reports.read">
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <DashboardPage />
                </Suspense>
              </RequirePermission>
            ),
          },
          {
            path: 'reception',
            element: (
              <RequirePermission permission="attendance.checkin">
                <ReceptionPage />
              </RequirePermission>
            ),
          },
          {
            path: 'checkin',
            element: (
              <RequirePermission permission="attendance.checkin">
                <CheckinPage />
              </RequirePermission>
            ),
          },
          {
            path: 'attendance',
            element: (
              <RequirePermission permission="attendance.read">
                <AttendancePage />
              </RequirePermission>
            ),
          },
          {
            path: 'members',
            element: (
              <RequirePermission permission="members.read">
                <MembersPage />
              </RequirePermission>
            ),
          },
          {
            path: 'members/import',
            element: (
              <RequirePermission permission="members.create">
                <ImportMembersPage />
              </RequirePermission>
            ),
          },
          {
            path: 'members/:id',
            element: (
              <RequirePermission permission="members.read">
                <MemberDetailPage />
              </RequirePermission>
            ),
          },
          {
            path: 'payments',
            element: (
              <RequirePermission permission="payments.read">
                <PaymentsPage />
              </RequirePermission>
            ),
          },
          {
            path: 'loans',
            element: (
              <RequirePermission permission="loans.manage">
                <LoansPage />
              </RequirePermission>
            ),
          },
          {
            path: 'plans',
            element: (
              <RequirePermission permission="plans.read">
                <PlansPage />
              </RequirePermission>
            ),
          },
          {
            path: 'schedule',
            element: (
              <RequirePermission permission="classes.roster">
                <SchedulePage />
              </RequirePermission>
            ),
          },
          {
            path: 'ratings',
            element: (
              <RequirePermission permission="reports.read">
                <RatingsPage />
              </RequirePermission>
            ),
          },
          {
            path: 'trainers',
            element: (
              <RequirePermission permission="classes.roster">
                <TrainersPage />
              </RequirePermission>
            ),
          },
          {
            path: 'lockers',
            element: (
              <RequirePermission permission="attendance.checkin">
                <LockersPage />
              </RequirePermission>
            ),
          },
          {
            path: 'alerts',
            element: (
              <RequirePermission permission="alerts.read">
                <AlertsPage />
              </RequirePermission>
            ),
          },
          {
            path: 'announcements',
            element: (
              <RequirePermission permission="notifications.send">
                <AnnouncementsPage />
              </RequirePermission>
            ),
          },
          {
            path: 'promos',
            element: (
              <RequirePermission permission="promos.manage">
                <PromosPage />
              </RequirePermission>
            ),
          },
          {
            path: 'loyalty',
            element: (
              <RequirePermission permission="loyalty.manage">
                <LoyaltyPage />
              </RequirePermission>
            ),
          },
          {
            path: 'club',
            element: (
              <RequirePermission permission="settings.manage">
                <ClubPage />
              </RequirePermission>
            ),
          },
          {
            path: 'cafe',
            element: (
              <RequirePermission permission="cafe.orders">
                <CafeOrdersPage />
              </RequirePermission>
            ),
          },
          {
            path: 'cafe/menu',
            element: (
              <RequirePermission permission="cafe.orders">
                <CafeMenuPage />
              </RequirePermission>
            ),
          },
          {
            path: 'cafe/setup',
            element: (
              <RequirePermission permission="cafe.manage">
                <CafeSetupPage />
              </RequirePermission>
            ),
          },
          {
            path: 'services',
            element: (
              <RequirePermission permission="services.sell">
                <ServicesPage />
              </RequirePermission>
            ),
          },
          {
            path: 'earnings',
            element: (
              <RequirePermission permission="earnings.read">
                <EarningsPage />
              </RequirePermission>
            ),
          },
          {
            path: 'my-earnings',
            element: (
              <RequirePermission permission="progress.view_clients">
                <EarningsPage mine />
              </RequirePermission>
            ),
          },
          {
            path: 'staff',
            element: (
              <RequirePermission permission="staff.manage">
                <StaffPage />
              </RequirePermission>
            ),
          },
          { path: 'open-gym', element: <OpenGymPage /> },
          {
            path: 'shifts',
            element: (
              <RequirePermission permission="shifts.view">
                <ShiftsPage />
              </RequirePermission>
            ),
          },
          {
            path: 'my-shifts',
            element: (
              <RequirePermission permission="shifts.own">
                <MyShiftsPage />
              </RequirePermission>
            ),
          },
          {
            path: 'my-schedule',
            element: (
              <RequirePermission permission="schedule.own">
                <SchedulePlanner mine />
              </RequirePermission>
            ),
          },
          {
            path: 'trainer-schedule',
            element: (
              <RequirePermission permission="classes.roster">
                <SchedulePlanner />
              </RequirePermission>
            ),
          },
          { path: 'settings', element: <SettingsPage /> },
          {
            path: 'business',
            element: (
              <RequirePermission permission="purchases.manage">
                <BusinessPage />
              </RequirePermission>
            ),
          },
          { path: 'purchases', element: <Navigate to="/business" replace /> },
          {
            path: 'finance',
            element: (
              <RequirePermission permission="finance.read">
                <FinancePage />
              </RequirePermission>
            ),
          },
          {
            path: 'nutrition',
            element: (
              <RequirePermission permission="nutrition.manage">
                <NutritionPage />
              </RequirePermission>
            ),
          },
          {
            path: 'exercises',
            element: (
              <RequirePermission permission="exercises.manage">
                <ExercisesPage />
              </RequirePermission>
            ),
          },
          {
            path: 'workout-templates',
            element: (
              <RequirePermission permission="progress.view_clients">
                <TemplatesPage />
              </RequirePermission>
            ),
          },
          {
            path: 'clients',
            element: (
              <RequirePermission permission="progress.view_clients">
                <ClientsPage />
              </RequirePermission>
            ),
          },
          {
            path: 'pt-requests',
            element: (
              <RequirePermission permission="pt.manage">
                <PtRequestsPage />
              </RequirePermission>
            ),
          },
          {
            path: 'equipment',
            element: (
              <RequirePermission permission="equipment.manage">
                <EquipmentPage />
              </RequirePermission>
            ),
          },
          {
            path: 'maintenance',
            element: (
              <RequirePermission permission="maintenance.manage">
                <MaintenancePage />
              </RequirePermission>
            ),
          },
          {
            path: 'map',
            element: (
              <RequirePermission permission="map.edit">
                <Suspense fallback={<Skeleton className="h-96" />}>
                  <MapEditorPage />
                </Suspense>
              </RequirePermission>
            ),
          },
          { path: '*', element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
