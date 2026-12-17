import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Presentation } from 'lucide-react';
import { PageHeader } from '../ui/PageHeader';
import AdminKontrolRilisTab from './AdminKontrolRilisTab';
import AdminPresentasiPembahasanTab from './AdminPresentasiPembahasanTab';
import { useAdminDashboard } from '../../context/AdminDashboardContext';

type PembahasanSubTab = 'rilis' | 'presentasi';

export const AdminPembahasanTab: React.FC<{
  defaultSubTab?: PembahasanSubTab;
}> = ({ defaultSubTab = 'rilis' }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { exams } = useAdminDashboard();

  const rawTab = searchParams.get('tab');
  const activeSubTab: PembahasanSubTab =
    rawTab === 'presentasi' || rawTab === 'rilis' ? rawTab : defaultSubTab;

  const handleChangeTab = (next: string) => {
    setSearchParams({ tab: next }, { replace: true });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pembahasan & Rilis"
        description="Atur rilis nilai serta kunci pembahasan untuk siswa dan presentasikan pembahasan soal di kelas."
        accent="rose"
        icon={<Presentation className="w-5 h-5" />}
        tabs={[
          { id: 'rilis', label: 'Atur Rilis', count: exams.length },
          { id: 'presentasi', label: 'Presentasi' },
        ]}
        activeTabId={activeSubTab}
        onTabChange={handleChangeTab}
      />

      {activeSubTab === 'rilis' && <AdminKontrolRilisTab />}
      {activeSubTab === 'presentasi' && <AdminPresentasiPembahasanTab />}
    </div>
  );
};

export default AdminPembahasanTab;
