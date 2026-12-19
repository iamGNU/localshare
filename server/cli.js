// Command-line tool for whoever runs the server:  npm run admin -- <command>
// It talks to the running server on this machine and proves it is local by
// reading the admin token the server wrote into the data folder.
import fs from 'node:fs';
import path from 'node:path';
import { loadConfig } from './config.js';
import { formatBytes } from './files.js';

const HELP = `
LocalShare admin tool. The server must be running.

  npm run admin -- usage              Show disk use and counts
  npm run admin -- list               List everything shared, largest first
  npm run admin -- delete <item id>   Delete one shared item and its files
  npm run admin -- purge <days>       Delete everything older than <days> days
  npm run admin -- rooms              List team rooms
  npm run admin -- delete-room <id>   Delete a room and everything in it
  npm run admin -- people             List everyone the server remembers
  npm run admin -- delete-person <id> Forget a person and their private conversations
`;

const config = loadConfig();
const [command, arg] = process.argv.slice(2);

if (!command || command === 'help' || command === '--help') {
  console.log(HELP);
  process.exit(0);
}

let token;
try {
  token = fs.readFileSync(path.join(config.dataDir, 'admin-token'), 'utf8').trim();
} catch {
  console.error(`No admin token found in ${config.dataDir}. Start the server first (npm start).`);
  process.exit(1);
}

async function call(method, route, body) {
  let res;
  try {
    res = await fetch(`http://127.0.0.1:${config.port}/api/admin${route}`, {
      method,
      headers: { 'x-admin-token': token, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    console.error(`Could not reach LocalShare on port ${config.port}. Is the server running?`);
    process.exit(1);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(data.error ?? `The server answered ${res.status}.`);
    process.exit(1);
  }
  return data;
}

const when = (ms) => new Date(ms).toLocaleString();

function table(rows, columns) {
  if (rows.length === 0) return console.log('Nothing to show.');
  const widths = columns.map((col) =>
    Math.max(col.title.length, ...rows.map((row) => String(col.value(row)).length)),
  );
  const line = (cells) => cells.map((cell, i) => String(cell).padEnd(widths[i])).join('  ');
  console.log(line(columns.map((col) => col.title)));
  console.log(line(widths.map((w) => '-'.repeat(w))));
  for (const row of rows) console.log(line(columns.map((col) => col.value(row))));
}

switch (command) {
  case 'usage': {
    const u = await call('GET', '/usage');
    console.log(`Data folder    ${u.dataDir}`);
    console.log(`Stored files   ${u.files} in ${u.items} shared item(s), ${formatBytes(u.bytes)}`);
    console.log(`Free disk      ${u.free === null ? 'unknown' : formatBytes(u.free)}`);
    console.log(`Rooms          ${u.rooms}`);
    console.log(`Devices        ${u.devices} known, ${u.online} online now`);
    break;
  }
  case 'list': {
    const { items } = await call('GET', '/items');
    items.sort((a, b) => b.bytes - a.bytes);
    table(items, [
      { title: 'ID', value: (i) => i.id },
      { title: 'Size', value: (i) => formatBytes(i.bytes) },
      { title: 'Files', value: (i) => i.files },
      { title: 'Where', value: (i) => i.where },
      { title: 'From', value: (i) => i.sender },
      { title: 'Shared', value: (i) => when(i.createdAt) },
      { title: 'Expires', value: (i) => (i.expiresAt ? when(i.expiresAt) : 'never') },
      { title: 'First file or text', value: (i) => i.label.replace(/\s+/g, ' ').slice(0, 40) },
    ]);
    break;
  }
  case 'delete': {
    if (!arg) {
      console.error('Give the item id, as shown by:  npm run admin -- list');
      process.exit(1);
    }
    await call('DELETE', `/items/${encodeURIComponent(arg)}`);
    console.log('Deleted.');
    break;
  }
  case 'purge': {
    const days = Number(arg);
    if (arg === undefined || !(days >= 0)) {
      console.error('Give a number of days, for example:  npm run admin -- purge 30');
      process.exit(1);
    }
    const result = await call('POST', '/purge', { olderThanDays: days });
    console.log(`Deleted ${result.removed} item(s), freeing ${formatBytes(result.bytes)}.`);
    break;
  }
  case 'rooms': {
    const { rooms } = await call('GET', '/rooms');
    table(rooms, [
      { title: 'ID', value: (r) => r.id },
      { title: 'Name', value: (r) => r.name },
      { title: 'PIN', value: (r) => (r.locked ? 'yes' : 'no') },
      { title: 'Created by', value: (r) => r.createdBy },
      { title: 'Items', value: (r) => r.items },
      { title: 'Size', value: (r) => formatBytes(r.bytes) },
    ]);
    break;
  }
  case 'delete-room': {
    if (!arg) {
      console.error('Give the room id, as shown by:  npm run admin -- rooms');
      process.exit(1);
    }
    await call('DELETE', `/rooms/${encodeURIComponent(arg)}`);
    console.log('Room deleted.');
    break;
  }
  case 'people': {
    const { people } = await call('GET', '/people');
    people.sort((a, b) => b.lastSeen - a.lastSeen);
    table(people, [
      { title: 'ID', value: (p) => p.id },
      { title: 'Name', value: (p) => p.name },
      { title: 'Device', value: (p) => p.kind },
      { title: 'Online', value: (p) => (p.online ? 'yes' : 'no') },
      { title: 'First visit', value: (p) => when(p.createdAt) },
      { title: 'Last seen', value: (p) => when(p.lastSeen) },
    ]);
    break;
  }
  case 'delete-person': {
    if (!arg) {
      console.error('Give the person id, as shown by:  npm run admin -- people');
      process.exit(1);
    }
    await call('DELETE', `/people/${encodeURIComponent(arg)}`);
    console.log('Person removed. If their browser opens LocalShare again, they start as a new person.');
    break;
  }
  default:
    console.error(`Unknown command "${command}".`);
    console.log(HELP);
    process.exit(1);
}
