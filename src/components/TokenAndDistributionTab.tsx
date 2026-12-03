import React, { useState, useMemo } from 'react';
import {
  KeyRound,
  RefreshCw,
  Copy,
  Check,
  Layers,
  Shuffle,
  Users,
  BookOpen,
  Play,
  Lock,
  Unlock,
  Save,
  CheckCircle2,
  Filter,
  Download,
  ChevronDown,
  ChevronUp,
  Minimize2,
  Maximize2,
} from 'lucide-react';
import { ExamItem, QuestionItem, StudentItem, ResultItem } from '../types/cbt';
import {
  DAFTAR_MATA_PELAJARAN_SMA,
  extractTingkatFromKelas,
  generateExamToken,
  getEffectiveExamSessionToken,
  getEffectiveMataPelajaran,
  getEffectivePembahasanReleaseMode,
  canStudentAccessExamPembahasan,
  getStudentAbsenInfoInClass,
  getStudentLoginClasses,
  resolveStudentExamPackagesBySubject,
  rotateStudentPackagesForRetake,
} from '../utils/cbtLogic';
import {
  downloadStudentTokenCardsPdf,
  resolveStudentPrecisionRecord,
} from '../utils/cbtPdfGenerator';
import {
  saveExamCbt,
  toggleExamStatusCbt,
  updateExamPembahasanReleaseCbt,
  updateExamSessionTokenCbt,
  batchUpdateExamSessionTokensCbt,
  batchAssignPackageVariantsCbt,
} from '../lib/cbtFirestoreService';

interface TokenAndDistributionTabProps {
  exams: ExamItem[];
  questions: QuestionItem[];
  students: StudentItem[];
  results?: ResultItem[];
  onRefreshData: () => Promise<void>;
}

export const TokenAndDistributionTab: React.FC<TokenAndDistributionTabProps> = ({
  exams,
  questions,
  students,
  results = [],
  onRefreshData,
}) => {
  // Filter states for Token Ujian section
  const [filterMapel, setFilterMapel] = useState<string>('SEMUA');
  const [filterTingkat, setFilterTingkat] = useState<string>('SEMUA');
  const [customTokenInputs, setCustomTokenInputs] = useState<Record<number, string>>({});
  const [updatingTokenExamId, setUpdatingTokenExamId] = useState<number | null>(null);
  const [isBatchRandomizingTokens, setIsBatchRandomizingTokens] = useState(false);
  const [copiedExamId, setCopiedExamId] = useState<number | null>(null);
  const [tokenFeedback, setTokenFeedback] = useState<string | null>(null);

  // Sub-panel states for TokenAndDistributionTab — Dedicated "Distribusi Khusus Paket Pilihan Saya" open by default!
  const [isExclusivePrepMinimized, setIsExclusivePrepMinimized] = useState(false);
  const [isTokenSectionMinimized, setIsTokenSectionMinimized] = useState(false);
  const [isDistFormMinimized, setIsDistFormMinimized] = useState(true);
  const [isPreviewTableMinimized, setIsPreviewTableMinimized] = useState(false);

  // State for Dedicated "Distribusi Hanya Paket Ujian Pilihan Saya" Menu
  const [prepMode, setPrepMode] = useState<'single_only' | 'checked_only'>('single_only');
  const [prepSingleExamId, setPrepSingleExamId] = useState<number>(() =>
    exams.length > 0 ? exams[0].id : 0
  );
  const [prepTargetKelas, setPrepTargetKelas] = useState<string>('SESUAI_PAKET');
  const [prepDeactivateOtherPackages, setPrepDeactivateOtherPackages] = useState<boolean>(true);
  const [prepCheckedExamIds, setPrepCheckedExamIds] = useState<number[]>(() =>
    exams.length > 0 ? [exams[0].id] : []
  );
  const [isApplyingPrepDist, setIsApplyingPrepDist] = useState<boolean>(false);

  // Distribution Editor State for selected Exam Package
  const [selectedDistExamId, setSelectedDistExamId] = useState<number>(() =>
    exams.length > 0 ? exams[0].id : 0
  );
  const selectedDistExam = useMemo(
    () => exams.find((e) => Number(e.id) === Number(selectedDistExamId)) || exams[0] || null,
    [exams, selectedDistExamId]
  );

  const [distMapel, setDistMapel] = useState<string>(
    () => getEffectiveMataPelajaran(exams[0])
  );
  const [customMapelInput, setCustomMapelInput] = useState<string>('');
  const [distKodePaket, setDistKodePaket] = useState<string>(
    () => exams[0]?.kode_paket || 'PAKET-A'
  );
  const [distMode, setDistMode] = useState<string>(
    () => exams[0]?.distribusi_paket_mode || 'TUNGGAL_PAKET_INI'
  );
  const [distTargetTingkat, setDistTargetTingkat] = useState<string>(
    () => exams[0]?.target_tingkat || '10'
  );
  const [distTargetRombel, setDistTargetRombel] = useState<string[]>(
    () => exams[0]?.target_rombel || []
  );
  const [distTargetSiswaIds, setDistTargetSiswaIds] = useState<number[]>(
    () => exams[0]?.target_siswa_ids || []
  );
  const [distFilterClassForManual, setDistFilterClassForManual] = useState<string>('SEMUA');
  const [isSavingDist, setIsSavingDist] = useState(false);
  const [distFeedback, setDistFeedback] = useState<string | null>(null);

  // Live Preview Class, Subject & Exam Package State
  const classOptions = useMemo(() => getStudentLoginClasses(students), [students]);
  const [previewKelas, setPreviewKelas] = useState<string>(() =>
    classOptions.length > 0 ? classOptions[0].kelas : ''
  );
  const [previewMapel, setPreviewMapel] = useState<string>('SEMUA');
  const [previewExamId, setPreviewExamId] = useState<string>('SEMUA');
  const [isSyncingClassPackages, setIsSyncingClassPackages] = useState(false);

  const prepChosenSingleExam = useMemo(
    () =>
      exams.find((e) => Number(e.id) === Number(prepSingleExamId)) ||
      exams[0] ||
      null,
    [exams, prepSingleExamId]
  );

  // Students matched for the single chosen exam in the Dedicated Preparation Panel
  const prepTargetStudentsForSingleExam = useMemo(() => {
    if (!prepChosenSingleExam) return [];
    return students.filter((st) => {
      if (prepTargetKelas !== 'SESUAI_PAKET' && prepTargetKelas !== 'SEMUA_KELAS') {
        return st.kelas.trim().toLowerCase() === prepTargetKelas.trim().toLowerCase();
      }
      if (prepTargetKelas === 'SEMUA_KELAS') {
        return true;
      }
      const exTingkat = (prepChosenSingleExam.target_tingkat || 'SEMUA').trim();
      if (exTingkat !== 'SEMUA') {
        return extractTingkatFromKelas(st.kelas) === exTingkat;
      }
      return true;
    });
  }, [students, prepChosenSingleExam, prepTargetKelas]);

  // 1-Click Handler: Lock & Distribute ONLY ONE specific Exam Package (no randomization to other packages!)
  const handleDistributeOnlySingleChosenExam = async (
    targetExamOverride?: ExamItem
  ) => {
    const chosen = targetExamOverride || prepChosenSingleExam;
    if (!chosen) return;
    setIsApplyingPrepDist(true);
    setDistFeedback(null);
    setTokenFeedback(null);
    try {
      const chosenMapel = getEffectiveMataPelajaran(chosen);
      const chosenKode = (chosen.kode_paket || 'PAKET-A').trim().toUpperCase();
      const chosenLetter =
        chosenKode.replace(/^PAKET[-_\s]*/i, '').replace(/[^A-Z0-9]/gi, '') ||
        'A';

      const nextTargetRombel =
        !targetExamOverride &&
        prepTargetKelas !== 'SESUAI_PAKET' &&
        prepTargetKelas !== 'SEMUA_KELAS'
          ? [prepTargetKelas]
          : Array.isArray(chosen.target_rombel)
            ? chosen.target_rombel
            : [];

      const nextTargetTingkat =
        !targetExamOverride && prepTargetKelas === 'SEMUA_KELAS'
          ? 'SEMUA'
          : !targetExamOverride &&
              prepTargetKelas !== 'SESUAI_PAKET' &&
              prepTargetKelas !== 'SEMUA_KELAS'
            ? extractTingkatFromKelas(prepTargetKelas) || chosen.target_tingkat || '10'
            : chosen.target_tingkat || '10';

      // 1. Set the chosen exam to AKTIF with TUNGGAL_PAKET_INI and mode_multi_paket: false
      await saveExamCbt(
        {
          judul_ujian: chosen.judul_ujian,
          durasi_menit: chosen.durasi_menit,
          target_tingkat: nextTargetTingkat,
          target_kelas:
            nextTargetRombel.length === 1 ? nextTargetRombel[0] : 'SEMUA',
          kategori_ujian: chosen.kategori_ujian,
          status_ujian: 'AKTIF',
          target_rombel: nextTargetRombel,
          acak_soal: chosen.acak_soal,
          acak_opsi: chosen.acak_opsi,
          kode_paket: chosenKode,
          mode_multi_paket: false,
          jumlah_paket: 1,
          token_sesi: chosen.token_sesi || getEffectiveExamSessionToken(chosen),
          tampilkan_nilai: chosen.tampilkan_nilai !== false,
          pengumuman: chosen.pengumuman || '',
          mata_pelajaran: chosenMapel,
          distribusi_paket_mode: 'TUNGGAL_PAKET_INI',
          target_siswa_ids: [],
          mode_rilis_pembahasan:
            chosen.mode_rilis_pembahasan || 'TUNGGU_UJIAN_SELESAI',
          rilis_pembahasan: Boolean(chosen.rilis_pembahasan),
        },
        chosen.id
      );

      // 2. Automatically set other packages on the same Mapel & Tingkat to DRAF so they are NEVER mixed/randomized
      let deactivatedCount = 0;
      if (prepDeactivateOtherPackages || targetExamOverride) {
        const siblingExams = exams.filter((other) => {
          if (Number(other.id) === Number(chosen.id)) return false;
          const sameMapel =
            getEffectiveMataPelajaran(other).toUpperCase() ===
            chosenMapel.toUpperCase();
          const sameTingkat =
            nextTargetTingkat === 'SEMUA' ||
            other.target_tingkat === 'SEMUA' ||
            other.target_tingkat === nextTargetTingkat;
          return sameMapel && sameTingkat;
        });

        for (const sib of siblingExams) {
          await saveExamCbt(
            {
              judul_ujian: sib.judul_ujian,
              durasi_menit: sib.durasi_menit,
              target_tingkat: sib.target_tingkat,
              target_kelas: sib.target_kelas || 'SEMUA',
              kategori_ujian: sib.kategori_ujian,
              status_ujian: 'DRAF',
              target_rombel: sib.target_rombel || [],
              acak_soal: sib.acak_soal,
              acak_opsi: sib.acak_opsi,
              kode_paket: sib.kode_paket || 'PAKET-B',
              mode_multi_paket: false,
              jumlah_paket: 1,
              token_sesi: sib.token_sesi || getEffectiveExamSessionToken(sib),
              tampilkan_nilai: sib.tampilkan_nilai !== false,
              pengumuman: sib.pengumuman || '',
              mata_pelajaran: getEffectiveMataPelajaran(sib),
              distribusi_paket_mode: 'OTOMATIS_GANJIL_GENAP',
              target_siswa_ids: [],
              mode_rilis_pembahasan:
                sib.mode_rilis_pembahasan || 'TUNGGU_UJIAN_SELESAI',
              rilis_pembahasan: Boolean(sib.rilis_pembahasan),
            },
            sib.id
          );
          deactivatedCount++;
        }
      }

      // 3. Assign 100% of target students in Firestore to ONLY this chosen package code
      const studentsToAssign = students.filter((st) => {
        if (nextTargetRombel.length > 0) {
          return nextTargetRombel.some(
            (r) => r.trim().toLowerCase() === st.kelas.trim().toLowerCase()
          );
        }
        if (nextTargetTingkat !== 'SEMUA') {
          return extractTingkatFromKelas(st.kelas) === nextTargetTingkat;
        }
        return true;
      });

      if (studentsToAssign.length > 0) {
        const updatedStudents = studentsToAssign.map((st) => ({
          ...st,
          kode_soal: chosenKode,
          variasi_paket: chosenLetter,
        }));
        await batchAssignPackageVariantsCbt(updatedStudents);
      }

      await onRefreshData();
      setPreviewMapel(chosenMapel);
      setPreviewExamId(String(chosen.id));
      if (nextTargetRombel.length === 1) {
        setPreviewKelas(nextTargetRombel[0]);
      } else {
        setPreviewKelas('SEMUA');
      }
      setIsPreviewTableMinimized(false);

      const msg = `BERHASIL DIKUNCI KE 1 PAKET SAJA: 100% Siswa Target (${studentsToAssign.length} Siswa) kini HANYA menerima paket "${chosen.judul_ujian}" [${chosenKode} · Token: ${getEffectiveExamSessionToken(chosen)}] tanpa diacak ke paket lain${
        deactivatedCount > 0
          ? ` (${deactivatedCount} paket lain otomatis dikunci ke DRAF agar tidak ikut teracak).`
          : '.'
      }`;
      setDistFeedback(msg);
      setTokenFeedback(msg);
    } catch (err: any) {
      setDistFeedback(
        err?.message || 'Gagal mengunci distribusi paket ujian tunggal.'
      );
    } finally {
      setIsApplyingPrepDist(false);
    }
  };

  // 1-Click Handler: Distribute ONLY the Checked Exam Packages (unchecked packages are locked to DRAF & excluded!)
  const handleDistributeOnlyCheckedExams = async () => {
    if (prepCheckedExamIds.length === 0) {
      setDistFeedback('Pilih / centang minimal 1 paket ujian yang ingin didistribusikan.');
      return;
    }
    if (prepCheckedExamIds.length === 1) {
      const single = exams.find((e) => Number(e.id) === Number(prepCheckedExamIds[0]));
      if (single) {
        await handleDistributeOnlySingleChosenExam(single);
        return;
      }
    }

    setIsApplyingPrepDist(true);
    setDistFeedback(null);
    setTokenFeedback(null);
    try {
      const checkedSet = new Set(prepCheckedExamIds.map((id) => Number(id)));
      const checkedExams = exams
        .filter((e) => checkedSet.has(Number(e.id)))
        .sort((a, b) => Number(a.id) - Number(b.id));

      // 1. Activate ONLY checked exams (with distinct package codes if needed) and set unchecked exams of same subjects to DRAF
      const touchedMapels = new Set(
        checkedExams.map((e) => getEffectiveMataPelajaran(e).toUpperCase())
      );

      for (let i = 0; i < checkedExams.length; i++) {
        const ex = checkedExams[i];
        const fallbackCode = `PAKET-${String.fromCharCode(65 + (i % 26))}`;
        const code = (ex.kode_paket || fallbackCode).trim().toUpperCase();
        await saveExamCbt(
          {
            judul_ujian: ex.judul_ujian,
            durasi_menit: ex.durasi_menit,
            target_tingkat: ex.target_tingkat,
            target_kelas: ex.target_kelas || 'SEMUA',
            kategori_ujian: ex.kategori_ujian,
            status_ujian: 'AKTIF',
            target_rombel: ex.target_rombel || [],
            acak_soal: ex.acak_soal,
            acak_opsi: ex.acak_opsi,
            kode_paket: code,
            mode_multi_paket: false,
            jumlah_paket: 1,
            token_sesi: ex.token_sesi || getEffectiveExamSessionToken(ex),
            tampilkan_nilai: ex.tampilkan_nilai !== false,
            pengumuman: ex.pengumuman || '',
            mata_pelajaran: getEffectiveMataPelajaran(ex),
            distribusi_paket_mode: 'OTOMATIS_GANJIL_GENAP',
            target_siswa_ids: [],
            mode_rilis_pembahasan:
              ex.mode_rilis_pembahasan || 'TUNGGU_UJIAN_SELESAI',
            rilis_pembahasan: Boolean(ex.rilis_pembahasan),
          },
          ex.id
        );
      }

      let draftedOthers = 0;
      for (const ex of exams) {
        if (checkedSet.has(Number(ex.id))) continue;
        if (!touchedMapels.has(getEffectiveMataPelajaran(ex).toUpperCase())) continue;
        await saveExamCbt(
          {
            judul_ujian: ex.judul_ujian,
            durasi_menit: ex.durasi_menit,
            target_tingkat: ex.target_tingkat,
            target_kelas: ex.target_kelas || 'SEMUA',
            kategori_ujian: ex.kategori_ujian,
            status_ujian: 'DRAF',
            target_rombel: ex.target_rombel || [],
            acak_soal: ex.acak_soal,
            acak_opsi: ex.acak_opsi,
            kode_paket: ex.kode_paket || 'PAKET-Z',
            mode_multi_paket: false,
            jumlah_paket: 1,
            token_sesi: ex.token_sesi || getEffectiveExamSessionToken(ex),
            tampilkan_nilai: ex.tampilkan_nilai !== false,
            pengumuman: ex.pengumuman || '',
            mata_pelajaran: getEffectiveMataPelajaran(ex),
            distribusi_paket_mode: 'OTOMATIS_GANJIL_GENAP',
            target_siswa_ids: [],
            mode_rilis_pembahasan:
              ex.mode_rilis_pembahasan || 'TUNGGU_UJIAN_SELESAI',
            rilis_pembahasan: Boolean(ex.rilis_pembahasan),
          },
          ex.id
        );
        draftedOthers++;
      }

      // 2. Assign students ONLY across the checked exam packages
      const updatedStudents = students.map((st) => {
        const abs = getStudentAbsenInfoInClass(st, students);
        const matchingChecked = checkedExams.filter((ex) => {
          if (
            Array.isArray(ex.target_rombel) &&
            ex.target_rombel.length > 0 &&
            !ex.target_rombel.some(
              (r) => r.trim().toLowerCase() === st.kelas.trim().toLowerCase()
            )
          ) {
            return false;
          }
          if (ex.target_tingkat && ex.target_tingkat !== 'SEMUA') {
            return extractTingkatFromKelas(st.kelas) === ex.target_tingkat;
          }
          return true;
        });
        const pool = matchingChecked.length > 0 ? matchingChecked : checkedExams;
        const picked = pool[abs.rankIndex % pool.length];
        const code = (picked.kode_paket || 'PAKET-A').trim().toUpperCase();
        const letter =
          code.replace(/^PAKET[-_\s]*/i, '').replace(/[^A-Z0-9]/gi, '') || 'A';
        return {
          ...st,
          kode_soal: code,
          variasi_paket: letter,
        };
      });

      if (updatedStudents.length > 0) {
        await batchAssignPackageVariantsCbt(updatedStudents);
      }

      await onRefreshData();
      setPreviewExamId('SEMUA');
      setIsPreviewTableMinimized(false);
      const msg = `BERHASIL: Distribusi kini dikunci HANYA pada ${checkedExams.length} paket pilihan Anda (${checkedExams.map((e) => e.judul_ujian).join(' & ')}). ${draftedOthers} paket lainnya otomatis dinonaktifkan (DRAF) sehingga tidak ikut teracak!`;
      setDistFeedback(msg);
      setTokenFeedback(msg);
    } catch (err: any) {
      setDistFeedback(err?.message || 'Gagal menerapkan distribusi paket terpilih.');
    } finally {
      setIsApplyingPrepDist(false);
    }
  };

  // Sync editor fields when teacher picks a different exam in the distribution editor
  const handleSelectDistExam = (examId: number) => {
    setSelectedDistExamId(examId);
    const found = exams.find((e) => Number(e.id) === Number(examId));
    if (found) {
      const mapel = getEffectiveMataPelajaran(found);
      if (DAFTAR_MATA_PELAJARAN_SMA.includes(mapel as any)) {
        setDistMapel(mapel);
        setCustomMapelInput('');
      } else {
        setDistMapel('LAINNYA');
        setCustomMapelInput(mapel);
      }
      setDistKodePaket(found.kode_paket || 'PAKET-A');
      setDistMode(found.distribusi_paket_mode || 'TUNGGAL_PAKET_INI');
      setDistTargetTingkat(found.target_tingkat || '10');
      setDistTargetRombel(Array.isArray(found.target_rombel) ? found.target_rombel : []);
      setDistTargetSiswaIds(Array.isArray(found.target_siswa_ids) ? found.target_siswa_ids : []);
      setDistFeedback(null);
    }
  };

  // All distinct subjects present across exams
  const availableSubjects = useMemo(() => {
    const set = new Set<string>(['Sosiologi']);
    exams.forEach((ex) => {
      set.add(getEffectiveMataPelajaran(ex));
    });
    return Array.from(set);
  }, [exams]);

  const filteredTokenExams = useMemo(() => {
    return exams.filter((ex) => {
      const mapel = getEffectiveMataPelajaran(ex);
      if (filterMapel !== 'SEMUA' && mapel.toUpperCase() !== filterMapel.toUpperCase()) {
        return false;
      }
      if (filterTingkat !== 'SEMUA' && ex.target_tingkat !== filterTingkat) {
        return false;
      }
      return true;
    });
  }, [exams, filterMapel, filterTingkat]);

  const handleRandomizeSingleToken = async (exam: ExamItem) => {
    setUpdatingTokenExamId(exam.id);
    setTokenFeedback(null);
    try {
      const newToken = generateExamToken();
      await updateExamSessionTokenCbt(exam, newToken);
      setCustomTokenInputs((prev) => ({ ...prev, [exam.id]: newToken }));
      await onRefreshData();
      setTokenFeedback(
        `Token Sesi Ujian untuk "${exam.judul_ujian}" (${getEffectiveMataPelajaran(exam)}) berhasil diperbarui menjadi: ${newToken}`
      );
    } finally {
      setUpdatingTokenExamId(null);
    }
  };

  const handleSaveCustomToken = async (exam: ExamItem) => {
    const raw = (customTokenInputs[exam.id] ?? exam.token_sesi ?? '').trim().toUpperCase();
    if (raw.length < 4) {
      setTokenFeedback('Token Sesi Ujian minimal terdiri dari 4 karakter (contoh: SOS10A).');
      return;
    }
    setUpdatingTokenExamId(exam.id);
    setTokenFeedback(null);
    try {
      await updateExamSessionTokenCbt(exam, raw);
      setCustomTokenInputs((prev) => ({ ...prev, [exam.id]: '' }));
      await onRefreshData();
      setTokenFeedback(
        `Token Sesi Ujian untuk "${exam.judul_ujian}" berhasil disimpan menjadi: ${raw}`
      );
    } finally {
      setUpdatingTokenExamId(null);
    }
  };

  const handleBatchRandomizeAllActiveTokens = async () => {
    const targets = filteredTokenExams.length > 0 ? filteredTokenExams : exams;
    if (targets.length === 0) return;
    setIsBatchRandomizingTokens(true);
    setTokenFeedback(null);
    try {
      await batchUpdateExamSessionTokensCbt(
        targets.map((ex) => ({ exam: ex }))
      );
      setCustomTokenInputs({});
      await onRefreshData();
      setTokenFeedback(
        `Berhasil mengacak ulang Token Sesi Ujian untuk ${targets.length} paket ujian sekaligus dan langsung tersinkronisasi.`
      );
    } finally {
      setIsBatchRandomizingTokens(false);
    }
  };

  const handleCopyToken = (examId: number, tokenStr: string) => {
    try {
      navigator.clipboard.writeText(tokenStr);
      setCopiedExamId(examId);
      setTimeout(() => setCopiedExamId(null), 2000);
    } catch {}
  };

  const handleSaveDistributionSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDistExam) return;
    setIsSavingDist(true);
    setDistFeedback(null);
    try {
      const finalMapel =
        distMapel === 'LAINNYA'
          ? customMapelInput.trim() || 'Mata Pelajaran Umum'
          : distMapel.trim() || 'Sosiologi';

      const cleanCode = distKodePaket.trim().toUpperCase() || 'PAKET-A';
      const isSingleForced = distMode === 'TUNGGAL_PAKET_INI';

      await saveExamCbt(
        {
          judul_ujian: selectedDistExam.judul_ujian,
          durasi_menit: selectedDistExam.durasi_menit,
          target_tingkat: distTargetTingkat,
          target_kelas:
            distTargetRombel.length === 1 ? distTargetRombel[0] : 'SEMUA',
          kategori_ujian: selectedDistExam.kategori_ujian,
          status_ujian: isSingleForced
            ? 'AKTIF'
            : selectedDistExam.status_ujian || 'AKTIF',
          target_rombel: distTargetRombel,
          acak_soal: selectedDistExam.acak_soal,
          acak_opsi: selectedDistExam.acak_opsi,
          kode_paket: cleanCode,
          mode_multi_paket: isSingleForced
            ? false
            : distMode === 'OTOMATIS_GANJIL_GENAP'
              ? true
              : Boolean(selectedDistExam.mode_multi_paket),
          jumlah_paket: isSingleForced ? 1 : selectedDistExam.jumlah_paket || 2,
          token_sesi:
            selectedDistExam.token_sesi ||
            getEffectiveExamSessionToken(selectedDistExam),
          tampilkan_nilai: selectedDistExam.tampilkan_nilai !== false,
          pengumuman: selectedDistExam.pengumuman || '',
          mata_pelajaran: finalMapel,
          distribusi_paket_mode: distMode,
          target_siswa_ids:
            distMode === 'MANUAL_SISWA' ? distTargetSiswaIds : [],
        },
        selectedDistExam.id
      );

      // If teacher chose TUNGGAL_PAKET_INI, also lock sibling exams to DRAF and assign all eligible students to this single package
      if (isSingleForced) {
        const siblingExams = exams.filter((other) => {
          if (Number(other.id) === Number(selectedDistExam.id)) return false;
          const sameMapel =
            getEffectiveMataPelajaran(other).toUpperCase() ===
            finalMapel.toUpperCase();
          const sameTingkat =
            distTargetTingkat === 'SEMUA' ||
            other.target_tingkat === 'SEMUA' ||
            other.target_tingkat === distTargetTingkat;
          return sameMapel && sameTingkat;
        });
        for (const sib of siblingExams) {
          await toggleExamStatusCbt(sib, 'DRAF');
        }
        const letter =
          cleanCode.replace(/^PAKET[-_\s]*/i, '').replace(/[^A-Z0-9]/gi, '') ||
          'A';
        const targetPool = eligibleStudentsForDistExam.map((st) => ({
          ...st,
          kode_soal: cleanCode,
          variasi_paket: letter,
        }));
        if (targetPool.length > 0) {
          await batchAssignPackageVariantsCbt(targetPool);
        }
      }

      await onRefreshData();
      setDistFeedback(
        isSingleForced
          ? `BERHASIL: Paket "${selectedDistExam.judul_ujian}" [${cleanCode}] dikunci sebagai Paket Tunggal (Hanya Paket Ini Saja) untuk ${eligibleStudentsForDistExam.length} siswa tanpa diacak ke paket lain!`
          : `Pengaturan distribusi paket "${selectedDistExam.judul_ujian}" (Mapel: ${finalMapel}, Kode: ${cleanCode}, Mode: ${distMode}) berhasil disimpan!`
      );
    } catch (err: any) {
      setDistFeedback(err?.message || 'Gagal menyimpan distribusi paket ujian.');
    } finally {
      setIsSavingDist(false);
    }
  };

  // Eligible students for the selected exam's grade/rombel (used in MANUAL_SISWA picker)
  const eligibleStudentsForDistExam = useMemo(() => {
    return students
      .filter((st) => {
        if (
          distFilterClassForManual !== 'SEMUA' &&
          st.kelas.trim().toUpperCase() !== distFilterClassForManual.toUpperCase()
        ) {
          return false;
        }
        if (distTargetRombel.length > 0) {
          return distTargetRombel.some(
            (r) => r.trim().toUpperCase() === st.kelas.trim().toUpperCase()
          );
        }
        if (distTargetTingkat !== 'SEMUA') {
          return extractTingkatFromKelas(st.kelas) === distTargetTingkat;
        }
        return true;
      })
      .sort((a, b) => {
        const c = a.kelas.localeCompare(b.kelas, undefined, { numeric: true });
        if (c !== 0) return c;
        return a.nama.localeCompare(b.nama, 'id');
      });
  }, [students, distTargetTingkat, distTargetRombel, distFilterClassForManual]);

  const handleSelectParityStudents = (parity: 'GANJIL' | 'GENAP' | 'SEMUA' | 'RESET') => {
    if (parity === 'RESET') {
      setDistTargetSiswaIds([]);
      return;
    }
    if (parity === 'SEMUA') {
      setDistTargetSiswaIds(eligibleStudentsForDistExam.map((s) => Number(s.id)));
      return;
    }
    const matchedIds: number[] = [];
    for (const st of eligibleStudentsForDistExam) {
      const info = getStudentAbsenInfoInClass(st, students);
      if (parity === 'GANJIL' && info.isGanjil) matchedIds.push(Number(st.id));
      if (parity === 'GENAP' && !info.isGanjil) matchedIds.push(Number(st.id));
    }
    setDistTargetSiswaIds(matchedIds);
  };

  // Filtered exams for Bagian 3 preview based on previewMapel & previewExamId
  const previewFilteredExams = useMemo(() => {
    const byMapel =
      previewMapel === 'SEMUA'
        ? exams
        : exams.filter(
            (ex) =>
              getEffectiveMataPelajaran(ex).toUpperCase() ===
              previewMapel.toUpperCase()
          );
    if (previewExamId === 'SEMUA') return byMapel.length > 0 ? byMapel : exams;
    const byId = byMapel.filter((ex) => String(ex.id) === previewExamId);
    return byId.length > 0 ? byId : byMapel.length > 0 ? byMapel : exams;
  }, [exams, previewMapel, previewExamId]);

  // Students in the selected preview class with their resolved packages per subject
  const previewClassStudents = useMemo(() => {
    const activeKls = previewKelas || (classOptions[0]?.kelas ?? '');
    if (!activeKls) return [];
    const list =
      activeKls === 'SEMUA'
        ? [...students].sort((a, b) => {
            const c = a.kelas.localeCompare(b.kelas, 'id', { numeric: true });
            if (c !== 0) return c;
            return a.nama.localeCompare(b.nama, 'id');
          })
        : students
            .filter((s) => s.kelas.trim().toLowerCase() === activeKls.trim().toLowerCase())
            .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));

    return list.map((st) => {
      const absInfo = getStudentAbsenInfoInClass(st, students);
      const subjectAllocations = resolveStudentExamPackagesBySubject({
        student: st,
        allStudents: students,
        exams: previewFilteredExams,
        questions,
        requireActive: true,
      });
      const precisionRec = resolveStudentPrecisionRecord({
        student: st,
        allStudents: students,
        exams: previewFilteredExams,
        questions,
        results,
        preferredExamId:
          previewExamId !== 'SEMUA' ? Number(previewExamId) : undefined,
      });
      return {
        student: st,
        noAbsen: absInfo.noAbsen,
        isGanjil: absInfo.isGanjil,
        ganjilGenapLabel: absInfo.ganjilGenapLabel,
        subjectAllocations,
        precisionRec,
      };
    });
  }, [previewKelas, classOptions, students, previewFilteredExams, previewExamId, questions, results]);

  const handleSyncPreviewClassToStudentDatabase = async () => {
    if (previewClassStudents.length === 0) return;
    setIsSyncingClassPackages(true);
    setDistFeedback(null);
    try {
      const updatedList: StudentItem[] = previewClassStudents.map((row) => {
        const primaryAlloc = row.subjectAllocations[0];
        const code =
          primaryAlloc?.assignedPackageCode ||
          row.precisionRec.kodePaket ||
          'PAKET-A';
        const letter =
          primaryAlloc?.variantLetter ||
          code.replace(/^PAKET[-_\s]*/i, '').replace(/[^A-Z0-9]/gi, '') ||
          'A';
        return {
          ...row.student,
          kode_soal: code,
          variasi_paket: letter,
        };
      });
      await batchAssignPackageVariantsCbt(updatedList);
      await onRefreshData();
      setDistFeedback(
        `Berhasil menyinkronkan distribusi Paket Soal ke database ${updatedList.length} siswa di kelas ${previewKelas || classOptions[0]?.kelas}!`
      );
    } finally {
      setIsSyncingClassPackages(false);
    }
  };

  const handleRotateRetakePackagesForPreviewClass = async (
    mode: 'swap_cross' | 'random_distinct'
  ) => {
    if (previewClassStudents.length === 0) return;
    setIsSyncingClassPackages(true);
    setDistFeedback(null);
    try {
      const targetClassVal =
        previewKelas === 'SEMUA'
          ? undefined
          : previewKelas || classOptions[0]?.kelas;
      const targetSubjectVal =
        previewMapel === 'SEMUA' ? undefined : previewMapel;

      const rotationResult = rotateStudentPackagesForRetake({
        students,
        exams: previewFilteredExams.length > 0 ? previewFilteredExams : exams,
        questions,
        results,
        targetClass: targetClassVal,
        targetSubject: targetSubjectVal,
        mode,
      });

      if (rotationResult.updatedStudents.length === 0) {
        setDistFeedback('Tidak ada siswa pada filter kelas ini untuk diacak paket ujian ulangnya.');
        return;
      }

      await batchAssignPackageVariantsCbt(rotationResult.updatedStudents);
      await onRefreshData();
      const sampleLogs = rotationResult.rotationSummary
        .slice(0, 4)
        .map((s) => `${s.nama} (${s.previousPackage} → ${s.newPackage})`)
        .join(', ');
      setDistFeedback(
        `Ujian Ulang — Berhasil ${
          mode === 'swap_cross'
            ? 'Menukar Silang Paket (A ↔ B)'
            : 'Mengacak Paket Berbeda (100% Beda dari Ujian Awal)'
        } untuk ${rotationResult.updatedStudents.length} siswa di ${
          targetClassVal ? `Kelas ${targetClassVal}` : 'Semua Kelas'
        }! Contoh: ${sampleLogs}${
          rotationResult.rotationSummary.length > 4 ? ', dst.' : '.'
        }`
      );
    } finally {
      setIsSyncingClassPackages(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* SUB-TAB NAVIGASI MENU DISTRIBUSI PAKET & TOKEN */}
      <div className="bg-white border border-indigo-200/80 rounded-2xl px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-extrabold text-indigo-950 mr-1">
            Pilih Sub-Menu Distribusi &amp; Token:
          </span>
          <button
            type="button"
            onClick={() => {
              setIsExclusivePrepMinimized(false);
            }}
            className={`px-3 py-1.5 rounded-xl font-extrabold border transition-all cursor-pointer ${
              !isExclusivePrepMinimized
                ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white border-amber-500 shadow-2xs'
                : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
            }`}
          >
            1. Distribusi HANYA Paket Pilihan Saya (Persiapan Ujian)
          </button>
          <button
            type="button"
            onClick={() => {
              setIsTokenSectionMinimized(false);
              setIsDistFormMinimized(true);
            }}
            className={`px-3 py-1.5 rounded-xl font-extrabold border transition-all cursor-pointer ${
              !isTokenSectionMinimized
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            2. Token Sesi Ujian ({filteredTokenExams.length} Paket)
          </button>
          <button
            type="button"
            onClick={() => {
              setIsDistFormMinimized(false);
            }}
            className={`px-3 py-1.5 rounded-xl font-extrabold border transition-all cursor-pointer ${
              !isDistFormMinimized
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            3. Pengaturan Lanjutan Ganjil-Genap / Manual
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPreviewTableMinimized(false);
            }}
            className={`px-3 py-1.5 rounded-xl font-extrabold border transition-all cursor-pointer ${
              !isPreviewTableMinimized
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            4. Peta Paket Siswa ({previewClassStudents.length} Siswa)
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* BAGIAN 0 (UTAMA): MENU KHUSUS DISTRIBUSI HANYA PAKET UJIAN PILIHAN SAYA */}
      {/* ===================================================================== */}
      <div className="bg-white border-2 border-amber-400 rounded-2xl overflow-hidden shadow-xs">
        <div className="bg-gradient-to-r from-amber-500 via-orange-600 to-indigo-900 px-5 py-4 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/20 text-amber-100 text-[11px] font-extrabold uppercase tracking-wider">
              <Layers className="w-3.5 h-3.5" />
              <span>Menu Khusus Persiapan Ujian · Kunci Distribusi Paket Pilihan Guru</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
              Distribusikan HANYA Paket Ujian Pilihan Saya (Tanpa Diacak ke Semua Paket)
            </h2>
            {!isExclusivePrepMinimized && (
              <p className="text-xs text-amber-100/95 max-w-3xl leading-relaxed">
                Gunakan menu ini agar siswa <strong>100% hanya menerima paket ujian yang Anda pilih</strong> dan tidak teracak ke paket-paket lain yang ada di daftar ujian.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsExclusivePrepMinimized((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-white cursor-pointer shrink-0"
          >
            {isExclusivePrepMinimized ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Buka Menu Distribusi Paket Pilihan</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Minimize</span>
              </>
            )}
          </button>
        </div>

        {!isExclusivePrepMinimized && (
          <div className="p-5 sm:p-6 space-y-5">
            {/* Pilihan 2 Mode: 1 Paket Tunggal vs Centang Beberapa Paket Pilihan */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPrepMode('single_only')}
                className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer ${
                  prepMode === 'single_only'
                    ? 'bg-amber-50 border-amber-500 text-slate-900 ring-2 ring-amber-300/70'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-amber-900 uppercase">
                    Mode 1 · Hanya 1 Paket Ujian Pilihan Saya (Rekomendasi)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-white text-[10px] font-extrabold">
                    100% Siswa Dapat 1 Paket Ini
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Seluruh siswa pada kelas/tingkat target <strong>100% hanya mengerjakan 1 paket ujian yang Anda pilih di bawah</strong>. Paket lainnya otomatis dikunci ke DRAF agar tidak ikut teracak.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPrepMode('checked_only')}
                className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer ${
                  prepMode === 'checked_only'
                    ? 'bg-indigo-50 border-indigo-500 text-slate-900 ring-2 ring-indigo-300/70'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-indigo-900 uppercase">
                    Mode 2 · Centang Sendiri Paket Mana Saja yang Dipakai
                  </span>
                  <span className="px-2 py-0.5 rounded bg-indigo-600 text-white text-[10px] font-extrabold">
                    Pilih 1 atau 2 Paket Saja
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Centang hanya paket ujian yang ingin Anda distribusikan hari ini. <strong>Paket yang tidak dicentang tidak akan pernah ikut diacak ke siswa.</strong>
                </p>
              </button>
            </div>

            {prepMode === 'single_only' ? (
              <div className="p-4 sm:p-5 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-4">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-extrabold text-slate-900 mb-1.5">
                      1. Pilih 1 Paket Ujian yang Ingin Didistribusikan ke Siswa:
                    </label>
                    <select
                      value={prepChosenSingleExam?.id || ''}
                      onChange={(e) => setPrepSingleExamId(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-extrabold bg-white border-2 border-amber-400 rounded-xl text-slate-900 cursor-pointer"
                    >
                      {exams.map((ex) => {
                        const qCount = questions.filter(
                          (q) => Number(q.exam_id) === Number(ex.id)
                        ).length;
                        return (
                          <option key={ex.id} value={ex.id}>
                            [{ex.kode_paket || 'PAKET-A'}] {ex.judul_ujian} —{' '}
                            {getEffectiveMataPelajaran(ex)} (Kelas{' '}
                            {ex.target_tingkat} · {qCount} Soal · Token:{' '}
                            {getEffectiveExamSessionToken(ex)})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-900 mb-1.5">
                      2. Pilih Target Kelas / Rombel Penerima Paket Ini:
                    </label>
                    <select
                      value={prepTargetKelas}
                      onChange={(e) => setPrepTargetKelas(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs sm:text-sm font-bold bg-white border-2 border-slate-300 rounded-xl text-slate-800 cursor-pointer"
                    >
                      <option value="SESUAI_PAKET">
                        Semua Kelas pada Tingkat Paket Ini (Kelas{' '}
                        {prepChosenSingleExam?.target_tingkat || 'SEMUA'})
                      </option>
                      <option value="SEMUA_KELAS">
                        Seluruh Kelas X, XI &amp; XII ({students.length} Siswa)
                      </option>
                      {classOptions.map((c) => (
                        <option key={c.kelas} value={c.kelas}>
                          Khusus Kelas {c.kelas} Saja ({c.studentCount} Siswa)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-amber-300 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prepDeactivateOtherPackages}
                    onChange={(e) =>
                      setPrepDeactivateOtherPackages(e.target.checked)
                    }
                    className="mt-0.5 rounded text-amber-600"
                  />
                  <div>
                    <span className="font-extrabold text-slate-900">
                      Kunci &amp; Nonaktifkan (Set DRAF) semua paket ujian lain pada Mapel &amp; Tingkat yang sama
                    </span>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Mencegah sistem mengacak siswa ke paket soal lain. Hanya paket{' '}
                      <strong>&quot;{prepChosenSingleExam?.judul_ujian}&quot;</strong>{' '}
                      yang akan aktif dan diterima oleh{' '}
                      <strong>{prepTargetStudentsForSingleExam.length} siswa target</strong>.
                    </p>
                  </div>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-xs text-slate-700">
                    Target Penerima:{' '}
                    <strong className="text-amber-950 font-extrabold">
                      {prepTargetStudentsForSingleExam.length} Siswa
                    </strong>{' '}
                    → Semuanya akan menerima{' '}
                    <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-mono font-extrabold">
                      {prepChosenSingleExam?.kode_paket || 'PAKET-A'}
                    </span>{' '}
                    (Token Ujian:{' '}
                    <strong className="font-mono text-indigo-700">
                      {prepChosenSingleExam
                        ? getEffectiveExamSessionToken(prepChosenSingleExam)
                        : '-'}
                    </strong>
                    )
                  </div>

                  <button
                    type="button"
                    disabled={isApplyingPrepDist || !prepChosenSingleExam}
                    onClick={() => handleDistributeOnlySingleChosenExam()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-extrabold text-xs sm:text-sm shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isApplyingPrepDist
                        ? 'Mengunci Distribusi Paket...'
                        : `Kunci & Distribusikan HANYA Paket Ini ke ${prepTargetStudentsForSingleExam.length} Siswa`}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 sm:p-5 rounded-2xl bg-indigo-50/50 border border-indigo-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold text-indigo-950 uppercase">
                      Centang HANYA Paket Ujian yang Boleh Didistribusikan ke Siswa ({prepCheckedExamIds.length} Paket Dicentang):
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      Paket yang tidak dicentang otomatis diubah menjadi DRAF dan dikeluarkan dari pembagian soal siswa.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setPrepCheckedExamIds(
                          exams.length > 0 ? [exams[0].id] : []
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Pilih 1 Paket Pertama Saja
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrepCheckedExamIds([])}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Reset Centang
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {exams.map((ex) => {
                    const isChecked = prepCheckedExamIds.includes(Number(ex.id));
                    const qCount = questions.filter(
                      (q) => Number(q.exam_id) === Number(ex.id)
                    ).length;
                    return (
                      <label
                        key={ex.id}
                        className={`flex items-start gap-3 p-3 rounded-xl border-2 text-xs cursor-pointer transition-all ${
                          isChecked
                            ? 'bg-white border-indigo-600 shadow-2xs ring-2 ring-indigo-200'
                            : 'bg-slate-50/80 border-slate-200 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            setPrepCheckedExamIds((prev) =>
                              isChecked
                                ? prev.filter((id) => id !== Number(ex.id))
                                : [...prev, Number(ex.id)]
                            );
                          }}
                          className="mt-0.5 rounded text-indigo-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-mono text-[10px] font-extrabold">
                              {ex.kode_paket || 'PAKET-A'}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 text-[10px] font-bold">
                              {getEffectiveMataPelajaran(ex)} · Kelas{' '}
                              {ex.target_tingkat}
                            </span>
                            <span className="text-[10px] font-bold text-slate-500">
                              {qCount} Soal
                            </span>
                          </div>
                          <div className="font-extrabold text-slate-900 mt-1 truncate">
                            {ex.judul_ujian}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Token: <strong className="font-mono">{getEffectiveExamSessionToken(ex)}</strong> · Status saat ini: <strong>{ex.status_ujian || 'AKTIF'}</strong>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={
                      isApplyingPrepDist || prepCheckedExamIds.length === 0
                    }
                    onClick={handleDistributeOnlyCheckedExams}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs sm:text-sm shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isApplyingPrepDist
                        ? 'Menerapkan Paket Terpilih...'
                        : `Distribusikan HANYA ${prepCheckedExamIds.length} Paket yang Dicentang & Kunci Paket Lainnya`}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {(distFeedback || tokenFeedback) && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-extrabold text-emerald-950 flex items-center justify-between gap-2">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{distFeedback || tokenFeedback}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setDistFeedback(null);
                    setTokenFeedback(null);
                  }}
                  className="text-[11px] underline text-emerald-800 cursor-pointer shrink-0"
                >
                  Tutup
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* BAGIAN 1: MENU KHUSUS TOMBOL TOKEN SESI UJIAN (SEMUA MAPEL & PAKET)    */}
      {/* ===================================================================== */}
      {!isTokenSectionMinimized && (
      <div className="bg-white border border-indigo-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="bg-gradient-to-r from-indigo-950 via-blue-900 to-slate-900 px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-extrabold uppercase tracking-wider shadow-2xs">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Sub-Panel 01B-1 · Pusat Kendali Token Asesmen &amp; Multi-Mapel</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight">
              Pusat Kendali Token Ujian (Diberikan Guru Setiap Akan Ujian)
            </h2>
            {!isTokenSectionMinimized && (
              <p className="text-xs text-blue-200/90 max-w-3xl leading-relaxed">
                Di menu ini Bapak/Ibu Guru dapat melihat, menyalin, mengubah manual, mengacak ulang{' '}
                <strong className="text-amber-300">Token Sesi Ujian</strong>, atau langsung mengklik{' '}
                <strong className="text-amber-300">Distribusikan HANYA Paket Ini Saja</strong> pada kartu paket ujian.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsTokenSectionMinimized((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-amber-300 cursor-pointer shrink-0"
          >
            {isTokenSectionMinimized ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Buka Panel ({filteredTokenExams.length} Paket)</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Minimize Panel</span>
              </>
            )}
          </button>
        </div>

        {!isTokenSectionMinimized && (
          <>

        {/* Dedicated Action Toolbar for Token PDF & Batch Randomize */}
        <div className="px-6 py-3 bg-gradient-to-r from-indigo-50/80 via-blue-50/50 to-emerald-50/50 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2.5">
          <span className="text-xs font-bold text-indigo-950">
            Aksi Cepat Kartu Token &amp; Acak Massal:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={students.length === 0}
              onClick={() =>
                downloadStudentTokenCardsPdf(students, {
                  kelasLabel: 'Semua Kelas',
                  exams,
                  questions,
                  results,
                  allStudents: students,
                  includeSummaryPage: true,
                })
              }
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer disabled:opacity-50 shadow-2xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PDF Token Login, Token Ujian &amp; Nilai (.PDF)</span>
            </button>
            <button
              type="button"
              onClick={handleBatchRandomizeAllActiveTokens}
              disabled={isBatchRandomizingTokens || exams.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors cursor-pointer disabled:opacity-50 shadow-2xs"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isBatchRandomizingTokens ? 'animate-spin' : ''}`}
              />
              <span>
                {isBatchRandomizingTokens
                  ? 'Mengacak Semua Token...'
                  : 'Acak Ulang Semua Token Ujian'}
              </span>
            </button>
          </div>
        </div>

        {/* Filter Bar Mata Pelajaran & Tingkatan */}
        <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-indigo-600" />
              <span>Filter Mata Pelajaran:</span>
            </span>
            <button
              type="button"
              onClick={() => setFilterMapel('SEMUA')}
              className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                filterMapel === 'SEMUA'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-indigo-50'
              }`}
            >
              Semua Mapel ({exams.length})
            </button>
            {availableSubjects.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => setFilterMapel(subj)}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  filterMapel.toUpperCase() === subj.toUpperCase()
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-indigo-50'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {(['SEMUA', '10', '11', '12'] as const).map((tkt) => (
              <button
                key={tkt}
                type="button"
                onClick={() => setFilterTingkat(tkt)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  filterTingkat === tkt
                    ? 'bg-blue-600 text-white'
                    : 'bg-white border border-slate-300 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tkt === 'SEMUA' ? 'Semua Tingkat' : `Kelas ${tkt}`}
              </button>
            ))}
          </div>
        </div>

        {tokenFeedback && (
          <div className="mx-6 mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{tokenFeedback}</span>
            </span>
            <button
              type="button"
              onClick={() => setTokenFeedback(null)}
              className="text-emerald-700 hover:underline text-[11px] cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Daftar Kartu Token Sesi Ujian */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTokenExams.map((ex) => {
            const currentToken = getEffectiveExamSessionToken(ex);
            const mapelName = getEffectiveMataPelajaran(ex);
            const isAktif = (ex.status_ujian || 'AKTIF') === 'AKTIF';
            const qCount = questions.filter((q) => Number(q.exam_id) === Number(ex.id)).length;
            const distModeLabel =
              ex.distribusi_paket_mode === 'TUNGGAL_PAKET_INI'
                ? 'Khusus Hanya Paket Ini Saja (100% Siswa Tanpa Diacak ke Paket Lain)'
                : ex.distribusi_paket_mode === 'KHUSUS_GANJIL'
                  ? 'Khusus Absen Ganjil'
                  : ex.distribusi_paket_mode === 'KHUSUS_GENAP'
                    ? 'Khusus Absen Genap'
                    : ex.distribusi_paket_mode === 'MANUAL_SISWA'
                      ? `Siswa Terpilih (${ex.target_siswa_ids?.length || 0} Siswa)`
                      : 'Otomatis Ganjil-Genap / Proporsional Kelas';

            return (
              <div
                key={ex.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                  isAktif
                    ? 'bg-gradient-to-br from-white via-indigo-50/30 to-blue-50/40 border-indigo-200 shadow-2xs'
                    : 'bg-slate-50 border-slate-200 opacity-90'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-md text-[11px] font-extrabold bg-indigo-600 text-white">
                        Mapel: {mapelName}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                        {ex.kode_paket || 'PAKET-A'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-100 text-blue-800">
                        {ex.target_tingkat === 'SEMUA'
                          ? 'Semua Tingkat'
                          : `Kelas ${ex.target_tingkat}`}
                      </span>
                      {ex.distribusi_paket_mode === 'TUNGGAL_PAKET_INI' && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-400 text-slate-950">
                          TERKUNCI HANYA PAKET INI
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        await toggleExamStatusCbt(ex, isAktif ? 'DRAF' : 'AKTIF');
                        await onRefreshData();
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                        isAktif
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                      }`}
                    >
                      {isAktif ? (
                        <>
                          <Play className="w-3 h-3" />
                          <span>SESI AKTIF (Klik untuk Draf)</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          <span>DRAF (Klik untuk Aktifkan)</span>
                        </>
                      )}
                    </button>
                  </div>

                  <h3 className="text-base font-extrabold text-slate-900">
                    {ex.judul_ujian}
                  </h3>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span>
                      Soal: <strong>{qCount} Butir</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Durasi: <strong>{ex.durasi_menit} Menit</strong>
                    </span>
                    <span>·</span>
                    <span className="text-indigo-700 font-semibold">
                      Distribusi: {distModeLabel}
                    </span>
                  </div>
                </div>

                {/* Tombol 1-Klik: Kunci & Distribusikan HANYA Paket Ini Saja */}
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-bold text-amber-950">
                    Ingin semua siswa hanya mengerjakan paket ini saja (tanpa diacak ke paket lain)?
                  </div>
                  <button
                    type="button"
                    disabled={isApplyingPrepDist}
                    onClick={() => handleDistributeOnlySingleChosenExam(ex)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white text-[11px] font-extrabold cursor-pointer shadow-2xs disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Kunci &amp; Distribusikan HANYA Paket Ini Saja</span>
                  </button>
                </div>

                {/* Big Prominent Session Token Box */}
                <div className="p-3.5 rounded-xl bg-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                      Token Sesi Ujian Aktif (Umumkan ke Siswa)
                    </div>
                    <div className="text-2xl font-mono font-extrabold tracking-widest text-white mt-0.5">
                      {currentToken}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopyToken(ex.id, currentToken)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                    >
                      {copiedExamId === ex.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-300" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={updatingTokenExamId === ex.id}
                      onClick={() => handleRandomizeSingleToken(ex)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-extrabold bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          updatingTokenExamId === ex.id ? 'animate-spin' : ''
                        }`}
                      />
                      <span>Acak Token Baru</span>
                    </button>
                  </div>
                </div>

                {/* Manual Token Input Row */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={12}
                    value={customTokenInputs[ex.id] ?? ''}
                    onChange={(e) =>
                      setCustomTokenInputs((prev) => ({
                        ...prev,
                        [ex.id]: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                      }))
                    }
                    placeholder={`Ketik token kustom (saat ini: ${currentToken})`}
                    className="flex-1 px-3 py-1.5 text-xs font-mono font-bold uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                  <button
                    type="button"
                    disabled={
                      updatingTokenExamId === ex.id ||
                      !(customTokenInputs[ex.id] || '').trim()
                    }
                    onClick={() => handleSaveCustomToken(ex)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-40 cursor-pointer"
                  >
                    Set Token Manual
                  </button>
                </div>

                {/* Ringkasan Status Output Download Siswa */}
                {(() => {
                  const isReleasedNow = canStudentAccessExamPembahasan(ex, true);
                  return (
                    <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[11px] font-bold text-slate-700">
                        Output Download Siswa Selesai:
                      </span>
                      {isReleasedNow ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <Unlock className="w-3 h-3 text-emerald-700" />
                          <span>SEMUA DOWNLOAD KELUAR (NILAI + SOAL + KUNCI)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                          <Lock className="w-3 h-3 text-amber-700" />
                          <span>HANYA NILAI SAJA (SOAL &amp; KUNCI TERKUNCI)</span>
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
          </>
        )}
      </div>
      )}

      {/* ===================================================================== */}
      {/* BAGIAN 2: PENGATURAN DISTRIBUSI PAKET SOAL MULTI-MAPEL & GANJIL-GENAP */}
      {/* ===================================================================== */}
      {!isDistFormMinimized && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-2xs transition-all">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-700 uppercase tracking-wider">
                <Shuffle className="w-3.5 h-3.5" />
                <span>Sub-Panel 01B-2 · Atur Distribusi Paket Soal &amp; Mata Pelajaran</span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                Distribusikan Paket Soal ke Kelas / Ganjil-Genap / Siswa
              </h3>
              {!isDistFormMinimized && (
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pilih paket ujian di bawah untuk mengatur <strong>Mata Pelajaran</strong> dan{' '}
                  <strong>Siapa yang Menerima Paket Soal Ini</strong> (Hanya Paket Ini Saja, Otomatis Ganjil-Genap per Kelas, Khusus Absen Ganjil, Khusus Absen Genap, atau Pilih Siswa Tertentu).
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setIsDistFormMinimized((p) => !p)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer shrink-0"
            >
              {isDistFormMinimized ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>Buka Form</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>Minimize</span>
                </>
              )}
            </button>
          </div>

          {!isDistFormMinimized && (exams.length === 0 ? (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Belum ada Paket Ujian. Silakan buat Paket Ujian terlebih dahulu di menu Distribusi Ujian.
            </div>
          ) : (
            <form onSubmit={handleSaveDistributionSettings} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  1. Pilih Paket Ujian yang Akan Diatur Distribusinya
                </label>
                <select
                  value={selectedDistExam?.id || ''}
                  onChange={(e) => handleSelectDistExam(Number(e.target.value))}
                  className="w-full px-3.5 py-2 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-600 cursor-pointer"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      [{getEffectiveMataPelajaran(ex)} · {ex.kode_paket || 'PAKET-A'}] {ex.judul_ujian} (Kelas {ex.target_tingkat})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    2. Mata Pelajaran Ujian
                  </label>
                  <select
                    value={distMapel}
                    onChange={(e) => setDistMapel(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    {DAFTAR_MATA_PELAJARAN_SMA.map((mp) => (
                      <option key={mp} value={mp}>
                        {mp}
                      </option>
                    ))}
                    <option value="LAINNYA">+ Ketik Mata Pelajaran Lainnya...</option>
                  </select>
                  {distMapel === 'LAINNYA' && (
                    <input
                      type="text"
                      value={customMapelInput}
                      onChange={(e) => setCustomMapelInput(e.target.value)}
                      placeholder="Ketik nama Mata Pelajaran..."
                      className="mt-1.5 w-full px-3 py-1.5 text-xs border border-indigo-300 rounded-lg"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    3. Kode Paket Soal
                  </label>
                  <input
                    type="text"
                    value={distKodePaket}
                    onChange={(e) => setDistKodePaket(e.target.value.toUpperCase())}
                    placeholder="Contoh: PAKET-A / PAKET-B"
                    className="w-full px-3 py-2 text-xs font-mono font-extrabold uppercase bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              {/* Mode Pembagian Paket ke Siswa */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-800">
                  4. Aturan Pembagian Paket Soal ke Siswa
                </label>

                <div className="space-y-2">
                  {[
                    {
                      id: 'TUNGGAL_PAKET_INI',
                      title: 'Hanya Paket Ujian Ini Saja — 100% Siswa Menerima Paket Ini Tanpa Diacak ke Paket Lain',
                      desc: 'Seluruh siswa pada kelas/tingkat target dikunci hanya mengerjakan paket ujian ini saja. Paket lain pada mapel/tingkat yang sama tidak akan ikut diacak.',
                    },
                    {
                      id: 'OTOMATIS_GANJIL_GENAP',
                      title: 'Otomatis Ganjil-Genap / Proporsional per Kelas (Jika Ada ≥2 Paket Aktif)',
                      desc: 'Jika ada 2 paket soal AKTIF pada Mapel yang sama, otomatis Absen Ganjil (1, 3, 5...) mendapat Paket 1 (A) dan Absen Genap (2, 4, 6...) mendapat Paket 2 (B) di setiap kelas.',
                    },
                    {
                      id: 'KHUSUS_GANJIL',
                      title: 'Khusus Siswa Nomor Absen GANJIL (1, 3, 5, 7...)',
                      desc: 'Paket soal ini dikunci khusus hanya untuk siswa bernomor urut absen GANJIL di setiap kelas.',
                    },
                    {
                      id: 'KHUSUS_GENAP',
                      title: 'Khusus Siswa Nomor Absen GENAP (2, 4, 6, 8...)',
                      desc: 'Paket soal ini dikunci khusus hanya untuk siswa bernomor urut absen GENAP di setiap kelas.',
                    },
                    {
                      id: 'MANUAL_SISWA',
                      title: 'Pilih Daftar Siswa Tertentu Secara Spesifik',
                      desc: 'Pilih / centang langsung nama-nama siswa yang ditugaskan mengerjakan paket soal ini.',
                    },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                        distMode === opt.id
                          ? 'bg-indigo-50/80 border-indigo-400 text-indigo-950 ring-1 ring-indigo-400'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="distMode"
                        value={opt.id}
                        checked={distMode === opt.id}
                        onChange={() => setDistMode(opt.id)}
                        className="mt-0.5 text-indigo-600"
                      />
                      <div>
                        <div className="font-extrabold">{opt.title}</div>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                          {opt.desc}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Pemilih Siswa Manual jika mode MANUAL_SISWA */}
              {distMode === 'MANUAL_SISWA' && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      Pilih Siswa Penerima Paket ({distTargetSiswaIds.length} Terpilih)
                    </span>
                    <select
                      value={distFilterClassForManual}
                      onChange={(e) => setDistFilterClassForManual(e.target.value)}
                      className="px-2 py-1 text-[11px] font-semibold bg-white border border-slate-300 rounded-md"
                    >
                      <option value="SEMUA">Semua Kelas Target</option>
                      {classOptions.map((c) => (
                        <option key={c.kelas} value={c.kelas}>
                          {c.kelas}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectParityStudents('GANJIL')}
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-indigo-100 text-indigo-800 hover:bg-indigo-200 cursor-pointer"
                    >
                      Pilih Semua Absen Ganjil
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectParityStudents('GENAP')}
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 cursor-pointer"
                    >
                      Pilih Semua Absen Genap
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectParityStudents('SEMUA')}
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-blue-100 text-blue-800 hover:bg-blue-200 cursor-pointer"
                    >
                      Pilih Semua ({eligibleStudentsForDistExam.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectParityStudents('RESET')}
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-200 text-slate-700 hover:bg-slate-300 cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg bg-white divide-y divide-slate-100">
                    {eligibleStudentsForDistExam.map((st) => {
                      const abs = getStudentAbsenInfoInClass(st, students);
                      const checked = distTargetSiswaIds.includes(Number(st.id));
                      return (
                        <label
                          key={st.id}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs hover:bg-indigo-50/50 cursor-pointer"
                        >
                          <span className="flex items-center gap-2 truncate">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setDistTargetSiswaIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== Number(st.id))
                                    : [...prev, Number(st.id)]
                                );
                              }}
                              className="rounded text-indigo-600"
                            />
                            <span className="font-mono text-[11px] font-bold text-slate-500">
                              #{abs.noAbsen}
                            </span>
                            <span className="font-semibold text-slate-800 truncate">
                              {st.nama}
                            </span>
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-slate-500">{st.kelas}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                abs.isGanjil
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {abs.ganjilGenapLabel}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSavingDist}
                className="w-full py-2.5 px-4 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 cursor-pointer flex items-center justify-center gap-2 shadow-xs"
              >
                <Save className="w-4 h-4" />
                <span>
                  {isSavingDist
                    ? 'Menyimpan Distribusi...'
                    : 'Simpan Pengaturan Mapel & Distribusi Paket'}
                </span>
              </button>

              {distFeedback && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
                  {distFeedback}
                </div>
              )}
            </form>
          ))}
        </div>
      )}

        {/* =================================================================== */}
        {/* BAGIAN 3: SIMULASI & PEMETAAN LANGSUNG GANJIL-GENAP PER KELAS       */}
        {/* =================================================================== */}
        {!isPreviewTableMinimized && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs transition-all">
          <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>Sub-Panel 01B-3 · Peta Pembagian Paket Soal Siswa Per Kelas (Ganjil-Genap &amp; Multi-Mapel)</span>
              </div>
              <h3 className="text-base font-extrabold text-white mt-0.5">
                Daftar Penerima Paket Soal Berdasarkan Nomor Urut Absen Kelas ({previewClassStudents.length} Siswa)
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPreviewTableMinimized((p) => !p)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold text-amber-300 cursor-pointer"
              >
                {isPreviewTableMinimized ? (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Buka Peta Kelas</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Minimize</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={previewClassStudents.length === 0}
                onClick={() =>
                  downloadStudentTokenCardsPdf(
                    previewClassStudents.map((r) => r.student),
                    {
                      kelasLabel:
                        previewKelas === 'SEMUA'
                          ? 'Semua Kelas'
                          : `Kelas ${previewKelas || classOptions[0]?.kelas || ''}`,
                      exams: previewFilteredExams,
                      questions,
                      results,
                      allStudents: students,
                      preferredExamId:
                        previewExamId !== 'SEMUA' ? Number(previewExamId) : undefined,
                      includeSummaryPage: true,
                    }
                  )
                }
                className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF Filter Ini</span>
              </button>

              <button
                type="button"
                onClick={handleSyncPreviewClassToStudentDatabase}
                disabled={isSyncingClassPackages || previewClassStudents.length === 0}
                className="px-3.5 py-2 rounded-xl text-xs font-extrabold bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>
                  {isSyncingClassPackages
                    ? 'Menyinkronkan...'
                    : 'Terapkan Kode Paket ke Kelas Ini'}
                </span>
              </button>
            </div>
          </div>

          {!isPreviewTableMinimized && (
            <>
          <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Pilih Kelas / Rombel"
                value={previewKelas || (classOptions[0]?.kelas ?? '')}
                onChange={(e) => setPreviewKelas(e.target.value)}
                className="px-3 py-1.5 text-xs font-bold bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                <option value="SEMUA">Semua Kelas ({students.length} Siswa)</option>
                {classOptions.map((c) => (
                  <option key={c.kelas} value={c.kelas}>
                    Kelas {c.kelas} ({c.studentCount} Siswa)
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter Mata Pelajaran"
                value={previewMapel}
                onChange={(e) => {
                  setPreviewMapel(e.target.value);
                  setPreviewExamId('SEMUA');
                }}
                className="px-3 py-1.5 text-xs font-bold bg-white border border-indigo-200 text-indigo-950 rounded-lg cursor-pointer"
              >
                <option value="SEMUA">Semua Mata Pelajaran ({availableSubjects.length} Mapel)</option>
                {availableSubjects.map((mp) => (
                  <option key={mp} value={mp}>
                    Mapel: {mp}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter Paket Ujian"
                value={previewExamId}
                onChange={(e) => setPreviewExamId(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-800 rounded-lg cursor-pointer"
              >
                <option value="SEMUA">Semua Paket Ujian</option>
                {exams
                  .filter(
                    (ex) =>
                      previewMapel === 'SEMUA' ||
                      getEffectiveMataPelajaran(ex).toUpperCase() ===
                        previewMapel.toUpperCase()
                  )
                  .map((ex) => (
                    <option key={ex.id} value={String(ex.id)}>
                      {ex.judul_ujian} ({getEffectiveMataPelajaran(ex)})
                    </option>
                  ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600">
              <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">
                Absen Ganjil (1, 3, 5...) → Paket 1 (A)
              </span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                Absen Genap (2, 4, 6...) → Paket 2 (B)
              </span>
            </div>
          </div>

          {/* Panel Khusus Pengacakan / Rotasi Paket Ujian Ulang (Dijamin Berbeda dengan Ujian Sebelumnya) */}
          <div className="px-6 py-3 bg-gradient-to-r from-indigo-50/90 via-amber-50/60 to-emerald-50/70 border-b border-indigo-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="space-y-0.5">
              <div className="font-extrabold text-indigo-950 flex items-center gap-1.5">
                <Shuffle className="w-3.5 h-3.5 text-indigo-700" />
                <span>
                  Rotasi / Acak Paket Khusus Ujian Ulang (Otomatis Berbeda dari Paket Ujian Pertama):
                </span>
              </div>
              <p className="text-[11px] text-slate-600">
                Gunakan tombol di samping saat mengadakan <strong>Ujian Ulang</strong> pada kelas ini agar siswa yang sebelumnya mendapat <strong>PAKET-A</strong> otomatis bertukar menjadi <strong>PAKET-B</strong> (dan sebaliknya) sehingga soal tidak sama dengan ujian awal.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSyncingClassPackages || previewClassStudents.length === 0}
                onClick={() => handleRotateRetakePackagesForPreviewClass('swap_cross')}
                className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-2xs"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Tukar Silang Paket Ujian Ulang (A ↔ B)</span>
              </button>
              <button
                type="button"
                disabled={isSyncingClassPackages || previewClassStudents.length === 0}
                onClick={() => handleRotateRetakePackagesForPreviewClass('random_distinct')}
                className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-amber-500 hover:bg-amber-600 text-slate-950 cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-2xs"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Acak Paket Ujian Ulang (100% Beda dari Awal)</span>
              </button>
            </div>
          </div>

          {distFeedback && (
            <div className="mx-6 mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
              <span>{distFeedback}</span>
              <button
                type="button"
                onClick={() => setDistFeedback(null)}
                className="text-[11px] underline text-emerald-700 cursor-pointer shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-100 border-b border-slate-200 sticky top-0 z-10">
                <tr className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  <th className="py-2.5 px-4">No. Absen</th>
                  <th className="py-2.5 px-4">Nama Siswa &amp; Token Login</th>
                  <th className="py-2.5 px-4">Ganjil / Genap</th>
                  <th className="py-2.5 px-4">Paket Soal &amp; Token Ujian Hari Ini</th>
                  <th className="py-2.5 px-4 text-right">Nilai / Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {previewClassStudents.map((row) => (
                  <tr key={row.student.id} className="hover:bg-blue-50/40">
                    <td className="py-2.5 px-4 font-mono font-extrabold text-slate-800">
                      #{row.noAbsen}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-bold text-slate-900">{row.student.nama}</div>
                      <div className="text-[11px] text-slate-500">
                        Kelas {row.student.kelas} · Token Login:{' '}
                        <span className="font-mono font-semibold text-blue-700">
                          {row.precisionRec.tokenLogin}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-extrabold font-mono ${
                          row.isGanjil
                            ? 'bg-indigo-100 text-indigo-900 border border-indigo-300'
                            : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                        }`}
                      >
                        ABSEN {row.ganjilGenapLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      {row.subjectAllocations.length === 0 ? (
                        <div className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 inline-flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white font-mono text-[10px] font-extrabold">
                            {row.precisionRec.kodePaket}
                          </span>
                          <span className="text-[11px] text-slate-700 font-semibold">
                            {row.precisionRec.namaPaketSoal} ({row.precisionRec.mataPelajaran})
                          </span>
                          <span className="text-[10px] font-mono font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                            Token Ujian: {row.precisionRec.tokenUjianHariIni}
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {row.subjectAllocations.map((alloc) => (
                            <div
                              key={`${row.student.id}_${alloc.mataPelajaran}`}
                              className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-1.5"
                            >
                              <BookOpen className="w-3 h-3 text-indigo-600 shrink-0" />
                              <span className="font-bold text-slate-800">
                                {alloc.mataPelajaran}:
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white font-mono text-[10px] font-extrabold">
                                {alloc.assignedPackageCode}
                              </span>
                              <span className="text-[11px] text-slate-600 truncate max-w-[160px]">
                                ({alloc.assignedExam.judul_ujian})
                              </span>
                              <span className="text-[10px] font-mono font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                                Token: {getEffectiveExamSessionToken(alloc.assignedExam)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {row.precisionRec.hasRetakeHistory &&
                      row.precisionRec.initialScore !== null &&
                      row.precisionRec.retakeScore !== null ? (
                        <div className="inline-flex flex-col items-end gap-0.5 px-2 py-1 rounded-md bg-indigo-50 border border-indigo-200 text-[10px]">
                          <span className="text-slate-700 font-bold">
                            Sebelum ({row.precisionRec.initialTimeShort}):{' '}
                            <strong className="text-indigo-900">
                              {row.precisionRec.initialScore}/100
                            </strong>
                          </span>
                          <span className="text-emerald-800 font-extrabold">
                            Sesudah ({row.precisionRec.retakeTimeShort}):{' '}
                            <strong className="text-emerald-950">
                              {row.precisionRec.retakeScore}/100
                            </strong>
                          </span>
                        </div>
                      ) : row.precisionRec.score !== null ? (
                        <div className="inline-flex flex-col items-end gap-0.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {row.precisionRec.score}/100 ({row.precisionRec.predikatLabel})
                          </span>
                          <span className="text-[10px] text-slate-500">
                            Waktu: {row.precisionRec.initialTimeShort}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-500">
                          {row.precisionRec.statusLabel}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
            </>
          )}
        </div>
        )}
    </div>
  );
};
