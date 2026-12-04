import { AsyncLocalStorage } from 'node:async_hooks';
import { createParticipation } from './preview-participation.mjs';
import { createAdmin } from './preview-admin.mjs';
import { createPersonal } from './preview-personal.mjs';
import { createPreviewCollaboration } from './preview-collaboration.mjs';
import { createTaskPreview, preparePreviewTasks, newTimestamp } from './preview-tasks.mjs';

export const projects = [
  { id: 1, name: '플랫폼', description: '인증, 세션과 작업 관리 흐름을 개선합니다.', periodLabel: '2026.11.02 – 2026.12.18', managerIds: [1], joinPolicy: 'APPLICATION_AND_INVITE' },
  { id: 2, name: '고객 포털', description: '고객 문의와 알림을 한곳에서 관리합니다.', periodLabel: '2026.11.16 – 2027.01.08', managerIds: [3], joinPolicy: 'INVITE_ONLY' },
  { id: 3, name: '플랫폼', description: '다음 분기 플랫폼 업무를 준비하는 프로젝트입니다.', periodLabel: '2026.12.01 – 2027.02.26', managerIds: [4], joinPolicy: 'APPLICATION_AND_INVITE' },
  { id: 4, name: '운영 개선', description: '마무리된 운영 개선 프로젝트의 업무 이력입니다.', periodLabel: '2026.08.03 – 2026.10.30', managerIds: [1], archived: true, joinPolicy: 'INVITE_ONLY' },
  { id: 5, name: '배포 점검 자동화', description: '배포 전 점검과 결과 공유 절차를 정리했습니다.', periodLabel: '2026.10.05 – 2026.11.20', managerIds: [1], completed: true, joinPolicy: 'INVITE_ONLY' },
  { id: 6, name: '서비스 품질 개선', description: '서비스 테스트와 릴리스 점검을 함께 진행합니다.', periodLabel: '상시', managerIds: [3], joinPolicy: 'APPLICATION_AND_INVITE' },
].map((project) => ({ ...project, code: 'DF-' + String(project.id).padStart(3, '0') }));

export const modules = [
  { id: 11, projectId: 1, name: '계정', description: '로그인, 세션 관리와 계정 접근 흐름을 담당합니다.', leadUserId: 1 },
  { id: 12, projectId: 1, name: '공통', description: '작업 화면에서 함께 쓰는 동작과 링크를 관리합니다.', leadUserId: 2 },
  { id: 13, projectId: 1, name: '운영 준비', description: '릴리스와 운영 전달 사항을 정리합니다.', leadUserId: null },
  { id: 21, projectId: 2, name: '알림', description: '알림 수신과 목록 접근성을 담당합니다.', leadUserId: 3 },
  { id: 41, projectId: 4, name: '운영 모니터링', description: '운영 지표 검토 기록입니다.', leadUserId: 1 },
  { id: 51, projectId: 5, name: '배포 점검', description: '릴리스 검토와 배포 체크리스트를 관리합니다.', leadUserId: 1 },
];

const people = new Map([[1, '최승호'], [2, '박준호'], [3, '김서현'], [4, '윤지민']]);
const memberships = new Map([[1, [1, 2, 4]], [2, [1, 3]], [3, [1, 4]], [4, [1, 2]], [5, [1, 2]], [6, [3]]]);
const statusLabels = { TODO: '할 일', IN_PROGRESS: '진행 중', IN_REVIEW: '검토 중', DONE: '완료' };
const extraTasks = [
  { id: 101, projectId: 1, moduleId: 11, title: '세션 만료 안내 문구 확인', status: 'TODO', due: '2026-11-28', updated: '2026-12-01 10:15', ownerId: 2 },
  { id: 102, projectId: 1, moduleId: 12, title: '공통 오류 화면 검토', status: 'IN_PROGRESS', due: '2026-12-07', updated: '2026-11-30 15:45', ownerId: 2 },
  { id: 103, projectId: 1, moduleId: 11, title: '로그인 레이블 연결', status: 'DONE', due: '2026-11-24', updated: '2026-11-29 14:20', ownerId: 4 },
  { id: 104, projectId: 1, moduleId: 12, title: '작업 상세 진입 흐름 검토', status: 'IN_REVIEW', due: '2026-12-11', updated: '2026-12-01 10:45', ownerId: 4 },
  { id: 105, projectId: 1, moduleId: 12, title: '공통 버튼 스타일 통일', status: 'DONE', due: '2026-11-27', updated: '2026-11-27 15:20', ownerId: 2 },
  { id: 401, projectId: 4, moduleId: 41, title: '대시보드 지표 정리', status: 'DONE', due: '2026-10-30', updated: '2026-10-29 10:30', ownerId: 1 },
  { id: 501, projectId: 5, moduleId: 51, title: '배포 전 점검표 확정', status: 'DONE', due: '2026-11-18', updated: '2026-11-18 15:00', ownerId: 1 },
  { id: 502, projectId: 5, moduleId: 51, title: '운영팀에 배포 절차 공유', status: 'DONE', due: '2026-11-20', updated: '2026-11-20 11:00', ownerId: 2 },
];
const today = '2026-12-01';
const weekEnd = '2026-12-08';
const openTask = (task) => task.status !== 'DONE';
export const isOverdue = (task) => openTask(task) && Boolean(task.due) && task.due < today;
export const isDueSoon = (task) => openTask(task) && task.due >= today && task.due <= weekEnd;
const projectPath = (id) => '/projects/' + id;
const modulePath = (module) => projectPath(module.projectId) + '/modules/' + module.id;

// The draft markers bind sample values to the publishing markup for local preview.
export function draftMarkup(html, model, escapeHtml) {
  const lookup = (key) => key.split('.').reduce((value, part) => value?.[part], model);
  const section = /<([a-z][\w-]*)\b[^>]*\bdata-(if|each)="([\w.]+)"[^>]*>/i.exec(html);
  if (section) {
    const [opening, tag, operation, key] = section;
    const tags = new RegExp('<(/?)' + tag + '\\b[^>]*>', 'gi');
    tags.lastIndex = section.index + opening.length;
    let depth = 1;
    let end;
    while ((end = tags.exec(html))) {
      depth += end[1] ? -1 : 1;
      if (depth === 0) break;
    }
    if (!end) throw Error('Unclosed draft block: ' + key);
    const block = opening.replace(' data-' + operation + '="' + key + '"', '') +
      html.slice(section.index + opening.length, tags.lastIndex);
    const value = lookup(key);
    const bound = operation === 'each'
      ? (value || []).map((row) => draftMarkup(block, { ...model, row }, escapeHtml)).join('')
      : value ? draftMarkup(block, model, escapeHtml) : '';
    return draftMarkup(html.slice(0, section.index), model, escapeHtml) + bound +
      draftMarkup(html.slice(tags.lastIndex), model, escapeHtml);
  }
  return html
    .replace(/<([a-z][\w-]*)\b([^>]*?)\sdata-text="([\w.]+)"([^>]*)>[^<]*<\/\1>/gi,
      (_, tag, before, key, after) => '<' + tag + before + after + '>' + escapeHtml(lookup(key) ?? '') + '</' + tag + '>')
    .replace(/<[a-z][\w-]*\b[^>]*>/gi, (element) => {
      for (const [, binding, key] of element.matchAll(/\sdata-(placeholder|id|for|name|href|action|value|max|label|palette|current|selected|accent|invalid|error-ref|open|checked|hidden|aria-sort|class|datetime|title|tone-bind|step)="([\w.]+)"/g)) {
        element = element.replace(' data-' + binding + '="' + key + '"', '');
        const value = lookup(key);
        if (binding === 'accent') {
          if (value) element = element.replace(/class="([^"]+)"/, 'class="$1 badge-accent"');
          continue;
        }
        if (binding === 'invalid' || binding === 'error-ref') {
          const errorId = binding === 'invalid' ? key.replace(/Error$/, '-error') : value;
          if (value) element = element.replace(/>$/, ' aria-invalid="true" aria-describedby="' + escapeHtml(errorId) + '">');
          continue;
        }
        if (['selected', 'open', 'checked', 'hidden'].includes(binding)) {
          if (value) element = element.replace(/>$/, ' ' + binding + '>');
          continue;
        }
        const attribute = ({ current: 'aria-current', step: 'aria-current', label: 'aria-label', palette: 'data-variant', 'tone-bind': 'data-tone' })[binding] || binding;
        if (['current', 'step', 'aria-sort'].includes(binding) && !value) continue;
        element = element.replace(new RegExp('\\s' + attribute + '="[^"]*"'), '')
          .replace(/>$/, () => ' ' + attribute + '="' + escapeHtml(binding === 'current' ? 'page' : binding === 'step' ? 'step' : value ?? '') + '">');
      }
      return element;
    });
}

export async function createProjectPreview({ read, shell, escapeHtml, myTasks }) {
  const viewers = new AsyncLocalStorage();
  const getViewer = () => viewers.getStore() || 1;
  const views = new Map(await Promise.all(
    ['index', 'dashboard', 'modules/index', 'modules/detail', 'editor', 'members', 'join', 'handoff']
      .map(async (view) => [view, await read('templates/projects/' + view + '.html')]),
  ));
  for (const view of ['tasks/project-list', 'tasks/detail', 'tasks/editor', 'notifications', 'search', 'account/settings', 'account/deletion', 'admin']) views.set(view, await read('templates/' + view + '.html'));
  const allTasks = [...myTasks, ...extraTasks];
  preparePreviewTasks(allTasks);
  const flashes = new Map();
  let nextModuleId = 50;

  const projectTasks = (project) => allTasks.filter((task) => task.projectId === project.id);
  function projectModel(project) {
    const manager = participation.manages(project, getViewer());
    project = { ...project, manager, role: manager ? '프로젝트 매니저' : '참여자' };
    const url = projectPath(project.id);
    const archivedQuery = project.archived ? '?archived=true' : '';
    const tasks = projectTasks(project).filter((task) => !task.archived);
    const done = tasks.filter((task) => task.status === 'DONE').length;
    return {
      ...project, url, archived: Boolean(project.archived), completed: Boolean(project.completed && !project.archived),
      statusLabel: project.archived ? '보관됨' : project.completed ? '완료' : '진행 중',
      statusTone: project.archived ? 'TODO' : project.completed ? 'DONE' : 'IN_PROGRESS',
      workOpen: !project.archived && !project.completed,
      roleLabel: project.role, linkLabel: project.name + ' · ' + project.code + ' · ' + project.role + ' 대시보드 보기',
      highlightRole: project.manager && !project.archived,
      membersLabel: participation.members(project.id).length + '명',
      openLabel: tasks.filter(openTask).length + '건',
      hasProgress: tasks.length > 0, done, taskCount: tasks.length,
      progressLabel: tasks.length ? '작업 ' + done + '/' + tasks.length + '건 완료' : '등록된 작업 없음',
      modulesUrl: url + '/modules' + archivedQuery, tasksUrl: url + '/tasks' + archivedQuery,
      newModuleUrl: url + '/modules/new',
      settingsUrl: url + '/settings', membersUrl: url + '/members', archiveUrl: url + '/archive',
      completionUrl: url + (project.completed ? '/reopen' : '/complete'),
      completionLabel: project.completed ? '프로젝트 다시 열기' : '프로젝트 완료',
      completionHelp: project.completed ? '다시 열면 모듈과 작업을 추가하거나 변경할 수 있습니다.' : '완료하면 새 모듈과 작업 추가 및 기존 업무 변경이 중지됩니다. 협업 기록은 계속 이용할 수 있습니다.',
    };
  }
  function moduleModel(module, project) {
    const url = modulePath(module);
    const effectiveArchived = Boolean(module.archived || project.archived);
    const ownTasks = projectTasks(project).filter((task) => task.moduleId === module.id && (effectiveArchived || !task.archived));
    const completedCount = ownTasks.filter((task) => task.status === 'DONE').length;
    const completionPercent = ownTasks.length ? Math.round(100 * completedCount / ownTasks.length) : 0;
    const leadName = people.get(module.leadUserId);
    return {
      ...module, effectiveArchived, url, editUrl: url + '/edit', archiveUrl: url + '/archive', leadUrl: url + '/lead',
      tasksUrl: project.url + '/tasks?moduleId=' + module.id + (effectiveArchived ? '&archived=true' : ''),
      newTaskUrl: project.url + '/tasks/new?moduleId=' + module.id,
      leadLabel: '책임자 ' + (leadName || '미지정'), leadName: leadName || '미지정', hasLead: Boolean(leadName),
      ownTasks, completedCount, progressMax: Math.max(1, ownTasks.length),
      completionLabel: ownTasks.length ? '전체 ' + ownTasks.length + '건 중 ' + completedCount + '건 완료' : '등록된 작업 없음',
      completionPercentLabel: completionPercent + '%',
      inProgressLabel: '진행 중 ' + ownTasks.filter((task) => task.status === 'IN_PROGRESS').length + '건',
      inReviewLabel: '검토 중 ' + ownTasks.filter((task) => task.status === 'IN_REVIEW').length + '건',
      openLabel: '미완료 ' + ownTasks.filter(openTask).length + '건',
      allTasksDone: !effectiveArchived && ownTasks.length > 0 && completedCount === ownTasks.length,
      detailLinkLabel: module.name + ' 모듈 상세 보기',
    };
  }
  const taskRow = (task, detailLabel = statusLabels[task.status]) => ({
    title: task.title, status: task.status, url: projectPath(task.projectId) + '/tasks/' + task.id,
    moduleName: modules.find((module) => module.id === task.moduleId)?.name || '공통', detailLabel,
  });
  const statusRows = (tasks, url) => Object.entries(statusLabels).map(([key, label]) => ({
    code: key, label, count: tasks.filter((task) => task.status === key).length,
    url: url + (url.includes('?') ? '&' : '?') + 'status=' + key,
  }));
  const canManage = (project) => project?.manager && !project.archived;

  function chrome(template, data) {
    const { project } = data;
    const projectChoices = projects.filter((option) => !option.archived && memberships.get(option.id)?.includes(getViewer())).map(projectModel).map((option) =>
      '<li><a href="' + projectPath(option.id) + '">' + escapeHtml(option.code + ' · ' + option.name + ' · ' + option.role) + '</a></li>').join('');
    return shell(template, true)
      .replace(/<title>[^<]*<\/title>/, (title) => data.pageTitle ? '<title>' + escapeHtml(data.pageTitle) + ' · DevFlow</title>' : title)
      .replace(/(<a[^>]+data-nav="my-tasks"[^>]*?) aria-current="page"/, '$1')
      .replace('data-nav="projects"', 'data-nav="projects"' + (!project && !data.personal && !data.admin ? ' aria-current="page"' : ''))
      .replace('href="/notifications"><span class="nav-icon', 'href="/notifications"' + (data.notifications ? ' aria-current="page"' : '') + '><span class="nav-icon')
      .replace('<span data-current-project>모든 프로젝트</span>', () => '<span data-current-project>' + escapeHtml(project ? project.code + ' · ' + project.name : '모든 프로젝트') + '</span>')
      .replace('<li><a href="/my/tasks">모든 프로젝트</a></li>', '<li><a href="/projects">모든 프로젝트</a></li>')
      .replace(/<li><a href="\/my\/tasks\?projectId=1">.*?<\/li>/, () => projectChoices)
      .replace(/<span class="sr-only unread-count">[^<]+<\/span>/, '');
  }
  const display = (view, data, status = 200) => ({
    status, html: draftMarkup(chrome(views.get(view), data), data, escapeHtml),
  });
  function feedback(status, title, description, data = {}, content = '') {
    const template = views.get('index').replace(/<main\b[^>]*>[\s\S]*?<\/main>/,
      () => '<main id="main" tabindex="-1" class="content project-content"><section class="panel empty"><h1>' +
        escapeHtml(title) + '</h1><p>' + escapeHtml(description) + '</p><a href="' +
        (data.project?.url || '/projects') + '">' + (data.project ? '프로젝트 대시보드' : '프로젝트 목록') +
        '</a></section>' + content + '</main>');
    return { status, html: draftMarkup(chrome(template, { ...data, pageTitle: title }), data, escapeHtml) };
  }
  function finish(path, message, area) {
    const pathname = path.split(/[?#]/, 1)[0];
    flashes.set(pathname, area === 'comments' ? { commentSuccessMessage: message } : { successMessage: message });
    return { status: 303, location: path };
  }
  function moduleDetail(data, module, status = 200, errors = {}) {
    const project = data.project;
    const ownTasks = module.ownTasks;
    const showRecords = module.effectiveArchived || project.completed;
    const detailTasks = showRecords ? ownTasks : ownTasks.filter(openTask);
    const manageable = canManage(project) && project.workOpen && !module.effectiveArchived;
    const archiveBlocked = ownTasks.some((task) => !task.archived);
    return display('modules/detail', {
      ...data, ...errors, module, pageTitle: module.name, effectiveArchived: module.effectiveArchived,
      moduleListUrl: project.url + '/modules' + (module.effectiveArchived ? '?archived=true' : ''),
      canManageModule: manageable, canCreateTask: project.workOpen && !module.effectiveArchived,
      archiveBlocked: manageable && archiveBlocked, canArchiveModule: manageable && !archiveBlocked,
      archiveNeedsAttention: status === 409, manageNeedsAttention: status === 409 || Boolean(errors.leadError),
      leadOptions: participation.members(project.id).map((id) => ({ id, name: people.get(id), selected: id === module.leadUserId })),
      statusRows: statusRows(ownTasks, module.tasksUrl),
      taskSection: showRecords ? '작업 기록' : '미완료 작업',
      queueCount: detailTasks.length + '건',
      emptyQueue: showRecords ? '표시할 작업 기록이 없습니다.' : '미완료 작업이 없습니다.',
      moduleTasks: detailTasks.map((task) => taskRow(task)),
      hasModuleTasks: detailTasks.length > 0, noModuleTasks: detailTasks.length === 0,
    }, status);
  }
  function editor(data, module, isSettings, submitted, errors = {}) {
    const { project } = data;
    const entity = isSettings ? project : module;
    const editing = Boolean(module);
    const policy = submitted ? submitted.get('joinPolicy') : project.joinPolicy;
    const editorTitle = isSettings ? '프로젝트 설정' : editing ? '모듈 편집' : '모듈 추가';
    return display('editor', {
      ...data, ...errors, isSettings,
      editorTitle, pageTitle: editorTitle,
      editorDescription: isSettings ? '프로젝트 정보와 참여 방식을 변경합니다.' : editing ? '모듈 이름과 설명을 수정합니다.' : '업무를 나눌 모듈의 이름과 설명을 입력합니다.',
      formAction: isSettings ? project.settingsUrl : editing ? module.editUrl : project.modulesUrl,
      cancelUrl: isSettings ? project.url : editing ? module.url : project.modulesUrl,
      submitLabel: editing || isSettings ? '변경 저장' : '모듈 추가',
      nameValue: submitted ? submitted.get('name') || '' : entity?.name || '',
      descriptionValue: submitted ? submitted.get('description') || '' : entity?.description || '',
      openPolicy: policy === 'APPLICATION_AND_INVITE', inviteOnlyPolicy: policy === 'INVITE_ONLY',
    }, errors.formError ? 422 : 200);
  }

  const collaboration = createPreviewCollaboration({ people, getViewer, now: newTimestamp, finish });
  const taskRoute = createTaskPreview({ collaboration, getViewer, tasks: allTasks, people, memberships: {get:id=>participation.members(id)}, display, finish, feedback, isOverdue, isDueSoon });
  const participation = createParticipation({ collaboration, projects, modules, tasks: allTasks, memberships, people, display, feedback, projectModel });
  const personal = createPersonal({ projects, modules, tasks: allTasks, people, memberships, participation, display, feedback, statusLabels });
  const adminRoute=createAdmin({projects,modules,tasks:allTasks,memberships,participation,display,feedback,notifyAdmins:personal.notifyAdmins});
  async function projectRoute(request, url, account, auth) {
    if(url.pathname.startsWith('/admin/')) return adminRoute(request,url,account,auth);
    const workspacePage = await personal.route(request, url, account, auth);
    if (workspacePage) return workspacePage;
    const joined = await participation.route(request, url, account);
    if (joined) return joined;
    const viewer = participation.person(account);
    const { pathname, searchParams: query } = url;
    if (pathname !== '/projects' && !pathname.startsWith('/projects/')) return null;
    if (request.method !== 'GET' && request.method !== 'POST') return feedback(405, '지원하지 않는 요청', '프로젝트 목록에서 다시 시작해 주세요.');
    const archived = query.get('archived') === 'true';
    const activeView = !archived;
    const emptySample = query.get('sample') === 'empty';
    if (pathname === '/projects') {
      if (request.method !== 'GET') return feedback(405, '지원하지 않는 요청', '프로젝트 목록은 조회할 수 있습니다.');
      const list = (emptySample ? [] : projects.filter((item) => memberships.get(item.id)?.includes(viewer) && Boolean(item.archived) === archived)).map(projectModel);
      const groups = archived ? [['보관됨', list]] : [
        ['진행 중', list.filter((item) => item.workOpen)],
        ['완료', list.filter((item) => item.completed)],
      ];
      return display('index', {
        groups: groups.filter(([, items]) => items.length).map(([title, items]) => ({ title, items, count: items.length + '개' })),
        archived, activeView, listUrl: '/projects', archivedUrl: '/projects?archived=true',
        noProjects: list.length === 0,
        canRequestFromList: activeView && list.length > 0,
        emptyTitle: archived ? '보관된 프로젝트가 없습니다' : '참여 중인 프로젝트가 없습니다',
      });
    }
    const [, , projectId, section, moduleId, operation, ...extra] = pathname.split('/');
    if (!/^\d+$/.test(projectId) || (['modules', 'tasks'].includes(section) && moduleId && moduleId !== 'new' && !/^\d+$/.test(moduleId))) {
      return feedback(400, '프로젝트 주소를 확인해 주세요', '프로젝트나 작업 번호를 읽을 수 없습니다.');
    }
    const record = projects.find((item) => String(item.id) === projectId);
    if (!record || !memberships.get(record.id)?.includes(viewer) || (section !== 'tasks' && extra.length)) return feedback(404, '프로젝트 페이지를 찾을 수 없습니다', '열 수 있는 프로젝트를 목록에서 선택해 주세요.');
    const project = projectModel(record);
    const isManager = canManage(project);
    const flash = request.method === 'GET' ? flashes.get(pathname) : undefined;
    const data = {
      project, canManage: isManager, archived, activeView,
      dashboardCurrent: !section || section === 'settings', modulesCurrent: section === 'modules', tasksCurrent: section === 'tasks',
      sectionLabel: ({ modules: '모듈', settings: '설정' })[section] || '대시보드',
      ...flash,
    };
    if (flash) flashes.delete(pathname);
    const ownModules = modules.filter((item) => item.projectId === project.id);
    if (section === 'tasks') return taskRoute(request, query, data, ownModules, moduleId, [operation, ...extra].filter(Boolean).join('/'), record);
    const moduleRecord = ownModules.find((item) => String(item.id) === moduleId);
    const module = moduleRecord ? moduleModel(moduleRecord, project) : null;
    const forbidden = () => feedback(403, '프로젝트 관리 권한이 없습니다', '프로젝트 매니저가 이 작업을 진행할 수 있습니다.', data);
    const missing = () => feedback(404, '페이지를 찾을 수 없습니다', '프로젝트 대시보드로 돌아가 다시 확인해 주세요.', data);
    const archivedConflict = () => feedback(409, '보관된 업무를 변경할 수 없습니다', '최신 상태와 기존 기록은 프로젝트에서 확인할 수 있습니다.', data);
    const completedConflict = () => feedback(409, '완료된 프로젝트입니다', '작업과 모듈을 변경하려면 프로젝트 설정에서 다시 열어 주세요.', data);

    if (request.method === 'POST') {
      const isSettings = section === 'settings' && !moduleId;
      const archiveProject = section === 'archive' && !moduleId;
      const changeCompletion = ['complete', 'reopen'].includes(section) && !moduleId;
      const newModule = section === 'modules' && !moduleId;
      const changeModule = section === 'modules' && ['edit', 'lead', 'archive'].includes(operation);
      if (!(isSettings || archiveProject || changeCompletion || newModule || changeModule) || (changeModule && !module)) return missing();
      if (!project.manager) return forbidden();
      if (project.archived || module?.effectiveArchived) return archivedConflict();
      if (changeCompletion) {
        const completing = section === 'complete';
        if (project.completed === completing) return { status: 303, location: project.url };
        record.completed = completing;
        return finish(project.url, completing ? '프로젝트를 완료했습니다.' : '프로젝트를 다시 열었습니다.');
      }
      if (project.completed && (newModule || changeModule)) return completedConflict();
      let body = '';
      for await (const chunk of request) {
        body += chunk;
        if (body.length > 16000) return feedback(413, '제출 내용이 너무 깁니다', '설명을 줄여서 다시 시도해 주세요.', data);
      }
      if (record.archived || moduleRecord?.archived) return archivedConflict();
      if (record.completed && (newModule || changeModule)) return completedConflict();
      const form = new URLSearchParams(body);
      if (archiveProject) {
        record.archived = true;
        return finish(project.url, '프로젝트를 보관했습니다.');
      }
      if (operation === 'archive') {
        if (projectTasks(project).some((task) => task.moduleId === module.id && !task.archived)) {
          return moduleDetail(data, module, 409, { formError: '미보관 작업이 남아 있어 모듈을 보관할 수 없습니다.' });
        }
        moduleRecord.archived = true;
        return finish(module.url, '모듈을 보관했습니다.');
      }
      if (operation === 'lead') {
        const selected = form.get('leadUserId') || '';
        const id = Number(selected);
        if (selected && !participation.members(project.id).includes(id)) {
          return moduleDetail(data, module, 422, {
            formError: '책임자 지정을 완료하지 못했습니다.', leadError: '같은 프로젝트의 활성 참여자를 선택해 주세요.',
          });
        }
        moduleRecord.leadUserId = selected ? id : null;
        return finish(module.url, '모듈 책임자를 변경했습니다.');
      }
      const name = (form.get('name') || '').trim();
      const description = (form.get('description') || '').trim();
      let nameError = !name || name.length > 100 ? '이름을 1자 이상 100자 이하로 입력해 주세요.' : '';
      if (!isSettings && name && ownModules.some((item) => item.id !== module?.id && item.name.toLowerCase() === name.toLowerCase())) {
        nameError = '이 프로젝트에서 이미 사용 중인 모듈 이름입니다.';
      }
      const policy = form.get('joinPolicy');
      const policyError = isSettings && !['INVITE_ONLY', 'APPLICATION_AND_INVITE'].includes(policy) ? '참여 방식을 선택해 주세요.' : '';
      if (nameError || policyError) return editor(data, module, isSettings, form, { formError: '입력 내용을 확인해 주세요.', nameError, policyError });
      if (isSettings) {
        Object.assign(record, { name, description, joinPolicy: policy });
        return finish(project.url, '프로젝트 설정을 저장했습니다.');
      }
      if (module) {
        Object.assign(moduleRecord, { name, description });
        return finish(module.url, '모듈을 수정했습니다.');
      }
      const created = { id: nextModuleId++, projectId: project.id, name, description, leadUserId: null };
      modules.push(created);
      return finish(modulePath(created), '모듈을 추가했습니다.');
    }

    if (!section) {
      const tasks = project.archived ? [] : projectTasks(project).filter((task) =>
        !task.archived && !ownModules.find((item) => item.id === task.moduleId)?.archived);
      const overdue = project.workOpen ? tasks.filter(isOverdue) : [];
      const dueSoon = project.workOpen ? tasks.filter(isDueSoon) : [];
      const moduleRows = ownModules.filter((item) => !item.archived).map((item) => moduleModel(item, project));
      const ownerCounts = new Map();
      for (const task of tasks.filter(openTask)) {
        if (task.ownerId) ownerCounts.set(task.ownerId, (ownerCounts.get(task.ownerId) || 0) + 1);
      }
      const ownerRows = Array.from(ownerCounts, ([id, count]) => ({ name: people.get(id), countLabel: count + '건', url: project.tasksUrl + '?ownerId=' + id + '&open=true' }));
      const recentActivity = tasks.toSorted((first, second) => second.updated.localeCompare(first.updated)).slice(0, 10)
        .map((task) => taskRow(task, task.updated));
      const overdueUrl = project.tasksUrl + '?due=overdue';
      const dueSoonUrl = project.tasksUrl + '?due=soon';
      const byStatus = statusRows(tasks, project.tasksUrl);
      const inProgress = byStatus.find((item) => item.code === 'IN_PROGRESS');
      const completed = byStatus.find((item) => item.code === 'DONE').count;
      const progressMetric = (metric, value, label) => ({
        ...metric, hasProgress: true, progressValue: value,
        progressLabel: tasks.length ? '전체 ' + tasks.length + '건 중 ' + value + '건 ' + label : '등록된 작업 없음',
      });
      return display('dashboard', {
        ...data, pageTitle: project.name, activeProject: !project.archived, canAddModule: isManager && project.workOpen,
        metrics: [
          progressMetric({ code: 'TOTAL', label: '전체 작업', count: tasks.length, url: project.tasksUrl }, completed, '완료'),
          progressMetric(inProgress, inProgress.count, '진행 중'),
          { code: 'OVERDUE', label: '지연', count: overdue.length, url: overdueUrl },
          { code: 'DUE_SOON', label: '7일 내 마감', count: dueSoon.length, url: dueSoonUrl },
        ],
        statusRows: byStatus, progressMax: Math.max(1, tasks.length), noTasks: tasks.length === 0,
        moduleRows, hasModules: moduleRows.length > 0, noModules: moduleRows.length === 0,
        overdueTasks: overdue.map((task) => taskRow(task, task.due)), hasOverdue: overdue.length > 0, noOverdue: overdue.length === 0, overdueUrl,
        dueSoonTasks: dueSoon.map((task) => taskRow(task, task.due)), hasDueSoon: dueSoon.length > 0, noDueSoon: dueSoon.length === 0, dueSoonUrl,
        ownerRows, hasOwners: ownerRows.length > 0, noOwners: ownerRows.length === 0,
        recentActivity, hasActivity: recentActivity.length > 0, noActivity: recentActivity.length === 0,
      });
    }
    if (section === 'settings' && !moduleId) {
      if (!project.manager) return forbidden();
      return project.archived ? archivedConflict() : editor(data, null, true);
    }
    if (section === 'modules') {
      if (!moduleId) {
        const list = ownModules.filter((item) => Boolean(item.archived || project.archived) === archived)
          .map((item) => moduleModel(item, project));
        return display('modules/index', {
          ...data, modules: list, listUrl: project.url + '/modules', archivedUrl: project.url + '/modules?archived=true',
          hasModules: list.length > 0, noModules: list.length === 0,
          emptyTitle: archived ? '보관된 모듈이 없습니다' : '아직 등록된 모듈이 없습니다',
          memberEmpty: activeView && project.workOpen && !project.manager, canAddInList: isManager && activeView && project.workOpen,
        });
      }
      if ((moduleId === 'new' && !operation) || (module && operation === 'edit')) {
        if (!project.manager) return forbidden();
        if (project.archived || module?.effectiveArchived) return archivedConflict();
        return project.completed ? completedConflict() : editor(data, module, false);
      }
      if (module && !operation) return moduleDetail(data, module);
      return missing();
    }
    return missing();
  }
  return { projectRoute: (req,url,account,auth) => viewers.run(participation.person(account), () => projectRoute(req,url,account,auth)), participation, inbox: personal.inbox, notifyAdmins:personal.notifyAdmins, unreadCount: personal.count, previewTasks: allTasks };
}
