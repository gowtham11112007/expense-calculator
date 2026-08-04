/* ============================================================
   ExpenseFlow — Application Logic & Motion Controller
   ============================================================ */

(function () {
  'use strict';

  // ─── 1. Constants & Category Config ────────────────────────
  const STORAGE_KEY = 'expenseflow_transactions';

  const CATEGORY_MAP = {
    food:             { label: 'Food & Dining',   icon: '🍔', color: '#fb923c' },
    transport:        { label: 'Transport',        icon: '🚗', color: '#60a5fa' },
    shopping:         { label: 'Shopping',         icon: '🛍️', color: '#f472b6' },
    bills:            { label: 'Bills & Utilities', icon: '📄', color: '#fbbf24' },
    entertainment:    { label: 'Entertainment',    icon: '🎬', color: '#a78bfa' },
    health:           { label: 'Health',           icon: '💊', color: '#34d399' },
    education:        { label: 'Education',        icon: '📚', color: '#22d3ee' },
    'other-expense':  { label: 'Other',            icon: '📦', color: '#94a3b8' },
    salary:           { label: 'Salary',           icon: '💰', color: '#34d399' },
    freelance:        { label: 'Freelance',        icon: '💻', color: '#818cf8' },
    investment:       { label: 'Investment',       icon: '📈', color: '#fbbf24' },
    gift:             { label: 'Gift',             icon: '🎁', color: '#f472b6' },
    'other-income':   { label: 'Other Income',     icon: '💵', color: '#94a3b8' },
  };

  // ─── 2. Application State ─────────────────────────────────
  let transactions = [];
  let currentFilter = 'all';
  let currentSearch = '';
  let currentType = 'expense';
  let currentChart = 'donut';
  let modalCallback = null;
  const animatedValues = { balance: 0, income: 0, expense: 0 };

  // ─── 3. DOM Cache ─────────────────────────────────────────
  const $ = (id) => document.getElementById(id);
  const dom = {
    currentDate:       $('current-date'),
    totalBalance:      $('total-balance'),
    totalIncome:       $('total-income'),
    totalExpense:      $('total-expense'),
    balanceTrend:      $('balance-trend'),
    balanceTrendText:  $('balance-trend-text'),
    form:              $('transaction-form'),
    inputDescription:  $('input-description'),
    inputAmount:       $('input-amount'),
    inputCategory:     $('input-category'),
    inputDate:         $('input-date'),
    typeSelector:      $('type-selector'),
    btnTypeExpense:    $('btn-type-expense'),
    btnTypeIncome:     $('btn-type-income'),
    btnSubmit:         $('btn-submit'),
    btnExport:         $('btn-export'),
    btnClearAll:       $('btn-clear-all'),
    transactionsList:  $('transactions-list'),
    transactionCount:  $('transaction-count'),
    emptyState:        $('empty-state'),
    emptyCta:          $('empty-cta'),
    searchInput:       $('search-input'),
    searchClear:       $('search-clear'),
    filterGroup:       $('filter-group'),
    filterAll:         $('filter-all'),
    filterIncome:      $('filter-income'),
    filterExpense:     $('filter-expense'),
    donutCanvas:       $('donut-chart'),
    chartLegend:       $('chart-legend'),
    chartContainer:    $('chart-container'),
    barChartContainer: $('bar-chart-container'),
    barChart:          $('bar-chart'),
    chartEmpty:        $('chart-empty'),
    chartToggle:       $('chart-toggle'),
    btnDonut:          $('btn-donut-chart'),
    btnBar:            $('btn-bar-chart'),
    toastContainer:    $('toast-container'),
    modalOverlay:      $('modal-overlay'),
    modalTitle:        $('modal-title'),
    modalDesc:         $('modal-desc'),
    modalCancel:       $('modal-cancel'),
    modalConfirm:      $('modal-confirm'),
    expenseCategories: $('expense-categories'),
    incomeCategories:  $('income-categories'),
    confettiCanvas:    $('confetti-canvas'),
  };

  // ─── 4. Utilities & Currency Formatter ────────────────────
  function formatCurrency(amount) {
    const absAmount = Math.abs(amount);
    if (absAmount >= 10000000) {
      return '₹' + (absAmount / 10000000).toFixed(2) + 'Cr';
    }
    if (absAmount >= 100000) {
      return '₹' + (absAmount / 100000).toFixed(2) + 'L';
    }
    return '₹' + absAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diff = Math.floor((today - target) / 86400000);

    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    if (diff < 7) return `${diff} days ago`;

    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
  }

  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substring(2, 8);
  }

  function getTodayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ─── 5. LocalStorage Controller ───────────────────────────
  function saveTransactions() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(transactions));
    } catch (e) {
      console.warn('LocalStorage save failed:', e);
    }
  }

  function loadTransactions() {
    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (data) transactions = JSON.parse(data);
    } catch (e) {
      console.warn('LocalStorage load failed:', e);
      transactions = [];
    }
  }

  // ─── 6. Confetti Particle System ─────────────────────────
  let confettiCtx = null;
  let particles = [];
  let confettiAnimId = null;

  function initConfetti() {
    if (!dom.confettiCanvas) return;
    confettiCtx = dom.confettiCanvas.getContext('2d');
    resizeConfettiCanvas();
    window.addEventListener('resize', resizeConfettiCanvas);
  }

  function resizeConfettiCanvas() {
    if (!dom.confettiCanvas) return;
    dom.confettiCanvas.width = window.innerWidth;
    dom.confettiCanvas.height = window.innerHeight;
  }

  function triggerConfettiBurst() {
    if (!confettiCtx) return;
    const colors = ['#34d399', '#818cf8', '#60a5fa', '#fbbf24', '#f472b6'];
    const count = 45;

    for (let i = 0; i < count; i++) {
      particles.push({
        x: window.innerWidth / 2,
        y: window.innerHeight * 0.65,
        vx: (Math.random() - 0.5) * 14,
        vy: (Math.random() - 0.7) * 16,
        size: Math.random() * 7 + 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        rotation: Math.random() * 360,
        rSpeed: (Math.random() - 0.5) * 10,
        opacity: 1,
        gravity: 0.3,
      });
    }

    if (!confettiAnimId) renderConfetti();
  }

  function renderConfetti() {
    if (!confettiCtx) return;
    confettiCtx.clearRect(0, 0, dom.confettiCanvas.width, dom.confettiCanvas.height);

    particles.forEach((p, idx) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.rotation += p.rSpeed;
      p.opacity -= 0.018;

      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate((p.rotation * Math.PI) / 180);
      confettiCtx.globalAlpha = Math.max(0, p.opacity);
      confettiCtx.fillStyle = p.color;
      confettiCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      confettiCtx.restore();

      if (p.opacity <= 0 || p.y > window.innerHeight) {
        particles.splice(idx, 1);
      }
    });

    if (particles.length > 0) {
      confettiAnimId = requestAnimationFrame(renderConfetti);
    } else {
      confettiAnimId = null;
      confettiCtx.clearRect(0, 0, dom.confettiCanvas.width, dom.confettiCanvas.height);
    }
  }

  // ─── 7. Smooth Number Counter Animation ──────────────────
  function animateNumber(targetKey, targetValue, element, formatter) {
    const startValue = animatedValues[targetKey] || 0;
    const duration = 400; // ms
    const startTime = performance.now();

    // Add CSS pulse effect
    element.classList.remove('amount-pulse');
    void element.offsetWidth;
    element.classList.add('amount-pulse');

    function update(currentTime) {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);

      // Ease Out Quad
      const easedProgress = progress * (2 - progress);
      const currentValue = startValue + (targetValue - startValue) * easedProgress;

      const digitsEl = element.querySelector('.amount-digits') || element;
      const prefix = currentValue < 0 ? '-' : '';
      digitsEl.textContent = prefix + formatter(currentValue);

      if (progress < 1) {
        requestAnimationFrame(update);
      } else {
        animatedValues[targetKey] = targetValue;
      }
    }

    requestAnimationFrame(update);
  }

  // ─── 8. Calculations & Dashboard Updating ───────────────
  function calcTotals() {
    let income = 0, expense = 0;
    for (const t of transactions) {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    }
    return { income, expense, balance: income - expense };
  }

  function getCategoryBreakdown(type) {
    const map = {};
    for (const t of transactions) {
      if (t.type !== type) continue;
      if (!map[t.category]) map[t.category] = 0;
      map[t.category] += t.amount;
    }
    return Object.entries(map)
      .map(([cat, total]) => ({ category: cat, total, ...CATEGORY_MAP[cat] }))
      .sort((a, b) => b.total - a.total);
  }

  function updateBalanceCards() {
    const { income, expense, balance } = calcTotals();

    animateNumber('balance', balance, dom.totalBalance, formatCurrency);
    animateNumber('income', income, dom.totalIncome, formatCurrency);
    animateNumber('expense', expense, dom.totalExpense, formatCurrency);

    // Trend update
    if (transactions.length === 0) {
      dom.balanceTrendText.textContent = 'Start tracking';
      dom.balanceTrend.classList.remove('positive', 'negative');
    } else if (balance >= 0) {
      dom.balanceTrendText.textContent = 'In the green';
      dom.balanceTrend.classList.add('positive');
      dom.balanceTrend.classList.remove('negative');
    } else {
      dom.balanceTrendText.textContent = 'Over budget';
      dom.balanceTrend.classList.add('negative');
      dom.balanceTrend.classList.remove('positive');
    }
  }

  // ─── 9. Transaction List Rendering ───────────────────────
  function getFilteredTransactions() {
    let list = [...transactions];

    if (currentFilter === 'income') {
      list = list.filter(t => t.type === 'income');
    } else if (currentFilter === 'expense') {
      list = list.filter(t => t.type === 'expense');
    }

    if (currentSearch.trim()) {
      const q = currentSearch.toLowerCase().trim();
      list = list.filter(t =>
        t.description.toLowerCase().includes(q) ||
        (CATEGORY_MAP[t.category]?.label || '').toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      const dateCompare = b.date.localeCompare(a.date);
      if (dateCompare !== 0) return dateCompare;
      return b.createdAt - a.createdAt;
    });

    return list;
  }

  function renderTransactions() {
    const filtered = getFilteredTransactions();
    dom.transactionsList.innerHTML = '';

    // Update counter badge
    if (dom.transactionCount) {
      dom.transactionCount.textContent = `${filtered.length} total`;
    }

    if (filtered.length === 0) {
      dom.emptyState.style.display = 'flex';
      dom.transactionsList.style.display = 'none';

      const emptyTitle = dom.emptyState.querySelector('.empty-state__title');
      const emptyDesc = dom.emptyState.querySelector('.empty-state__desc');

      if (transactions.length > 0 && (currentFilter !== 'all' || currentSearch.trim())) {
        emptyTitle.textContent = 'No matching transactions';
        emptyDesc.textContent = 'Try adjusting your search query or filter settings';
        dom.emptyCta.style.display = 'none';
      } else {
        emptyTitle.textContent = 'No transactions yet';
        emptyDesc.textContent = 'Add your first transaction above to start tracking';
        dom.emptyCta.style.display = 'inline-flex';
      }
      return;
    }

    dom.emptyState.style.display = 'none';
    dom.transactionsList.style.display = 'flex';

    filtered.forEach((t, idx) => {
      const dateLabel = formatDate(t.date);
      const cat = CATEGORY_MAP[t.category] || { label: 'Unknown', icon: '📦', color: '#94a3b8' };

      const item = document.createElement('div');
      item.className = 'transaction-item';
      item.style.animationDelay = `${Math.min(idx * 0.03, 0.3)}s`;
      item.dataset.id = t.id;

      item.innerHTML = `
        <div class="transaction-item__icon" style="background: ${cat.color}18; color: ${cat.color}">
          ${cat.icon}
        </div>
        <div class="transaction-item__details">
          <div class="transaction-item__name">${escapeHtml(t.description)}</div>
          <div class="transaction-item__meta">
            <span class="transaction-item__category">${cat.label}</span>
            <span>·</span>
            <span>${dateLabel}</span>
          </div>
        </div>
        <div class="transaction-item__amount transaction-item__amount--${t.type}">
          ${t.type === 'expense' ? '-' : '+'}${formatCurrency(t.amount)}
        </div>
        <button class="transaction-item__delete" title="Delete transaction" aria-label="Delete ${escapeHtml(t.description)}" data-id="${t.id}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      `;

      dom.transactionsList.appendChild(item);
    });
  }

  // ─── 10. Chart Controller ─────────────────────────────────
  function updateCharts() {
    const breakdown = getCategoryBreakdown('expense');
    const hasExpenses = breakdown.length > 0;

    dom.chartEmpty.style.display = hasExpenses ? 'none' : 'flex';

    if (!hasExpenses) {
      dom.chartContainer.style.display = 'none';
      dom.barChartContainer.classList.add('hidden');
      return;
    }

    if (currentChart === 'donut') {
      dom.chartContainer.style.display = 'flex';
      dom.barChartContainer.classList.add('hidden');
      drawDonutChart(breakdown);
    } else {
      dom.chartContainer.style.display = 'none';
      dom.barChartContainer.classList.remove('hidden');
      drawBarChart(breakdown);
    }

    renderChartLegend(breakdown);
  }

  function drawDonutChart(data) {
    const canvas = dom.donutCanvas;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const size = 260;

    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = size + 'px';
    canvas.style.height = size + 'px';
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const outerRadius = 115;
    const innerRadius = 72;
    const total = data.reduce((s, d) => s + d.total, 0);
    const gap = 0.035;

    ctx.clearRect(0, 0, size, size);

    let startAngle = -Math.PI / 2;

    data.forEach((d) => {
      const sliceAngle = (d.total / total) * (2 * Math.PI) - gap;
      if (sliceAngle <= 0) return;

      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, startAngle, startAngle + sliceAngle);
      ctx.arc(cx, cy, innerRadius, startAngle + sliceAngle, startAngle, true);
      ctx.closePath();

      ctx.fillStyle = d.color;
      ctx.fill();

      // Outer rim highlight
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, startAngle, startAngle + sliceAngle);
      ctx.arc(cx, cy, outerRadius - 3, startAngle + sliceAngle, startAngle, true);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();

      startAngle += sliceAngle + gap;
    });

    // Center display
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(240, 240, 245, 0.45)';
    ctx.font = '600 11px Inter, sans-serif';
    ctx.fillText('TOTAL SPENT', cx, cy - 14);

    ctx.fillStyle = '#f0f0f5';
    ctx.font = '800 21px Inter, sans-serif';
    ctx.fillText(formatCurrency(total), cx, cy + 10);
  }

  function renderChartLegend(data) {
    const total = data.reduce((s, d) => s + d.total, 0);
    dom.chartLegend.innerHTML = data.map((d, i) => {
      const pct = ((d.total / total) * 100).toFixed(1);
      return `
        <div class="legend-item" style="animation-delay: ${i * 0.04}s">
          <span class="legend-dot" style="background: ${d.color}"></span>
          <span>${d.icon} ${d.label}</span>
          <span class="legend-amount">${pct}%</span>
        </div>
      `;
    }).join('');
  }

  function drawBarChart(data) {
    const maxVal = data[0]?.total || 1;

    dom.barChart.innerHTML = data.map(d => {
      const pct = (d.total / maxVal * 100).toFixed(1);
      return `
        <div class="bar-row">
          <span class="bar-label">${d.icon} ${d.label}</span>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${pct}%; background: ${d.color}">
              <span class="bar-value">${formatCurrency(d.total)}</span>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // ─── 11. Toast Notifications ──────────────────────────────
  function showToast(message, type = 'success') {
    const icons = {
      success: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
      error: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
      info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2.5" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span class="toast-icon">${icons[type]}</span><span>${message}</span>`;
    dom.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('removing');
      toast.addEventListener('animationend', () => toast.remove());
    }, 3200);
  }

  // ─── 12. Confirm Modal Controller ────────────────────────
  function showModal(title, desc, onConfirm) {
    dom.modalTitle.textContent = title;
    dom.modalDesc.textContent = desc;
    modalCallback = onConfirm;
    dom.modalOverlay.classList.add('visible');
    dom.modalCancel.focus();
  }

  function hideModal() {
    dom.modalOverlay.classList.remove('visible');
    modalCallback = null;
  }

  // ─── 13. Transaction Operations ───────────────────────────
  function addTransaction(data) {
    const transaction = {
      id: generateId(),
      type: data.type,
      description: data.description.trim(),
      amount: parseFloat(data.amount),
      category: data.category,
      date: data.date,
      createdAt: Date.now(),
    };

    transactions.push(transaction);
    saveTransactions();
    refreshAll();

    // Trigger celebratory particle animation
    triggerConfettiBurst();

    const typeLabel = transaction.type === 'income' ? 'Income' : 'Expense';
    showToast(`${typeLabel} of ${formatCurrency(transaction.amount)} recorded!`, 'success');

    return transaction;
  }

  function deleteTransaction(id) {
    const idx = transactions.findIndex(t => t.id === id);
    if (idx === -1) return;

    const itemEl = dom.transactionsList.querySelector(`[data-id="${id}"]`);

    if (itemEl) {
      itemEl.classList.add('removing');
      itemEl.addEventListener('animationend', () => {
        transactions.splice(idx, 1);
        saveTransactions();
        refreshAll();
      }, { once: true });
    } else {
      transactions.splice(idx, 1);
      saveTransactions();
      refreshAll();
    }

    showToast(`Transaction removed`, 'info');
  }

  function clearAllTransactions() {
    transactions = [];
    saveTransactions();
    refreshAll();
    showToast('All transactions cleared', 'info');
  }

  function refreshAll() {
    updateBalanceCards();
    renderTransactions();
    updateCharts();
  }

  // ─── 14. Category Dropdown Controller ─────────────────────
  function updateCategoryVisibility() {
    if (currentType === 'expense') {
      dom.expenseCategories.style.display = '';
      dom.incomeCategories.style.display = 'none';
      const firstExpense = dom.inputCategory.querySelector('#expense-categories option');
      if (firstExpense) dom.inputCategory.value = firstExpense.value;
    } else {
      dom.expenseCategories.style.display = 'none';
      dom.incomeCategories.style.display = '';
      const firstIncome = dom.inputCategory.querySelector('#income-categories option');
      if (firstIncome) dom.inputCategory.value = firstIncome.value;
    }
  }

  // ─── 15. CSV Export Feature ──────────────────────────────
  function exportToCSV() {
    if (transactions.length === 0) {
      showToast('No transactions to export', 'error');
      return;
    }

    const headers = ['Date', 'Type', 'Description', 'Category', 'Amount'];
    const rows = transactions
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(t => [
        t.date,
        t.type,
        `"${t.description.replace(/"/g, '""')}"`,
        CATEGORY_MAP[t.category]?.label || t.category,
        t.type === 'expense' ? -t.amount : t.amount,
      ]);

    const { income, expense, balance } = calcTotals();
    rows.push([]);
    rows.push(['', '', '', 'Total Income', income]);
    rows.push(['', '', '', 'Total Expenses', -expense]);
    rows.push(['', '', '', 'Net Balance', balance]);

    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expenseflow_${getTodayStr()}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    showToast('Financial report exported to CSV', 'success');
  }

  // ─── 16. Event Listener Register ─────────────────────────
  function setupEventListeners() {
    // Type Toggle with Sliding Pill
    dom.btnTypeExpense.addEventListener('click', () => {
      currentType = 'expense';
      dom.typeSelector.dataset.active = 'expense';
      dom.btnTypeExpense.classList.add('active');
      dom.btnTypeIncome.classList.remove('active');
      updateCategoryVisibility();
    });

    dom.btnTypeIncome.addEventListener('click', () => {
      currentType = 'income';
      dom.typeSelector.dataset.active = 'income';
      dom.btnTypeIncome.classList.add('active');
      dom.btnTypeExpense.classList.remove('active');
      updateCategoryVisibility();
    });

    // Form Submit with Validation Shake & Success Micro-interaction
    dom.form.addEventListener('submit', (e) => {
      e.preventDefault();

      const description = dom.inputDescription.value.trim();
      const amount = dom.inputAmount.value;
      const category = dom.inputCategory.value;
      const date = dom.inputDate.value;

      let isValid = true;
      if (!description) {
        dom.inputDescription.classList.add('shake');
        setTimeout(() => dom.inputDescription.classList.remove('shake'), 400);
        isValid = false;
      }
      if (!amount || parseFloat(amount) <= 0) {
        dom.inputAmount.classList.add('shake');
        setTimeout(() => dom.inputAmount.classList.remove('shake'), 400);
        isValid = false;
      }

      if (!isValid) {
        showToast('Please enter valid description and amount', 'error');
        return;
      }

      addTransaction({
        type: currentType,
        description,
        amount,
        category,
        date: date || getTodayStr(),
      });

      // Success animation state on button
      dom.btnSubmit.classList.add('success');

      setTimeout(() => {
        dom.btnSubmit.classList.remove('success');
      }, 1400);

      // Reset form
      dom.inputDescription.value = '';
      dom.inputAmount.value = '';
      dom.inputDate.value = getTodayStr();
      dom.inputDescription.focus();
    });

    // Empty state CTA focus shortcut
    dom.emptyCta.addEventListener('click', () => {
      dom.inputDescription.focus();
    });

    // Filter Buttons with Sliding Pill
    [dom.filterAll, dom.filterIncome, dom.filterExpense].forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentFilter = btn.dataset.filter;
        dom.filterGroup.dataset.active = currentFilter;
        renderTransactions();
      });
    });

    // Instant Search Input & Clear Button Toggle
    dom.searchInput.addEventListener('input', (e) => {
      currentSearch = e.target.value;
      if (currentSearch.trim()) {
        dom.searchClear.classList.remove('hidden');
      } else {
        dom.searchClear.classList.add('hidden');
      }
      renderTransactions();
    });

    dom.searchClear.addEventListener('click', () => {
      dom.searchInput.value = '';
      currentSearch = '';
      dom.searchClear.classList.add('hidden');
      dom.searchInput.focus();
      renderTransactions();
    });

    // Transaction Delete Delegation
    dom.transactionsList.addEventListener('click', (e) => {
      const deleteBtn = e.target.closest('.transaction-item__delete');
      if (!deleteBtn) return;
      deleteTransaction(deleteBtn.dataset.id);
    });

    // Chart Switch Toggle with Pill
    dom.btnDonut.addEventListener('click', () => {
      if (currentChart === 'donut') return;
      currentChart = 'donut';
      dom.chartToggle.dataset.active = 'donut';
      dom.btnDonut.classList.add('active');
      dom.btnBar.classList.remove('active');
      updateCharts();
    });

    dom.btnBar.addEventListener('click', () => {
      if (currentChart === 'bar') return;
      currentChart = 'bar';
      dom.chartToggle.dataset.active = 'bar';
      dom.btnBar.classList.add('active');
      dom.btnDonut.classList.remove('active');
      updateCharts();
    });

    // Export Action
    dom.btnExport.addEventListener('click', exportToCSV);

    // Clear All Action with Confirm Modal
    dom.btnClearAll.addEventListener('click', () => {
      if (transactions.length === 0) {
        showToast('No transactions to clear', 'info');
        return;
      }
      showModal(
        'Clear All Data?',
        'This will permanently delete all your logged income and expense records. This action cannot be undone.',
        () => {
          clearAllTransactions();
          hideModal();
        }
      );
    });

    // Modal Actions & Keyboard Accessibility
    dom.modalCancel.addEventListener('click', hideModal);
    dom.modalConfirm.addEventListener('click', () => {
      if (modalCallback) modalCallback();
    });
    dom.modalOverlay.addEventListener('click', (e) => {
      if (e.target === dom.modalOverlay) hideModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dom.modalOverlay.classList.contains('visible')) {
        hideModal();
      }
    });
  }

  // ─── 17. App Initialization ──────────────────────────────
  function init() {
    initConfetti();

    // Set today's date in header
    const now = new Date();
    dom.currentDate.textContent = now.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    dom.inputDate.value = getTodayStr();

    loadTransactions();
    updateCategoryVisibility();
    setupEventListeners();
    refreshAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
