import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createProjectPreview, modules, projects } from './preview-projects.mjs';

const resources = new URL('../src/main/resources/', import.meta.url);
const read = (path) => readFile(new URL(path, resources), 'utf8');
const [layout, login, signup, work, css, js] = await Promise.all([
  read('templates/fragments/layout.html'),
  read('templates/account/login.html'),
  read('templates/account/signup.html'),
  read('templates/tasks/my-tasks.html'),
  read('static/css/devflow.css'),
  read('static/js/devflow.js'),
]);

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const fragment = (tag, name) =>
  layout.match(new RegExp('<' + tag + '\\b[^>]*data-preview-fragment="' + name + '"[^>]*>[\\s\\S]*?</' + tag + '>'))[0];

function shell(template, includeProjectNavigation = false) {
  const title = template.match(/<title>(.*?)<\/title>/)[1];
  const sidebar = fragment('aside', 'sidebar');
  return template
    .replace(/<head\b[\s\S]*?<\/head>/, fragment('head', 'head').replace('>DevFlow</title>', '>' + title + '</title>'))
    .replace(/<div data-preview-slot="(login|signup)-art"><\/div>/, (_, account) =>
      fragment('section', 'accountArt').replace(/<div class="account-story" data-account-story="(login|signup)"[^>]*>[\s\S]*?\n  <\/div>/g,
        (story, name) => name === account ? story : ''))
    .replace(/<aside data-preview-slot="sidebar"><\/aside>/, includeProjectNavigation ? sidebar :
      sidebar.replace(/<section class="sidebar-project"[^>]*>[\s\S]*?<\/section>/, ''))
    .replace(/<header data-preview-slot="toolbar"><\/header>/, fragment('header', 'toolbar'))
    .replace(/<script data-preview-slot="script"><\/script>/, fragment('script', 'script'))
    .replace('</body>', '<div class="preview-label">로컬 화면 미리보기</div></body>');
}

const tasks = [
  { id: 11, projectId: 1, moduleId: 11, ownerId: 1, title: '로그인 폼 검토', status: 'IN_PROGRESS', priority: 'HIGH', role: 'OWNER', due: '2026-12-04', updated: '2026-12-01 09:30' },
  { id: 12, projectId: 2, moduleId: 21, ownerId: 3, title: '알림 목록 접근성 확인', status: 'IN_REVIEW', priority: 'NORMAL', role: 'PARTICIPANT', due: '2026-12-14', updated: '2026-11-30 16:40' },
  { id: 13, projectId: 1, moduleId: 12, ownerId: 1, title: '작업 링크 확인', status: 'TODO', priority: 'LOW', role: 'OWNER', due: '', updated: '2026-12-01 11:20' },
];
const labels = {
  TODO: '할 일', IN_PROGRESS: '진행 중', IN_REVIEW: '검토 중',
  URGENT: '긴급', HIGH: '높음', NORMAL: '보통', LOW: '낮음', OWNER: '책임자', PARTICIPANT: '참여자',
};
const taskUrl = (task) => '/projects/' + task.projectId + '/tasks/' + task.id;
const projectFor = (task) => projects.find((project) => project.id === task.projectId);
const taskLink = (task) => '<a href="' + taskUrl(task) + '">' + escapeHtml(projectFor(task).code + ' · ' + task.title) + '</a>';
const pad = (value) => String(value).padStart(2, '0');
const monthKey = (date) => date.getUTCFullYear() + '-' + pad(date.getUTCMonth() + 1);
const filterNames = ['projectId', 'status', 'priority', 'role', 'dueFrom', 'dueTo'];
const sortColumns = {
  title: { label: '작업 제목', first: 'asc', compare: (a, b) => a.title.localeCompare(b.title, 'ko') },
  status: { label: '상태', first: 'asc', values: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] },
  priority: { label: '우선순위', first: 'desc', values: ['LOW', 'NORMAL', 'HIGH', 'URGENT'] },
  role: { label: '내 역할', first: 'asc', values: ['OWNER', 'PARTICIPANT'] },
  due: { label: '마감일', first: 'asc', compare: (a, b) => a.due.localeCompare(b.due) },
  updated: { label: '최근 수정', first: 'desc', compare: (a, b) => a.updated.localeCompare(b.updated) },
};
const directionLabel = { asc: '오름차순', desc: '내림차순' };

function renderWork(query) {
  const activeProjects = projects.filter((project) => !project.archived);
  const activeTasks = previewTasks.filter((task) =>
    !task.archived && task.status !== 'DONE' && !projectFor(task).archived &&
    !modules.find((module) => module.id === task.moduleId)?.archived &&
    (task.ownerId === 1 || task.participantIds.includes(1)))
    .map((task) => ({ ...task, role: task.ownerId === 1 ? 'OWNER' : 'PARTICIPANT' }));
  const view = query.get('view') === 'calendar' ? 'calendar' : 'list';
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(query.get('month')) ? query.get('month') : '2026-12';
  const filters = filterNames.map((name) => [name, query.get(name) || '']);
  const projectId = query.get('projectId');
  const sort = Object.hasOwn(sortColumns, query.get('sort')) ? query.get('sort') : 'due';
  const direction = Object.hasOwn(directionLabel, query.get('direction')) ? query.get('direction') : sortColumns[sort].first;
  const size = query.get('size') === '50' ? 50 : 20;
  const activeFilters = [
    labels[query.get('status')],
    query.has('priority') && labels[query.get('priority')] ? '우선순위 ' + labels[query.get('priority')] : '',
    query.get('dueFrom') || query.get('dueTo') ? '마감일 ' + (query.get('dueFrom') || '시작 제한 없음') + ' ~ ' + (query.get('dueTo') || '종료 제한 없음') : '',
  ].filter(Boolean);
  const summaryTasks = query.get('sample') === 'empty' ? [] :
    activeTasks.filter((task) => !projectId || String(task.projectId) === projectId);
  // The preview fixtures use December 1 as their reference date.
  const counts = {
    total: summaryTasks.length,
    owner: summaryTasks.filter((task) => task.role === 'OWNER').length,
    participant: summaryTasks.filter((task) => task.role === 'PARTICIPANT').length,
    dueSoon: summaryTasks.filter((task) => task.due >= '2026-12-01' && task.due <= '2026-12-08').length,
  };
  const matches = activeTasks.filter((task) => filters.every(([name, value]) => {
    if (!value) return true;
    if (name === 'dueFrom') return task.due && task.due >= value;
    if (name === 'dueTo') return task.due && task.due <= value;
    return String(task[name]) === value;
  }));
  matches.sort((first, second) => {
    const dueOrder = (first.due || '9999').localeCompare(second.due || '9999');
    if (sort === 'due' && Boolean(first.due) !== Boolean(second.due)) return dueOrder;
    const { compare, values } = sortColumns[sort];
    const order = compare ? compare(first, second) : values.indexOf(first[sort]) - values.indexOf(second[sort]);
    return (direction === 'desc' ? -order : order) || dueOrder ||
      second.updated.localeCompare(first.updated) || second.id - first.id;
  });
  const sample = query.get('sample');
  const unread = sample === 'unread';
  const state = ['empty', 'loading', 'forbidden', 'error'].includes(sample)
    ? sample : matches.length ? view : 'no-results';
  function url(changes = {}) {
    const params = new URLSearchParams(Object.entries({ ...Object.fromEntries(filters), view, month, sort, direction, size, ...changes }).filter(([, value]) => value));
    if (params.get('view') !== 'calendar') params.delete('month');
    if (unread) params.set('sample', 'unread');
    return escapeHtml('/my/tasks?' + params);
  }

  let html = shell(work)
    .replace('data-filter-view="list"', 'data-filter-view="' + view + '"')
    .replace(/<span class="sr-only unread-count">[^<]+<\/span>/, (label) => unread ? label : '')
    .replace('class="toolbar-notifications"', 'class="toolbar-notifications' + (unread ? ' has-unread' : '') + '"')
    .replace('<input type="hidden" name="view"', (input) =>
      (unread ? '<input type="hidden" name="sample" value="unread">' : '') + input)
    .replace(/<ul class="filter-summary"[^>]*>[\s\S]*?<\/ul>/, (summary) =>
      activeFilters.length ? summary.replace('<li>진행 중</li>', activeFilters.map((label) => '<li>' + escapeHtml(label) + '</li>').join('')) : '')
    .replace(/<dl class="task-summary"[\s\S]*?<\/dl>/, (summary) =>
      ['loading', 'forbidden', 'error'].includes(state) ? '' :
        summary.replace(/data-count="(\w+)">0/g, (_, key) => 'data-count="' + key + '">' + counts[key]))
    .replace(/<p class="notice" role="status"><\/p>/, '')
    .replace(/<section\b[^>]*data-state="([^"]+)"[^>]*>[\s\S]*?\n      <\/section>/g, (section, name) => name === state ? section : '')
    .replace(/<a>모두<\/a>/, [['', '모두'], ['OWNER', '책임자'], ['PARTICIPANT', '참여 중']]
      .map(([role, label]) => '<a href="' + url({ role }) + '"' + (role === (query.get('role') || '') ? ' aria-current="true"' : '') + '>' + label + '</a>').join(''))
    .replace(/href="\/my\/tasks\?view=(list|calendar)"/g, (_, target) =>
      'href="' + url({ view: target }) + '"' + (target === view ? ' aria-current="true"' : ''))
    .replace(/<select name="([^"]+)">([\s\S]*?)<\/select>/g, (select, name, options) => {
      const selected = ({ sort, direction, size: String(size) })[name] ?? query.get(name) ?? '';
      return select.replace(options, options.replace(/<option value="([^"]*)">/g, (option, value) =>
        value === selected ? option.replace('>', ' selected>') : option));
    })
    .replace('name="view" value="list"', 'name="view" value="' + view + '"')
    .replace('<input type="hidden" name="month">', view === 'calendar' ? '<input type="hidden" name="month" value="' + month + '">' : '')
    .replace(/<input type="hidden" name="(sort|direction|size)">/g, (_, name) =>
      view === 'calendar' ? '<input type="hidden" name="' + name + '" value="' + ({ sort, direction, size })[name] + '">' : '')
    .replace(/<input type="hidden" name="(projectId|role)">/g, (_, name) =>
      '<input type="hidden" name="' + name + '" value="' + escapeHtml(query.get(name) || '') + '">')
    .replace(/<div class="list-options">[\s\S]*?<\/div>/, (options) => view === 'list' ? options : '')
    .replace(/href="\/my\/tasks">(초기화|필터 초기화)</g, (_, label) =>
      'href="' + url({ projectId: '', status: '', priority: '', role: '', dueFrom: '', dueTo: '', sort: '', direction: '', size: '' }) + '">' + label + '<')
    .replace(/name="(dueFrom|dueTo)">/g, (_, name) => 'name="' + name + '" value="' + escapeHtml(query.get(name) || '') + '">')
    .replace('<li><a href="/my/tasks">모든 프로젝트</a></li>', '<li><a href="' + url({ projectId: '' }) + '">모든 프로젝트</a></li>')
    .replace(/<li><a href="\/my\/tasks\?projectId=1">.*?<\/li>/,
      activeProjects.map((project) => '<li><a href="' + url({ projectId: project.id }) + '">' +
        escapeHtml(project.code + ' · ' + project.name + ' · ' + project.role) + '</a></li>').join(''))
    .replace(/data-current-project>모든 프로젝트</, () => 'data-current-project>' +
      escapeHtml(activeProjects.find((project) => String(project.id) === projectId)?.name || '모든 프로젝트') + '<');

  if (state === 'list') {
    const header = fragment('th', 'taskSortColumn');
    html = html.replace(/<th scope="col" data-sort-key="(\w+)">([^<]+)<\/th>/g, (_, key, label) => {
      const current = key === sort;
      const next = current ? (direction === 'asc' ? 'desc' : 'asc') : sortColumns[key].first;
      const arrow = current ? (direction === 'asc' ? '↑' : '↓') : '↕';
      return header.replace('role="columnheader"', 'role="columnheader"' +
        (current ? ' aria-sort="' + (direction === 'asc' ? 'ascending' : 'descending') + '"' : ''))
        .replaceAll('열 이름', label)
        .replace(/<a class="column-sort"\s*>/, '<a class="column-sort" href="' + url({ sort: key, direction: next }) + '">')
        .replace('>↕</span>', '>' + arrow + '</span>')
        .replace(' 오름차순 정렬</span>', ' ' + directionLabel[next] + ' 정렬</span>');
    }).replace(/<tr class="work-row" data-repeat="task"[\s\S]*?<\/tr>/, (row) => matches.slice(0, size).map((task) => {
      const values = { projectName: projectFor(task).name, moduleName: modules.find((module) => module.id === task.moduleId)?.name || '공통', statusLabel: labels[task.status],
        priorityLabel: labels[task.priority], roleLabel: labels[task.role], dueLabel: task.due || '미지정', updatedLabel: task.updated };
      return row.replace('<a class="task-link">작업 제목</a>', '<a class="task-link" href="' + taskUrl(task) + '">' + escapeHtml(task.title) + '</a>')
        .replace(/data-task="(\w+)">[^<]+/g, (_, key) => 'data-task="' + key + '" data-tone="' + escapeHtml(values[key]) + '">' + escapeHtml(values[key]))
        .replace('<small class="late">지연</small>', '');
    }).join('\n')).replace(/<nav class="pagination"[\s\S]*?<\/nav>/, '')
      .replace('<strong>0건</strong><span>마감일 · 오름차순</span><span>20개씩</span>',
        '<strong>' + matches.length + '건</strong><span>' + sortColumns[sort].label + ' · ' + directionLabel[direction] + '</span><span>' + size + '개씩</span>');
  }
  if (state === 'calendar') {
    const first = new Date(month + '-01T00:00:00Z');
    const end = new Date(first);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
    const dayCount = Math.ceil((first.getUTCDay() + end.getUTCDate()) / 7) * 7;
    const dates = Array.from({ length: dayCount }, (_, index) => {
      const date = new Date(first);
      date.setUTCDate(1 - first.getUTCDay() + index);
      return date;
    });
    const hasEvents = matches.some((task) => task.due.startsWith(month));
    const unassigned = matches.filter((task) => !task.due);
    function adjacent(offset) {
      const date = new Date(first);
      date.setUTCMonth(date.getUTCMonth() + offset);
      return url({ month: monthKey(date) });
    }
    html = html.replace('href="#">이전 달', 'href="' + adjacent(-1) + '">이전 달')
      .replace('href="#">다음 달', 'href="' + adjacent(1) + '">다음 달')
      .replace('2026년 12월', first.getUTCFullYear() + '년 ' + (first.getUTCMonth() + 1) + '월')
      .replace(/<li class="calendar-day" data-repeat="day"[\s\S]*?\n            <\/li>/, (day) => dates.map((date) => {
        const iso = date.toISOString().slice(0, 10);
        const inMonth = iso.startsWith(month);
        const events = inMonth ? matches.filter((task) => task.due === iso) : [];
        const eventItems = events.map((task) =>
          '<li><a href="' + taskUrl(task) + '" title="' + escapeHtml(task.title) + '">' +
          '<span class="calendar-task-code">' + escapeHtml(projectFor(task).code) + '</span> ' +
          '<span class="calendar-task-title">' + escapeHtml(task.title) + '</span></a></li>').join('');
        return day.replace('class="calendar-day"', 'class="calendar-day' + (!inMonth ? ' outside' : events.length ? '' : ' no-events') + '"')
          .replace('<time>', '<time datetime="' + iso + '">')
          .replace('aria-hidden="true">01', 'aria-hidden="true">' + pad(date.getUTCDate()))
          .replace('>12월 1일</span>', '>' + (date.getUTCMonth() + 1) + '월 ' + date.getUTCDate() + '일</span>')
          .replace(/<ul>[\s\S]*?<\/ul>/, events.length ? '<ul>' + eventItems + '</ul>' : '');
      }).join('\n'))
      .replace('<p class="calendar-empty">이 달에 마감하는 작업이 없습니다.</p>', (line) => hasEvents ? '' : line)
      .replace('<p>마감일이 지정되지 않은 작업이 없습니다.</p>', (line) => unassigned.length ? '' : line)
      .replace('<ul><li><a>CORE · 작업 제목</a></li></ul>', unassigned.length ? '<ul>' + unassigned.map((task) => '<li>' + taskLink(task) + '</li>').join('') + '</ul>' : '');
  }
  return html;
}

function renderAccount(template, query) {
  const sample = query.get('sample');
  const signupError = sample === 'error' && template === signup;
  let html = shell(template)
    .replace(/<p class="notice" data-sample="success"[^>]*>.*?<\/p>/, (line) => sample === 'success' && template === login ? line : '')
    .replace(/<div class="notice error"[\s\S]*?<\/div>/, (line) => sample === 'error' ? line : '')
    .replace(/<ul>\s*<li><a>입력 항목으로 이동<\/a><\/li>\s*<\/ul>/,
      signupError ? '<ul><li><a href="#displayName">표시 이름 입력을 확인해 주세요.</a></li></ul>' : '')
    .replace(/<p class="field-error" data-sample="field" id="([^"]+)"[^>]*>.*?<\/p>/g,
      (line, id) => signupError && id === 'displayName-error' ? line : '');
  if (signupError) html = html.replace('name="displayName"', 'name="displayName" aria-invalid="true" aria-describedby="displayName-error"')
    .replace('name="email"', 'name="email" value="demo@example.test"');
  return html.replace(/(<input id="[^"]+") name="[^"]+"/g, '$1')
    .replace('</noscript>', '</noscript><a class="invite-demo" href="/invitations/demo">예시 초대 열기</a>');
}

const previewCss = css + '\n.preview-label { position: fixed; bottom: 6px; right: 6px; background: white; color: #596880; border: 1px solid #e2e8f2; border-radius: 4px; padding: 2px 5px; font-size: 10px; pointer-events: none; }\n';
const previewRedirects = new Map([['/signup', '/login?sample=success'], ['/login', '/my/tasks'], ['/logout', '/login']]);
const { projectRoute, previewTasks } = await createProjectPreview({ read, shell, escapeHtml, myTasks: tasks });
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1');
  function send(status, type, content) {
    response.writeHead(status, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(content);
  }
  if (request.method === 'POST' && previewRedirects.has(url.pathname)) {
    request.resume();
    response.writeHead(303, { Location: previewRedirects.get(url.pathname), 'Cache-Control': 'no-store' });
    return response.end();
  }
  try {
    const projectResponse = await projectRoute(request, url);
    if (projectResponse?.location) {
      response.writeHead(projectResponse.status, { Location: projectResponse.location, 'Cache-Control': 'no-store' });
      return response.end();
    }
    if (projectResponse) return send(projectResponse.status, 'text/html', projectResponse.html);
  } catch (error) {
    console.error(error);
    return send(500, 'text/plain', '프로젝트 미리보기를 표시하지 못했습니다.');
  }
  if (request.method !== 'GET') return send(405, 'text/plain', '지원하지 않는 미리보기 요청입니다.');
  if (url.pathname === '/css/devflow.css') return send(200, 'text/css', previewCss);
  if (url.pathname === '/js/devflow.js') return send(200, 'application/javascript', js);
  if (url.pathname === '/' || url.pathname === '/login') return send(200, 'text/html', renderAccount(login, url.searchParams));
  if (url.pathname === '/signup') return send(200, 'text/html', renderAccount(signup, url.searchParams));
  if (url.pathname === '/invitations/demo') {
    return send(200, 'text/html', '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>프로젝트 초대 · DevFlow</title><link rel="stylesheet" href="/css/devflow.css"><main class="account-main demo-invitation"><section class="panel account-panel"><h1>프로젝트 초대</h1><p class="account-intro">플랫폼 · DF-001 프로젝트의 예시 초대입니다.</p><p class="account-switch"><a href="/login">로그인</a> <a href="/signup">회원가입</a></p></section></main>');
  }
  if (url.pathname === '/my/tasks') return send(200, 'text/html', renderWork(url.searchParams));
  send(404, 'text/html', '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>미리보기 범위</title><main><h1>이 화면은 이후 묶음에서 연결합니다</h1><a href="/my/tasks">내 작업으로 돌아가기</a></main>');
});

const port = Number(process.env.DEVFLOW_PREVIEW_PORT || 4173);
server.listen(port, '127.0.0.1', () => console.log('DevFlow preview: http://127.0.0.1:' + port));
