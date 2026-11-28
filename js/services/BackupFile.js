/** Makes the backup file and saves it with the phone's own tools (share menu or download). */
export class BackupFile {
  constructor(store) {
    this.store = store;
  }

  static fileName(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `split2track-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
  }

  create(date = new Date()) {
    const json = JSON.stringify(this.store.toJSON(), null, 2);
    return new File([json], BackupFile.fileName(date), { type: 'application/json' });
  }

  /** True when the phone can open its share menu with a file (then you can pick Google Drive). */
  static canShare(file) {
    try {
      return Boolean(navigator.canShare?.({ files: [file] }));
    } catch {
      return false;
    }
  }

  /**
   * Opens the share menu. Resolves true if a place was chosen,
   * false if the user closed the menu.
   */
  static async share(file) {
    try {
      await navigator.share({ files: [file], title: 'Split2Track backup' });
      return true;
    } catch (error) {
      if (error?.name === 'AbortError') return false;
      throw error;
    }
  }

  static download(file) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
