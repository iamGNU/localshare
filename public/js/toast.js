import { $, h } from './util.js';
import { icon } from './icons.js';

const MAX_VISIBLE = 4;

/**
 * Shows a small message in the corner.
 * @param {{ title: string, body?: string, kind?: 'info'|'error', onClick?: () => void, timeout?: number }} opts
 */
export function toast({ title, body = '', kind = 'info', onClick, timeout = 6000 }) {
  const box = $('toasts');
  const close = () => el.remove();
  const el = h(
    `div.toast${kind === 'error' ? '.error' : ''}${onClick ? '.clickable' : ''}`,
    {
      onclick: () => {
        close();
        onClick?.();
      },
    },
    h('div.toast-text', h('div.toast-title', title), body ? h('div.toast-body', body) : null),
    h(
      'button.icon-btn',
      {
        type: 'button',
        'aria-label': 'Dismiss',
        onclick: (event) => {
          event.stopPropagation();
          close();
        },
      },
      icon('x'),
    ),
  );
  box.append(el);
  while (box.children.length > MAX_VISIBLE) box.firstElementChild.remove();
  if (timeout) setTimeout(close, timeout);
  return close;
}

export const toastError = (err) =>
  toast({ title: err?.message ?? String(err), kind: 'error', timeout: 8000 });
