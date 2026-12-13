import { describe, expect, it } from 'vitest';
import { TOPICS, type ContentItem } from './content';
import { TOPIC_LABELS, applyContentQuery, filtersFromQuery, filtersToQuery, validateFilters } from './content-query';

function item(id: string, extra: Partial<ContentItem> = {}): ContentItem {
  return {
    id, title: id, topic: 'daily', difficulty: 'beginner', mediaType: 'audio-with-image', mediaUrl: '',
    coverImageUrl: '', license: 'owned', sourceAttribution: '', monetizable: true, totalSegments: 3,
    maxScore: 100, createdAt: `2026-01-01T00:00:${id.padStart(2, '0')}Z`, ...extra,
  };
}

const series = (part: number, extra: Partial<ContentItem> = {}) =>
  item(`s${part}`, {
    topic: 'speeches', monetizable: false, license: 'personal-use-only', cefr: 'B2', durationSec: 60,
    series: { id: 'merkel', title: 'Merkel', speaker: 'Angela Merkel', date: '18.03.2020', part, parts: 3 },
    ...extra,
  });

const catalogue = [
  item('1', { cefr: 'A1', topic: 'daily' }),
  item('2', { cefr: 'A2', topic: 'food' }),
  item('3', { cefr: 'B1', topic: 'food' }),
  item('4', { cefr: 'B1', topic: 'science', monetizable: false }),
  series(2), series(1), series(3, { cefr: 'C1' }),
];

describe('filtersToQuery / filtersFromQuery', () => {
  it('round-trips every field with comma lists', () => {
    const f = { topics: ['food', 'daily'], cefr: ['A1', 'B2'] as const, rights: 'own' as const, series: 'merkel', groupSeries: true, page: 3, pageSize: 20 };
    const q = filtersToQuery({ ...f, cefr: [...f.cefr] });
    expect(q.toString()).toBe('topic=food%2Cdaily&cefr=A1%2CB2&rights=own&series=merkel&groupSeries=true&page=3&pageSize=20');
    expect(filtersFromQuery(q)).toEqual({ ...f, cefr: ['A1', 'B2'] });
  });

  it('omits empty values and page 1', () => {
    expect(filtersToQuery({ topics: [], cefr: [], page: 1 }).toString()).toBe('');
    expect(filtersFromQuery(new URLSearchParams(''))).toEqual({});
  });

  it('trims, dedupes and upper-cases cefr', () => {
    expect(filtersFromQuery(new URLSearchParams('cefr=b1, B1,a2&topic=food,,food'))).toEqual({ cefr: ['B1', 'A2'], topics: ['food'] });
  });
});

describe('validateFilters', () => {
  it('accepts known values and catalogue topics', () => {
    expect(validateFilters({ topics: ['greetings'], cefr: ['C2'], rights: 'personal' }, ['greetings'])).toBeNull();
  });

  it.each([
    [{ topics: ['nope'] }, 'Invalid topic'],
    [{ cefr: ['D1'] }, 'A1, A2, B1, B2, C1, C2'],
    [{ rights: 'free' }, 'own, personal'],
    [{ difficulty: ['expert'] }, 'Invalid difficulty'],
  ])('rejects %j', (f, msg) => {
    expect(validateFilters(f as never)).toContain(msg);
  });
});

describe('applyContentQuery', () => {
  it('ORs within a facet and ANDs across facets', () => {
    const r = applyContentQuery(catalogue, { cefr: ['A1', 'B1'], topics: ['food', 'daily'] });
    expect(r.items.map((i) => i.id)).toEqual(['1', '3']);
    expect(r.total).toBe(2);
  });

  it('counts each facet with only the other facets applied', () => {
    const r = applyContentQuery(catalogue, { cefr: ['B1'], rights: 'own' });
    expect(r.items.map((i) => i.id)).toEqual(['3']);
    expect(r.facets.cefr).toEqual({ A1: 1, A2: 1, B1: 1, B2: 0, C1: 0, C2: 0 });
    expect(r.facets.rights).toEqual({ own: 1, personal: 1 });
    expect(r.facets.topic.food).toBe(1);
    expect(r.facets.topic.science).toBe(0);
    expect(r.facets.topic.speeches).toBe(0);
  });

  it('series returns the parts ordered by part', () => {
    const r = applyContentQuery(catalogue, { series: 'merkel', groupSeries: true });
    expect(r.items.map((i) => i.series!.part)).toEqual([1, 2, 3]);
  });

  it('groupSeries collapses a series to part 1 with the summed duration, facets included', () => {
    const r = applyContentQuery(catalogue, { groupSeries: true });
    const s = r.items.filter((i) => i.series);
    expect(s).toHaveLength(1);
    expect(s[0].id).toBe('s1');
    expect(s[0].series!.parts).toBe(3);
    expect(s[0].seriesDurationSec).toBe(180);
    expect(r.total).toBe(5);
    expect(r.facets.topic.speeches).toBe(1);
    expect(r.facets.cefr.C1).toBe(0);
    expect(r.facets.rights.personal).toBe(2);
  });

  it('keeps the legacy difficulty filter', () => {
    const r = applyContentQuery([...catalogue, item('9', { difficulty: 'advanced' })], { difficulty: ['advanced'] });
    expect(r.items.map((i) => i.id)).toEqual(['9']);
  });

  it('sorts by createdAt', () => {
    const r = applyContentQuery([item('3'), item('1'), item('2')], {});
    expect(r.items.map((i) => i.id)).toEqual(['1', '2', '3']);
  });
});

describe('TOPIC_LABELS', () => {
  it('labels every topic', () => {
    expect(TOPICS.filter((t) => !TOPIC_LABELS[t])).toEqual([]);
    expect(TOPIC_LABELS.fairytales).toBe('Märchen');
  });
});
