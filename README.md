# LocalShare

File sharing for an office where everyone is on the same network. One machine
runs LocalShare; everyone else opens its address in a browser. Nobody logs in
and nobody installs anything.

- **Office board**: a shared feed everyone can see.
- **Team rooms**: separate feeds, optionally locked with a PIN.
- **Send to a person**: private between two devices. The file waits on the
  server if the other person is away.
- Files up to 2 GB, folders (downloaded as a zip), text and links, pasted
  screenshots, previews for pictures, PDFs, video, audio and text.
- Each share expires after 1 hour, 1 day, 7 days, or never. The sender picks.

## Start it

You need [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install
npm start
```

The terminal prints the address to share, for example `http://192.168.1.10:8080`,
and a QR code for phones. Press Ctrl+C to stop.

Everything LocalShare stores is in the `data/` folder: uploaded files in
`data/files/` and everything else in `data/db.json`. Back up or move that
folder to keep the shared files.

## Before you tell the office

1. **Open the address from a phone** on the office wifi. If the page does not
   load, check the two points below.
2. **Firewall**: the machine must accept connections on the port.
   - Linux with ufw: `sudo ufw allow 8080/tcp`
   - Windows: allow Node.js when Windows asks on first start.
   - macOS: allow incoming connections when macOS asks.
3. **Wifi isolation**: some routers stop wifi devices from reaching each other
   ("client isolation" or "AP isolation"). It must be off for LocalShare to work.
4. **Keep the address stable**: reserve the machine's IP address in the router
   (often called "DHCP reservation"). Otherwise the address can change after a
   restart, and so does everyone's bookmark.

## How people are recognised

A device gets a random name such as "Blue Fox" on its first visit and can change
it by clicking the name. The browser keeps a cookie, so the same browser is the
same person next time. Two things follow from that:

- A phone and a laptop are two separate entries, even for the same person.
- Clearing the browser's cookies, or using a private window, makes a new entry.
  Rooms unlocked earlier need their PIN again.

A device that stays away for 60 days is forgotten, together with its private
conversations.

## Alerts

When something arrives, the page shows a pop-up, counts unread items in the tab
title, and can play a sound (Settings, top left). This only works while the page
is open in a tab. Real desktop notifications need an `https://` address, which a
plain office address is not. If you put LocalShare behind an HTTPS reverse
proxy, Settings offers a button to turn them on.

## Settings

Copy `config.example.json` to `config.json` and change what you need:

| Setting            | Default      | Meaning                                                     |
| ------------------ | ------------ | ----------------------------------------------------------- |
| `port`             | `8080`       | Port to listen on.                                          |
| `dataDir`          | `data`       | Where files and `db.json` are kept.                         |
| `maxFileSizeMB`    | `2048`       | Largest single file.                                        |
| `minFreeDiskMB`    | `1024`       | Uploads are refused when free disk space would drop below this. |
| `maxFilesPerShare` | `1000`       | Most files in one share (matters for folders).              |
| `appName`          | `LocalShare` | Name shown in the page.                                     |

The environment variables `PORT`, `HOST` and `DATA_DIR` override the file, for
example `PORT=9000 npm start`.

## Admin tool

There is no admin page. Whoever runs the server manages it from a terminal on
that machine, while the server is running:

```sh
npm run admin -- usage              # disk use and counts
npm run admin -- list               # everything shared, largest first
npm run admin -- delete <item id>   # delete one share
npm run admin -- purge 30           # delete everything older than 30 days
npm run admin -- rooms              # list team rooms
npm run admin -- delete-room <id>   # delete a room and its contents
```

Shares set to "Until deleted" never expire, so check `usage` now and then.
Senders can delete their own shares, and a room's creator can delete the room.

## Start automatically

These are not tested on every system; adjust the paths.

**Linux (systemd).** Save as `/etc/systemd/system/localshare.service`, then run
`sudo systemctl enable --now localshare`:

```ini
[Unit]
Description=LocalShare
After=network-online.target
Wants=network-online.target

[Service]
User=YOUR_USER
WorkingDirectory=/path/to/localshare
ExecStart=/usr/bin/node server/index.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

**Windows.** In Task Scheduler, create a task that runs "At startup", with the
program `node`, the argument `server\index.js`, and "Start in" set to the
LocalShare folder.

**macOS.** Add a login item that runs `npm start` in the LocalShare folder, or
use a process manager such as `pm2`.

## What it does not protect against

LocalShare is built for a network where the people on it are trusted.

- Traffic is plain HTTP, so someone on the same network with the right tools
  could read it. Do not use it for confidential documents.
- Anyone on the network can open the Office board and any room without a PIN.
- A room PIN keeps a room out of sight in LocalShare. It is not encryption.
- Anyone can pick any display name.

Uploaded files can never run as part of the LocalShare page: web pages and
scripts are shown as plain text or downloaded, never executed.

## Tests

```sh
npm test
```

This starts a private copy of the server on a spare port with a temporary data
folder and checks sharing, privacy between people, PIN rooms, expiry, uploads
that are cut off, and restarts.

## Layout

```
server/index.js     starts the server and prints the address
server/app.js       every route, the upload and download logic, clean-up
server/store.js     state in memory, saved to data/db.json
server/hub.js       live updates over WebSocket
server/channels.js  who may see which feed
server/files.js     file names, types and previews
server/cli.js       the admin tool
public/             the page: plain HTML, CSS and JavaScript, no build step
test/               server tests
```
