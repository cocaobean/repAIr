import { requireUser, getClient } from './auth.js';
import { isCatalogModerator, readCatalogQueue, reviewCatalogEntry } from './shared-catalog.js?v=own-review';

const status = document.querySelector('#moderation-status');
const tools = document.querySelector('#moderation-tools');
const list = document.querySelector('#moderation-queue');
const refresh = document.querySelector('#moderation-refresh');

async function boot() {
  const user = await requireUser();
  if (!user) return;
  const client = await getClient();
  if (!await isCatalogModerator(client,user.id)) {
    status.textContent = 'This page requires moderator access.';
    return;
  }
  tools.hidden = false;

  async function loadQueue(feedback = '') {
    refresh.disabled = true;
    list.replaceChildren();
    status.textContent = 'Loading pending submissions…';
    try {
      const records = await readCatalogQueue(client);
      status.textContent = [feedback, records.length
        ? `Showing ${records.length} pending submissions.`
        : 'No pending submissions.'
      ].filter(Boolean).join(' ');
      for (const record of records) {
        const card = document.createElement('article');
        card.className = 'inventory-form';
        const heading = document.createElement('h2');
        heading.textContent = record.item;
        const details = document.createElement('p');
        details.textContent = [record.category,record.model || 'Model unknown',
          record.submitted_by === user.id ? 'Your submission' : ''].filter(Boolean).join(' · ');
        const note = document.createElement('p');
        note.textContent = record.note;
        const actions = document.createElement('div');
        actions.className = 'inventory-actions';
        for (const [decision,label] of [['approved','Approve'],['rejected','Reject']]) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = decision === 'approved' ? 'inventory-button' : 'inventory-button secondary';
          button.textContent = label;
          button.addEventListener('click', async () => {
            const buttons = Array.from(actions.querySelectorAll('button'));
            buttons.forEach(control => { control.disabled = true; });
            refresh.disabled = true;
            try {
              await reviewCatalogEntry(client,record.id,decision);
              await loadQueue(decision === 'approved' ? 'Entry approved and published.' : 'Entry rejected.');
            } catch {
              await loadQueue('Could not record the decision. The queue has been refreshed.');
            } finally {
              refresh.disabled = false;
            }
          });
          actions.append(button);
        }
        card.append(heading,details);
        if (record.note) card.append(note);
        card.append(actions);
        list.append(card);
      }
    } catch {
      status.textContent = 'Could not load the moderation queue. Try refreshing.';
    } finally {
      refresh.disabled = false;
    }
  }

  refresh.addEventListener('click', () => loadQueue());
  await loadQueue();
}

boot().catch(() => { status.textContent = 'Could not check moderator access. Please sign in again.'; });
