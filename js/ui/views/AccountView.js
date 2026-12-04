import { h } from '../dom.js';
import { View } from '../View.js';
import { section, avatar, categoryBreakdown, periodPicker, toast } from '../components.js';
import { MonthPeriod } from '../../services/MonthPeriod.js';
import { field, textInput, selectInput, button } from '../forms.js';
import { Money } from '../../services/Money.js';
import { BalanceService } from '../../services/BalanceService.js';
import { SampleData } from '../../services/SampleData.js';
import { MODE_KEY } from './AuthView.js';
import { BackupFile } from '../../services/BackupFile.js';

const ANDROID_APK_URL = 'https://github.com/oblivi06s/Split2Track/releases/download/android-latest/Split2Track.apk';

/** Profile, currency, your spending, and backup tools. */
export class AccountView extends View {
  get title() {
    return 'Account';
  }

  get tab() {
    return 'account';
  }

  render() {
    const me = this.store.me;
    const nameInput = textInput({ value: me.name });
    nameInput.addEventListener('change', () => {
      try {
        this.store.renamePerson(me.id, nameInput.value);
        toast('Name saved');
      } catch (e) {
        toast(e.message);
        nameInput.value = me.name;
      }
    });

    this.period ??= MonthPeriod.current();
    const myTotals = BalanceService.categoryTotals(this.period.filter(this.store.expensesFor()), me.id);

    return h(
      'div',
      {},
      h(
        'div',
        { class: 'card pad profile' },
        avatar(me, 56),
        h('div', { class: 'grow' }, field('Your name', nameInput)),
      ),
      h(
        'div',
        { class: 'card pad' },
        field(
          'Currency',
          selectInput(
            Money.CURRENCIES.map((c) => ({ value: c, label: `${c} (${Money.symbol(c)})` })),
            this.store.currency,
            (value) => this.store.setCurrency(value),
          ),
          'Changes how amounts are shown. It does not convert money.',
        ),
      ),
      this.#accountSection(),
      this.#androidAppSection(),
      section(
        'Your share of spending',
        h(
          'div',
          { class: 'pad' },
          periodPicker(this.period, (period) => {
            this.period = period;
            this.refresh();
          }, MonthPeriod),
          h('p', { class: 'muted small period-note' }, 'Your part of every expense, across all groups and friends.'),
          categoryBreakdown(myTotals, this.store.currency, {
            emptyTitle: this.period.isAll ? 'No spending yet' : `No spending in ${this.period.label()}`,
            emptyText: this.period.isAll ? 'Add an expense to see where the money goes.' : 'Try another month or “All time”.',
          }),
        ),
      ),
      this.app.mode === 'cloud'
        ? section(
            'Your data',
            h(
              'div',
              { class: 'pad button-col' },
              h('p', { class: 'muted small' }, 'Your data is saved to your account and shared with your groups.'),
              this.#backupStatus(),
              button('🗂️ Back up now', () => this.app.openBackup(), { block: true }),
              button('✨ Load sample data', () => this.#sample(), { kind: 'secondary', block: true }),
            ),
          )
        : section(
            'Your data',
            h(
              'div',
              { class: 'pad button-col' },
              h('p', { class: 'muted small' }, 'Data is saved in this browser only. Back up to move it to another phone.'),
              this.#backupStatus(),
              button('🗂️ Back up now', () => this.app.openBackup(), { block: true }),
              this.#importButton(),
              button('✨ Load sample data', () => this.#sample(), { kind: 'secondary', block: true }),
              button('Erase all data', () => this.#erase(), { kind: 'danger', block: true }),
            ),
          ),
      h('p', { class: 'muted small center' }, 'Split2Track v1.0 · Made by John Michael Jabuen'),
    );
  }

  /** On Android phones (in the browser, not the app): link to download the Android app. */
  #androidAppSection() {
    const isAndroid = /Android/i.test(globalThis.navigator?.userAgent ?? '');
    if (!isAndroid || BackupFile.isNativeApp) return null;
    return section(
      'Android app',
      h(
        'div',
        { class: 'pad button-col' },
        h('p', { class: 'muted small' }, 'Install Split2Track as an Android app. After downloading, open the file and allow installing when your phone asks.'),
        h('a', { class: 'btn primary block', href: ANDROID_APK_URL }, '📱 Download the Android app'),
      ),
    );
  }

  /** "Last backup: 3 days ago" line. */
  #backupStatus() {
    const days = this.app.backup?.reminder.daysSinceBackup();
    let text = 'No backup yet. You’ll get a reminder every week.';
    if (days === 0) text = '✓ Last backup: today';
    else if (days !== null && days !== undefined) text = `Last backup: ${days} day${days === 1 ? '' : 's'} ago`;
    return h('p', { class: `small ${days !== null && days !== undefined && days < 8 ? 'pos' : 'muted'}` }, text);
  }

  /** Sign in / sign out area. */
  #accountSection() {
    if (this.app.mode === 'cloud') {
      return section(
        'Account',
        h(
          'div',
          { class: 'pad button-col' },
          h('p', { class: 'small' }, 'Signed in as ', h('strong', {}, this.app.user?.email ?? 'you')),
          button('Sign out', () => this.#signOut(), { kind: 'secondary', block: true }),
        ),
      );
    }
    if (!this.app.cloudAvailable) return null;
    return section(
      'Share with friends',
      h(
        'div',
        { class: 'pad button-col' },
        h('p', { class: 'muted small' }, 'Create a free account so friends can join your groups and see the same expenses. Data you made on this device stays here.'),
        button('Sign in or create account', () => {
          try {
            localStorage.removeItem(MODE_KEY);
          } catch {
            /* ignore */
          }
          location.hash = '';
          location.reload();
        }, { block: true }),
      ),
    );
  }

  async #signOut() {
    if (this.app.sync?.dirty && !confirm('Some changes are not synced yet and will be lost. Sign out anyway?')) return;
    this.app.sync?.stop();
    this.app.sync?.adapter.clear();
    await this.app.service.signOut();
    location.hash = '';
    location.reload();
  }

  #importButton() {
    const input = h('input', {
      type: 'file',
      accept: 'application/json,.json',
      hidden: true,
      onChange: async (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        try {
          const data = JSON.parse(await file.text());
          if (!confirm('Replace all current data with this backup?')) return;
          this.store.importJSON(data);
          toast('Backup restored');
        } catch (e) {
          toast(e instanceof SyntaxError ? 'That file is not valid JSON' : e.message);
        } finally {
          event.target.value = '';
        }
      },
    });
    return h('div', {}, input, button('⬆️ Import backup', () => input.click(), { kind: 'secondary', block: true }));
  }

  #sample() {
    if (!confirm('Add demo friends, groups, and expenses?')) return;
    SampleData.load(this.store);
    toast('Sample data added');
    this.go('#/groups');
  }

  #erase() {
    if (!confirm('Erase all groups, friends, and expenses? Your name and currency stay. This cannot be undone.')) return;
    this.store.eraseAll();
    toast('All data erased');
  }
}
