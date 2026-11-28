// Supabase project used for cloud sync.
// The publishable key is meant to be public. The database security rules
// (supabase/schema.sql) protect the data. Never put a secret or
// service_role key here.
// Leave either value empty to run the app in device-only mode.
export const SUPABASE_URL = 'https://hztoiulktdcrozurwtaq.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_U2lrQqL2JVh6UoiMpmdD8g_UgzyYu5Z';

// Optional: Google OAuth client ID for one-tap "Save to Google Drive" backups.
// Leave empty to use the phone's share menu instead (you can still pick Drive there).
// How to get one: see "Google Drive backups" in README.md.
export const GOOGLE_CLIENT_ID = '';
