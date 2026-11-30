# Privacy Policy

Last updated: 30 November 2026

This policy covers the Prep Time Discord bot ("the bot") run by Mahtamun Hoque Fahim. It explains what the bot stores, why, and how to get it deleted.

## What the bot stores

When someone saves a template with `/template create` or `/template edit`, the bot stores:

- the server (guild) ID
- the template's name, number of speakers, speech length and bell times

That is all it saves to disk. It does not store user IDs, usernames, messages or audio.

## What the bot uses only while a round runs

During a round, the bot keeps these in memory:

- the user ID of the person who started the round, to decide who can press the buttons
- the channel IDs and the timer message it posts
- the timer state (who is speaking, time left, overtime)

This is gone when the round ends or the bot restarts.

When someone presses a button, the bot checks their roles and permissions (Manage Server, a role named Timekeeper) for that one press. It does not save them.

## What the bot does not do

- It does not read messages. It does not have the Message Content intent.
- It does not listen to or record voice. It only plays bell sounds into the voice channel.
- It does not use analytics, tracking or ads.
- It does not sell or share data with anyone.

## Where data is kept and for how long

Templates are kept in a file on the server that hosts the bot. They stay until someone deletes them with `/template delete`. Removing the bot from a server does not delete that server's templates on its own; ask for that as described below.

Error logs on the host can contain error messages from Discord. They are not used for anything except fixing bugs.

## Deleting your data

- Delete one template: `/template delete name`.
- Delete all of a server's templates: open an issue at https://github.com/mahtamun-hoque-fahim/prep-time-bot/issues with the server ID. They are deleted within 30 days.

## Discord

The bot runs on Discord, so Discord's own [Privacy Policy](https://discord.com/privacy) also applies to everything you do there.

## Self-hosted copies

The bot's code is open source. Anyone can run their own copy. This policy covers only the copy run by Mahtamun Hoque Fahim. Whoever runs another copy is responsible for its data.

## Children

Discord requires users to be at least 13 (or older where local law says so). The bot is meant for the same users.

## Changes

If this policy changes, the new version is posted here with a new date.

## Contact

Questions: https://github.com/mahtamun-hoque-fahim/prep-time-bot/issues
