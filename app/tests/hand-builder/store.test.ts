import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import type { Hand } from '@schema/hand.types';
import { createMemoryDb, openHandsDb } from '../../src/lib/hand-builder/db';
import { buildHand, setWinners } from '../../src/lib/hand-builder/entry';
import { createHandStore, newHandId } from '../../src/lib/hand-builder/store';
import { handToJson } from '../../src/lib/hands';
import { HAND_A, HAND_B, play, setupAt } from './helpers';

function handA(id: string, patch: Partial<Hand> = {}): Hand {
  const entry = setWinners(play(setupAt(6, ['Ah', 'Kd']), HAND_A), 0, [2]);
  const built = buildHand(entry, { id, title: '', notes: '', tags: [], now: '2026-12-09T20:00:00.000Z' });
  if (!built.ok) throw new Error(built.reason);
  return { ...built.hand, ...patch };
}

function handB(id: string, patch: Partial<Hand> = {}): Hand {
  const built = buildHand(play(setupAt(6, ['As', 'Qs']), HAND_B), { id, title: 'Three-bet', notes: 'note', tags: ['review'], now: '2026-12-09T21:00:00.000Z' });
  if (!built.ok) throw new Error(built.reason);
  return { ...built.hand, ...patch };
}

const freshStore = async () => createHandStore(() => openHandsDb(new IDBFactory()));

describe('the hand store', () => {
  it('saves a hand and reads it back through the parser', async () => {
    const store = await freshStore();
    const saved = await store.save(handA('a1'));
    expect(saved.ok).toBe(true);
    const list = await store.list();
    expect(list.persistent).toBe(true);
    expect(list.hands).toHaveLength(1);
    expect(list.hands[0].hand).toEqual(handA('a1'));
    expect((await store.load('a1'))?.hand.id).toBe('a1');
    expect(await store.load('missing')).toBeNull();
  });

  it('lists newest first: by the day played, then the last save', async () => {
    const store = await freshStore();
    await store.save(handA('old', { playedOn: '2026-12-01' }));
    await store.save(handA('mid', { updatedAt: '2026-12-09T10:00:00.000Z' }));
    await store.save(handB('new'));
    expect((await store.list()).hands.map((s) => s.hand.id)).toEqual(['new', 'mid', 'old']);
  });

  it('refuses to store a hand the parser would not read back', async () => {
    const store = await freshStore();
    const result = await store.save({ ...handA('bad'), playedOn: 'yesterday' });
    expect(result.ok).toBe(false);
    expect((await store.list()).hands).toHaveLength(0);
  });

  it('keeps unknown fields from the raw copy through a rename', async () => {
    const db = await openHandsDb(new IDBFactory());
    const store = createHandStore(async () => db);
    const json = { ...handToJson(handA('r1')), futureField: { keep: ['me'] } };
    await db.put({ id: 'r1', playedOn: '2026-12-09', updatedAt: '2026-12-09T20:00:00.000Z', json });
    const renamed = await store.rename('r1', '  A new title  ', '2026-12-10T00:00:00.000Z');
    expect(renamed.ok).toBe(true);
    const row = await db.get('r1');
    expect(row?.json.title).toBe('A new title');
    expect(row?.json.rev).toBe(2);
    expect(row?.json.futureField).toEqual({ keep: ['me'] });
  });

  it('cuts a rename to the title limit and strips control characters', async () => {
    const store = await freshStore();
    await store.save(handA('t1'));
    await store.rename('t1', `a\u202Eb${'x'.repeat(300)}`);
    const title = (await store.load('t1'))!.hand.title;
    expect(title.length).toBeLessThanOrEqual(120);
    expect(title).not.toContain('\u202E');
  });

  it('removes a hand and tells listeners about every change', async () => {
    const store = await freshStore();
    let calls = 0;
    const stop = store.subscribe(() => (calls += 1));
    await store.save(handA('d1'));
    await store.rename('d1', 'x');
    await store.remove('d1');
    stop();
    await store.save(handA('d2'));
    expect(calls).toBe(3);
    expect((await store.list()).hands.map((s) => s.hand.id)).toEqual(['d2']);
  });

  it('counts rows that fail the parser and leaves them in place', async () => {
    const db = await openHandsDb(new IDBFactory());
    const store = createHandStore(async () => db);
    await store.save(handA('ok'));
    await db.put({ id: 'tampered', playedOn: '2026-12-09', updatedAt: '2026-12-09T00:00:00.000Z', json: { format: 'gto-libre-hand', seats: 'nope' } });
    const list = await store.list();
    expect(list.hands).toHaveLength(1);
    expect(list.unreadable).toBe(1);
    expect(await db.get('tampered')).not.toBeNull();
  });

  it('refuses a rename of a hand that is gone', async () => {
    const store = await freshStore();
    expect((await store.rename('nope', 'x')).ok).toBe(false);
  });

  it('survives a reopen: a second store on the same database sees the hands', async () => {
    const factory = new IDBFactory();
    await createHandStore(() => openHandsDb(factory)).save(handA('p1'));
    const again = createHandStore(() => openHandsDb(factory));
    expect((await again.list()).hands.map((s) => s.hand.id)).toEqual(['p1']);
  });
});

describe('when the browser will not open its database', () => {
  it('falls back to memory and says so', async () => {
    const broken = { open: () => { throw new Error('blocked'); } } as unknown as IDBFactory;
    const db = await openHandsDb(broken);
    expect(db.persistent).toBe(false);
    const store = createHandStore(async () => db);
    await store.save(handA('m1'));
    const list = await store.list();
    expect(list.persistent).toBe(false);
    expect(list.hands).toHaveLength(1);
  });

  it('uses memory when there is no IndexedDB at all', async () => {
    expect((await openHandsDb(null)).persistent).toBe(false);
  });

  it('memory rows are copies, not shared objects', async () => {
    const db = createMemoryDb();
    const row = { id: 'x', playedOn: '2026-12-09', updatedAt: 'now', json: { a: 1 } };
    await db.put(row);
    row.json.a = 2;
    expect((await db.get('x'))?.json.a).toBe(1);
  });
});

describe('new ids', () => {
  it('are safe for storage keys and not repeated', () => {
    const ids = new Set(Array.from({ length: 200 }, newHandId));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });
});
