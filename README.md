# Prep Time Bot

![Prep Time — debate timekeeper](assets/banner.png)

![License](https://img.shields.io/github/license/mahtamun-hoque-fahim/prep-time-bot?style=flat-square&color=0052FF)
![Stars](https://img.shields.io/github/stars/mahtamun-hoque-fahim/prep-time-bot?style=flat-square)

A Discord timekeeper for virtual debates. It is the Discord version of the Prep Time Android app: templates with a number of speakers that share one speech length and bell moments, a live countdown, pause, extend, and a looping time-up bell, played in your voice channel.

## What it does

- `/template create name speakers length [bells]`: save a template for this server. Times are `90`, `7:00` or `1:30:00`. Bells are elapsed moments, for example `1:00, 6:00`.
- `/template edit name [rename] [speakers] [length] [bells]`: change a template. Use `bells:none` to clear the bells.
- `/template delete name`: delete a template (asks you to confirm).
- `/template list`: show this server's templates.
- `/round start template`: the bot joins your voice channel and posts a timer message.

The timer message shows the active speaker's countdown and every speaker's state: waiting, ready, speaking, paused, time up (with overtime like `+00:00:12`) or done. It refreshes every 5 seconds and right after every button press. Next to the countdown, a Discord live timestamp ("time up in 42 seconds", then "time up 12 seconds ago" in overtime) ticks every second in each viewer's app without any message edits. It counts in whole minutes until the last minute.

Buttons on the timer message:

| Button | What it does |
| --- | --- |
| Start | Starts the current speaker. The next speaker waits for Start. |
| Pause / Resume | Pauses or resumes. Off during overtime. |
| End turn | Ends the current speaker's turn and moves to the next. |
| Stop bell | In overtime, stops the bell and ends the turn. |
| +15s, +30s, +45s, +1m, +2m | Adds time. In overtime, the extension starts from the moment you tap. |
| Extend… | Adds a custom number of seconds (1 to 3600). |
| End round | Asks you to confirm, then stops the timer and leaves voice. |

Sound: one ding at each bell moment, and a repeating bell at time up until you stop it, end the turn, extend, or end the round.

The ding is the phone app's alert tone (1319 Hz, three short beeps) with the overtones a phone speaker adds. For the time-up sound, the bot loops `sounds/timeup.pcm` if it exists, otherwise a built-in bell.

To make the phone's alarm sound, copy `AlarmClock.ogg` from the phone (`adb pull /product/media/audio/alarms/AlarmClock.ogg sounds/`), then decode it with Chrome (no ffmpeg needed) and rebuild it sharp and loud:

```powershell
node scripts/decode-sound.js sounds/AlarmClock.ogg sounds/alarm-original.pcm
```

```powershell
node scripts/rebuild-alarm.js sounds/alarm-original.pcm sounds/timeup.pcm
```

To loop any other sound as it is, decode it straight to `sounds/timeup.pcm` and skip the rebuild.

`sounds/` is not committed, since phone alarm sounds are usually not free to share. Copy it to your host along with the code. [DECISIONS.md](DECISIONS.md) explains how both sounds were made.

Who can press the buttons: the person who started the round, members with **Manage Server**, and members with a role named **Timekeeper**. Anyone else gets a private refusal. Template commands are open to everyone in the server.

One round runs per server at a time.

## Setup

You need Node.js 22.9 or newer (developed on Node 26).

1. Create an application at the [Discord Developer Portal](https://discord.com/developers/applications).
2. On the **Bot** page, select **Reset Token** and copy the token. No privileged intents are needed.
3. Copy the **Application ID** from **General Information**.
4. Invite the bot. On **OAuth2 → URL Generator**, tick the scopes `bot` and `applications.commands`, then the bot permissions **View Channels**, **Send Messages**, **Embed Links**, **Connect** and **Speak**. Open the generated URL and pick your server.
5. In this folder:

   ```powershell
   npm install
   ```

   ```powershell
   Copy-Item .env.example .env
   ```

   Fill in `DISCORD_TOKEN` and `CLIENT_ID` (`.env.local` works too). For testing, also set `GUILD_ID` (your server's ID) so commands appear at once. Without `GUILD_ID` the commands are global and can take up to an hour to appear.
6. Register the slash commands (run again whenever commands change):

   ```powershell
   npm run deploy
   ```

## Running

```powershell
npm start
```

The bot prints `Logged in as ...` when it is ready. Templates are saved in `data/templates.json` (set `DATA_FILE` to change it).

Tests:

```powershell
npm test
```

## Hosting notes

- The bot must run all the time to keep rounds going. A round lives in memory: if the process restarts, running rounds end (templates are kept).
- Any always-on host with Node 22.9+ works: a small VPS, a Raspberry Pi, or a container platform with a persistent disk for `data/`.
- Voice needs outbound UDP. Some free hosts block it; the timer message still works there but you hear no bells.
- No ffmpeg is needed. Bells are generated in code and encoded with `opusscript`. If you can install native modules, `npm install @discordjs/opus` gives faster encoding.
- Voice uses Discord's end-to-end encryption (DAVE) through `@snazzah/davey`, installed with `@discordjs/voice`.
- Use a process manager (for example `pm2` or a systemd service) to restart the bot if it crashes.

## Legal

[Terms of Service](TERMS.md) · [Privacy Policy](PRIVACY.md)
