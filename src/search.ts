/**
 * One search index for every table of the compendium.
 *
 * The header search and the `#/search` page both read from this module, so a
 * term is matched the same way everywhere: English name, Japanese source name,
 * then the record's own text (effect, category, where it is found…).
 * Everything is built from the bundled data — no request is made.
 */
import {
  ABILITY_DETAIL_BY_JP,
  ABILITY_LIST,
  ITEMS,
  KEY_NAMES,
  MONSTERS,
  SKILLS,
  TRAIT_DETAIL_BY_JP,
  TRAIT_LIST,
  WEAPONS,
  abilityDesc,
  hashFor,
  itemDesc,
  traitDesc,
  weaponDesc,
} from './lib';
import {
  ITEM_CATEGORY_EN,
  abilityEn,
  elementEn,
  itemEn,
  keyNameEn,
  traitEn,
  weaponEn,
} from './i18n';

export type SearchKind = 'monster' | 'skill' | 'ability' | 'trait' | 'item' | 'weapon' | 'key';

export interface SearchHit {
  kind: SearchKind;
  /** English name shown as the result title. */
  title: string;
  /** Japanese source name, kept beside it. */
  jp?: string;
  /** One line of context: rank and family, type, category, half… */
  meta?: string;
  /** English effect or description when the record has one. */
  detail?: string;
  href: string;
  /** Monster icon file (without `.webp`), where the record has one. */
  icon?: string;
  score: number;
}

export const KIND_ORDER: SearchKind[] = ['monster', 'skill', 'ability', 'trait', 'item', 'weapon', 'key'];

export const KIND_LABEL: Record<SearchKind, string> = {
  monster: 'Monster',
  skill: 'Skill set',
  ability: 'Ability',
  trait: 'Trait',
  item: 'Item',
  weapon: 'Weapon',
  key: 'Alchemy key',
};

export const KIND_TITLE: Record<SearchKind, string> = {
  monster: 'Monsters',
  skill: 'Skill sets',
  ability: 'Spells & abilities',
  trait: 'Traits',
  item: 'Items & materials',
  weapon: 'Weapons',
  key: 'Alchemy keys',
};

interface IndexEntry extends SearchHit {
  /** Lower-cased text this record is also matched on (effect, source text…). */
  extra: string;
}

function text(...parts: (string | undefined | null)[]): string {
  return parts.filter(Boolean).join(' ').toLowerCase();
}

function buildIndex(): IndexEntry[] {
  const entries: IndexEntry[] = [];

  for (const m of MONSTERS) {
    entries.push({
      kind: 'monster',
      title: m.name,
      jp: m.jp,
      meta: `Rank ${m.rank} · ${m.family} · ${m.size}`,
      detail: `${m.skill}${m.total === null ? '' : ` · stat total ${m.total}`}`,
      href: hashFor(`monster/${encodeURIComponent(m.id)}`),
      icon: m.icon,
      extra: text(m.jp, m.skill, m.family, m.obtain.where, m.obtain.other),
      score: 0,
    });
  }

  for (const s of SKILLS) {
    entries.push({
      kind: 'skill',
      title: s.name,
      jp: s.jp,
      meta: `${s.count} monster${s.count === 1 ? '' : 's'} · ${s.sp.length} entries`,
      href: hashFor(`skill/${encodeURIComponent(s.name)}`),
      extra: text(s.jp, s.evolvesFrom, s.evolvesTo, s.combinesFor, s.other),
      score: 0,
    });
  }

  for (const a of ABILITY_LIST) {
    const detail = ABILITY_DETAIL_BY_JP.get(a.jp);
    const mp = detail?.mp === null || detail?.mp === undefined ? '' : ` · MP ${detail.mp}`;
    entries.push({
      kind: 'ability',
      title: abilityEn(a.jp) ?? a.jp,
      jp: a.jp,
      meta: `${a.type}${a.element ? ` · ${elementEn(a.element)}` : ''}${mp}`,
      detail: detail ? abilityDesc(detail.effect) : undefined,
      href: hashFor(`ability/${encodeURIComponent(a.jp)}`),
      extra: text(a.jp, a.type, a.element, detail?.effect, detail ? abilityDesc(detail.effect) : undefined),
      score: 0,
    });
  }

  for (const t of TRAIT_LIST) {
    const detail = TRAIT_DETAIL_BY_JP.get(t.jp);
    entries.push({
      kind: 'trait',
      title: traitEn(t.jp) ?? t.jp,
      jp: t.jp,
      meta: t.cat,
      detail: (detail ? traitDesc(detail.effect) : undefined) ?? t.desc,
      href: hashFor(`trait/${encodeURIComponent(t.jp)}`),
      extra: text(t.jp, t.cat, t.desc, detail?.effect),
      score: 0,
    });
  }

  for (const i of ITEMS) {
    const en = itemDesc(i.effect);
    entries.push({
      kind: 'item',
      title: itemEn(i.jp),
      jp: i.jp,
      meta: ITEM_CATEGORY_EN[i.category] ?? i.category,
      detail: en ?? i.effect,
      href: hashFor('items', { q: i.jp }),
      extra: text(i.jp, i.category, i.effect, en, i.tags.join(' ')),
      score: 0,
    });
  }

  for (const w of WEAPONS) {
    const en = weaponDesc(w.effect);
    entries.push({
      kind: 'weapon',
      title: weaponEn(w.name),
      jp: w.name,
      meta: `${w.type}${w.atk === null ? '' : ` · ATK ${w.atk}`}`,
      detail: en ?? w.effect,
      href: hashFor('weapons', { q: w.name }),
      extra: text(w.name, w.type, w.effect, en, (w.shops ?? []).join(' '), (w.drops ?? []).join(' ')),
      score: 0,
    });
  }

  for (const k of KEY_NAMES) {
    entries.push({
      kind: 'key',
      title: keyNameEn(k.jp),
      jp: k.jp,
      meta: k.half === 'prefix' ? 'First half' : 'Second half',
      detail: k.title || k.condition,
      href: hashFor('keys', { q: k.jp }),
      extra: text(k.jp, k.title, k.condition, k.quest, k.reward, k.families?.join(' ')),
      score: 0,
    });
  }

  return entries;
}

const INDEX = buildIndex();

/** Exact name, then prefix, then a name match, then the Japanese source, then the record text. */
function scoreOf(entry: IndexEntry, raw: string, term: string): number {
  const title = entry.title.toLowerCase();
  if (title === term) return 0;
  if (title.startsWith(term)) return 1;
  if (title.includes(term)) return 2;
  if (entry.jp && entry.jp.includes(raw)) return 3;
  if (entry.extra.includes(term)) return 4;
  return -1;
}

function sortHits(a: SearchHit, b: SearchHit): number {
  return a.score - b.score || a.title.localeCompare(b.title);
}

/** Hits grouped by kind, in the compendium's order, at most `perKind` per group. */
export function searchAll(term: string, perKind = 50): { kind: SearchKind; hits: SearchHit[] }[] {
  const raw = term.trim();
  if (!raw) return [];
  const needle = raw.toLowerCase();
  const buckets = new Map<SearchKind, SearchHit[]>();

  for (const entry of INDEX) {
    const score = scoreOf(entry, raw, needle);
    if (score < 0) continue;
    const hit: SearchHit = {
      kind: entry.kind,
      title: entry.title,
      jp: entry.jp,
      meta: entry.meta,
      detail: entry.detail,
      href: entry.href,
      icon: entry.icon,
      score,
    };
    const list = buckets.get(entry.kind) ?? [];
    list.push(hit);
    buckets.set(entry.kind, list);
  }

  return KIND_ORDER.filter((kind) => buckets.has(kind)).map((kind) => ({
    kind,
    hits: (buckets.get(kind) as SearchHit[]).sort(sortHits).slice(0, perKind),
  }));
}

/** A short mixed list for the header dropdown. */
export function searchTop(term: string, limit = 8): SearchHit[] {
  return searchAll(term, 4)
    .flatMap((group) => group.hits)
    .sort((a, b) => a.score - b.score || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.title.localeCompare(b.title))
    .slice(0, limit);
}
