{
document.querySelectorAll('.dropdown').forEach((menu) => {
  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
});

const inboxMenu = document.querySelector('.inbox-menu');
if (inboxMenu) {
  const popup = inboxMenu.querySelector('.inbox-pop');
  function fitInbox() {
    if (!inboxMenu.open) return;
    const top = Math.max(0,popup.getBoundingClientRect().top);
    popup.style.setProperty('--inbox-top',top+'px');
  }
  inboxMenu.addEventListener('toggle',fitInbox);
  window.addEventListener('resize',fitInbox);
  window.addEventListener('scroll',fitInbox,{passive:true});
}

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

if (document.querySelector('.work-panel, .entity-tabs')) {
  const scrollKey = 'devflow:work-scroll';

  function replaceListView(event, destination) {
    if (destination.origin !== location.origin || destination.pathname !== location.pathname || destination.hash) return;
    event.preventDefault();
    try {
      sessionStorage.setItem(scrollKey, JSON.stringify({ destination: destination.href, top: window.scrollY }));
    } catch {
      // Keep query navigation available when browser storage is disabled.
    }
    location.replace(destination.href);
  }

  document.addEventListener('click', (event) => {
    const link = event.target.closest('.work-panel a[href], .entity-tabs a[href]');
    if (!link || link.target || link.hasAttribute('download') || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    replaceListView(event, new URL(link.href));
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!form.closest('.work-panel') || event.defaultPrevented || form.method !== 'get' || form.target) return;
    const destination = new URL(form.action);
    destination.search = new URLSearchParams(new FormData(form, event.submitter)).toString();
    replaceListView(event, destination);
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
  const completion = taskSearch.querySelector('input[name="completion"]');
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

  async function refreshResults(url, { trigger, restoring = false } = {}) {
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

      const restoreFocus = trigger && document.activeElement === trigger;
      if (!restoring && url.href !== location.href) history.replaceState(history.state, '', url);
      results.replaceChildren(...nextResults.childNodes);
      if (restoring) input.value = url.searchParams.get('q') || '';
      const filterQuery=document.querySelector('#work-filters input[name=q]');
      if(filterQuery) filterQuery.value=input.value;
      if (completion) completion.value = url.searchParams.get('completion') || '';
      if (restoreFocus) document.getElementById(trigger.id)?.focus({ preventScroll: true });
      document.querySelectorAll('[data-search-link]').forEach((link) => {
        const next = markup.querySelector('[data-search-link="' + link.dataset.searchLink + '"]');
        if (next) link.setAttribute('href', next.getAttribute('href'));
      });
      status.textContent = results.querySelector('[data-task-search-count]')?.textContent ?? '';
    } catch {
      if (controller.signal.aborted) return;
      if (restoring) {
        location.reload();
        return;
      }
      if (trigger) {
        location.replace(url);
        return;
      }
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
    url.hash = '';
    timer = setTimeout(() => refreshResults(url), 100);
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
  taskSearch.addEventListener('submit', event => {
    cancelSearch();
    if(taskSearch.matches('.my-task-find')) { event.preventDefault(); scheduleSearch(); }
  });
  results.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-task-completion]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    cancelSearch();
    const url = new URL(link.href);
    if (!composing) {
      const keyword = input.value.trim();
      if (keyword) url.searchParams.set('q', keyword);
      else url.searchParams.delete('q');
    }
    refreshResults(url, { trigger: link });
  });
  window.addEventListener('popstate', () => {
    cancelSearch();
    refreshResults(new URL(location.href), { restoring: true });
  });
}

const taskConfiguration = document.querySelector('.task-details');
if (taskConfiguration) {
  const narrowLayout = matchMedia('(max-width: 900px)');
  const sidebar = taskConfiguration.parentElement;
  const summary = document.querySelector('.task-overview-summary');
  function adaptConfiguration() {
    const parent = narrowLayout.matches ? summary : sidebar;
    const focus = taskConfiguration.contains(document.activeElement) ? document.activeElement : null;
    if (taskConfiguration.parentElement !== parent) {
      parent.insertBefore(taskConfiguration, narrowLayout.matches ? null : sidebar.firstElementChild);
      focus?.focus({ preventScroll: true });
    }
    if (!focus && !taskConfiguration.querySelector('[role="alert"]')) {
      taskConfiguration.open = !narrowLayout.matches;
    }
  }
  adaptConfiguration();
  narrowLayout.addEventListener('change', adaptConfiguration);
}

const commentsPanel = document.querySelector('[data-task-comments]');
if (commentsPanel) {
  const taskPath = location.pathname;
  let updatingComments = false;
  let historySearch = location.search;
  let restorePending = false;

  async function refreshComments(destination, { form, trigger, restoring = false } = {}) {
    if (updatingComments) return;
    updatingComments = true;
    commentsPanel.setAttribute('aria-busy', 'true');
    const errorMessage = commentsPanel.querySelector('[data-comment-request-error]');
    errorMessage.hidden = true;
    const url = new URL(destination, location.href);
    url.hash = '';
    const body = form ? new URLSearchParams(new FormData(form)) : null;
    try {
      const response = await fetch(url, body ? { method: 'POST', body } : {});
      if (!response.ok && !(form && response.status === 422)) throw new Error('Comment request failed');
      const markup = new DOMParser().parseFromString(await response.text(), 'text/html');
      const updated = markup.querySelector('[data-task-comments]');
      if (!updated) throw new Error('Comment section is missing');

      const scrollTop = window.scrollY;
      const focused = document.activeElement;
      const keepTriggerFocus = focused === trigger && trigger?.matches(':focus-visible');
      const previousInput = commentsPanel.querySelector('#new-task-comment');
      const nextInput = updated.querySelector('#new-task-comment');
      if (previousInput && nextInput && (!form || !response.ok || previousInput.value !== body.get('body'))) {
        nextInput.value = previousInput.value;
      }
      if (restorePending) return;
      if (response.ok && !restoring) {
        if (form) markMutation();
        const resultUrl = new URL(response.url);
        resultUrl.hash = '';
        if (resultUrl.href !== location.href) {
          history.replaceState(history.state, '', resultUrl);
        }
      }
      historySearch = location.search;
      commentsPanel.replaceChildren(...updated.childNodes);
      if (focused === previousInput) {
        nextInput?.focus({ preventScroll: true });
      } else if (keepTriggerFocus) {
        const replacement = form ? commentsPanel.querySelector('.task-comment-form button[type="submit"]')
          : [...commentsPanel.querySelectorAll('.task-comment-controls a')].find((link) => link.textContent === trigger.textContent);
        (replacement || commentsPanel.querySelector('.task-comment-pages a') || commentsPanel.querySelector('#task-comments-title'))?.focus({ preventScroll: true });
      }
      window.scrollTo({ top: scrollTop, behavior: 'instant' });
    } catch {
      errorMessage.textContent = form ? '댓글 등록 결과를 확인할 수 없습니다. 목록을 확인한 뒤 다시 시도해 주세요.'
        : '댓글을 불러오지 못했습니다. 다시 시도해 주세요.';
      errorMessage.hidden = false;
    } finally {
      commentsPanel.removeAttribute('aria-busy');
      updatingComments = false;
      if (restorePending) {
        restorePending = false;
        refreshComments(location.href, { restoring: true });
      }
    }
  }

  commentsPanel.addEventListener('click', (event) => {
    const link = event.target.closest('.task-comment-controls a');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    refreshComments(link.href, { trigger: link });
  });
  commentsPanel.addEventListener('submit', (event) => {
    if (!event.target.matches('.task-comment-form') || event.defaultPrevented) return;
    event.preventDefault();
    refreshComments(event.target.action, { form: event.target, trigger: event.submitter });
  });
  window.addEventListener('popstate', () => {
    if (location.pathname !== taskPath || location.search === historySearch) return;
    historySearch = location.search;
    if (updatingComments) restorePending = true;
    else refreshComments(location.href, { restoring: true });
  });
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

const quickSort = document.querySelector('.quick-sort');
const sortField = document.querySelector('.filters select[name="sort"]');
const directionField = document.querySelector('.filters select[name="direction"]');
if (quickSort && sortField && directionField) {
  for (const key of sortField.options) {
    const group = document.createElement('optgroup');
    group.label = key.text;
    for (const direction of directionField.options) {
      const option = new Option(key.text + ' · ' + direction.text, key.value + '/' + direction.value);
      group.append(option);
    }
    quickSort.append(group);
  }
  quickSort.value = sortField.value + '/' + directionField.value;
  quickSort.hidden = false;
  quickSort.addEventListener('change', () => {
    const [sort, direction] = quickSort.value.split('/');
    const url = new URL(location.href);
    url.searchParams.set('sort', sort);
    url.searchParams.set('direction', direction);
    url.searchParams.delete('page');
    const search = document.querySelector('#task-query');
    if (search) {
      if (search.value.trim()) url.searchParams.set('q', search.value.trim());
      else url.searchParams.delete('q');
    }
    try {
      sessionStorage.setItem('devflow:work-scroll', JSON.stringify({ destination: url.href, top: scrollY }));
    } catch { /* Sorting also works without browser storage. */ }
    location.replace(url);
  });
}

for (const form of document.querySelectorAll('.global-form,.personal-search')) {
  const header = form.closest('.header-search');
  const input = form.querySelector('input');
  const searchStatus = header?.querySelector('[data-global-search-status]');
  const results = header ? header.querySelector('[data-global-results]') : document.querySelector('main .personal-panel');
  let request;
  let timer;

  function closeSuggestions() {
    clearTimeout(timer);
    request?.abort();
    results.hidden = true;
    if (searchStatus) searchStatus.textContent = '';
  }

  async function search(url) {
    const controller = new AbortController();
    request = controller;
    try {
      const response = await fetch(url, { signal: controller.signal });
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const panel = page.querySelector('main .personal-panel');
      if (!response.ok || !panel) throw Error('Missing results');
      if (controller.signal.aborted) return;
      if (header) {
        const links = [...panel.querySelectorAll('.personal-row')].slice(0, 5).map(row => {
          const link = row.querySelector('h3 a');
          const context = document.createElement('small');
          context.textContent = [...row.querySelectorAll('.personal-meta > *, .state-label')].map(el => el.textContent).join(' · ');
          link.append(context);
          return link;
        });
        const all = document.createElement('a');
        all.href = url;
        all.className = 'all-matches';
        all.textContent = '전체 결과 보기';
        results.replaceChildren(...(links.length ? [...links, all] : [panel.querySelector('.personal-empty')]));
        results.hidden = false;
        if (searchStatus) searchStatus.textContent = links.length
          ? panel.querySelector('h2').textContent : '일치하는 작업이 없습니다.';
      } else {
        results.replaceChildren(...panel.childNodes);
        history.replaceState(history.state, '', url);
      }
    } catch {
      if (controller.signal.aborted) return;
      const message = '검색 결과를 불러오지 못했습니다. 다시 검색해 주세요.';
      results.textContent = message;
      results.hidden = false;
      if (searchStatus) searchStatus.textContent = message;
    }
  }

  function update() {
    clearTimeout(timer);
    request?.abort();
    const q = input.value.trim();
    if (header) {
      results.hidden = true;
      if (searchStatus) searchStatus.textContent = '';
      if (!q) return;
    }
    const url = new URL(form.action);
    if (q) url.searchParams.set('q', q);
    timer = setTimeout(() => search(url), 100);
  }

  input.addEventListener('input', update);
  if (!header) {
    form.addEventListener('submit', event => { event.preventDefault(); update(); });
    continue;
  }
  input.addEventListener('focus', () => {
    if (results.hidden) update();
  });
  header.addEventListener('focusout', event => {
    if (!header.contains(event.relatedTarget)) closeSuggestions();
  });
  document.addEventListener('pointerdown', event => {
    if (!header.contains(event.target)) closeSuggestions();
  });
  header.addEventListener('keydown', event => {
    if (event.isComposing || results.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      input.focus();
      closeSuggestions();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const stops = [input, ...results.querySelectorAll('a')];
      const index = stops.indexOf(document.activeElement);
      event.preventDefault();
      stops[(index + (event.key === 'ArrowDown' ? 1 : -1) + stops.length) % stops.length].focus();
    }
  });
}
const joinFind=document.querySelector('.join-find');
if(joinFind) {
  const cards=[...document.querySelectorAll('.join-grid > article,.join-grid > li')];
  joinFind.hidden=!cards.length;
  joinFind.querySelector('input').addEventListener('input',event=>{
    const q=event.target.value.trim().toLowerCase();
    for(const card of cards)card.hidden=!card.textContent.toLowerCase().includes(q);
    const visible=cards.filter(card=>!card.hidden).length;
    const summary=document.querySelector('.join-match');
    summary.hidden=!q;
    summary.textContent=visible?'검색 결과 '+visible+'건':'일치하는 프로젝트가 없습니다.';
  });
}
document.addEventListener('click',event=>{
  const menu=document.querySelector('.inbox-menu[open]');
  if(menu && !menu.contains(event.target))menu.open=false;
});

const recentList = document.getElementById('dashboard-recent');
if (recentList && recentList.children.length > 5) {
  const toggle = document.querySelector('.recent-toggle');
  const older = Array.from(recentList.children).slice(5);
  function showOlder(expanded) {
    older.forEach(item => { item.hidden = !expanded; });
    toggle.textContent = expanded ? '접기' : '이전 변경 ' + older.length + '건 더 보기';
    toggle.setAttribute('aria-expanded', String(expanded));
  }
  showOlder(false);
  toggle.hidden = false;
  toggle.addEventListener('click', () => showOlder(toggle.getAttribute('aria-expanded') !== 'true'));
}

const inviteTrigger = document.getElementById('open-invite');
const inviteDialog = document.querySelector('dialog[aria-labelledby="invite-dialog-title"]');
if (inviteDialog && typeof inviteDialog.showModal === 'function') {
  const closeLink = inviteDialog.querySelector('[data-close-invite]');
  const openInvite = () => {
    inviteDialog.showModal();
    inviteDialog.querySelector('#invite-email, #issued-invite-link')?.focus();
  };
  if (inviteDialog.open) {
    inviteDialog.close();
    openInvite();
  }
  inviteTrigger?.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openInvite();
  });
  const dismiss = event => {
    event.preventDefault();
    const destination = new URL(closeLink.href);
    if (location.pathname === destination.pathname && location.search === destination.search) {
      inviteDialog.close();
      inviteTrigger?.focus();
    } else {
      destination.hash = 'open-invite';
      location.replace(destination.href);
    }
  };
  closeLink.addEventListener('click', dismiss);
  inviteDialog.addEventListener('cancel', dismiss);
}
const copyInvitation = document.querySelector('[data-copy-invitation]');
if (copyInvitation) {
  copyInvitation.hidden = false;
  copyInvitation.addEventListener('click', async () => {
    const link = document.getElementById('issued-invite-link');
    const result = document.querySelector('[data-copy-result]');
    try {
      await navigator.clipboard.writeText(link.value);
      result.textContent = '링크를 복사했습니다.';
    } catch {
      link.focus();
      link.select();
      result.textContent = '선택된 링크를 복사해 주세요.';
    }
  });
}

function previousEntry() {
  return window.navigation?.entries()[window.navigation.currentEntry.index - 1];
}

function confirmAction(form, trigger) {
  const title = trigger.getAttribute('aria-label') || trigger.textContent.trim();
  if (!window.HTMLDialogElement) return Promise.resolve(window.confirm(title + '\n' + form.dataset.confirm));
  const dialog = document.createElement('dialog');
  dialog.className = 'invite-dialog action-confirm';
  dialog.setAttribute('aria-labelledby', 'action-confirm-title');
  dialog.setAttribute('aria-describedby', 'action-confirm-message');
  dialog.innerHTML = '<h2 id="action-confirm-title"></h2><p id="action-confirm-message"></p><footer><button type="button">돌아가기</button><button type="button" class="primary"></button></footer>';
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('p').textContent = form.dataset.confirm;
  const [cancel, accept] = dialog.querySelectorAll('button');
  accept.textContent = trigger.textContent.trim();
  document.body.append(dialog);
  return new Promise(resolve => {
    const dismissOnLeave = () => dialog.close();
    window.addEventListener('pagehide', dismissOnLeave, { once: true });
    cancel.onclick = () => dialog.close();
    accept.onclick = () => dialog.close('confirm');
    dialog.addEventListener('close', () => {
      window.removeEventListener('pagehide', dismissOnLeave);
      const confirmed = dialog.returnValue === 'confirm';
      dialog.remove();
      trigger.focus({ preventScroll: true });
      resolve(confirmed);
    }, { once: true });
    dialog.showModal();
    cancel.focus();
  });
}

// Native POST/303 remains available. The preview negotiates its destination so
// the browser records GET pages only, including when validation fails.
const revisionKey = 'devflow:last-change';
function markMutation() {
  try { localStorage.setItem(revisionKey, crypto.randomUUID()); } catch { /* Storage is optional. */ }
}
if (document.querySelector('meta[name="devflow-preview-navigation"]')) {
  function readRevision() {
    try { return localStorage.getItem(revisionKey); } catch { return null; }
  }
  const initialRevision = readRevision();
  window.addEventListener('pageshow', event => {
    if (history.state?.finishedForm) location.replace(history.state.finishedForm);
    else if (event.persisted && (document.querySelector('#issued-invite-link') || initialRevision === null || readRevision() !== initialRevision)) location.reload();
  });

  let submitting = false;
  document.addEventListener('submit', async event => {
    const form = event.target;
    if (event.defaultPrevented || form.method !== 'post' || form.target || new URL(form.action).origin !== location.origin) return;
    event.preventDefault();
    if (submitting) return;
    submitting = true;
    let leaving = false;
    const trigger = event.submitter || form.querySelector('button');
    try {
      if (form.dataset.confirm && !(await confirmAction(form, trigger))) return;
      const fields = new FormData(form, event.submitter);
      form.setAttribute('aria-busy', 'true');
      const response = await fetch(form.action, {
        method: 'POST', headers: { Accept: 'application/vnd.devflow.navigation+json' },
        body: form.enctype === 'multipart/form-data' ? fields : new URLSearchParams(fields),
      });
      if (!response.ok) {
        if (!response.headers.get('Content-Type')?.startsWith('text/html')) throw Error('Missing form response');
        // Render the server's complete validation view at the original GET URL.
        // Only the local UI script is initialized in the replacement document.
        const failure = new DOMParser().parseFromString(await response.text(), 'text/html');
        failure.querySelectorAll('script').forEach(script => script.remove());
        document.open();
        document.write('<!doctype html>\n' + failure.documentElement.outerHTML);
        document.close();
        const script = document.createElement('script');
        script.src = '/js/devflow.js';
        document.body.append(script);
        const invalidField = document.querySelector('[aria-invalid="true"]');
        const errorSummary = document.querySelector('[role="alert"][tabindex="-1"]');
        const errorTarget = invalidField || errorSummary;
        errorTarget?.focus();
        return;
      }
      const destination = new URL((await response.json()).location, location.href);
      if (destination.origin !== location.origin) throw Error('Unexpected redirect');
      markMutation();
      const temporary = form.closest('.editor-shell,.handoff,.account-page,.invite-dialog');
      if (temporary && previousEntry()?.url === destination.href) {
        history.replaceState({ ...history.state, finishedForm: destination.href }, '');
        history.back();
      } else if (destination.pathname === location.pathname && destination.search === location.search) {
        history.replaceState(history.state, '', destination);
        location.reload();
      } else if (temporary || destination.pathname === location.pathname) {
        location.replace(destination);
      } else {
        location.assign(destination);
      }
      leaving = true;
    } catch {
      let notice = form.querySelector('[data-submit-error]');
      if (!notice) {
        notice = document.createElement('p');
        notice.dataset.submitError = '';
        notice.className = 'notice error';
        notice.setAttribute('role', 'alert');
        form.append(notice);
      }
      notice.textContent = '처리 결과를 확인하지 못했습니다. 다시 제출하기 전에 목록에서 현재 상태를 확인해 주세요.';
    } finally {
      if (!leaving) {
        submitting = false;
        form.removeAttribute('aria-busy');
      }
    }
  });
} else {
  document.addEventListener('submit', event => {
    const form = event.target;
    if (form.dataset.confirm && !window.confirm((event.submitter?.getAttribute('aria-label') || event.submitter?.textContent || '') + '\n' + form.dataset.confirm)) {
      event.preventDefault();
    }
  });
}

{
  const directory = document.querySelector('.admin-directory');
  if (directory) {
    const query = directory.querySelector('[data-directory-query]');
    const order = directory.querySelector('[data-directory-order]');
    const list = directory.querySelector('.directory-list');
    const items = Array.from(list.children);
    const previous = directory.querySelector('[data-page-prev]');
    const next = directory.querySelector('[data-page-next]');
    const collator = new Intl.Collator('ko', {numeric:true});
    const pageSize = 20;
    let page = 1;
    function update() {
      const term = query.value.trim().toLocaleLowerCase();
      const matches = items.filter(item => item.querySelector('.directory-identity').textContent.toLocaleLowerCase().includes(term));
      if (order) {
        matches.sort((a,b) => {
          if (order.value === 'state') {
            const active = item => Number(item.querySelector('.state-label').dataset.variant === 'DONE');
            const difference = active(b) - active(a);
            if (difference) return difference;
          }
          const direction = order.value === 'reverse' ? -1 : 1;
          return direction * collator.compare(a.querySelector('strong').textContent,b.querySelector('strong').textContent);
        });
        list.append(...matches);
      }
      const pages = Math.max(1,Math.ceil(matches.length / pageSize));
      const visible = new Set(matches.slice((page-1)*pageSize,page*pageSize));
      items.forEach(item => { item.hidden = !visible.has(item); });
      directory.querySelector('[data-directory-count]').textContent = !matches.length ? '검색 결과가 없습니다.'
        : term || pages > 1 ? matches.length + '건' + (pages > 1 ? ' · ' + page + ' / ' + pages + '페이지' : '') : '';
      directory.querySelector('[data-directory-pages]').hidden = pages === 1;
      previous.disabled = page === 1;
      next.disabled = page === pages;
    }
    const reset = () => { page=1; update(); };
    query.addEventListener('input',reset);
    order?.addEventListener('change',reset);
    previous.addEventListener('click',() => { page--; update(); });
    next.addEventListener('click',() => { page++; update(); });
    update();
  }
}

for(const control of document.querySelectorAll('.channel-switch button')){
  control.addEventListener('click',()=>{
    const menu=control.closest('.inbox-pop');
    for(const button of menu.querySelectorAll('[data-channel]'))button.setAttribute('aria-pressed',String(button===control));
    for(const panel of menu.querySelectorAll('[data-channel-panel]')){
      panel.hidden=panel.querySelector('a').search.includes('channel=management') !== (control.dataset.channel==='management');
    }
  });
}

const projectDescriptions = document.querySelectorAll('.card-description,.enroll-description');
if (projectDescriptions.length && typeof HTMLDialogElement.prototype.showModal === 'function') {
  const dialog = document.createElement('dialog');
  dialog.className = 'invite-dialog project-description-dialog';
  dialog.setAttribute('aria-labelledby','project-description-title');
  dialog.innerHTML = '<header><div><span class="entity-code"></span><h2 id="project-description-title"></h2></div><form method="dialog"><button autofocus>닫기</button></form></header><div class="project-description-text" tabindex="0" role="region" aria-label="프로젝트 설명"></div>';
  document.body.append(dialog);
  const title = dialog.querySelector('h2');
  const code = dialog.querySelector('.entity-code');
  const content = dialog.querySelector('.project-description-text');
  let trigger;
  dialog.addEventListener('close',() => trigger?.focus({preventScroll:true}));

  for (const description of projectDescriptions) {
    const card = description.closest('.catalog-card,.enroll-card');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'description-toggle';
    button.hidden = true;
    button.textContent = '설명 더 보기';
    button.setAttribute('aria-haspopup','dialog');
    description.after(button);
    button.addEventListener('click',() => {
      trigger = button;
      title.textContent = card.querySelector('h2,h3').textContent;
      code.textContent = card.querySelector('.entity-code').textContent;
      content.textContent = description.textContent;
      dialog.showModal();
      content.scrollTop = 0;
    });
    const updateToggle = () => {
      button.hidden = description.scrollHeight <= description.clientHeight + 1;
    };
    new ResizeObserver(updateToggle).observe(description);
    new MutationObserver(updateToggle).observe(description,{childList:true,characterData:true,subtree:true});
  }
}

for (const picker of document.querySelectorAll('[data-manager-picker]')) {
  const query = picker.querySelector('[data-manager-query]');
  const status = picker.querySelector('[data-manager-status]');
  const options = Array.from(picker.querySelectorAll('[data-manager-option]'));
  function update() {
    const keyword = query.value.trim().toLocaleLowerCase();
    let matched = 0;
    let selected = 0;
    for (const option of options) {
      const checked = option.querySelector('input')?.checked;
      const match = option.textContent.toLocaleLowerCase().includes(keyword);
      option.hidden = !match && !checked;
      matched += Number(match);
      selected += Number(Boolean(checked));
    }
    status.textContent = (keyword ? '검색 결과 ' : '후보 ') + matched + '명' + (selected ? ' · 선택 ' + selected + '명' : '');
  }
  query.addEventListener('input',update);
  query.addEventListener('keydown',event => { if(event.key==='Enter')event.preventDefault(); });
  picker.addEventListener('change',update);
  update();
}

const managerDirectory = document.querySelector('.manager-directory-grid');
if (managerDirectory) {
  const filters = [...managerDirectory.querySelectorAll('[data-manager-directory-search]')];
  const panels = [...managerDirectory.querySelectorAll('[data-manager-directory-results]')];
  let pending;
  let timer;
  async function refreshDirectory() {
    const url = new URL(location.href);
    for (const form of filters) {
      const key = form.dataset.managerDirectorySearch;
      const query = form.elements[key+'Query'].value.trim();
      if (query !== (url.searchParams.get(key+'Query') || '')) url.searchParams.delete(key+'Page');
      if (query) url.searchParams.set(key+'Query',query);
      else url.searchParams.delete(key+'Query');
    }
    pending = new AbortController();
    const request = pending;
    try {
      const response = await fetch(url,{signal:request.signal});
      if (!response.ok) return;
      const page = new DOMParser().parseFromString(await response.text(),'text/html');
      if (request.signal.aborted) return;
      const replacements = panels.map(panel => page.querySelector('[data-manager-directory-results="'+panel.dataset.managerDirectoryResults+'"]'));
      if (replacements.some(panel => !panel)) return;
      panels.forEach((panel,index) => panel.replaceChildren(...replacements[index].childNodes));
      for (const form of filters) {
        const next = page.querySelector('[data-manager-directory-search="'+form.dataset.managerDirectorySearch+'"]');
        for (const input of form.querySelectorAll('input[type=hidden]')) input.value = next.elements[input.name].value;
      }
      history.replaceState(history.state,'',url);
    } catch {
      // The search form can still submit a full page request.
    }
  }
  for (const form of filters) {
    const field = form.querySelector('input[type=search]');
    const schedule = () => {
      pending?.abort();
      clearTimeout(timer);
      timer = setTimeout(refreshDirectory,180);
    };
    field.addEventListener('input',event => { if (!event.isComposing) schedule(); });
    field.addEventListener('compositionend',schedule);
    form.addEventListener('submit',event => {
      // Keep the other list's current state when using the explicit search button.
      clearTimeout(timer);
      pending?.abort();
    });
  }
}

const roleDialog = document.querySelector('#admin-role-change');
const roleTrigger = document.querySelector('[data-role-trigger]');
if (roleDialog && roleTrigger) {
  const form = roleDialog.querySelector('form');
  roleTrigger.addEventListener('click',() => roleDialog.showModal());
  roleDialog.querySelector('[data-role-cancel]').addEventListener('click',() => roleDialog.close());
  roleDialog.addEventListener('close',() => {
    form.reset();
    roleTrigger.focus({preventScroll:true});
  });
  if (form.elements.password.hasAttribute('aria-invalid')) roleDialog.showModal();
}
}
