import { createBlankState, createDefaultState } from '../data/defaultData.js';
import { calculateQuoteTotals, calculateRecordAmounts, round2 } from './accountingEngine.js';

const STORAGE_KEY = 'contafacil_registros_cotizaciones_v2';

class AppStore {
  constructor() {
    this.state = this.load();
    this.listeners = new Set();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.records) && Array.isArray(parsed.quotes)) {
          return parsed;
        }
      }
    } catch {
      // ignore invalid storage
    }
    return createDefaultState();
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore quota issues
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    this.save();
    for (const fn of this.listeners) fn(this.state);
  }

  getState() {
    return this.state;
  }

  nextId(list, prefix) {
    const nums = list
      .map((item) => Number(String(item.id).replace(/\D/g, '')))
      .filter((n) => Number.isFinite(n));
    const next = (nums.length ? Math.max(...nums) : 0) + 1;
    return `${prefix}-${String(next).padStart(3, '0')}`;
  }

  // --- REGISTROS CONTABLES ---
  saveRecord(data) {
    const amounts = calculateRecordAmounts({
      subtotal: data.subtotal,
      taxRate: data.taxRate,
    });
    if (amounts.total <= 0) {
      return { ok: false, error: 'El monto debe ser mayor a cero.' };
    }

    if (data.id) {
      const idx = this.state.records.findIndex((r) => r.id === data.id);
      if (idx !== -1) {
        this.state.records[idx] = {
          ...this.state.records[idx],
          date: data.date,
          type: data.type,
          category: data.category,
          party: String(data.party || '').trim(),
          description: String(data.description || '').trim(),
          paymentMethod: data.paymentMethod || 'Transferencia Bancaria',
          notes: String(data.notes || '').trim(),
          ...amounts,
        };
        this.notify();
        return { ok: true, record: this.state.records[idx] };
      }
    }

    const record = {
      id: this.nextId(this.state.records, 'REG'),
      date: data.date,
      type: data.type === 'expense' ? 'expense' : 'income',
      category: data.category,
      party: String(data.party || '').trim(),
      description: String(data.description || '').trim(),
      paymentMethod: data.paymentMethod || 'Transferencia Bancaria',
      notes: String(data.notes || '').trim(),
      quoteId: data.quoteId || null,
      ...amounts,
    };

    this.state.records = [...this.state.records, record];
    this.notify();
    return { ok: true, record };
  }

  deleteRecord(id) {
    this.state.records = this.state.records.filter((r) => r.id !== id);
    this.notify();
  }

  // --- COTIZACIONES ---
  saveQuote(data) {
    const validItems = (data.items || [])
      .map((i) => ({
        description: String(i.description || '').trim(),
        qty: Number(i.qty) || 0,
        unitPrice: Number(i.unitPrice) || 0,
      }))
      .filter((i) => i.description && i.qty > 0);

    if (!data.clientName || !String(data.clientName).trim()) {
      return { ok: false, error: 'Ingresa el nombre del cliente.' };
    }
    if (validItems.length === 0) {
      return { ok: false, error: 'Agrega al menos un producto o servicio con cantidad mayor a cero.' };
    }

    if (data.id) {
      const idx = this.state.quotes.findIndex((q) => q.id === data.id);
      if (idx !== -1) {
        this.state.quotes[idx] = {
          ...this.state.quotes[idx],
          date: data.date,
          validUntil: data.validUntil,
          clientName: String(data.clientName).trim(),
          clientContact: String(data.clientContact || '').trim(),
          clientAddress: String(data.clientAddress || '').trim(),
          title: String(data.title || '').trim(),
          status: data.status || this.state.quotes[idx].status,
          taxRate: Number(data.taxRate) || 0,
          discount: Number(data.discount) || 0,
          notes: String(data.notes || '').trim(),
          items: validItems,
        };
        this.notify();
        return { ok: true, quote: this.state.quotes[idx] };
      }
    }

    const quote = {
      id: this.nextId(this.state.quotes, 'COT'),
      date: data.date,
      validUntil: data.validUntil,
      clientName: String(data.clientName).trim(),
      clientContact: String(data.clientContact || '').trim(),
      clientAddress: String(data.clientAddress || '').trim(),
      title: String(data.title || '').trim() || 'Cotización de servicios / productos',
      status: data.status || 'draft',
      convertedToRecord: false,
      taxRate: Number(data.taxRate) || 0,
      discount: Number(data.discount) || 0,
      notes: String(data.notes || '').trim(),
      items: validItems,
    };

    this.state.quotes = [quote, ...this.state.quotes];
    this.notify();
    return { ok: true, quote };
  }

  setQuoteStatus(id, status) {
    const q = this.state.quotes.find((x) => x.id === id);
    if (!q) return;
    q.status = status;
    this.notify();
  }

  duplicateQuote(id) {
    const q = this.state.quotes.find((x) => x.id === id);
    if (!q) return null;
    const today = new Date().toISOString().slice(0, 10);
    const copy = {
      ...q,
      id: this.nextId(this.state.quotes, 'COT'),
      date: today,
      status: 'draft',
      convertedToRecord: false,
      items: q.items.map((i) => ({ ...i })),
    };
    this.state.quotes = [copy, ...this.state.quotes];
    this.notify();
    return copy;
  }

  deleteQuote(id) {
    this.state.quotes = this.state.quotes.filter((q) => q.id !== id);
    this.notify();
  }

  convertQuoteToIncome(id, paymentMethod = 'Transferencia Bancaria', paymentDate = null) {
    const q = this.state.quotes.find((x) => x.id === id);
    if (!q) return { ok: false, error: 'Cotización no encontrada.' };
    const calc = calculateQuoteTotals(q);
    const date = paymentDate || new Date().toISOString().slice(0, 10);

    const res = this.saveRecord({
      date,
      type: 'income',
      category: 'Cobro de Cotización',
      party: q.clientName,
      description: `Cobro ${q.id} — ${q.title}`,
      paymentMethod,
      subtotal: round2(calc.taxableBase),
      taxRate: calc.taxRate,
      quoteId: q.id,
      notes: `Generado automáticamente desde cotización ${q.id}`,
    });

    if (res.ok) {
      q.status = 'approved';
      q.convertedToRecord = true;
      this.notify();
    }
    return res;
  }

  // --- CONFIGURACIÓN Y RESPALDO ---
  updateBusiness(updates) {
    this.state.business = { ...this.state.business, ...updates };
    this.notify();
  }

  toggleTheme() {
    this.state.theme = this.state.theme === 'dark' ? 'light' : 'dark';
    this.notify();
  }

  resetDemo() {
    const theme = this.state.theme;
    this.state = createDefaultState();
    this.state.theme = theme;
    this.notify();
  }

  startBlank() {
    const theme = this.state.theme;
    this.state = createBlankState();
    this.state.theme = theme;
    this.notify();
  }

  exportJSON() {
    return JSON.stringify(this.state, null, 2);
  }

  importJSON(raw) {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.records) || !Array.isArray(parsed.quotes)) {
      throw new Error('El archivo JSON no es un respaldo válido.');
    }
    this.state = parsed;
    this.notify();
  }
}

export const store = new AppStore();
