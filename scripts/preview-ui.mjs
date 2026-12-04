import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createAccountPreview } from './preview-account.mjs';
import { draftMarkup, createProjectPreview, isDueSoon, isOverdue, modules, projects } from './preview-projects.mjs';

const resources = new URL('../src/main/resources/', import.meta.url);
const read = (path) => readFile(new URL(path, resources), 'utf8');
const [layout, login, signup, work, css, js, favicon] = await Promise.all([
  read('templates/fragments/layout.html'),
  read('templates/account/login.html'),
  read('templates/account/signup.html'),
  read('templates/tasks/my-tasks.html'),
  read('static/css/devflow.css'),
  read('static/js/devflow.js'),
  read('static/favicon.svg'),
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
    .replace('</head>', '<meta name="devflow-preview-navigation" content="enabled"></head>')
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
const filterNames = ['q', 'projectId', 'status', 'priority', 'role', 'dueFrom', 'dueTo'];
const sortColumns = {
  title: { label: '작업 제목', first: 'asc', compare: (a, b) => a.title.localeCompare(b.title, 'ko') },
  status: { label: '상태', first: 'asc', values: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'] },
  priority: { label: '우선순위', first: 'desc', values: ['LOW', 'NORMAL', 'HIGH', 'URGENT'] },
  role: { label: '내 역할', first: 'asc', values: ['OWNER', 'PARTICIPANT'] },
  due: { label: '마감일', first: 'asc', compare: (a, b) => a.due.localeCompare(b.due) },
  updated: { label: '최근 수정', first: 'desc', compare: (a, b) => a.updated.localeCompare(b.updated) },
};
const directionLabel = { asc: '오름차순', desc: '내림차순' };

function renderWork(query, viewer) {
  const activeProjects = projects.filter((project) => !project.archived && !project.completed && participation.belongs(project,viewer));
  const activeProjectIds = new Set(activeProjects.map((project) => project.id));
  const activeTasks = previewTasks.filter((task) =>
    !task.archived && task.status !== 'DONE' && activeProjectIds.has(task.projectId) &&
    !modules.find((module) => module.id === task.moduleId)?.archived &&
    (task.ownerId === viewer || task.participantIds.includes(viewer)))
    .map((task) => ({ ...task, role: task.ownerId === viewer ? 'OWNER' : 'PARTICIPANT' }));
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
  const counts = {
    total: summaryTasks.length,
    owner: summaryTasks.filter((task) => task.role === 'OWNER').length,
    participant: summaryTasks.filter((task) => task.role === 'PARTICIPANT').length,
    dueSoon: summaryTasks.filter(isDueSoon).length,
  };
  const matches = activeTasks.filter((task) => filters.every(([name, value]) => {
    if (!value) return true;
    if (name === 'q') return task.title.toLowerCase().includes(value.trim().toLowerCase());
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
  const pageCount = Math.max(1, Math.ceil(matches.length / size));
  const requestedPage = query.get('page');
  const page = /^\d+$/.test(requestedPage) ? Math.min(pageCount, Math.max(1, Number(requestedPage))) : 1;
  const sample = query.get('sample');
  const unread = sample === 'unread';
  const state = ['empty', 'loading', 'forbidden', 'error'].includes(sample)
    ? sample : matches.length ? view : !projects.some(project => participation.belongs(project, viewer)) ? 'empty' : 'no-results';
  function url(changes = {}) {
    const params = new URLSearchParams(Object.entries({ ...Object.fromEntries(filters), view, month, sort, direction, size, ...changes }).filter(([, value]) => value));
    if (params.get('view') !== 'calendar') params.delete('month');
    if (unread) params.set('sample', 'unread');
    return escapeHtml('/my/tasks?' + params);
  }

  let html = shell(work)
    .replace('id="task-query"', () => 'value="'+escapeHtml(query.get('q') || '')+'" id="task-query"')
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
      .map(([role, label]) => '<a data-search-link="role-' + (role || 'all') + '" href="' + url({ role }) + '"' + (role === (query.get('role') || '') ? ' aria-current="true"' : '') + '>' + label + '</a>').join(''))
    .replace(/href="\/my\/tasks\?view=(list|calendar)"/g, (_, target) =>
      'data-search-link="view-' + target + '" href="' + url({ view: target }) + '"' + (target === view ? ' aria-current="true"' : ''))
    .replace(/<select name="([^"]+)">([\s\S]*?)<\/select>/g, (select, name, options) => {
      const selected = ({ sort, direction, size: String(size) })[name] ?? query.get(name) ?? '';
      return select.replace(options, options.replace(/<option value="([^"]*)">/g, (option, value) =>
        value === selected ? option.replace('>', ' selected>') : option));
    })
    .replace('name="view" value="list"', 'name="view" value="' + view + '"')
    .replace('<input type="hidden" name="month">', view === 'calendar' ? '<input type="hidden" name="month" value="' + month + '">' : '')
    .replace(/<input type="hidden" name="(sort|direction|size)">/g, (_, name) =>
      view === 'calendar' ? '<input type="hidden" name="' + name + '" value="' + ({ sort, direction, size })[name] + '">' : '')
    .replace(/<input type="hidden" name="(projectId|role|q)">/g, (_, name) =>
      '<input type="hidden" name="' + name + '" value="' + escapeHtml(query.get(name) || '') + '">')
    .replace(/<div class="list-options">[\s\S]*?<\/div>/, (options) => view === 'list' ? options : '')
    .replace(/href="\/my\/tasks">(초기화|필터 초기화)</g, (_, label) =>
      'href="' + url({ q: '', projectId: '', status: '', priority: '', role: '', dueFrom: '', dueTo: '', sort: '', direction: '', size: '' }) + '">' + label + '<')
    .replace(/name="(dueFrom|dueTo)">/g, (_, name) => 'name="' + name + '" value="' + escapeHtml(query.get(name) || '') + '">')
    .replace('<li><a href="/my/tasks">모든 프로젝트</a></li>', '<li><a href="' + url({ projectId: '' }) + '">모든 프로젝트</a></li>')
    .replace(/<li><a href="\/my\/tasks\?projectId=1">.*?<\/li>/,
      activeProjects.map((project) => '<li><a href="' + url({ projectId: project.id }) + '">' +
        escapeHtml(project.code + ' · ' + project.name + ' · ' + (participation.manages(project, viewer) ? '매니저' : '참여자')) + '</a></li>').join(''))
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
    }).replace(/<tr class="work-row" data-repeat="task"[\s\S]*?<\/tr>/, (row) => matches.slice((page - 1) * size, page * size).map((task) => {
      const values = { projectName: projectFor(task).name, moduleName: modules.find((module) => module.id === task.moduleId)?.name || '공통', statusLabel: labels[task.status],
        priorityLabel: labels[task.priority], roleLabel: labels[task.role], dueLabel: task.due || '미지정', updatedLabel: task.updated };
      return row.replace('<a class="task-link">작업 제목</a>', '<a class="task-link" href="' + taskUrl(task) + '">' + escapeHtml(task.title) + '</a>')
        .replace(/data-task="(\w+)">[^<]+/g, (_, key) => 'data-task="' + key + '" data-tone="' + escapeHtml(values[key]) + '">' + escapeHtml(values[key]))
        .replace('<small class="mobile-overdue">지연</small>', (label) => isOverdue(task) ? label : '')
        .replace('<small class="late">지연</small>', (label) => isOverdue(task) ? label : '');
    }).join('\n')).replace(/(<nav class="pagination"[^>]*>)[\s\S]*?(<\/nav>)/, (_, open, close) => {
      const previous = page > 1 ? '<a href="' + url({ page: page - 1 }) + '">이전</a>' : '';
      const next = page < pageCount ? '<a href="' + url({ page: page + 1 }) + '">다음</a>' : '';
      return open + previous + '<span>' + page + ' / ' + pageCount + '</span>' + next + close;
    })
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

const previewCss = css + '\n.preview-label { position: fixed; bottom: 6px; right: 6px; background: white; color: #596880; border: 1px solid #e2e8f2; border-radius: 4px; padding: 2px 5px; font-size: 10px; pointer-events: none; }\n';
const { projectRoute, previewTasks, participation, inbox, notifyAdmins, unreadCount } = await createProjectPreview({ read, shell, escapeHtml, myTasks: tasks });
const { accountRoute, accountFor, auth } = createAccountPreview({ login, signup, invitationTemplate: await read('templates/account/invitation.html'), deletedTemplate: await read('templates/account/deleted.html'), shell, escapeHtml, participation });
// Preview fixtures for both read and unread management notifications.
for (const sample of [
  {kind:'운영 오류',title:'운영 응답을 확인해 주세요',subject:'오류가 반복된 예시입니다. 운영 상태를 열어 점검할 수 있습니다.',url:'/admin/operations',time:'12. 03. 11:10'},
  {kind:'인계 필요',title:'비활성화 전에 담당 업무를 인계해 주세요',subject:'플랫폼 · DF-001에 담당 모듈과 미완료 작업이 있습니다.',url:'/admin/users/1',time:'12. 03. 10:35'},
  {kind:'계정 보호',title:'마지막 관리자 비활성화가 차단되었습니다',subject:'관리자 계정을 추가한 뒤 권한을 다시 확인해 주세요.',url:'/admin/users',time:'12. 03. 09:20'},
  {kind:'프로젝트 보호',title:'마지막 활성 매니저를 확인해 주세요',subject:'후임 매니저를 지정한 뒤 기존 권한을 회수할 수 있습니다.',url:'/admin/projects/1',time:'12. 02. 16:30',read:true},
  {kind:'운영 오류',title:'운영 상태 재확인 요청',subject:'이전 오류를 검토한 알림입니다.',url:'/admin/operations',time:'12. 02. 14:05',read:true},
].reverse()) {
  notifyAdmins(auth,{...sample,key:'preview-'+sample.title,title:'[예시] '+sample.title});
}
function personalize(html, account) {
  const user=participation.person(account);
  const admin=auth.isAdmin(account?.email);
  const channels=(admin?['management','work']:['work']).map(key=>{
    const latest=inbox(user,key).slice(0,3);
    return {key,latest,empty:!latest.length,url:'/notifications?channel='+key,hidden:admin && key!=='management'};
  });
  const workCount=unreadCount(user), managementCount=admin?unreadCount(user,'management'):0;
  const count=workCount+managementCount;
  const dropdown=draftMarkup(fragment('details','inbox'),{admin,channels,workLabel:'업무 '+workCount,managementLabel:'관리 '+managementCount,countLabel:'읽지 않은 알림 '+count+'개'},escapeHtml);
  html = html.replace(/<a class="toolbar-notifications[^"]*" href="\/notifications">[\s\S]*?<\/a>/, () => count ? dropdown.replace('class="toolbar-notifications"', 'class="toolbar-notifications has-unread"') : dropdown);
  if (auth.isAdmin(account?.email)) html=html.replace('<!-- admin-navigation -->','<a href="/admin/users"'+(html.includes('class="content project-content admin-page"')?' aria-current="page"':'')+'><span class="nav-icon" aria-hidden="true">⚙</span>관리자</a>').replace('<li><a href="/account/settings">','<li><a href="/admin/users">관리자</a></li><li><a href="/admin/operations">운영 상태</a></li><li><a href="/account/settings">');
  if (!account?.name) return html;
  return html.replaceAll('aria-hidden="true">최</span>', () => 'aria-hidden="true">' + escapeHtml(Array.from(account.name)[0]) + '</span>');
}
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1:' + port);
  function send(status, type, content, headers = {}) {
    response.writeHead(status, { ...headers, 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(content);
  }
  try {
    const account = accountFor(request);
    const expired = !account && /(?:^|;\s*)devflow_preview=/.test(request.headers.cookie || '');
    const protectedPath = /^\/(?:admin|my|projects|project-join-requests|notifications|search|account)(?:\/|$)/.test(url.pathname);
    const page = await accountRoute(request, url) || ((expired || (!account && participation.disabled.has(1))) && protectedPath ? { status:303, location:'/login' } : await projectRoute(request, url, account, auth));
    if (page?.location) {
      if (request.method === 'POST' && request.headers.accept === 'application/vnd.devflow.navigation+json') {
        return send(200, 'application/json', JSON.stringify({ location: page.location }), page.headers);
      }
      response.writeHead(page.status, { ...page.headers, Location: page.location, 'Cache-Control': 'no-store' });
      return response.end();
    }
    if (page?.bytes) {
      response.writeHead(page.status, { ...page.headers, 'Cache-Control': 'no-store' });
      return response.end(page.bytes);
    }
    if (page) return send(page.status, 'text/html', personalize(page.html, accountFor(request)), page.headers);
  } catch (error) {
    const trace = randomUUID();
    console.error('Preview error', trace, error);
    notifyAdmins(auth,{key:'server-error',kind:'운영 오류',title:'미리보기 서버에서 오류가 발생했습니다',subject:'운영 상태와 로그를 확인하세요. 추적 ID '+trace,url:'/admin/operations'});
    const html = shell('<html lang="ko"><head><title>서버 오류 · DevFlow</title></head><body><main class="content"><section class="panel empty"><h1>화면을 불러오지 못했습니다</h1><p>내 작업에서 다시 시도하세요. 문제가 계속되면 아래 추적 ID를 전달하세요.</p><p>추적 ID <code>' + trace + '</code></p><a href="/my/tasks">내 작업으로</a></section></main></body></html>');
    return send(500, 'text/html', '<!doctype html>'+html, {'X-Trace-Id':trace});
  }
  if (request.method !== 'GET') return send(405, 'text/plain', '지원하지 않는 미리보기 요청입니다.');
  if (url.pathname === '/favicon.svg') return send(200, 'image/svg+xml', favicon);
  if (url.pathname === '/favicon.ico') {
    response.writeHead(302, { Location: '/favicon.svg' });
    return response.end();
  }
  if (url.pathname === '/css/devflow.css') return send(200, 'text/css', previewCss);
  if (url.pathname === '/js/devflow.js') return send(200, 'application/javascript', js);
  if (url.pathname === '/my/tasks') return send(200, 'text/html', personalize(renderWork(url.searchParams, participation.person(accountFor(request))), accountFor(request)));
  send(404, 'text/html', '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>미리보기 범위</title><main><h1>이 화면은 이후 묶음에서 연결합니다</h1><a href="/my/tasks">내 작업으로 돌아가기</a></main>');
});

const port = Number(process.env.DEVFLOW_PREVIEW_PORT || 4173);
server.listen(port, '127.0.0.1', () => console.log('DevFlow preview: http://127.0.0.1:' + port));
