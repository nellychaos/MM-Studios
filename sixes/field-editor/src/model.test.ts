import { describe, it, expect } from 'vitest';
import { newDraft, exportJson, importJson, positionName, nextFielderId, isValidChallenge } from './model';

describe('field editor model', () => {
  it('draft is valid and round-trips through JSON', () => {
    const d = newDraft();
    expect(isValidChallenge(d)).toBe(true);
    const r = importJson(exportJson(d));
    expect(r.errors).toEqual([]); expect(r.config).toEqual(d);
  });
  it('import reports errors but still loads', () => {
    const d = newDraft(); d.field.fielders.pop();
    const r = importJson(JSON.stringify(d));
    expect(r.config).not.toBeNull(); expect(r.errors.join()).toMatch(/exactly 9/);
    expect(importJson('{nope').config).toBeNull();
    expect(importJson('{"schemaVersion":2}').errors[0]).toMatch(/v1/);
  });
  it('names positions', () => {
    expect(positionName(2.5, -13.5)).toBe('slip');
    expect(positionName(20, -9)).toBe('point');
    expect(positionName(25, 55)).toBe('long-off');
    expect(positionName(-48, 22)).toBe('deep midwicket');
    expect(positionName(-30, -50)).toBe('deep fine leg');
  });
  it('allocates ids', () => { expect(nextFielderId([{ id: 'f1', role: '', x: 0, y: 0, skill: 0 }])).toBe('f2'); });
});
