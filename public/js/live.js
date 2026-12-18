// The live connection: a WebSocket that the server pushes changes through.
// When it drops (wifi change, laptop sleep, server restart) it reconnects. The
// server starts every connection with a "hello" snapshot, which is how the
// page catches up on what it missed.

const PING_EVERY_MS = 20_000;
const SILENCE_LIMIT_MS = 45_000;

/**
 * @param {object} opts
 * @param {(event: object) => void} opts.onEvent
 * @param {(connected: boolean) => void} opts.onStatus
 * @param {() => Promise<void>} opts.beforeReconnect  rejects while the server is unreachable
 */
export function connectLive({ onEvent, onStatus, beforeReconnect }) {
  let ws = null;
  let attempts = 0;
  let lastHeard = 0;
  let pingTimer = null;
  let retryTimer = null;
  let opening = false;

  function open() {
    opening = false;
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => {
      attempts = 0;
      lastHeard = Date.now();
      onStatus(true);
      clearInterval(pingTimer);
      pingTimer = setInterval(() => {
        if (Date.now() - lastHeard > SILENCE_LIMIT_MS) return ws.close();
        if (ws.readyState === WebSocket.OPEN) ws.send('ping');
      }, PING_EVERY_MS);
    };
    ws.onmessage = (message) => {
      lastHeard = Date.now();
      if (message.data === 'pong') return;
      let event;
      try {
        event = JSON.parse(message.data);
      } catch {
        return;
      }
      onEvent(event);
    };
    ws.onclose = () => {
      clearInterval(pingTimer);
      ws = null;
      onStatus(false);
      scheduleReconnect();
    };
  }

  function scheduleReconnect(immediately = false) {
    if (ws || opening) return;
    clearTimeout(retryTimer);
    const delay = immediately ? 0 : Math.min(15_000, 500 * 2 ** attempts);
    attempts++;
    retryTimer = setTimeout(async () => {
      if (ws || opening) return;
      opening = true;
      try {
        await beforeReconnect();
        open();
      } catch {
        opening = false;
        scheduleReconnect();
      }
    }, delay);
  }

  // A phone that wakes up should not wait out the retry timer.
  const hurry = () => {
    if (!ws && !opening) {
      attempts = 0;
      scheduleReconnect(true);
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') hurry();
  });
  window.addEventListener('online', hurry);

  open();
}
