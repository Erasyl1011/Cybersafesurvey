import { APPS_SCRIPT_URL } from '../config.js';
import { queueSubmission, pendingSubmission, markSubmitted } from './storage.js';

export function isDemo() { return new URLSearchParams(location.search).get('demo') === '1'; }

export async function submit(payload) {
  if (isDemo()) {
    const demoPayload=payload.is_test?{...payload,retake_key:'[private]'}:payload;
    console.info('CyberSafe demo payload (not sent):', demoPayload);
    return { demo: true };
  }
  if (!APPS_SCRIPT_URL) {
    if (!payload.is_test) queueSubmission(payload);
    throw new Error('configuration');
  }
  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: 'POST', mode: 'no-cors', redirect: 'follow',
      headers: {'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify(payload)
    });
    // Apps Script responses are opaque in no-cors mode. Queue normal responses
    // for retry; owner test responses stay in memory to keep the access code private.
    if (response.type === 'opaque') {
      if (!payload.is_test) queueSubmission(payload);
      return { sent: true, confirmed: false };
    }
    if (response.ok) {
      const result = await response.json();
      if (result.status === 'ok' || result.status === 'duplicate') {
        if (!payload.is_test) markSubmitted();
        return { sent: true, confirmed: true, status: result.status };
      }
      throw new Error(result.message || 'server');
    }
    throw new Error('server');
  } catch (error) {
    if (!payload.is_test) queueSubmission(payload);
    throw error;
  }
}

export async function retryQueued() {
  const payload = pendingSubmission();
  if (!payload) return { empty: true };
  return submit(payload);
}
