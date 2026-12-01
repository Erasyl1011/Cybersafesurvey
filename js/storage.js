const PROGRESS_KEY = 'cybersafe_progress_v1';
const ANON_KEY = 'cybersafe_anonymous_id';
const PENDING_KEY = 'cybersafe_pending_submission';
const SENT_KEY = 'cybersafe_submitted';
const SUBMISSION_MIGRATION_KEY = 'cybersafe_submission_migrated_v2';
const OWNER_RETAKE_KEY = 'cybersafe_owner_retake_code';

export function anonymousId() {
  let id = localStorage.getItem(ANON_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(ANON_KEY, id);
  }
  return id;
}
export function loadProgress() {
  try { return JSON.parse(localStorage.getItem(PROGRESS_KEY)) || null; } catch { return null; }
}
export function saveProgress(value) { localStorage.setItem(PROGRESS_KEY, JSON.stringify(value)); }
export function clearProgress() { localStorage.removeItem(PROGRESS_KEY); }
export function queueSubmission(payload) { localStorage.setItem(PENDING_KEY, JSON.stringify(payload)); }
export function pendingSubmission() {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY)) || null; } catch { return null; }
}
export function clearPending() { localStorage.removeItem(PENDING_KEY); }
export function markSubmitted() { localStorage.setItem(SENT_KEY, 'true'); clearPending(); clearProgress(); }
export function hasSubmitted() { return localStorage.getItem(SENT_KEY) === 'true'; }
export function ownerRetakeCode() { return sessionStorage.getItem(OWNER_RETAKE_KEY) || ''; }
export function setOwnerRetakeCode(code) { sessionStorage.setItem(OWNER_RETAKE_KEY, code); }
export function migrateLegacyUnconfirmedSubmission() {
  if (localStorage.getItem(SUBMISSION_MIGRATION_KEY) === 'true') return;
  // Older builds treated an opaque no-cors response as confirmed. Allow one
  // retry after upgrade; the server's salted-ID check prevents a duplicate row.
  localStorage.removeItem(SENT_KEY);
  localStorage.setItem(SUBMISSION_MIGRATION_KEY, 'true');
}
