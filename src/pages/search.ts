import type { Page } from '../app';
import { esc, hashFor, iconSrc } from '../lib';
import { KIND_LABEL, KIND_TITLE, searchAll } from '../search';
import type { SearchHit } from '../search';

function hitRow(hit: SearchHit): string {
  return `<a class="hit" href="${hit.href}">
    ${hit.icon ? `<img src="${iconSrc(hit.icon)}" alt="" width="28" height="28" loading="lazy" />` : ''}
    <span class="hit-body">
      <span class="hit-title">
        <strong>${esc(hit.title)}</strong>
        ${hit.jp && hit.jp !== hit.title ? `<span class="jp">${esc(hit.jp)}</span>` : ''}
      </span>
      ${hit.meta ? `<span class="hit-meta">${esc(hit.meta)}</span>` : ''}
      ${hit.detail ? `<span class="hit-detail">${esc(hit.detail)}</span>` : ''}
    </span>
    <span class="badge tag">${esc(KIND_LABEL[hit.kind])}</span>
  </a>`;
}

export function render(params: URLSearchParams): Page {
  const q = (params.get('q') ?? '').trim();
  const groups = q ? searchAll(q, 50) : [];
  const total = groups.reduce((n, g) => n + g.hits.length, 0);

  return {
    title: q ? `Search “${q}”` : 'Search',
    html: `
      <nav class="breadcrumb"><a href="#/">Home</a><span class="sep">/</span><span>Search</span></nav>
      <div class="page-head">
        <h1>Search</h1>
        <p class="lede">
          One index over the whole compendium: monsters, skill sets, spells and abilities, traits, items, weapons and
          alchemy keys. Matches are checked against the English name, the Japanese source name and the record’s own
          text. Everything is searched locally, with the network off.
        </p>
      </div>

      <form class="filters" id="searchPageForm" role="search">
        <div class="filter-row">
          <span class="label">Term</span>
          <input id="searchPageInput" class="field" type="search" value="${esc(q)}"
            placeholder="Monster, skill set, ability, trait, item, weapon or key…"
            aria-label="Search the compendium" autofocus style="flex:1;min-width:260px" />
          <button class="btn primary" type="submit">Search</button>
        </div>
      </form>

      ${
        q
          ? `<div class="result-count">
              <span>${total} result${total === 1 ? '' : 's'} for “${esc(q)}”</span>
              <span>${groups.length ? groups.map((g) => `${esc(KIND_TITLE[g.kind])} ${g.hits.length}`).join(' · ') : 'Nothing matched'}</span>
            </div>`
          : `<div class="notice info"><p>Type a term above, or use the search box in the header from any page.</p></div>`
      }

      ${
        q && !total
          ? `<div class="empty">
              No record matches “${esc(q)}”. Try an English or Japanese name, or a word from an effect
              (for example <em>Frizz</em>, <em>revive</em>, <em>sword</em>).
            </div>`
          : ''
      }

      ${groups
        .map(
          (group) => `<section class="card">
            <div class="card-head">
              <h2>${esc(KIND_TITLE[group.kind])}</h2>
              <span class="muted small">${group.hits.length}${group.hits.length === 50 ? '+' : ''} result${group.hits.length === 1 ? '' : 's'}</span>
            </div>
            <div class="hit-list">${group.hits.map(hitRow).join('')}</div>
          </section>`,
        )
        .join('')}
    `,
    mount: () => {
      const form = document.getElementById('searchPageForm') as HTMLFormElement | null;
      const input = document.getElementById('searchPageInput') as HTMLInputElement | null;
      if (!form || !input) return;
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const term = input.value.trim();
        location.hash = term ? hashFor('search', { q: term }) : '#/search';
        input.focus();
      });
    },
  };
}
