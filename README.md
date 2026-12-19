# LocalShare

Share files with everyone on the same office network, with no login.

One computer runs LocalShare. Everyone else opens its address in a browser on a
laptop or phone. Nobody creates an account and nobody installs anything.

## What you can do with it

- **Office board**: drop a file and the whole office can see it.
- **Team rooms**: a separate space per team, with an optional PIN.
- **Send to a person**: private between two devices. If the other person is
  away, the file waits for them.
- **More than files**: text, links, pasted screenshots and whole folders.
- **Previews**: pictures, PDFs, video, audio and text open in the page.
- **Expiry**: the sender chooses 1 hour, 1 day, 7 days, or keep until deleted.
- **Size**: up to 2 GB per file.

---

## Set it up

Do these steps once, on the computer that will run LocalShare.

### Step 1. Install Node.js

Install [Node.js](https://nodejs.org) version 20 or newer. To check what you
have:

```sh
node --version
```

### Step 2. Get LocalShare

```sh
git clone https://github.com/iamGNU/localshare.git
cd localshare
npm install
```

### Step 3. Start it

```sh
npm start
```

The terminal shows the address to share and a QR code:

```
  LocalShare is running.

  Everyone on the same network can open:
    http://localshare.local:8080
    http://192.168.1.10:8080
```

Both addresses open the same page. The first is a name that stays the same. The
second is this computer's numeric address, which can change after a restart.

Leave this window open. Press Ctrl+C to stop LocalShare.

### Step 4. Open it on this computer

Open the address from Step 3 in a browser. You get a random name such as
"Blue Fox". Click the name to type your own.

### Step 5. Open it on a phone

Connect a phone to the same wifi and scan the QR code, or type the address.

If the page loads, the setup works. If it does not, go to
[If it does not work](#if-it-does-not-work).

### Step 6. Tell the office

Send everyone the address and ask them to bookmark it. In the page, the QR
button at the top left shows the address and code again.

---

## Checklist before you rely on it

- [ ] **Everyone bookmarks the name.** `http://localshare.local:8080` keeps
      working when this computer's numeric address changes. For devices that
      cannot open the name, reserve this computer's IP address in your router
      (often called "DHCP reservation") so the numeric address stays the same too.
- [ ] **The computer stays on.** LocalShare only works while it is running. See
      [Start automatically](#start-automatically).
- [ ] **There is enough disk space.** Shared files are stored in the `data/`
      folder on this computer.
- [ ] **Everyone knows the limits.** Read
      [What it does not protect against](#what-it-does-not-protect-against).

---

## How to share

1. Pick where to share, in the list on the left: the Office board, a team room,
   or a person.
2. Add what you want to share. Any of these works:
   - drag files or a folder onto the page
   - click **Files** or **Folder**
   - press Ctrl+V to paste a screenshot or copied text
   - type a note or a link
3. Choose how long to keep it, next to the Send button.
4. Click **Send**, or press Enter.

The other person sees it at once if the page is open. If not, it is waiting for
them the next time they open it.

### Make a team room

1. Click **+** next to "Team rooms".
2. Type a name.
3. To lock the room, type a PIN of at least 4 characters. Leave it empty for a
   room anyone can open.
4. Give the PIN to your team. Each person enters it once per device.

---

## If it does not work

| Problem | What to do |
| --- | --- |
| The page does not load on other devices | Check the firewall on the computer that runs LocalShare. Linux with ufw: `sudo ufw allow 8080/tcp`. Windows and macOS: click "Allow" when the system asks on first start. |
| Still does not load | Your wifi may block devices from reaching each other ("client isolation" or "AP isolation"). Turn that off in the router settings. |
| "Port 8080 is already in use" | Start on another port: `PORT=8081 npm start` |
| `localshare.local` does not open on one device | Some devices cannot look up `.local` names, mostly Android phones older than Android 12. Use the numeric address on that device. |
| The numeric address changed | The computer got a new IP address. Use the `localshare.local` name, or reserve the address in the router. |
| I show up twice in the People list | Each browser is a separate entry, so your phone and laptop are two. This is expected. |
| My name and rooms are gone | Cookies were cleared, or you used a private window. Type your name and the room PINs again. |
| No alert when a file arrives | Alerts only work while the LocalShare tab is open. Keep it as a pinned tab. |

---

## Good to know

**How people are recognised.** There are no accounts. The browser keeps a
cookie, so the same browser is the same person next time. A device that stays
away for 60 days is forgotten, together with its private conversations.

**Alerts.** When something arrives, the page shows a pop-up, counts unread items
in the tab title, and can play a sound. Change the sound in Settings (the
sliders button at the top left). Real desktop notifications need an `https://`
address, which a plain office address is not. If you put LocalShare behind an
HTTPS reverse proxy, Settings shows a button to turn them on.

**Where files are kept.** Everything is in the `data/` folder: uploaded files in
`data/files/` and everything else in `data/db.json`. Copy that folder to back
up or move LocalShare.

---

## Change the settings

1. Copy `config.example.json` to `config.json`.
2. Change what you need.
3. Restart LocalShare.

| Setting | Default | Meaning |
| --- | --- | --- |
| `port` | `8080` | Port to listen on. |
| `dataDir` | `data` | Where files and `db.json` are kept. |
| `maxFileSizeMB` | `2048` | Largest single file. |
| `minFreeDiskMB` | `1024` | Uploads are refused when free disk space would drop below this. |
| `maxFilesPerShare` | `1000` | Most files in one share. This matters for folders. |
| `appName` | `LocalShare` | Name shown in the page. |
| `localName` | `localshare` | The page answers to `http://<localName>.local`. Set it to `""` to turn this off. |

You can also set `PORT`, `HOST` and `DATA_DIR` when starting, for example
`PORT=9000 npm start`. These win over `config.json`.

### A shorter address

**The name.** LocalShare announces itself on the network as `localshare.local`,
the same way printers do. If two computers on one network run LocalShare, give
each a different `localName`.

**Without `:8080`.** Browsers hide the port only when it is 80, and Linux does
not let a normal user open port 80. To allow it:

1. Let Node.js use low ports (repeat this after updating Node.js):

   ```sh
   sudo setcap 'cap_net_bind_service=+ep' "$(readlink -f "$(which node)")"
   ```

2. Start on port 80, or set `"port": 80` in `config.json`:

   ```sh
   PORT=80 npm start
   ```

The address is then `http://localshare.local`.

---

## Manage it

There is no admin page. Run these in a second terminal on the same computer,
while LocalShare is running:

| Command | What it does |
| --- | --- |
| `npm run admin -- usage` | Show disk use and counts. |
| `npm run admin -- list` | List everything shared, largest first. |
| `npm run admin -- delete <item id>` | Delete one share. |
| `npm run admin -- purge 30` | Delete everything older than 30 days. |
| `npm run admin -- rooms` | List team rooms. |
| `npm run admin -- delete-room <id>` | Delete a room and everything in it. |
| `npm run admin -- people` | List everyone the server remembers. |
| `npm run admin -- delete-person <id>` | Forget a person and their private conversations. Use it for duplicate entries. |

Shares set to "Until deleted" never expire, so run `usage` now and then.

People can also clean up themselves: a sender can delete their own shares, and
whoever created a room can delete it.

---

## Start automatically

These examples are not tested on every system. Change the paths to match yours.

### Linux

1. Save this as `/etc/systemd/system/localshare.service`:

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

2. Turn it on:

   ```sh
   sudo systemctl enable --now localshare
   ```

### Windows

1. Open Task Scheduler and create a task.
2. Set the trigger to "At startup".
3. Set the program to `node` and the argument to `server\index.js`.
4. Set "Start in" to the LocalShare folder.

### macOS

Add a login item that runs `npm start` in the LocalShare folder, or use a
process manager such as `pm2`.

---

## What it does not protect against

LocalShare is made for a network where the people on it are trusted.

- **Traffic is not encrypted.** It is plain HTTP, so someone on the same network
  with the right tools could read it. Do not use it for confidential documents.
- **The Office board is open.** Anyone on the network can see it, and any room
  without a PIN.
- **A PIN is not encryption.** It keeps a room out of sight in LocalShare only.
- **Names are not checked.** Anyone can pick any display name.

One thing it does guard against: uploaded files can never run as part of the
LocalShare page. Web pages and scripts are shown as plain text or downloaded,
never executed.

---

## For developers

Run the tests:

```sh
npm test
```

This starts a private copy of the server on a spare port with a temporary data
folder. It checks sharing, privacy between people, PIN rooms, expiry, uploads
that are cut off, and restarts.

Where things are:

| Path | What it holds |
| --- | --- |
| `server/index.js` | Starts the server and prints the address. |
| `server/app.js` | Every route, upload and download logic, clean-up. |
| `server/store.js` | State in memory, saved to `data/db.json`. |
| `server/hub.js` | Live updates over WebSocket. |
| `server/channels.js` | Who may see which feed. |
| `server/files.js` | File names, types and previews. |
| `server/localname.js` | Announces the `localshare.local` name on the network. |
| `server/cli.js` | The admin tool. |
| `public/` | The page: plain HTML, CSS and JavaScript, no build step. |
| `test/` | Server tests. |

The page has no build step. Edit a file in `public/` and reload the browser.
