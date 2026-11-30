// One live round: a TimerController, its voice connection, and the timer message.
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { VoiceConnectionStatus, entersState } from '@discordjs/voice';
import { Phase, formatClock } from './clock.js';
import { TimerController } from './controller.js';
import { VoiceBell } from './bell.js';

export const EXTENDS = [[15, '+15s'], [30, '+30s'], [45, '+45s'], [60, '+1m'], [120, '+2m']];
const TICK_MS = 200;
const REFRESH_MS = 5_000;

const label = (c, isActive, now) => {
  switch (c.phase) {
    case Phase.READY: return isActive ? 'ready' : 'waiting';
    case Phase.RUNNING: return `speaking · ${formatClock(c.remainingMs(now))}`;
    case Phase.PAUSED: return `paused · ${formatClock(c.remainingMs(now))}`;
    case Phase.OVERTIME: return `time up · ${formatClock(c.remainingMs(now))}`;
    default: return 'done';
  }
};

/**
 * Discord renders `<t:…:R>` as a relative time that each viewer's app updates live with no message edits:
 * "time up in 42 seconds", then "time up 12 seconds ago" in overtime. Hidden while paused or not started.
 */
export function liveDeadline(c, now) {
  if (c.phase !== Phase.RUNNING && c.phase !== Phase.OVERTIME) return '';
  return ` · time up <t:${Math.round((now + c.remainingMs(now)) / 1000)}:R>`; // stable: now + remaining is a fixed moment while running
}

export class Round {
  constructor({ template, starterId, connection }) {
    this.template = template;
    this.starterId = starterId;
    this.connection = connection;
    this.bell = new VoiceBell();
    this.ctl = new TimerController(template, this.bell);
    this.message = null;
    this.ended = false;
    connection.subscribe(this.bell.player);
    // Standard discord.js reconnect check: give a dropped connection 5 s to recover, else give up on audio.
    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch {
        if (connection.state.status !== VoiceConnectionStatus.Destroyed) connection.destroy();
      }
    });
  }

  /** Starts ticking and refreshing `message` (the posted timer message). */
  run(message) {
    this.message = message;
    let sig = this.#signature();
    let lastEdit = Date.now();
    this.timer = setInterval(() => {
      this.ctl.tick();
      const next = this.#signature();
      if (next !== sig || Date.now() - lastEdit >= REFRESH_MS) {
        sig = next;
        lastEdit = Date.now();
        this.refresh();
      }
    }, TICK_MS);
  }

  #signature() { return this.ctl.clocks.map((c) => `${c.phase}${c.nextAlert}`).join(); }

  /** Edits the timer message; skips while an edit is in flight (the next tick catches up). */
  refresh() {
    if (!this.message || this.editing) return;
    this.editing = true;
    this.message.edit(this.view())
      .catch((e) => console.error('Timer message edit failed:', e.message))
      .finally(() => { this.editing = false; });
  }

  view() {
    const now = Date.now();
    const i = this.ctl.activeIndex;
    const c = this.ctl.active;
    const lines = this.ctl.clocks.map((k, j) => `${j === i ? '▶' : '　'} Speaker ${j + 1} — ${label(k, j === i, now)}`);
    const head = this.ended
      ? 'Round ended'
      : c ? `Speaker ${i + 1}: **${formatClock(c.remainingMs(now))}**${liveDeadline(c, now)}` : 'All speakers done';
    const embed = new EmbedBuilder()
      .setTitle(`⏱ ${this.template.name}`)
      .setDescription(`${head}\n\n${lines.join('\n')}`)
      .setFooter({ text: `${formatClock(this.template.durationMs)} per speaker` });
    if (this.ended) return { embeds: [embed], components: [] };

    const p = c?.phase;
    const btn = (id, text, style, disabled) =>
      new ButtonBuilder().setCustomId(`pt:${id}`).setLabel(text).setStyle(style).setDisabled(Boolean(disabled));
    const canExtend = [Phase.RUNNING, Phase.PAUSED, Phase.OVERTIME].includes(p);
    return {
      embeds: [embed],
      components: [
        new ActionRowBuilder().addComponents(
          btn('start', 'Start', ButtonStyle.Success, p !== Phase.READY),
          btn('pause', p === Phase.PAUSED ? 'Resume' : 'Pause', ButtonStyle.Primary, p !== Phase.RUNNING && p !== Phase.PAUSED),
          btn('end', 'End turn', ButtonStyle.Secondary, !c),
          btn('bell', 'Stop bell', ButtonStyle.Danger, p !== Phase.OVERTIME),
        ),
        new ActionRowBuilder().addComponents(
          EXTENDS.map(([s, text]) => btn(`ext:${s}`, text, ButtonStyle.Secondary, !canExtend)),
        ),
        new ActionRowBuilder().addComponents(
          btn('custom', 'Extend…', ButtonStyle.Secondary, !canExtend),
          btn('stop', 'End round', ButtonStyle.Danger, false),
        ),
      ],
    };
  }

  end() {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer);
    this.ctl.close();
    this.bell.player.stop(true);
    if (this.connection.state.status !== VoiceConnectionStatus.Destroyed) this.connection.destroy();
  }
}
