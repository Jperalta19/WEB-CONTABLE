import test from 'node:test';
import assert from 'node:assert/strict';

import { createDefaultState } from '../src/data/defaultData.js';
import {
  calculateQuoteTotals,
  calculateRecordAmounts,
  computeCategoryBreakdown,
  computeMonthlySeries,
  computeQuotesOverview,
  computeRunningLedger,
  computeSummary,
} from '../src/engine/accountingEngine.js';

test('calculateRecordAmounts computes tax and total accurately', () => {
  const res = calculateRecordAmounts({ subtotal: 1000, taxRate: 18 });
  assert.equal(res.subtotal, 1000);
  assert.equal(res.taxAmount, 180);
  assert.equal(res.total, 1180);

  const noTax = calculateRecordAmounts({ subtotal: 450, taxRate: 0 });
  assert.equal(noTax.taxAmount, 0);
  assert.equal(noTax.total, 450);
});

test('calculateQuoteTotals handles multiple items, discount, and tax accurately', () => {
  const calc = calculateQuoteTotals({
    items: [
      { description: 'Servicio A', qty: 2, unitPrice: 500 },
      { description: 'Producto B', qty: 3, unitPrice: 100 },
    ],
    discount: 100,
    taxRate: 18,
  });
  assert.equal(calc.subtotal, 1300);
  assert.equal(calc.discount, 100);
  assert.equal(calc.taxableBase, 1200);
  assert.equal(calc.taxAmount, 216);
  assert.equal(calc.total, 1416);
});

test('computeSummary calculates income, expense, net balance, and profit margin', () => {
  const state = createDefaultState();
  const sum = computeSummary(state.records);
  assert.equal(sum.totalIncome, 6726);
  assert.equal(sum.totalExpense, 2033);
  assert.equal(sum.netBalance, 4693);
  assert.ok(sum.profitMargin > 0);
});

test('computeRunningLedger final running balance equals summary net balance', () => {
  const state = createDefaultState();
  const ledger = computeRunningLedger(state.records);
  const sum = computeSummary(state.records);
  assert.equal(ledger.at(-1).runningBalance, sum.netBalance);
});

test('computeMonthlySeries and computeCategoryBreakdown aggregate correctly', () => {
  const state = createDefaultState();
  const series = computeMonthlySeries(state.records);
  assert.equal(series.length, 2);
  assert.equal(series[0].month, '2026-10');
  assert.equal(series[1].month, '2026-11');

  const cats = computeCategoryBreakdown(state.records, 'expense');
  assert.ok(cats.length >= 3);
  assert.equal(cats[0].name, 'Compras y Materiales');
});

test('computeQuotesOverview tracks quote statuses and totals accurately', () => {
  const state = createDefaultState();
  const ov = computeQuotesOverview(state.quotes);
  assert.equal(ov.totalCount, 3);
  assert.equal(ov.approvedCount, 1);
  assert.equal(ov.sentCount, 1);
  assert.equal(ov.draftCount, 1);
  assert.ok(ov.pendingAmount > 0);
  assert.ok(ov.approvedAmount > 0);
});
