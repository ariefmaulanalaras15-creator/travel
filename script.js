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

  const INCOME_CATEGORIES = ['Tiket Penumpang', 'Sewa Armada', 'Paket Wisata', 'Komisi Keberangkatan', 'Pendapatan Lain'];
  const COMMISSION_CATEGORY = 'Komisi Keberangkatan';

  const EXPENSE_BREAKDOWN_COLORS = ['#D69A3E', '#E2725B', '#3E7CB1', '#1A6B59', '#6FA9C9', '#9BA8A3'];

  // Rentang grafik arus kas harian.
  const CHART_RANGES = {
    week: { days: 7 },
    month: { days: 30 }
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
    chartRange: 'month',
    txFormType: 'income',
    editingTxId: null,
    editingScheduleId: null,
    confirmCallback: null,
    lastFocused: null,
    filters: {
      tx: { search: '', type: 'all', category: 'all', month: '' },
      schedule: { search: '', period: 'all' }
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

  function shiftISODate(iso, days) {
    const date = parseISODate(iso);
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }

  function formatWeekdayDateShort(iso) {
    const d = parseISODate(iso);
    return `${DAY_NAMES[d.getDay()].slice(0, 3)}, ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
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

    const add = (date, type, description, category, amount) => {
      seeds.push({
        id: `trx-seed-${++counter}`,
        createdAt: ++createdAt,
        date, type, description, category, amount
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
      add(dateOfMonth(p.offset, 3), 'income', 'Tiket penumpang reguler', 'Tiket Penumpang', p.sales);
      add(dateOfMonth(p.offset, 4), 'expense', 'Pembelian BBM armada', '', p.fuel);
      add(dateOfMonth(p.offset, 8), 'expense', 'Gaji & honor kru', '', p.salary);
      add(dateOfMonth(p.offset, 12), 'income', 'Sewa armada rombongan', 'Sewa Armada', p.charter);
      add(dateOfMonth(p.offset, 17), 'expense', 'Perawatan berkala armada', '', p.maintenance);
      if (p.tour) add(dateOfMonth(p.offset, 19), 'income', 'Paket wisata keluarga', 'Paket Wisata', p.tour);
      add(dateOfMonth(p.offset, 22), 'expense', 'Tol, parkir & retribusi', '', p.toll);
      add(dateOfMonth(p.offset, 25), 'expense', 'Operasional kantor', '', p.office);
      add(dateOfMonth(p.offset, 27), 'income', 'Antar-jemput bandara', 'Paket Wisata', 1250000 + Math.abs(p.offset) * 150000);
    });

    const currentMonth = [
      [0, 'income', 'Tiket penumpang rute Labuhan Raya – Medan', 'Tiket Penumpang', 6480000],
      [1, 'expense', 'Pembelian BBM armada Hiace & Elf', '', 2850000],
      [2, 'income', 'Sewa armada rombongan – PT Sinar Jaya', 'Sewa Armada', 4500000],
      [3, 'income', 'Tiket penumpang rute Rantau Prapat – Medan', 'Tiket Penumpang', 4320000],
      [5, 'expense', 'Gaji & honor kru', '', 7500000],
      [6, 'expense', 'Tol, parkir & retribusi armada', '', 1150000],
      [8, 'income', 'Paket wisata & antar-jemput bandara', 'Paket Wisata', 1850000],
      [10, 'expense', 'Servis berkala Toyota Hiace', '', 2350000],
      [12, 'expense', 'Pembelian perlengkapan kantor', '', 1275000],
      [14, 'income', 'Tiket penumpang rute Medan – Kualanamu', 'Tiket Penumpang', 5760000],
      [16, 'expense', 'Premi asuransi kendaraan', '', 1800000],
      [18, 'income', 'Sewa armada study tour sekolah', 'Sewa Armada', 3200000],
      [20, 'expense', 'BBM operasional harian', '', 1950000]
    ];

    currentMonth.forEach(([daysAgo, type, description, category, amount]) => {
      add(dateThisMonthDaysAgo(daysAgo), type, description, category, amount);
    });

    return seeds;
  }

  function generateSeedSchedules() {
    let counter = 0;
    let createdAt = 1000;

    const add = (offset, plate, driver, commission) => ({
      id: `sch-seed-${++counter}`,
      createdAt: ++createdAt,
      date: shiftDate(offset),
      plate,
      driver,
      commission
    });

    return [
      add(0, 'B 7123 KJU', 'Sutrisno', 150000),
      add(1, 'B 7123 KJU', 'Sutrisno', 125000),
      add(2, 'B 1842 VFA', 'Ahmad Fauzi', 100000),
      add(3, 'B 7418 KJT', 'Dedi Kurniawan', 175000),
      add(5, 'B 9560 TQA', 'Rizky Pratama', 150000),
      add(7, 'B 7418 KJT', 'Bambang Wijaya', 135000),
      add(-1, 'B 7123 KJU', 'Sutrisno', 150000),
      add(-2, 'B 1842 VFA', 'Ahmad Fauzi', 95000),
      add(-4, 'B 9560 TQA', 'Rizky Pratama', 140000),
      add(-6, 'B 7123 KJU', 'Sutrisno', 120000),
      add(-9, 'B 7418 KJT', 'Dedi Kurniawan', 175000),
      add(-12, 'B 9560 TQA', 'Bambang Wijaya', 160000)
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
    const rawCategory = String((raw && raw.category) || '');
    return {
      id: String((raw && raw.id) || uid('trx')),
      createdAt: Number(raw && raw.createdAt) || Date.now(),
      date: isValidISODate(raw && raw.date) ? raw.date : todayISO(),
      type,
      description: String((raw && raw.description) || 'Transaksi tanpa keterangan'),
      // Kategori hanya dipakai untuk pemasukan; pengeluaran tidak berkategori.
      category: type === 'income'
        ? (INCOME_CATEGORIES.includes(rawCategory) ? rawCategory : 'Pendapatan Lain')
        : '',
      amount: Math.max(0, Math.round(Number(raw && raw.amount) || 0)),
      scheduleId: raw && raw.scheduleId ? String(raw.scheduleId) : ''
    };
  }

  function normalizeSchedule(raw) {
    return {
      id: String((raw && raw.id) || uid('sch')),
      createdAt: Number(raw && raw.createdAt) || Date.now(),
      date: isValidISODate(raw && raw.date) ? raw.date : todayISO(),
      plate: String((raw && raw.plate) || '-').trim().toUpperCase(),
      driver: String((raw && raw.driver) || '-').trim(),
      commission: Math.max(0, Math.round(Number(raw && raw.commission) || 0))
    };
  }

  // Komisi keberangkatan selalu tercatat sebagai satu transaksi pemasukan yang
  // terhubung ke jadwal lewat scheduleId.
  function syncScheduleCommissionTransaction(schedule) {
    const amount = Math.max(0, Math.round(Number(schedule && schedule.commission) || 0));
    const linked = state.transactions.find((tx) => tx.scheduleId === schedule.id);

    if (amount <= 0) {
      if (linked) state.transactions = state.transactions.filter((tx) => tx !== linked);
      return;
    }

    const description = `Komisi keberangkatan ${schedule.plate} – ${schedule.driver}`;
    if (linked) {
      linked.date = schedule.date;
      linked.type = 'income';
      linked.description = description;
      linked.amount = amount;
      return;
    }

    state.transactions.unshift({
      id: `trx-comm-${schedule.id}`,
      createdAt: Date.now(),
      date: schedule.date,
      type: 'income',
      description,
      category: COMMISSION_CATEGORY,
      amount,
      scheduleId: schedule.id
    });
  }

  function syncAllScheduleCommissions() {
    state.schedules.forEach(syncScheduleCommissionTransaction);
  }

  function loadData() {
    const storedTx = readStore(STORAGE_KEYS.transactions);
    const storedSch = readStore(STORAGE_KEYS.schedules);
    state.transactions = storedTx ? storedTx.map(normalizeTransaction) : generateSeedTransactions();
    state.schedules = storedSch ? storedSch.map(normalizeSchedule) : generateSeedSchedules();
    syncAllScheduleCommissions();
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

  // Seri harian untuk grafik arus kas: `days` hari terakhir termasuk hari ini.
  function dailySeries(days = 7) {
    const today = todayISO();
    const start = shiftISODate(today, -(days - 1));
    const byDate = new Map();
    state.transactions.forEach((tx) => {
      if (tx.date < start || tx.date > today) return;
      const entry = byDate.get(tx.date) || { income: 0, expense: 0 };
      if (tx.type === 'income') entry.income += tx.amount;
      else entry.expense += tx.amount;
      byDate.set(tx.date, entry);
    });

    const series = [];
    for (let i = 0; i < days; i++) {
      const date = shiftISODate(start, i);
      const d = parseISODate(date);
      const totals = byDate.get(date) || { income: 0, expense: 0 };
      series.push({
        key: date,
        date,
        // Label sumbu: tanggal singkat dd/MM.
        label: `${d.getDate()}/${d.getMonth() + 1}`,
        rangeLabel: formatDateLong(date),
        shortRange: formatWeekdayDateShort(date),
        isCurrent: date === today,
        income: totals.income,
        expense: totals.expense,
        net: totals.income - totals.expense
      });
    }
    return series;
  }

  function chartRangeConfig() {
    return CHART_RANGES[state.chartRange] || CHART_RANGES.month;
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
      .filter((s) => s.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0));
  }

  function sortSchedulesForDisplay(list) {
    const today = todayISO();
    const isUpcoming = (schedule) => schedule.date >= today;
    return [...list].sort((a, b) => {
      const aUpcoming = isUpcoming(a) ? 0 : 1;
      const bUpcoming = isUpcoming(b) ? 0 : 1;
      if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;
      if (aUpcoming === 0) {
        return a.date.localeCompare(b.date) || (b.createdAt || 0) - (a.createdAt || 0);
      }
      return b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0);
    });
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

  function chartBarHtml(value, kind, label, niceMax, periodTitle, periodShort) {
    if (!value || value <= 0) {
      return `<div class="cf-bar ${kind} zero" style="height:0" aria-hidden="true"></div>`;
    }
    const pct = Math.max((value / niceMax) * 100, 1.5);
    return `
      <div class="cf-bar ${kind}" style="height:${pct.toFixed(1)}%" title="${escapeHtml(label)} ${escapeHtml(periodTitle)}: ${formatRupiah(value)}">
        <span class="cf-tip"><b>${escapeHtml(label)}</b>${formatRupiah(value)}<em>${escapeHtml(periodShort)}</em></span>
      </div>`;
  }

  function cashflowChartHtml(series) {
    const totalIn = series.reduce((sum, item) => sum + item.income, 0);
    const totalOut = series.reduce((sum, item) => sum + item.expense, 0);
    if (totalIn === 0 && totalOut === 0) {
      return `<div class="chart-empty">${emptyStateHtml('i-receipt', 'Belum ada data arus kas', 'Transaksi pemasukan dan pengeluaran yang Anda catat akan tampil sebagai grafik di sini.')}</div>`;
    }

    const net = totalIn - totalOut;
    const peak = Math.max(...series.map((item) => Math.max(item.income, item.expense)), 1);
    const niceMax = niceCeil(peak);
    const dense = series.length > 10;
    const tickStep = 5;

    const groups = series.map((item, index) => {
      const showTick = !dense || index === 0 || (series.length - 1 - index) % tickStep === 0;
      return `
        <div class="cf-group${item.isCurrent ? ' current' : ''}">
          <div class="cf-bars">
            ${chartBarHtml(item.income, 'in', 'Pemasukan', niceMax, item.rangeLabel, item.shortRange)}
            ${chartBarHtml(item.expense, 'out', 'Pengeluaran', niceMax, item.rangeLabel, item.shortRange)}
          </div>
          <span class="cf-month${showTick ? ' cf-tick' : ''}">${escapeHtml(item.label)}</span>
        </div>`;
    }).join('');

    const ariaLabel = `Grafik arus kas ${series.length} hari terakhir. Total pemasukan ${formatRupiah(totalIn)}, total pengeluaran ${formatRupiah(totalOut)}, selisih ${formatRupiah(net)}.`;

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
          <div class="cf-cols${dense ? ' dense' : ''}">${groups}</div>
        </div>
      </div>
      <div class="chart-legend" aria-hidden="true">
        <span><i class="in"></i>Pemasukan</span>
        <span><i class="out"></i>Pengeluaran</span>
        <span class="legend-note">Arahkan kursor ke batang untuk detail</span>
      </div>`;
  }

  function syncChartToggles() {
    $$('[data-chart-range]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.chartRange === state.chartRange);
    });
  }

  // ------------------------------------------------------------------------
  // Category breakdown
  // ------------------------------------------------------------------------
  function expenseBreakdownHtml(expenses, contextLabel = '') {
    if (!expenses.length) {
      return emptyStateHtml('i-receipt', 'Belum ada pengeluaran', `Belum ada transaksi pengeluaran untuk ${contextLabel || 'periode ini'}.`);
    }
    const totals = new Map();
    expenses.forEach((tx) => {
      const label = String(tx.description || '').trim() || 'Pengeluaran lain';
      totals.set(label, (totals.get(label) || 0) + tx.amount);
    });
    const sorted = Array.from(totals.entries())
      .map(([label, amount]) => ({ label, amount }))
      .sort((a, b) => b.amount - a.amount);
    const total = sorted.reduce((sum, item) => sum + item.amount, 0) || 1;
    const rows = sorted.slice(0, 5);
    if (sorted.length > 5) {
      const rest = sorted.slice(5).reduce((sum, item) => sum + item.amount, 0);
      rows.push({ label: 'Pengeluaran lainnya', amount: rest });
    }

    return rows.map((item, index) => {
      const pct = (item.amount / total) * 100;
      const color = EXPENSE_BREAKDOWN_COLORS[index % EXPENSE_BREAKDOWN_COLORS.length];
      return `
        <div class="category-row">
          <div class="category-row-top">
            <span class="category-name">
              <span class="category-swatch" style="background:${color}"></span>
              <span title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>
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
    return `
      <button type="button" class="upcoming-item" data-action="edit-schedule" data-id="${escapeHtml(schedule.id)}" aria-label="Edit jadwal keberangkatan ${escapeHtml(schedule.plate)}, sopir ${escapeHtml(schedule.driver)}, ${escapeHtml(formatDateShort(schedule.date))}">
        <span class="upcoming-date${dateClass}" aria-hidden="true">
          <strong>${date.getDate()}</strong>
          <span>${MONTH_SHORT[date.getMonth()]}</span>
        </span>
        <span class="upcoming-info">
          <span class="upcoming-route"><span>${escapeHtml(schedule.plate)}</span></span>
          <span class="upcoming-meta">
            <span>${icon('i-user')}${escapeHtml(schedule.driver)}</span>
          </span>
        </span>
        <span class="upcoming-side">
          <span class="upcoming-commission-amount">${formatRupiah(commission)}</span>
          <span class="upcoming-commission-label">Komisi</span>
        </span>
      </button>`;
  }

  function getDashboardSchedules() {
    return sortSchedulesForDisplay(state.schedules);
  }

  function renderUpcoming() {
    const schedules = getDashboardSchedules();
    if (!schedules.length) {
      els.dashUpcoming.innerHTML = emptyStateHtml(
        'i-calendar',
        'Belum ada jadwal keberangkatan',
        'Tambahkan keberangkatan: tanggal, nomor polisi, nama sopir, dan komisi.',
        `<button type="button" class="btn btn-secondary btn-sm" data-action="new-departure">${icon('i-plus')} Tambah Keberangkatan</button>`
      );
      return;
    }
    els.dashUpcoming.innerHTML = schedules.map(upcomingItemHtml).join('');
  }

  function txCategoryHtml(tx) {
    if (tx.type === 'income' && tx.category) {
      return `<span class="category-tag">${escapeHtml(tx.category)}</span>`;
    }
    return '<span class="tx-category-empty" aria-label="Tanpa kategori">—</span>';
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
            </div>
          </div>
        </td>
        <td data-label="Kategori">${txCategoryHtml(tx)}</td>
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

    els.dashChart.innerHTML = cashflowChartHtml(dailySeries(chartRangeConfig().days));
    renderUpcoming();
    renderRecentTransactions();

    els.dashCatPeriod.textContent = formatMonthYear(currentMonthKey());
    const expenses = txOfMonth(currentMonthKey()).filter((tx) => tx.type === 'expense');
    els.dashCategories.innerHTML = expenseBreakdownHtml(expenses, 'bulan ini');
  }

  // ------------------------------------------------------------------------
  // Finance view
  // ------------------------------------------------------------------------
  function categoriesForType(type) {
    return type === 'expense' ? [] : [...INCOME_CATEGORIES];
  }

  function populateTxFilters() {
    const filter = state.filters.tx;

    if (filter.month !== 'all' && !/^\d{4}-\d{2}$/.test(filter.month)) {
      filter.month = currentMonthKey();
    }

    // Kategori hanya untuk pemasukan, jadi filter kategori disembunyikan saat
    // jenis transaksi yang dipilih adalah pengeluaran.
    const categoryOptions = categoriesForType(filter.type);
    if (filter.category !== 'all' && !categoryOptions.includes(filter.category)) {
      filter.category = 'all';
    }
    els.txCategory.innerHTML = `<option value="all">Semua Kategori</option>` +
      categoryOptions.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('');
    els.txCategory.value = filter.category;
    const categoryFilterWrap = els.txCategory.closest('.select-wrap');
    if (categoryFilterWrap) categoryFilterWrap.hidden = categoryOptions.length === 0;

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
        (tx.category && tx.category.toLowerCase().includes(query))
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
            </div>
          </div>
        </td>
        <td data-label="Kategori">${txCategoryHtml(tx)}</td>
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

    if (els.txClearAllBtn) els.txClearAllBtn.hidden = state.transactions.length === 0 && state.schedules.length === 0;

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
      els.txBody.innerHTML = `<tr class="empty-row"><td colspan="6" class="empty-cell">${empty}</td></tr>`;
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

  function todayTxItemHtml(tx) {
    const isIncome = tx.type === 'income';
    const safeDesc = escapeHtml(tx.description);
    const meta = isIncome ? (tx.category || 'Pemasukan') : 'Pengeluaran';
    return `
      <div class="today-item">
        <span class="tx-icon ${isIncome ? 'income' : 'expense'}" aria-hidden="true">${icon(isIncome ? 'i-arrow-down-left' : 'i-arrow-up-right')}</span>
        <div class="today-item-info">
          <strong title="${safeDesc}">${safeDesc}</strong>
          <span>${escapeHtml(meta)}</span>
        </div>
        <span class="today-item-amount ${isIncome ? 'income' : 'expense'}">${isIncome ? '+' : '−'}${formatRupiah(tx.amount)}</span>
        <button type="button" class="row-btn" data-action="edit-transaction" data-id="${escapeHtml(tx.id)}" title="Edit transaksi" aria-label="Edit transaksi ${safeDesc}">${icon('i-edit')}</button>
      </div>`;
  }

  // Kartu "Hari Ini" selalu memakai tanggal hari ini (tidak terpengaruh filter buku kas).
  function renderTodayFinance() {
    const today = todayISO();
    const list = sortTxDesc(state.transactions.filter((tx) => tx.date === today));
    const totals = totalsOf(list);
    const incomeCount = list.filter((tx) => tx.type === 'income').length;
    const expenseCount = list.length - incomeCount;
    const net = totals.income - totals.expense;
    const netText = net > 0
      ? `+${formatRupiah(net)}`
      : net < 0 ? `−${formatRupiah(Math.abs(net))}` : formatRupiah(0);
    const netNote = !list.length
      ? 'Belum ada transaksi'
      : `${net > 0 ? 'Surplus' : net < 0 ? 'Defisit' : 'Seimbang'} · ${list.length} transaksi`;

    els.todayPeriod.textContent = `Hari Ini · ${formatDateLong(today)}`;
    els.todaySummary.innerHTML = `
      <div class="today-stat income">
        <span class="today-stat-icon" aria-hidden="true">${icon('i-arrow-down-left')}</span>
        <div class="today-stat-info">
          <span class="today-stat-label">Pemasukan</span>
          <strong class="today-stat-value">${formatRupiah(totals.income)}</strong>
          <span class="today-stat-meta">${incomeCount > 0 ? `${incomeCount} transaksi` : 'Belum ada pemasukan'}</span>
        </div>
      </div>
      <div class="today-stat expense">
        <span class="today-stat-icon" aria-hidden="true">${icon('i-arrow-up-right')}</span>
        <div class="today-stat-info">
          <span class="today-stat-label">Pengeluaran</span>
          <strong class="today-stat-value">${formatRupiah(totals.expense)}</strong>
          <span class="today-stat-meta">${expenseCount > 0 ? `${expenseCount} transaksi` : 'Belum ada pengeluaran'}</span>
        </div>
      </div>
      <div class="today-stat net${net < 0 ? ' negative' : ''}">
        <span class="today-stat-icon" aria-hidden="true">${icon('i-coins')}</span>
        <div class="today-stat-info">
          <span class="today-stat-label">Selisih Hari Ini</span>
          <strong class="today-stat-value">${netText}</strong>
          <span class="today-stat-meta">${netNote}</span>
        </div>
      </div>`;

    els.todayListCount.textContent = list.length ? `${list.length} transaksi` : 'Belum ada transaksi';
    if (!list.length) {
      els.todayList.innerHTML = `<div class="today-empty">${emptyStateHtml(
        'i-wallet',
        'Belum ada transaksi hari ini',
        'Catat pemasukan atau pengeluaran hari ini agar arus kas harian terpantau.'
      )}</div>`;
      return;
    }
    els.todayList.innerHTML = list.map(todayTxItemHtml).join('');
  }

  function renderFinanceCategories() {
    const month = state.filters.tx.month;
    const list = month === 'all' ? state.transactions : txOfMonth(month);
    const contextLabel = month === 'all' ? 'semua periode' : formatMonthYear(month);
    els.financeCatPeriod.textContent = month === 'all' ? 'Semua Periode' : formatMonthYear(month);
    els.financeCategories.innerHTML = expenseBreakdownHtml(list.filter((tx) => tx.type === 'expense'), contextLabel);
  }

  function renderFinance() {
    populateTxFilters();
    syncTxFilterInputs();

    const selectedMonth = state.filters.tx.month;
    els.financeKpis.innerHTML = buildKpiCards(selectedMonth, 'fin')
      .map((kpi, index) => kpiCardHtml(kpi, index, 'fin'))
      .join('');
    els.financeChart.innerHTML = cashflowChartHtml(dailySeries(chartRangeConfig().days));

    renderTodayFinance();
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
  function populateDatalists() {
    const unique = (items) => Array.from(new Set(items.map((item) => String(item || '').trim()).filter(Boolean)));

    const plates = unique([...FLEET_PRESETS.map((fleet) => fleet.plate), ...state.schedules.map((s) => s.plate)]);
    const drivers = unique([...state.schedules.map((s) => s.driver), 'Sutrisno', 'Ahmad Fauzi', 'Dedi Kurniawan', 'Rizky Pratama', 'Bambang Wijaya']);

    const renderOptions = (items) => items.map((item) => `<option value="${escapeHtml(item)}"></option>`).join('');
    els.plateList.innerHTML = renderOptions(plates);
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
    const today = todayISO();
    const todayCount = state.schedules.filter((schedule) => schedule.date === today).length;
    const upcomingCount = state.schedules.filter((schedule) => schedule.date > today).length;
    const totalCommission = state.schedules.reduce((sum, schedule) => sum + Math.max(0, Number(schedule.commission) || 0), 0);
    const cards = [
      { label: 'Total Jadwal', value: state.schedules.length, iconName: 'i-route', tone: 'gray' },
      { label: 'Berangkat Hari Ini', value: todayCount, iconName: 'i-clock', tone: '' },
      { label: 'Akan Datang', value: upcomingCount, iconName: 'i-calendar', tone: 'blue' },
      { label: 'Total Komisi', value: formatRupiah(totalCommission), iconName: 'i-coins', tone: 'teal' }
    ];
    els.scheduleStats.innerHTML = cards.map((card) => `
      <div class="mini-stat">
        <span class="mini-stat-icon ${card.tone}">${icon(card.iconName)}</span>
        <div class="mini-stat-info">
          <strong>${escapeHtml(String(card.value))}</strong>
          <span>${escapeHtml(card.label)}</span>
        </div>
      </div>`).join('');
  }

  function getMonthlyFleetFrequency(monthKey = currentMonthKey()) {
    const groups = new Map();
    state.schedules.forEach((schedule) => {
      if (monthKeyOf(schedule.date) !== monthKey) return;
      const plate = String(schedule.plate || '').trim().toUpperCase() || '-';
      const entry = groups.get(plate) || { plate, count: 0, commission: 0 };
      entry.count += 1;
      entry.commission += Math.max(0, Math.round(Number(schedule.commission) || 0));
      groups.set(plate, entry);
    });
    return Array.from(groups.values()).sort((a, b) =>
      b.count - a.count ||
      b.commission - a.commission ||
      a.plate.localeCompare(b.plate, 'id')
    );
  }

  function fleetFrequencyItemHtml(item, maxCount, periodLabel) {
    const pct = maxCount > 0 ? Math.max((item.count / maxCount) * 100, 8) : 0;
    const aria = `${item.plate}: ${item.count} kali berangkat pada ${periodLabel}, total komisi ${formatRupiah(item.commission)}`;
    return `
      <div class="fleet-freq-item" role="listitem" title="${escapeHtml(aria)}">
        <div class="fleet-freq-top">
          <span class="fleet-freq-plate">
            <span class="fleet-freq-icon" aria-hidden="true">${icon('i-car')}</span>
            <strong>${escapeHtml(item.plate)}</strong>
          </span>
          <span class="fleet-freq-count" aria-label="${item.count} kali berangkat"><strong>${item.count}</strong><small>kali</small></span>
        </div>
        <div class="fleet-freq-track" aria-hidden="true"><span style="width:${pct.toFixed(1)}%"></span></div>
        <div class="fleet-freq-foot">
          <span>Komisi</span>
          <strong>${formatRupiah(item.commission)}</strong>
        </div>
      </div>`;
  }

  function renderFleetFrequency() {
    const monthKey = currentMonthKey();
    const periodLabel = formatMonthYear(monthKey);
    if (els.fleetFrequencyPeriod) els.fleetFrequencyPeriod.textContent = `Bulan Ini · ${periodLabel}`;
    const items = getMonthlyFleetFrequency(monthKey);
    if (!items.length) {
      els.fleetFrequencyList.innerHTML = `<div class="fleet-freq-empty">${emptyStateHtml(
        'i-car',
        'Belum ada keberangkatan bulan ini',
        `Belum ada jadwal keberangkatan pada ${periodLabel}. Tambahkan jadwal untuk melihat frekuensi tiap nomor polisi.`
      )}</div>`;
      return;
    }
    const totalTrips = items.reduce((sum, item) => sum + item.count, 0);
    const totalCommission = items.reduce((sum, item) => sum + item.commission, 0);
    const maxCount = Math.max(...items.map((item) => item.count));
    els.fleetFrequencyList.innerHTML = `
      <div class="fleet-freq-overview">
        <span class="fleet-freq-summary">${icon('i-car')}<span><strong>${items.length}</strong> nomor polisi</span></span>
        <span class="fleet-freq-summary">${icon('i-route')}<span><strong>${totalTrips}</strong> keberangkatan</span></span>
        <span class="fleet-freq-summary fleet-freq-summary-total">${icon('i-coins')}<span>Total komisi <strong>${formatRupiah(totalCommission)}</strong></span></span>
      </div>
      <div class="fleet-freq-grid" role="list" aria-label="Frekuensi keberangkatan per nomor polisi ${escapeHtml(periodLabel)}">
        ${items.map((item) => fleetFrequencyItemHtml(item, maxCount, periodLabel)).join('')}
      </div>`;
  }

  function getFilteredSchedules() {
    const filter = state.filters.schedule;
    const today = todayISO();
    const limit = shiftDate(7);
    const thisMonth = currentMonthKey();
    let list = [...state.schedules];

    if (filter.period !== 'all') {
      list = list.filter((schedule) => {
        switch (filter.period) {
          case 'today': return schedule.date === today;
          case 'upcoming': return schedule.date >= today;
          case 'week': return schedule.date >= today && schedule.date <= limit;
          case 'month': return monthKeyOf(schedule.date) === thisMonth;
          case 'past': return schedule.date < today;
          default: return true;
        }
      });
    }

    const query = filter.search.trim().toLowerCase();
    if (query) {
      list = list.filter((schedule) => `${schedule.plate} ${schedule.driver}`.toLowerCase().includes(query));
    }

    // Jadwal mendatang tampil paling atas (terdekat lebih dulu),
    // disusul riwayat dari yang terbaru.
    return sortSchedulesForDisplay(list);
  }

  function whenBadgeHtml(iso) {
    const diff = dayDiffFromToday(iso);
    if (diff === 0) return '<span class="when-badge">Hari ini</span>';
    if (diff === 1) return '<span class="when-badge tomorrow">Besok</span>';
    return '';
  }

  function scheduleRowHtml(schedule) {
    const commission = Math.max(0, Number(schedule.commission) || 0);
    const plate = schedule.plate || '-';
    const driver = schedule.driver || '-';

    return `
      <tr>
        <td data-label="Tanggal Keberangkatan">
          <div class="schedule-when">
            <strong>${formatDateShort(schedule.date)}${whenBadgeHtml(schedule.date)}</strong>
          </div>
        </td>
        <td data-label="Nomor Polisi">
          <div class="fleet-cell">
            <strong title="${escapeHtml(plate)}">${escapeHtml(plate)}</strong>
          </div>
        </td>
        <td data-label="Nama Sopir">
          <div class="fleet-cell">
            <strong title="${escapeHtml(driver)}">${escapeHtml(driver)}</strong>
          </div>
        </td>
        <td data-label="Komisi" class="align-right">
          <span class="amount income">${formatRupiah(commission)}</span>
        </td>
        <td data-label="Aksi" class="align-right">
          <div class="row-actions">
            <button type="button" class="row-btn" data-action="edit-schedule" data-id="${escapeHtml(schedule.id)}" title="Edit jadwal" aria-label="Edit jadwal ${escapeHtml(plate)}, ${escapeHtml(driver)}">${icon('i-edit')}</button>
            <button type="button" class="row-btn danger" data-action="delete-schedule" data-id="${escapeHtml(schedule.id)}" title="Hapus jadwal" aria-label="Hapus jadwal ${escapeHtml(plate)}, ${escapeHtml(driver)}">${icon('i-trash')}</button>
          </div>
        </td>
      </tr>`;
  }

  function renderScheduleTable() {
    const list = getFilteredSchedules();
    const total = state.schedules.length;
    const filter = state.filters.schedule;
    const hasFilter = Boolean(filter.search.trim()) || filter.period !== 'all';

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
            'Tambahkan jadwal keberangkatan pertama: tanggal, nomor polisi, nama sopir, dan komisi.',
            `<button type="button" class="btn btn-primary btn-sm" data-action="new-schedule">${icon('i-plus')} Tambah Jadwal</button>`
          );
      els.scheduleBody.innerHTML = `<tr class="empty-row"><td colspan="5" class="empty-cell">${content}</td></tr>`;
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
    renderFleetFrequency();
    renderScheduleTable();
  }

  function resetScheduleFilters() {
    state.filters.schedule = { search: '', period: 'all' };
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

    const categoryField = els.txFormCategory.closest('.form-group');
    const categories = categoriesForType(safeType);
    if (safeType === 'income') {
      if (preselectedCategory && !categories.includes(preselectedCategory)) categories.push(preselectedCategory);
      els.txFormCategory.innerHTML = categories
        .map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`)
        .join('');
      els.txFormCategory.value = preselectedCategory && categories.includes(preselectedCategory)
        ? preselectedCategory
        : categories[0];
      els.txFormCategory.required = true;
      if (categoryField) categoryField.hidden = false;
    } else {
      // Pengeluaran tidak memakai kategori.
      els.txFormCategory.innerHTML = '';
      els.txFormCategory.required = false;
      if (categoryField) categoryField.hidden = true;
    }
  }

  function openTxModal(transaction = null, options = {}) {
    state.editingTxId = transaction ? transaction.id : null;
    els.txForm.reset();
    clearFormErrors(els.txForm, els.txFormError);

    els.txFormId.value = transaction ? transaction.id : '';
    els.txModalTitle.textContent = transaction ? 'Edit Transaksi' : 'Catat Transaksi';
    els.txModalEyebrow.textContent = transaction ? 'Perbarui Catatan' : 'Buku Kas';
    els.txSubmitBtn.innerHTML = `${icon('i-check')} ${transaction ? 'Simpan Perubahan' : 'Simpan Transaksi'}`;

    const initialType = transaction
      ? transaction.type
      : (options.type === 'expense' ? 'expense' : 'income');
    setTxFormType(initialType, transaction ? transaction.category : undefined);
    els.txFormDate.value = transaction ? transaction.date : (options.defaultDate || todayISO());
    els.txFormAmount.value = transaction ? formatRupiahInput(String(transaction.amount)) : '';
    els.txFormDesc.value = transaction ? transaction.description : '';

    openModal(els.txModal, els.txFormDesc);
  }

  function handleTxSubmit(event) {
    event.preventDefault();
    const type = state.txFormType === 'expense' ? 'expense' : 'income';
    const date = els.txFormDate.value;
    const amount = parseRupiah(els.txFormAmount.value);
    const description = els.txFormDesc.value.trim().replace(/\s+/g, ' ');
    const category = type === 'income'
      ? (INCOME_CATEGORIES.includes(els.txFormCategory.value) ? els.txFormCategory.value : INCOME_CATEGORIES[0])
      : '';
    const errors = {};

    if (!isValidISODate(date)) errors.txFormDate = 'Tanggal transaksi wajib diisi.';
    if (!amount || amount <= 0) errors.txFormAmount = 'Nominal harus lebih dari Rp 0.';
    else if (amount > 999999999999) errors.txFormAmount = 'Nominal melebihi batas yang didukung.';
    if (description.length < 3) errors.txFormDesc = 'Keterangan minimal 3 karakter.';

    if (Object.keys(errors).length) {
      showFormErrors(els.txForm, els.txFormError, errors);
      return;
    }

    const payload = { type, date, amount, description, category };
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
      if (existing.scheduleId) {
        const linkedSchedule = state.schedules.find((schedule) => schedule.id === existing.scheduleId);
        if (linkedSchedule) {
          linkedSchedule.commission = existing.type === 'income' ? existing.amount : 0;
          saveSchedules();
        }
      }
      title = 'Transaksi diperbarui';
      message = `${description} · ${formatRupiah(amount)}`;
    } else {
      state.transactions.unshift({ id: uid('trx'), createdAt: Date.now(), ...payload, scheduleId: '' });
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
    const linkedNote = transaction.scheduleId
      ? ' Komisi pada jadwal keberangkatan terkait juga akan dikosongkan.'
      : '';
    askConfirm({
      title: 'Hapus transaksi ini?',
      text: `"${transaction.description}" sebesar ${formatRupiah(transaction.amount)} akan dihapus permanen dan tidak dapat dikembalikan.${linkedNote}`,
      confirmLabel: 'Ya, Hapus',
      onConfirm: () => {
        state.transactions = state.transactions.filter((tx) => tx.id !== id);
        if (transaction.scheduleId) {
          const linkedSchedule = state.schedules.find((schedule) => schedule.id === transaction.scheduleId);
          if (linkedSchedule) {
            linkedSchedule.commission = 0;
            saveSchedules();
          }
        }
        saveTransactions();
        renderAll();
        showToast('Transaksi dihapus', transaction.description, 'info');
      }
    });
  }

  function requestDeleteAllTransactions() {
    const txCount = state.transactions.length;
    const scheduleCount = state.schedules.length;
    if (!txCount && !scheduleCount) {
      showToast('Tidak ada data', 'Belum ada transaksi atau jadwal keberangkatan yang dapat dihapus.', 'info');
      return;
    }
    const totals = totalsOf(state.transactions);
    askConfirm({
      title: 'Hapus semua transaksi dan jadwal?',
      text: `Seluruh ${txCount} transaksi (pemasukan ${formatRupiah(totals.income)}, pengeluaran ${formatRupiah(totals.expense)}) serta ${scheduleCount} jadwal keberangkatan akan dihapus permanen. Tindakan ini tidak dapat dikembalikan.`,
      confirmLabel: 'Ya, Hapus Semua',
      onConfirm: () => {
        state.transactions = [];
        state.schedules = [];
        saveTransactions();
        saveSchedules();
        state.filters.tx = { search: '', type: 'all', category: 'all', month: currentMonthKey() };
        state.filters.schedule = { search: '', period: 'all' };
        els.txSearch.value = '';
        els.scheduleSearch.value = '';
        els.schedulePeriod.value = 'all';
        renderAll();
        showToast('Semua data dihapus', `${txCount} transaksi dan ${scheduleCount} jadwal keberangkatan telah dihapus permanen.`, 'info');
      }
    });
  }

  // ------------------------------------------------------------------------
  // Schedule modal
  // ------------------------------------------------------------------------
  function openScheduleModal(schedule = null, options = {}) {
    state.editingScheduleId = schedule ? schedule.id : null;
    els.scheduleForm.reset();
    clearFormErrors(els.scheduleForm, els.scheduleFormError);

    const defaultDate = isValidISODate(options.defaultDate) ? options.defaultDate : shiftDate(1);

    els.schId.value = schedule ? schedule.id : '';
    els.scheduleModalTitle.textContent = schedule ? 'Edit Jadwal Keberangkatan' : 'Tambah Jadwal Keberangkatan';
    els.scheduleModalEyebrow.textContent = schedule ? 'Perbarui Jadwal' : 'Operasional';
    els.scheduleSubmitBtn.innerHTML = `${icon('i-check')} ${schedule ? 'Simpan Perubahan' : 'Simpan Jadwal'}`;

    els.schDate.value = schedule ? schedule.date : defaultDate;
    els.schPlate.value = schedule ? schedule.plate : '';
    els.schDriver.value = schedule ? schedule.driver : '';
    els.schCommission.value = schedule && schedule.commission ? formatRupiahInput(String(schedule.commission)) : '';

    openModal(els.scheduleModal, els.schPlate);
  }

  function handleScheduleSubmit(event) {
    event.preventDefault();

    const date = els.schDate.value;
    const plate = els.schPlate.value.trim().replace(/\s+/g, ' ').toUpperCase();
    const driver = els.schDriver.value.trim().replace(/\s+/g, ' ');
    const commissionRaw = els.schCommission.value.trim();
    const commission = parseRupiah(commissionRaw);
    const errors = {};

    if (!isValidISODate(date)) errors.schDate = 'Tanggal keberangkatan wajib diisi.';
    if (plate.length < 3) errors.schPlate = 'Nomor polisi wajib diisi.';
    if (driver.length < 2) errors.schDriver = 'Nama sopir minimal 2 karakter.';
    if (!commissionRaw) errors.schCommission = 'Komisi keberangkatan wajib diisi.';
    else if (commission > 999999999999) errors.schCommission = 'Komisi melebihi batas yang didukung.';

    if (Object.keys(errors).length) {
      showFormErrors(els.scheduleForm, els.scheduleFormError, errors);
      return;
    }

    const payload = { date, plate, driver, commission };
    let schedule;
    let title;

    if (state.editingScheduleId) {
      const existing = state.schedules.find((item) => item.id === state.editingScheduleId);
      if (!existing) {
        closeModal(els.scheduleModal);
        showToast('Jadwal tidak ditemukan', 'Data mungkin sudah dihapus sebelumnya.', 'danger');
        renderAll();
        return;
      }
      Object.assign(existing, payload);
      schedule = existing;
      title = 'Jadwal diperbarui';
    } else {
      schedule = { id: uid('sch'), createdAt: Date.now(), ...payload };
      state.schedules.unshift(schedule);
      title = 'Jadwal berhasil ditambahkan';
    }

    // Komisi keberangkatan otomatis masuk sebagai transaksi pemasukan.
    syncScheduleCommissionTransaction(schedule);
    saveSchedules();
    saveTransactions();

    // Tampilkan jadwal yang baru disimpan tanpa filter yang menyembunyikannya.
    state.filters.schedule = { search: '', period: 'all' };
    els.scheduleSearch.value = '';
    els.schedulePeriod.value = 'all';

    closeModal(els.scheduleModal);
    renderAll();
    const detail = `${plate} · ${driver} · ${formatDateShort(date)} · Komisi ${formatRupiah(commission)}`;
    showToast(title, `${detail} · tercatat sebagai pemasukan`, 'success');
  }

  function requestDeleteSchedule(id) {
    const schedule = state.schedules.find((item) => item.id === id);
    if (!schedule) return;
    const commission = Math.max(0, Number(schedule.commission) || 0);
    askConfirm({
      title: 'Hapus jadwal keberangkatan?',
      text: `Jadwal ${schedule.plate} · ${schedule.driver} pada ${formatDateShort(schedule.date)} dengan komisi ${formatRupiah(commission)} akan dihapus permanen. Transaksi pemasukan komisi yang terkait juga akan dihapus.`,
      confirmLabel: 'Ya, Hapus',
      onConfirm: () => {
        state.schedules = state.schedules.filter((item) => item.id !== id);
        state.transactions = state.transactions.filter((tx) => tx.scheduleId !== id);
        saveSchedules();
        saveTransactions();
        renderAll();
        showToast('Jadwal dihapus', `${schedule.plate} · ${schedule.driver} · ${formatDateShort(schedule.date)} · Komisi ${formatRupiah(commission)}`, 'info');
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
  // CSV export
  // ------------------------------------------------------------------------
  function csvCell(value) {
    let text = String(value ?? '');
    // Cegah teks dibaca sebagai formula oleh aplikasi spreadsheet.
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }

  function downloadCsv(filename, header, rows, numericColumns = []) {
    const csv = '\uFEFF' + [header, ...rows]
      .map((row) => row.map((value, column) => (
        numericColumns.includes(column) && typeof value === 'number' ? `"${value}"` : csvCell(value)
      )).join(';'))
      .join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportTransactionsCsv() {
    const list = getFilteredTransactions();
    if (!list.length) {
      showToast('Tidak ada data untuk diekspor', 'Ubah filter agar terdapat transaksi yang bisa diunduh.', 'danger');
      return;
    }
    const header = ['Tanggal', 'Jenis', 'Keterangan', 'Kategori', 'Nominal (Rp)'];
    const rows = list.map((tx) => [
      tx.date,
      tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
      tx.description,
      tx.type === 'income' ? tx.category : '',
      tx.amount
    ]);

    try {
      downloadCsv(`keuangan-labuhanraya-${todayISO()}.csv`, header, rows, [4]);
      showToast('Ekspor CSV berhasil', `${list.length} transaksi diunduh sesuai filter yang aktif.`, 'success');
    } catch (error) {
      showToast('Ekspor gagal', 'Browser tidak dapat membuat file CSV saat ini.', 'danger');
    }
  }

  function exportSchedulesCsv() {
    const list = getFilteredSchedules();
    if (!list.length) {
      showToast('Tidak ada data untuk diekspor', 'Ubah filter agar terdapat jadwal keberangkatan yang bisa diunduh.', 'danger');
      return;
    }
    const header = ['Tanggal Keberangkatan', 'Nomor Polisi', 'Nama Sopir', 'Komisi (Rp)'];
    const rows = list.map((schedule) => [
      schedule.date,
      schedule.plate,
      schedule.driver,
      Math.max(0, Number(schedule.commission) || 0)
    ]);

    try {
      downloadCsv(`jadwal-keberangkatan-labuhanraya-${todayISO()}.csv`, header, rows, [3]);
      showToast('Ekspor CSV berhasil', `${list.length} jadwal keberangkatan diunduh sesuai filter yang aktif.`, 'success');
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
        // Tombol cepat di kartu "Hari Ini" dapat langsung memilih jenis transaksi.
        openTxModal(null, {
          type: actionEl.dataset.txType === 'expense' ? 'expense' : 'income',
          defaultDate: todayISO()
        });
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
        // Tombol "Tambah Keberangkatan" di dashboard memakai form jadwal yang sama
        // dengan "Tambah Jadwal" agar datanya selalu sinkron.
        openScheduleModal(null, { defaultDate: todayISO() });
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
      state.filters.schedule = { search: '', period: 'upcoming' };
      els.scheduleSearch.value = '';
      els.schedulePeriod.value = 'upcoming';
      switchView('jadwal');
      renderScheduleTable();
      const count = getUpcomingSchedules().length;
      if (count > 0) showToast('Jadwal mendatang', `${count} jadwal mendatang siap berangkat.`, 'info');
    });

    // Rentang grafik arus kas (harian: 1 minggu / 1 bulan)
    els.chartRangeButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const range = button.dataset.chartRange;
        if (!CHART_RANGES[range] || range === state.chartRange) return;
        state.chartRange = range;
        syncChartToggles();
        const html = cashflowChartHtml(dailySeries(CHART_RANGES[range].days));
        els.dashChart.innerHTML = html;
        els.financeChart.innerHTML = html;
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

    // Form jadwal (dipakai oleh menu Jadwal dan tombol Tambah Keberangkatan di dashboard)
    els.scheduleForm.addEventListener('submit', handleScheduleSubmit);
    bindLiveErrorClearing(els.scheduleForm, els.scheduleFormError);
    attachMoneyInput(els.schCommission);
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
    els.exportScheduleCsvBtn.addEventListener('click', exportSchedulesCsv);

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
      fleetFrequencyPeriod: 'fleetFrequencyPeriod',
      fleetFrequencyList: 'fleetFrequencyList',
      scheduleSearch: 'scheduleSearch',
      schedulePeriod: 'schedulePeriod',
      scheduleBody: 'scheduleBody',
      scheduleCount: 'scheduleCount',
      exportScheduleCsvBtn: 'exportScheduleCsvBtn',

      financeKpis: 'financeKpis',
      todayPeriod: 'todayPeriod',
      todaySummary: 'todaySummary',
      todayList: 'todayList',
      todayListCount: 'todayListCount',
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
      txSubmitBtn: 'txSubmitBtn',
      txFormError: 'txFormError',

      scheduleModal: 'scheduleModal',
      scheduleForm: 'scheduleForm',
      scheduleModalTitle: 'scheduleModalTitle',
      scheduleModalEyebrow: 'scheduleModalEyebrow',
      schId: 'schId',
      schDate: 'schDate',
      schPlate: 'schPlate',
      schDriver: 'schDriver',
      schCommission: 'schCommission',
      scheduleSubmitBtn: 'scheduleSubmitBtn',
      scheduleFormError: 'scheduleFormError',

      confirmModal: 'confirmModal',
      confirmTitle: 'confirmTitle',
      confirmText: 'confirmText',
      confirmBtn: 'confirmBtn',

      plateList: 'plateList',
      driverList: 'driverList',
      toastStack: 'toastStack'
    };

    Object.entries(idMap).forEach(([key, id]) => {
      els[key] = document.getElementById(id);
    });

    els.navItems = $$('.nav-item');
    els.views = $$('.view');
    els.modalBackdrops = $$('.modal-backdrop');
    els.chartRangeButtons = $$('[data-chart-range]');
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
