import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { PageHeader } from '../ui/PageHeader';
import AdminLaporanTab from './AdminLaporanTab';
import AdminProfilKelasTab from './AdminProfilKelasTab';
import AdminAnBusoTab from './AdminAnBusoTab';
import { useAdminDashboard } from '../../context/AdminDashboardContext';

type NilaiSubTab = 'rekap' | 'kelas' | 'butir';

export const AdminNilaiTab: React.FC<{ defaultSubTab?: NilaiSubTab }> = ({
  defaultSubTab = 'rekap',
}) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { filteredResults, uniqueClasses } = useAdminDashboard();

  const rawTab = searchParams.get('tab');
  const activeSubTab: NilaiSubTab =
    rawTab === 'kelas' || rawTab === 'profil-kelas'
      ? 'kelas'
      : rawTab === 'butir' || rawTab === 'anbuso'
        ? 'butir'
        : rawTab === 'rekap'
          ? 'rekap'
          : defaultSubTab;

  const handleChangeTab = (next: string) => {
    setSearchParams({ tab: next }, { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nilai & Laporan"
        description="Rekap nilai peserta, pencapaian KKM per kelas, dan analisis kualitas butir soal."
        accent="teal"
        icon={<BarChart3 className="w-5 h-5" />}
        tabs={[
          { id: 'rekap', label: 'Rekap Nilai', count: filteredResults.length },
          {
            id: 'kelas',
            label: 'Profil Kelas & KKM',
            count: uniqueClasses.length,
          },
          { id: 'butir', label: 'Analisis Butir Soal' },
        ]}
        activeTabId={activeSubTab}
        onTabChange={handleChangeTab}
      />

      {activeSubTab === 'rekap' && <AdminLaporanTab />}
      {activeSubTab === 'kelas' && <AdminProfilKelasTab />}
      {activeSubTab === 'butir' && <AdminAnBusoTab />}
    </div>
  );
};

export default AdminNilaiTab;
