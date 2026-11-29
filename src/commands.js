import { InteractionContextType, SlashCommandBuilder } from 'discord.js';

const name = (o, desc = 'Template name') => o.setName('name').setDescription(desc).setRequired(true).setMaxLength(50);

export const commands = [
  new SlashCommandBuilder()
    .setName('template')
    .setDescription('Manage debate timer templates')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('create').setDescription('Create a template')
      .addStringOption((o) => name(o))
      .addIntegerOption((o) => o.setName('speakers').setDescription('Number of speakers (1-20)').setRequired(true))
      .addStringOption((o) => o.setName('length').setDescription('Speech length, e.g. 7:00 or 420').setRequired(true))
      .addStringOption((o) => o.setName('bells').setDescription('Bell moments (elapsed), e.g. 1:00, 6:00')))
    .addSubcommand((s) => s.setName('edit').setDescription('Edit a template')
      .addStringOption((o) => name(o, 'Template to edit'))
      .addStringOption((o) => o.setName('rename').setDescription('New name').setMaxLength(50))
      .addIntegerOption((o) => o.setName('speakers').setDescription('Number of speakers (1-20)'))
      .addStringOption((o) => o.setName('length').setDescription('Speech length, e.g. 7:00 or 420'))
      .addStringOption((o) => o.setName('bells').setDescription('Bell moments (elapsed); "none" to clear')))
    .addSubcommand((s) => s.setName('delete').setDescription('Delete a template').addStringOption((o) => name(o)))
    .addSubcommand((s) => s.setName('list').setDescription('List templates')),
  new SlashCommandBuilder()
    .setName('round')
    .setDescription('Run a timed round')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('start').setDescription('Join your voice channel and start a round')
      .addStringOption((o) => o.setName('template').setDescription('Template name').setRequired(true))),
].map((c) => c.toJSON());
