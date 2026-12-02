export type StudentExamStatus =
  | 'Belum Mulai'
  | 'Sedang Ujian'
  | 'Selesai'
  | 'Diblokir';

export type ExamCategory =
  | 'Penilaian Harian (PH / Kuis)'
  | 'Penilaian Tengah Semester (PTS / STS)'
  | 'Penilaian Akhir Semester (PAS / SAS)'
  | 'Asesmen Sumatif Akhir Jenjang (ASAJ)'
  | 'Ujian Susulan & Remedial'
  | 'Try Out / Simulasi Mandiri HOTS'
  | string;

export type ExamStatus = 'AKTIF' | 'DRAF' | 'SELESAI';

export type ExamPembahasanReleaseMode =
  | 'TUNGGU_UJIAN_SELESAI'
  | 'LANGSUNG_SETELAH_SUBMIT'
  | 'KUNCI_PERMANEN';

export interface StudentLiveTelemetryLog {
  timestamp: string;
  action: string;
  detail: string;
}

export interface StudentLiveTelemetry {
  exam_id?: number;
  judul_ujian?: string;
  kode_paket?: string;
  current_question_no?: number;
  answered_count?: number;
  total_questions?: number;
  remaining_seconds?: number;
  is_fullscreen?: boolean;
  is_focused?: boolean;
  devtools_open?: boolean;
  tab_violations?: number;
  inspect_attempts?: number;
  last_action?: string;
  last_active_at?: string;
  device_info?: string;
  recent_logs?: StudentLiveTelemetryLog[];
}

export interface StudentItem {
  id: number;
  nama: string;
  kelas: string;
  token_ujian: string;
  status_ujian: StudentExamStatus | string;
  kode_soal?: string; // e.g. 'PAKET-A' | 'PAKET-B' | 'KODE-01'
  variasi_paket?: string; // 'A' | 'B' | 'C' | 'D'
  nisn?: string; // Nomor Induk Siswa Nasional
  password_login?: string; // Password / Token Login Akun Siswa yang bisa diubah mandiri oleh siswa
  live_telemetry?: StudentLiveTelemetry; // Real-time web activity & anti-inspect monitoring telemetry
  created_at?: string;
  authorUid?: string;
  updatedAt?: string;
}

export interface ExamItem {
  id: number;
  judul_ujian: string;
  durasi_menit: number;
  target_tingkat: string;
  target_kelas: string;
  kategori_ujian?: ExamCategory; // Kategori momen ujian Sosiologi
  status_ujian?: ExamStatus | string; // 'AKTIF' | 'DRAF' | 'SELESAI'
  target_rombel?: string[]; // Daftar spesifik rombel kelas (misal: ['XII IPS 1', 'XII IPS 2'])
  jadwal_mulai?: string;
  jadwal_selesai?: string;
  acak_soal?: boolean; // Acak urutan nomor butir soal per siswa
  acak_opsi?: boolean; // Acak urutan opsi jawaban A-E per siswa
  kode_paket?: string; // Kode paket default (misal 'PAKET-A', 'PAKET-B', 'UTAMA')
  mode_multi_paket?: boolean; // Mode variasi paket soal per angkatan/kelas (A/B/C)
  jumlah_paket?: number; // Jumlah varian paket (2, 3, atau 4)
  token_sesi?: string; // Token Sesi Ujian dinamis yang diberikan dan diatur oleh Guru setiap akan ujian
  tampilkan_nilai?: boolean; // Apakah nilai langsung ditampilkan ke siswa di menu Hasil Ujian
  pengumuman?: string; // Pengumuman dari guru/sekolah di Beranda Siswa
  mata_pelajaran?: string; // Nama Mata Pelajaran (misal: 'Sosiologi', 'Ekonomi', 'Sejarah', 'Matematika', dll.)
  distribusi_paket_mode?:
    | 'OTOMATIS_GANJIL_GENAP'
    | 'KHUSUS_GANJIL'
    | 'KHUSUS_GENAP'
    | 'MANUAL_SISWA'
    | string; // Mode pembagian paket soal ke siswa
  target_siswa_ids?: number[]; // Daftar ID siswa spesifik jika didistribusikan ke siswa tertentu
  mode_rilis_pembahasan?: ExamPembahasanReleaseMode | string; // Mode 1: TUNGGU_UJIAN_SELESAI (Default), Mode 2: LANGSUNG_SETELAH_SUBMIT, Mode 3: KUNCI_PERMANEN
  rilis_pembahasan?: boolean; // Sakelar cepat bagi Guru untuk merilis kunci jawaban & pembahasan kapan saja
  isDeleted?: boolean; // Soft-delete flag before 30-day TTL purge
  deletedAt?: string;
  purgeAt?: string;
  created_at?: string;
  authorUid?: string;
  updatedAt?: string;
}

export interface QuestionItem {
  id: number;
  exam_id: number;
  teks_soal: string;
  tipe_soal: 'PG' | 'Kompleks' | string;
  data_opsi: {
    id_soal_csv?: string;
    wacana?: string;
    opsi: {
      A: string;
      B: string;
      C: string;
      D: string;
      E: string;
    };
    opsi_original_map?: Record<string, string>; // Maps shuffled option key back to original key
    variasi_paket?: string; // 'A' | 'B' | 'SEMUA'
    pembahasan?: string; // Penjelasan / pembahasan soal & jawaban benar
  };
  kunci_jawaban: string[];
  bobot: number;
  version?: number;
  parent_question_id?: number;
  is_archived_version?: boolean;
  archived_at?: string;
  version_label?: string;
}

export type StudentQuestionItem = Omit<QuestionItem, 'kunci_jawaban'> & {
  kunci_jawaban?: string[];
};

export interface ArchivedExamRecord {
  id: string;
  exam_id: number;
  judul_ujian: string;
  exam_data: ExamItem;
  questions_data: QuestionItem[];
  results_data: ResultItem[];
  deletedBy?: string;
  deletedAt: string;
  purgeAt: string;
  expireAt?: string;
  restoredAt?: string;
  updatedAt?: string;
}

export interface LiveSessionParticipant {
  student_id: number;
  nama: string;
  kelas: string;
  kode_paket: string;
  status_ujian: StudentExamStatus | string;
  current_question_no: number;
  answered_count: number;
  total_questions: number;
  remaining_seconds: number;
  is_fullscreen: boolean;
  is_focused: boolean;
  devtools_open: boolean;
  tab_violations: number;
  inspect_attempts: number;
  last_action: string;
  last_active_at: string;
}

export interface LiveSessionSingleton {
  exam_id: number;
  judul_ujian: string;
  updatedAt: string;
  activeCount: number;
  finishedCount: number;
  blockedCount: number;
  notStartedCount: number;
  totalViolations: number;
  participants: Record<string, LiveSessionParticipant>;
  authorUid?: string;
}

export interface AnalisisAI {
  nama_siswa: string;
  skor_akhir: number;
  kategori_nilai: string;
  analisis_kompetensi: {
    kekuatan: string[];
    kelemahan: string[];
  };
  evaluasi_hots: string;
  rekomendasi_belajar: string[];
}

export interface ResultItem {
  id: number;
  student_id: number;
  exam_id: number;
  skor_angka: number;
  jawaban_siswa: Record<string, string[]>;
  analisis_ai: AnalisisAI | null;
  pelanggaran_tab: number;
  kode_soal?: string;
  created_at?: string;
  authorUid?: string;
  updatedAt?: string;
}
