import { useState, useMemo, useEffect, useRef } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import {
  ArrowUpCircle,
  ArrowDownCircle,
  Wallet,
  TrendingUp,
  Plus,
  Calendar,
  CreditCard,
  PieChart as PieChartIcon,
  Download,
  FileText,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Trash2,
  Edit2,
  Sparkles,
  Bot
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import './index.css';

const CATEGORY_KEYWORDS = {
  'ค่าใช้จ่ายของคนอื่น': ['ออกให้', 'รูดให้', 'รูดบัตร', 'สำรองจ่าย', 'คนอื่น', 'เพื่อน', 'ฝากซื้อ', 'แทน'],
  'ค่าน้ำมัน': ['น้ำมัน', 'ปตท', 'บางจาก', 'เชลล์', 'gas', 'oil', 'essso', 'ptt', 'ปั้ม'],
  'ค่าน้ำ/ไฟ': ['ค่าน้ำ', 'ประปา', 'water', 'mwa', 'pwa', 'ค่าไฟ', 'mea', 'pea', 'ไฟฟ้า'],
  'ค่าอาหาร': ['ข้าว', 'อาหาร', 'กิน', 'ขนม', 'ดื่ม', 'น้ำ', 'food', 'เคเอฟซี', 'kfc', 'mk', 'ชาบู', 'หมูกระทะ', 'ปิ้งย่าง', 'แม็ค', 'กาแฟ', 'คาเฟ่', 'cafe', 'มื้อ'],
  'ค่าของใช้': ['ของใช้', 'สบู่', 'ยาสระผม', 'ทิชชู่', 'โลตัส', 'บิ๊กซี', 'เซเว่น', '7-11', '711', 'cj', 'ซีเจ', 'แม็คโคร', 'makro', 'ตลาด', 'shopee', 'lazada', 'ช้อป']
};

const DEFAULT_BUDGETS = {
  'grab': 1000,
  'ค่าที่พัก': 500,
  'ค่าน้ำมัน': 1500,
  'ค่าน้ำ/ไฟ': 2000,
  'True': 100,
  'ค่ากลับบ้าน': 2500,
  'ทำเล็บ': 500,
  'กระต่าย': 2500,
  'ChatGPT': 350,
  'แม่': 6000,
  'อื่นๆ': 1000,
  'ค่าของใช้': 1500,
  'Youtube': 66.5,
  'PVD': 2250,
  'ค่าซักรีด': 500,
  'ค่าอาหาร': 5000,
  'ค่าใช้จ่ายของคนอื่น': 1000,
  'ทำฟัน': 1500,
  'Netflix': 85,
  'ตู้เย็น เครื่องซักผ้า': 2075,
  'custommai': 1000,
  'Dtac': 128.4,
  'ช้อปปิ้ง': 0,
  'iPhone': 1085,
  'ก้อง': 0,
  'เสื้อผ้า': 1000,
  'รถ': 7360,
  'เที่ยว': 1500,
};

const DEFAULT_INCOME_CATEGORIES = ['เงินเดือน', 'ฟรีแลนซ์/งานเสริม', 'คืนเงิน/เงินค้าง', 'โบนัส/ปันผล', 'อื่นๆ'];

const PAYMENT_METHODS = ['เงินสด', 'โอน', 'บัตรเครดิต', 'ช้อปปี้'];

const isGrowAccount = (acc) => Boolean(acc?.name && acc.name.trim().toLowerCase().includes('grow'));
const getSubAccountLabel = (sub) => (sub === 'capital' ? 'เงินทุน' : 'ส่วนตัว');

function SmartSaverApp({ profileName = 'ปัณด้า', seedAccounts = null }) {
  const [editingId, setEditingId] = useState(null);
  const [editingAccountId, setEditingAccountId] = useState(null);
  const [tempAccountVal, setTempAccountVal] = useState("");
  const [tempGrowPersonal, setTempGrowPersonal] = useState("");
  const [tempGrowCapital, setTempGrowCapital] = useState("");
  const [collapsedSections, setCollapsedSections] = useState({});
  const addFormRef = useRef(null);
  const toggleSection = (sec) => setCollapsedSections(prev => ({ ...prev, [sec]: !prev[sec] }));

  // Eagerly load local storage data for instant display and fallback
  const initData = useMemo(() => {
    let savedData = localStorage.getItem(`smartSaverData_${profileName}`);
    if (!savedData && profileName === 'ปัณด้า') savedData = localStorage.getItem('smartSaverData');
    if (savedData) {
      try { return JSON.parse(savedData); } catch (e) { return null; }
    }
    // โปรไฟล์ใหม่: ใช้บัญชีจากโปรไฟล์เก่า (พร้อมยอดคำนวณ) เป็นจุดเริ่มต้น
    if (seedAccounts) return { accounts: seedAccounts };
    return null;
  }, [profileName, seedAccounts]);

  const [accounts, setAccounts] = useState(initData?.accounts || [{ id: '1', name: 'บัญชีหลัก', balance: 0 }]);
  const [transactions, setTransactions] = useState(initData?.transactions || []);
  const [budgets, setBudgets] = useState(initData?.budgets && Object.keys(initData.budgets).length > 0 ? initData.budgets : DEFAULT_BUDGETS);
  const [incomeCategories, setIncomeCategories] = useState(initData?.incomeCategories && initData.incomeCategories.length > 0 ? initData.incomeCategories : DEFAULT_INCOME_CATEGORIES);
  const [projects, setProjects] = useState(initData?.projects || []);

  const [syncStatus, setSyncStatus] = useState('loading'); // 'loading', 'synced', 'error', 'offline'
  const [syncError, setSyncError] = useState(null);

  const [type, setType] = useState('expense');
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [category, setCategory] = useState('อื่นๆ');
  const [expenseType, setExpenseType] = useState('normal'); // 'normal' | 'other'
  const [incomeType, setIncomeType] = useState('normal'); // 'normal' | 'refund'

  const [dateStr, setDateStr] = useState(() => {
    const tzOffset = (new Date()).getTimezoneOffset() * 60000;
    return (new Date(Date.now() - tzOffset)).toISOString().split('T')[0];
  });
  const [paymentMethod, setPaymentMethod] = useState('โอน');
  const [rolloverNextMonth, setRolloverNextMonth] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedIncomeAccountId, setSelectedIncomeAccountId] = useState('');
  const [selectedSourceAccountId, setSelectedSourceAccountId] = useState('');
  const [selectedTargetAccountId, setSelectedTargetAccountId] = useState('');
  const [sourceSubAccount, setSourceSubAccount] = useState('personal'); // 'personal' | 'capital'
  const [targetSubAccount, setTargetSubAccount] = useState('personal'); // 'personal' | 'capital'

  const isGrowAccountId = (id) => isGrowAccount(accounts.find(a => a.id === id));

  useEffect(() => {
    if (accounts.length > 0) {
      if (!accounts.some(a => a.id === selectedIncomeAccountId)) setSelectedIncomeAccountId(accounts[0].id);
      if (!accounts.some(a => a.id === selectedSourceAccountId)) setSelectedSourceAccountId(accounts[0].id);
      if (!accounts.some(a => a.id === selectedTargetAccountId)) setSelectedTargetAccountId(accounts.length > 1 ? accounts[1].id : accounts[0].id);
    }
  }, [accounts, selectedIncomeAccountId, selectedSourceAccountId, selectedTargetAccountId]);

  // View Month State
  const [viewMonth, setViewMonth] = useState(() => {
    const tzOffset = (new Date()).getTimezoneOffset() * 60000;
    return (new Date(Date.now() - tzOffset)).toISOString().substring(0, 7);
  });
  const [historyFilter, setHistoryFilter] = useState('all');

  const [dataLoaded, setDataLoaded] = useState(false);
  const preventSyncRef = useRef(false);
  const blockSyncRef = useRef(false);

  useEffect(() => {
    setDataLoaded(false); // Reset when profile changes
    blockSyncRef.current = false;
    const docRef = doc(db, "smartSaverData", profileName);

    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      // Prevent local saves from triggering a read update which loops
      if (docSnap.metadata.hasPendingWrites) return;

      let parsed = null;
      let shouldMigrateLocal = false;
      let localDataSnapshot = null;

      // Check local data first
      let savedData = localStorage.getItem(`smartSaverData_${profileName}`);
      if (!savedData && profileName === 'ปัณด้า') {
        savedData = localStorage.getItem('smartSaverData');
      }
      if (savedData) {
        try { localDataSnapshot = JSON.parse(savedData); } catch (e) { }
      }

      if (docSnap.exists()) {
        const remoteData = docSnap.data();

        // CRITICAL SAFEGUARD: If remote has 0 transactions, but local has transactions, PREFER LOCAL!
        // This prevents a new device from accidentally wiping the master device with an empty dataset.
        const remoteTxCount = remoteData.transactions ? remoteData.transactions.length : 0;
        const localTxCount = localDataSnapshot && localDataSnapshot.transactions ? localDataSnapshot.transactions.length : 0;

        const remoteTime = remoteData.lastUpdated || 0;
        const localTime = localDataSnapshot && localDataSnapshot.lastUpdated ? localDataSnapshot.lastUpdated : 0;

        if (remoteTxCount === 0 && localTxCount > 0) {
          console.warn("Safeguard triggered: Remote is empty but local has data. Prioritizing local data.");
          shouldMigrateLocal = true;
        } else if (localTime > remoteTime) {
          console.warn("Safeguard triggered: Local data is newer than remote. Prioritizing local data.");
          shouldMigrateLocal = true;
        } else {
          parsed = remoteData;
        }
      } else {
        shouldMigrateLocal = true;
      }

      if (shouldMigrateLocal && localDataSnapshot) {
        parsed = localDataSnapshot;
        // Explicitly save to Firebase since preventSyncRef blocks the useEffect sync
        setDoc(docRef, parsed).catch(err => console.error("Migration save failed:", err));
      }

      if (parsed) {
        preventSyncRef.current = true; // IMPORTANT: Prevent the immediate useEffect from writing back this exact data
        if (parsed.accounts && Array.isArray(parsed.accounts)) setAccounts(parsed.accounts);
        setTransactions(parsed.transactions || []);
        if (parsed.budgets) setBudgets(Object.keys(parsed.budgets).length > 0 ? parsed.budgets : DEFAULT_BUDGETS);
        if (parsed.incomeCategories) setIncomeCategories(parsed.incomeCategories.length > 0 ? parsed.incomeCategories : DEFAULT_INCOME_CATEGORIES);
        if (parsed.projects) setProjects(parsed.projects);
      }
      setSyncStatus('synced');
      setSyncError(null);
      setDataLoaded(true);
    }, (error) => {
      console.error("Firebase sync error:", error);
      setSyncStatus('error');
      setSyncError(error.message);

      // Fallback: If Firebase fails (e.g. permission denied), ensure we use local data
      let savedData = localStorage.getItem(`smartSaverData_${profileName}`);
      if (!savedData && profileName === 'ปัณด้า') {
        savedData = localStorage.getItem('smartSaverData');
      }
      if (savedData) {
        try {
          const parsed = JSON.parse(savedData);
          if (parsed.accounts && Array.isArray(parsed.accounts)) setAccounts(parsed.accounts);
          setTransactions(parsed.transactions || []);
          if (parsed.budgets) setBudgets(Object.keys(parsed.budgets).length > 0 ? parsed.budgets : DEFAULT_BUDGETS);
          if (parsed.incomeCategories) setIncomeCategories(parsed.incomeCategories.length > 0 ? parsed.incomeCategories : DEFAULT_INCOME_CATEGORIES);
          if (parsed.projects) setProjects(parsed.projects);
        } catch (e) { }
      }

      // Prevent writing empty data to Firebase if read fails
      blockSyncRef.current = true;
      setDataLoaded(true);
    });

    return () => unsubscribe();
  }, [profileName]);

  useEffect(() => {
    if (!dataLoaded || blockSyncRef.current) return;

    if (preventSyncRef.current) {
      // This re-render was triggered by incoming Firebase data. We shouldn't echo it back.
      preventSyncRef.current = false;
      return;
    }

    const currentData = { accounts, transactions, budgets, incomeCategories, projects, lastUpdated: Date.now() };
    // Keep local backup working so it's resilient offline
    localStorage.setItem(`smartSaverData_${profileName}`, JSON.stringify(currentData));

    // Save to Firebase without debounce to prevent race conditions 
    // where incoming snaps overwrite un-debounced local user edits
    setDoc(doc(db, "smartSaverData", profileName), currentData).catch(err => {
      console.error("Failed to save to Firebase:", err);
    });
  }, [accounts, transactions, budgets, incomeCategories, projects, profileName, dataLoaded]);

  const CATEGORIES = useMemo(() => Object.keys(budgets).sort((a, b) => a.localeCompare(b, 'th')), [budgets]);

  // Reset category fallback when switching type
  useEffect(() => {
    if (type === 'income' && !incomeCategories.includes(category)) setCategory(incomeCategories[0] || 'อื่นๆ');
    if (type === 'expense' && !CATEGORIES.includes(category)) setCategory('อื่นๆ');
  }, [type]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (type !== 'expense' || !memo) return;
    const text = memo.toLowerCase();
    let guessedCategory = 'อื่นๆ';
    for (const [cat, words] of Object.entries(CATEGORY_KEYWORDS)) {
      if (words.some(w => text.includes(w))) {
        guessedCategory = cat;
        break;
      }
    }
    if (CATEGORIES.includes(guessedCategory)) {
      setCategory(guessedCategory);
      if (guessedCategory === 'ค่าใช้จ่ายของคนอื่น') {
        setExpenseType('other');
      }
    }
  }, [memo, type, CATEGORIES]);

  const getCycleMonth = (dateString, isCC, isRollover) => {
    const d = new Date(dateString);
    const localYYYYMM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!isCC || !isRollover) return localYYYYMM;
    const nextM = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const mm = String(nextM.getMonth() + 1).padStart(2, '0');
    return `${nextM.getFullYear()}-${mm}`;
  };

  const tzOffset = (new Date()).getTimezoneOffset() * 60000;
  const todayLocalStr = (new Date(Date.now() - tzOffset)).toISOString().split('T')[0];

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      const d = new Date(t.date);
      const calendarYYYYMM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const isCC = t.paymentMethod === 'บัตรเครดิต' || t.paymentMethod === 'ช้อปปี้';
      const effectiveMonth = (t.type === 'expense' && isCC)
        ? getCycleMonth(t.date, true, !!t.rolloverNextMonth)
        : calendarYYYYMM;

      return effectiveMonth === viewMonth;
    });
  }, [transactions, viewMonth]);

  const historyTransactions = useMemo(() => {
    return transactions.filter(t => {
      const d = new Date(t.date);
      const calendarYYYYMM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const isCC = t.paymentMethod === 'บัตรเครดิต' || t.paymentMethod === 'ช้อปปี้';
      const effectiveMonth = (t.type === 'expense' && isCC)
        ? getCycleMonth(t.date, true, !!t.rolloverNextMonth)
        : calendarYYYYMM;

      // แสดงรายการที่นับในรอบบิลนี้ หรือรายการที่เกิดขึ้นในเดือนนี้ (แม้จะยกยอดไปรอบหน้า)
      return effectiveMonth === viewMonth || calendarYYYYMM === viewMonth;
    }).sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [transactions, viewMonth]);

  const displayHistoryTransactions = useMemo(() => {
    if (historyFilter === 'all') return historyTransactions;
    return historyTransactions.filter(tx => {
      if (historyFilter === 'income') return tx.type === 'income';
      if (historyFilter === 'income_normal') return tx.type === 'income' && (!tx.incomeType || tx.incomeType === 'normal');
      if (historyFilter === 'income_refund') return tx.type === 'income' && tx.incomeType === 'refund';
      if (historyFilter === 'expense_normal') return tx.type === 'expense' && (!tx.expenseType || tx.expenseType === 'normal');
      if (historyFilter === 'expense_other') return tx.type === 'expense' && tx.expenseType === 'other';
      if (historyFilter === 'expense_capital') return tx.type === 'expense' && tx.expenseType === 'capital';
      if (historyFilter === 'expense_cash') return tx.type === 'expense' && tx.paymentMethod !== 'บัตรเครดิต' && tx.paymentMethod !== 'ช้อปปี้';
      if (historyFilter === 'credit_card') return (tx.type === 'expense' && tx.paymentMethod === 'บัตรเครดิต') || (tx.type === 'cc_payment' && tx.paymentMethod === 'บัตรเครดิต');
      if (historyFilter === 'shopee') return (tx.type === 'expense' && tx.paymentMethod === 'ช้อปปี้') || (tx.type === 'cc_payment' && tx.paymentMethod === 'ช้อปปี้');
      if (historyFilter === 'transfer') return tx.type === 'transfer';
      if (historyFilter.startsWith('out_from_')) {
        const accId = historyFilter.replace('out_from_', '');
        return tx.sourceAccountId === accId && (
          tx.type === 'transfer' ||
          tx.type === 'cc_payment' ||
          (tx.type === 'expense' && tx.paymentMethod !== 'บัตรเครดิต' && tx.paymentMethod !== 'ช้อปปี้')
        );
      }
      if (historyFilter.startsWith('cat_')) {
        const catName = historyFilter.replace('cat_', '');
        return tx.type === 'expense' && tx.category === catName;
      }
      return true;
    });
  }, [historyTransactions, historyFilter]);

  const currentMonthProjectExpenses = useMemo(() => {
    const map = {};
    projects.forEach(p => map[p.id] = 0);
    filteredTransactions.forEach(t => {
      if (t.type === 'expense' && t.projectId && map[t.projectId] !== undefined) {
        map[t.projectId] += t.amount;
      }
    });
    return map;
  }, [filteredTransactions, projects]);

  // Overall calculations across ALL TIME for wallet balance
  const displayBalances = useMemo(() => {
    let bals = {};
    accounts.forEach(a => bals[a.id] = parseFloat(a.balance) || 0);
    transactions.forEach(t => {
      if (t.type === 'income' && t.targetAccountId && bals[t.targetAccountId] !== undefined) {
        bals[t.targetAccountId] += t.amount;
      } else if (t.type === 'transfer') {
        if (t.sourceAccountId && bals[t.sourceAccountId] !== undefined) bals[t.sourceAccountId] -= t.amount;
        if (t.targetAccountId && bals[t.targetAccountId] !== undefined) bals[t.targetAccountId] += t.amount;
      } else if (t.type === 'expense' && t.paymentMethod !== 'บัตรเครดิต' && t.paymentMethod !== 'ช้อปปี้' && t.sourceAccountId && bals[t.sourceAccountId] !== undefined) {
        bals[t.sourceAccountId] -= t.amount;
      } else if (t.type === 'cc_payment' && t.sourceAccountId && bals[t.sourceAccountId] !== undefined) {
        bals[t.sourceAccountId] -= t.amount;
      }
    });
    return bals;
  }, [accounts, transactions]);

  const monthlyAccountBalances = useMemo(() => {
    let startBals = {};
    let endBals = {};
    accounts.forEach(a => {
      startBals[a.id] = parseFloat(a.balance) || 0;
      endBals[a.id] = parseFloat(a.balance) || 0;
    });

    transactions.forEach(t => {
      const d = new Date(t.date);
      const calendarYYYYMM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const isBefore = calendarYYYYMM < viewMonth;
      const isBeforeOrDuring = calendarYYYYMM <= viewMonth;

      const applyToBals = (bals, isApplicable) => {
        if (!isApplicable) return;
        if (t.type === 'income' && t.targetAccountId && bals[t.targetAccountId] !== undefined) {
          bals[t.targetAccountId] += t.amount;
        } else if (t.type === 'transfer') {
          if (t.sourceAccountId && bals[t.sourceAccountId] !== undefined) bals[t.sourceAccountId] -= t.amount;
          if (t.targetAccountId && bals[t.targetAccountId] !== undefined) bals[t.targetAccountId] += t.amount;
        } else if (t.type === 'expense' && t.paymentMethod !== 'บัตรเครดิต' && t.paymentMethod !== 'ช้อปปี้' && t.sourceAccountId && bals[t.sourceAccountId] !== undefined) {
          bals[t.sourceAccountId] -= t.amount;
        } else if (t.type === 'cc_payment' && t.sourceAccountId && bals[t.sourceAccountId] !== undefined) {
          bals[t.sourceAccountId] -= t.amount;
        }
      };

      applyToBals(startBals, isBefore);
      applyToBals(endBals, isBeforeOrDuring);
    });

    return { start: startBals, end: endBals };
  }, [accounts, transactions, viewMonth]);

  // คำนวณยอดคงเหลือแยกรายบัญชีย่อย (ส่วนตัว / เงินทุน) สำหรับบัญชี Grow ณ สิ้นเดือนที่กำลังดู
  const growSubBalances = useMemo(() => {
    const growAcc = accounts.find(isGrowAccount);
    if (!growAcc) return { personal: 0, capital: 0 };

    const initTotal = parseFloat(growAcc.balance) || 0;
    let capital = parseFloat(growAcc.capitalBalance) || 0;
    let personal = initTotal - capital;

    transactions.forEach(t => {
      const d = new Date(t.date);
      const calendarYYYYMM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (calendarYYYYMM > viewMonth) return;

      if (t.type === 'income' && t.targetAccountId === growAcc.id) {
        if (t.targetSubAccount === 'capital') capital += t.amount;
        else personal += t.amount;
      } else if (t.type === 'transfer') {
        if (t.sourceAccountId === growAcc.id) {
          if (t.sourceSubAccount === 'capital') capital -= t.amount;
          else personal -= t.amount;
        }
        if (t.targetAccountId === growAcc.id) {
          if (t.targetSubAccount === 'capital') capital += t.amount;
          else personal += t.amount;
        }
      } else if (t.type === 'expense' && t.paymentMethod !== 'บัตรเครดิต' && t.paymentMethod !== 'ช้อปปี้' && t.sourceAccountId === growAcc.id) {
        if (t.sourceSubAccount === 'capital') capital -= t.amount;
        else personal -= t.amount;
      } else if (t.type === 'cc_payment' && t.sourceAccountId === growAcc.id) {
        if (t.sourceSubAccount === 'capital') capital -= t.amount;
        else personal -= t.amount;
      }
    });

    return { personal, capital };
  }, [accounts, transactions, viewMonth]);

  // Per-account income/expense for the current view month (billing cycle)
  const accountMonthlyStats = useMemo(() => {
    const stats = {};
    accounts.forEach(a => { stats[a.id] = { income: 0, expense: 0 }; });
    filteredTransactions.forEach(t => {
      if (t.type === 'income' && t.targetAccountId && stats[t.targetAccountId] !== undefined) {
        stats[t.targetAccountId].income += t.amount;
      } else if (t.type === 'expense' && t.paymentMethod !== 'บัตรเครดิต' && t.paymentMethod !== 'ช้อปปี้' && t.sourceAccountId && stats[t.sourceAccountId] !== undefined) {
        stats[t.sourceAccountId].expense += t.amount;
      } else if (t.type === 'cc_payment' && t.sourceAccountId && stats[t.sourceAccountId] !== undefined) {
        stats[t.sourceAccountId].expense += t.amount;
      }
    });
    return stats;
  }, [filteredTransactions, accounts]);

  const totalInitialBalance = useMemo(() => Object.values(displayBalances).reduce((sum, val) => sum + val, 0), [displayBalances]);
  // incomes that didn't go to any specific account
  const totalIncomeAllTime = useMemo(() => transactions.filter(t => t.type === 'income' && (!t.targetAccountId || !accounts.find(a => a.id === t.targetAccountId))).reduce((sum, t) => sum + t.amount, 0), [transactions, accounts]);
  // expenses that didn't deduct from any specific account (excluding Credit/Shopee which create debt instead)
  const unallocatedCashExpense = useMemo(() => transactions.filter(t => t.type === 'expense' && t.paymentMethod !== 'บัตรเครดิต' && t.paymentMethod !== 'ช้อปปี้' && (!t.sourceAccountId || !accounts.find(a => a.id === t.sourceAccountId))).reduce((sum, t) => sum + t.amount, 0), [transactions, accounts]);

  // Credit Card Debt
  const ccExpenseAllTime = useMemo(() => transactions.filter(t => t.type === 'expense' && t.paymentMethod === 'บัตรเครดิต').reduce((sum, t) => sum + t.amount, 0), [transactions]);
  const ccPaymentAllTime = useMemo(() => transactions.filter(t => t.type === 'cc_payment' && t.paymentMethod !== 'ช้อปปี้').reduce((sum, t) => sum + t.amount, 0), [transactions]);

  // Shopee Debt
  const shopeeExpenseAllTime = useMemo(() => transactions.filter(t => t.type === 'expense' && t.paymentMethod === 'ช้อปปี้').reduce((sum, t) => sum + t.amount, 0), [transactions]);
  const shopeePaymentAllTime = useMemo(() => transactions.filter(t => t.type === 'cc_payment' && t.paymentMethod === 'ช้อปปี้').reduce((sum, t) => sum + t.amount, 0), [transactions]);

  // payments that didn't deduct from any specific account
  const unallocatedDebtPayment = useMemo(() => transactions.filter(t => t.type === 'cc_payment' && (!t.sourceAccountId || !accounts.find(a => a.id === t.sourceAccountId))).reduce((sum, t) => sum + t.amount, 0), [transactions, accounts]);

  const currentBalance = useMemo(() => totalInitialBalance + totalIncomeAllTime - unallocatedCashExpense - unallocatedDebtPayment, [totalInitialBalance, totalIncomeAllTime, unallocatedCashExpense, unallocatedDebtPayment]);
  const currentCCDebt = useMemo(() => ccExpenseAllTime - ccPaymentAllTime, [ccExpenseAllTime, ccPaymentAllTime]);
  const currentShopeeDebt = useMemo(() => shopeeExpenseAllTime - shopeePaymentAllTime, [shopeeExpenseAllTime, shopeePaymentAllTime]);

  const monthIncome = useMemo(() => filteredTransactions.filter(t => t.type === 'income' && !t.projectId).reduce((sum, t) => sum + t.amount, 0), [filteredTransactions]);
  const monthNormalIncome = useMemo(() => filteredTransactions.filter(t => t.type === 'income' && !t.projectId && (!t.incomeType || t.incomeType === 'normal')).reduce((sum, t) => sum + t.amount, 0), [filteredTransactions]);
  const monthRefundIncome = useMemo(() => filteredTransactions.filter(t => t.type === 'income' && !t.projectId && t.incomeType === 'refund').reduce((sum, t) => sum + t.amount, 0), [filteredTransactions]);
  const isOtherPeopleExpense = (t) => {
    if (t.category === 'ค่าใช้จ่ายของคนอื่น') return true;
    if (t.memo && ['คนอื่น', 'ออกให้', 'รูดให้', 'สำรองจ่าย', 'ฝากซื้อ', 'แทน'].some(k => t.memo.toLowerCase().includes(k))) return true;
    return false;
  };

  const isOtherExpense = (t) => {
    return t.expenseType === 'other' || t.expenseType === 'capital' || isOtherPeopleExpense(t);
  };

  const monthNormalExpense = useMemo(() => filteredTransactions.filter(t => t.type === 'expense' && !t.projectId && !isOtherExpense(t)).reduce((sum, t) => sum + t.amount, 0), [filteredTransactions]);
  const monthNormalExpenseBreakdown = useMemo(() => {
    const b = { paid: 0, cc: 0, shopee: 0 };
    filteredTransactions.forEach(t => {
      if (t.type !== 'expense' || t.projectId || isOtherExpense(t)) return;
      if (t.paymentMethod === 'บัตรเครดิต') b.cc += t.amount;
      else if (t.paymentMethod === 'ช้อปปี้') b.shopee += t.amount;
      else b.paid += t.amount;
    });
    return b;
  }, [filteredTransactions]);
  const monthOtherExpense = useMemo(() => filteredTransactions.filter(t => t.type === 'expense' && !t.projectId && isOtherExpense(t)).reduce((sum, t) => sum + t.amount, 0), [filteredTransactions]);
  const monthOtherExpenseBreakdown = useMemo(() => {
    let otherPeople = 0;
    let capital = 0;
    let own = 0;
    filteredTransactions.forEach(t => {
      if (t.type !== 'expense' || t.projectId || !isOtherExpense(t)) return;
      if (t.expenseType === 'capital') {
        capital += t.amount;
      } else if (isOtherPeopleExpense(t)) {
        otherPeople += t.amount;
      } else {
        own += t.amount;
      }
    });
    return { otherPeople, capital, own };
  }, [filteredTransactions]);
  const monthExpense = useMemo(() => filteredTransactions.filter(t => t.type === 'expense' && !t.projectId).reduce((sum, t) => sum + t.amount, 0), [filteredTransactions]);
  // calendarMonthExpense ใช้ filteredTransactions เพื่อให้ CC หลังวันที่ 19 ถูกตัดออกจากเดือนนี้
  const calendarMonthExpense = useMemo(() => filteredTransactions.filter(t => t.type === 'expense' && !t.projectId).reduce((sum, t) => sum + t.amount, 0), [filteredTransactions]);

  const categoryExpenses = useMemo(() => {
    const expenses = {};
    CATEGORIES.forEach(c => expenses[c] = 0);
    // ใช้ filteredTransactions เพื่อให้ CC หลังวันที่ 19 ถูกนับในรอบบิลถัดไปแทน
    filteredTransactions.forEach(t => {
      if (t.type === 'expense' && !t.projectId) {
        const c = t.category;
        expenses[c !== undefined && expenses[c] !== undefined ? c : 'อื่นๆ'] += t.amount;
      }
    });
    return expenses;
  }, [filteredTransactions, CATEGORIES]);

  const paymentMethodSummary = useMemo(() => {
    const summary = {};
    PAYMENT_METHODS.forEach(m => {
      if (m === 'บัตรเครดิต' || m === 'ช้อปปี้') {
        summary[m] = { total: 0, fromPrevMonth: 0, fromCurrentMonth: 0, paid: 0, project: 0 };
      } else {
        summary[m] = 0;
      }
    });

    filteredTransactions.forEach(t => {
      if (t.type === 'expense') {
        const m = t.paymentMethod || 'โอน';
        if (m === 'บัตรเครดิต' || m === 'ช้อปปี้') {
          summary[m].total += t.amount;
          if (t.projectId) {
            summary[m].project += t.amount;
          } else {
            const d = new Date(t.date);
            const calYYYYMM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            if (calYYYYMM < viewMonth) {
              summary[m].fromPrevMonth += t.amount;
            } else {
              summary[m].fromCurrentMonth += t.amount;
            }
          }
        } else if (!t.projectId) {
          if (summary[m] !== undefined) {
            summary[m] += t.amount;
          }
        }
      } else if (t.type === 'cc_payment') {
        const m = t.paymentMethod || 'บัตรเครดิต';
        if (m === 'บัตรเครดิต' || m === 'ช้อปปี้') {
          summary[m].paid += t.amount;
        }
      }
    });
    return summary;
  }, [filteredTransactions, viewMonth]);

  // รายจ่ายบัตรเครดิต/ช้อปปี้ ของเดือนที่กำลังดู ที่เลือกยกยอดไปรอบบิลถัดไป
  const nextCycleCCExpense = useMemo(() => {
    return transactions.filter(t => {
      if (t.type !== 'expense' || t.paymentMethod !== 'บัตรเครดิต' || t.projectId) return false;
      const d = new Date(t.date);
      const calYYYYMM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return calYYYYMM === viewMonth && !!t.rolloverNextMonth;
    }).reduce((sum, t) => sum + t.amount, 0);
  }, [transactions, viewMonth]);

  const nextCycleShopeeExpense = useMemo(() => {
    return transactions.filter(t => {
      if (t.type !== 'expense' || t.paymentMethod !== 'ช้อปปี้' || t.projectId) return false;
      const d = new Date(t.date);
      const calYYYYMM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return calYYYYMM === viewMonth && !!t.rolloverNextMonth;
    }).reduce((sum, t) => sum + t.amount, 0);
  }, [transactions, viewMonth]);

  const pieData = useMemo(() => {
    return CATEGORIES.map(cat => ({
      name: cat,
      value: categoryExpenses[cat] || 0
    })).filter(d => d.value > 0);
  }, [categoryExpenses, CATEGORIES]);

  const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];

  const aiRec = useMemo(() => {
    if (pieData.length === 0) return { message: "ยังไม่มีข้อมูลรายจ่ายในรอบบิลนี้ ลองเริ่มบันทึกรายจ่ายกันดูนะ 🐼", status: "neutral" };

    let overBudgets = CATEGORIES.filter(cat => {
      const budget = parseFloat(budgets[cat]);
      const spent = categoryExpenses[cat] || 0;
      return !isNaN(budget) && spent > budget;
    });
    let highestExpense = [...pieData].sort((a, b) => b.value - a.value)[0];

    if (overBudgets.length > 0) {
      return {
        message: `🚨 ตอนนี้คุณใช้จ่ายเกินงบในหมวด "${overBudgets.join(', ')}" แนะนำให้ลดการใช้จ่ายในส่วนนี้ หรือหาโปรโมชั่นเพื่อเซฟเงินช่วงปลายเดือนนะ`,
        status: "warning"
      };
    }

    if (highestExpense && calendarMonthExpense > 0) {
      const percent = ((highestExpense.value / calendarMonthExpense) * 100).toFixed(0);
      return {
        message: `💡 หมวด "${highestExpense.name}" เป็นรายจ่ายที่สูงที่สุดของเดือนนี้ (คิดเป็น ${percent}%) ลองพิจารณาว่าสามารถลดรายจ่ายส่วนนี้ลงได้ไหม เช่น ลดความถี่ลง หรือตั้งงบแยกให้ชัดเจนขึ้น`,
        status: "info"
      };
    }

    return { message: "🌟 ยอดเยี่ยมมาก! คุณบริหารรายจ่ายได้ดีและยังอยู่ในงบประมาณทุกหมวด พยายามรักษาวินัยแบบนี้ต่อไปนะ", status: "success" };
  }, [pieData, categoryExpenses, budgets, CATEGORIES, calendarMonthExpense]);

  // View Navigation
  const changeMonth = (offset) => {
    const [y, m] = viewMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + offset, 1);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    setViewMonth(`${d.getFullYear()}-` + mm);
  };

  const handleEdit = (tx) => {
    setEditingId(tx.id);
    setType(tx.type);
    setAmount(tx.amount.toString());
    setMemo(tx.memo);
    setCategory(tx.category || '');
    setPaymentMethod(tx.paymentMethod || 'โอน');
    setDateStr(tx.date.split('T')[0]);
    setSelectedProjectId(tx.projectId || '');
    setSelectedIncomeAccountId(tx.targetAccountId || '');
    setSelectedSourceAccountId(tx.sourceAccountId || '');
    setSelectedTargetAccountId(tx.type === 'transfer' ? (tx.targetAccountId || '') : '');
    setSourceSubAccount(tx.sourceSubAccount || 'personal');
    setTargetSubAccount(tx.targetSubAccount || 'personal');
    setExpenseType(tx.expenseType || 'normal');
    setIncomeType(tx.incomeType || 'normal');
    setRolloverNextMonth(!!tx.rolloverNextMonth);
    setCollapsedSections(prev => ({ ...prev, add_form: false }));
    setTimeout(() => {
      addFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleAddTransaction = (e) => {
    e.preventDefault();
    if (!amount || isNaN(amount) || amount <= 0) return;
    const isIncome = type === 'income';
    const isIncomeGrow = isIncome && isGrowAccountId(selectedIncomeAccountId);
    const isSourceGrow = (
      (type === 'transfer' && isGrowAccountId(selectedSourceAccountId)) ||
      (type === 'expense' && paymentMethod !== 'บัตรเครดิต' && paymentMethod !== 'ช้อปปี้' && isGrowAccountId(selectedSourceAccountId)) ||
      (type === 'cc_payment' && isGrowAccountId(selectedSourceAccountId))
    );
    const isTargetGrow = type === 'transfer' && isGrowAccountId(selectedTargetAccountId);

    const newTx = {
      id: editingId || Date.now().toString(),
      type, amount: parseFloat(amount),
      memo: memo || (isIncome ? 'รายรับ' : type === 'transfer' ? 'โอนเก็บ / ภายใน' : type === 'cc_payment' ? `ชำระบิล${paymentMethod === 'ช้อปปี้' ? 'ช้อปปี้' : 'บัตรเครดิต'}` : 'รายจ่าย'),
      category: (type === 'expense' && !selectedProjectId) || isIncome ? category : null,
      paymentMethod: type === 'expense' || type === 'cc_payment' ? paymentMethod : null,
      date: new Date(dateStr).toISOString(),
      projectId: selectedProjectId || null,
      targetAccountId: isIncome ? (selectedIncomeAccountId || null) : (type === 'transfer' ? (selectedTargetAccountId || null) : null),
      sourceAccountId: type === 'transfer' ? (selectedSourceAccountId || null) : ((type === 'expense' && paymentMethod !== 'บัตรเครดิต' && paymentMethod !== 'ช้อปปี้') || type === 'cc_payment' ? (selectedSourceAccountId || null) : null),
      sourceSubAccount: isSourceGrow ? (sourceSubAccount || 'personal') : null,
      targetSubAccount: (isIncomeGrow || isTargetGrow) ? (targetSubAccount || 'personal') : null,
      expenseType: type === 'expense' ? (expenseType || 'normal') : null,
      incomeType: isIncome ? (incomeType || 'normal') : null,
      rolloverNextMonth: (type === 'expense' && (paymentMethod === 'บัตรเครดิต' || paymentMethod === 'ช้อปปี้')) ? !!rolloverNextMonth : false
    };

    if (editingId) {
      setTransactions(prev => prev.map(t => t.id === editingId ? newTx : t));
      setEditingId(null);
    } else {
      setTransactions(prev => [newTx, ...prev]);
    }
    setAmount(''); setMemo(''); setExpenseType('normal'); setIncomeType('normal'); setRolloverNextMonth(false); setSourceSubAccount('personal'); setTargetSubAccount('personal');
  };

  const deleteTransaction = (id) => {
    if (confirm('ต้องการลบรายการนี้ใช่หรือไม่?')) setTransactions(prev => prev.filter(t => t.id !== id));
  };

  const addCategory = () => {
    const name = prompt('กรุณาใส่ชื่อหมวดหมู่ใหม่:');
    if (!name || CATEGORIES.includes(name)) return;
    const budget = prompt(`ตั้งค่างบประมาณสำหรับ "${name}":`, 1000);
    if (!budget || isNaN(budget)) return;
    setBudgets(prev => ({ ...prev, [name]: parseFloat(budget) }));
    setCategory(name);
  };

  const deleteCategory = (catToDelete) => {
    if (!catToDelete) return;
    if (CATEGORIES.length <= 1) {
      alert('คุณต้องมีหมวดหมู่อย่างน้อย 1 หมวด');
      return;
    }
    const hasTransactions = transactions.some(t => t.category === catToDelete);
    const msg = hasTransactions
      ? `หมวดหมู่ "${catToDelete}" มีรายการบันทึกอยู่ หากลบ รายการเหล่านั้นจะถูกเปลี่ยนเป็นหมวด "อื่นๆ" แทน\n\nยืนยันต้องการลบหรือไม่?`
      : `ต้องการลบหมวดหมู่ "${catToDelete}" ใช่หรือไม่?`;
    if (!confirm(msg)) return;

    setBudgets(prev => {
      const newBudgets = { ...prev };
      delete newBudgets[catToDelete];
      return newBudgets;
    });

    const remaining = CATEGORIES.filter(c => c !== catToDelete);
    const fallbackCat = remaining.includes('อื่นๆ') ? 'อื่นๆ' : (remaining[0] || 'อื่นๆ');
    setTransactions(prev => prev.map(t => t.category === catToDelete ? { ...t, category: fallbackCat } : t));
    if (category === catToDelete) setCategory(fallbackCat);
  };

  const addIncomeCategory = () => {
    const name = prompt('กรุณาใส่ชื่อหมวดหมู่รายรับใหม่:');
    if (!name || incomeCategories.includes(name)) return;
    setIncomeCategories(prev => [...prev, name]);
    setCategory(name);
  };

  const deleteIncomeCategory = (catToDelete) => {
    if (!catToDelete) return;
    if (incomeCategories.length <= 1) {
      alert('คุณต้องมีหมวดหมู่รายรับอย่างน้อย 1 หมวด');
      return;
    }
    const hasTransactions = transactions.some(t => t.type === 'income' && t.category === catToDelete);
    const msg = hasTransactions
      ? `หมวดหมู่รายรับ "${catToDelete}" มีรายการบันทึกอยู่ หากลบ รายการเหล่านั้นจะถูกเปลี่ยนเป็นหมวด "อื่นๆ" แทน\n\nยืนยันต้องการลบหรือไม่?`
      : `ต้องการลบหมวดหมู่รายรับ "${catToDelete}" ใช่หรือไม่?`;
    if (!confirm(msg)) return;

    setIncomeCategories(prev => prev.filter(c => c !== catToDelete));
    const remaining = incomeCategories.filter(c => c !== catToDelete);
    const fallback = remaining[0] || 'อื่นๆ';
    setTransactions(prev => prev.map(t => (t.type === 'income' && t.category === catToDelete) ? { ...t, category: fallback } : t));
    if (category === catToDelete) setCategory(fallback);
  };

  const addProject = () => {
    const name = prompt('กรุณาใส่ชื่อโปรเจคใหม่ (เช่น รีโนเวทห้อง):');
    if (!name) return;
    setProjects(prev => [...prev, { id: 'p_' + Date.now(), name }]);
  };

  const editProject = (id, currentName) => {
    const name = prompt('แก้ไขชื่อโปรเจค:', currentName);
    if (!name || name === currentName) return;
    setProjects(prev => prev.map(p => p.id === id ? { ...p, name } : p));
  };

  const deleteProject = (id) => {
    const hasTransactions = transactions.some(t => t.projectId === id);
    if (hasTransactions) {
      if (!confirm('โปรเจคนี้มีรายการรายจ่ายผูกอยู่ หากลบ โปรเจคในรายการเหล่านั้นจะกลายเป็น "ไม่มีโปรเจค" ยืนยันการลบใช่หรือไม่?')) return;
      setTransactions(prev => prev.map(t => t.projectId === id ? { ...t, projectId: null } : t));
    } else {
      if (!confirm('ต้องการลบโปรเจคพิเศษนี้ใช่หรือไม่?')) return;
    }
    setProjects(prev => prev.filter(p => p.id !== id));
    if (selectedProjectId === id) setSelectedProjectId('');
  };

  const addAccount = () => {
    const name = prompt('กรุณาใส่ชื่อบัญชีใหม่:', 'บัญชีใหม่');
    if (!name) return;
    const newId = 'acc_' + Date.now();
    setAccounts(prev => [...prev, { id: newId, name, balance: 0 }]);
    setEditingAccountId(newId);
    setTempAccountVal("0");
  };

  const editCategoryName = (oldCat) => {
    const newName = prompt(`เปลี่ยนชื่อหมวดหมู่ (พิมพ์ชื่อใหม่):`, oldCat);
    if (!newName || newName.trim() === '' || newName === oldCat) return;

    if (budgets[newName] !== undefined) {
      alert('ชื่อหมวดหมู่นี้มีอยู่แล้ว!');
      return;
    }

    setBudgets(prev => {
      const newBudgets = { ...prev };
      newBudgets[newName] = newBudgets[oldCat];
      delete newBudgets[oldCat];
      return newBudgets;
    });

    setTransactions(prev => prev.map(t => t.category === oldCat ? { ...t, category: newName } : t));
  };

  const updateAccountBalance = (id, newBalance) => {
    setAccounts(prev => prev.map(a => a.id === id ? { ...a, balance: newBalance } : a));
  };
  const handleEditBalance = (acc) => {
    setEditingAccountId(acc.id);
    if (isGrowAccount(acc)) {
      const cap = parseFloat(acc.capitalBalance) || 0;
      const pers = (parseFloat(acc.balance) || 0) - cap;
      setTempGrowPersonal(pers.toString());
      setTempGrowCapital(cap.toString());
    } else {
      setTempAccountVal(acc.balance);
    }
  };
  const saveBalance = (id) => {
    const acc = accounts.find(a => a.id === id);
    if (isGrowAccount(acc)) {
      const p = parseFloat(tempGrowPersonal) || 0;
      const c = parseFloat(tempGrowCapital) || 0;
      setAccounts(prev => prev.map(a => a.id === id ? { ...a, balance: p + c, capitalBalance: c } : a));
    } else {
      updateAccountBalance(id, tempAccountVal);
    }
    setEditingAccountId(null);
  };
  const editAccountName = (id, currentName) => {
    const name = prompt('แก้ไขชื่อบัญชี:', currentName);
    if (name) setAccounts(prev => prev.map(a => a.id === id ? { ...a, name } : a));
  };
  const deleteAccount = (id) => {
    if (accounts.length <= 1) return alert('คุณต้องมีอย่างน้อย 1 บัญชี');
    if (confirm('ต้องการลบบัญชีนี้ใช่หรือไม่?')) setAccounts(prev => prev.filter(a => a.id !== id));
  };

  const exportExcel = () => {
    const categoryRows = [['หมวดหมู่', 'รายจ่ายที่ใช้ไป (บาท)', 'งบประมาณ (บาท)']];
    CATEGORIES.forEach(cat => categoryRows.push([cat, categoryExpenses[cat] || 0, budgets[cat]]));

    const paymentRows = [['ช่องทางชำระเงิน', 'รายจ่ายเดือนรอบบิล (บาท)']];
    PAYMENT_METHODS.forEach(m => {
      if (m === 'บัตรเครดิต' || m === 'ช้อปปี้') {
        paymentRows.push([m + ' (รวมรูด)', paymentMethodSummary[m].total]);
        paymentRows.push(['  ↳ ยกมาจากเดือนก่อน (ปกติ)', paymentMethodSummary[m].fromPrevMonth]);
        paymentRows.push(['  ↳ ใช้จ่ายเดือนนี้ (ปกติ)', paymentMethodSummary[m].fromCurrentMonth]);
        if (paymentMethodSummary[m].project > 0) {
          paymentRows.push(['  ↳ รูดโปรเจคพิเศษ', paymentMethodSummary[m].project]);
        }
        if (paymentMethodSummary[m].paid > 0) {
          paymentRows.push(['  ↳ จ่ายบิลแล้ว', -paymentMethodSummary[m].paid]);
          paymentRows.push(['  ยอดหนี้บิลนี้ (คงเหลือ)', Math.max(0, paymentMethodSummary[m].total - paymentMethodSummary[m].paid)]);
        }
      } else {
        paymentRows.push([m, paymentMethodSummary[m]]);
      }
    });

    const projectRows = [['โปรเจคพิเศษ', 'รายจ่าย (รอบบิลนี้) (บาท)']];
    projects.forEach(p => projectRows.push([p.name, currentMonthProjectExpenses[p.id]]));

    const rows = [
      [`สรุปภาพรวม (รอบบิล ${viewMonth})`],
      ['รายรับปกติ (เงินเดือน/รายได้)', monthNormalIncome],
      ['เงินโอนคืน (คนอื่นโอนคืน)', monthRefundIncome],
      ['รายรับรวมทั้งหมด', monthIncome],
      ['รายจ่ายปกติ (จากเงินเดือน)', monthNormalExpense],
      ['รายจ่ายอื่นๆ (ไม่ได้เอาเงินเดือนจ่าย)', monthOtherExpense],
      ['รายจ่ายรวมทั้งหมด', monthExpense],
      ['* ยอดเหล่านี้ไม่รวมโปรเจคพิเศษ'],
      [],
      ['สรุปรายจ่ายแต่ละหมวดหมู่'],
      ...categoryRows,
      [],
      ['สรุปรายจ่ายแยกตามช่องทางชำระเงิน'],
      ...paymentRows,
      [],
      ['สรุปโปรเจคพิเศษ (รอบบิลนี้)'],
      ...projectRows
    ];

    let csvContent = '\uFEFF' + rows.map(e => e.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `SmartSaver-${viewMonth}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportBackup = () => {
    const data = JSON.stringify({ accounts, transactions, budgets, projects });
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `SmartSaver-Backup-${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const importBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (confirm('⚠️ การสำรองข้อมูล: ข้อมูลปัจจุบันในเครื่องนี้จะถูก "แทนที่" ด้วยข้อมูลจากไฟล์ทั้งหมด คุณแน่ใจหรือไม่?')) {
          if (parsed.accounts && Array.isArray(parsed.accounts)) setAccounts(parsed.accounts);
          if (parsed.transactions) setTransactions(parsed.transactions);
          if (parsed.budgets) setBudgets(parsed.budgets);
          if (parsed.projects) setProjects(parsed.projects);
          alert('✅ กู้คืนข้อมูลสำเร็จ!');
        }
      } catch (err) {
        alert('❌ ไฟล์ไม่ถูกต้อง หรือข้อมูลเสียหาย');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const formatMoney = (val) => val.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const displayDate = (isoString) => {
    const localDate = new Date(new Date(isoString).getTime() - tzOffset);
    return localDate.toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(' 00:00', '');
  };

  const PaymentChips = () => (
    <div className="flex flex-wrap gap-2 mt-1">
      {PAYMENT_METHODS.map(method => (
        <button key={method} type="button" onClick={() => setPaymentMethod(method)}
          className={`flex-1 min-w-[50px] py-1 px-1 rounded-lg text-sm transition-all border ${paymentMethod === method ? 'bg-blue-600/20 border-blue-500 text-blue-400 font-medium' : 'bg-transparent border-gray-600 text-gray-400 hover:border-gray-400'
            }`}
          style={paymentMethod === method ? { borderColor: 'var(--accent-blue)', color: 'var(--accent-blue)', backgroundColor: 'rgba(59, 130, 246, 0.1)' } : {}}
        >
          {method}
        </button>
      ))}
    </div>
  );

  const SubAccountSelector = ({ value, onChange, label = 'บัญชีย่อยของ Grow' }) => (
    <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: '12px', backgroundColor: 'rgba(15, 23, 42, 0.55)', border: '1px solid rgba(71, 85, 105, 0.6)' }}>
      <div style={{ fontSize: '11px', color: '#9ca3af', marginBottom: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span>{label}</span>
        <span style={{ fontSize: '10px', color: value === 'capital' ? '#fbbf24' : '#60a5fa' }}>{value === 'capital' ? '💼 เงินทุน' : '👤 ส่วนตัว (default)'}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
        <button
          type="button"
          onClick={() => onChange('personal')}
          style={{
            padding: '7px 8px',
            borderRadius: '10px',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            boxShadow: 'none',
            transition: 'all 0.15s ease',
            ...(value !== 'capital'
              ? { backgroundColor: 'rgba(59, 130, 246, 0.18)', border: '1px solid #3b82f6', color: '#93c5fd', fontWeight: 700 }
              : { backgroundColor: 'rgba(30, 41, 59, 0.7)', border: '1px solid rgba(71, 85, 105, 0.7)', color: '#9ca3af', fontWeight: 500 })
          }}
        >
          <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: value !== 'capital' ? '#60a5fa' : '#4b5563', flexShrink: 0 }} />
          <span>เงินส่วนตัว</span>
        </button>
        <button
          type="button"
          onClick={() => onChange('capital')}
          style={{
            padding: '7px 8px',
            borderRadius: '10px',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            boxShadow: 'none',
            transition: 'all 0.15s ease',
            ...(value === 'capital'
              ? { backgroundColor: 'rgba(245, 158, 11, 0.18)', border: '1px solid #f59e0b', color: '#fcd34d', fontWeight: 700 }
              : { backgroundColor: 'rgba(30, 41, 59, 0.7)', border: '1px solid rgba(71, 85, 105, 0.7)', color: '#9ca3af', fontWeight: 500 })
          }}
        >
          <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: value === 'capital' ? '#fbbf24' : '#4b5563', flexShrink: 0 }} />
          <span>เงินทุน</span>
        </button>
      </div>
    </div>
  );

  const formatAccountBadge = (accId, subAccount) => {
    const acc = accounts.find(a => a.id === accId);
    if (!acc) return '';
    return isGrowAccount(acc) ? `${acc.name} · ${getSubAccountLabel(subAccount)}` : acc.name;
  };

  const monthNames = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
  const [vY, vM] = viewMonth.split('-');
  const displayMonthStr = `${monthNames[parseInt(vM) - 1]} ${vY}`;

  return (
    <div className="app-container" style={{ paddingBottom: '3rem' }}>
      <header className="flex flex-col md:flex-row justify-between items-center mb-6 no-print">
        <div className="text-center md:text-left">
          <h1 className="text-3xl font-bold text-gradient mb-1">Smart Saver</h1>
          <p className="text-muted">ระบบสรุปรายรับ-รายจ่ายรายเดือน</p>
        </div>
        <div className="flex gap-2 mt-4 md:mt-0">
          <button onClick={exportExcel} className="btn-secondary text-sm" style={{ padding: '0.5rem 0.75rem' }}>
            <Download size={16} className="text-green-500" /> <span className="hidden sm:inline">Export Excel</span><span className="sm:hidden">Excel</span>
          </button>
          <button onClick={() => window.print()} className="btn-secondary text-sm" style={{ padding: '0.5rem 0.75rem' }}>
            <FileText size={16} className="text-red-500" /> <span className="hidden sm:inline">Export PDF</span><span className="sm:hidden">PDF</span>
          </button>
        </div>
      </header>

      {/* Sync Status Indicator */}
      <div className="flex justify-center mb-4 no-print">
        {syncStatus === 'loading' && (
          <div className="flex items-center gap-2 text-xs text-blue-400 bg-blue-500/10 px-3 py-1 rounded-full border border-blue-500/20">
            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
            กำลังเชื่อมต่อ Cloud...
          </div>
        )}
        {syncStatus === 'synced' && (
          <div className="flex items-center gap-2 text-xs text-green-400 bg-green-500/10 px-3 py-1 rounded-full border border-green-500/20">
            <div className="w-2 h-2 bg-green-500 rounded-full"></div>
            เชื่อมต่อ Cloud แล้ว (ข้อมูลล่าสุด)
          </div>
        )}
        {syncStatus === 'error' && (
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center gap-2 text-xs text-red-400 bg-red-500/10 px-3 py-1 rounded-full border border-red-500/20">
              <div className="w-2 h-2 bg-red-500 rounded-full"></div>
              เชื่อมต่อ Cloud ไม่สำเร็จ
            </div>
            <p className="text-[10px] text-red-500/70">
              {syncError?.includes('permission-denied') ? '⚠️ กฎความปลอดภัย (Rules) ใน Firebase อาจหมดอายุ' : syncError}
            </p>
          </div>
        )}
      </div>

      {/* Print Only Header */}
      <div className="hidden print:block text-center mb-6 text-black">
        <h1 className="text-2xl font-bold mb-2">สรุปรายรับ-รายจ่าย รอบบิล {displayMonthStr}</h1>
        <p>พิมพ์เมื่อ: {new Date().toLocaleString('th-TH')}</p>
      </div>

      <div className="flex justify-center items-center gap-4 mb-6 no-print w-full">
        <button onClick={() => changeMonth(-1)} className="btn-secondary rounded-full p-2"><ChevronLeft size={20} /></button>
        <h2 className="text-xl font-bold px-4 py-1 bg-slate-800/80 rounded border border-gray-700">รอบบิล {displayMonthStr}</h2>
        <button onClick={() => changeMonth(1)} className="btn-secondary rounded-full p-2"><ChevronRight size={20} /></button>
      </div>
      <p className="text-center text-xs text-muted mb-6 no-print">* รายจ่ายบัตรเครดิต/ช้อปปี้ คิดตามเดือนที่บันทึกเป็นหลัก (สามารถเลือก "ยกยอดไปรอบบิลเดือนหน้า" ได้ตอนบันทึกรายการ)</p>

      {/* Accounts Section — full-width grid of cards */}
      <section className="mb-6 no-print">
        <div className="flex items-center justify-between mb-3 px-1 gap-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <Wallet size={18} style={{ color: 'var(--accent-blue)' }} />
            <h2 className="text-sm sm:text-base font-bold whitespace-nowrap">บัญชีเงินต้น</h2>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 justify-end">
            <span className="text-[11px] sm:text-xs text-muted whitespace-nowrap hidden sm:inline">รวมคงเหลือ</span>
            <span className="text-sm sm:text-base font-bold text-blue-400 whitespace-nowrap">฿{formatMoney(Object.values(monthlyAccountBalances.end).reduce((a,b)=>a+b,0))}</span>
            <button onClick={() => addAccount()} className="text-xs bg-slate-700 hover:bg-slate-600 text-white rounded px-2 py-1 transition-colors shrink-0">+ เพิ่ม</button>
            <button onClick={() => toggleSection('accounts')} className="text-gray-500 hover:text-gray-300 p-1 bg-transparent border-none shadow-none shrink-0">
              {collapsedSections['accounts'] ? <ChevronDown size={18}/> : <ChevronUp size={18}/>}
            </button>
          </div>
        </div>
        {!collapsedSections['accounts'] && (
          <div className="accounts-grid">
            {accounts.map(acc => (
              <div key={acc.id} className="glass-card account-card-item">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                  <span onClick={() => editAccountName(acc.id, acc.name)} title="แตะเพื่อแก้ไขชื่อ"
                    className="account-name-label">
                    {acc.name}
                  </span>
                  <button onClick={() => deleteAccount(acc.id)}
                    style={{ background: 'transparent', border: 'none', boxShadow: 'none', padding: 0, color: '#6b7280', fontSize: '12px', lineHeight: 1, cursor: 'pointer', flexShrink: 0 }}>×</button>
                </div>
                {editingAccountId === acc.id ? (
                  isGrowAccount(acc) ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '2px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '9px', color: '#60a5fa', width: '34px', flexShrink: 0 }}>ส่วนตัว</span>
                        <input type="number" value={tempGrowPersonal}
                          onChange={e => setTempGrowPersonal(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') saveBalance(acc.id); }}
                          style={{ width: '100%', minWidth: 0, height: '20px', fontSize: '11px', padding: '0 4px', boxShadow: 'none' }} autoFocus />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '9px', color: '#fbbf24', width: '34px', flexShrink: 0 }}>เงินทุน</span>
                        <input type="number" value={tempGrowCapital}
                          onChange={e => setTempGrowCapital(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') saveBalance(acc.id); }}
                          style={{ width: '100%', minWidth: 0, height: '20px', fontSize: '11px', padding: '0 4px', boxShadow: 'none' }} />
                        <button onClick={() => saveBalance(acc.id)}
                          style={{ fontSize: '11px', padding: '0 6px', height: '20px', flexShrink: 0 }}>✓</button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <input type="number" value={tempAccountVal}
                        onChange={e => setTempAccountVal(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') saveBalance(acc.id); }}
                        style={{ width: '100%', minWidth: 0, height: '22px', fontSize: '12px', padding: '0 4px', boxShadow: 'none' }} autoFocus />
                      <button onClick={() => saveBalance(acc.id)}
                        style={{ fontSize: '11px', padding: '0 6px', height: '22px', flexShrink: 0 }}>✓</button>
                    </div>
                  )
                ) : (
                  <>
                    <div onClick={() => handleEditBalance(acc)} title="แตะเพื่อแก้ไขยอดตั้งต้น"
                      className="account-balance-val">
                      ฿{formatMoney(monthlyAccountBalances.end[acc.id] || 0)}
                    </div>
                    {isGrowAccount(acc) && (
                      <div onClick={() => handleEditBalance(acc)} title="แตะเพื่อแก้ไขยอดตั้งต้น (ส่วนตัว / เงินทุน)"
                        style={{ display: 'flex', flexDirection: 'column', gap: '1px', marginTop: '2px', paddingTop: '3px', borderTop: '1px solid rgba(71,85,105,0.4)', fontSize: '10px', lineHeight: 1.25, cursor: 'pointer' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9ca3af' }}>
                          <span>ส่วนตัว</span>
                          <span style={{ color: '#60a5fa', fontWeight: 600 }}>฿{formatMoney(growSubBalances.personal)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#9ca3af' }}>
                          <span>เงินทุน</span>
                          <span style={{ color: '#fbbf24', fontWeight: 600 }}>฿{formatMoney(growSubBalances.capital)}</span>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mb-6 no-print w-full">
        <div className="glass-card balance-overview-card">
          <div className="balance-overview-left">
            <div className="flex justify-between items-center">
              <div className="text-left">
                <h2 className="text-sm font-bold text-gray-300">เงินคงเหลือ (ในบัญชี)</h2>
                <div className="text-xs text-muted pr-2 hidden sm:block">รวมเงินต้น + รับ - จ่าย (ไม่รวมรูดบัตร) - จ่ายบิลบัตร</div>
              </div>
              <div className={`text-2xl font-black whitespace-nowrap ${currentBalance < 0 ? 'text-red-500' : 'text-green-500'}`}>
                ฿ {formatMoney(currentBalance)}
              </div>
            </div>
          </div>
          <div className="balance-overview-right">
            <div className="flex justify-between items-center">
              <div className="text-left">
                <h2 className="text-sm font-bold text-indigo-400">หนี้บัตร/ช้อปปี้ (รอจ่าย)</h2>
                <div className="text-xs text-muted">ยอดรูดสะสม - ยอดจ่ายบิลสะสม</div>
              </div>
              <div className="text-right flex items-center justify-end gap-3 sm:gap-4">
                <div className={`text-base font-black whitespace-nowrap ${currentCCDebt > 0 ? 'text-orange-400' : 'text-green-500'}`}>
                  💳 ฿ {formatMoney(Math.max(0, currentCCDebt))}
                </div>
                <div className={`text-base font-black whitespace-nowrap ${currentShopeeDebt > 0 ? 'text-orange-400' : 'text-green-500'}`}>
                  🧡 ฿ {formatMoney(Math.max(0, currentShopeeDebt))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="summary-cards-grid">
        <div className="glass-card summary-card-item">
          <div className="flex items-center justify-between mb-1 group cursor-pointer" onClick={() => toggleSection('income_card')}>
            <div className="flex items-center gap-1.5 min-w-0">
              <ArrowUpCircle className="text-green shrink-0" size={18} />
              <h3 className="font-medium text-muted text-xs sm:text-sm truncate">
                รายรับปกติ<span className="hidden sm:inline"> (รอบบิลนี้)</span>
              </h3>
            </div>
            <button className="text-gray-500 group-hover:text-gray-300 p-0.5 no-print shrink-0">
              {collapsedSections['income_card'] ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>
          {!collapsedSections['income_card'] && (
            <div className="flex flex-col flex-1 justify-between">
              <div>
                <p className="text-lg sm:text-xl font-bold text-green">฿ {formatMoney(monthNormalIncome)}</p>
                <div className="text-[10px] sm:text-[11px] text-muted truncate mt-0.5">เงินเดือน / รายได้รอบบิลนี้</div>
              </div>
            </div>
          )}
        </div>

        <div className="glass-card summary-card-item">
          <div className="flex items-center justify-between mb-1 group cursor-pointer" onClick={() => toggleSection('refund_income_card')}>
            <div className="flex items-center gap-1.5 min-w-0">
              <ArrowUpCircle className="text-teal-400 shrink-0" size={18} />
              <h3 className="font-medium text-muted text-xs sm:text-sm truncate">
                เงินโอนคืน<span className="hidden sm:inline"> (รอบบิลนี้)</span>
              </h3>
            </div>
            <button className="text-gray-500 group-hover:text-gray-300 p-0.5 no-print shrink-0">
              {collapsedSections['refund_income_card'] ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>
          {!collapsedSections['refund_income_card'] && (
            <div className="flex flex-col flex-1 justify-between">
              <div>
                <p className="text-lg sm:text-xl font-bold text-teal-400">฿ {formatMoney(monthRefundIncome)}</p>
                <div className="text-[10px] sm:text-[11px] text-muted truncate mt-0.5">คนอื่นโอนคืน / เงินคืน</div>
              </div>
            </div>
          )}
        </div>

        <div className="glass-card summary-card-item">
          <div className="flex items-center justify-between mb-1 group cursor-pointer" onClick={() => toggleSection('expense_card')}>
            <div className="flex items-center gap-1.5 min-w-0">
              <ArrowDownCircle className="text-red shrink-0" size={18} />
              <h3 className="font-medium text-muted text-xs sm:text-sm truncate">
                รายจ่ายปกติ<span className="hidden sm:inline"> (รอบบิลนี้)</span>
              </h3>
            </div>
            <button className="text-gray-500 group-hover:text-gray-300 p-0.5 no-print shrink-0">
              {collapsedSections['expense_card'] ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>
          {!collapsedSections['expense_card'] && (
            <div className="flex flex-col flex-1 justify-between">
              <div>
                <p className="text-lg sm:text-xl font-bold text-red">฿ {formatMoney(monthNormalExpense)}</p>
                <div className="text-[10px] sm:text-[11px] text-muted truncate mt-0.5">
                  จากเงินเดือน {monthNormalIncome > 0 && <span className="text-emerald-400 font-medium">(เหลือ ฿ {formatMoney(monthNormalIncome - monthNormalExpense)})</span>}
                </div>
              </div>
              <div className="summary-breakdown-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ color: '#9ca3af' }}>✅ จ่ายแล้ว (โอน/เงินสด)</span>
                  <span style={{ fontWeight: 700, color: '#e5e7eb' }}>฿ {formatMoney(monthNormalExpenseBreakdown.paid)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ color: '#9ca3af' }}>💳 บัตรเครดิต (ยังไม่จ่าย)</span>
                  <span style={{ fontWeight: 700, color: '#fb923c' }}>฿ {formatMoney(monthNormalExpenseBreakdown.cc)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ color: '#9ca3af' }}>🛒 ช้อปปี้ (ยังไม่จ่าย)</span>
                  <span style={{ fontWeight: 700, color: '#fb923c' }}>฿ {formatMoney(monthNormalExpenseBreakdown.shopee)}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="glass-card summary-card-item">
          <div className="flex items-center justify-between mb-1 group cursor-pointer" onClick={() => toggleSection('other_expense_card')}>
            <div className="flex items-center gap-1.5 min-w-0">
              <ArrowDownCircle className="text-amber-500 shrink-0" size={18} />
              <h3 className="font-medium text-muted text-xs sm:text-sm truncate">
                รายจ่ายอื่นๆ<span className="hidden sm:inline"> (รอบบิลนี้)</span>
              </h3>
            </div>
            <button className="text-gray-500 group-hover:text-gray-300 p-0.5 no-print shrink-0">
              {collapsedSections['other_expense_card'] ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>
          {!collapsedSections['other_expense_card'] && (
            <div className="flex flex-col flex-1 justify-between">
              <div>
                <p className="text-lg sm:text-xl font-bold text-amber-500">฿ {formatMoney(monthOtherExpense)}</p>
                <div className="text-[10px] sm:text-[11px] text-muted truncate mt-0.5">
                  ไม่ได้เอาเงินเดือนจ่าย
                </div>
              </div>
              <div className="summary-breakdown-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ color: '#9ca3af' }}>👥 รายจ่ายของคนอื่น</span>
                  <span style={{ fontWeight: 700, color: '#e5e7eb' }}>฿ {formatMoney(monthOtherExpenseBreakdown.otherPeople)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ color: '#9ca3af' }}>💼 เงินทุน</span>
                  <span style={{ fontWeight: 700, color: '#c084fc' }}>฿ {formatMoney(monthOtherExpenseBreakdown.capital)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                  <span style={{ color: '#9ca3af' }}>👤 ของเรา (ไม่ได้เอาเงินเดือนจ่าย)</span>
                  <span style={{ fontWeight: 700, color: '#e5e7eb' }}>฿ {formatMoney(monthOtherExpenseBreakdown.own)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="dashboard-grid" style={{ alignItems: 'start' }}>
        <div className="flex flex-col gap-6 w-full min-w-0 print:hidden">
          <div ref={addFormRef} className="glass-card no-print" style={{ scrollMarginTop: '16px' }}>
            <div className="flex justify-between items-center mb-4 group cursor-pointer" onClick={() => toggleSection('add_form')}>
              <h2 className="text-xl font-bold flex items-center gap-2">
                {editingId ? <Edit2 size={20} /> : <Plus size={20} />} {editingId ? 'แก้ไขรายการ' : 'เพิ่มรายการใหม่'}
              </h2>
              <button className="text-gray-500 group-hover:text-gray-300 p-1 no-print">
                {collapsedSections['add_form'] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
              </button>
            </div>
            {!collapsedSections['add_form'] && (
              <form onSubmit={handleAddTransaction} className="flex flex-col gap-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-sm md:text-base">
                  <button type="button" className={`py-1 sm:py-2 rounded-lg font-medium transition ${type === 'income' ? 'bg-green-600 border border-green-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]' : 'bg-transparent border border-gray-600 text-gray-400'}`} style={type === 'income' ? { backgroundColor: 'var(--accent-green)', borderColor: 'var(--accent-green)' } : {}} onClick={() => setType('income')}>รายรับ</button>
                  <button type="button" className={`py-1 sm:py-2 rounded-lg font-medium transition ${type === 'expense' ? 'bg-red-600 border border-red-500 text-white shadow-[0_0_15px_rgba(239,68,68,0.4)]' : 'bg-transparent border border-gray-600 text-gray-400'}`} style={type === 'expense' ? { backgroundColor: 'var(--accent-red)', borderColor: 'var(--accent-red)' } : {}} onClick={() => setType('expense')}>รายจ่าย</button>
                  <button type="button" className={`py-1 sm:py-2 rounded-lg font-medium transition ${type === 'cc_payment' ? 'bg-indigo-600 border border-indigo-500 text-white shadow-[0_0_15px_rgba(79,70,229,0.4)]' : 'bg-transparent border border-gray-600 text-gray-400'}`} onClick={() => { setType('cc_payment'); if (paymentMethod !== 'บัตรเครดิต' && paymentMethod !== 'ช้อปปี้') setPaymentMethod('บัตรเครดิต'); }}>จ่ายบิล</button>
                  <button type="button" className={`py-1 sm:py-2 rounded-lg font-medium transition ${type === 'transfer' ? 'bg-teal-600 border border-teal-500 text-white shadow-[0_0_15px_rgba(20,184,166,0.4)]' : 'bg-transparent border border-gray-600 text-gray-400'}`} style={type === 'transfer' ? { backgroundColor: '#0d9488', borderColor: '#0d9488' } : {}} onClick={() => setType('transfer')}>โอนย้าย/เก็บ</button>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label>วันที่</label>
                    <input type="date" required value={dateStr} onChange={e => setDateStr(e.target.value)} />
                  </div>
                  <div>
                    <label>จำนวนเงิน (บาท)</label>
                    <input type="number" required min="0.01" step="0.01" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} />
                  </div>
                </div>

                <div>
                  <label>รายละเอียด</label>
                  <input type="text" placeholder={type === 'expense' ? 'เช่น เติมน้ำมัน...' : type === 'cc_payment' ? 'เช่น จ่ายบิลบัตรเครดิตรอบเดือน...' : type === 'transfer' ? 'เช่น โอนเงินเข้าออมทรัพย์...' : (incomeType === 'refund' ? 'เช่น เพื่อนโอนค่าข้าวคืน...' : 'เช่น เงินเดือน...')} value={memo} onChange={e => setMemo(e.target.value)} />
                </div>

                {type !== 'cc_payment' && type !== 'transfer' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {type === 'income' && (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <label style={{ fontSize: '13px', fontWeight: 600, color: '#d1d5db', marginBottom: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span>ประเภทรายรับ</span>
                          <span style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 400 }}>
                            {incomeType === 'normal' ? '✓ เงินเดือน / รายได้รอบบิลนี้' : '✓ คนอื่นโอนคืน / เงินคืน'}
                          </span>
                        </label>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={() => setIncomeType('normal')}
                            style={{
                              padding: '9px 10px',
                              borderRadius: '10px',
                              fontSize: '13px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              boxShadow: 'none',
                              transition: 'all 0.15s ease',
                              ...(incomeType === 'normal'
                                ? { backgroundColor: 'rgba(16, 185, 129, 0.16)', border: '1px solid #10b981', color: '#6ee7b7', fontWeight: 700 }
                                : { backgroundColor: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(71, 85, 105, 0.7)', color: '#9ca3af', fontWeight: 500 })
                            }}
                          >
                            <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: incomeType === 'normal' ? '#10b981' : '#4b5563', flexShrink: 0 }} />
                            <span>รายรับปกติ (default)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIncomeType('refund')}
                            style={{
                              padding: '9px 10px',
                              borderRadius: '10px',
                              fontSize: '13px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              boxShadow: 'none',
                              transition: 'all 0.15s ease',
                              ...(incomeType === 'refund'
                                ? { backgroundColor: 'rgba(20, 184, 166, 0.16)', border: '1px solid #14b8a6', color: '#5eead4', fontWeight: 700 }
                                : { backgroundColor: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(71, 85, 105, 0.7)', color: '#9ca3af', fontWeight: 500 })
                            }}
                          >
                            <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: incomeType === 'refund' ? '#14b8a6' : '#4b5563', flexShrink: 0 }} />
                            <span>เงินโอนคืน</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div>
                      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <span>{type === 'income' ? 'หมวดหมู่รายรับ' : 'หมวดหมู่ (ปกติ)'}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <button
                            type="button"
                            onClick={type === 'income' ? addIncomeCategory : addCategory}
                            style={{ fontSize: '11px', color: '#60a5fa', background: 'transparent', border: 'none', padding: '2px 4px', boxShadow: 'none', cursor: 'pointer' }}
                          >
                            + เพิ่มหมวด
                          </button>
                          {((type === 'income' && incomeCategories.length > 1) || (type === 'expense' && CATEGORIES.length > 1)) && (
                            <button
                              type="button"
                              onClick={() => type === 'income' ? deleteIncomeCategory(category) : deleteCategory(category)}
                              style={{ fontSize: '11px', color: '#f87171', background: 'transparent', border: 'none', padding: '2px 4px', boxShadow: 'none', cursor: 'pointer' }}
                              title={`ลบหมวด "${category}"`}
                            >
                              ลบหมวดนี้
                            </button>
                          )}
                        </div>
                      </label>
                      <select value={category} onChange={e => {
                        const val = e.target.value;
                        setCategory(val);
                        if (type === 'expense' && val === 'ค่าใช้จ่ายของคนอื่น') {
                          setExpenseType('other');
                        }
                      }} disabled={type === 'expense' && !!selectedProjectId}>
                        {type === 'income'
                          ? incomeCategories.map(cat => <option key={cat} value={cat}>{cat}</option>)
                          : CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)
                        }
                      </select>
                    </div>
                    {type === 'income' && (
                      <div>
                        <label>เข้าบัญชี (ถ้ามี)</label>
                        <select value={selectedIncomeAccountId} onChange={e => setSelectedIncomeAccountId(e.target.value)}>
                          {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                        </select>
                        {isGrowAccountId(selectedIncomeAccountId) && (
                          <SubAccountSelector value={targetSubAccount} onChange={setTargetSubAccount} label="เข้าบัญชีย่อยของ Grow" />
                        )}
                      </div>
                    )}
                    {type === 'expense' && (
                      <>
                        {paymentMethod !== 'บัตรเครดิต' && paymentMethod !== 'ช้อปปี้' && (
                          <div>
                            <label>หักจากบัญชี</label>
                            <select value={selectedSourceAccountId} onChange={e => setSelectedSourceAccountId(e.target.value)}>
                              {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                            </select>
                            {isGrowAccountId(selectedSourceAccountId) && (
                              <SubAccountSelector value={sourceSubAccount} onChange={setSourceSubAccount} label="หักจากบัญชีย่อยของ Grow" />
                            )}
                          </div>
                        )}

                        <div style={{ gridColumn: '1 / -1' }}>
                          <label style={{ fontSize: '13px', fontWeight: 600, color: '#d1d5db', marginBottom: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span>ประเภทรายจ่าย</span>
                            <span style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 400 }}>
                              {expenseType === 'normal'
                                ? '✓ จ่ายจากเงินเดือนรอบบิลนี้'
                                : expenseType === 'capital'
                                ? '✓ รายจ่ายเงินทุน (ไม่หักเงินเดือน)'
                                : '✓ ไม่ได้เอาเงินเดือนจ่าย'}
                            </span>
                          </label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                            <button
                              type="button"
                              onClick={() => setExpenseType('normal')}
                              style={{
                                padding: '9px 6px',
                                borderRadius: '10px',
                                fontSize: '12px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                                boxShadow: 'none',
                                transition: 'all 0.15s ease',
                                ...(expenseType === 'normal'
                                  ? { backgroundColor: 'rgba(239, 68, 68, 0.16)', border: '1px solid #ef4444', color: '#fca5a5', fontWeight: 700 }
                                  : { backgroundColor: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(71, 85, 105, 0.7)', color: '#9ca3af', fontWeight: 500 })
                              }}
                            >
                              <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: expenseType === 'normal' ? '#ef4444' : '#4b5563', flexShrink: 0 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>รายจ่ายปกติ</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpenseType('other')}
                              style={{
                                padding: '9px 6px',
                                borderRadius: '10px',
                                fontSize: '12px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                                boxShadow: 'none',
                                transition: 'all 0.15s ease',
                                ...(expenseType === 'other'
                                  ? { backgroundColor: 'rgba(245, 158, 11, 0.16)', border: '1px solid #f59e0b', color: '#fcd34d', fontWeight: 700 }
                                  : { backgroundColor: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(71, 85, 105, 0.7)', color: '#9ca3af', fontWeight: 500 })
                              }}
                            >
                              <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: expenseType === 'other' ? '#f59e0b' : '#4b5563', flexShrink: 0 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>รายจ่ายอื่นๆ</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setExpenseType('capital');
                                if (isGrowAccountId(selectedSourceAccountId)) setSourceSubAccount('capital');
                              }}
                              style={{
                                padding: '9px 6px',
                                borderRadius: '10px',
                                fontSize: '12px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '6px',
                                boxShadow: 'none',
                                transition: 'all 0.15s ease',
                                ...(expenseType === 'capital'
                                  ? { backgroundColor: 'rgba(168, 85, 247, 0.18)', border: '1px solid #a855f7', color: '#d8b4fe', fontWeight: 700 }
                                  : { backgroundColor: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(71, 85, 105, 0.7)', color: '#9ca3af', fontWeight: 500 })
                              }}
                            >
                              <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: expenseType === 'capital' ? '#a855f7' : '#4b5563', flexShrink: 0 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>เงินทุน</span>
                            </button>
                          </div>
                        </div>

                        <div style={{ gridColumn: '1 / -1' }}>
                          <label>ช่องทางชำระเงิน</label>
                          <PaymentChips />
                          {(paymentMethod === 'บัตรเครดิต' || paymentMethod === 'ช้อปปี้') && (
                            <div
                              onClick={() => setRolloverNextMonth(prev => !prev)}
                              style={{
                                marginTop: '10px',
                                padding: '10px 12px',
                                borderRadius: '12px',
                                backgroundColor: rolloverNextMonth ? 'rgba(59, 130, 246, 0.12)' : 'rgba(15, 23, 42, 0.55)',
                                border: rolloverNextMonth ? '1px solid rgba(59, 130, 246, 0.5)' : '1px solid rgba(71, 85, 105, 0.6)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '12px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                <span style={{ fontSize: '13px', fontWeight: 600, color: '#e5e7eb', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span>🗓️</span> ยกยอดไปรอบบิลเดือนหน้า
                                </span>
                                <span style={{ fontSize: '11px', color: rolloverNextMonth ? '#93c5fd' : '#9ca3af' }}>
                                  {rolloverNextMonth ? '✓ ย้ายไปคิดเป็นรายจ่ายในรอบบิลเดือนถัดไป' : '✓ คิดเป็นรายจ่ายในเดือนนี้ตามปกติ (default)'}
                                </span>
                              </div>
                              <div
                                style={{
                                  width: '42px',
                                  height: '24px',
                                  borderRadius: '999px',
                                  backgroundColor: rolloverNextMonth ? '#3b82f6' : '#334155',
                                  position: 'relative',
                                  flexShrink: 0,
                                  transition: 'background-color 0.2s ease'
                                }}
                              >
                                <div
                                  style={{
                                    width: '18px',
                                    height: '18px',
                                    borderRadius: '999px',
                                    backgroundColor: '#ffffff',
                                    position: 'absolute',
                                    top: '3px',
                                    left: rolloverNextMonth ? '21px' : '3px',
                                    transition: 'left 0.2s ease',
                                    boxShadow: '0 1px 3px rgba(0,0,0,0.3)'
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {type === 'cc_payment' && (
                  <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label>บิลที่ต้องการจ่าย</label>
                        <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}>
                          <option value="บัตรเครดิต">💳 บิลบัตรเครดิต</option>
                          <option value="ช้อปปี้">🧡 บิลช้อปปี้</option>
                        </select>
                      </div>
                      <div>
                        <label>หักจากบัญชี</label>
                        <select value={selectedSourceAccountId} onChange={e => setSelectedSourceAccountId(e.target.value)}>
                          {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                        </select>
                        {isGrowAccountId(selectedSourceAccountId) && (
                          <SubAccountSelector value={sourceSubAccount} onChange={setSourceSubAccount} label="หักจากบัญชีย่อยของ Grow" />
                        )}
                      </div>
                    </div>

                    {/* Quick-fill: เลือกรอบบิลที่ต้องการจ่าย */}
                    {(() => {
                      const summary = paymentMethodSummary[paymentMethod] || { total: 0, paid: 0 };
                      const currentDue = Math.max(0, summary.total - summary.paid);
                      const nextDue = paymentMethod === 'บัตรเครดิต' ? nextCycleCCExpense : nextCycleShopeeExpense;
                      if (summary.total === 0 && nextDue === 0) return null;
                      const [nextY, nextM] = viewMonth.split('-').map(Number);
                      const nextDate = new Date(nextY, nextM, 1);
                      const nextMonthNames = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
                      const nextMonthStr = `${nextMonthNames[nextDate.getMonth()]} ${nextDate.getFullYear()}`;
                      return (
                        <div className="flex flex-col gap-1.5 p-3 bg-slate-800/60 rounded-xl border border-slate-700/50">
                          <div className="text-xs text-gray-400 font-medium mb-0.5">📋 กดเพื่อใส่ยอดที่ต้องการจ่าย</div>

                          {/* รอบบิลปัจจุบัน */}
                          <div className="flex justify-between items-center py-1.5 px-2 rounded-lg hover:bg-slate-700/40 transition-colors group">
                            <div className="flex flex-col">
                              <span className="text-sm text-gray-200">รอบบิลปัจจุบัน <span className="text-xs text-muted">({displayMonthStr})</span></span>
                              <span className="text-[11px] text-muted">ยอดค้างจ่ายรอบนี้</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setAmount(currentDue.toFixed(2))}
                              className="text-sm font-bold text-orange-400 hover:text-orange-300 bg-orange-400/10 hover:bg-orange-400/20 border border-orange-400/30 hover:border-orange-400/60 px-3 py-1 rounded-lg transition-all"
                            >
                              ฿ {formatMoney(currentDue)}
                            </button>
                          </div>

                          {/* รอบบิลถัดไป (ยกยอดไปเดือนหน้า) */}
                          {nextDue > 0 && (
                            <div className="flex justify-between items-center py-1.5 px-2 rounded-lg hover:bg-slate-700/40 transition-colors group">
                              <div className="flex flex-col">
                                <span className="text-sm text-gray-200">รอบบิลถัดไป <span className="text-xs text-muted">({nextMonthStr})</span></span>
                                <span className="text-[11px] text-blue-400/80">รายการที่เลือกยกยอดไปรอบหน้า — จ่ายล่วงหน้าได้</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setAmount(nextDue.toFixed(2))}
                                className="text-sm font-bold text-blue-400 hover:text-blue-300 bg-blue-400/10 hover:bg-blue-400/20 border border-blue-400/30 hover:border-blue-400/60 px-3 py-1 rounded-lg transition-all"
                              >
                                ฿ {formatMoney(nextDue)}
                              </button>
                            </div>
                          )}

                          {/* จ่ายรวมทั้ง 2 รอบ */}
                          {nextDue > 0 && currentDue > 0 && (
                            <div className="flex justify-between items-center py-1.5 px-2 rounded-lg hover:bg-slate-700/40 transition-colors border-t border-slate-700/60 mt-0.5 pt-2">
                              <div className="flex flex-col">
                                <span className="text-sm font-semibold text-green-400">จ่ายรวมทั้ง 2 รอบ</span>
                                <span className="text-[11px] text-muted">ปิดรอบนี้ + จ่ายล่วงหน้ารอบหน้า</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setAmount((currentDue + nextDue).toFixed(2))}
                                className="text-sm font-bold text-green-400 hover:text-green-300 bg-green-400/10 hover:bg-green-400/20 border border-green-400/30 hover:border-green-400/60 px-3 py-1 rounded-lg transition-all"
                              >
                                ฿ {formatMoney(currentDue + nextDue)}
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <div className="p-3 bg-indigo-900/30 border border-indigo-500/50 rounded-lg text-sm text-indigo-300">
                      ℹ️ การ <b>"จ่ายบิล"</b> จะหักยอดออกจาก <u className="px-1 text-white">เงินในบัญชี</u> และไปลดยอด <u className="px-1 text-white">หนี้สะสม</u> ให้โดยอัตโนมัติ (และไม่ถูกนับเป็นรายจ่ายซ้ำ)
                    </div>
                  </div>
                )}

                {type === 'transfer' && (
                  <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label>โอนจากบัญชี (ต้นทาง)</label>
                        <select value={selectedSourceAccountId} onChange={e => setSelectedSourceAccountId(e.target.value)}>
                          {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                        </select>
                        {isGrowAccountId(selectedSourceAccountId) && (
                          <SubAccountSelector value={sourceSubAccount} onChange={setSourceSubAccount} label="โอนออกจากบัญชีย่อย Grow" />
                        )}
                      </div>
                      <div>
                        <label>เข้าบัญชี (ปลายทาง)</label>
                        <select value={selectedTargetAccountId} onChange={e => setSelectedTargetAccountId(e.target.value)}>
                          {accounts.map(acc => <option key={acc.id} value={acc.id}>{acc.name}</option>)}
                        </select>
                        {isGrowAccountId(selectedTargetAccountId) && (
                          <SubAccountSelector value={targetSubAccount} onChange={setTargetSubAccount} label="เข้าบัญชีย่อย Grow" />
                        )}
                      </div>
                    </div>
                    <div className="p-3 bg-teal-900/30 border border-teal-500/50 rounded-lg text-sm text-teal-300">
                      ℹ️ <b>"โอนย้าย / เก็บเงิน"</b> ใช้จดบันทึกช่วยจำเมื่อโยกเงินระหว่างบัญชีของตัวเอง <u className="px-1 text-white">จะข้ามการคำนวณยอดเงินรวม</u> และไม่ถูกนับเป็นรายรับ/รายจ่ายให้ซ้ำซ้อน
                    </div>
                  </div>
                )}

                <div className="flex gap-2 mt-2">
                  <button type="submit" className="btn-primary flex-1">
                    {editingId ? 'อัพเดทรายการ' : 'บันทึกรายการ'}
                  </button>
                  {editingId && (
                    <button type="button" className="btn-secondary flex-1" onClick={() => {
                      setEditingId(null);
                      setAmount(''); setMemo(''); setExpenseType('normal'); setIncomeType('normal'); setSourceSubAccount('personal'); setTargetSubAccount('personal');
                    }}>
                      ยกเลิกแก้ไข
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          <div className="glass-card print:border-gray-300">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 gap-3 print:mb-2">
              <div className="flex items-center gap-2 group cursor-pointer" onClick={() => toggleSection('history')}>
                <h2 className="text-xl font-bold flex items-center gap-2 print:text-black">
                  <Calendar size={20} /> ประวัติรอบบิลนี้ ({displayMonthStr})
                </h2>
                <button className="text-gray-500 group-hover:text-gray-300 p-1 no-print shrink-0">
                  {collapsedSections['history'] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                </button>
              </div>
              {!collapsedSections['history'] && (
                <select
                  value={historyFilter}
                  onChange={e => setHistoryFilter(e.target.value)}
                  className="bg-slate-800 text-sm border-gray-700 py-1.5 px-3 w-full sm:w-auto h-auto min-h-[36px] no-print rounded-lg"
                >
                  <optgroup label="ประเภทรายการ">
                    <option value="all">รวมทุกรายการ</option>
                    <option value="income">รายรับรวมทั้งหมด (+)</option>
                    <option value="income_normal">รายรับปกติ (เงินเดือน/รายได้)</option>
                    <option value="income_refund">เงินโอนคืน (คนอื่นโอนคืน)</option>
                    <option value="expense_normal">รายจ่ายปกติ (จากเงินเดือน)</option>
                    <option value="expense_other">รายจ่ายอื่นๆ (ไม่ได้เอาเงินเดือนจ่าย)</option>
                    <option value="expense_capital">💼 เงินทุน</option>
                    <option value="expense_cash">จ่ายปกติ (เงินสด/โอน)</option>
                    <option value="credit_card">💳 บัตรเครดิต</option>
                    <option value="shopee">🧡 ช้อปปี้</option>
                    <option value="transfer">🔄 โอนย้ายบัญชี</option>
                  </optgroup>
                  <optgroup label="แยกรายจ่าย/โอน (ตามบัญชีที่หักเงิน)">
                    {accounts.map(acc => (
                      <option key={`out_from_${acc.id}`} value={`out_from_${acc.id}`}>หักจากบัญชี: {acc.name}</option>
                    ))}
                  </optgroup>
                  <optgroup label="แยกรายจ่ายตามหมวด">
                    {CATEGORIES.map(cat => (
                      <option key={`cat_${cat}`} value={`cat_${cat}`}>หมวด: {cat}</option>
                    ))}
                  </optgroup>
                </select>
              )}
            </div>
            {!collapsedSections['history'] && (
              <div className="flex flex-col gap-3 max-h-[500px] overflow-y-auto pr-2 print:max-h-none print:overflow-visible">
                {displayHistoryTransactions.length === 0 ? (
                  <p className="text-center text-muted py-4 print:text-black">ยังไม่มีรายการในหมวดที่เลือก</p>
                ) : (
                  displayHistoryTransactions.map(tx => (
                    <div key={tx.id} className="glass-card hover:bg-opacity-80 transaction-item flex justify-between items-center print:border-gray-300 print:text-black print:mb-2" style={{ padding: '0.75rem 1rem' }}>
                      <div className="flex flex-col min-w-0 flex-1 pr-3">
                        <span className="font-medium text-main print:text-black truncate">{tx.memo}</span>
                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                          <span className="text-[11px] text-muted font-light px-1.5 py-0.5 bg-slate-800 rounded border border-gray-700 print:border-gray-300 print:bg-transparent print:text-black whitespace-nowrap">
                            {displayDate(tx.date)}
                          </span>
                          {tx.type === 'income' && tx.category && (
                            <span className="text-[11px] text-green border border-green-500/30 px-1.5 py-0.5 rounded print:text-green-700 whitespace-nowrap">{tx.category}</span>
                          )}
                          {tx.type === 'income' && tx.incomeType === 'refund' && (
                            <span className="text-[11px] text-teal-400 border border-teal-400/40 bg-teal-400/10 px-1.5 py-0.5 rounded print:text-teal-700 whitespace-nowrap font-medium">
                              เงินโอนคืน
                            </span>
                          )}
                          {tx.type === 'income' && tx.targetAccountId && isGrowAccountId(tx.targetAccountId) && (
                            <span className="text-[11px] text-blue-300 border border-blue-400/30 px-1.5 py-0.5 rounded print:text-blue-700 whitespace-nowrap">
                              {formatAccountBadge(tx.targetAccountId, tx.targetSubAccount)}
                            </span>
                          )}
                          {tx.type === 'expense' && !tx.projectId && (
                            <span className="text-[11px] text-blue-400 border border-blue-400/30 px-1.5 py-0.5 rounded print:text-blue-700 whitespace-nowrap">{tx.category}</span>
                          )}
                          {tx.type === 'expense' && tx.expenseType === 'other' && (
                            <span className="text-[11px] text-amber-400 border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 rounded print:text-amber-700 whitespace-nowrap font-medium">
                              รายจ่ายอื่นๆ
                            </span>
                          )}
                          {tx.type === 'expense' && tx.expenseType === 'capital' && (
                            <span className="text-[11px] text-purple-300 border border-purple-400/40 bg-purple-400/10 px-1.5 py-0.5 rounded print:text-purple-700 whitespace-nowrap font-medium">
                              เงินทุน
                            </span>
                          )}
                          {tx.type === 'expense' && tx.projectId && (
                            <span className="text-[11px] text-purple-400 border border-purple-400/30 px-1.5 py-0.5 rounded flex items-center gap-1 print:text-purple-700 whitespace-nowrap">
                              <Briefcase size={10} /> {projects.find(p => p.id === tx.projectId)?.name || 'โปรเจค'}
                            </span>
                          )}
                          {tx.type === 'expense' && (
                            <span className="text-[11px] text-indigo-400 border border-indigo-400/30 px-1.5 py-0.5 rounded print:text-indigo-700 whitespace-nowrap">
                              {tx.paymentMethod === 'ช้อปปี้' ? '🧡 ' : ''}{tx.paymentMethod}{tx.sourceAccountId && tx.paymentMethod !== 'บัตรเครดิต' && tx.paymentMethod !== 'ช้อปปี้' && accounts.find(a => a.id === tx.sourceAccountId) ? ` (${formatAccountBadge(tx.sourceAccountId, tx.sourceSubAccount)})` : ''}
                            </span>
                          )}
                          {tx.type === 'expense' && tx.rolloverNextMonth && (() => {
                            const d = new Date(tx.date);
                            const calYYYYMM = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                            const isCurrentCalendar = calYYYYMM === viewMonth;
                            return (
                              <span className={`text-[11px] px-1.5 py-0.5 rounded whitespace-nowrap font-medium border ${
                                isCurrentCalendar
                                  ? 'text-orange-400 border-orange-400/40 bg-orange-400/10 print:text-orange-700'
                                  : 'text-blue-400 border-blue-400/40 bg-blue-400/10 print:text-blue-700'
                              }`}>
                                {isCurrentCalendar ? 'ยกยอดไปรอบหน้า (ไม่คิดในรอบนี้)' : 'ยกยอดมาจากรอบก่อน'}
                              </span>
                            );
                          })()}
                          {tx.type === 'cc_payment' && (
                            <span className="text-[11px] text-indigo-300 border border-indigo-500/50 px-1.5 py-0.5 rounded print:text-indigo-700 whitespace-nowrap">
                              {tx.paymentMethod === 'ช้อปปี้' ? '🧡 บิลช้อปปี้' : '💳 บิลบัตรเครดิต'}{tx.sourceAccountId && accounts.find(a => a.id === tx.sourceAccountId) ? ` (${formatAccountBadge(tx.sourceAccountId, tx.sourceSubAccount)})` : ''}
                            </span>
                          )}
                          {tx.type === 'transfer' && (
                            <span className="text-[11px] text-teal-300 border border-teal-500/50 px-1.5 py-0.5 rounded print:text-teal-700 whitespace-nowrap">
                              🔄 โอน {tx.sourceAccountId && accounts.find(a => a.id === tx.sourceAccountId) ? formatAccountBadge(tx.sourceAccountId, tx.sourceSubAccount) : 'ภายใน'}
                              {tx.targetAccountId && accounts.find(a => a.id === tx.targetAccountId) ? ` → ${formatAccountBadge(tx.targetAccountId, tx.targetSubAccount)}` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        {(() => {
                          const isRolloverOut = tx.type === 'expense' && tx.rolloverNextMonth && `${new Date(tx.date).getFullYear()}-${String(new Date(tx.date).getMonth() + 1).padStart(2, '0')}` === viewMonth;
                          return (
                            <span className={`font-bold ${
                              isRolloverOut
                                ? 'text-gray-500 line-through print:text-gray-400'
                                : tx.type === 'income'
                                ? 'text-green print:text-green-700'
                                : tx.type === 'transfer'
                                ? 'text-teal-400 print:text-teal-700'
                                : tx.type === 'cc_payment'
                                ? 'text-indigo-400 print:text-indigo-700'
                                : 'text-red print:text-red-700'
                            }`}>
                              {tx.type === 'income' ? '+' : tx.type === 'transfer' ? '↔' : '-'} {formatMoney(tx.amount)}
                            </span>
                          );
                        })()}
                        <div className="flex gap-1 sm:gap-2 items-center ml-2">
                          <button onClick={() => handleEdit(tx)} className="text-gray-400 hover:text-blue-400 transition-colors bg-transparent p-1 shadow-none no-print"> <Edit2 size={16} /> </button>
                          <button onClick={() => deleteTransaction(tx.id)} className="text-gray-400 hover:text-red-400 transition-colors bg-transparent p-1 shadow-none no-print"> <Trash2 size={16} /> </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-6 w-full min-w-0 print:mb-8">
          <div className="glass-card">
            <div className="flex justify-between items-center mb-6 group cursor-pointer" onClick={() => toggleSection('payment')}>
              <h2 className="text-xl font-bold flex items-center gap-2 print:text-black">
                <CreditCard size={20} /> สรุปแยกช่องทาง (รอบบิลนี้)
              </h2>
              <button className="text-gray-500 group-hover:text-gray-300 p-1 no-print">
                {collapsedSections['payment'] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
              </button>
            </div>

            {!collapsedSections['payment'] && (
              <div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {PAYMENT_METHODS.map(m => {
                    if (m === 'บัตรเครดิต' || m === 'ช้อปปี้') {
                      const d = paymentMethodSummary[m];
                      return (
                        <div key={'m-' + m} className="col-span-2 flex flex-col gap-1 bg-slate-800/50 p-2.5 rounded print:border print:border-gray-300">
                          <div className="flex justify-between items-center mb-1 pb-1 border-b border-gray-700 print:border-gray-300">
                            <span className="text-gray-300 print:text-black font-medium">{m} <span className="text-[10px] text-indigo-400 print:text-indigo-600 font-normal">(รวมยอด)</span></span>
                            <span className="font-bold print:text-black">฿ {formatMoney(d.total)}</span>
                          </div>
                          <div className="flex justify-between items-center pl-2 text-xs opacity-80 print:text-black">
                            <span>↳ ยกมาจากเดือนก่อน (ปกติ)</span>
                            <span>฿ {formatMoney(d.fromPrevMonth)}</span>
                          </div>
                          <div className="flex justify-between items-center pl-2 text-xs opacity-80 print:text-black">
                            <span>↳ ใช้จ่ายเดือนนี้ (ปกติ)</span>
                            <span>฿ {formatMoney(d.fromCurrentMonth)}</span>
                          </div>
                          {d.project > 0 && (
                            <div className="flex justify-between items-center pl-2 text-xs text-purple-400 print:text-purple-600">
                              <span>↳ รูดโปรเจคพิเศษ (รอบบิลนี้)</span>
                              <span>฿ {formatMoney(d.project)}</span>
                            </div>
                          )}
                          {d.paid > 0 && (
                            <div className="flex justify-between items-center pl-2 text-xs text-green-400 print:text-green-600 mt-1 pt-1 border-t border-gray-700/50">
                              <span>↳ จ่ายบิลแล้ว (ในรอบบิลนี้)</span>
                              <span>- ฿ {formatMoney(d.paid)}</span>
                            </div>
                          )}
                          {d.paid > 0 && (
                            <div className="flex justify-between items-center pl-2 text-xs font-bold text-orange-400 print:text-black">
                              <span>ยอดหนี้บิลนี้ (คงเหลือ)</span>
                              <span>฿ {formatMoney(Math.max(0, d.total - d.paid))}</span>
                            </div>
                          )}
                        </div>
                      );
                    } else {
                      return (
                        <div key={'m-' + m} className="flex justify-between bg-slate-800/50 p-2.5 rounded print:border print:border-gray-300">
                          <span className="text-gray-300 print:text-black">{m}</span>
                          <span className="font-medium print:text-black">฿ {formatMoney(paymentMethodSummary[m])}</span>
                        </div>
                      );
                    }
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="glass-card">
            <div className="flex justify-between items-center mb-4 group cursor-pointer" onClick={() => toggleSection('budget')}>
              <h2 className="text-xl font-bold flex items-center gap-2 print:text-black">
                <PieChartIcon size={20} /> เป้าหมายรายจ่าย (เฉพาะเดือนนี้)
              </h2>
              <div className="flex items-center gap-2">
                <button onClick={(e) => { e.stopPropagation(); addCategory(); }} className="btn-secondary flex items-center gap-1 text-xs no-print" style={{ padding: '0.4rem 0.6rem' }}>
                  <Plus size={14} /> เพิ่มหมวด
                </button>
                <button className="text-gray-500 group-hover:text-gray-300 p-1 no-print">
                  {collapsedSections['budget'] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
                </button>
              </div>
            </div>

            {!collapsedSections['budget'] && (
              <>
                <p className="text-xs text-muted mb-6 opacity-75 no-print">💡 แตะที่ตัวเลขยอดเงิน / งบ เพื่อแก้ไขเป้าหมาย</p>

                <div className="budget-cards-grid">
                  {CATEGORIES.map(cat => {
                    const spent = categoryExpenses[cat] || 0;
                    const limit = budgets[cat] || 0;
                    const remaining = limit - spent;
                    const percent = limit > 0 ? Math.min((spent / limit) * 100, 100) : (spent > 0 ? 100 : 0);
                    const catPercent = calendarMonthExpense > 0 ? ((spent / calendarMonthExpense) * 100).toFixed(1) : '0';

                    let statusColor = 'var(--accent-green)';
                    if (percent > 85) statusColor = 'var(--accent-red)';
                    else if (percent > 65) statusColor = 'var(--accent-orange)';

                    const editLimit = () => {
                      const newLimit = prompt(`ตั้งค่างบประมาณสำหรับ: ${cat}`, limit);
                      if (newLimit !== null && !isNaN(newLimit) && newLimit !== '') {
                        setBudgets(prev => ({ ...prev, [cat]: parseFloat(newLimit) }));
                      }
                    };

                    return (
                      <div key={cat} className="budget-card-item" style={{ border: `1px solid ${percent >= 100 ? 'rgba(239,68,68,0.5)' : 'rgba(71,85,105,0.5)'}` }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, marginBottom: '2px' }}>
                          <span style={{ fontWeight: 600, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{cat}</span>
                          {parseFloat(catPercent) > 0 && (
                            <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '999px', fontWeight: 700, backgroundColor: 'rgba(59,130,246,0.15)', color: 'var(--accent-blue)', border: '1px solid rgba(59,130,246,0.3)', flexShrink: 0 }}>{catPercent}%</span>
                          )}
                          <button onClick={() => editCategoryName(cat)} className="no-print" style={{ backgroundColor: 'transparent', boxShadow: 'none', padding: 0, border: 'none', color: '#9ca3af', flexShrink: 0, cursor: 'pointer' }} title="แก้ไขชื่อหมวด">
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={() => deleteCategory(cat)}
                            className="no-print"
                            style={{ backgroundColor: 'transparent', boxShadow: 'none', padding: 0, border: 'none', color: '#6b7280', flexShrink: 0, cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                            title="ลบหมวดหมู่นี้"
                            onMouseEnter={e => e.currentTarget.style.color = '#ef4444'}
                            onMouseLeave={e => e.currentTarget.style.color = '#6b7280'}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                        <div className="budget-row">
                          <span style={{ color: '#9ca3af' }}>ใช้ไป</span>
                          <span style={{ fontWeight: 700, color: percent >= 100 ? 'var(--accent-red)' : '#e5e7eb' }}>฿{formatMoney(spent)}</span>
                        </div>
                        <div className="budget-row">
                          <span style={{ color: '#9ca3af' }}>เป้า</span>
                          <span onClick={editLimit} style={{ cursor: 'pointer', color: '#cbd5e1' }} title="แตะเพื่อแก้ไขเป้า">฿{formatMoney(limit)} <span className="no-print">✎</span></span>
                        </div>
                        <div className="budget-row">
                          <span style={{ color: '#9ca3af' }}>คงเหลือ</span>
                          <span style={{ fontWeight: 700, color: remaining < 0 ? 'var(--accent-red)' : 'var(--accent-green)' }}>฿{formatMoney(remaining)}</span>
                        </div>
                        <div className="progress-container" style={{ height: '6px', marginTop: '4px', background: 'rgba(15,23,42,0.8)' }}>
                          <div className="progress-bar" style={{ width: `${percent}%`, backgroundColor: statusColor }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="glass-card">
            <div className="flex justify-between items-center mb-4 group cursor-pointer" onClick={() => toggleSection('piechart')}>
              <h2 className="text-xl font-bold flex items-center gap-2 print:text-black">
                <PieChartIcon size={20} /> สัดส่วนรายจ่าย (เฉพาะเดือนนี้)
              </h2>
              <button className="text-gray-500 group-hover:text-gray-300 p-1 no-print">
                {collapsedSections['piechart'] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
              </button>
            </div>
            {!collapsedSections['piechart'] && (
              <>
                {pieData.length === 0 ? (
                  <p className="text-center text-muted py-4">ยังไม่มีข้อมูล</p>
                ) : (
                  <>
                    <div className="w-full h-[250px] min-w-0 no-print" style={{ color: '#fff', width: '100%', minWidth: 0 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pieData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                            stroke="rgba(255,255,255,0.1)"
                          >
                            {pieData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value) => {
                              const num = Number(value);
                              return isNaN(num) ? value : `฿ ${num.toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
                            }}
                            contentStyle={{ backgroundColor: 'rgba(30, 41, 59, 0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', color: '#fff' }}
                            itemStyle={{ color: '#fff' }}
                          />
                          <Legend wrapperStyle={{ color: '#f8fafc', fontSize: '12px' }} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-4 flex flex-col gap-2 no-print">
                      {[...pieData].sort((a, b) => b.value - a.value).map((entry, index) => {
                        const pct = calendarMonthExpense > 0 ? ((entry.value / calendarMonthExpense) * 100).toFixed(1) : '0';
                        const colorIdx = pieData.findIndex(d => d.name === entry.name);
                        return (
                          <div key={entry.name} className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                              <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[colorIdx % PIE_COLORS.length] }} />
                              <span className="text-gray-300">{entry.name}</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-muted text-xs">฿ {formatMoney(entry.value)}</span>
                              <span className="font-bold text-sm min-w-[40px] text-right" style={{ color: PIE_COLORS[colorIdx % PIE_COLORS.length] }}>{pct}%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          <div className="glass-card bg-indigo-900/20 border-indigo-500/30">
            <div className="flex justify-between items-center mb-3 group cursor-pointer" onClick={() => toggleSection('ai')}>
              <h2 className="text-xl font-bold flex items-center gap-2 text-indigo-400 print:text-indigo-700">
                <Bot size={22} /> AI แนะนำการเงิน
              </h2>
              <button className="text-gray-500 group-hover:text-gray-300 p-1 no-print">
                {collapsedSections['ai'] ? <ChevronDown size={20} /> : <ChevronUp size={20} />}
              </button>
            </div>
            {!collapsedSections['ai'] && (
              <div className="flex gap-3 items-start bg-slate-800/60 p-4 rounded-xl print:border print:border-gray-300 print:bg-transparent print:text-black">
                <Sparkles size={24} className={`shrink-0 ${aiRec.status === 'warning' ? 'text-red-400' : aiRec.status === 'success' ? 'text-green-400' : 'text-blue-400'}`} />
                <p className="text-sm leading-relaxed whitespace-pre-line print:text-black text-gray-200">
                  {aiRec.message}
                </p>
              </div>
            )}
          </div>

        </div>
      </div>

      {/* Backup and Restore */}
      <div className="glass-card mt-8 no-print text-center">
        <h2 className="text-lg font-bold mb-3 flex items-center justify-center gap-2">
          <span>🔒</span> สำรองข้อมูลให้ปลอดภัย (Backup & Restore)
        </h2>
        <p className="text-sm text-muted mb-6">
          แอปนี้เก็บข้อมูลไว้ใน <b>Cloud (Firebase)</b> และสำรองในเบราว์เซอร์เครื่องคุณโดยอัตโนมัติ
          <br />ข้อมูลจะซิงค์ข้ามเครื่องได้ทันทีหากใช้ Profile ชื่อเดียวกัน
          <br />หากต้องการย้ายเครื่องมือถือ/คอม หรือกลัวข้อมูลหาย สามารถดาวน์โหลดไฟล์สำรองเก็บไว้ได้ครับ
        </p>
        <div className="flex flex-col sm:flex-row justify-center items-center gap-4">
          <button onClick={exportBackup} className="btn-secondary text-sm bg-slate-800/80 hover:bg-slate-700">
            💾 ดาวน์โหลดไฟล์สำรองข้อมูล (Export JSON)
          </button>
          <label className="btn-secondary text-sm bg-slate-800/80 hover:bg-slate-700 cursor-pointer mb-0">
            📂 อัปโหลดไฟล์เพื่อกู้คืน (Import JSON)
            <input type="file" accept=".json" className="hidden" onChange={importBackup} />
          </label>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  // คำนวณยอดเงินคงเหลือจากโปรไฟล์เก่า เพื่อนำไปเป็นยอดตั้งต้นของโปรไฟล์ใหม่
  const seedAccounts = useMemo(() => {
    try {
      const raw = localStorage.getItem('smartSaverData_ปัณด้า') || localStorage.getItem('smartSaverData');
      if (!raw) return null;
      const old = JSON.parse(raw);
      if (!old?.accounts?.length) return null;
      const bals = {};
      old.accounts.forEach(a => { bals[a.id] = parseFloat(a.balance) || 0; });
      (old.transactions || []).forEach(t => {
        if (t.type === 'income' && t.targetAccountId && bals[t.targetAccountId] !== undefined) {
          bals[t.targetAccountId] += t.amount;
        } else if (t.type === 'transfer') {
          if (t.sourceAccountId && bals[t.sourceAccountId] !== undefined) bals[t.sourceAccountId] -= t.amount;
          if (t.targetAccountId && bals[t.targetAccountId] !== undefined) bals[t.targetAccountId] += t.amount;
        } else if (t.type === 'expense' && t.paymentMethod !== 'บัตรเครดิต' && t.paymentMethod !== 'ช้อปปี้' && t.sourceAccountId && bals[t.sourceAccountId] !== undefined) {
          bals[t.sourceAccountId] -= t.amount;
        } else if (t.type === 'cc_payment' && t.sourceAccountId && bals[t.sourceAccountId] !== undefined) {
          bals[t.sourceAccountId] -= t.amount;
        }
      });
      return old.accounts.map(a => ({ ...a, balance: Math.round((bals[a.id] || 0) * 100) / 100 }));
    } catch { return null; }
  }, []);

  return (
    <div className="w-full min-h-screen flex flex-col items-center">
      <div className="w-full relative">
        <SmartSaverApp profileName="ปัณด้า-v2" seedAccounts={seedAccounts} />
      </div>
    </div>
  );
}
