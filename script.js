'use strict';

const STORAGE_KEY = 'transactions_v1';

const CATEGORY_LABELS = {
  alimentation: 'Alimentation',
  transport: 'Transport',
  logement: 'Logement',
  loisirs: 'Loisirs',
  sante: 'Santé',
  salaire: 'Salaire',
  autre: 'Autre',
};

let transactions = [];
let filterCategory = 'all';
let filterMonth = '';

const $ = (id) => document.getElementById(id);

const form = $('transactionForm');
const typeInput = $('type');
const amountInput = $('amount');
const categoryInput = $('category');
const dateInput = $('date');
const descInput = $('description');
const amountError = $('amountError');
const totalIncomeEl = $('totalIncome');
const totalExpenseEl = $('totalExpense');
const balanceEl = $('balance');
const transactionList = $('transactionList');
const emptyState = $('emptyState');
const chartEl = $('chart');
const filterCategoryEl = $('filterCategory');
const filterMonthEl = $('filterMonth');

function generateId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatCurrency(value) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}

function formatDate(isoDate) {
  const d = new Date(isoDate + 'T00:00:00');
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

function loadTransactions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(t =>
      t && typeof t.id === 'string' &&
      typeof t.amount === 'number' &&
      typeof t.type === 'string'
    );
  } catch (e) {
    console.warn('Erreur lecture localStorage :', e);
    return [];
  }
}

function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
  } catch (e) {
    console.warn('Erreur écriture localStorage :', e);
  }
}

function showAmountError(message) {
  amountError.textContent = message;
  amountInput.classList.add('invalid');
}

function clearAmountError() {
  amountError.textContent = '';
  amountInput.classList.remove('invalid');
}

function validateAmount(silent = false) {
  const value = parseFloat(amountInput.value);

  if (isNaN(value) || value <= 0) {
    if (!silent) showAmountError('Le montant doit être un nombre positif.');
    return false;
  }
  if (value > 1000000) {
    if (!silent) showAmountError('Le montant est trop élevé.');
    return false;
  }

  clearAmountError();
  return true;
}

function resetForm() {
  form.reset();
  dateInput.value = getTodayISO();
  clearAmountError();
}

function getTodayISO() {
  const d = new Date();
  return d.toISOString().split('T')[0];
}

function addTransaction() {
  if (!validateAmount()) {
    amountInput.focus();
    return;
  }

  const newTransaction = {
    id: generateId(),
    type: typeInput.value,
    amount: parseFloat(amountInput.value),
    category: categoryInput.value,
    date: dateInput.value || getTodayISO(),
    description: descInput.value.trim(),
    createdAt: Date.now(),
  };

  transactions.push(newTransaction);
  saveTransactions();
  renderAll();
  resetForm();
  amountInput.focus();
}

function deleteTransaction(id) {
  transactions = transactions.filter(t => t.id !== id);
  saveTransactions();
  renderAll();
}

function getVisibleTransactions() {
  let visible = transactions.slice();

  if (filterCategory !== 'all') {
    visible = visible.filter(t => t.category === filterCategory);
  }

  if (filterMonth) {
    visible = visible.filter(t => t.date.startsWith(filterMonth));
  }

  visible.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.createdAt - a.createdAt;
  });

  return visible;
}

function updateSummary() {
  const visible = getVisibleTransactions();
  const income = visible
    .filter(t => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const expense = visible
    .filter(t => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const balance = income - expense;

  totalIncomeEl.textContent = formatCurrency(income);
  totalExpenseEl.textContent = formatCurrency(expense);
  balanceEl.textContent = formatCurrency(balance);

  const balanceCard = balanceEl.closest('.card');
  balanceCard.classList.toggle('negative', balance < 0);
}

function buildTransactionElement(t) {
  const li = document.createElement('li');
  li.className = `transaction-item ${t.type}`;

  const content = document.createElement('div');
  content.className = 'transaction-content';

  const title = document.createElement('div');
  title.className = 'transaction-title';
  title.textContent = t.description || CATEGORY_LABELS[t.category] || t.category;
  content.appendChild(title);

  const meta = document.createElement('div');
  meta.className = 'transaction-meta';
  meta.textContent = `${formatDate(t.date)} - ${CATEGORY_LABELS[t.category] || t.category}`;
  content.appendChild(meta);

  li.appendChild(content);

  const amount = document.createElement('div');
  amount.className = 'transaction-amount';
  const sign = t.type === 'income' ? '+' : '-';
  amount.textContent = `${sign} ${formatCurrency(t.amount)}`;
  li.appendChild(amount);

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'delete-btn';
  deleteBtn.textContent = 'Supprimer';
  deleteBtn.setAttribute('aria-label', 'Supprimer la transaction');
  deleteBtn.addEventListener('click', () => deleteTransaction(t.id));
  li.appendChild(deleteBtn);

  return li;
}

function renderTransactions() {
  const visible = getVisibleTransactions();
  transactionList.innerHTML = '';

  if (visible.length === 0) {
    emptyState.hidden = false;
  } else {
    emptyState.hidden = true;
  }

  const fragment = document.createDocumentFragment();
  visible.forEach(t => fragment.appendChild(buildTransactionElement(t)));
  transactionList.appendChild(fragment);
}

function renderChart() {
  const visible = getVisibleTransactions();
  const expenses = visible.filter(t => t.type === 'expense');

  const byCategory = {};
  expenses.forEach(t => {
    byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
  });

  const entries = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  chartEl.innerHTML = '';

  if (entries.length === 0) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = 'Aucune dépense à afficher';
    chartEl.appendChild(p);
    return;
  }

  const max = entries[0][1];

  entries.forEach(([category, amount]) => {
    const bar = document.createElement('div');
    bar.className = 'chart-bar';

    const label = document.createElement('span');
    label.className = 'bar-label';
    label.textContent = CATEGORY_LABELS[category] || category;
    bar.appendChild(label);

    const track = document.createElement('div');
    track.className = 'bar-track';

    const fill = document.createElement('div');
    fill.className = 'bar-fill';
    fill.style.width = `${(amount / max) * 100}%`;
    track.appendChild(fill);
    bar.appendChild(track);

    const value = document.createElement('span');
    value.className = 'bar-value';
    value.textContent = formatCurrency(amount);
    bar.appendChild(value);

    chartEl.appendChild(bar);
  });
}

function renderAll() {
  updateSummary();
  renderTransactions();
  renderChart();
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  addTransaction();
});

amountInput.addEventListener('input', () => validateAmount(true));
amountInput.addEventListener('blur', () => validateAmount());

filterCategoryEl.addEventListener('change', () => {
  filterCategory = filterCategoryEl.value;
  renderAll();
});

filterMonthEl.addEventListener('change', () => {
  filterMonth = filterMonthEl.value;
  renderAll();
});

function init() {
  transactions = loadTransactions();
  dateInput.value = getTodayISO();
  renderAll();
  amountInput.focus();
}

init();