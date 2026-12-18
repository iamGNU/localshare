import { WebSocketServer } from 'ws';

const HEARTBEAT_MS = 30_000;
const OFFLINE_GRACE_MS = 4_000;

/**
 * Keeps the open WebSocket connections, grouped by device, and pushes live
 * updates to them. A device counts as online while it has at least one
 * connection, plus a short grace period so a page reload does not flicker.
 */
export class Hub {
  /**
   * @param {object} opts
   * @param {(req) => object|null} opts.authenticate  returns the device for an upgrade request
   * @param {(req) => boolean} opts.allowOrigin
   * @param {(device, online: boolean) => void} opts.onPresence
   * @param {(device) => object} opts.hello  the first message sent on every new connection
   */
  constructor({ authenticate, allowOrigin, onPresence, hello }) {
    this.authenticate = authenticate;
    this.allowOrigin = allowOrigin;
    this.onPresence = onPresence;
    this.hello = hello;
    this.sockets = new Map(); // device id -> Set<WebSocket>
    this.grace = new Map(); // device id -> timer
    this.wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

    this.heartbeat = setInterval(() => {
      for (const ws of this.wss.clients) {
        if (!ws.isAlive) {
          ws.terminate();
          continue;
        }
        ws.isAlive = false;
        ws.ping();
      }
    }, HEARTBEAT_MS);
    this.heartbeat.unref?.();
  }

  handleUpgrade(req, socket, head) {
    const refuse = (status) => {
      socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };
    let pathname = '';
    try {
      pathname = new URL(req.url, 'http://localhost').pathname;
    } catch {
      /* fall through to 404 */
    }
    if (pathname !== '/ws') return refuse('404 Not Found');
    if (!this.allowOrigin(req)) return refuse('403 Forbidden');
    const device = this.authenticate(req);
    if (!device) return refuse('401 Unauthorized');
    this.wss.handleUpgrade(req, socket, head, (ws) => this._add(ws, device));
  }

  _add(ws, device) {
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('error', () => {});
    ws.on('message', (data) => {
      ws.isAlive = true;
      // The page sends "ping" to check the connection is still alive.
      if (data.length === 4 && data.toString() === 'ping') ws.send('pong');
    });
    ws.on('close', () => this._remove(ws, device));

    const wasOnline = this.isOnline(device.id);
    let set = this.sockets.get(device.id);
    if (!set) this.sockets.set(device.id, (set = new Set()));
    set.add(ws);
    clearTimeout(this.grace.get(device.id));
    this.grace.delete(device.id);
    // From here on this socket receives every change, so a snapshot taken now
    // plus the events that follow can never miss anything.
    ws.send(JSON.stringify(this.hello(device)));
    if (!wasOnline) this.onPresence(device, true);
  }

  _remove(ws, device) {
    const set = this.sockets.get(device.id);
    if (!set) return;
    set.delete(ws);
    if (set.size > 0) return;
    this.sockets.delete(device.id);
    if (this.closed) return;
    const timer = setTimeout(() => {
      this.grace.delete(device.id);
      this.onPresence(device, false);
    }, OFFLINE_GRACE_MS);
    timer.unref?.();
    this.grace.set(device.id, timer);
  }

  isOnline(deviceId) {
    return this.sockets.has(deviceId) || this.grace.has(deviceId);
  }

  /**
   * Send an event to some devices.
   * @param {'all'|Iterable<string>} target
   * @param {object|((deviceId: string) => object|null)} payload  a function is called once per device
   */
  send(target, payload) {
    const ids = target === 'all' ? [...this.sockets.keys()] : target;
    for (const id of ids) {
      const set = this.sockets.get(id);
      if (!set) continue;
      const event = typeof payload === 'function' ? payload(id) : payload;
      if (!event) continue;
      const data = JSON.stringify(event);
      for (const ws of set) {
        if (ws.readyState === ws.OPEN) ws.send(data);
      }
    }
  }

  /** Close every connection of one device (used when the device is forgotten). */
  disconnect(deviceId) {
    for (const ws of this.sockets.get(deviceId) ?? []) ws.close(4001, 'forgotten');
  }

  close() {
    this.closed = true;
    clearInterval(this.heartbeat);
    for (const timer of this.grace.values()) clearTimeout(timer);
    this.grace.clear();
    for (const ws of this.wss.clients) ws.terminate();
    this.wss.close();
  }
}
