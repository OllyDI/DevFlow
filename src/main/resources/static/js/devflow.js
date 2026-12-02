document.querySelectorAll('.dropdown').forEach((menu) => {
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
});

const filterToggle = document.querySelector('.filter-toggle');
if (filterToggle) {
  const filters = document.getElementById(filterToggle.getAttribute('aria-controls'));
  function setFiltersOpen(open) {
    filters.hidden = !open;
    filterToggle.setAttribute('aria-expanded', String(open));
  }
  filterToggle.hidden = false;
  setFiltersOpen(false);
  filterToggle.addEventListener('click', () => setFiltersOpen(filters.hidden));
  filters.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setFiltersOpen(false);
      filterToggle.focus();
    }
  });
}

const workPanel = document.querySelector('.work-panel');
if (workPanel) {
  const scrollKey = 'devflow:work-scroll';

  function rememberScroll(destination) {
    if (destination.origin !== location.origin || destination.pathname !== location.pathname || destination.hash) return;
    try {
      sessionStorage.setItem(scrollKey, JSON.stringify({ destination: destination.href, top: window.scrollY }));
    } catch {
      // Keep query navigation available when browser storage is disabled.
    }
  }

  workPanel.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]');
    if (!link || link.target || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    rememberScroll(new URL(link.href));
  });

  workPanel.addEventListener('submit', (event) => {
    const form = event.target;
    if (event.defaultPrevented || form.method !== 'get' || form.target) return;
    const destination = new URL(form.action);
    destination.search = new URLSearchParams(new FormData(form)).toString();
    rememberScroll(destination);
  });

  try {
    const pending = sessionStorage.getItem(scrollKey);
    if (pending !== null) {
      sessionStorage.removeItem(scrollKey);
      const { destination, top } = JSON.parse(pending);
      if (destination === location.href && Number.isFinite(top)) {
        requestAnimationFrame(() => window.scrollTo(0, top));
      }
    }
  } catch {
    // The page can still open through its regular GET links.
  }
}

const taskSearch = document.querySelector('[data-task-live-search]');
if (taskSearch) {
  const input = taskSearch.querySelector('input[name="q"]');
  const results = document.querySelector('[data-task-search-results]');
  const status = document.querySelector('[data-task-search-status]');
  let timer;
  let request;
  let composing = false;

  function cancelSearch() {
    clearTimeout(timer);
    request?.abort();
    results.removeAttribute('aria-busy');
  }

  async function refreshResults(url) {
    const controller = new AbortController();
    request = controller;
    results.setAttribute('aria-busy', 'true');
    status.className = 'sr-only';
    status.textContent = '';
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error('Search response failed');
      const markup = new DOMParser().parseFromString(await response.text(), 'text/html');
      const nextResults = markup.querySelector('[data-task-search-results]');
      if (!nextResults) throw new Error('Search results are missing');
      if (controller.signal.aborted) return;

      history.replaceState(history.state, '', url);
      results.replaceChildren(...nextResults.childNodes);
      document.querySelectorAll('[data-search-link]').forEach((link) => {
        const next = markup.querySelector('[data-search-link="' + link.dataset.searchLink + '"]');
        if (next) link.setAttribute('href', next.getAttribute('href'));
      });
      status.textContent = results.querySelector('[data-task-search-count]')?.textContent ?? '';
    } catch {
      if (controller.signal.aborted) return;
      status.className = 'notice error task-search-message';
      status.textContent = '검색 결과를 불러오지 못했습니다. Enter 또는 검색 버튼으로 다시 시도해 주세요.';
    } finally {
      if (request === controller) {
        results.removeAttribute('aria-busy');
        request = undefined;
      }
    }
  }

  function scheduleSearch() {
    cancelSearch();
    if (composing) return;
    const url = new URL(location.href);
    const keyword = input.value.trim();
    if (keyword === (url.searchParams.get('q') || '')) {
      status.className = 'sr-only';
      status.textContent = '';
      return;
    }
    if (keyword) url.searchParams.set('q', keyword);
    else url.searchParams.delete('q');
    url.searchParams.delete('page');
    timer = setTimeout(() => refreshResults(url), 270);
  }

  input.addEventListener('compositionstart', () => {
    composing = true;
    cancelSearch();
  });
  input.addEventListener('compositionend', () => {
    composing = false;
    scheduleSearch();
  });
  input.addEventListener('input', scheduleSearch);
  taskSearch.addEventListener('submit', cancelSearch);
}

const taskAssignment = document.querySelector('[data-task-assignment]');
const taskOwner = taskAssignment?.querySelector('select[name="ownerId"]');
if (taskOwner) {
  const choices = Array.from(taskAssignment.querySelectorAll('input[name="participantIds"]'));
  const empty = taskAssignment.querySelector('[data-task-participants-empty]');

  function syncParticipants() {
    choices.forEach((choice) => {
      const excluded = choice.value === taskOwner.value;
      choice.closest('label').hidden = excluded;
      choice.disabled = excluded;
      if (excluded) choice.checked = false;
    });
    empty.hidden = choices.some((choice) => !choice.disabled);
  }

  syncParticipants();
  taskOwner.addEventListener('change', syncParticipants);
  window.addEventListener('pageshow', syncParticipants);
}

const invite = document.querySelector('[data-invite-prefix]');
if (invite) {
  const input = invite.querySelector('input');
  const error = document.getElementById('invite-error');
  function openInvitation() {
    let url;
    try {
      url = new URL(input.value.trim());
    } catch {
      url = null;
    }
    const prefix = invite.dataset.invitePrefix;
    const token = url?.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : '';
    if (!url || url.origin !== location.origin || url.username || url.password ||
        !/^[A-Za-z0-9_-]+$/.test(token) || url.search || url.hash) {
      input.setAttribute('aria-invalid', 'true');
      error.textContent = '이 DevFlow에서 발급한 초대 링크를 입력해 주세요.';
      input.focus();
      return;
    }
    location.assign(url.pathname);
  }
  invite.querySelector('button').addEventListener('click', openInvitation);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') openInvitation();
  });
  input.addEventListener('input', () => {
    input.removeAttribute('aria-invalid');
    error.textContent = '';
  });
}
