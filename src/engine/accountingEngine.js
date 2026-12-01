export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function calculateRecordAmounts({ subtotal, taxRate = 0 }) {
  const sub = Math.max(0, round2(subtotal || 0));
  const rate = Math.max(0, round2(taxRate || 0));
  const taxAmount = round2(sub * (rate / 100));
  const total = round2(sub + taxAmount);
  return { subtotal: sub, taxRate: rate, taxAmount, total };
}

export function calculateQuoteTotals(quote) {
  const items = Array.isArray(quote?.items) ? quote.items : [];
  let subtotal = 0;
  const computedItems = items.map((item) => {
    const qty = Math.max(0, Number(item.qty) || 0);
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const lineTotal = round2(qty * unitPrice);
    subtotal = round2(subtotal + lineTotal);
    return {
      description: String(item.description || ''),
      qty,
      unitPrice,
      lineTotal,
    };
  });

  const discount = Math.min(subtotal, Math.max(0, round2(quote?.discount || 0)));
  const taxableBase = round2(subtotal - discount);
  const taxRate = Math.max(0, round2(quote?.taxRate || 0));
  const taxAmount = round2(taxableBase * (taxRate / 100));
  const total = round2(taxableBase + taxAmount);

  return {
    items: computedItems,
    subtotal,
    discount,
    taxableBase,
    taxRate,
    taxAmount,
    total,
  };
}

export function computeSummary(records = [], { startDate = null, endDate = null } = {}) {
  const filtered = records.filter((r) => {
    if (startDate && r.date < startDate) return false;
    if (endDate && r.date > endDate) return false;
    return true;
  });

  let totalIncome = 0;
  let totalExpense = 0;
  let totalIncomeTax = 0;
  let totalExpenseTax = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const r of filtered) {
    const total = round2(r.total || 0);
    const tax = round2(r.taxAmount || 0);
    if (r.type === 'income') {
      totalIncome = round2(totalIncome + total);
      totalIncomeTax = round2(totalIncomeTax + tax);
      incomeCount++;
    } else {
      totalExpense = round2(totalExpense + total);
      totalExpenseTax = round2(totalExpenseTax + tax);
      expenseCount++;
    }
  }

  const netBalance = round2(totalIncome - totalExpense);
  const profitMargin = totalIncome > 0 ? round2((netBalance / totalIncome) * 100) : 0;

  return {
    records: filtered,
    totalIncome,
    totalExpense,
    netBalance,
    profitMargin,
    totalIncomeTax,
    totalExpenseTax,
    netTaxDiff: round2(totalIncomeTax - totalExpenseTax),
    incomeCount,
    expenseCount,
  };
}

export function computeRunningLedger(records = []) {
  const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  let runningBalance = 0;
  return sorted.map((r) => {
    const delta = r.type === 'income' ? round2(r.total) : -round2(r.total);
    runningBalance = round2(runningBalance + delta);
    return { ...r, runningBalance };
  });
}

export function computeMonthlySeries(records = []) {
  const map = new Map();
  for (const r of records) {
    const month = (r.date || '').slice(0, 7);
    if (!month) continue;
    if (!map.has(month)) {
      map.set(month, { month, revenue: 0, expenses: 0, net: 0 });
    }
    const row = map.get(month);
    if (r.type === 'income') row.revenue = round2(row.revenue + (r.total || 0));
    else row.expenses = round2(row.expenses + (r.total || 0));
    row.net = round2(row.revenue - row.expenses);
  }
  return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
}

export function computeCategoryBreakdown(records = [], type = 'expense') {
  const map = new Map();
  for (const r of records) {
    if (r.type !== type) continue;
    const key = r.category || 'Sin categoría';
    map.set(key, round2((map.get(key) || 0) + (r.total || 0)));
  }
  return Array.from(map.entries())
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);
}

export function computeQuotesOverview(quotes = []) {
  let draftCount = 0;
  let sentCount = 0;
  let approvedCount = 0;
  let rejectedCount = 0;
  let pendingAmount = 0;
  let approvedAmount = 0;

  for (const q of quotes) {
    const { total } = calculateQuoteTotals(q);
    if (q.status === 'draft') {
      draftCount++;
      pendingAmount = round2(pendingAmount + total);
    } else if (q.status === 'sent') {
      sentCount++;
      pendingAmount = round2(pendingAmount + total);
    } else if (q.status === 'approved') {
      approvedCount++;
      approvedAmount = round2(approvedAmount + total);
    } else if (q.status === 'rejected') {
      rejectedCount++;
    }
  }

  return {
    totalCount: quotes.length,
    draftCount,
    sentCount,
    approvedCount,
    rejectedCount,
    pendingAmount,
    approvedAmount,
  };
}
