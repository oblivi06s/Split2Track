import { h, clear, append } from './dom.js';
import { toast } from './components.js';
import { BackupFile } from '../services/BackupFile.js';

/**
 * The "time to back up" pop-up.
 * Ways to save:
 *  1. Save to Google Drive (one tap, when a Google client ID is set up)
 *  2. Save the file to this device (main option; the file is tiny)
 *  3. Phone share menu: Drive, Messenger, email, etc.
 */
export class BackupDialog {
  /**
   * @param {{store: object, reminder: import('../services/BackupReminder.js').BackupReminder,
   *          drive: import('../cloud/GoogleDriveUploader.js').GoogleDriveUploader|null,
   *          email?: string, weekly?: boolean, onDone?: () => void}} options
   */
  constructor({ store, reminder, drive = null, email = '', weekly = false, onDone = () => {} }) {
    this.store = store;
    this.reminder = reminder;
    this.drive = drive?.configured ? drive : null;
    this.email = email;
    this.weekly = weekly;
    this.onDone = onDone;
    this.backupFile = new BackupFile(store);
  }

  static isOpen() {
    return Boolean(document.querySelector('dialog.backup-dialog[open]'));
  }

  open() {
    if (BackupDialog.isOpen()) return;
    this.drive?.preload().catch(() => {});
    this.body = h('div', { class: 'backup-body' });
    this.dialog = h('dialog', { class: 'backup-dialog', 'aria-labelledby': 'backup-title' }, this.body);
    // Closing with Esc or tapping outside counts as "remind me later".
    this.dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      this.#later();
    });
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.#later();
    });
    document.body.append(this.dialog);
    this.#showChoices();
    this.dialog.showModal();
  }

  close() {
    this.dialog?.close();
    this.dialog?.remove();
  }

  #showChoices(errorText = '') {
    const days = this.reminder.daysSinceBackup();
    const last =
      days === null ? 'You haven’t made a backup yet.' : days === 0 ? 'Last backup: today.' : `Last backup: ${days} day${days === 1 ? '' : 's'} ago.`;
    const file = this.backupFile.create();
    const canShare = BackupFile.canShare(file);

    const buttons = [];
    if (this.drive) {
      buttons.push(
        h('button', { type: 'button', class: 'btn primary block', onClick: () => this.#saveToDrive() },
          h('span', { 'aria-hidden': 'true' }, '☁️'), ' Save to Google Drive'),
      );
    }
    // Main option: save the file on this device (it's tiny, well under 1 MB).
    buttons.push(
      h('button', { type: 'button', class: `btn ${this.drive ? 'secondary' : 'primary'} block`, onClick: () => this.#saveToDevice() },
        h('span', { 'aria-hidden': 'true' }, '⬇️'), ' Save to this phone'),
    );
    // Extra option on phones: share menu (Drive, Messenger, email…)
    if (canShare) {
      buttons.push(
        h('button', { type: 'button', class: 'btn secondary block', onClick: () => this.#share() },
          h('span', { 'aria-hidden': 'true' }, '📤'), ' Share or send to Drive'),
      );
    }
    buttons.push(h('button', { type: 'button', class: 'btn link-like block', onClick: () => this.#later() }, this.weekly ? 'Remind me tomorrow' : 'Not now'));

    clear(this.body);
    append(this.body, [
      h('div', { class: 'backup-icon', 'aria-hidden': 'true' }, '🗂️'),
      h('h2', { id: 'backup-title' }, this.weekly ? 'Weekly backup time' : 'Back up your data'),
      h('p', { class: 'muted' }, 'Save a copy of your groups and expenses in case you lose your phone. It takes a few seconds.'),
      h('p', { class: 'small muted' }, last),
      this.drive && this.email ? h('p', { class: 'small muted' }, `Google Drive: ${this.email}`) : null,
      h('p', { class: 'small hint-box' }, 'The file is small. It goes to your Downloads (on iPhone: Files app → Downloads).'),
      errorText ? h('p', { class: 'form-error', role: 'alert' }, errorText) : null,
      h('div', { class: 'button-col' }, buttons),
    ]);
  }

  #busy(text) {
    clear(this.body);
    append(this.body, [h('div', { class: 'backup-icon spin', 'aria-hidden': 'true' }, '⏳'), h('h2', { id: 'backup-title' }, text)]);
  }

  async #saveToDrive() {
    // Must call Google right away (still inside the tap), so no "await" before upload().
    const uploading = this.drive.upload(this.backupFile.create());
    this.#busy('Saving to Google Drive…');
    try {
      const result = await uploading;
      this.#success(`Saved “${result.name}” to the “Split2Track Backups” folder in your Google Drive.`, result.webViewLink);
    } catch (error) {
      this.#showChoices(error.message);
    }
  }

  #saveToDevice() {
    BackupFile.download(this.backupFile.create());
    this.#success('Backup saved to this phone’s Downloads. On iPhone, find it in the Files app → Downloads.');
  }

  async #share() {
    try {
      if (await BackupFile.share(this.backupFile.create())) this.#success('Backup shared. 👍');
    } catch {
      this.#showChoices('Sharing didn’t work here. Use “Save to this phone” instead.');
    }
  }

  #success(message, link = null) {
    this.reminder.markBackedUp();
    this.onDone();
    clear(this.body);
    append(this.body, [
      h('div', { class: 'backup-icon', 'aria-hidden': 'true' }, '✅'),
      h('h2', { id: 'backup-title' }, 'Backup done'),
      h('p', { class: 'muted' }, message),
      h('div', { class: 'button-col' }, [
        link ? h('a', { class: 'btn secondary block', href: link, target: '_blank', rel: 'noopener' }, 'Open in Google Drive') : null,
        h('button', { type: 'button', class: 'btn primary block', onClick: () => this.close() }, 'Done'),
      ]),
      h('p', { class: 'small muted center' }, 'Next reminder in 7 days.'),
    ]);
  }

  #later() {
    if (this.weekly) {
      this.reminder.snooze();
      toast('Okay, I’ll remind you tomorrow');
    }
    this.close();
  }
}
