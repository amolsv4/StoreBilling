import { Injectable } from '@angular/core';

const SLOTS = 6;

/**
 * Keeps a category's colour for the whole session ("colour follows the entity, never its rank"): changing
 * the date range or store can reorder or drop categories, but the survivors keep their hue. Colours are
 * the validated categorical slots (`--viz-1`..`--viz-6`); anything that does not get a slot is the neutral
 * "other" grey, so the palette is never cycled or extended with an unvalidated hue.
 */
@Injectable({ providedIn: 'root' })
export class CategoryColors {
  private readonly assigned = new Map<string, number>();

  /** Colours for the keys currently on screen, in display order. */
  resolve(keys: string[]): Map<string, string> {
    const used = new Set<number>();
    const colours = new Map<string, string>();
    for (const key of keys) {
      let slot = this.assigned.get(key);
      if (slot === undefined || used.has(slot)) {
        slot = this.firstFree(used);
        if (slot !== undefined) {
          this.assigned.set(key, slot);
        }
      }
      if (slot === undefined) {
        colours.set(key, 'var(--viz-other)');
      } else {
        used.add(slot);
        colours.set(key, `var(--viz-${slot})`);
      }
    }
    return colours;
  }

  private firstFree(used: Set<number>): number | undefined {
    for (let slot = 1; slot <= SLOTS; slot++) {
      if (!used.has(slot)) {
        return slot;
      }
    }
    return undefined;
  }
}
