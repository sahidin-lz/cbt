import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import {
  AdminDashboardProvider,
  AdminDashboardProps,
} from '../context/AdminDashboardContext';
import { AdminLayout } from './admin/AdminLayout';

const AdminBerandaTab = lazy(() => import('./admin/AdminBerandaTab'));
const AdminBankSoalTab = lazy(() => import('./admin/AdminBankSoalTab'));
const AdminUjianTab = lazy(() => import('./admin/AdminUjianTab'));
const AdminStatusSiswaTab = lazy(() => import('./admin/AdminStatusSiswaTab'));
const AdminLiveMonitorTab = lazy(() => import('./admin/AdminLiveMonitorTab'));
const AdminNilaiTab = lazy(() => import('./admin/AdminNilaiTab'));
const AdminPembahasanTab = lazy(() => import('./admin/AdminPembahasanTab'));

const TabSuspenseFallback: React.FC = () => (
  <div className="bg-white border border-slate-200 rounded-xl p-10 flex flex-col items-center justify-center gap-3 text-slate-600">
    <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
    <div className="text-sm font-medium text-slate-700">
      Memuat halaman...
    </div>
  </div>
);

export const AdminDashboard: React.FC<AdminDashboardProps> = (props) => {
  return (
    <AdminDashboardProvider {...props}>
      <Routes>
        <Route element={<AdminLayout />}>
          {/* Canonical Routes: Beranda + 6 Menu */}
          <Route
            index
            element={
              <Suspense fallback={<TabSuspenseFallback />}>
                <AdminBerandaTab />
              </Suspense>
            }
          />
          <Route
            path="bank-soal"
            element={
              <Suspense fallback={<TabSuspenseFallback />}>
                <AdminBankSoalTab />
              </Suspense>
            }
          />
          <Route
            path="ujian"
            element={
              <Suspense fallback={<TabSuspenseFallback />}>
                <AdminUjianTab />
              </Suspense>
            }
          />
          <Route
            path="siswa"
            element={
              <Suspense fallback={<TabSuspenseFallback />}>
                <AdminStatusSiswaTab />
              </Suspense>
            }
          />
          <Route
            path="pantau"
            element={
              <Suspense fallback={<TabSuspenseFallback />}>
                <AdminLiveMonitorTab />
              </Suspense>
            }
          />
          <Route
            path="nilai"
            element={
              <Suspense fallback={<TabSuspenseFallback />}>
                <AdminNilaiTab />
              </Suspense>
            }
          />
          <Route
            path="pembahasan"
            element={
              <Suspense fallback={<TabSuspenseFallback />}>
                <AdminPembahasanTab />
              </Suspense>
            }
          />

          {/* Legacy Route Redirects (agar bookmark/link lama tetap jalan) */}
          <Route path="status-siswa" element={<Navigate to="/admin/siswa" replace />} />
          <Route path="distribusi" element={<Navigate to="/admin/siswa" replace />} />
          <Route path="live-monitor" element={<Navigate to="/admin/pantau" replace />} />
          <Route path="laporan" element={<Navigate to="/admin/nilai?tab=rekap" replace />} />
          <Route
            path="profil-kelas"
            element={<Navigate to="/admin/nilai?tab=kelas" replace />}
          />
          <Route path="anbuso" element={<Navigate to="/admin/nilai?tab=butir" replace />} />
          <Route
            path="kontrol-rilis"
            element={<Navigate to="/admin/pembahasan?tab=rilis" replace />}
          />
          <Route
            path="presentasi-pembahasan"
            element={<Navigate to="/admin/pembahasan?tab=presentasi" replace />}
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </AdminDashboardProvider>
  );
};

export default AdminDashboard;
