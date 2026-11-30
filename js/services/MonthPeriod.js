/**
 * A time range for spending charts: one calendar month, or all time.
 * Expense dates are "YYYY-MM-DD", so a month is just the "YYYY-MM" prefix.
 */
export class MonthPeriod {
  /** @param {string} key "all" or "YYYY-MM" */
  constructor(key) {
    if (key !== 'all' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(key)) throw new Error(`Bad month: ${key}`);
    this.key = key;
    Object.freeze(this);
  }

  static all() {
    return new MonthPeriod('all');
  }

  static current(now = new Date()) {
    return new MonthPeriod(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
  }

  get isAll() {
    return this.key === 'all';
  }

  /** True if an expense date ("YYYY-MM-DD") falls in this period. */
  contains(date) {
    return this.isAll || String(date).startsWith(this.key);
  }

  filter(items) {
    return this.isAll ? [...items] : items.filter((item) => this.contains(item.date));
  }

  #shift(months) {
    if (this.isAll) return this;
    const [y, m] = this.key.split('-').map(Number);
    const d = new Date(y, m - 1 + months, 1);
    return new MonthPeriod(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  previous() {
    return this.#shift(-1);
  }

  next() {
    return this.#shift(1);
  }

  /** True when this is the current month or later (so "next" should be disabled). */
  isCurrentOrLater(now = new Date()) {
    return !this.isAll && this.key >= MonthPeriod.current(now).key;
  }

  /** "November 2026" or "All time". */
  label() {
    if (this.isAll) return 'All time';
    const [y, m] = this.key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }
}
