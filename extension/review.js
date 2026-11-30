import { evaluate, history, transition } from './requests.js';

const errorBox = document.querySelector('#error');
const list = document.querySelector('#history');
const params = new URLSearchParams(location.search);
errorBox.textContent = params.get('error') || '';

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

async function render() {
  const rows = await history();
  const cards = rows.map(row => {
    const card = document.createElement('article');
    card.id = row.id;
    card.append(element('strong', row.tool + ' · ' + row.status.replaceAll('_', ' ').toLowerCase()),
      element('p', row.reason), element('pre', JSON.stringify(row.arguments, null, 2)));
    if (row.result) card.append(element('pre', JSON.stringify(row.result, null, 2)));
    const actions = row.status === 'PENDING_APPROVAL' ? [['approve','Approve'], ['reject','Reject']]
      : ['READY','APPROVED'].includes(row.status) ? [['execute','Run in sandbox']] : [];
    for (const [action, label] of actions) {
      const button = element('button', label);
      button.onclick = () => run(() => transition(row.id, action));
      card.append(button);
    }
    return card;
  });
  list.replaceChildren(...cards);
  if (!rows.length) list.textContent = 'No requests yet.';
}

async function run(operation) {
  errorBox.textContent = '';
  try { await operation(); } catch (error) { errorBox.textContent = error.message; }
}

document.querySelector('form').onsubmit = event => {
  event.preventDefault();
  run(() => evaluate(document.querySelector('textarea').value));
};
chrome.storage.onChanged.addListener(() => render().catch(error => { errorBox.textContent = error.message; }));
await render();
document.getElementById(params.get('request'))?.scrollIntoView();
