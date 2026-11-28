const DAY = 24 * 60 * 60 * 1000;

/**
 * Decides when to show the "back up your data" pop-up.
 *  - First reminder: 7 days after you start using the app.
 *  - After a backup: again 7 days later.
 *  - "Remind me tomorrow": waits 1 day.
 * Saved per account on this device.
 */
export class BackupReminder {
  static INTERVAL = 7 * DAY;
  static SNOOZE = 1 * DAY;

  constructor(accountKey = 'local', storage = globalThis.localStorage) {
    this.key = `split2track:backup:${accountKey}`;
    this.storage = storage;
  }

  get lastBackupAt() {
    return this.#read().lastBackupAt ?? null;
  }

  /** Whole days since the last backup, or null if never. */
  daysSinceBackup(now = Date.now()) {
    const last = this.lastBackupAt;
    return last ? Math.floor((now - last) / DAY) : null;
  }

  /** True when the pop-up should show. Only reminds if there is data worth saving. */
  isDue({ now = Date.now(), hasData = true } = {}) {
    const state = this.#read();
    if (!state.firstSeenAt) {
      this.#write({ ...state, firstSeenAt: now });
      return false;
    }
    if (!hasData) return false;
    if (state.snoozedUntil && now < state.snoozedUntil) return false;
    const since = state.lastBackupAt ?? state.firstSeenAt;
    return now - since >= BackupReminder.INTERVAL;
  }

  markBackedUp(now = Date.now()) {
    this.#write({ ...this.#read(), lastBackupAt: now, snoozedUntil: null });
  }

  snooze(now = Date.now()) {
    this.#write({ ...this.#read(), snoozedUntil: now + BackupReminder.SNOOZE });
  }

  #read() {
    try {
      return JSON.parse(this.storage?.getItem(this.key) ?? '{}') ?? {};
    } catch {
      return {};
    }
  }

  #write(state) {
    try {
      this.storage?.setItem(this.key, JSON.stringify(state));
    } catch {
      /* private mode: reminders just won't be remembered */
    }
  }
}
