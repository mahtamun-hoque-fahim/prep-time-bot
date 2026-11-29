// Templates per guild in one JSON file: { [guildId]: Template[] }.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export class TemplateStore {
  constructor(file) {
    this.file = file;
    try {
      this.data = JSON.parse(readFileSync(file, 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e; // never overwrite a file we failed to parse
      this.data = {};
    }
  }

  list(guildId) { return this.data[guildId] ?? []; }

  find(guildId, name) {
    const key = name.trim().toLowerCase();
    return this.list(guildId).find((t) => t.name.toLowerCase() === key) ?? null;
  }

  /** Inserts or replaces by id. */
  save(guildId, template) {
    this.data[guildId] = [...this.list(guildId).filter((t) => t.id !== template.id), template];
    this.#flush();
  }

  delete(guildId, id) {
    this.data[guildId] = this.list(guildId).filter((t) => t.id !== id);
    this.#flush();
  }

  #flush() {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    renameSync(tmp, this.file); // atomic replace so a crash mid-write cannot corrupt the file
  }
}
