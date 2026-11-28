const GIS_URL = 'https://accounts.google.com/gsi/client';
const SCOPE = 'https://www.googleapis.com/auth/drive.file'; // only files this app creates
const FOLDER_NAME = 'Split2Track Backups';
const FOLDER_KEY = 'split2track:driveFolderId';

/**
 * Uploads backups straight to Google Drive, into a "Split2Track Backups" folder.
 * Needs a Google OAuth client ID (see README). With the "drive.file" permission
 * the app can only see the files it made, not the rest of your Drive.
 */
export class GoogleDriveUploader {
  /** @param {{clientId: string, loginHint?: string, storage?: Storage}} options */
  constructor({ clientId, loginHint = '', storage = globalThis.localStorage }) {
    this.clientId = clientId;
    this.loginHint = loginHint;
    this.storage = storage;
    this.scriptPromise = null;
  }

  get configured() {
    return Boolean(this.clientId);
  }

  /**
   * Loads Google's sign-in script ahead of time. The Google window must open
   * right when the button is tapped, or phones block it as a pop-up.
   */
  preload() {
    if (!this.configured) return Promise.resolve();
    this.scriptPromise ??= new Promise((resolve, reject) => {
      if (window.google?.accounts?.oauth2) return resolve();
      const script = document.createElement('script');
      script.src = GIS_URL;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Could not load Google sign-in. Check your internet.'));
      document.head.append(script);
    });
    return this.scriptPromise;
  }

  get ready() {
    return Boolean(window.google?.accounts?.oauth2);
  }

  /** Call directly from a button tap. Returns the uploaded file's name and link. */
  async upload(file) {
    const token = await this.#getToken();
    const folderId = await this.#folderId(token);
    const metadata = { name: file.name, mimeType: 'application/json', parents: [folderId] };
    const body = new FormData();
    body.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    body.append('file', file);
    const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
    if (!response.ok) throw new Error(`Google Drive said no (${response.status}). Please try again.`);
    return response.json();
  }

  #getToken() {
    if (!this.ready) return Promise.reject(new Error('Google sign-in is still loading. Tap again in a second.'));
    return new Promise((resolve, reject) => {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: this.clientId,
        scope: SCOPE,
        login_hint: this.loginHint || undefined,
        callback: (result) => {
          if (result?.access_token) resolve(result.access_token);
          else reject(new Error(result?.error_description || 'Google did not allow access.'));
        },
        error_callback: (error) => {
          reject(new Error(error?.type === 'popup_closed' ? 'Google window was closed.' : 'Could not open Google sign-in. Allow pop-ups and try again.'));
        },
      });
      client.requestAccessToken({ prompt: '' });
    });
  }

  /** Finds (or makes) the "Split2Track Backups" folder. */
  async #folderId(token) {
    const headers = { Authorization: `Bearer ${token}` };
    const saved = this.#savedFolder();
    if (saved) {
      const check = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(saved)}?fields=id,trashed`, { headers });
      if (check.ok && !(await check.json()).trashed) return saved;
    }
    const created = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
    });
    if (!created.ok) throw new Error(`Could not create the backup folder (${created.status}).`);
    const { id } = await created.json();
    try {
      this.storage?.setItem(FOLDER_KEY, id);
    } catch {
      /* ignore */
    }
    return id;
  }

  #savedFolder() {
    try {
      return this.storage?.getItem(FOLDER_KEY);
    } catch {
      return null;
    }
  }
}
