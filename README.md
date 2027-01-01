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

## Your data

Nova stores its data in the current browser profile. The web and offline editions use separate storage. Use **Settings → Export backup** and **Restore backup** to transfer your workspace. Restoring replaces the current data. Backups contain personal notes, reminders, chat, and memories. Keep them private.

Desktop notifications need permission. Leave Nova open to receive reminders.

## Development

The source files in `dist/` run directly in the browser. No package installation is needed. Use Node.js 22 or newer from the repository root to run the tests and rebuild the offline edition after changes.

```sh
node --test tests/nova.test.mjs
node offline-build.mjs Nova-Offline.html
```

The optional language model adapter is tested using a mock. The test suite does not download a model.

## Credits

- [Inter font license](dist/assets/Inter-OFL.txt)
- [Lucide icon license](dist/assets/lucide-LICENSE.txt)
