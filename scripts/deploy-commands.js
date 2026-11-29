// Registers slash commands. With GUILD_ID they appear instantly in that server; without, globally (can take up to an hour).
import { REST, Routes } from 'discord.js';
import { commands } from '../src/commands.js';

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID) {
  console.error('Set DISCORD_TOKEN and CLIENT_ID in .env first.');
  process.exit(1);
}

const rest = new REST().setToken(DISCORD_TOKEN);
const route = GUILD_ID ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID) : Routes.applicationCommands(CLIENT_ID);
await rest.put(route, { body: commands });
console.log(`Registered ${commands.length} commands ${GUILD_ID ? `in guild ${GUILD_ID}` : 'globally'}.`);
