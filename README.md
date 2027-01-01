# Nova

Nova is a personal planner that runs in the browser. It brings tasks, a calendar, notes, work updates, and a focus timer into one workspace. The local planner works without an API key.

## Start here

**Offline** — Download [Nova-Offline.html](Nova-Offline.html) using the download button on GitHub. Save the file in a permanent folder and open it in a desktop browser. Keep using the same file and browser profile to retain your data.

**Web app** — Serve the contents of `dist/` on any static host with JavaScript module support. To run a local server from the project root with Python 3, use

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open [localhost on port 8080](http://127.0.0.1:8080/). For installation and offline caching, use localhost or HTTPS.

In **Settings**, change your display name and choose **Remove samples** for a fresh workspace.

## Ask Nova

- “Remind me to call Sam tomorrow at 3 PM high priority.”
- “Move it to Monday at 4 PM.”
- “Remember that I start work at 10 AM.”
- “Plan my day.”
- “Give me a daily summary.”

The planner uses an on-device intent classifier, command parsing, and scheduling rules. You can enable a separate browser language model in **Settings → Local AI** for free-form questions. Availability depends on your browser and hardware. The model may require an initial download.

## Local SQLite database

Nova creates `Novadabase.db` in local browser storage and migrates the current workspace on first use. To keep a visible copy, open **Database → Connect folder** in a desktop browser with folder access, then select a dedicated private folder. Allow read and write access. Changes automatically save to the connected file. If prompted after a restart, choose **Reconnect**. Keep only one workspace connected to that folder at a time.

Opening an existing file requires confirmation. If another workspace changes it, saves to the folder pause. Back up your current work before opening another version. **Disconnect** preserves the file. **Download .db** and **Open .db** transfer snapshots manually. Browser storage can be cleared by the browser or user. The SQLite file includes chats and memories in plain text. Keep it private and outside the repository.

The SQLite engine uses [sql.js 1.17.0](https://github.com/sql-js/sql.js) with its [license](dist/vendor/sql.js-LICENSE.txt). It is bundled in both editions.

## Your data

Nova stores its data in the current browser profile. The web and offline editions use separate storage. Use **Settings → Export backup** and **Restore backup** to transfer your workspace. Restoring replaces the current data. Backups contain personal notes, reminders, chat, and memories. Keep them private.

Desktop notifications need permission. Leave Nova open to receive reminders.

## Development

The source files in `dist/` run directly in the browser. No package installation is needed. Use Node.js 22 or newer from the repository root to run the tests and rebuild the offline edition after changes.

```sh
node --test tests/*.mjs
node offline-build.mjs Nova-Offline.html
```

The optional language model adapter is tested using a mock. The test suite does not download a model.

## Credits

- [Inter font license](dist/assets/Inter-OFL.txt)
- [Lucide icon license](dist/assets/lucide-LICENSE.txt)

## Nova Desktop for Windows x64

Run Nova-Setup.exe for a per-user install with Desktop and Start menu shortcuts. For the portable edition, extract the entire ZIP and launch Nova.exe inside the Nova folder. Keep the runtime files with the executable. Both editions share your Windows profile's data. Neither requires Node or a database server on the target PC.

- Nova opens a native SQLite connection at `%LOCALAPPDATA%\Nova\data\Novadabase.db` on first launch. Choose **Database → Show folder** to see it. Data stays on this PC in plain text, including memories and chat. Use a private local folder.
- To migrate, choose **Database → Download .db** in the original browser profile, then **Database → Import .db** in Nova Desktop. Check the record counts and confirm. The desktop app imports a copy, leaving your web data alone. JSON backups also work under **Settings → Restore backup**. Re-enable reminders after importing.
- **Change folder** copies the current workspace to a new folder and remembers it for the next launch. Select a folder without an existing Novadabase.db. The old file stays in place. Avoid editing the active file from other programs.
- **Save a copy** creates a snapshot with a new name. The backups subfolder holds the latest 14 daily snapshots taken while Nova runs and separate pre-restore snapshots. Use **Import .db** to recover a snapshot. If the database fails to open, check the drive first or choose a fresh folder and import a backup. Keep separate backups on another drive too.
- Closing the window keeps Nova in the tray. Right-click the tray icon to enable **Start with Windows** or **Quit Nova**. Quit before updating or uninstalling. Uninstalling keeps the workspace. Reminders need a running app and Windows notifications enabled.
- The local planner works offline. The browser-specific optional language model may be unavailable in Electron.

### Build and check

On Linux with Node 24, curl, unzip, zip and NSIS 3 on PATH, run `npm ci`, `npm test`, then `npm run windows`. The script verifies the pinned Electron runtime and creates the unsigned installer and portable ZIP in build/. The build includes only the desktop runtime scripts, web assets and package metadata. No personal database is bundled.

The Windows smoke test uses an isolated test profile to create a task, verify tray behavior and reopen the same workspace. The desktop connection uses node:sqlite, transactions, schema checks and the web edition's table layout. The web and offline builds continue to use sql.js.

## Nova Voice 2.0

Quit the existing Nova tray app before running Nova-Voice-Setup.exe. The new installer uses the same per-user data folder. Consult desktop/NOTICES.md for personal-use voice credits. The Windows build needs a modern x64 CPU and the Microsoft Visual C++ runtime. The installer includes Microsoft's runtime setup.

- Click the microphone or press Ctrl + Shift + Space. To listen in the tray, enable **Settings → Voice & AI → Hey Nova**. Wait for the spoken cue before your request. A short follow-up window stays open after the response. Use Stop or the tray's microphone action for privacy. Anyone in range can give commands. Wake detection is not identity verification.
- Choose English, Hindi, Hinglish or Auto. Try “आज का प्लान बताओ”, “Kal shaam paanch baje client ko call karna yaad dilana”, “Notepad kholo”, “volume up”, “find file invoice” or “create folder Receipts”. Say “yes”, “हाँ” or “cancel” to review a reminder or new folder. Mixing languages, background noise and proper names can produce transcription errors.
- Files are located by name in the top level of Documents, Downloads, Desktop and Pictures. Nova highlights a match. New folders are restricted to Documents. PC commands use a fixed list. AI responses cannot execute commands. The mute command toggles mute.
- Speech, planning, memory and commands run offline. Download Qwen3 1.7B once from Voice & AI for additional offline answers. Model download needs internet and about 1.1 GB of storage. No separate AI server required. The CPU model is small and may make mistakes.
- Optional OpenAI chat sends free-form questions as text, with up to four preceding messages only if enabled. The key uses Electron safeStorage outside the database. API usage is billed separately. When the online request fails, Nova tries the local model. Chats and memories remain in the local SQLite file in plain text.
- Developers need Node 24, curl, tar, zip, unzip and NSIS. Run npm ci, npm test and npm run windows. The build downloads and verifies pinned Windows engines, speech packs and the Microsoft installer. If Microsoft changes its runtime package, verify the new release before updating the checksum. Do not commit runtime downloads, private workspaces or keys.
