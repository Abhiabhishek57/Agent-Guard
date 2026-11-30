import { evaluateRequest, sandboxExecute } from './policy.js';

const prefix = 'request:';
export async function evaluate(text) {
  if (new TextEncoder().encode(text).length > 16384) throw new Error('Use a request of 16 KB or less.');
  let body;
  try { body = JSON.parse(text); } catch { throw new Error('Select or enter a complete JSON tool request.'); }
  const evaluation = evaluateRequest(body);
  const status = { ALLOW: 'READY', BLOCK: 'BLOCKED', REQUIRE_APPROVAL: 'PENDING_APPROVAL' }[evaluation.decision];
  const row = { ...evaluation, id: crypto.randomUUID(), status, created: Date.now() };
  await chrome.storage.local.set({ [prefix + row.id]: row });
  return row;
}

export async function history() {
  const entries = Object.entries(await chrome.storage.local.get(null));
  return entries.filter(([key]) => key.startsWith(prefix)).map(([, row]) => row)
    .sort((a, b) => b.created - a.created || a.id.localeCompare(b.id));
}

export function transition(id, action) {
  const key = prefix + id;
  return navigator.locks.request(key, async () => {
    const row = (await chrome.storage.local.get(key))[key];
    if (!row) throw new Error('Request no longer exists.');
    if (action === 'execute') {
      row.result = sandboxExecute(row);
      row.status = 'EXECUTED';
    } else {
      if (row.status !== 'PENDING_APPROVAL' || !['approve', 'reject'].includes(action))
        throw new Error('This decision has already been recorded.');
      row.status = action === 'approve' ? 'APPROVED' : 'REJECTED';
    }
    await chrome.storage.local.set({ [key]: row });
  });
}
