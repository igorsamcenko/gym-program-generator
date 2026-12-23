import { describe, expect, it } from 'vitest';
import { START_PROFILE, journalKey, makeBackupPayload, makeSharePayload } from '../appState.js';
import {
  UNNAMED, archiveJournal, backupClients, mergeBackup, openWorkspace, packState, programView, syncClient, uniqueName,
} from '../clientStore.js';
import { sanitizeClientProfiles } from '../coachTools.ts';

const profile = (age, patch = {}) => ({ ...START_PROFILE, age, timeCap: 60, ...patch });
const session = (id, completedAt, reps = 8) => ({
  id, completedAt, week: 1, day: 1, dayName: 'Фулбоді A', goal: 'hyper',
  exercises: [{ exerciseId: 'goblet', name: 'Гоблет', sets: [{ weight: 20, reps, rir: 2 }] }],
});
const live = (name, age, patch = {}) => ({ profile: profile(age), clientName: name, built: true, anchors: {}, swaps: {}, journal: {}, history: [], ...patch });
// Так стару версію 8 записував попередній застосунок: без clientId, з профілями через makeBackupPayload.
const oldClient = (id, name, age, patch = {}) => ({ id, name, savedAt: '2026-12-01T10:00:00.000Z', state: makeBackupPayload(live(name, age, patch)) });

describe('перехід зі старого формату', () => {
  it('зберігає кожного клієнта, журнал, історію, ваги й заміни', () => {
    const saved = {
      version: 8, personal: false, ageConfirmed: true, autoAdjust: true, clientName: 'Клієнт А',
      ...live('Клієнт А', 30, {
        anchors: { goblet: { weight: 20, reps: 8, rir: 2 } }, history: [session('s1', '2026-12-02T10:00:00.000Z')],
        journal: { '0:0:goblet': { sets: [{ weight: 20, reps: 8, rir: 2 }], note: 'Контроль' } },
      }),
      clients: [oldClient('a', 'Клієнт А', 30), oldClient('b', 'Клієнт Б', 45, { history: [session('b1', '2026-11-01T10:00:00.000Z')] })],
    };
    const { clients, clientId } = openWorkspace(JSON.parse(JSON.stringify(saved)));
    expect(clients.map((client) => client.name)).toEqual(['Клієнт А', 'Клієнт Б']);
    expect(clientId).toBe('a');
    const a = clients[0].state;
    expect(a.history).toHaveLength(1);
    expect(a.journal['0:0:goblet']).toMatchObject({ note: 'Контроль', sets: [{ weight: 20, reps: 8, rir: 2 }] });
    expect(a.anchors.goblet).toEqual({ weight: 20, reps: 8, rir: 2 });
    expect(clients[1].state.history[0].id).toBe('b1');
  });

  it('не затирає збережений профіль, якщо відкритий стан утратив його тренування або належить іншій людині', () => {
    const stored = oldClient('a', 'Клієнт А', 30, { history: [session('s1', '2026-12-02T10:00:00.000Z')] });
    for (const top of [live('Клієнт А', 30), live('Клієнт А', 51, { history: [session('s1', '2026-12-02T10:00:00.000Z')] })]) {
      const { clients, clientId } = openWorkspace({ ...top, clients: [stored] });
      expect(clients).toHaveLength(2);
      expect(clients[0].state.history).toHaveLength(1);
      expect(clients[1]).toMatchObject({ id: clientId, name: 'Клієнт А (2)' });
    }
  });

  it('людину без імені теж кладе у список, а порожній застосунок лишає порожнім', () => {
    expect(openWorkspace(live('', 41)).clients).toMatchObject([{ name: UNNAMED, state: { clientName: '' } }]);
    expect(openWorkspace(null).clients).toEqual([]);
    expect(openWorkspace({ profile: START_PROFILE, built: false }).clients).toEqual([]);
  });

  it('повторне відкриття нового запису не створює копій', () => {
    const first = openWorkspace(live('Клієнт А', 30));
    const again = openWorkspace({ ...first.live, clientId: first.clientId, clients: first.clients });
    expect(again.clients).toEqual(first.clients);
    expect(again.clientId).toBe(first.clientId);
  });
});

describe('автозбереження людей', () => {
  it('повертає записане тренування після перемикання А, Б, А', () => {
    const journal = { [journalKey(0, 0, 'goblet')]: { sets: [{ weight: 20, reps: 8, rir: 2 }] } };
    let clients = syncClient([], 'a', live('Клієнт А', 30, { journal }));
    clients = syncClient(clients, 'b', live('Клієнт Б', 45));
    expect(clients.find((client) => client.id === 'a').state.journal).toMatchObject(journal);
    expect(syncClient(clients, 'a', live('Клієнт А', 30, { journal }))).toBe(clients);
  });

  it('тримає більше двадцяти людей і розводить однакові id', () => {
    const many = Array.from({ length: 35 }, (_, index) => oldClient('c' + index, 'Клієнт ' + index, 30));
    expect(sanitizeClientProfiles(many)).toHaveLength(35);
    expect(new Set(sanitizeClientProfiles([many[0], many[0]]).map((client) => client.id)).size).toBe(2);
  });

  it('пам’ятає вимогу скринінгу й режим кожної людини', () => {
    const state = packState(live('А', 30, { screeningRequired: true, personal: true, ageConfirmed: false }));
    expect(state).toMatchObject({ screeningRequired: true, personal: true, ageConfirmed: false, version: 8 });
  });

  it('дає вільне ім’я', () => {
    expect(uniqueName([{ name: 'олена' }, { name: 'Олена (2)' }], 'Олена')).toBe('Олена (3)');
  });
});

describe('резервна копія', () => {
  const mine = [
    { ...oldClient('a', 'Клієнт А', 30, { history: [session('s1', '2026-12-02T10:00:00.000Z')] }) },
    { ...oldClient('b', 'Клієнт Б', 45) },
  ];

  it('копія одного клієнта додається й не чіпає інших', () => {
    const file = makeBackupPayload(live('Клієнт В', 28));
    const result = mergeBackup(mine, file);
    expect(result).toMatchObject({ added: 1, merged: 0 });
    expect(result.clients.map((client) => client.name)).toEqual(['Клієнт А', 'Клієнт Б', 'Клієнт В']);
    expect(result.clients.slice(0, 2)).toEqual(mine);
    expect(result.clients[2].id).toBe(result.openId);
  });

  it('об’єднує тренування тієї самої людини з обох місць', () => {
    const file = { ...makeBackupPayload(live('Клієнт А', 30, { history: [session('s2', '2026-12-09T10:00:00.000Z')] })), exportedAt: '2026-12-10T10:00:00.000Z' };
    const result = mergeBackup(mine, file);
    expect(result).toMatchObject({ added: 0, merged: 1, openId: 'a' });
    expect(result.clients).toHaveLength(2);
    expect(result.clients[0].state.history.map((item) => item.id)).toEqual(['s1', 's2']);
  });

  it('не змішує однофамільців з різними кодами профілю навіть за однакового віку', () => {
    const file = { ...makeBackupPayload(live('Клієнт А', 30)), clientId: 'other-person' };
    const result = mergeBackup(mine, file);
    expect(result).toMatchObject({ added: 1, merged: 0, openId: 'other-person' });
    expect(result.clients.at(-1).name).toBe('Клієнт А (2)');
  });

  it('однакове ім’я в людей різного віку не зливає профілі', () => {
    const result = mergeBackup(mine, makeBackupPayload(live('Клієнт А', 62)));
    expect(result.clients.map((client) => client.name)).toEqual(['Клієнт А', 'Клієнт Б', 'Клієнт А (2)']);
  });

  it('стара повна копія відновлює весь список на чистому пристрої', () => {
    const file = makeBackupPayload({ ...live('Клієнт А', 30, { history: [session('s1', '2026-12-02T10:00:00.000Z')] }), clients: mine });
    expect(backupClients(file)).toMatchObject({ openId: 'a' });
    const result = mergeBackup([], file);
    expect(result.clients.map((client) => client.name)).toEqual(['Клієнт А', 'Клієнт Б']);
  });
});

describe('нова програма тієї самої людини', () => {
  it('переносить незавершене тренування в історію й починає журнал спочатку', () => {
    const base = live('А', 30);
    const day = programView(base).days[1], id = day.items[0].ex.id;
    const journal = { [`0:1:${id}`]: { sets: [{ weight: 20, reps: 8, rir: 2 }], updatedAt: '2026-12-05T10:00:00.000Z' }, 'session:0:0': { done: true } };
    const result = archiveJournal({ ...base, journal, history: [session('s1', '2026-12-02T10:00:00.000Z')] });
    expect(result.journal).toEqual({});
    expect(result.history.map((item) => item.completedAt)).toEqual(['2026-12-02T10:00:00.000Z', '2026-12-05T10:00:00.000Z']);
    expect(result.history[1]).toMatchObject({ week: 1, day: 2, completedSets: 1 });
  });

  it('код профілю в посиланні не є іменем і з’являється лише за потреби', () => {
    expect(makeSharePayload(live('Клієнт А', 30))).not.toHaveProperty('ref');
    const payload = makeSharePayload({ ...live('Клієнт А', 30), ref: 'client-x1' });
    expect(payload.ref).toBe('client-x1');
    expect(JSON.stringify(payload)).not.toMatch(/Клієнт А/);
  });
});
