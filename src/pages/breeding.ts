import type { Page } from '../app';
import {
  FAMILIES,
  MONSTERS,
  RANKS,
  TRAIT_DETAIL_BY_JP,
  traitHref,
  esc,
  famBadge,
  hashFor,
  iconSrc,
  miniMon,
  rankBadge,
  recipeHtml,
  RECIPES,
  fourMonsterRecipes,
  fourMonsterRecipeFor,
  FAMILY_COMBOS as COMBOS,
  nextRankSynth as nextInFamily,
  rankParentWindow,
  rankValue as rankNo,
  resultFamilyFor as resultFor,
  topRankSynth as topInFamily,
} from '../lib';
import type { BreedRecipe, Monster, RecipeEntry } from '../lib';
import { traitEn } from '../i18n';

/* ------------------------------------------------------------ plus values */

/** Plus-value levels a parent can hold. The two parents' values add up, which fixes
 *  the tier the result reaches (25 / 50 / 100 = +★). */
const PLUS_LEVELS: { key: string; label: string; value: number }[] = [
  { key: '', label: 'No plus value', value: 0 },
  { key: '+25', label: '+25', value: 25 },
  { key: '+50', label: '+50', value: 50 },
  { key: '+★', label: '+★', value: 100 },
];

const PLUS_TIERS = ['+25', '+50', '+★'];

function plusKeyOf(raw: string | null | undefined): string {
  return PLUS_LEVELS.some((p) => p.key === (raw ?? '')) ? (raw ?? '') : '';
}

function plusValueOf(key: string): number {
  return PLUS_LEVELS.find((p) => p.key === key)?.value ?? 0;
}

function tierFor(value: number): string {
  if (value >= 100) return '+★';
  if (value >= 50) return '+50';
  if (value >= 25) return '+25';
  return '';
}

/** The rule the source prints: +25 counts a rank-D-or-lower parent as C, +50 a
 *  B-or-lower one as A and +★ an S-or-lower one as SS. */
function effectiveRank(m: Monster, plus: number): string {
  const base = RANKS.indexOf(m.rank);
  const floor =
    plus >= 100
      ? RANKS.indexOf('SS')
      : plus >= 50
        ? RANKS.indexOf('A')
        : plus >= 25
          ? RANKS.indexOf('C')
          : base;
  return RANKS[Math.max(base, floor)];
}

function traitName(jp: string): string {
  const label = esc(traitEn(jp) ?? jp);
  return TRAIT_DETAIL_BY_JP.has(jp) ? `<a href="${traitHref(jp)}">${label}</a>` : label;
}

function plusTraitsHtml(m: Monster, plus: number): string {
  if (!m.traits.plus.length) return '';
  const reached = tierFor(plus);
  const on = (tier: string): boolean =>
    reached !== '' && PLUS_TIERS.indexOf(tier) <= PLUS_TIERS.indexOf(reached);
  return `<div class="small" style="margin-top:6px">
    <span class="muted">Plus traits</span>
    ${m.traits.plus
      .map(
        (p) => `<span class="${on(p.tier) ? '' : 'muted'}"><span class="badge ${on(p.tier) ? 'tag-gold' : ''}">${esc(p.tier)}</span> ${traitName(p.name)}</span>`,
      )
      .join(' · ')}
  </div>`;
}

function sizeTraitsHtml(m: Monster): string {
  if (!m.traits.size.length) return '';
  const own = m.size === 'Super G' ? '超G' : m.size;
  return `<div class="small" style="margin-top:4px">
    <span class="muted">Size traits</span>
    ${m.traits.size
      .map(
        (t) => `<span class="${t.size === own ? '' : 'muted'}"><span class="badge size">${esc(t.size)}</span> ${traitName(t.name)}</span>`,
      )
      .join(' · ')}
  </div>`;
}

/** Rank, 位階 and the traits a monster unlocks at the plus value its parents add up to. */
function loadoutHtml(m: Monster, plus: number): string {
  const eff = effectiveRank(m, plus);
  const tier = tierFor(plus);
  const shift = tier && eff !== m.rank ? ` · at ${esc(tier)} counts as ${rankBadge(eff)}` : '';
  return `<div class="small" style="margin-top:8px">
    Rank ${rankBadge(m.rank)} · <span class="muted">位階 ${rankNo(m)}</span>${shift}
  </div>${plusTraitsHtml(m, plus)}${sizeTraitsHtml(m)}`;
}

/* ------------------------------------------------------------ special recipes */

interface PairRecipe {
  result: Monster;
  recipe: BreedRecipe;
  ids: string[];
}

/** A calculator slot: a named monster, or the whole family a family recipe accepts
 *  (“Any Dragon”). */
interface ParentRef {
  m?: Monster;
  family?: string;
}

/** Two-monster recipes the calculator matches pairs against, derived once from the
 *  shared recipe index instead of rescanning every monster on each keystroke. */
const PAIR_RECIPES: PairRecipe[] = RECIPES.flatMap(({ result, recipe }) => {
  if (recipe.size !== 2) return [];
  if (recipe.ingredients.length === 2 && recipe.ingredients.every((i) => i.id)) {
    return [{ result, recipe, ids: recipe.ingredients.map((i) => i.id as string) }];
  }
  const only = recipe.ingredients[0];
  if (recipe.ingredients.length === 1 && only?.id && recipe.family) {
    return [{ result, recipe, ids: [only.id] }];
  }
  return [];
});

function fourBodyMatches(a: Monster, b: Monster): RecipeEntry[] {
  return fourMonsterRecipes(a, b);
}

function specialMatches(a: ParentRef, b: ParentRef): PairRecipe[] {
  const famOf = (p: ParentRef): string | undefined => p.family ?? p.m?.family;
  return PAIR_RECIPES.filter(({ recipe, ids }) => {
    if (recipe.family) {
      return (
        (ids[0] === a.m?.id && famOf(b) === recipe.family) ||
        (ids[0] === b.m?.id && famOf(a) === recipe.family)
      );
    }
    return (ids[0] === a.m?.id && ids[1] === b.m?.id) || (ids[0] === b.m?.id && ids[1] === a.m?.id);
  });
}

/* ------------------------------------------------------------ rank synthesis */

interface Candidate {
  m: Monster;
  note: string;
}

function rankCandidates(a: Monster, b: Monster): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  const push = (m: Monster | undefined, note: string): void => {
    if (!m || seen.has(m.id)) return;
    seen.add(m.id);
    out.push({ m, note });
  };
  const hi = Math.max(rankNo(a), rankNo(b));
  const lo = Math.min(rankNo(a), rankNo(b));

  if (a.family === b.family) {
    push(nextInFamily(a.family, hi), `Next ${a.family} monster above rank value ${hi}.`);
    return out;
  }

  if (a.family === '???' || b.family === '???') {
    if (a.family === '???') push(a, 'The ??? parent is carried into the candidates.');
    if (b.family === '???') push(b, 'The ??? parent is carried into the candidates.');
    const other = a.family === '???' ? b : a;
    push(
      topInFamily(other.family),
      `Highest ${other.family} monster rank synthesis can make.`,
    );
    return out;
  }

  push(nextInFamily(a.family, hi), `Next ${a.family} monster above rank value ${hi}.`);
  push(nextInFamily(b.family, hi), `Next ${b.family} monster above rank value ${hi}.`);
  const crossed = resultFor(a.family, b.family);
  if (crossed) {
    push(
      nextInFamily(crossed, lo),
      `${a.family} × ${b.family} adds a ${crossed} candidate above the lower rank value ${lo}.`,
    );
  }
  return out;
}

/* ------------------------------------------------------------ rendering */

function resolveMonster(value: string): Monster | undefined {
  const q = value.trim().toLowerCase();
  if (!q) return undefined;
  return (
    MONSTERS.find((m) => m.id.toLowerCase() === q) ??
    MONSTERS.find((m) => m.name.toLowerCase() === q) ??
    MONSTERS.find((m) => m.jp === value.trim())
  );
}

/** “Any Dragon” in a parent field means the whole family, the way a family recipe
 *  (種族系統配合) reads. A bare family name stays a monster, because “Slime” is both. */
function resolveFamily(value: string): string | undefined {
  const match = /^any\s+(.+)$/i.exec(value.trim());
  if (!match) return undefined;
  const q = match[1].trim().toLowerCase();
  return FAMILIES.find((f) => f.toLowerCase() === q);
}

function resolveParent(value: string): ParentRef | undefined {
  const m = resolveMonster(value);
  if (m) return { m };
  const family = resolveFamily(value);
  return family ? { family } : undefined;
}

/** A family carried in the URL (`bf=Dragon`) only counts when it is a real family. */
function familyRef(name: string | null): ParentRef | undefined {
  const family = FAMILIES.find((f) => f === name);
  return family ? { family } : undefined;
}

/* ------------------------------------------------------------ comboboxes */

/** One row of a parent combobox: a named monster, or the “Any <family>” wildcard a
 *  family recipe accepts. */
interface ComboItem {
  value: string;
  label: string;
  m?: Monster;
  family?: string;
}

const COMBO_ITEMS: ComboItem[] = [
  ...[...MONSTERS]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((m) => ({ value: m.name, label: m.name, m })),
  ...FAMILIES.map((family) => ({ value: `Any ${family}`, label: `Any ${family}`, family })),
];

/** Up to 40 options, filtered on the English and Japanese names (and the “Any X”
 *  wildcards). An empty box lists the A–Z head of the dex so the list is never blank. */
function comboMatches(raw: string, limit = 40): ComboItem[] {
  const q = raw.trim().toLowerCase();
  if (!q) return COMBO_ITEMS.slice(0, 30);
  const out: ComboItem[] = [];
  for (const item of COMBO_ITEMS) {
    const hay = item.m ? `${item.m.name}\n${item.m.jp}`.toLowerCase() : item.label.toLowerCase();
    if (hay.includes(q)) out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

function comboItemHtml(item: ComboItem): string {
  const meta = item.m
    ? `${rankBadge(item.m.rank)} <span class="small muted">${rankNo(item.m)}</span>`
    : famBadge(item.family ?? '');
  const label = item.m
    ? `<span class="combo-name">${esc(item.m.name)}</span><span class="jp">${esc(item.m.jp)}</span>`
    : `<span class="combo-name">Any ${esc(item.family ?? '')}</span><span class="jp">family parent</span>`;
  return `<button type="button" class="combo-item" role="option" data-value="${esc(item.value)}">
    ${item.m ? `<img src="${iconSrc(item.m.icon)}" alt="" width="26" height="26" loading="lazy" />` : '<span class="combo-dot" aria-hidden="true">?</span>'}
    ${label}
    <span class="combo-meta">${meta}</span>
  </button>`;
}

/** A text field with a live, keyboard-driven suggestion list underneath. */
function comboInput(id: string, value: string, placeholder: string): string {
  return `<div class="combo">
    <input class="field" id="${id}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="${id}List" placeholder="${esc(placeholder)}" value="${esc(value)}" />
    <div class="combo-list" id="${id}List" role="listbox" hidden></div>
  </div>`;
}

/** Turns a comboInput into a working combobox: live filtering, family wildcards,
 *  arrow keys, Enter to pick, Escape to close and click to choose. The chosen value
 *  lands in the field and fires a normal `change`, so the page's own listeners run. */
function attachCombo(input: HTMLInputElement): void {
  const list = document.getElementById(`${input.id}List`);
  if (!list) return;
  let active = -1;

  const close = (): void => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    active = -1;
  };

  const options = (): HTMLElement[] => Array.from(list.querySelectorAll<HTMLElement>('.combo-item'));

  const choose = (value: string): void => {
    input.value = value;
    close();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const open = (): void => {
    const items = comboMatches(input.value);
    list.innerHTML = items.length
      ? items.map(comboItemHtml).join('')
      : '<p class="small muted" style="margin:6px 8px">No monster matches that name.</p>';
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    active = -1;
  };

  input.addEventListener('focus', open);
  input.addEventListener('input', open);
  input.addEventListener('keydown', (ev) => {
    const rows = options();
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      if (list.hidden) {
        open();
        return;
      }
      if (!rows.length) return;
      ev.preventDefault();
      active = (active + (ev.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      rows.forEach((row, i) => row.classList.toggle('active', i === active));
      rows[active]?.scrollIntoView({ block: 'nearest' });
    } else if (ev.key === 'Enter' && !list.hidden && active >= 0) {
      ev.preventDefault();
      choose(rows[active]?.dataset.value ?? input.value);
    } else if (ev.key === 'Escape') {
      close();
    }
  });
  // mousedown would blur the input before the click lands; keep the list open.
  list.addEventListener('mousedown', (ev) => ev.preventDefault());
  list.addEventListener('click', (ev) => {
    const row = (ev.target as HTMLElement).closest<HTMLElement>('.combo-item');
    if (row) choose(row.dataset.value ?? '');
  });
  input.addEventListener('blur', () => window.setTimeout(close, 120));
}

function parentField(
  id: string,
  label: string,
  value: string,
  placeholder: string,
  plusId: string,
  plusKey: string,
): string {
  return `<div class="combo-field">
    <label class="small muted" for="${id}">${label}</label>
    ${comboInput(id, value, placeholder)}
    <select class="field" id="${plusId}" aria-label="${esc(label)} plus value">${plusOptions(plusKey)}</select>
  </div>`;
}

function parentCard(p: ParentRef, plus = 0): string {
  if (!p.m) {
    return `<div class="card" style="margin:0;padding:12px 14px">
      <strong>Any ${esc(p.family ?? '')}</strong> ${famBadge(p.family ?? '')}
      <div class="small muted" style="margin-top:8px">
        Family parent — any member of this family fills this slot.
      </div>
    </div>`;
  }
  const m = p.m;
  const eff = effectiveRank(m, plus);
  const tier = tierFor(plus);
  const shift = tier && eff !== m.rank ? ` → at ${esc(tier)} counts as ${rankBadge(eff)}` : '';
  return `<div class="card" style="margin:0;padding:12px 14px">
    ${miniMon(m)}
    <div class="small muted" style="margin-top:8px">
      Rank value <strong>${rankNo(m)}</strong> · ${famBadge(m.family)} · ${rankBadge(m.rank)}${shift}
      ${m.breed?.rankSynth ? '' : '<span class="badge tag-red">Not made by rank synthesis</span>'}
    </div>
  </div>`;
}

function familyResultHtml(wild: ParentRef, other: ParentRef): string {
  const family = wild.family ?? '';
  const members = MONSTERS.filter((m) => m.family === family && m.id !== other.m?.id).slice(0, 12);
  return `<div class="card" style="margin-bottom:10px">
    <div class="small"><strong>Any ${esc(family)}</strong> · family parent</div>
    <p class="small muted" style="margin:8px 0">
      Rank values (位階) belong to individual monsters, so rank synthesis needs two named parents.
      Pick a specific ${esc(family)} below to see the ladder candidates.
    </p>
    <div class="badge-list">${members.map(miniMon).join('')}</div>
  </div>`;
}

function resultsHtml(a: ParentRef, b: ParentRef, plus = 0): string {
  const special = specialMatches(a, b);
  const blocks: string[] = [];

  if (special.length) {
    blocks.push(`<div class="notice info"><p><strong>Special synthesis.</strong> These two monsters match a recipe the source records.</p></div>
      ${special
        .map(
          ({ result, recipe }) => `<div class="card" style="margin-bottom:10px">
            ${recipeHtml(recipe, result)}${loadoutHtml(result, plus)}
          </div>`,
        )
        .join('')}`);
  }

  if (!a.m || !b.m) {
    // One slot holds a family rather than a monster: only printed recipes can answer,
    // because rank synthesis reads each parent's own rank value.
    blocks.push(familyResultHtml(a.m ? b : a, a.m ? a : b));
    return blocks.join('');
  }

  const ma = a.m;
  const mb = b.m;

  if (ma.id === mb.id) {
    blocks.push(`<div class="card" style="margin-bottom:10px">
      <div class="recipe">
        <div class="recipe-parts">${miniMon(ma)}<span class="muted">＋</span>${miniMon(mb)}</div>
        <div class="recipe-arrow" aria-hidden="true">↓</div>
        <div class="recipe-result">${miniMon(ma)}</div>
        <div class="small muted">Same species · the same monster comes back</div>
      </div>${loadoutHtml(ma, plus)}
    </div>`);
  } else {
    const candidates = rankCandidates(ma, mb);
    const gapFamily =
      ma.family === mb.family ? ma.family : rankNo(ma) >= rankNo(mb) ? ma.family : mb.family;
    blocks.push(
      candidates.length
        ? `<div class="notice info"><p><strong>Rank synthesis (位階配合).</strong> The parents’ rank values select these candidates.</p></div>
           <div class="grid cols-2">
             ${candidates
               .map(
                 ({ m, note }) => `<div class="card" style="margin:0;padding:12px 14px">
                   ${miniMon(m)}
                   <div class="small muted" style="margin-top:8px">${esc(note)} Rank value ${rankNo(m)}.</div>
                   ${loadoutHtml(m, plus)}
                 </div>`,
               )
               .join('')}
           </div>`
        : `<div class="notice"><p><strong>No rank-synthesis result.</strong> The ${esc(gapFamily)} rank ladder stops at
             <strong>${esc(topInFamily(gapFamily)?.name ?? '—')}</strong>, or the monster is above its family’s cap.
             Only a special, four-monster or rebirth route leads further.</p></div>`,
    );
  }

  const four = fourBodyMatches(ma, mb);
  if (four.length) {
    blocks.push(`<div class="notice info"><p><strong>Four-monster recipe.</strong> These two are ingredients in a
      recipe that also needs the other grandparents listed below.</p></div>
      ${four
        .map(
          ({ result, recipe }) => `<div class="card" style="margin-bottom:10px">${recipeHtml(recipe, result)}${loadoutHtml(result, plus)}</div>`,
        )
        .join('')}`);
  }

  return blocks.join('');
}

/* ------------------------------------------------------------ four-monster recipes */

function fourResultHtml(mons: (Monster | undefined)[]): string {
  if (mons.some((m) => !m)) {
    return `<p class="muted small">Name all four grandparents to check them against the printed four-monster recipes.</p>`;
  }
  const found = fourMonsterRecipeFor(mons);
  if (!found.length) {
    return `<div class="notice"><p><strong>No printed four-monster recipe.</strong> No recipe the source records takes
      exactly these four grandparents. A recipe only counts when every grandparent is the recorded monster, repeated
      as often as the recipe repeats it.</p></div>`;
  }
  return `<div class="notice info"><p><strong>Four-monster recipe (4体配合).</strong> These four grandparents match a recipe
    the source records.</p></div>
    ${found
      .map(({ result, recipe }) => `<div class="card" style="margin-bottom:10px">${recipeHtml(recipe, result)}</div>`)
      .join('')}`;
}

function fourInputs(mons: (Monster | undefined)[]): string {
  return ['First grandparent', 'Second grandparent', 'Third grandparent', 'Fourth grandparent']
    .map(
      (label, i) => `<div class="combo-field">
        <label class="small muted" for="four${'ABCD'[i]}">${label}</label>
        ${comboInput(`four${'ABCD'[i]}`, mons[i]?.name ?? '', 'Name or Japanese name…')}
      </div>`,
    )
    .join('');
}

function plusOptions(selected: string): string {
  return PLUS_LEVELS.map(
    (p) => `<option value="${p.key}" ${p.key === selected ? 'selected' : ''}>${p.label}</option>`,
  ).join('');
}

function childPicker(): string {
  const list = MONSTERS.filter(
    (m) => (m.breed?.recipes.length ?? 0) > 0 || rankParentWindow(m) !== null,
  ).sort((a, b) => rankNo(a) - rankNo(b) || a.name.localeCompare(b.name));
  return `<div class="grid cols-2" style="align-items:end">
    <label class="small muted" style="display:grid;gap:4px">
      Filter the child list
      <input class="field" id="childFilter" autocomplete="off" placeholder="Name or Japanese name…" />
    </label>
    <label class="small muted" style="display:grid;gap:4px">
      Child specimen to make
      <select class="field" id="childPick">
        ${list
          .map(
            (m) =>
              `<option value="${esc(m.id)}">${esc(m.name)} — ${esc(m.rank)}${
                m.breed?.recipes.length ? ' · printed recipe' : ''
              }${rankParentWindow(m) ? ' · rank synthesis' : ''}</option>`,
          )
          .join('')}
      </select>
    </label>
  </div>
  <p class="small muted" style="margin:8px 0 0">
    Pick a child and the calculator fills the parents it can derive from the data: the printed two-monster recipe,
    the family recipe (with its “Any &lt;family&gt;” parent), the four grandparents of a 4体配合, or a rank-synthesis
    pair whose higher parent sits in the child’s rank-value window.
  </p>`;
}

function isRebirth(m: Monster): boolean {
  return Boolean(m.obtain.rebirth || m.obtain.other === 'Rebirth monster');
}

function rebirthTable(): string {
  const list = MONSTERS.filter(isRebirth).sort((a, b) => (a.no ?? 9999) - (b.no ?? 9999));
  return `<div class="table-wrap">
    <table class="data" style="font-size:13px">
      <thead><tr><th>Rebirth monster</th><th>Rebirth of</th><th>Location</th></tr></thead>
      <tbody>
        ${list
          .map((m) => {
            const rb = m.obtain.rebirth;
            const of = rb
              ? (() => {
                  const base = MONSTERS.find((x) => x.name === rb.of || x.jp === rb.of);
                  return base ? miniMon(base) : `<span class="badge tag">${esc(rb.of)}</span>`;
                })()
              : '<span class="muted">Not recorded on the source page</span>';
            const where = rb?.where
              ? esc(rb.where)
              : '<span class="muted">Location not recorded on the source page</span>';
            return `<tr><td>${miniMon(m)}</td><td>${of}</td><td class="small">${where}</td></tr>`;
          })
          .join('')}
      </tbody>
    </table>
  </div>`;
}

export function render(params: URLSearchParams): Page {
  const a = resolveParent(params.get('a') ?? '') ?? familyRef(params.get('af'));
  const b = resolveParent(params.get('b') ?? '') ?? familyRef(params.get('bf'));
  const plusAKey = plusKeyOf(params.get('pa'));
  const plusBKey = plusKeyOf(params.get('pb'));
  const pairPlus = plusValueOf(plusAKey) + plusValueOf(plusBKey);
  const picked =
    resolveMonster(params.get('r') ?? '') ??
    MONSTERS.find((m) => m.name === 'Killing Machine 2' && m.breed?.recipes.length) ??
    MONSTERS.find((m) => (m.breed?.recipes.length ?? 0) > 0);

  const initialOut =
    a && b
      ? resultsHtml(a, b, pairPlus)
      : `<p class="muted small">Name two monsters — or pick them from the list — to see what the pair produces.</p>`;
  const fourInit = (params.get('four') ?? '')
    .split(',')
    .filter(Boolean)
    .map((id) => resolveMonster(id));
  const four = [0, 1, 2, 3].map((i) => fourInit[i]);
  const initialFour = fourResultHtml(four);
  const initialRecipe = picked
    ? picked.breed?.recipes.map((r) => `<div class="card" style="margin-bottom:10px">${recipeHtml(r, picked)}</div>`).join('') ??
      ''
    : '';

  return {
    title: 'Synthesis',
    html: `
      <nav class="breadcrumb"><a href="#/">Home</a><span class="sep">/</span><span>Synthesis</span></nav>
      <div class="page-head">
        <h1>Synthesis</h1>
        <p class="lede">
          The ranch’s synthesis altar fuses two monsters into one. The pair of families decides which family the
          child belongs to; the parents’ hidden rank values (位階) then select the monster of that family.
        </p>
      </div>

      <section class="card">
        <div class="card-head"><h2>Two-monster calculator</h2><span class="muted small">位階配合 · 特殊配合</span></div>
        <div class="grid cols-2">
          ${parentField('parentA', 'First parent', a?.m?.name ?? '', 'Name or Japanese name…', 'plusA', plusAKey)}
          ${parentField('parentB', 'Second parent', b?.m?.name ?? (b?.family ? `Any ${b.family}` : ''), 'Name, or “Any Dragon”…', 'plusB', plusBKey)}
        </div>
        <div id="breedParents" class="grid cols-2" style="margin-top:12px">
          ${a ? parentCard(a, plusValueOf(plusAKey)) : ''}${b ? parentCard(b, plusValueOf(plusBKey)) : ''}
        </div>
        <div id="breedResult" style="margin-top:14px">${initialOut}</div>
        <p class="small muted" style="margin:12px 0 0">
          Rank values are the <span lang="ja">位階No.</span> printed on every monster page (and equal to the dex
          order). A pair of the same species returns that species; a pair in one family climbs to the next monster
          the source marks as rank-synthesisable. At <strong>+25</strong> a rank D-or-lower parent counts as C,
          <strong>+50</strong> pushes a B-or-lower parent to A and <strong>+★</strong> turns an S-or-lower parent into
          SS, which changes its rank value. The plus selects above apply that printed rule to each parent and add
          the two values up for the result: its rank, its 位階 and the traits it reaches at +25 / +50 / +★ and by
          body size. The ladder windows themselves still use the base rank values.
        </p>
        <p class="small muted" style="margin:8px 0 0">
          Each parent field is a combobox: type to filter the 908 monsters on their English or Japanese name, then
          use the arrow keys and Enter (or click) to pick one. A family recipe (種族系統配合) opens here with the
          second parent already set to <em>Any &lt;family&gt;</em>, which stands for any monster of that family.
          Picking a child under <a href="#child-picker">Make a chosen child</a> fills both parents for you.
        </p>
      </section>

      <section class="card">
        <div class="card-head"><h2>Four-monster calculator</h2><span class="muted small">4体配合</span></div>
        <div class="grid cols-2">${fourInputs(four)}</div>
        <div id="fourResult" style="margin-top:14px">${initialFour}</div>
        <p class="small muted" style="margin:12px 0 0">
          A four-monster recipe takes all four grandparents at once, not two. Feed the same name twice where the
          recipe prints it twice — <em>Ghost ×4</em> means four Ghosts, <em>Mischievous Mole ×2 + Oni Clubber ×2</em>
          means both pairs. Opening a recipe from a monster page fills these fields in.
        </p>
      </section>

      <section class="card" id="child-picker">
        <div class="card-head"><h2>Make a chosen child</h2><span class="muted small">特殊配合 · 4体配合 · 位階配合</span></div>
        ${childPicker()}
        <div id="childOut" style="margin-top:12px">${initialRecipe}</div>
        <p class="small muted" style="margin:12px 0 0">
          Every recipe shown is printed on the page of the monster it creates. A family chip means any monster of
          that family works as the other parent (種族系統配合). Four-monster recipes need all four grandparents,
          not just the two parents. Choosing a child writes its route straight into the calculators above.
        </p>
      </section>

      <section class="card">
        <div class="card-head"><h2>Rebirth monsters</h2><span class="muted small">転生モンスター · ${MONSTERS.filter(isRebirth).length} records</span></div>
        ${rebirthTable()}
        <p class="small muted" style="margin:12px 0 0">
          A rebirth monster appears where its base monster is defeated under the recorded condition. The source page
          carries a location line for 15 of these records; the four without one are marked here instead of guessing.
        </p>
      </section>

      <section class="card">
        <div class="card-head"><h2>Family combinations</h2><span class="muted small">Third candidate, by family</span></div>
        <div class="table-wrap">
          <table class="data">
            <thead><tr><th>Third candidate family</th><th>Parent pair</th></tr></thead>
            <tbody>
              ${COMBOS.map(
                ([child, x, y]) => `<tr>
                  <td>${famBadge(child)}</td>
                  <td>${famBadge(x)} <span class="muted small">×</span> ${famBadge(y)}</td>
                </tr>`,
              ).join('')}
            </tbody>
          </table>
        </div>
        <p class="small muted" style="margin-top:10px;margin-bottom:0">
          Two different families also add one candidate from each parent’s own family, above the higher rank value.
          The ??? family cannot be produced by rank synthesis — those monsters only come from special recipes,
          events or boss encounters.
        </p>
      </section>

      <div class="grid cols-2">
        <section class="card">
          <div class="card-head"><h2>Plus values</h2></div>
          <p class="small">
            Each synthesis adds the parents’ plus values. At <strong>+25</strong>, <strong>+50</strong> and
            <strong>+★</strong> a monster unlocks extra traits — the ones marked as plus traits on its record — and
            its effective rank (and therefore its rank value) can rise. Feeding duplicates of the same monster is the
            usual way to push the count up.
          </p>
        </section>
        <section class="card">
          <div class="card-head"><h2>Reading the recipe data</h2></div>
          <p class="small">
            <strong>${MONSTERS.filter((m) => (m.breed?.recipes.length ?? 0) > 0).length}</strong> monsters carry a
            special or four-monster recipe. <strong>${MONSTERS.filter((m) => m.breed?.rankSynth).length}</strong> can
            be produced by rank synthesis, and <strong>${MONSTERS.filter((m) => m.breed?.specialSynth).length}</strong>
            by a special recipe; the rest are scouted, hatched, dropped by bosses or only appear as rebirth monsters.
          </p>
        </section>
      </div>

      <section class="card">
        <div class="card-head"><h2>Rank ladder</h2></div>
        <div class="badge-list">
          ${RANKS.map((r) => `<a class="badge rank rank-${r}" href="#/monsters?rank=${r}" style="padding:4px 10px">${r}</a>`).join('')}
        </div>
        <p class="small muted" style="margin:10px 0 0">
          Rank sets the ceiling. Two high-rank parents still cannot pass their family’s rank-synthesis cap; above it
          you need a special or four-monster recipe.
        </p>
      </section>
    `,
    mount: () => {
      const inputA = document.getElementById('parentA') as HTMLInputElement | null;
      const inputB = document.getElementById('parentB') as HTMLInputElement | null;
      const out = document.getElementById('breedResult');
      const parents = document.getElementById('breedParents');
      if (!inputA || !inputB || !out || !parents) return;

      const fourEls = ['fourA', 'fourB', 'fourC', 'fourD'].map(
        (id) => document.getElementById(id) as HTMLInputElement | null,
      );
      for (const el of [inputA, inputB, ...fourEls]) if (el) attachCombo(el);
      const fourOut = document.getElementById('fourResult');
      const readFour = (): (Monster | undefined)[] => fourEls.map((el) => resolveMonster(el?.value ?? ''));
      const fourIds = (): string[] => {
        const ids = readFour().map((m) => m?.id);
        return ids.every(Boolean) ? (ids as string[]) : [];
      };
      const plusSelA = document.getElementById('plusA') as HTMLSelectElement | null;
      const plusSelB = document.getElementById('plusB') as HTMLSelectElement | null;
      const plusOf = (el: HTMLSelectElement | null): number => plusValueOf(plusKeyOf(el?.value));
      const pairPlus = (): number => plusOf(plusSelA) + plusOf(plusSelB);

      const urlNow = (r?: string): string => {
        const pa = resolveParent(inputA.value);
        const pb = resolveParent(inputB.value);
        // A family parent travels as `af`/`bf` so the URL (and the link from a monster
        // page) still opens with “Any <family>” in the field.
        return hashFor('breeding', {
          a: pa?.m?.id,
          b: pb?.m?.id,
          af: pa?.m ? undefined : pa?.family,
          bf: pb?.m ? undefined : pb?.family,
          pa: plusKeyOf(plusSelA?.value) || undefined,
          pb: plusKeyOf(plusSelB?.value) || undefined,
          four: fourIds().length ? fourIds().join(',') : undefined,
          r: r ?? params.get('r') ?? undefined,
        });
      };

      const paint = (): void => {
        const pa = resolveParent(inputA.value);
        const pb = resolveParent(inputB.value);
        parents.innerHTML = `${pa ? parentCard(pa, plusOf(plusSelA)) : ''}${pb ? parentCard(pb, plusOf(plusSelB)) : ''}`;
        out.innerHTML =
          pa && pb
            ? resultsHtml(pa, pb, pairPlus())
            : '<p class="muted small">Name two monsters — or pick them from the list — to see what the pair produces.</p>';
        history.replaceState(null, '', urlNow());
      };

      const paintFour = (): void => {
        if (!fourOut) return;
        fourOut.innerHTML = fourResultHtml(readFour());
        history.replaceState(null, '', urlNow());
      };
      for (const el of fourEls) {
        el?.addEventListener('change', paintFour);
        el?.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') paintFour();
        });
      }
      inputA.addEventListener('change', paint);
      inputB.addEventListener('change', paint);
      plusSelA?.addEventListener('change', paint);
      plusSelB?.addEventListener('change', paint);
      inputA.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') paint();
      });
      inputB.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') paint();
      });

      const pick = document.getElementById('childPick') as HTMLSelectElement | null;
      const childOut = document.getElementById('childOut');
      const childFilter = document.getElementById('childFilter') as HTMLInputElement | null;
      if (pick && childOut) {
        if (picked) pick.value = picked.id;
        const childOptions = Array.from(pick.options).map((o) => ({
          value: o.value,
          text: o.textContent ?? '',
        }));
        childFilter?.addEventListener('input', () => {
          const q = childFilter.value.trim().toLowerCase();
          const keep = pick.value;
          pick.innerHTML = childOptions
            .filter((o) => !q || o.text.toLowerCase().includes(q))
            .map((o) => `<option value="${esc(o.value)}">${esc(o.text)}</option>`)
            .join('');
          pick.value = childOptions.some((o) => o.value === keep) ? keep : '';
        });

        /** Fills the calculator from the first route the data gives for a child: a
         *  printed recipe, or the rank-value window of a same-family pair. Returns the
         *  line printed under the recipes so the source of the fill is never implied. */
        const fillParents = (m: Monster): string => {
          // Only one route is written per choice, so drop whatever the other calculator
          // still holds from a previous child.
          fourEls.forEach((el) => {
            if (el) el.value = '';
          });
          const r = m.breed?.recipes?.[0];
          if (r?.size === 4) {
            const ids = r.ingredients.map((i) => i.id).filter((x): x is string => Boolean(x));
            fourEls.forEach((el, i) => {
              if (el) el.value = ids[i] ?? '';
            });
            inputA.value = '';
            inputB.value = '';
            return 'Filled the four grandparents from the printed 4体配合 recipe.';
          }
          if (r?.size === 2) {
            const ids = [...new Set(r.ingredients.map((i) => i.id).filter((x): x is string => Boolean(x)))];
            const first = MONSTERS.find((x) => x.id === ids[0]);
            inputA.value = first?.name ?? '';
            if (r.family) {
              inputB.value = `Any ${r.family}`;
            } else {
              inputB.value = MONSTERS.find((x) => x.id === ids[1])?.name ?? '';
            }
            return `Filled the parents from the printed ${r.family ? 'family' : 'two-monster'} recipe.`;
          }
          const win = rankParentWindow(m);
          if (win) {
            const hi = win.monsters[win.monsters.length - 1];
            const other =
              win.monsters.filter((x) => x.id !== hi.id).pop() ??
              MONSTERS.filter((x) => x.family === hi.family && x.id !== hi.id && rankNo(x) <= rankNo(hi)).pop() ??
              MONSTERS.filter((x) => x.family !== hi.family && x.family !== '???' && rankNo(x) <= rankNo(hi)).pop();
            inputA.value = hi.name;
            inputB.value = other?.name ?? '';
            const band =
              win.min === win.max
                ? `a rank value of ${win.min}`
                : `a rank value between ${win.min} and ${win.max}`;
            return `No printed recipe: filled a rank-synthesis pair whose higher parent has ${band}.`;
          }
          return 'No printed recipe and no rank-value window are recorded for this monster.';
        };

        pick.addEventListener('change', () => {
          const m = resolveMonster(pick.value);
          if (!m) {
            childOut.innerHTML = '';
            return;
          }
          const note = fillParents(m);
          childOut.innerHTML = `${(m.breed?.recipes ?? [])
            .map((r) => `<div class="card" style="margin-bottom:10px">${recipeHtml(r, m)}</div>`)
            .join('')}<p class="small muted" style="margin:0">${esc(note)}</p>`;
          paint();
          paintFour();
          history.replaceState(null, '', urlNow(m.id));
        });
      }
    },
  };
}
