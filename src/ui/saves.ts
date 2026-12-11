// Save slots kept in the browser's storage (the desktop build keeps them in its own profile).
// A save is small: the seed and the player's actions, replayed on load.
import { WEEKS_PER_YEAR } from '../sim/clock';
import { endingById } from '../sim/endings';
import { decodeSave, encodeSave, makeSave, type Save } from '../sim/journal';
import { PLAYER } from '../sim/parties';
import type { World } from '../sim/world';
import { escapeHtml } from './format';

const KEY = 'longDawn.saves';
export const SLOTS = ['auto', '1', '2', '3'] as const;
export type Slot = (typeof SLOTS)[number];

export interface Entry {
  save: Save;
  savedAt: string;
  year: number;
  seats: number;
  ending: string | null;
}

export function readSaves(): Partial<Record<Slot, Entry>> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<Slot, Entry>>;
  } catch {
    return {};
  }
}

function writeSaves(all: Partial<Record<Slot, Entry>>): void {
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function saveTo(slot: Slot, world: World): Entry {
  const all = readSaves();
  const entry: Entry = {
    save: makeSave(world),
    savedAt: new Date().toLocaleString(),
    year: Math.floor(world.tick / WEEKS_PER_YEAR) + 1,
    seats: world.politics.seats[PLAYER],
    ending: world.verdict ? endingById(world.verdict.ending).title : null,
  };
  all[slot] = entry;
  writeSaves(all);
  return entry;
}

export function deleteSave(slot: Slot): void {
  const all = readSaves();
  delete all[slot];
  writeSaves(all);
}

export function exportText(world: World): string {
  return encodeSave(makeSave(world));
}

export function importText(text: string): Save | null {
  return decodeSave(text.trim());
}

function slotName(slot: Slot): string {
  return slot === 'auto' ? 'Autosave (each new year)' : `Slot ${slot}`;
}

export function savesPanel(world: World): string {
  const all = readSaves();
  const rows = SLOTS.map((slot) => {
    const e = all[slot];
    const info = e
      ? `Seed ${e.save.seed}, year ${e.year}, New Dawn ${e.seats} seats${e.ending ? `, ended: ${escapeHtml(e.ending)}` : ''}<br><small>${escapeHtml(e.savedAt)}</small>`
      : '<small>Empty</small>';
    const save = slot === 'auto' ? '' : `<button class="mini" data-save="${slot}" data-testid="save-${slot}">Save here</button>`;
    const load = e ? `<button class="mini" data-load="${slot}" data-testid="load-${slot}">Load</button>` : '';
    const del = e && slot !== 'auto' ? `<button class="mini" data-delete="${slot}" data-testid="delete-${slot}">Delete</button>` : '';
    return `<li class="slot"><div><b>${slotName(slot)}</b><div class="slot-info">${info}</div></div><div class="law-acts">${save}${load}${del}</div></li>`;
  }).join('');
  return `<div class="modal-card" data-testid="saves-card">
    <div class="kind">Year ${Math.floor(world.tick / WEEKS_PER_YEAR) + 1} of seed ${world.seed}</div>
    <h2>Saved games</h2>
    <ul class="laws">${rows}</ul>
    <h3>Share a game</h3>
    <p class="hint">Copy this text to keep or send a game; paste one here to open it.</p>
    <textarea class="save-text" data-testid="save-text" rows="3" spellcheck="false">${escapeHtml(exportText(world))}</textarea>
    <div class="acts">
      <button class="act" data-import="1" data-testid="import">Open pasted game</button>
      <button class="act" data-close="1" data-testid="close-saves">Close</button>
    </div>
  </div>`;
}
