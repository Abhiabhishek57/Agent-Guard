import { evaluate } from './requests.js';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'review', title: 'Review tool request in AgentGuard', contexts: ['selection'] });
});

chrome.contextMenus.onClicked.addListener(async info => {
  if (info.menuItemId !== 'review') return;
  const url = new URL(chrome.runtime.getURL('review.html'));
  try {
    const row = await evaluate(info.selectionText || '');
    url.searchParams.set('request', row.id);
  } catch (error) {
    url.searchParams.set('error', error.message);
  }
  await chrome.tabs.create({ url: url.href });
});
