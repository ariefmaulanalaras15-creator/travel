/* ==========================================================================
   PT LABUHANRAYA PUTRA SEJATI — script.js
   Aplikasi pencatatan keuangan & jadwal keberangkatan (localStorage)
   ========================================================================== */
(() => {
  'use strict';

  // ------------------------------------------------------------------------
  // Constants
  // ------------------------------------------------------------------------
  const STORAGE_KEYS = {
    transactions: 'lps_transactions_v1',
    schedules: 'lps_schedules_v1'
  };

  const INCOME_CATEGORIES = ['Tiket Penumpang', 'Sewa Armada', 'Paket Wisata', 'Pendapatan Lain'];
  const EXPENSE_CATEGORIES = ['BBM', 'Tol & Parkir', 'Gaji Kru', 'Perawatan Armada', 'Asuransi & Pajak', 'Operasional Kantor', 'Lain-lain'];
  const PAYMENT_METHODS = ['Transfer Bank', 'Tunai', 'QRIS', 'E-Wallet'];

  const STATUS_META = {
    menunggu: { label: 'Menunggu' },
    berangkat: { label: 'Berangkat' },
    selesai: { label: 'Selesai' },
    batal: { label: 'Dibatalkan' }
  };

  const CATEGORY_COLORS = {
    'BBM': '#D69A3E',
    'Tol & Parkir': '#E7B65F',
    'Gaji Kru': '#1A6B59',
    'Perawatan Armada': '#2C8C77',
    'Asuransi & Pajak': '#6FA9C9',
    'Operasional Kantor': '#C77A6F',
    'Lain-lain': '#9BA8A3',
    'Kategori lainnya': '#A8B3AE'
  };

  const FLEET_PRESETS = [
    { name: 'Toyota Hiace Premio', plate: 'B 7123 KJU', capacity: 14 },
    { name: 'Toyota Hiace Commuter', plate: 'B 7418 KJT', capacity: 15 },
    { name: 'Toyota Innova Zenix', plate: 'B 1842 VFA', capacity: 6 },
    { name: 'Isuzu Elf Long', plate: 'B 9560 TQA', capacity: 18 },
    { name: 'Toyota Avanza', plate: 'B 1275 UZN', capacity: 6 },
    { name: 'Suzuki Ertiga', plate: 'B 1634 UZO', capacity: 6 }
  ];

  const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const MONTH_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const VIEWS = ['dashboard', 'jadwal', 'keuangan'];
  const VIEW_TITLES = {
    dashboard: 'Dashboard',
    jadwal: 'Jadwal Keberangkatan',
    keuangan: 'Keuangan'
  };

  // ------------------------------------------------------------------------
  // State
  // ------------------------------------------------------------------------
  const state = {
    view: 'dashboard',
    transactions: [],
    schedules: [],
    chartMonths: 6,
    txFormType: 'income',
    editingTxId: null,
    editingScheduleId: null,
    confirmCallback: null,
    lastFocused: null,
    filters: {
      tx: { search: '', type: 'all', category: 'all', month: '' },
      schedule: { search: '', status: 'all', period: 'all' }
    }
  };

  const els = {};

  // ------------------------------------------------------------------------
  // Small utilities
  // ------------------------------------------------------------------------
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const pad2 = (n) => String(n).padStart(2, '0');
  const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function icon(name, extraClass = '') {
    return `<svg class="icon ${extraClass}" aria-hidden="true"><use href="#${name}"></use></svg>`;
  }

  // ------------------------------------------------------------------------
  // Date helpers
  // ------------------------------------------------------------------------
  function toISODate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function todayISO() {
    return toISODate(new Date());
  }

  function parseISODate(iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  }

  function isValidISODate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return false;
    const date = parseISODate(iso);
    return !Number.isNaN(date.getTime()) && toISODate(date) === iso;
  }

  function shiftDate(days) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }

  function monthKeyOf(iso) {
    return String(iso || '').slice(0, 7);
  }

  function currentMonthKey() {
    return todayISO().slice(0, 7);
  }

  function monthKeyOffset(offset) {
    const date = new Date();
    date.setDate(1);
    date.setHours(12, 0, 0, 0);
    date.setMonth(date.getMonth() + offset);
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
  }

  function dateOfMonth(offset, day) {
    const date = new Date();
    date.setDate(1);
    date.setHours(12, 0, 0, 0);
    date.setMonth(date.getMonth() + offset);
    const maxDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, maxDay));
    return toISODate(date);
  }

  function dateThisMonthDaysAgo(daysAgo) {
    const now = new Date();
    const targetDay = Math.max(1, now.getDate() - Math.max(0, daysAgo));
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(targetDay)}`;
  }

  function dayDiffFromToday(iso) {
    const now = new Date();
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const d = parseISODate(iso);
    const targetUtc = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    return Math.round((targetUtc - todayUtc) / 86400000);
  }

  function formatDateShort(iso) {
    if (!isValidISODate(iso)) return '-';
    const d = parseISODate(iso);
    return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
  }

  function formatDateLong(iso) {
    if (!isValidISODate(iso)) return '-';
    const d = parseISODate(iso);
    return `${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTH_LONG[d.getMonth()]} ${d.getFullYear()}`;
  }

  function formatMonthYear(monthKey) {
    const [y, m] = String(monthKey).split('-').map(Number);
    if (!y || !m) return monthKey;
    return `${MONTH_LONG[m - 1]} ${y}`;
  }

  function formatMonthShort(monthKey) {
    const m = Number(String(monthKey).split('-')[1]);
    return MONTH_SHORT[m - 1] || monthKey;
  }

  function formatTime(time) {
    return String(time || '').replace(':', '.');
  }

  function greetingByHour() {
    const hour = new Date().getHours();
    if (hour < 11) return 'Selamat pagi';
    if (hour < 15) return 'Selamat siang';
    if (hour < 18) return 'Selamat sore';
    return 'Selamat malam';
  }

  // ------------------------------------------------------------------------
  // Currency helpers
  // ------------------------------------------------------------------------
  const numberFormatter = new Intl.NumberFormat('id-ID');

  function formatRupiah(value) {
    const num = Math.round(Number(value) || 0);
    const sign = num < 0 ? '−' : '';
    return `${sign}Rp ${numberFormatter.format(Math.abs(num))}`;
  }

  function formatRupiahInput(raw) {
    const digits = String(raw ?? '').replace(/\D/g, '').slice(0, 12);
    return digits ? numberFormatter.format(Number(digits)) : '';
  }

  function parseRupiah(raw) {
    const digits = String(raw ?? '').replace(/\D/g, '');
    return digits ? Number(digits) : 0;
  }

  function compactNumber(value, maximumFractionDigits = 1) {
    return Number(value).toLocaleString('id-ID', { maximumFractionDigits });
  }

  function formatCompactRupiah(value) {
    const num = Math.abs(Number(value) || 0);
    if (num >= 1e12) return `Rp ${compactNumber(num / 1e12, 2)} T`;
    if (num >= 1e9) return `Rp ${compactNumber(num / 1e9)} M`;
    if (num >= 1e6) return `Rp ${compactNumber(num / 1e6)} jt`;
    if (num >= 1e3) return `Rp ${compactNumber(num / 1e3)} rb`;
    return `Rp ${numberFormatter.format(num)}`;
  }

  function formatSignedCompact(value) {
    const num = Number(value) || 0;
    const prefix = num > 0 ? '+' : num < 0 ? '−' : '';
    return `${prefix}${formatCompactRupiah(Math.abs(num))}`;
  }

  // ------------------------------------------------------------------------
  // Seed data (deterministic, relative to today's date)
  // ------------------------------------------------------------------------
  function generateSeedTransactions() {
    const seeds = [];
    let counter = 0;
    let createdAt = 1000;

    const add = (date, type, description, category, method, amount) => {
      seeds.push({
        id: `trx-seed-${++counter}`,
        createdAt: ++createdAt,
        date, type, description, category, method, amount
      });
    };

    const profiles = [
      { offset: -5, sales: 19800000, charter: 8500000, tour: 0, fuel: 6100000, salary: 8500000, maintenance: 2400000, toll: 1250000, office: 1450000 },
      { offset: -4, sales: 22400000, charter: 6500000, tour: 4800000, fuel: 6800000, salary: 8500000, maintenance: 1850000, toll: 1400000, office: 1620000 },
      { offset: -3, sales: 18900000, charter: 9200000, tour: 3600000, fuel: 5950000, salary: 9000000, maintenance: 3250000, toll: 1180000, office: 1350000 },
      { offset: -2, sales: 24600000, charter: 7400000, tour: 5200000, fuel: 7250000, salary: 9000000, maintenance: 2100000, toll: 1650000, office: 1780000 },
      { offset: -1, sales: 21200000, charter: 10500000, tour: 4200000, fuel: 6400000, salary: 9000000, maintenance: 4500000, toll: 1320000, office: 1900000 }
    ];

    profiles.forEach((p) => {
      add(dateOfMonth(p.offset, 3), 'income', 'Tiket penumpang reguler', 'Tiket Penumpang', 'Transfer Bank', p.sales);
      add(dateOfMonth(p.offset, 4), 'expense', 'Pembelian BBM armada', 'BBM', 'Tunai', p.fuel);
      add(dateOfMonth(p.offset, 8), 'expense', 'Gaji & honor kru', 'Gaji Kru', 'Transfer Bank', p.salary);
      add(dateOfMonth(p.offset, 12), 'income', 'Sewa armada rombongan', 'Sewa Armada', 'Transfer Bank', p.charter);
      add(dateOfMonth(p.offset, 17), 'expense', 'Perawatan berkala armada', 'Perawatan Armada', 'Transfer Bank', p.maintenance);
      if (p.tour) add(dateOfMonth(p.offset, 19), 'income', 'Paket wisata keluarga', 'Paket Wisata', 'QRIS', p.tour);
      add(dateOfMonth(p.offset, 22), 'expense', 'Tol, parkir & retribusi', 'Tol & Parkir', 'Tunai', p.toll);
      add(dateOfMonth(p.offset, 25), 'expense', 'Operasional kantor', 'Operasional Kantor', 'QRIS', p.office);
      add(dateOfMonth(p.offset, 27), 'income', 'Antar-jemput bandara', 'Paket Wisata', 'Tunai', 1250000 + Math.abs(p.offset) * 150000);
    });

    const currentMonth = [
      [0, 'income', 'Tiket penumpang rute Labuhan Raya – Medan', 'Tiket Penumpang', 'Transfer Bank', 6480000],
      [1, 'expense', 'Pembelian BBM armada Hiace & Elf', 'BBM', 'Tunai', 2850000],
      [2, 'income', 'Sewa armada rombongan – PT Sinar Jaya', 'Sewa Armada', 'Transfer Bank', 4500000],
      [3, 'income', 'Tiket penumpang rute Rantau Prapat – Medan', 'Tiket Penumpang', 'QRIS', 4320000],
      [5, 'expense', 'Gaji & honor kru', 'Gaji Kru', 'Transfer Bank', 7500000],
      [6, 'expense', 'Tol, parkir & retribusi armada', 'Tol & Parkir', 'Tunai', 1150000],
      [8, 'income', 'Paket wisata & antar-jemput bandara', 'Paket Wisata', 'QRIS', 1850000],
      [10, 'expense', 'Servis berkala Toyota Hiace', 'Perawatan Armada', 'Transfer Bank', 2350000],
      [12, 'expense', 'Pembelian perlengkapan kantor', 'Operasional Kantor', 'E-Wallet', 1275000],
      [14, 'income', 'Tiket penumpang rute Medan – Kualanamu', 'Tiket Penumpang', 'Transfer Bank', 5760000],
      [16, 'expense', 'Premi asuransi kendaraan', 'Asuransi & Pajak', 'Transfer Bank', 1800000],
      [18, 'income', 'Sewa armada study tour sekolah', 'Sewa Armada', 'Tunai', 3200000],
      [20, 'expense', 'BBM operasional harian', 'BBM', 'Tunai', 1950000]
    ];

    currentMonth.forEach(([daysAgo, type, description, category, method, amount]) => {
      add(dateThisMonthDaysAgo(daysAgo), type, description, category, method, amount);
    });

    return seeds;
  }

  function generateSeedSchedules() {
    const now = new Date();
    const minutesNow = now.getHours() * 60 + now.getMinutes();
    const todayStatus = minutesNow < 8 * 60 + 30 ? 'menunggu' : 'berangkat';
    let counter = 0;
    let createdAt = 1000;

    const add = (offset, time, origin, destination, vehicle, plate, driver, capacity, passengers, price, status, notes = '') => ({
      id: `sch-seed-${++counter}`,
      createdAt: ++createdAt,
      date: shiftDate(offset),
      time, origin, destination, vehicle, plate, driver, capacity, passengers, price, status, notes,
      commission: Math.round((price * capacity * 0.04) / 5000) * 5000
    });

    return [
      add(0, '08:30', 'Labuhan Raya', 'Medan', 'Toyota Hiace Premio', 'B 7123 KJU', 'Sutrisno', 14, 11, 180000, todayStatus, 'Titik jemput di depan kantor pusat'),
      add(1, '07:30', 'Rantau Prapat', 'Medan', 'Toyota Hiace Premio', 'B 7123 KJU', 'Sutrisno', 14, 9, 185000, 'menunggu', 'Rute via tol Indrapura'),
      add(2, '09:00', 'Medan', 'Kualanamu', 'Toyota Innova Zenix', 'B 1842 VFA', 'Ahmad Fauzi', 6, 4, 95000, 'menunggu', 'Antar-jemput bandara'),
      add(3, '13:00', 'Labuhan Raya', 'Pekanbaru', 'Toyota Hiace Commuter', 'B 7418 KJT', 'Dedi Kurniawan', 15, 12, 275000, 'menunggu', 'Istirahat makan siang di Bangkinang'),
      add(5, '06:00', 'Medan', 'Sibolga', 'Isuzu Elf Long', 'B 9560 TQA', 'Rizky Pratama', 18, 14, 210000, 'menunggu', ''),
      add(7, '07:00', 'Labuhan Raya', 'Dumai', 'Toyota Hiace Commuter', 'B 7418 KJT', 'Bambang Wijaya', 15, 8, 260000, 'menunggu', ''),
      add(-1, '07:00', 'Labuhan Raya', 'Medan', 'Toyota Hiace Premio', 'B 7123 KJU', 'Sutrisno', 14, 14, 180000, 'selesai', ''),
      add(-2, '08:30', 'Rantau Prapat', 'Medan', 'Toyota Innova Zenix', 'B 1842 VFA', 'Ahmad Fauzi', 6, 6, 190000, 'selesai', ''),
      add(-4, '10:00', 'Labuhan Raya', 'Dumai', 'Isuzu Elf Long', 'B 9560 TQA', 'Rizky Pratama', 18, 0, 215000, 'batal', 'Dibatalkan karena cuaca buruk'),
      add(-6, '07:30', 'Medan', 'Kualanamu', 'Toyota Hiace Premio', 'B 7123 KJU', 'Sutrisno', 14, 12, 95000, 'selesai', ''),
      add(-9, '13:00', 'Labuhan Raya', 'Pekanbaru', 'Toyota Hiace Commuter', 'B 7418 KJT', 'Dedi Kurniawan', 15, 13, 275000, 'selesai', ''),
      add(-12, '06:00', 'Medan', 'Sibolga', 'Isuzu Elf Long', 'B 9560 TQA', 'Bambang Wijaya', 18, 16, 210000, 'selesai', '')
    ];
  }

  // ------------------------------------------------------------------------
  // Persistence
  // ------------------------------------------------------------------------
  function readStore(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch (error) {
      return null;
    }
  }

  function writeStore(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      showToast('Penyimpanan gagal', 'Data tidak dapat disimpan di penyimpanan lokal browser.', 'danger');
      return false;
    }
  }

  function normalizeTransaction(raw) {
    const type = raw && raw.type === 'income' ? 'income' : 'expense';
    return {
      id: String((raw && raw.id) || uid('trx')),
      createdAt: Number(raw && raw.createdAt) || Date.now(),
      date: isValidISODate(raw && raw.date) ? raw.date : todayISO(),
      type,
      description: String((raw && raw.description) || 'Transaksi tanpa keterangan'),
      category: String((raw && raw.category) || (type === 'income' ? 'Pendapatan Lain' : 'Lain-lain')),
      method: PAYMENT_METHODS.includes(raw && raw.method) ? raw.method : 'Tunai',
      amount: Math.max(0, Math.round(Number(raw && raw.amount) || 0))
    };
  }

  function normalizeSchedule(raw) {
    const status = STATUS_META[raw && raw.status] ? raw.status : 'menunggu';
    const capacity = Math.min(40, Math.max(1, Math.round(Number(raw && raw.capacity) || 14)));
    return {
      id: String((raw && raw.id) || uid('sch')),
      createdAt: Number(raw && raw.createdAt) || Date.now(),
      date: isValidISODate(raw && raw.date) ? raw.date : todayISO(),
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(raw && raw.time)) ? raw.time : '08:00',
      origin: String((raw && raw.origin) || '-'),
      destination: String((raw && raw.destination) || '-'),
      vehicle: String((raw && raw.vehicle) || '-'),
      plate: String((raw && raw.plate) || '-'),
      driver: String((raw && raw.driver) || '-'),
      capacity,
      passengers: Math.min(capacity, Math.max(0, Math.round(Number(raw && raw.passengers) || 0))),
      price: Math.max(0, Math.round(Number(raw && raw.price) || 0)),
      commission: Math.max(0, Math.round(Number(raw && raw.commission) || 0)),
      status,
      notes: String((raw && raw.notes) || '')
    };
  }

  function loadData() {
    const storedTx = readStore(STORAGE_KEYS.transactions);
    const storedSch = readStore(STORAGE_KEYS.schedules);
    state.transactions = storedTx ? storedTx.map(normalizeTransaction) : generateSeedTransactions();
    state.schedules = storedSch ? storedSch.map(normalizeSchedule) : generateSeedSchedules();
  }

  function saveTransactions() {
    return writeStore(STORAGE_KEYS.transactions, state.transactions);
  }

  function saveSchedules() {
    return writeStore(STORAGE_KEYS.schedules, state.schedules);
  }

  // ------------------------------------------------------------------------
  // Aggregation helpers
  // ------------------------------------------------------------------------
  function sortTxDesc(list) {
    return [...list].sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  }

  function totalsOf(list) {
    return list.reduce((acc, tx) => {
      if (tx.type === 'income') acc.income += tx.amount;
      else acc.expense += tx.amount;
      return acc;
    }, { income: 0, expense: 0 });
  }

  function txOfMonth(monthKey) {
    return state.transactions.filter((tx) => monthKeyOf(tx.date) === monthKey);
  }

  function previousMonthKey(monthKey) {
    const [y, m] = String(monthKey).split('-').map(Number);
    const d = new Date(y, m - 2, 1, 12, 0, 0, 0);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }

  function monthlySeries(count = 6) {
    const series = [];
    for (let i = count - 1; i >= 0; i--) {
      const key = monthKeyOffset(-i);
      const totals = totalsOf(txOfMonth(key));
      series.push({
        key,
        label: MONTH_SHORT[Number(key.slice(5, 7)) - 1],
        income: totals.income,
        expense: totals.expense,
        net: totals.income - totals.expense
      });
    }
    return series;
  }

  function cumulativeBalanceSeries(series) {
    if (!series.length) return [];
    const firstKey = series[0].key;
    let running = state.transactions.reduce((sum, tx) => {
      if (monthKeyOf(tx.date) >= firstKey) return sum;
      return sum + (tx.type === 'income' ? tx.amount : -tx.amount);
    }, 0);
    return series.map((month) => {
      running += month.net;
      return running;
    });
  }

  function trendFromChange(current, previous, options = {}) {
    const {
      invert = false,
      flatLabel = 'Stabil',
      flatNote = 'tidak berubah',
      compareNote = 'vs bulan lalu',
      startNote = 'mulai periode ini'
    } = options;

    if (previous === 0 && current === 0) {
      return { dir: 'flat', tone: 'neutral', icon: 'i-arrow-right', text: 'Belum ada', note: flatNote };
    }
    if (previous === 0) {
      const dir = current > 0 ? 'up' : 'down';
      const good = invert ? dir === 'down' : dir === 'up';
      return {
        dir,
        tone: good ? 'up' : 'down',
        icon: dir === 'up' ? 'i-arrow-up-right' : 'i-arrow-down-left',
        text: 'Baru',
        note: startNote
      };
    }

    const pct = ((current - previous) / Math.abs(previous)) * 100;
    const dir = Math.abs(pct) < 0.05 ? 'flat' : pct > 0 ? 'up' : 'down';
    if (dir === 'flat') {
      return { dir: 'flat', tone: 'neutral', icon: 'i-arrow-right', text: flatLabel, note: flatNote };
    }
    const good = invert ? dir === 'down' : dir === 'up';
    return {
      dir,
      tone: good ? 'up' : 'down',
      icon: dir === 'up' ? 'i-arrow-up-right' : 'i-arrow-down-left',
      text: `${pct > 0 ? '+' : '−'}${Math.abs(pct).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`,
      note: compareNote
    };
  }

  function getUpcomingSchedules() {
    const today = todayISO();
    return state.schedules
      .filter((s) => s.date >= today && (s.status === 'menunggu' || s.status === 'berangkat'))
      .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  }

  function emptyStateHtml(iconName, title, text, extraHtml = '') {
    return `
      <div class="empty-state">
        <span class="empty-icon">${icon(iconName)}</span>
        <strong>${escapeHtml(title)}</strong>
        <p>${escapeHtml(text)}</p>
        ${extraHtml}
      </div>`;
  }

  // ------------------------------------------------------------------------
  // KPI cards
  // ------------------------------------------------------------------------
  function sparklineSvg(values, color, gradientId) {
    const data = (values && values.length ? values : [0, 0]).map((v) => Number(v) || 0);
    const width = 100;
    const height = 36;
    const padX = 5;
    const padY = 5;
    const min = Math.min(...data);
    const max = Math.max(...data);
    const span = max - min || 1;
    const step = data.length > 1 ? (width - padX * 2) / (data.length - 1) : 0;
    const points = data.map((value, index) => ({
      x: padX + step * index,
      y: height - padY - ((value - min) / span) * (height - padY * 2)
    }));
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const first = points[0];
    const last = points[points.length - 1];
    const area = `${line} L${last.x.toFixed(1)} ${height} L${first.x.toFixed(1)} ${height} Z`;
    return `
      <svg viewBox="0 0 100 36" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="${color}" stop-opacity=".28"/>
            <stop offset="1" stop-color="${color}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path d="${area}" fill="url(#${gradientId})"/>
        <path d="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
        <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="2.1" fill="${color}" stroke="#fff" stroke-width="1.2"/>
      </svg>`;
  }

  function kpiCardHtml(kpi, index, prefix) {
    const valueText = formatRupiah(kpi.value);
    return `
      <article class="kpi-card${kpi.primary ? ' kpi-primary' : ''}">
        <div class="kpi-top">
          <span class="kpi-label">${escapeHtml(kpi.label)}</span>
          <span class="kpi-icon ${kpi.iconClass || ''}">${icon(kpi.icon)}</span>
        </div>
        <div class="kpi-value${valueText.length > 15 ? ' kpi-value-sm' : ''}">${valueText}</div>
        <div class="kpi-meta">
          <div class="kpi-trend">
            <span class="trend-badge ${kpi.trend.tone}">${icon(kpi.trend.icon)}${escapeHtml(kpi.trend.text)}</span>
            <span class="trend-note">${escapeHtml(kpi.trend.note)}</span>
          </div>
          <div class="kpi-spark">${sparklineSvg(kpi.sparkValues, kpi.sparkColor, `spark-${prefix}-${index}`)}</div>
        </div>
      </article>`;
  }

  function buildKpiCards(periodMonth, prefix) {
    const recentSeries = monthlySeries(6);
    const lastSix = recentSeries.map((m) => m.net);
    const balances = cumulativeBalanceSeries(recentSeries);
    const allTotals = totalsOf(state.transactions);
    const currentBalance = allTotals.income - allTotals.expense;
    const currentMonth = currentMonthKey();
    const lastPoint = recentSeries[recentSeries.length - 1];
    const currentNet = lastPoint.income - lastPoint.expense;
    const previousBalance = currentBalance - currentNet;

    let saldoTrend;
    if (previousBalance <= 0 && currentBalance > 0) {
      saldoTrend = { dir: 'flat', tone: 'neutral', icon: 'i-shield', text: 'Tersedia', note: 'saldo kas saat ini' };
    } else if (currentBalance <= 0) {
      saldoTrend = { dir: 'flat', tone: 'neutral', icon: 'i-info', text: currentBalance === 0 ? 'Kosong' : 'Defisit', note: 'saldo kas saat ini' };
    } else {
      saldoTrend = trendFromChange(currentBalance, previousBalance, {
        flatLabel: 'Stabil',
        flatNote: 'sejak bulan lalu',
        compareNote: 'sejak bulan lalu',
        startNote: 'saldo kas tersedia'
      });
    }

    const cards = [{
      primary: true,
      label: 'Saldo Kas',
      value: currentBalance,
      icon: 'i-wallet',
      trend: saldoTrend,
      sparkValues: balances,
      sparkColor: '#F0CC78'
    }];

    if (!periodMonth || periodMonth === 'all') {
      cards.push(
        {
          label: 'Pemasukan',
          value: allTotals.income,
          icon: 'i-arrow-down-left',
          iconClass: '',
          trend: { dir: 'flat', tone: 'neutral', icon: 'i-arrow-right', text: 'Semua', note: 'seluruh periode' },
          sparkValues: recentSeries.map((m) => m.income),
          sparkColor: '#2C8C77'
        },
        {
          label: 'Pengeluaran',
          value: allTotals.expense,
          icon: 'i-arrow-up-right',
          iconClass: 'coral',
          trend: { dir: 'flat', tone: 'neutral', icon: 'i-arrow-right', text: 'Semua', note: 'seluruh periode' },
          sparkValues: recentSeries.map((m) => m.expense),
          sparkColor: '#D45D50'
        },
        {
          label: 'Laba Bersih',
          value: allTotals.income - allTotals.expense,
          icon: 'i-coins',
          iconClass: 'gold',
          trend: { dir: 'flat', tone: 'neutral', icon: 'i-arrow-right', text: 'Semua', note: 'seluruh periode' },
          sparkValues: lastSix,
          sparkColor: '#D69A3E'
        }
      );
      return cards;
    }

    const periodTotals = totalsOf(txOfMonth(periodMonth));
    const prevKey = previousMonthKey(periodMonth);
    const prevTotals = totalsOf(txOfMonth(prevKey));
    const prevDate = parseISODate(`${prevKey}-01`);
    const compareNote = `vs ${MONTH_SHORT[prevDate.getMonth()]} ${prevDate.getFullYear()}`;
    const startNote = `mulai ${formatMonthYear(periodMonth)}`;
    cards.push(
      {
        label: 'Pemasukan',
        value: periodTotals.income,
        icon: 'i-arrow-down-left',
        iconClass: '',
        trend: trendFromChange(periodTotals.income, prevTotals.income, {
          compareNote, startNote, flatNote: compareNote, flatLabel: 'Stabil'
        }),
        sparkValues: recentSeries.map((m) => m.income),
        sparkColor: '#2C8C77'
      },
      {
        label: 'Pengeluaran',
        value: periodTotals.expense,
        icon: 'i-arrow-up-right',
        iconClass: 'coral',
        trend: trendFromChange(periodTotals.expense, prevTotals.expense, {
          invert: true, compareNote, startNote, flatNote: compareNote, flatLabel: 'Stabil'
        }),
        sparkValues: recentSeries.map((m) => m.expense),
        sparkColor: '#D45D50'
      },
      {
        label: 'Laba Bersih',
        value: periodTotals.income - periodTotals.expense,
        icon: 'i-coins',
        iconClass: 'gold',
        trend: trendFromChange(periodTotals.income - periodTotals.expense, prevTotals.income - prevTotals.expense, {
          compareNote, startNote, flatNote: compareNote, flatLabel: 'Stabil'
        }),
        sparkValues: lastSix,
        sparkColor: '#D69A3E'
      }
    );

    return cards;
  }

  // ------------------------------------------------------------------------
  // Cash flow chart
  // ------------------------------------------------------------------------
  function niceCeil(value) {
    if (!Number.isFinite(value) || value <= 0) return 1000000;
    const exponent = Math.floor(Math.log10(value));
    const base = Math.pow(10, exponent);
    const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    const fraction = value / base;
    const step = steps.find((candidate) => candidate >= fraction - 1e-9) || 10;
    return step * base;
  }

  function chartBarHtml(value, kind, label, niceMax, fullMonth) {
    if (!value || value <= 0) {
      return `<div class="cf-bar ${kind} zero" style="height:0" aria-hidden="true"></div>`;
    }
    const pct = Math.max((value / niceMax) * 100, 1.5);
    return `
      <div class="cf-bar ${kind}" style="height:${pct.toFixed(1)}%" title="${label} ${fullMonth}: ${formatRupiah(value)}">
        <span class="cf-tip"><b>${label}</b>${formatRupiah(value)}</span>
      </div>`;
  }

  function cashflowChartHtml(series) {
    const totalIn = series.reduce((sum, m) => sum + m.income, 0);
    const totalOut = series.reduce((sum, m) => sum + m.expense, 0);
    if (totalIn === 0 && totalOut === 0) {
      return `<div class="chart-empty">${emptyStateHtml('i-receipt', 'Belum ada data arus kas', 'Transaksi pemasukan dan pengeluaran yang Anda catat akan tampil sebagai grafik di sini.')}</div>`;
    }

    const net = totalIn - totalOut;
    const peak = Math.max(...series.map((m) => Math.max(m.income, m.expense)), 1);
    const niceMax = niceCeil(peak);
    const currentMonth = currentMonthKey();

    const groups = series.map((m) => {
      const fullMonth = formatMonthYear(m.key);
      return `
        <div class="cf-group${m.key === currentMonth ? ' current' : ''}">
          <div class="cf-bars">
            ${chartBarHtml(m.income, 'in', 'Pemasukan', niceMax, fullMonth)}
            ${chartBarHtml(m.expense, 'out', 'Pengeluaran', niceMax, fullMonth)}
          </div>
          <span class="cf-month">${escapeHtml(m.label)}</span>
        </div>`;
    }).join('');

    const ariaLabel = `Grafik arus kas ${series.length} bulan terakhir. Total pemasukan ${formatRupiah(totalIn)}, total pengeluaran ${formatRupiah(totalOut)}, selisih ${formatRupiah(net)}.`;

    return `
      <div class="cf-summary">
        <span class="cf-stat"><i class="cf-dot in" aria-hidden="true"></i>Pemasukan<strong>${formatCompactRupiah(totalIn)}</strong></span>
        <span class="cf-stat"><i class="cf-dot out" aria-hidden="true"></i>Pengeluaran<strong>${formatCompactRupiah(totalOut)}</strong></span>
        <span class="cf-stat cf-net">Selisih<strong class="${net >= 0 ? 'pos' : 'neg'}">${formatSignedCompact(net)}</strong></span>
      </div>
      <div class="cf-chart" role="img" aria-label="${escapeHtml(ariaLabel)}">
        <div class="cf-y" aria-hidden="true">
          <span>${formatCompactRupiah(niceMax)}</span>
          <span>${formatCompactRupiah(niceMax / 2)}</span>
          <span>Rp 0</span>
        </div>
        <div class="cf-main">
          <div class="cf-grid" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="cf-cols">${groups}</div>
        </div>
      </div>
      <div class="chart-legend" aria-hidden="true">
        <span><i class="in"></i>Pemasukan</span>
        <span><i class="out"></i>Pengeluaran</span>
        <span class="legend-note">Arahkan kursor ke batang untuk detail</span>
      </div>`;
  }

  function syncChartToggles() {
    $$('[data-chart-months]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.chartMonths) === state.chartMonths);
    });
  }

  // ------------------------------------------------------------------------
  // Category breakdown
  // ------------------------------------------------------------------------
  function categoryBreakdownHtml(expenses, contextLabel = '') {
    if (!expenses.length) {
      return emptyStateHtml('i-receipt', 'Belum ada pengeluaran', `Belum ada transaksi pengeluaran untuk ${contextLabel || 'periode ini'}.`);
    }
    const totals = new Map();
    expenses.forEach((tx) => totals.set(tx.category, (totals.get(tx.category) || 0) + tx.amount));
    const sorted = Array.from(totals.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
    const total = sorted.reduce((sum, item) => sum + item.amount, 0) || 1;
    const rows = sorted.slice(0, 5);
    if (sorted.length > 5) {
      const rest = sorted.slice(5).reduce((sum, item) => sum + item.amount, 0);
      rows.push({ category: 'Kategori lainnya', amount: rest });
    }

    return rows.map((item) => {
      const pct = (item.amount / total) * 100;
      const color = CATEGORY_COLORS[item.category] || '#9BA8A3';
      return `
        <div class="category-row">
          <div class="category-row-top">
            <span class="category-name">
              <span class="category-swatch" style="background:${color}"></span>
              <span>${escapeHtml(item.category)}</span>
            </span>
            <span class="category-amount">${formatRupiah(item.amount)}<small>${Math.round(pct)}%</small></span>
          </div>
          <div class="category-track"><div class="category-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div></div>
        </div>`;
    }).join('');
  }

  // ------------------------------------------------------------------------
  // Dashboard
  // ------------------------------------------------------------------------
  function upcomingItemHtml(schedule) {
    const diff = dayDiffFromToday(schedule.date);
    const date = parseISODate(schedule.date);
    const dateClass = diff === 0 ? ' today' : '';
    const commission = Math.max(0, Number(schedule.commission) || 0);
    const hasRoute = Boolean(schedule.origin && schedule.origin !== '-' && schedule.destination && schedule.destination !== '-');
    const hasVehicle = Boolean(schedule.vehicle && schedule.vehicle !== '-');
    const routeLabel = hasRoute ? `${schedule.origin} ke ${schedule.destination}` : 'keberangkatan';
    const routeHtml = hasRoute
      ? `<span class="upcoming-route">
            <span>${escapeHtml(schedule.origin)}</span>
            ${icon('i-arrow-right')}
            <span>${escapeHtml(schedule.destination)}</span>
          </span>`
      : `<span class="upcoming-route"><span>Keberangkatan</span></span>`;
    return `
      <button type="button" class="upcoming-item" data-action="edit-schedule" data-id="${escapeHtml(schedule.id)}" aria-label="Edit jadwal ${escapeHtml(routeLabel)}, ${escapeHtml(formatDateShort(schedule.date))} pukul ${escapeHtml(formatTime(schedule.time))}">
        <span class="upcoming-date${dateClass}" aria-hidden="true">
          <strong>${date.getDate()}</strong>
          <span>${MONTH_SHORT[date.getMonth()]}</span>
        </span>
        <span class="upcoming-info">
          ${routeHtml}
          <span class="upcoming-meta">
            ${hasVehicle ? `<span>${icon('i-car')}${escapeHtml(schedule.vehicle)}</span><i class="dot-sep" aria-hidden="true"></i>` : ''}
            <span>${icon('i-user')}${escapeHtml(schedule.driver)}</span>
            ${commission > 0 ? `<i class="dot-sep" aria-hidden="true"></i><span class="upcoming-commission">${icon('i-coins')}Komisi ${formatRupiah(commission)}</span>` : ''}
          </span>
        </span>
        <span class="upcoming-side">
          <span class="upcoming-time">${escapeHtml(formatTime(schedule.time))}<small>WIB</small></span>
          <span class="status-pill status-${schedule.status}">${STATUS_META[schedule.status].label}</span>
        </span>
      </button>`;
  }

  function renderUpcoming() {
    const upcoming = getUpcomingSchedules().slice(0, 4);
    if (!upcoming.length) {
      els.dashUpcoming.innerHTML = emptyStateHtml(
        'i-calendar',
        'Belum ada jadwal mendatang',
        'Tambahkan jadwal keberangkatan agar tim dan armada siap beroperasi.',
        `<button type="button" class="btn btn-secondary btn-sm" data-action="new-schedule">${icon('i-plus')} Tambah Jadwal</button>`
      );
      return;
    }
    els.dashUpcoming.innerHTML = upcoming.map(upcomingItemHtml).join('');
  }

  function txRowCompactHtml(tx) {
    const isIncome = tx.type === 'income';
    return `
      <tr>
        <td data-label="Transaksi">
          <div class="tx-main">
            <span class="tx-icon ${isIncome ? 'income' : 'expense'}">${icon(isIncome ? 'i-arrow-down-left' : 'i-arrow-up-right')}</span>
            <div class="tx-info">
              <strong title="${escapeHtml(tx.description)}">${escapeHtml(tx.description)}</strong>
              <small>${escapeHtml(tx.method)}</small>
            </div>
          </div>
        </td>
        <td data-label="Kategori"><span class="category-tag">${escapeHtml(tx.category)}</span></td>
        <td data-label="Tanggal"><span class="tx-date">${formatDateShort(tx.date)}</span></td>
        <td data-label="Nominal" class="align-right"><span class="amount ${isIncome ? 'income' : 'expense'}">${isIncome ? '+' : '−'}${formatRupiah(tx.amount)}</span></td>
      </tr>`;
  }

  function renderRecentTransactions() {
    const recent = sortTxDesc(state.transactions).slice(0, 5);
    if (!recent.length) {
      els.dashTxBody.innerHTML = `
        <tr class="empty-row">
          <td colspan="4" class="empty-cell">
            ${emptyStateHtml('i-wallet', 'Belum ada transaksi', 'Mulai catat pemasukan dan pengeluaran usaha Anda.', `<button type="button" class="btn btn-secondary btn-sm" data-action="new-transaction">${icon('i-plus')} Catat Transaksi</button>`)}
          </td>
        </tr>`;
      return;
    }
    els.dashTxBody.innerHTML = recent.map(txRowCompactHtml).join('');
  }

  function renderDashboard() {
    const today = todayISO();
    els.dashGreeting.textContent = greetingByHour();
    const upcomingCount = getUpcomingSchedules().length;
    els.dashSub.textContent = `${formatDateLong(today)} · ${upcomingCount > 0 ? `${upcomingCount} jadwal mendatang menanti` : 'belum ada jadwal mendatang'}.`;

    els.dashKpis.innerHTML = buildKpiCards(currentMonthKey(), 'dash')
      .map((kpi, index) => kpiCardHtml(kpi, index, 'dash'))
      .join('');

    els.dashChart.innerHTML = cashflowChartHtml(monthlySeries(state.chartMonths));
    renderUpcoming();
    renderRecentTransactions();

    els.dashCatPeriod.textContent = formatMonthYear(currentMonthKey());
    const expenses = txOfMonth(currentMonthKey()).filter((tx) => tx.type === 'expense');
    els.dashCategories.innerHTML = categoryBreakdownHtml(expenses, 'bulan ini');
  }

  // ------------------------------------------------------------------------
  // Finance view
  // ------------------------------------------------------------------------
  function categoriesForType(type) {
    if (type === 'income') return [...INCOME_CATEGORIES];
    if (type === 'expense') return [...EXPENSE_CATEGORIES];
    return [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES];
  }

  function populateTxFilters() {
    const filter = state.filters.tx;

    if (filter.month !== 'all' && !/^\d{4}-\d{2}$/.test(filter.month)) {
      filter.month = currentMonthKey();
    }

    const categoryOptions = categoriesForType(filter.type);
    if (filter.category !== 'all' && !categoryOptions.includes(filter.category)) {
      filter.category = 'all';
    }
    els.txCategory.innerHTML = `<option value="all">Semua Kategori</option>` +
      categoryOptions.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('');
    els.txCategory.value = filter.category;

    const monthKeys = new Set(state.transactions.map((tx) => monthKeyOf(tx.date)));
    monthKeys.add(currentMonthKey());
    if (filter.month !== 'all') monthKeys.add(filter.month);
    const sortedMonths = Array.from(monthKeys).filter(Boolean).sort((a, b) => b.localeCompare(a));
    els.txMonth.innerHTML = `<option value="all">Semua Bulan</option>` +
      sortedMonths.map((key) => `<option value="${key}">${escapeHtml(formatMonthYear(key))}</option>`).join('');
    els.txMonth.value = filter.month;
    els.txType.value = filter.type;
  }

  function syncTxFilterInputs() {
    const filter = state.filters.tx;
    if (els.txSearch.value !== filter.search) els.txSearch.value = filter.search;
    els.txType.value = filter.type;
    els.txCategory.value = filter.category;
    els.txMonth.value = filter.month;
  }

  function getFilteredTransactions() {
    const filter = state.filters.tx;
    let list = [...state.transactions];

    if (filter.month !== 'all') list = list.filter((tx) => monthKeyOf(tx.date) === filter.month);
    if (filter.type !== 'all') list = list.filter((tx) => tx.type === filter.type);
    if (filter.category !== 'all') list = list.filter((tx) => tx.category === filter.category);

    const query = filter.search.trim().toLowerCase();
    if (query) {
      list = list.filter((tx) =>
        tx.description.toLowerCase().includes(query) ||
        tx.category.toLowerCase().includes(query) ||
        tx.method.toLowerCase().includes(query)
      );
    }
    return sortTxDesc(list);
  }

  function txRowFinanceHtml(tx) {
    const isIncome = tx.type === 'income';
    const safeDesc = escapeHtml(tx.description);
    return `
      <tr>
        <td data-label="Tanggal"><span class="tx-date">${formatDateShort(tx.date)}</span></td>
        <td data-label="Transaksi">
          <div class="tx-main">
            <span class="tx-icon ${isIncome ? 'income' : 'expense'}">${icon(isIncome ? 'i-arrow-down-left' : 'i-arrow-up-right')}</span>
            <div class="tx-info">
              <strong title="${safeDesc}">${safeDesc}</strong>
              <small>${escapeHtml(tx.method)}</small>
            </div>
          </div>
        </td>
        <td data-label="Kategori"><span class="category-tag">${escapeHtml(tx.category)}</span></td>
        <td data-label="Metode"><span class="method-text">${escapeHtml(tx.method)}</span></td>
        <td data-label="Jenis"><span class="type-badge ${isIncome ? 'income' : 'expense'}">${isIncome ? 'Pemasukan' : 'Pengeluaran'}</span></td>
        <td data-label="Nominal" class="align-right"><span class="amount ${isIncome ? 'income' : 'expense'}">${isIncome ? '+' : '−'}${formatRupiah(tx.amount)}</span></td>
        <td data-label="Aksi" class="align-right">
          <div class="row-actions">
            <button type="button" class="row-btn" data-action="edit-transaction" data-id="${escapeHtml(tx.id)}" title="Edit transaksi" aria-label="Edit transaksi ${safeDesc}">${icon('i-edit')}</button>
            <button type="button" class="row-btn danger" data-action="delete-transaction" data-id="${escapeHtml(tx.id)}" title="Hapus transaksi" aria-label="Hapus transaksi ${safeDesc}">${icon('i-trash')}</button>
          </div>
        </td>
      </tr>`;
  }

  function renderFinanceTable() {
    const list = getFilteredTransactions();
    const filter = state.filters.tx;

    if (els.txClearAllBtn) els.txClearAllBtn.hidden = state.transactions.length === 0;

    if (!list.length) {
      const hasAny = state.transactions.length > 0;
      const monthHasData = filter.month === 'all'
        ? hasAny
        : state.transactions.some((tx) => monthKeyOf(tx.date) === filter.month);
      let empty;
      if (!hasAny) {
        empty = emptyStateHtml(
          'i-wallet',
          'Belum ada transaksi',
          'Mulai catat pemasukan dan pengeluaran usaha Anda pada buku kas ini.',
          `<button type="button" class="btn btn-primary btn-sm" data-action="new-transaction">${icon('i-plus')} Catat Transaksi</button>`
        );
      } else if (!monthHasData) {
        empty = emptyStateHtml(
          'i-calendar',
          'Belum ada transaksi di bulan ini',
          'Belum ada catatan transaksi untuk bulan yang dipilih. Pilih bulan lain atau catat transaksi baru.',
          `<button type="button" class="btn btn-primary btn-sm" data-action="new-transaction">${icon('i-plus')} Catat Transaksi</button>`
        );
      } else {
        empty = emptyStateHtml(
          'i-search',
          'Transaksi tidak ditemukan',
          'Coba ubah kata kunci atau filter agar transaksi yang Anda cari muncul.',
          `<button type="button" class="btn btn-secondary btn-sm" data-action="reset-tx-filter">${icon('i-reset')} Reset Filter</button>`
        );
      }
      els.txBody.innerHTML = `<tr class="empty-row"><td colspan="7" class="empty-cell">${empty}</td></tr>`;
    } else {
      els.txBody.innerHTML = list.map(txRowFinanceHtml).join('');
    }

    els.txCount.innerHTML = `Menampilkan <strong>${list.length}</strong> dari <strong>${state.transactions.length}</strong> transaksi`;

    if (!list.length) {
      els.txFilteredTotal.innerHTML = `Total<strong>Rp 0</strong>`;
      return;
    }

    const totals = totalsOf(list);
    if (filter.type === 'income') {
      els.txFilteredTotal.innerHTML = `Total pemasukan<strong class="income">${formatRupiah(totals.income)}</strong>`;
    } else if (filter.type === 'expense') {
      els.txFilteredTotal.innerHTML = `Total pengeluaran<strong class="expense">${formatRupiah(totals.expense)}</strong>`;
    } else {
      const net = totals.income - totals.expense;
      els.txFilteredTotal.innerHTML = `Total bersih<strong class="${net >= 0 ? 'income' : 'expense'}">${net >= 0 ? '+' : '−'}${formatRupiah(Math.abs(net))}</strong>`;
    }
  }

  function renderFinanceCategories() {
    const month = state.filters.tx.month;
    const list = month === 'all' ? state.transactions : txOfMonth(month);
    const contextLabel = month === 'all' ? 'semua periode' : formatMonthYear(month);
    els.financeCatPeriod.textContent = month === 'all' ? 'Semua Periode' : formatMonthYear(month);
    els.financeCategories.innerHTML = categoryBreakdownHtml(list.filter((tx) => tx.type === 'expense'), contextLabel);
  }

  function renderFinance() {
    populateTxFilters();
    syncTxFilterInputs();

    const selectedMonth = state.filters.tx.month;
    els.financeKpis.innerHTML = buildKpiCards(selectedMonth, 'fin')
      .map((kpi, index) => kpiCardHtml(kpi, index, 'fin'))
      .join('');
    els.financeChart.innerHTML = cashflowChartHtml(monthlySeries(state.chartMonths));

    renderFinanceCategories();
    renderFinanceTable();
  }

  function resetTxFilters() {
    state.filters.tx = { search: '', type: 'all', category: 'all', month: currentMonthKey() };
    els.txSearch.value = '';
    renderFinance();
  }

  // ------------------------------------------------------------------------
  // Schedule helpers
  // ------------------------------------------------------------------------
  function statusCounts() {
    const counts = { all: state.schedules.length, menunggu: 0, berangkat: 0, selesai: 0, batal: 0 };
    state.schedules.forEach((schedule) => { counts[schedule.status] += 1; });
    return counts;
  }

  function populateDatalists() {
    const unique = (items) => Array.from(new Set(items.map((item) => String(item || '').trim()).filter(Boolean)));

    const fleets = unique([...FLEET_PRESETS.map((fleet) => fleet.name), ...state.schedules.map((s) => s.vehicle)]);
    const origins = unique(['Labuhan Raya', 'Medan', 'Rantau Prapat', 'Pekanbaru', 'Kualanamu', 'Sibolga', 'Dumai', ...state.schedules.map((s) => s.origin)]);
    const destinations = unique(['Medan', 'Labuhan Raya', 'Kualanamu', 'Pekanbaru', 'Sibolga', 'Dumai', 'Rantau Prapat', ...state.schedules.map((s) => s.destination)]);
    const drivers = unique([...state.schedules.map((s) => s.driver), 'Sutrisno', 'Ahmad Fauzi', 'Dedi Kurniawan', 'Rizky Pratama', 'Bambang Wijaya']);

    const renderOptions = (items) => items.map((item) => `<option value="${escapeHtml(item)}"></option>`).join('');
    els.fleetList.innerHTML = renderOptions(fleets);
    els.originList.innerHTML = renderOptions(origins);
    els.destinationList.innerHTML = renderOptions(destinations);
    els.driverList.innerHTML = renderOptions(drivers);
    els.datalistsPopulated = true;
  }

  function renderNavAndBadges() {
    const upcoming = getUpcomingSchedules().length;
    els.navScheduleCount.textContent = String(upcoming);
    els.navScheduleCount.hidden = upcoming === 0;
    els.notifBadge.textContent = String(upcoming);
    els.notifBadge.hidden = upcoming === 0;
    els.notifBtn.setAttribute('aria-label', upcoming > 0 ? `Lihat ${upcoming} jadwal mendatang` : 'Tidak ada jadwal mendatang');
  }

  function renderScheduleStats() {
    const counts = statusCounts();
    const cards = [
      { label: 'Total Jadwal', value: counts.all, iconName: 'i-route', tone: 'gray' },
      { label: 'Menunggu Berangkat', value: counts.menunggu, iconName: 'i-clock', tone: '' },
      { label: 'Dalam Perjalanan', value: counts.berangkat, iconName: 'i-car', tone: 'blue' },
      { label: 'Selesai', value: counts.selesai, iconName: 'i-check', tone: 'teal' }
    ];
    els.scheduleStats.innerHTML = cards.map((card) => `
      <div class="mini-stat">
        <span class="mini-stat-icon ${card.tone}">${icon(card.iconName)}</span>
        <div class="mini-stat-info">
          <strong>${card.value}</strong>
          <span>${escapeHtml(card.label)}</span>
        </div>
      </div>`).join('');
  }

  function renderStatusChips() {
    const counts = statusCounts();
    const chips = [
      { value: 'all', label: 'Semua' },
      ...Object.entries(STATUS_META).map(([value, meta]) => ({ value, label: meta.label }))
    ];
    els.scheduleStatusChips.innerHTML = chips.map((chip) => {
      const active = state.filters.schedule.status === chip.value;
      const dot = chip.value === 'all' ? '' : `<i class="chip-dot ${chip.value}" aria-hidden="true"></i>`;
      return `<button type="button" class="chip${active ? ' active' : ''}" data-status-filter="${chip.value}" aria-pressed="${active}">${dot}${escapeHtml(chip.label)}<span class="chip-count">${counts[chip.value]}</span></button>`;
    }).join('');
  }

  function scheduleTimestamp(schedule) {
    return `${schedule.date} ${schedule.time}`;
  }

  function getFilteredSchedules() {
    const filter = state.filters.schedule;
    const today = todayISO();
    const limit = shiftDate(7);
    const thisMonth = currentMonthKey();
    let list = [...state.schedules];

    if (filter.status !== 'all') list = list.filter((schedule) => schedule.status === filter.status);

    if (filter.period !== 'all') {
      list = list.filter((schedule) => {
        switch (filter.period) {
          case 'today': return schedule.date === today;
          case 'upcoming': return schedule.date >= today && (schedule.status === 'menunggu' || schedule.status === 'berangkat');
          case 'week': return schedule.date >= today && schedule.date <= limit;
          case 'month': return monthKeyOf(schedule.date) === thisMonth;
          case 'past': return schedule.date < today;
          default: return true;
        }
      });
    }

    const query = filter.search.trim().toLowerCase();
    if (query) {
      list = list.filter((schedule) => {
        const haystack = [schedule.origin, schedule.destination, schedule.vehicle, schedule.plate, schedule.driver, schedule.notes].join(' ').toLowerCase();
        return haystack.includes(query);
      });
    }

    // Jadwal aktif mendatang tampil paling atas (terdekat lebih dulu),
    // disusul riwayat selesai/dibatalkan dari yang terbaru.
    const isActiveUpcoming = (schedule) => schedule.date >= today && (schedule.status === 'menunggu' || schedule.status === 'berangkat');
    return list.sort((a, b) => {
      const aUpcoming = isActiveUpcoming(a) ? 0 : 1;
      const bUpcoming = isActiveUpcoming(b) ? 0 : 1;
      if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;
      if (aUpcoming === 0) {
        return scheduleTimestamp(a).localeCompare(scheduleTimestamp(b)) || (a.createdAt || 0) - (b.createdAt || 0);
      }
      return scheduleTimestamp(b).localeCompare(scheduleTimestamp(a)) || (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  function whenBadgeHtml(iso) {
    const diff = dayDiffFromToday(iso);
    if (diff === 0) return '<span class="when-badge">Hari ini</span>';
    if (diff === 1) return '<span class="when-badge tomorrow">Besok</span>';
    return '';
  }

  function scheduleRowHtml(schedule) {
    const status = STATUS_META[schedule.status] ? schedule.status : 'menunggu';
    const isCancelled = status === 'batal';
    const capacity = Math.max(1, Number(schedule.capacity) || 1);
    const passengers = Math.max(0, Number(schedule.passengers) || 0);
    const seatPct = Math.min(100, Math.round((passengers / capacity) * 100));
    const isFull = passengers >= capacity;
    const price = Math.max(0, Number(schedule.price) || 0);
    const commission = Math.max(0, Number(schedule.commission) || 0);
    const potential = passengers * price;
    const hasRoute = Boolean(schedule.origin && schedule.origin !== '-' && schedule.destination && schedule.destination !== '-');
    const hasVehicle = Boolean(schedule.vehicle && schedule.vehicle !== '-');
    const routeLabel = hasRoute ? `${escapeHtml(schedule.origin)} ke ${escapeHtml(schedule.destination)}` : 'tanpa rute';
    const commissionNote = commission > 0 ? `<span class="commission-note">Komisi ${formatRupiah(commission)}</span>` : '';

    const statusOptions = Object.entries(STATUS_META).map(([value, meta]) =>
      `<option value="${value}"${value === status ? ' selected' : ''}>${meta.label}</option>`
    ).join('');

    let potentialHtml;
    if (isCancelled) {
      potentialHtml = `<div class="potential-cell muted"><strong>—</strong><span>Dibatalkan</span>${commissionNote}</div>`;
    } else if (price > 0) {
      potentialHtml = `<div class="potential-cell"><strong>${formatRupiah(potential)}</strong><span>${passengers} × ${formatRupiah(price)}</span>${commissionNote}</div>`;
    } else {
      potentialHtml = `<div class="potential-cell"><strong class="muted-value">—</strong><span>Tarif belum diisi</span>${commissionNote}</div>`;
    }

    const routeHtml = hasRoute
      ? `<div class="route-main">
            <span title="${escapeHtml(schedule.origin)}">${escapeHtml(schedule.origin)}</span>
            ${icon('i-arrow-right')}
            <span title="${escapeHtml(schedule.destination)}">${escapeHtml(schedule.destination)}</span>
          </div>`
      : `<div class="route-main route-empty"><span>Rute belum diisi</span></div>`;
    const fleetTitle = hasVehicle ? schedule.vehicle : schedule.plate;
    const fleetSub = hasVehicle ? `${schedule.plate} · ${schedule.driver}` : schedule.driver;

    return `
      <tr>
        <td data-label="Keberangkatan">
          <div class="schedule-when">
            <strong>${formatDateShort(schedule.date)}${whenBadgeHtml(schedule.date)}</strong>
            <span>${icon('i-clock')}${escapeHtml(formatTime(schedule.time))} WIB</span>
          </div>
        </td>
        <td data-label="Rute">
          <div class="route-cell">
            ${routeHtml}
            ${schedule.notes ? `<span class="route-note" title="${escapeHtml(schedule.notes)}">${escapeHtml(schedule.notes)}</span>` : ''}
          </div>
        </td>
        <td data-label="Armada & Kru">
          <div class="fleet-cell">
            <strong title="${escapeHtml(fleetTitle)}">${escapeHtml(fleetTitle)}</strong>
            <span title="${escapeHtml(fleetSub)}">${escapeHtml(fleetSub)}</span>
          </div>
        </td>
        <td data-label="Kursi Terisi">
          <div class="seat-cell${isCancelled ? ' muted' : ''}">
            <div class="seat-numbers"><strong>${passengers}</strong><span>/ ${capacity} kursi</span></div>
            <div class="seat-track${isFull && !isCancelled ? ' full' : ''}" role="img" aria-label="${passengers} dari ${capacity} kursi terisi"><i style="width:${seatPct}%"></i></div>
          </div>
        </td>
        <td data-label="Potensi Pendapatan" class="align-right">${potentialHtml}</td>
        <td data-label="Status">
          <select class="status-select status-${status}" data-action="quick-status" data-id="${escapeHtml(schedule.id)}" aria-label="Ubah status jadwal ${routeLabel}, ${escapeHtml(formatDateShort(schedule.date))}">
            ${statusOptions}
          </select>
        </td>
        <td data-label="Aksi" class="align-right">
          <div class="row-actions">
            <button type="button" class="row-btn" data-action="edit-schedule" data-id="${escapeHtml(schedule.id)}" title="Edit jadwal" aria-label="Edit jadwal ${routeLabel}">${icon('i-edit')}</button>
            <button type="button" class="row-btn danger" data-action="delete-schedule" data-id="${escapeHtml(schedule.id)}" title="Hapus jadwal" aria-label="Hapus jadwal ${routeLabel}">${icon('i-trash')}</button>
          </div>
        </td>
      </tr>`;
  }

  function renderScheduleTable() {
    const list = getFilteredSchedules();
    const total = state.schedules.length;
    const filter = state.filters.schedule;
    const hasFilter = Boolean(filter.search.trim()) || filter.status !== 'all' || filter.period !== 'all';

    els.scheduleCount.innerHTML = `Menampilkan <strong>${list.length}</strong> dari <strong>${total}</strong> jadwal`;

    if (!list.length) {
      const content = total > 0 && hasFilter
        ? emptyStateHtml(
            'i-search',
            'Jadwal tidak ditemukan',
            'Tidak ada jadwal yang sesuai dengan filter atau kata kunci pencarian Anda.',
            `<button type="button" class="btn btn-secondary btn-sm" data-action="reset-schedule-filter">${icon('i-reset')} Reset Filter</button>`
          )
        : emptyStateHtml(
            'i-calendar',
            'Belum ada jadwal keberangkatan',
            'Tambahkan jadwal perjalanan pertama untuk mulai mengatur armada dan kru.',
            `<button type="button" class="btn btn-primary btn-sm" data-action="new-schedule">${icon('i-plus')} Tambah Jadwal</button>`
          );
      els.scheduleBody.innerHTML = `<tr class="empty-row"><td colspan="7" class="empty-cell">${content}</td></tr>`;
      return;
    }

    els.scheduleBody.innerHTML = list.map(scheduleRowHtml).join('');
  }

  function syncScheduleFilterInputs() {
    const filter = state.filters.schedule;
    if (els.scheduleSearch.value !== filter.search) els.scheduleSearch.value = filter.search;
    els.schedulePeriod.value = filter.period;
  }

  function renderSchedule() {
    if (!els.datalistsPopulated) populateDatalists();
    syncScheduleFilterInputs();
    renderScheduleStats();
    renderStatusChips();
    renderScheduleTable();
  }

  function resetScheduleFilters() {
    state.filters.schedule = { search: '', status: 'all', period: 'all' };
    els.scheduleSearch.value = '';
    els.schedulePeriod.value = 'all';
    renderSchedule();
  }

  // ------------------------------------------------------------------------
  // Master render
  // ------------------------------------------------------------------------
  function renderAll() {
    populateDatalists();
    renderNavAndBadges();
    renderDashboard();
    renderSchedule();
    renderFinance();
    syncChartToggles();
  }

  // ------------------------------------------------------------------------
  // Toast notifications
  // ------------------------------------------------------------------------
  function showToast(title, message = '', type = 'success') {
    if (!els.toastStack) return;
    const iconName = type === 'danger' ? 'i-alert' : type === 'info' ? 'i-info' : 'i-check';
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('role', type === 'danger' ? 'alert' : 'status');
    toast.innerHTML = `
      <span class="toast-icon">${icon(iconName)}</span>
      <div class="toast-body">
        <strong>${escapeHtml(title)}</strong>
        ${message ? `<span>${escapeHtml(message)}</span>` : ''}
      </div>`;
    els.toastStack.appendChild(toast);
    while (els.toastStack.children.length > 3) els.toastStack.firstElementChild.remove();
    window.setTimeout(() => {
      toast.classList.add('out');
      window.setTimeout(() => toast.remove(), 280);
    }, 3600);
  }

  // ------------------------------------------------------------------------
  // Modal helpers
  // ------------------------------------------------------------------------
  function getOpenModals() {
    return $$('.modal-backdrop').filter((modal) => !modal.hidden);
  }

  function getTopmostModal() {
    const open = getOpenModals();
    return open.length ? open[open.length - 1] : null;
  }

  function openModal(modal, focusTarget) {
    if (!modal) return;
    state.lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    window.requestAnimationFrame(() => {
      if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    });
  }

  function closeModal(modal) {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    if (modal === els.confirmModal) state.confirmCallback = null;
    const anyOpen = getOpenModals().length > 0;
    if (!anyOpen) {
      document.body.classList.remove('modal-open');
      if (state.lastFocused && document.contains(state.lastFocused)) {
        state.lastFocused.focus({ preventScroll: true });
      }
      state.lastFocused = null;
    }
  }

  // ------------------------------------------------------------------------
  // Form validation helpers
  // ------------------------------------------------------------------------
  function clearFormErrors(form, formErrorEl) {
    $$('.invalid', form).forEach((field) => {
      field.classList.remove('invalid');
      field.removeAttribute('aria-invalid');
    });
    $$('.field-error', form).forEach((errorEl) => {
      errorEl.hidden = true;
      errorEl.textContent = '';
    });
    if (formErrorEl) {
      formErrorEl.hidden = true;
      formErrorEl.innerHTML = '';
    }
  }

  function showFormErrors(form, formErrorEl, errors) {
    clearFormErrors(form, formErrorEl);
    let firstInvalid = null;

    Object.entries(errors).forEach(([fieldId, message]) => {
      const field = document.getElementById(fieldId);
      if (field) {
        field.classList.add('invalid');
        field.setAttribute('aria-invalid', 'true');
        if (!firstInvalid) firstInvalid = field;
      }
      const errorEl = document.getElementById(`${fieldId}Error`);
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = false;
      }
    });

    if (formErrorEl) {
      formErrorEl.innerHTML = `${icon('i-alert')}<span>Periksa kembali data yang ditandai sebelum menyimpan.</span>`;
      formErrorEl.hidden = false;
    }
    if (firstInvalid) firstInvalid.focus();
  }

  function bindLiveErrorClearing(form, formErrorEl) {
    form.addEventListener('input', (event) => {
      const target = event.target;
      if (target && target.classList && target.classList.contains('invalid')) {
        target.classList.remove('invalid');
        target.removeAttribute('aria-invalid');
        const errorEl = document.getElementById(`${target.id}Error`);
        if (errorEl) errorEl.hidden = true;
      }
      if (formErrorEl) formErrorEl.hidden = true;
    });
  }

  function attachMoneyInput(input) {
    input.addEventListener('input', () => {
      input.value = formatRupiahInput(input.value);
    });
  }

  // ------------------------------------------------------------------------
  // Transaction modal
  // ------------------------------------------------------------------------
  function setTxFormType(type, preselectedCategory) {
    const safeType = type === 'expense' ? 'expense' : 'income';
    state.txFormType = safeType;
    els.txFormType.value = safeType;

    $$('.type-option', els.txForm).forEach((button) => {
      const active = button.dataset.txType === safeType;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });

    const categories = categoriesForType(safeType);
    if (preselectedCategory && !categories.includes(preselectedCategory)) categories.push(preselectedCategory);
    els.txFormCategory.innerHTML = categories
      .map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`)
      .join('');
    els.txFormCategory.value = preselectedCategory && categories.includes(preselectedCategory)
      ? preselectedCategory
      : categories[0];
  }

  function openTxModal(transaction = null) {
    state.editingTxId = transaction ? transaction.id : null;
    els.txForm.reset();
    clearFormErrors(els.txForm, els.txFormError);

    els.txFormId.value = transaction ? transaction.id : '';
    els.txModalTitle.textContent = transaction ? 'Edit Transaksi' : 'Catat Transaksi';
    els.txModalEyebrow.textContent = transaction ? 'Perbarui Catatan' : 'Buku Kas';
    els.txSubmitBtn.innerHTML = `${icon('i-check')} ${transaction ? 'Simpan Perubahan' : 'Simpan Transaksi'}`;

    setTxFormType(transaction ? transaction.type : 'income', transaction ? transaction.category : undefined);
    els.txFormDate.value = transaction ? transaction.date : todayISO();
    els.txFormAmount.value = transaction ? formatRupiahInput(String(transaction.amount)) : '';
    els.txFormDesc.value = transaction ? transaction.description : '';
    els.txFormMethod.value = transaction && PAYMENT_METHODS.includes(transaction.method) ? transaction.method : 'Transfer Bank';

    openModal(els.txModal, els.txFormDesc);
  }

  function handleTxSubmit(event) {
    event.preventDefault();
    const type = state.txFormType === 'expense' ? 'expense' : 'income';
    const date = els.txFormDate.value;
    const amount = parseRupiah(els.txFormAmount.value);
    const description = els.txFormDesc.value.trim().replace(/\s+/g, ' ');
    const category = els.txFormCategory.value || categoriesForType(type)[0];
    const method = PAYMENT_METHODS.includes(els.txFormMethod.value) ? els.txFormMethod.value : 'Tunai';
    const errors = {};

    if (!isValidISODate(date)) errors.txFormDate = 'Tanggal transaksi wajib diisi.';
    if (!amount || amount <= 0) errors.txFormAmount = 'Nominal harus lebih dari Rp 0.';
    else if (amount > 999999999999) errors.txFormAmount = 'Nominal melebihi batas yang didukung.';
    if (description.length < 3) errors.txFormDesc = 'Keterangan minimal 3 karakter.';

    if (Object.keys(errors).length) {
      showFormErrors(els.txForm, els.txFormError, errors);
      return;
    }

    const payload = { type, date, amount, description, category, method };
    let title;
    let message;

    if (state.editingTxId) {
      const existing = state.transactions.find((tx) => tx.id === state.editingTxId);
      if (!existing) {
        closeModal(els.txModal);
        showToast('Transaksi tidak ditemukan', 'Data mungkin sudah dihapus sebelumnya.', 'danger');
        renderAll();
        return;
      }
      Object.assign(existing, payload);
      title = 'Transaksi diperbarui';
      message = `${description} · ${formatRupiah(amount)}`;
    } else {
      state.transactions.unshift({ id: uid('trx'), createdAt: Date.now(), ...payload });
      title = 'Transaksi berhasil dicatat';
      message = `${description} · ${formatRupiah(amount)}`;
    }

    saveTransactions();

    // Tampilkan transaksi yang baru disimpan pada filter buku kas.
    state.filters.tx = { search: '', type: 'all', category: 'all', month: monthKeyOf(date) };
    els.txSearch.value = '';

    closeModal(els.txModal);
    renderAll();
    showToast(title, message, 'success');
  }

  function requestDeleteTransaction(id) {
    const transaction = state.transactions.find((tx) => tx.id === id);
    if (!transaction) return;
    askConfirm({
      title: 'Hapus transaksi ini?',
      text: `"${transaction.description}" sebesar ${formatRupiah(transaction.amount)} akan dihapus permanen dan tidak dapat dikembalikan.`,
      confirmLabel: 'Ya, Hapus',
      onConfirm: () => {
        state.transactions = state.transactions.filter((tx) => tx.id !== id);
        saveTransactions();
        renderAll();
        showToast('Transaksi dihapus', transaction.description, 'info');
      }
    });
  }

  function requestDeleteAllTransactions() {
    const count = state.transactions.length;
    if (!count) {
      showToast('Tidak ada transaksi', 'Belum ada transaksi yang dapat dihapus.', 'info');
      return;
    }
    const totals = totalsOf(state.transactions);
    askConfirm({
      title: 'Hapus semua transaksi?',
      text: `Seluruh ${count} transaksi (pemasukan ${formatRupiah(totals.income)}, pengeluaran ${formatRupiah(totals.expense)}) akan dihapus permanen dari buku kas. Tindakan ini tidak dapat dikembalikan dan tidak memengaruhi jadwal keberangkatan.`,
      confirmLabel: 'Ya, Hapus Semua',
      onConfirm: () => {
        state.transactions = [];
        saveTransactions();
        state.filters.tx = { search: '', type: 'all', category: 'all', month: currentMonthKey() };
        renderAll();
        showToast('Semua transaksi dihapus', `${count} transaksi telah dihapus permanen dari buku kas.`, 'info');
      }
    });
  }

  // ------------------------------------------------------------------------
  // Quick departure modal (dashboard)
  // ------------------------------------------------------------------------
  function openDepartureModal() {
    els.departureForm.reset();
    clearFormErrors(els.departureForm, els.departureFormError);
    els.depDate.value = todayISO();
    openModal(els.departureModal, els.depDate);
  }

  function handleDepartureSubmit(event) {
    event.preventDefault();
    const date = els.depDate.value;
    const driver = els.depDriver.value.trim().replace(/\s+/g, ' ');
    const plate = els.depPlate.value.trim().replace(/\s+/g, ' ').toUpperCase();
    const commissionRaw = els.depCommission.value.trim();
    const commission = parseRupiah(commissionRaw);
    const errors = {};

    if (!isValidISODate(date)) errors.depDate = 'Tanggal keberangkatan wajib diisi.';
    if (driver.length < 2) errors.depDriver = 'Nama sopir minimal 2 karakter.';
    if (plate.length < 3) errors.depPlate = 'Nomor polisi wajib diisi.';
    if (!commissionRaw) errors.depCommission = 'Komisi wajib diisi.';
    else if (commission > 999999999999) errors.depCommission = 'Komisi melebihi batas yang didukung.';

    if (Object.keys(errors).length) {
      showFormErrors(els.departureForm, els.departureFormError, errors);
      return;
    }

    const preset = FLEET_PRESETS.find((fleet) => fleet.plate.toUpperCase() === plate);
    const today = todayISO();
    const schedule = {
      id: uid('sch'),
      createdAt: Date.now(),
      date,
      time: '08:00',
      origin: '-',
      destination: '-',
      vehicle: preset ? preset.name : '-',
      plate,
      driver,
      capacity: preset ? preset.capacity : 14,
      passengers: 0,
      price: 0,
      commission,
      status: date < today ? 'selesai' : 'menunggu',
      notes: ''
    };

    state.schedules.unshift(schedule);
    saveSchedules();

    // Tampilkan jadwal yang baru disimpan tanpa filter yang menyembunyikannya.
    state.filters.schedule = { search: '', status: 'all', period: 'all' };
    els.scheduleSearch.value = '';
    els.schedulePeriod.value = 'all';

    closeModal(els.departureModal);
    renderAll();
    showToast(
      'Keberangkatan ditambahkan',
      `${driver} · ${plate} · ${formatDateShort(date)} · Komisi ${formatRupiah(commission)}`,
      'success'
    );
  }

  // ------------------------------------------------------------------------
  // Schedule modal
  // ------------------------------------------------------------------------
  function openScheduleModal(schedule = null) {
    state.editingScheduleId = schedule ? schedule.id : null;
    els.scheduleForm.reset();
    clearFormErrors(els.scheduleForm, els.scheduleFormError);

    els.schId.value = schedule ? schedule.id : '';
    els.scheduleModalTitle.textContent = schedule ? 'Edit Jadwal Keberangkatan' : 'Tambah Jadwal Keberangkatan';
    els.scheduleModalEyebrow.textContent = schedule ? 'Perbarui Jadwal' : 'Operasional';
    els.scheduleSubmitBtn.innerHTML = `${icon('i-check')} ${schedule ? 'Simpan Perubahan' : 'Simpan Jadwal'}`;

    els.schDate.value = schedule ? schedule.date : shiftDate(1);
    els.schTime.value = schedule ? schedule.time : '07:30';
    els.schOrigin.value = schedule ? schedule.origin : '';
    els.schDestination.value = schedule ? schedule.destination : '';
    els.schVehicle.value = schedule ? schedule.vehicle : '';
    els.schPlate.value = schedule ? schedule.plate : '';
    els.schDriver.value = schedule ? schedule.driver : '';
    els.schCapacity.value = schedule ? schedule.capacity : '14';
    els.schPassengers.value = schedule ? schedule.passengers : '0';
    els.schPrice.value = schedule ? formatRupiahInput(String(schedule.price)) : '150.000';
    els.schStatus.value = schedule ? schedule.status : 'menunggu';
    els.schCommission.value = schedule && schedule.commission ? formatRupiahInput(String(schedule.commission)) : '';
    els.schNotes.value = schedule ? schedule.notes : '';

    openModal(els.scheduleModal, els.schOrigin);
  }

  function applyFleetPreset() {
    const typed = els.schVehicle.value.trim().toLowerCase();
    if (!typed) return;
    const preset = FLEET_PRESETS.find((fleet) => fleet.name.toLowerCase() === typed);
    if (!preset) return;

    els.schPlate.value = preset.plate;
    els.schCapacity.value = String(preset.capacity);
    const passengers = Number(els.schPassengers.value);
    if (Number.isFinite(passengers) && passengers > preset.capacity) {
      els.schPassengers.value = String(preset.capacity);
    }
  }

  function handleScheduleSubmit(event) {
    event.preventDefault();

    const date = els.schDate.value;
    const time = els.schTime.value;
    const origin = els.schOrigin.value.trim().replace(/\s+/g, ' ');
    const destination = els.schDestination.value.trim().replace(/\s+/g, ' ');
    const vehicle = els.schVehicle.value.trim().replace(/\s+/g, ' ');
    const plate = els.schPlate.value.trim().replace(/\s+/g, ' ').toUpperCase();
    const driver = els.schDriver.value.trim().replace(/\s+/g, ' ');
    const capacity = Number(els.schCapacity.value);
    const passengers = Number(els.schPassengers.value);
    const price = parseRupiah(els.schPrice.value);
    const commissionRaw = els.schCommission.value.trim();
    const commission = parseRupiah(commissionRaw);
    const status = STATUS_META[els.schStatus.value] ? els.schStatus.value : 'menunggu';
    const notes = els.schNotes.value.trim().replace(/\s+/g, ' ');
    const errors = {};

    if (!isValidISODate(date)) errors.schDate = 'Tanggal keberangkatan wajib diisi.';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) errors.schTime = 'Jam keberangkatan wajib diisi.';
    if (origin.length < 2) errors.schOrigin = 'Titik jemput minimal 2 karakter.';
    if (destination.length < 2) errors.schDestination = 'Tujuan minimal 2 karakter.';
    else if (origin && destination && origin.toLowerCase() === destination.toLowerCase()) {
      errors.schDestination = 'Tujuan harus berbeda dari titik jemput.';
    }
    if (vehicle.length < 2) errors.schVehicle = 'Nama armada wajib diisi.';
    if (plate.length < 3) errors.schPlate = 'Nomor polisi wajib diisi.';
    if (driver.length < 2) errors.schDriver = 'Nama driver atau kru wajib diisi.';

    const validCapacity = Number.isInteger(capacity) && capacity >= 1 && capacity <= 40;
    if (!validCapacity) errors.schCapacity = 'Kapasitas harus bilangan bulat 1–40 kursi.';

    if (!Number.isInteger(passengers) || passengers < 0) {
      errors.schPassengers = 'Jumlah penumpang tidak valid.';
    } else if (validCapacity && passengers > capacity) {
      errors.schPassengers = `Penumpang (${passengers}) tidak boleh melebihi kapasitas (${capacity} kursi).`;
    }

    if (!price || price <= 0) errors.schPrice = 'Tarif harus lebih dari Rp 0.';
    else if (price > 999999999999) errors.schPrice = 'Tarif melebihi batas yang didukung.';
    if (commissionRaw && commission > 999999999999) errors.schCommission = 'Komisi melebihi batas yang didukung.';

    if (Object.keys(errors).length) {
      showFormErrors(els.scheduleForm, els.scheduleFormError, errors);
      return;
    }

    const payload = { date, time, origin, destination, vehicle, plate, driver, capacity, passengers, price, commission, status, notes };
    let title;
    let message;

    if (state.editingScheduleId) {
      const existing = state.schedules.find((schedule) => schedule.id === state.editingScheduleId);
      if (!existing) {
        closeModal(els.scheduleModal);
        showToast('Jadwal tidak ditemukan', 'Data mungkin sudah dihapus sebelumnya.', 'danger');
        renderAll();
        return;
      }
      Object.assign(existing, payload);
      title = 'Jadwal diperbarui';
      message = `${origin} → ${destination} · ${formatDateShort(date)} pukul ${formatTime(time)} WIB`;
    } else {
      state.schedules.unshift({ id: uid('sch'), createdAt: Date.now(), ...payload });
      title = 'Jadwal berhasil ditambahkan';
      message = `${origin} → ${destination} · ${formatDateShort(date)} pukul ${formatTime(time)} WIB`;
    }

    saveSchedules();

    // Tampilkan jadwal yang baru disimpan tanpa filter yang menyembunyikannya.
    state.filters.schedule = { search: '', status: 'all', period: 'all' };
    els.scheduleSearch.value = '';
    els.schedulePeriod.value = 'all';

    closeModal(els.scheduleModal);
    renderAll();
    showToast(title, message, 'success');
  }

  function requestDeleteSchedule(id) {
    const schedule = state.schedules.find((item) => item.id === id);
    if (!schedule) return;
    askConfirm({
      title: 'Hapus jadwal keberangkatan?',
      text: `Jadwal ${schedule.origin} → ${schedule.destination} pada ${formatDateShort(schedule.date)} pukul ${formatTime(schedule.time)} WIB akan dihapus permanen.`,
      confirmLabel: 'Ya, Hapus',
      onConfirm: () => {
        state.schedules = state.schedules.filter((item) => item.id !== id);
        saveSchedules();
        renderAll();
        showToast('Jadwal dihapus', `${schedule.origin} → ${schedule.destination} · ${formatDateShort(schedule.date)}`, 'info');
      }
    });
  }

  // ------------------------------------------------------------------------
  // Confirmation modal
  // ------------------------------------------------------------------------
  function askConfirm({ title, text, confirmLabel = 'Ya, Hapus', onConfirm }) {
    els.confirmTitle.textContent = title;
    els.confirmText.textContent = text;
    els.confirmBtn.innerHTML = `${icon('i-trash')} ${escapeHtml(confirmLabel)}`;
    state.confirmCallback = onConfirm;
    openModal(els.confirmModal, els.confirmBtn);
  }

  // ------------------------------------------------------------------------
  // Quick status change
  // ------------------------------------------------------------------------
  function handleQuickStatus(select) {
    const schedule = state.schedules.find((item) => item.id === select.dataset.id);
    if (!schedule) return;
    const newStatus = STATUS_META[select.value] ? select.value : schedule.status;
    if (newStatus === schedule.status) return;
    schedule.status = newStatus;
    saveSchedules();
    renderAll();
    showToast(
      'Status jadwal diperbarui',
      `${schedule.origin} → ${schedule.destination} kini ${STATUS_META[newStatus].label.toLowerCase()}.`,
      'success'
    );
  }

  // ------------------------------------------------------------------------
  // CSV export
  // ------------------------------------------------------------------------
  function exportTransactionsCsv() {
    const list = getFilteredTransactions();
    if (!list.length) {
      showToast('Tidak ada data untuk diekspor', 'Ubah filter agar terdapat transaksi yang bisa diunduh.', 'danger');
      return;
    }
    const csvCell = (value) => {
      let text = String(value ?? '');
      // Cegah teks dibaca sebagai formula oleh aplikasi spreadsheet.
      if (/^[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const header = ['Tanggal', 'Jenis', 'Keterangan', 'Kategori', 'Metode Pembayaran', 'Nominal (Rp)'];
    const rows = list.map((tx) => [
      tx.date,
      tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
      tx.description,
      tx.category,
      tx.method,
      tx.amount
    ]);
    const csv = '\uFEFF' + [header, ...rows]
      .map((row) => row.map((value, column) => (column === 5 && typeof value === 'number' ? `"${value}"` : csvCell(value))).join(';'))
      .join('\r\n');

    try {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `keuangan-labuhanraya-${todayISO()}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('Ekspor CSV berhasil', `${list.length} transaksi diunduh sesuai filter yang aktif.`, 'success');
    } catch (error) {
      showToast('Ekspor gagal', 'Browser tidak dapat membuat file CSV saat ini.', 'danger');
    }
  }

  // ------------------------------------------------------------------------
  // Sidebar + view navigation
  // ------------------------------------------------------------------------
  function openSidebar() {
    document.body.classList.add('sidebar-open');
    els.menuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeSidebar() {
    document.body.classList.remove('sidebar-open');
    els.menuBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleSidebar() {
    if (document.body.classList.contains('sidebar-open')) closeSidebar();
    else openSidebar();
  }

  function switchView(view, options = {}) {
    const { updateHash = true } = options;
    const nextView = VIEWS.includes(view) ? view : 'dashboard';
    state.view = nextView;

    els.views.forEach((section) => {
      section.classList.toggle('active', section.id === `view-${nextView}`);
    });

    els.navItems.forEach((button) => {
      const active = button.dataset.view === nextView;
      button.classList.toggle('active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });

    document.title = `${VIEW_TITLES[nextView]} · PT Labuhanraya Putra Sejati`;

    if (updateHash) {
      try {
        window.history.replaceState(null, '', `#${nextView}`);
      } catch (error) {
        /* abaikan jika browser membatasi perubahan hash */
      }
    }

    closeSidebar();
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------------------
  // Event handlers
  // ------------------------------------------------------------------------
  function handleDocumentClick(event) {
    const closeButton = event.target.closest('[data-close-modal]');
    if (closeButton) {
      const modal = closeButton.closest('.modal-backdrop');
      if (modal) closeModal(modal);
      return;
    }

    const gotoButton = event.target.closest('[data-goto]');
    if (gotoButton) {
      switchView(gotoButton.dataset.goto);
      return;
    }

    const actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;

    const { action, id } = actionEl.dataset;
    switch (action) {
      case 'new-transaction':
        openTxModal();
        break;
      case 'edit-transaction': {
        const transaction = state.transactions.find((tx) => tx.id === id);
        if (transaction) openTxModal(transaction);
        break;
      }
      case 'delete-transaction':
        requestDeleteTransaction(id);
        break;
      case 'clear-all-transactions':
        requestDeleteAllTransactions();
        break;
      case 'new-departure':
        openDepartureModal();
        break;
      case 'new-schedule':
        openScheduleModal();
        break;
      case 'edit-schedule': {
        const schedule = state.schedules.find((item) => item.id === id);
        if (schedule) openScheduleModal(schedule);
        break;
      }
      case 'delete-schedule':
        requestDeleteSchedule(id);
        break;
      case 'reset-tx-filter':
        resetTxFilters();
        break;
      case 'reset-schedule-filter':
        resetScheduleFilters();
        break;
      default:
        break;
    }
  }

  function handleKeydown(event) {
    if (event.key === 'Escape') {
      const topModal = getTopmostModal();
      if (topModal) {
        closeModal(topModal);
        return;
      }
      if (document.body.classList.contains('sidebar-open')) {
        closeSidebar();
        els.menuBtn.focus();
      }
      return;
    }

    if (event.key === 'Tab') {
      const topModal = getTopmostModal();
      if (!topModal) return;
      const focusable = $$('button:not([disabled]), [href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])', topModal)
        .filter((el) => el.offsetParent !== null);
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!topModal.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }

  function bindEvents() {
    // Navigasi utama
    els.navItems.forEach((button) => {
      button.addEventListener('click', () => switchView(button.dataset.view));
    });

    // Sidebar mobile
    els.menuBtn.addEventListener('click', toggleSidebar);
    els.sidebarOverlay.addEventListener('click', closeSidebar);

    // Tombol notifikasi -> jadwal akan datang
    els.notifBtn.addEventListener('click', () => {
      state.filters.schedule = { search: '', status: 'all', period: 'upcoming' };
      els.scheduleSearch.value = '';
      els.schedulePeriod.value = 'upcoming';
      switchView('jadwal');
      renderStatusChips();
      renderScheduleTable();
      const count = getUpcomingSchedules().length;
      if (count > 0) showToast('Jadwal mendatang', `${count} jadwal aktif siap berangkat.`, 'info');
    });

    // Rentang grafik arus kas
    els.chartMonthButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const months = Number(button.dataset.chartMonths);
        if (![3, 6].includes(months) || months === state.chartMonths) return;
        state.chartMonths = months;
        syncChartToggles();
        els.dashChart.innerHTML = cashflowChartHtml(monthlySeries(months));
        els.financeChart.innerHTML = cashflowChartHtml(monthlySeries(months));
      });
    });

    // Delegasi klik global (aksi CRUD, navigasi cepat, tutup modal)
    document.addEventListener('click', handleDocumentClick);
    document.addEventListener('keydown', handleKeydown);

    // Tutup modal lewat klik backdrop
    els.modalBackdrops.forEach((modal) => {
      modal.addEventListener('click', (event) => {
        if (event.target === modal) closeModal(modal);
      });
    });

    // Form transaksi
    els.txForm.addEventListener('submit', handleTxSubmit);
    els.txForm.addEventListener('click', (event) => {
      const typeButton = event.target.closest('.type-option');
      if (!typeButton) return;
      const nextType = typeButton.dataset.txType;
      if (nextType === state.txFormType) return;
      setTxFormType(nextType);
      if (els.txFormError) els.txFormError.hidden = true;
    });
    bindLiveErrorClearing(els.txForm, els.txFormError);
    attachMoneyInput(els.txFormAmount);

    // Form tambah keberangkatan cepat (dashboard)
    els.departureForm.addEventListener('submit', handleDepartureSubmit);
    bindLiveErrorClearing(els.departureForm, els.departureFormError);
    attachMoneyInput(els.depCommission);
    els.depPlate.addEventListener('input', () => {
      const caret = els.depPlate.selectionStart;
      els.depPlate.value = els.depPlate.value.toUpperCase();
      if (typeof caret === 'number') {
        try { els.depPlate.setSelectionRange(caret, caret); } catch (error) { /* abaikan */ }
      }
    });

    // Form jadwal
    els.scheduleForm.addEventListener('submit', handleScheduleSubmit);
    bindLiveErrorClearing(els.scheduleForm, els.scheduleFormError);
    attachMoneyInput(els.schPrice);
    attachMoneyInput(els.schCommission);
    els.schVehicle.addEventListener('input', applyFleetPreset);
    els.schPlate.addEventListener('input', () => {
      const caret = els.schPlate.selectionStart;
      els.schPlate.value = els.schPlate.value.toUpperCase();
      if (typeof caret === 'number') {
        try { els.schPlate.setSelectionRange(caret, caret); } catch (error) { /* abaikan */ }
      }
    });

    // Konfirmasi hapus
    els.confirmBtn.addEventListener('click', () => {
      const callback = state.confirmCallback;
      state.confirmCallback = null;
      closeModal(els.confirmModal);
      if (typeof callback === 'function') callback();
    });

    // Filter keuangan
    els.txSearch.addEventListener('input', () => {
      state.filters.tx.search = els.txSearch.value;
      renderFinanceTable();
    });
    els.txType.addEventListener('change', () => {
      state.filters.tx.type = els.txType.value;
      const allowed = categoriesForType(state.filters.tx.type);
      if (state.filters.tx.category !== 'all' && !allowed.includes(state.filters.tx.category)) {
        state.filters.tx.category = 'all';
      }
      populateTxFilters();
      renderFinanceTable();
    });
    els.txCategory.addEventListener('change', () => {
      state.filters.tx.category = els.txCategory.value;
      renderFinanceTable();
    });
    els.txMonth.addEventListener('change', () => {
      state.filters.tx.month = els.txMonth.value;
      els.financeKpis.innerHTML = buildKpiCards(state.filters.tx.month, 'fin')
        .map((kpi, index) => kpiCardHtml(kpi, index, 'fin'))
        .join('');
      renderFinanceCategories();
      renderFinanceTable();
    });
    els.txResetBtn.addEventListener('click', resetTxFilters);
    els.exportCsvBtn.addEventListener('click', exportTransactionsCsv);

    // Filter & aksi jadwal
    els.scheduleSearch.addEventListener('input', () => {
      state.filters.schedule.search = els.scheduleSearch.value;
      renderScheduleTable();
    });
    els.schedulePeriod.addEventListener('change', () => {
      state.filters.schedule.period = els.schedulePeriod.value;
      renderScheduleTable();
    });
    els.scheduleStatusChips.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-status-filter]');
      if (!chip) return;
      state.filters.schedule.status = chip.dataset.statusFilter;
      renderStatusChips();
      renderScheduleTable();
      const activeChip = $('.chip.active', els.scheduleStatusChips);
      if (activeChip) activeChip.focus();
    });
    els.scheduleBody.addEventListener('change', (event) => {
      const select = event.target.closest('[data-action="quick-status"]');
      if (select) handleQuickStatus(select);
    });

    // Perubahan hash manual dari browser
    window.addEventListener('hashchange', () => {
      const hashView = window.location.hash.replace('#', '');
      if (VIEWS.includes(hashView) && hashView !== state.view) {
        switchView(hashView, { updateHash: false });
      }
    });

    // Tutup sidebar saat layar melebar ke desktop
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024 && document.body.classList.contains('sidebar-open')) closeSidebar();
    });
  }

  // ------------------------------------------------------------------------
  // Element cache + init
  // ------------------------------------------------------------------------
  function cacheEls() {
    const idMap = {
      sidebar: 'sidebar',
      sidebarOverlay: 'sidebarOverlay',
      menuBtn: 'menuBtn',
      todayLabel: 'todayLabel',
      yearNow: 'yearNow',
      navScheduleCount: 'navScheduleCount',
      notifBtn: 'notifBtn',
      notifBadge: 'notifBadge',

      dashGreeting: 'dashGreeting',
      dashSub: 'dashSub',
      dashKpis: 'dashKpis',
      dashChart: 'dashChart',
      dashUpcoming: 'dashUpcoming',
      dashTxBody: 'dashTxBody',
      dashCatPeriod: 'dashCatPeriod',
      dashCategories: 'dashCategories',

      scheduleStats: 'scheduleStats',
      scheduleStatusChips: 'scheduleStatusChips',
      scheduleSearch: 'scheduleSearch',
      schedulePeriod: 'schedulePeriod',
      scheduleBody: 'scheduleBody',
      scheduleCount: 'scheduleCount',

      financeKpis: 'financeKpis',
      financeChart: 'financeChart',
      financeCatPeriod: 'financeCatPeriod',
      financeCategories: 'financeCategories',
      txSearch: 'txSearch',
      txType: 'txType',
      txCategory: 'txCategory',
      txMonth: 'txMonth',
      txBody: 'txBody',
      txCount: 'txCount',
      txFilteredTotal: 'txFilteredTotal',
      txResetBtn: 'txResetBtn',
      txClearAllBtn: 'txClearAllBtn',
      exportCsvBtn: 'exportCsvBtn',

      txModal: 'txModal',
      txForm: 'txForm',
      txModalTitle: 'txModalTitle',
      txModalEyebrow: 'txModalEyebrow',
      txFormId: 'txFormId',
      txFormType: 'txFormType',
      txFormDate: 'txFormDate',
      txFormAmount: 'txFormAmount',
      txFormDesc: 'txFormDesc',
      txFormCategory: 'txFormCategory',
      txFormMethod: 'txFormMethod',
      txSubmitBtn: 'txSubmitBtn',
      txFormError: 'txFormError',

      scheduleModal: 'scheduleModal',
      scheduleForm: 'scheduleForm',
      scheduleModalTitle: 'scheduleModalTitle',
      scheduleModalEyebrow: 'scheduleModalEyebrow',
      schId: 'schId',
      schDate: 'schDate',
      schTime: 'schTime',
      schOrigin: 'schOrigin',
      schDestination: 'schDestination',
      schVehicle: 'schVehicle',
      schPlate: 'schPlate',
      schDriver: 'schDriver',
      schCapacity: 'schCapacity',
      schPassengers: 'schPassengers',
      schPrice: 'schPrice',
      schStatus: 'schStatus',
      schCommission: 'schCommission',
      schNotes: 'schNotes',
      scheduleSubmitBtn: 'scheduleSubmitBtn',
      scheduleFormError: 'scheduleFormError',

      departureModal: 'departureModal',
      departureForm: 'departureForm',
      depDate: 'depDate',
      depDriver: 'depDriver',
      depPlate: 'depPlate',
      depCommission: 'depCommission',
      departureFormError: 'departureFormError',

      confirmModal: 'confirmModal',
      confirmTitle: 'confirmTitle',
      confirmText: 'confirmText',
      confirmBtn: 'confirmBtn',

      fleetList: 'fleetList',
      originList: 'originList',
      destinationList: 'destinationList',
      driverList: 'driverList',
      toastStack: 'toastStack'
    };

    Object.entries(idMap).forEach(([key, id]) => {
      els[key] = document.getElementById(id);
    });

    els.navItems = $$('.nav-item');
    els.views = $$('.view');
    els.modalBackdrops = $$('.modal-backdrop');
    els.chartMonthButtons = $$('[data-chart-months]');
    els.datalistsPopulated = false;
  }

  function init() {
    cacheEls();

    const now = new Date();
    if (els.yearNow) els.yearNow.textContent = String(now.getFullYear());
    if (els.todayLabel) els.todayLabel.textContent = formatDateLong(todayISO());

    state.filters.tx.month = currentMonthKey();

    loadData();
    bindEvents();
    renderAll();

    const hashView = window.location.hash.replace('#', '');
    switchView(VIEWS.includes(hashView) ? hashView : 'dashboard');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
