/**
 * ATURAN VISUAL EDUASSESS CBT (Spesifikasi Tampilan Profesional):
 * - Navy tua #0F2A52: sidebar guru, bilah atas ruang ujian, panel kiri login, header dashboard siswa.
 * - Biru utama blue-700 (#1D4ED8): tombol utama, item aktif, tautan. Biru muda blue-50 (#EFF6FF): opsi terpilih & ikon kartu angka.
 * - Latar halaman slate-100 (#F1F5F9); kartu dan input bg-white dengan garis border slate-200 (#E2E8F0), tanpa bayangan (bayangan shadow-sm hanya untuk dialog).
 * - Teks utama slate-900 (#0F172A), teks kedua slate-600 (#475569).
 * - Status semantik (kontras WCAG AA >= 4,5:1, wajib didampingi ikon atau teks):
 *   emerald-700 (#047857) + teks putih = terjawab/selesai/aman;
 *   amber-500 (#F59E0B) + teks gelap (slate-950, BUKAN putih) = ragu-ragu/perhatian;
 *   red-600 (#DC2626) + teks putih = diblokir/pelanggaran/waktu hampir habis;
 *   slate-400 (#94A3B8) = belum mulai/belum dijawab.
 * - Dilarang: gradien (bg-gradient-*), ring tebal dekoratif (kecuali ring navy 2px pada nomor soal aktif), strip warna-warni, atau emoji dekoratif.
 * - Ukuran teks minimum: text-xs (12px); isi, tabel, dan form: 14px (text-sm); soal ujian: 17px (line-height 1.7); opsi jawaban: 16px; timer: 20px mono; token: 18px mono. Dilarang text-[9px], text-[10px], text-[11px].
 * - Bentuk & target sentuh: kelipatan 8px, tombol/input tinggi min 40px (44px di ruang ujian & HP), kartu rounded-xl p-5.
 */

export { AppShell, type AppNavGroup, type AppNavItem, type NavAccent } from './AppShell';
export { PageHeader, type PageTabItem, type PageHeaderAccent } from './PageHeader';
export { Card } from './Card';
export { StatCard, type StatCardTone } from './StatCard';
export { Toolbar } from './Toolbar';
export { DataTable, type DataTableColumn } from './DataTable';
export { StatusChip, type StatusChipVariant } from './StatusChip';
export { ProgressBar } from './ProgressBar';
export { Tabs, type TabOption } from './Tabs';
export { Button, type ButtonVariant, type ButtonSize } from './Button';
export { Badge, type BadgeVariant } from './Badge';
export { StatusBadge, type SemanticTone } from './StatusBadge';
export { FormField } from './FormField';
export { Modal } from './Modal';
export { ConfirmModal } from './ConfirmModal';
export { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog';
export { Stepper, type StepItem } from './Stepper';
export { ExamTimer } from './ExamTimer';
export { QuestionNumberButton } from './QuestionNumberButton';
export { EmptyState } from './EmptyState';
