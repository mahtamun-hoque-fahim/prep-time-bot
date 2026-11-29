import { randomUUID } from 'node:crypto';
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, Client, Events, GatewayIntentBits, MessageFlags,
  ModalBuilder, PermissionFlagsBits, TextInputBuilder, TextInputStyle,
} from 'discord.js';
import { VoiceConnectionStatus, entersState, joinVoiceChannel } from '@discordjs/voice';
import { formatClock } from './clock.js';
import { parseTime, parseTimes, validate } from './template.js';
import { TemplateStore } from './store.js';
import { Round } from './round.js';

const store = new TemplateStore(process.env.DATA_FILE || 'data/templates.json');
const rounds = new Map(); // guildId -> Round, or 'starting' while joining voice
const TIMEKEEPER_ROLE = 'timekeeper';

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });

const ephemeral = (content, extra = {}) => ({ content, flags: MessageFlags.Ephemeral, ...extra });

const describe = (t) => {
  const bells = t.alertsMs.length ? [...t.alertsMs].sort((a, b) => a - b).map(formatClock).join(', ') : 'none';
  return `**${t.name}** — ${t.speakers} speaker${t.speakers === 1 ? '' : 's'} × ${formatClock(t.durationMs)}, bells at ${bells}`;
};

function canControl(interaction, round) {
  if (interaction.user.id === round.starterId) return true;
  if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return true;
  const roles = interaction.member?.roles;
  const ids = roles?.cache ? [...roles.cache.keys()] : (roles ?? []);
  return ids.some((id) => interaction.guild?.roles.cache.get(id)?.name.toLowerCase() === TIMEKEEPER_ROLE);
}

const confirmRow = (yesId, noId, yes = 'Confirm') => new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(yesId).setLabel(yes).setStyle(ButtonStyle.Danger),
  new ButtonBuilder().setCustomId(noId).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
);

/** Reads length/bells options into ms; returns an error message or the parsed fields. */
function readTimes(interaction, fallback) {
  const length = interaction.options.getString('length');
  const bells = interaction.options.getString('bells');
  const durationMs = length == null ? fallback.durationMs : parseTime(length);
  const alertsMs = bells == null ? fallback.alertsMs : bells.trim().toLowerCase() === 'none' ? [] : parseTimes(bells);
  if (Number.isNaN(durationMs) || alertsMs.some(Number.isNaN)) return { error: 'Enter times like 7:00 or 90' };
  return { durationMs, alertsMs };
}

async function onTemplate(interaction) {
  const g = interaction.guildId;
  const sub = interaction.options.getSubcommand();
  if (sub === 'list') {
    const list = store.list(g);
    return interaction.reply(ephemeral(list.length ? list.map(describe).join('\n') : 'No templates yet. Use `/template create`.'));
  }
  const name = interaction.options.getString('name').trim();
  const existing = store.find(g, name);
  if (sub === 'delete') {
    if (!existing) return interaction.reply(ephemeral(`No template named "${name}".`));
    return interaction.reply(ephemeral(`Delete ${describe(existing)}?`, { components: [confirmRow(`pt:tdel:${existing.id}`, 'pt:tcancel', 'Delete')] }));
  }
  if (sub === 'create' && existing) return interaction.reply(ephemeral(`A template named "${existing.name}" already exists.`));
  if (sub === 'edit' && !existing) return interaction.reply(ephemeral(`No template named "${name}".`));

  const base = existing ?? { id: randomUUID(), name, durationMs: 0, alertsMs: [] };
  const times = readTimes(interaction, base);
  if (times.error) return interaction.reply(ephemeral(times.error));
  const t = {
    id: base.id,
    name: (interaction.options.getString('rename') ?? base.name).trim(),
    speakers: interaction.options.getInteger('speakers') ?? base.speakers,
    durationMs: times.durationMs,
    alertsMs: times.alertsMs,
  };
  const error = validate(t);
  if (error) return interaction.reply(ephemeral(error));
  const clash = store.find(g, t.name);
  if (clash && clash.id !== t.id) return interaction.reply(ephemeral(`A template named "${clash.name}" already exists.`));
  store.save(g, t);
  return interaction.reply(ephemeral(`${sub === 'create' ? 'Created' : 'Saved'} ${describe(t)}`));
}

async function onRoundStart(interaction) {
  const g = interaction.guildId;
  if (rounds.has(g)) return interaction.reply(ephemeral('A round is already running in this server.'));
  const name = interaction.options.getString('template');
  const template = store.find(g, name);
  if (!template) return interaction.reply(ephemeral(`No template named "${name}". See \`/template list\`.`));
  const channel = interaction.member?.voice?.channel;
  if (!channel) return interaction.reply(ephemeral('Join a voice channel first.'));
  if (!channel.joinable || !channel.speakable) return interaction.reply(ephemeral(`I need Connect and Speak in ${channel}.`));

  rounds.set(g, 'starting'); // reserve the guild before any await
  let connection, round;
  try {
    await interaction.deferReply();
    connection = joinVoiceChannel({ channelId: channel.id, guildId: g, adapterCreator: interaction.guild.voiceAdapterCreator, selfDeaf: true });
    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
    } catch {
      connection.destroy();
      rounds.delete(g);
      return interaction.editReply(`Could not join ${channel}. Try again.`);
    }
    round = new Round({ template, starterId: interaction.user.id, connection });
    rounds.set(g, round);
    round.run(await interaction.editReply(round.view()));
  } catch (e) {
    if (round) round.end();
    else if (connection && connection.state.status !== VoiceConnectionStatus.Destroyed) connection.destroy();
    rounds.delete(g);
    throw e;
  }
}

async function endRound(g) {
  const round = rounds.get(g);
  if (!(round instanceof Round)) return;
  rounds.delete(g);
  round.end();
  await round.message?.edit(round.view()).catch(() => {});
}

async function onButton(interaction) {
  const [, action, arg] = interaction.customId.split(':');
  const g = interaction.guildId;

  if (action === 'tdel') {
    const t = store.list(g).find((x) => x.id === arg);
    if (t) store.delete(g, arg);
    return interaction.update({ content: t ? `Deleted **${t.name}**.` : 'Already deleted.', components: [] });
  }
  if (action === 'tcancel' || action === 'stopno') return interaction.update({ content: 'Cancelled.', components: [] });

  const round = rounds.get(g);
  const isRound = round instanceof Round;
  // Confirm/cancel live on an ephemeral message, every other button on the timer message.
  // stopyes carries the timer message id so a stale confirm cannot end a newer round.
  const target = action === 'stopyes' ? arg : interaction.message.id;
  if (!isRound || target !== round.message?.id) {
    return action === 'stopyes'
      ? interaction.update({ content: 'That round has already ended.', components: [] })
      : interaction.reply(ephemeral('This round has ended.'));
  }
  if (!canControl(interaction, round)) {
    return interaction.reply(ephemeral('Only the round starter, Manage Server members, or the Timekeeper role can run the timer.'));
  }

  const ctl = round.ctl;
  switch (action) {
    case 'start': ctl.start(); break;
    case 'pause': ctl.togglePause(); break;
    case 'end': case 'bell': ctl.endTurn(); break; // Stop bell only shows in overtime, where it ends the turn
    case 'ext': ctl.extend(Number(arg) * 1000); break;
    case 'custom':
      return interaction.showModal(new ModalBuilder().setCustomId('pt:extmodal').setTitle('Extend speech').addComponents(
        new ActionRowBuilder().addComponents(new TextInputBuilder()
          .setCustomId('seconds').setLabel('Seconds to add').setStyle(TextInputStyle.Short)
          .setPlaceholder('20').setRequired(true).setMaxLength(4)),
      ));
    case 'stop':
      return interaction.reply(ephemeral('End the round? The bot will leave voice.', { components: [confirmRow(`pt:stopyes:${round.message.id}`, 'pt:stopno', 'End round')] }));
    case 'stopyes':
      await endRound(g);
      return interaction.update({ content: 'Round ended.', components: [] });
    default: return interaction.reply(ephemeral('Unknown button.'));
  }
  return interaction.update(round.view());
}

async function onModal(interaction) {
  const round = rounds.get(interaction.guildId);
  if (!(round instanceof Round) || interaction.message?.id !== round.message?.id) return interaction.reply(ephemeral('This round has ended.'));
  if (!canControl(interaction, round)) return interaction.reply(ephemeral('You cannot run this timer.'));
  const text = interaction.fields.getTextInputValue('seconds').trim();
  const seconds = Number(text);
  if (!/^\d+$/.test(text) || seconds < 1 || seconds > 3600) return interaction.reply(ephemeral('Enter whole seconds, 1 to 3600.'));
  round.ctl.extend(seconds * 1000);
  return interaction.update(round.view());
}

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'template') await onTemplate(interaction);
      else if (interaction.commandName === 'round') await onRoundStart(interaction);
    } else if (interaction.isButton() && interaction.customId.startsWith('pt:')) {
      await onButton(interaction);
    } else if (interaction.isModalSubmit() && interaction.customId === 'pt:extmodal') {
      await onModal(interaction);
    }
  } catch (e) {
    console.error(e);
    const msg = ephemeral('Something went wrong.');
    if (interaction.isRepliable()) {
      await (interaction.deferred || interaction.replied ? interaction.followUp(msg) : interaction.reply(msg)).catch(() => {});
    }
  }
});

client.once(Events.ClientReady, (c) => console.log(`Logged in as ${c.user.tag}`));

const shutdown = async () => {
  await Promise.all([...rounds.keys()].map(endRound));
  await client.destroy();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}
client.login(process.env.DISCORD_TOKEN);
