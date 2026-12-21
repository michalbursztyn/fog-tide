import type { GameState } from '../sim/types';

export type EntityKey = 'units' | 'buildings' | 'settlements' | 'sites' | 'factions';
type Entity = { id: number } & Record<string, unknown>;
const forbidden = new Set(['id', '__proto__', 'constructor', 'prototype']);
const id = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) >= 0;

/** Return whether world indices must be rebuilt. Field edits retain entity identity. */
export function applyEntities(s: GameState, key: EntityKey, value: unknown): boolean {
  if (Array.isArray(value)) { (s[key] as unknown[]) = value; return key !== 'factions'; }
  const patch = value as { set?: unknown; del?: unknown; edit?: unknown };
  if (!patch || !Array.isArray(patch.set) || !Array.isArray(patch.del) || !patch.del.every(id)
    || patch.edit !== undefined && !Array.isArray(patch.edit)) throw Error('Nieprawidłowy patch');
  const removed = new Set(patch.del as number[]);
  const list = (removed.size ? s[key].filter(entity => !removed.has(entity.id)) : s[key]) as unknown as Entity[];
  const at = new Map(list.map((entity, index) => [entity.id, index]));
  for (const entity of patch.set as Entity[]) if (!entity || !id(entity.id)) throw Error('Nieprawidłowy obiekt');
  const edits: [number, Record<string, unknown>, string[]?][] = [];
  for (const edit of patch.edit as unknown[] ?? []) {
    if (!Array.isArray(edit) || edit.length < 2 || edit.length > 3 || !id(edit[0]) || !at.has(edit[0])
      || !edit[1] || typeof edit[1] !== 'object' || Array.isArray(edit[1])
      || Object.keys(edit[1]).some(key => forbidden.has(key))
      || edit[2] !== undefined && (!Array.isArray(edit[2]) || !edit[2].every((key: unknown) => typeof key === 'string' && !forbidden.has(key)))) throw Error('Nieprawidłowa zmiana obiektu');
    edits.push(edit as [number, Record<string, unknown>, string[]?]);
  }
  let indexChanged = key !== 'factions' && (patch.set.length > 0 || removed.size > 0);
  for (const entity of patch.set as Entity[]) {
    const index = at.get(entity.id);
    if (index === undefined) { at.set(entity.id, list.length); list.push(entity); } else list[index] = entity;
  }
  for (const [entityId, fields, unset] of edits) {
    const entity = list[at.get(entityId)!];
    if (key === 'buildings' && [...Object.keys(fields), ...unset ?? []].some(key => ['x', 'y', 'type', 'faction', 'progress'].includes(key))) indexChanged = true;
    Object.assign(entity, fields);
    for (const property of unset ?? []) delete entity[property];
  }
  if (key === 'factions') list.sort((a, b) => a.id - b.id);
  (s[key] as unknown[]) = list;
  return indexChanged;
}
