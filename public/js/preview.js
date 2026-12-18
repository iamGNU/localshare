import { h, formatBytes, fileUrl, isCoarse } from './util.js';
import { icon } from './icons.js';

const TEXT_LIMIT = 512 * 1024;

function note(message, file) {
  return h(
    'div.pv-note',
    h('p', message),
    h('a.btn.primary', { href: fileUrl(file, { download: true }), download: file.name }, icon('download'), 'Download'),
  );
}

async function textPreview(file) {
  const res = await fetch(fileUrl(file), {
    credentials: 'same-origin',
    headers: { Range: `bytes=0-${TEXT_LIMIT - 1}` },
  });
  if (!res.ok) throw new Error('missing');
  const text = await res.text();
  const pre = h('pre', text);
  if (file.size > TEXT_LIMIT) {
    pre.append(`\n\n[Only the first ${formatBytes(TEXT_LIMIT)} is shown. Download the file to see all of it.]`);
  }
  return pre;
}

function content(file) {
  const url = fileUrl(file);
  switch (file.preview) {
    case 'image':
      return h('img', { src: url, alt: file.name });
    case 'video':
      return h('video', { src: url, controls: true, playsInline: true, preload: 'metadata' });
    case 'audio':
      return h('audio', { src: url, controls: true, preload: 'metadata' });
    case 'pdf':
      // Phones and some browsers cannot show a PDF inside a page.
      if (navigator.pdfViewerEnabled === false || isCoarse()) {
        return h(
          'div.pv-note',
          h('p', 'This device cannot show a PDF inside the page.'),
          h('a.btn.primary', { href: url, target: '_blank', rel: 'noopener' }, icon('external'), 'Open the PDF'),
        );
      }
      return h('iframe', { src: url, title: file.name });
    case 'text': {
      const holder = h('div.pv-note', 'Loading…');
      textPreview(file).then(
        (pre) => holder.replaceWith(pre),
        () => holder.replaceWith(note('This file could not be loaded. It may have expired.', file)),
      );
      return holder;
    }
    default:
      return note('This kind of file cannot be shown here.', file);
  }
}

/** Opens the viewer on one file of an item; the arrows step through its other viewable files. */
export function openPreview(item, fileId) {
  const files = item.files.filter((f) => f.preview);
  let index = Math.max(0, files.findIndex((f) => f.id === fileId));

  const name = h('div.pv-name');
  const sub = h('div.pv-sub');
  const download = h('a.icon-btn', { title: 'Download', 'aria-label': 'Download' }, icon('download'));
  const openTab = h('a.icon-btn', { title: 'Open in a new tab', 'aria-label': 'Open in a new tab', target: '_blank', rel: 'noopener' }, icon('external'));
  const body = h('div.pv-body');
  const prev = h('button.icon-btn.pv-nav.prev', { type: 'button', 'aria-label': 'Previous file', onclick: () => show(index - 1) }, icon('back'));
  const next = h('button.icon-btn.pv-nav.next', { type: 'button', 'aria-label': 'Next file', onclick: () => show(index + 1) }, icon('next'));

  function show(to) {
    index = (to + files.length) % files.length;
    const file = files[index];
    name.textContent = file.name;
    sub.textContent =
      formatBytes(file.size) + (files.length > 1 ? ` · ${index + 1} of ${files.length}` : '');
    download.href = fileUrl(file, { download: true });
    download.download = file.name;
    openTab.href = fileUrl(file);
    body.replaceChildren(content(file));
    if (files.length > 1) body.append(prev, next);
  }

  const dialog = h(
    'dialog.preview',
    { 'aria-label': 'File preview' },
    h(
      'div.pv-head',
      h('div.pv-title', name, sub),
      openTab,
      download,
      h('button.icon-btn', { type: 'button', 'aria-label': 'Close', onclick: () => dialog.close() }, icon('x')),
    ),
    body,
  );
  dialog.addEventListener('keydown', (event) => {
    if (files.length < 2 || event.target.closest('video, audio')) return;
    if (event.key === 'ArrowLeft') show(index - 1);
    if (event.key === 'ArrowRight') show(index + 1);
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => dialog.remove()); // also stops any video that is playing
  document.body.append(dialog);
  show(index);
  dialog.showModal();
}
