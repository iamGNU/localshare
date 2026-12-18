import { state, emit } from './state.js';
import { api, putFile } from './api.js';

const PARALLEL = 3;
let nextJobId = 1;

/**
 * Starts sending files. Returns the job, which shows up in the feed with a
 * progress bar until the server confirms the share.
 *
 * @param {{ channel: string, entries: { file: File, path: string }[], text: string, expiresIn: string }} share
 */
export function startShare(share) {
  const job = {
    id: nextJobId++,
    ...share,
    total: share.entries.reduce((sum, entry) => sum + entry.file.size, 0),
    sent: 0,
    status: 'sending', // sending | finishing | failed | cancelled
    error: null,
    samples: [], // recent [time, bytes sent] pairs, for the speed
    uploadId: null,
    active: new Set(), // abort functions of files in flight
  };
  state.outgoing.push(job);
  emit('outgoing', job);
  run(job);
  return job;
}

async function run(job) {
  const perFile = new Array(job.entries.length).fill(0);
  const progress = () => {
    job.sent = perFile.reduce((sum, bytes) => sum + bytes, 0);
    const now = performance.now();
    job.samples.push([now, job.sent]);
    while (job.samples.length > 2 && now - job.samples[0][0] > 4000) job.samples.shift();
    emit('outgoing-progress', job);
  };

  try {
    const { uploadId } = await api('POST', '/api/uploads', {
      channel: job.channel,
      text: job.text,
      expiresIn: job.expiresIn,
      files: job.entries.map((entry) => ({ name: entry.file.name, path: entry.path, size: entry.file.size })),
    });
    job.uploadId = uploadId;
    if (job.status === 'cancelled') return discard(job);

    let next = 0;
    const worker = async () => {
      while (job.status === 'sending' && next < job.entries.length) {
        const index = next++;
        const { promise, abort } = putFile(
          `/api/uploads/${uploadId}/files/${index}`,
          job.entries[index].file,
          (loaded) => {
            perFile[index] = loaded;
            progress();
          },
        );
        job.active.add(abort);
        try {
          await promise;
        } finally {
          job.active.delete(abort);
        }
        perFile[index] = job.entries[index].file.size;
        progress();
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, job.entries.length) }, worker));
    if (job.status !== 'sending') return;

    job.status = 'finishing';
    emit('outgoing-progress', job);
    const { item } = await api('POST', `/api/uploads/${uploadId}/commit`);
    remove(job);
    emit('item', item);
  } catch (err) {
    if (job.status === 'cancelled') return;
    job.status = 'failed';
    job.error = err.message;
    for (const abort of job.active) abort();
    discard(job);
    emit('outgoing', job);
  }
}

function discard(job) {
  if (job.uploadId) api('DELETE', `/api/uploads/${job.uploadId}`).catch(() => {});
  job.uploadId = null;
}

function remove(job) {
  const at = state.outgoing.indexOf(job);
  if (at >= 0) state.outgoing.splice(at, 1);
  emit('outgoing', job);
}

/** Stops a share that is being sent, or dismisses one that failed. */
export function cancelShare(job) {
  job.status = 'cancelled';
  for (const abort of job.active) abort();
  discard(job);
  remove(job);
}

export function retryShare(job) {
  remove(job);
  startShare({ channel: job.channel, entries: job.entries, text: job.text, expiresIn: job.expiresIn });
}

/** Bytes per second over the last few seconds, or 0 when unknown. */
export function speedOf(job) {
  if (job.samples.length < 2) return 0;
  const [firstTime, firstBytes] = job.samples[0];
  const [lastTime, lastBytes] = job.samples[job.samples.length - 1];
  const seconds = (lastTime - firstTime) / 1000;
  return seconds > 0.3 ? (lastBytes - firstBytes) / seconds : 0;
}

export const sending = () => state.outgoing.some((job) => job.status === 'sending' || job.status === 'finishing');
