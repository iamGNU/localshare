import os from 'node:os';
import mdns from 'multicast-dns';
import { lanAddresses } from './netinfo.js';

const MDNS_PORT = 5353;
const TTL_SECONDS = 120;
const ONE_SHOT_TTL_SECONDS = 10; // one-shot askers must not keep the answer for long

function toInt(ip) {
  return ip.split('.').reduce((sum, part) => (sum << 8) + Number(part), 0) >>> 0;
}

/**
 * The address of this machine that the asking device can reach: the one on
 * the same network as the device, or the main address if none matches.
 */
async function addressFor(askerIp) {
  if (askerIp && /^\d+\.\d+\.\d+\.\d+$/.test(askerIp)) {
    for (const addrs of Object.values(os.networkInterfaces())) {
      for (const addr of addrs ?? []) {
        if (addr.family !== 'IPv4' || addr.internal) continue;
        const mask = toInt(addr.netmask);
        if ((toInt(addr.address) & mask) === (toInt(askerIp) & mask)) return addr.address;
      }
    }
  }
  return (await lanAddresses())[0] ?? null;
}

/**
 * Makes this machine answer to "<name>.local" on the local network, the same
 * way printers and other devices announce themselves (mDNS). Other devices
 * can then open http://<name>.local instead of a numeric address, and the
 * name keeps working when the address changes.
 *
 * Resolves to { name, stop }, or to null if the name could not be announced.
 */
export function announceLocalName(label) {
  const name = `${label}.local`;
  return new Promise((resolve) => {
    let responder;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    try {
      responder = mdns();
    } catch (err) {
      console.error(`  Could not announce ${name}: ${err.message}`);
      return finish(null);
    }

    /**
     * Answers a lookup. There are two kinds of asker:
     *  - full mDNS programs (computers, iPhones) ask from port 5353 and listen
     *    for the answer sent to everyone;
     *  - simple one-shot lookups (many Android phones and apps) ask from a
     *    random port and only hear an answer sent straight back to them,
     *    repeating their question and its id.
     */
    const answer = async (query, rinfo) => {
      const address = await addressFor(rinfo?.address);
      if (!address) return;
      if (rinfo && rinfo.port !== MDNS_PORT) {
        responder.respond(
          {
            id: query.id,
            questions: query.questions,
            answers: [{ name, type: 'A', ttl: ONE_SHOT_TTL_SECONDS, data: address }],
          },
          { address: rinfo.address, port: rinfo.port },
        );
        return;
      }
      responder.respond({ answers: [{ name, type: 'A', ttl: TTL_SECONDS, flush: true, data: address }] });
    };

    responder.on('error', (err) => {
      // After start-up this is usually a network that went away for a moment.
      if (!settled) console.error(`  Could not announce ${name}: ${err.message}`);
      finish(null);
    });
    responder.on('query', (query, rinfo) => {
      const asked = query.questions.some(
        (q) => q.name.toLowerCase() === name && (q.type === 'A' || q.type === 'ANY'),
      );
      if (asked) answer(query, rinfo).catch(() => {});
    });
    responder.on('ready', () => {
      answer(null, null).catch(() => {}); // tell the network straight away
      finish({
        name,
        stop: () =>
          new Promise((done) => {
            const bye = { answers: [{ name, type: 'A', ttl: 0, flush: true, data: '0.0.0.0' }] };
            const end = () => responder.destroy(done);
            lanAddresses()
              .then((list) => {
                if (list[0]) bye.answers[0].data = list[0];
                responder.respond(bye, end);
              })
              .catch(end);
          }),
      });
    });
  });
}
