# Decisions

Why Prep Time Bot is built the way it is. Newest sections last. Dates are when the decision was made.

## Scope (2026-11-29)

- **Separate repo from the Android app.** The bot mirrors the app [Prep Time](https://github.com/mahtamun-hoque-fahim/prep-time) one to one, but shares no build or code with it.
- **Same features as the app:** templates (name, 1–20 speakers, one speech length, bell moments as elapsed time), Start, pause/resume, end turn, extend (+15s, +30s, +45s, +1m, +2m or custom), a looping time-up bell, and overtime shown as `+00:00:12`.
- **Phone-only features dropped:** themes, raising the phone volume, the notification pill. They have no meaning in Discord.
- **Buttons on one timer message instead of typed commands** for everything during a round. Faster to tap mid-debate, and one message keeps the channel clean.

## Timer logic (2026-11-29)

- **Direct port of the app's `SpeakerClock`, `Template.validate()` and `TimerController`**, with their unit tests. Same rules everywhere:
  - Only the first speaker not yet done can be controlled; the next speaker waits for Start.
  - Pause/Resume is off during overtime.
  - Extending in overtime restarts the count from the moment of the tap (overtime already used is not deducted).
  - A late tick that crosses several bell moments rings once, and time up wins over a bell.
  - Validation messages are word for word the app's.
- **Clock math takes the current time on every call** (no counting ticks), so the countdown cannot drift.
- **Template names are unique per server (case-insensitive)**, because commands refer to templates by name. The app does not need this; the bot does.

## Discord behaviour (2026-11-29)

- **Timer message refresh:** every 5 seconds, plus right away on any state change (button, bell, time up). Discord rate limits make faster live edits unreliable.
- **Live countdown with a Discord timestamp (2026-11-30).** The timer shows `time up <t:…:R>`, which every viewer's Discord app counts down live on its own: no edits, no rate limit. It shows whole minutes until under a minute, then seconds, and in overtime reads "12 seconds ago". Hidden while paused or before Start; pause, extend and end update it at once. Chosen over 1–2 s message edits, which can lag or bunch up under Discord's edit limits. A shared on-screen timer was ruled out: bots cannot stream video, and a Discord Activity is a separate app needing Discord's approval.
- **Edits go through the message, not the interaction token**, because interaction tokens expire after 15 minutes and rounds can run longer.
- **Who can press buttons:** the round starter, members with Manage Server, or a role named `Timekeeper` (any capitalization). Others get a private refusal. Template commands are open to everyone (not asked to lock them).
- **One round per server.** The server is reserved before joining voice, so two quick `/round start`s cannot both win.
- **End round and template delete ask for confirmation.** The End round confirm carries the timer message's id, so an old confirm cannot end a newer round.
- **Custom extend accepts 1–3600 seconds.**
- **"Stop bell" in overtime ends the turn**, as in the app.
- **No privileged intents.** Only `Guilds` and `GuildVoiceStates` are needed.
- **Invite permissions:** View Channels, Send Messages, Embed Links, Connect, Speak. Embed Links was added after setup: the timer is an embed, and edits without it can drop the embed.
- **A running round lives in memory.** A restart ends it; templates survive in `data/templates.json`, written atomically (temp file, then rename) so a crash cannot corrupt it.

## Tooling (2026-11-29, 2026-11-30)

- **Node ESM, `discord.js` 14, `@discordjs/voice` 0.19** (includes `@snazzah/davey` for Discord's DAVE voice encryption), **`opusscript`** for Opus (pure JS, installs anywhere; `@discordjs/opus` is optional and faster).
- **No ffmpeg.** All audio is 48 kHz stereo s16le PCM played with `StreamType.Raw`. Sound files are decoded once with headless Chrome's audio decoder (`scripts/decode-sound.js`), because this PC has no ffmpeg and Chrome is already installed.
- **Config from `.env` or `.env.local`** via Node's `--env-file-if-exists`, no dotenv dependency. Both files are git-ignored.
- **Tests with `node --test`**, no test framework.

## Sounds (2026-11-30)

Goal: the bot should sound like the phone app, but sharp and loud enough to cut through a debate.

### How the app's sounds were identified

- Read the app's `Bell.kt`: the middle bell is `ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD`; the time-up loop is the phone's default alarm (`RingtoneManager.TYPE_ALARM`, looping).
- Looked up the tone in Android's source (`ToneGenerator.cpp`): 1319 Hz, 125 ms on, 125 ms off, played 3 times.
- Confirmed on the phone (Xiaomi, Android 16) with a short timer test, watching only audio logs: each middle bell ran about 0.77 s on the app's tone generator, and time up started a `MediaPlayer` on the alarm stream.
- The phone's alarm setting points to `/product/media/audio/alarms/AlarmClock.ogg` (Vorbis, mono, 3.147 s). It is a recording of a mechanical alarm-clock bell: a clapper striking about every 23 ms, ringing at about 2179, 2791, 4146, 5470 and 9627 Hz.

### Middle bell (ding)

1. First version: a pure 1319 Hz tone with the exact Android timing. Correct pitch, but it sounded thinner than the phone.
2. Measured the user's room recording of the app: the phone speaker adds overtones at 2×, 3×, 4× and 5× of 1319 Hz (about −26, −20, −41, −38 dB).
3. Try 1 added those overtones (rated about 80%: "more brighter").
4. **Try 2, chosen (about 95%):** overtones raised about 10 dB and two more added: 2× −16, 3× −11, 4× −22, 5× −20, 6× −28, 7× −30 dB.
5. Peak set to −1 dBFS, the same as the alarm. A 3 ms fade at each beep edge prevents clicks.

### Time-up alarm

1. **Playing `AlarmClock.ogg` as it is:** worked, but sounded like a low-quality recording in Discord. The file itself is mono 22 kHz with nothing above 11 kHz; a phone speaker hides that, headphones do not.
2. **A recording of the phone would not help:** it adds room noise and the speaker's sound on top of the same file. Used the user's recordings only to measure how the phone speaker colours the sound.
3. **Try 1, made-up bell from the measured rings:** about 60%.
4. **Try 2, more made-up rattle and longer rings:** about 40%. Lesson: guessing the rattle loses what makes it sound like this alarm.
5. **Try 3, traced:** followed each ring's loudness and pitch wobble in the original every few milliseconds and re-created it with clean tones. Keeps the original's rattle and timing, drops the noise between rings. About 70%.
6. **Try 4, phone speaker shaping, measured from two more recordings:** boosted 2179 and 2791 Hz (+14 and +20 dB), added light lopsided distortion for the 0.6–1.6 kHz body a speaker adds, softened above 9 kHz. Measured within about 5 dB of the recording in most bands, but it sounded quiet and dull.
7. **Try 5, chosen:** the user wanted "that sharpness … oh I need to stop, it's time", and high volume.
   - 9627 Hz back to full strength (+3 dB), the 10.5 kHz high cut removed.
   - 4146 Hz +10 dB and a broad +6 dB lift at 3.5 kHz, the ear's most sensitive band.
   - 8.2 kHz cut by 15 dB, where distortion tones (such as 2791 + 5470 = 8261 Hz) pile up harshly.
   - Soft limiter: average level about −4.9 dBFS (the original is −15.3), peaks at −1 dBFS, no clipping.
   - The loop is seamless: filters are warmed on the loop's end, and the seam jump is far below a normal sample step.

Every step is in `scripts/rebuild-alarm.js`. It regenerates `sounds/timeup.pcm` from the phone file; the result matches the approved try 5 to within 1 step out of 32767.

### What is committed and what is not

- **Committed:** the ding generator (`src/bell.js`), `scripts/decode-sound.js` and `scripts/rebuild-alarm.js`. All are our own code.
- **Not committed (`sounds/` is git-ignored):** `AlarmClock.ogg` and everything made from it. It is a Xiaomi system sound, probably not free to publish, and the repo is public. Copy `sounds/` to the host by hand.
- **Fallback:** with no `sounds/timeup.pcm` the bot loops a built-in synthesized bell, so it always works.

## Working rules (2026-11-30)

- **On the user's phone, launch apps with `adb shell am start`, never `adb shell monkey`:** monkey turned off the phone's rotation lock. Do not change phone settings during tests.
- **No co-author or attribution lines in commits.**
