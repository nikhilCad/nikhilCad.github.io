import { describe, expect, it } from 'vitest';
import { loadSave, newSave, writeSave, type Save } from './save';

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}
const stored = (raw: string) => loadSave('a', memory({ 'cave-gunner:save:v1:a': raw }));
const save: Save = { at: [2, -1], lit: ['0,0', '2,-1'], breath: 37, levels: [12, 3, 0, 1], embers: 2, opened: ['1,1'], skills: ['wick', 'fist'], bosses: ['3,1'], guns: ['flintlock', 'litany'], gun: 'litany', charms: ['penny', 'tooth'], worn: ['tooth'], seen: { '0,0': 65535, '-1,2': 8 }, heard: ['4,4'], quests: { '2,1#0': 'held' }, broken: ['1,2'], learned: ['map'], remnant: { x: 10, y: -20, breath: 12 } };

describe('save', () => {
  it('keeps separate progress per seed', () => {
    const storage = memory();
    writeSave('a', save, storage);
    expect(loadSave('a', storage)).toEqual(save);
    expect(loadSave('b', storage)).toBeNull();
  });

  it('reads saves from before breath, bosses and guns existed', () => {
    expect(stored('{"at":[0,1],"lit":["0,0"]}')).toEqual({ ...newSave(), at: [0, 1], lit: ['0,0'] });
  });

  it('turns the gold of old saves into breath', () => {
    expect(stored('{"at":[0,1],"lit":[],"gold":40,"remnant":{"x":1,"y":2,"gold":9}}')).toMatchObject({ breath: 40, remnant: { x: 1, y: 2, breath: 9 } });
  });

  it.each(['[1,2]', '[1,2,3,-4]', '[1,2,3,900]', '"x"'])('drops damaged levels: %s', (levels) => {
    expect(stored(`{"at":[0,1],"lit":[],"levels":${levels}}`)).toMatchObject({ levels: [0, 0, 0, 0] });
  });

  it('forgets skills that no longer exist', () => {
    expect(stored('{"at":[0,1],"lit":[],"skills":["wick","flight"]}')).toMatchObject({ skills: ['wick'] });
  });

  it('forgets charms that no longer exist, and wears only what was found', () => {
    expect(stored('{"at":[0,1],"lit":[],"charms":["penny","halo","tooth","moth","nail"],"worn":["halo","knot","penny","tooth","moth","nail"]}')).toMatchObject({ charms: ['penny', 'tooth', 'moth', 'nail'], worn: ['penny', 'tooth', 'moth'] });
  });

  it('drops damaged map squares and quests', () => {
    expect(stored('{"at":[0,1],"lit":[],"seen":{"0,0":3,"1,1":"x","2,2":99999},"quests":{"1,1#0":"taken","1,1#1":"lost"},"broken":4}')).toMatchObject({ seen: { '0,0': 3 }, quests: { '1,1#0': 'taken' }, broken: [] });
  });

  it('forgets hints that no longer exist', () => {
    expect(stored('{"at":[0,1],"lit":[],"learned":["map","swim"]}')).toMatchObject({ learned: ['map'] });
  });

  it('forgets guns that no longer exist', () => {
    expect(stored('{"at":[0,1],"lit":[],"guns":["flintlock","laser"],"gun":"laser"}')).toMatchObject({ guns: ['flintlock'], gun: 'flintlock' });
  });

  it.each(['not json', '{"at":[1],"lit":[]}', '{"at":["x",0],"lit":[]}', '{"at":[1,2]}'])('ignores a damaged save: %s', (raw) => {
    expect(stored(raw)).toBeNull();
  });

  it('drops damaged breath and remnant values but keeps the checkpoint', () => {
    expect(stored('{"at":[0,1],"lit":[],"breath":"lots","remnant":{"x":1}}')).toMatchObject({ at: [0, 1], breath: 0, remnant: null });
  });

  it('reports a refused write instead of throwing', () => {
    const full = { setItem: () => { throw new Error('QuotaExceededError'); } };
    expect(writeSave('a', save, full)).toBe(false);
  });
});
