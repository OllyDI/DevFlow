import { randomUUID } from 'node:crypto';

const statuses = { TODO: '할 일', IN_PROGRESS: '진행 중', IN_REVIEW: '검토 중', DONE: '완료' };
const types = { FEATURE: '기능', BUG: '버그', IMPROVEMENT: '개선', OPERATIONS: '운영 요청' };
const priorities = { LOW: '낮음', NORMAL: '보통', HIGH: '높음', URGENT: '긴급' };
const nextStates = { TODO: ['IN_PROGRESS'], IN_PROGRESS: ['IN_REVIEW', 'TODO'], IN_REVIEW: ['DONE', 'IN_PROGRESS'], DONE: ['IN_PROGRESS'] };
const directions = { asc: '오름차순', desc: '내림차순' };
const filterKeys = ['q', 'status', 'moduleId', 'type', 'priority', 'ownerId', 'dueFrom', 'dueTo', 'due'];
const currentUser = 1;
const dateFormat = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n) => String(n).padStart(2, '0');
const monthKey = (d) => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1);
const todayMonth = '2026-12';
export const newTimestamp = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16);
const compareText = (a, b) => a.localeCompare(b, 'ko');
const compareDue = (a, b) => compareText(a.due || '9999-99-99', b.due || '9999-99-99');

export function preparePreviewTasks(tasks) {
  const typesForSample = { 11: 'IMPROVEMENT', 12: 'BUG', 13: 'FEATURE', 101: 'OPERATIONS', 102: 'BUG', 103: 'IMPROVEMENT', 104: 'FEATURE' };
  for (const task of tasks) Object.assign(task, {
    description: task.id === 11 ? '로그인 폼의 키보드 이동과 입력 오류 안내를 확인합니다.\n\n이메일과 비밀번호 입력, 오류 요약, 초대 링크 진입 순서로 점검합니다.' : '',
    type: typesForSample[task.id] || 'IMPROVEMENT', priority: task.priority || 'NORMAL', start: task.id === 11 ? '2026-12-01' : '',
    participantIds: task.id === 11 ? [2] : task.role === 'PARTICIPANT' ? [currentUser] : [],
    labelIds: task.id === 11 ? [101] : [], version: 1,
  });
}

function options(entries, selected, emptyLabel) {
  return (emptyLabel ? [['', emptyLabel], ...entries] : entries)
    .map(([value, label]) => ({ value, label, selected: String(value) === String(selected) }));
}

function taskCalendar(rows, month, url) {
  const first = new Date(month + '-01T00:00:00Z');
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const byDate = new Map();
  for (const row of rows) {
    if (!byDate.has(row.due)) byDate.set(row.due, []);
    byDate.get(row.due).push(row);
  }
  const days = Math.ceil((first.getUTCDay() + last.getUTCDate()) / 7) * 7;
  const calendarDays = Array.from({ length: days }, (_, index) => {
    const date = new Date(first);
    date.setUTCDate(1 - first.getUTCDay() + index);
    const iso = date.toISOString().slice(0, 10);
    const inMonth = iso.startsWith(month);
    const events = inMonth ? byDate.get(iso) || [] : [];
    return {
      date: iso, day: pad(date.getUTCDate()), dateLabel: (date.getUTCMonth() + 1) + '월 ' + date.getUTCDate() + '일',
      className: 'calendar-day' + (!inMonth ? ' outside' : events.length ? '' : ' no-events'),
      events, hasEvents: events.length > 0,
    };
  });
  const adjacent = (offset) => {
    const date = new Date(first);
    date.setUTCMonth(date.getUTCMonth() + offset);
    return url({ month: monthKey(date) });
  };
  const undated = byDate.get('') || [];
  return {
    calendarDays, undated, hasUndated: undated.length > 0, noUndated: undated.length === 0,
    noEvents: !calendarDays.some((day) => day.hasEvents),
    monthLabel: first.getUTCFullYear() + '년 ' + (first.getUTCMonth() + 1) + '월',
    previousMonthUrl: adjacent(-1), nextMonthUrl: adjacent(1),
  };
}

// Purely local examples. The Spring application owns authentication, CSRF, authorization and persistence.
export function createTaskPreview({ collaboration, getViewer, tasks, people, memberships, display, finish, feedback, isOverdue, isDueSoon }) {
  let nextId = Math.max(...tasks.map((task) => task.id)) + 1;
  const creationKeys = new Map();


  return async function route(request, query, data, ownModules, taskId, action, projectState) {
    const currentUser = getViewer();
    const { project } = data;
    const listAction = project.url + '/tasks';
    const owned = tasks.filter((task) => task.projectId === project.id);
    const moduleFor = (id) => ownModules.find((module) => module.id === Number(id));
    const moduleName = (id) => moduleFor(id)?.name || '공통';
    const isArchived = (task) => Boolean(projectState.archived || task.archived || moduleFor(task.moduleId)?.archived);
    const memberIds = memberships.get(project.id) || [];
    const labels = new Map([[project.id * 100 + 1, '접근성'], [project.id * 100 + 2, '운영'], [project.id * 100 + 3, '사용성']]);
    const memberName = (id) => people.get(Number(id)) || '미지정';
    const taskUrl = (id) => listAction + '/' + id;
    const archivedUrl = listAction + '?archived=true';
    const canAssign = (task) => project.manager || moduleFor(task?.moduleId)?.leadUserId === currentUser;
    const canEdit = (task) => canAssign(task) || task.ownerId === currentUser;
    const issue = (status, title, text) => feedback(status, title, text, data);
    const missing = () => issue(404, '작업을 찾을 수 없습니다', '프로젝트에서 접근 가능한 작업을 다시 확인해 주세요.');
    const forbidden = () => issue(403, '작업을 변경할 권한이 없습니다', '프로젝트 내 작업 권한을 확인해 주세요.');
    const archivedConflict = () => issue(409, '보관된 작업을 변경할 수 없습니다', '기존 작업과 이력은 보관 목록에서 확인할 수 있습니다.');
    const completedConflict = () => issue(409, '완료된 프로젝트입니다', '작업을 추가하거나 변경하려면 프로젝트를 다시 열어 주세요.');
    const task = owned.find((item) => String(item.id) === taskId);
    const collaborationContext = task ? {
      task, project: { get manager() { return project.manager; }, get archived() { return projectState.archived; }, get completed() { return projectState.completed; } }, isArchived: () => isArchived(task), url: taskUrl(task.id), query,
      uploadFailure: query.get('sample') === 'upload-failure',
    } : null;
    const mapTask = (item) => {
      const code = 'TASK-' + String(item.id).padStart(3, '0');
      const names = item.participantIds.map(memberName);
      const useDeadlineSignal = project.workOpen && !isArchived(item);
      const overdue = useDeadlineSignal && isOverdue(item);
      return {
        ...item, code, url: taskUrl(item.id), meta: code + ' · ' + types[item.type],
        statusLabel: statuses[item.status], typeLabel: types[item.type], priorityLabel: priorities[item.priority],
        moduleName: moduleName(item.moduleId), ownerName: memberName(item.ownerId),
        personInitial: names[0]?.slice(0, 1), hasPeople: names.length > 0, peopleCount: names.length + '명',
        peopleDescription: names.length ? '참여자 ' + names.join(', ') : '참여자 없음', peopleLabel: names.join(', ') || '미지정',
        overdue, dueTone: overdue ? 'OVERDUE' : useDeadlineSignal && isDueSoon(item) ? 'DUE_SOON' : 'TODO',
        dueLabel: item.due || '미지정', startLabel: item.start || '미지정',
        description: item.description || '등록된 설명이 없습니다.',
      };
    };
    const base = { ...data, listUrl: listAction, listAction };

    function list() {
      const archived = query.get('archived') === 'true';
      const filter = Object.fromEntries(filterKeys.map((key) => [key, query.get(key) || '']));
      const selectedCompletion = query.get('completion');
      const completion = ['open', 'done'].includes(selectedCompletion) ? selectedCompletion : query.get('open') === 'true' ? 'open' : '';
      const tabScope = owned.filter((item) => isArchived(item) === archived);
      const filtered = tabScope.filter((item) =>
        (!filter.q.trim() || item.title.toLocaleLowerCase('ko').includes(filter.q.trim().toLocaleLowerCase('ko'))) &&
        ['status', 'moduleId', 'type', 'priority', 'ownerId'].every((key) => !filter[key] || String(item[key] ?? '') === filter[key]) &&
        (!filter.dueFrom || item.due && item.due >= filter.dueFrom) && (!filter.dueTo || item.due && item.due <= filter.dueTo) &&
        (filter.due !== 'overdue' || project.workOpen && isOverdue(item)) &&
        (filter.due !== 'soon' || project.workOpen && isDueSoon(item)));
      const doneCount = filtered.filter((item) => item.status === 'DONE').length;
      const matches = completion ? filtered.filter((item) => (item.status === 'DONE') === (completion === 'done')) : filtered;
      const sortColumns = {
        title: { label: '작업', first: 'asc', compare: (a,b) => compareText(a.title,b.title) },
        module: { label: '모듈', first: 'asc', compare: (a,b) => compareText(moduleName(a.moduleId),moduleName(b.moduleId)) },
        status: { label: '상태', first: 'asc', compare: (a,b) => Object.keys(statuses).indexOf(a.status)-Object.keys(statuses).indexOf(b.status) },
        priority: { label: '우선순위', first: 'desc', compare: (a,b) => Object.keys(priorities).indexOf(a.priority)-Object.keys(priorities).indexOf(b.priority) },
        owner: { label: '책임자', first: 'asc', compare: (a,b) => compareText(memberName(a.ownerId),memberName(b.ownerId)) },
        people: { label: '참여자', first: 'desc', compare: (a,b) => a.participantIds.length-b.participantIds.length },
        due: { label: '마감일', first: 'asc', compare: compareDue },
        updated: { label: '최근 변경', first: 'desc', compare: (a,b) => compareText(a.updated,b.updated) },
      };
      const requestedSort = query.get('sort');
      const sort = Object.hasOwn(sortColumns, requestedSort) ? requestedSort : 'due';
      const requestedDirection = query.get('direction');
      const direction = Object.hasOwn(directions, requestedDirection) ? requestedDirection : sortColumns[sort].first;
      const size = query.get('size') === '50' ? 50 : 20;
      const totalPages = Math.max(1, Math.ceil(matches.length / size));
      const page = Math.min(totalPages, /^\d+$/.test(query.get('page')) ? Math.max(1, Number(query.get('page'))) : 1);
      const view = query.get('view') === 'calendar' ? 'calendar' : 'list';
      const month = /^[12]\d{3}-(0[1-9]|1[0-2])$/.test(query.get('month')) ? query.get('month') : todayMonth;
      const order = direction === 'asc' ? 1 : -1;
      matches.sort((a, b) => {
        if (view === 'list' && (a.status === 'DONE') !== (b.status === 'DONE')) {
          return a.status === 'DONE' ? 1 : -1;
        }
        if (sort === 'due' && Boolean(a.due) !== Boolean(b.due)) return compareDue(a, b);
        return sortColumns[sort].compare(a, b) * order || compareDue(a, b) || compareText(b.updated, a.updated) || b.id - a.id;
      });
      function url(changes = {}) {
        const params = new URLSearchParams(Object.entries({ ...filter, completion, archived: archived ? 'true' : '', view, month, sort, direction, size, ...changes }).filter(([, value]) => value));
        if (params.get('view') === 'calendar') params.delete('page');
        else params.delete('month');
        return listAction + '?' + params;
      }
      const filterLabels = [
        filter.q && '검색: ' + filter.q, filter.status && statuses[filter.status], filter.moduleId && '모듈 ' + moduleName(filter.moduleId),
        filter.type && types[filter.type], filter.priority && '우선순위 ' + (priorities[filter.priority] || filter.priority),
        filter.ownerId && '책임자 ' + memberName(filter.ownerId),
        (filter.dueFrom || filter.dueTo) && '마감일 ' + (filter.dueFrom || '시작 제한 없음') + ' ~ ' + (filter.dueTo || '종료 제한 없음'),
        filter.due === 'overdue' && '지연 작업', filter.due === 'soon' && '7일 내 마감',
      ].filter(Boolean).map((label) => ({ label }));
      const listView = view === 'list';
      const activeTaskList = project.workOpen && !archived;
      const hasFilters = Object.values(filter).some(Boolean);
      const hasConditions = hasFilters || Boolean(completion);
      const rows = matches.map(mapTask);
      const pageRows = rows.slice((page - 1) * size, page * size);
      const incompleteCount = rows.filter((row) => row.status !== 'DONE').length;
      const groups = [
        { key: 'open', id: 'work-incomplete', title: '미완료 작업', tone: 'IN_PROGRESS', count: incompleteCount, unscopedCount: filtered.length - doneCount },
        { key: 'done', id: 'work-completed', title: '완료 작업', tone: 'DONE', count: rows.length - incompleteCount, unscopedCount: doneCount },
      ];
      const scopeLinks = groups.map(({ key, title, tone, unscopedCount }) => ({
        id: 'completion-' + key, title, tone, countLabel: unscopedCount + '건', selected: completion === key,
        href: url({ completion: completion === key ? '' : key }),
      }));
      const taskGroups = groups.map(({ key, id, title, tone, count }) => ({
        id, title, tone, countLabel: count + '건', tasks: pageRows.filter((row) => (row.status === 'DONE') === (key === 'done')),
      })).filter((group) => group.tasks.length > 0);
      const columns = Object.entries(sortColumns).map(([key, column]) => {
        const active = key === sort;
        const next = active ? (direction === 'asc' ? 'desc' : 'asc') : column.first;
        return { label: column.label, ariaSort: active ? (incompleteCount > 0 && incompleteCount < rows.length ? 'other' : direction === 'asc' ? 'ascending' : 'descending') : '',
          actionLabel: column.label + ' ' + directions[next] + ' 정렬',
          arrow: active ? (direction === 'asc' ? '↑' : '↓') : '↕', url: url({ sort: key, direction: next }) };
      });
      return display('tasks/project-list', {
        ...base, ...filter, pageTitle: '프로젝트 작업', completion, view, month, sort, direction, size,
        archived, archivedValue: archived ? 'true' : '', activeView: !archived, activeUrl: url({ archived: '' }), archivedUrl: url({ archived: 'true' }),
        listView, calendarView: !listView, listViewUrl: url({ view: 'list' }), calendarViewUrl: url({ view: 'calendar' }),
        filterLabels, hasFilters, hasConditions,
        resetUrl: url({ ...Object.fromEntries(filterKeys.map((key) => [key, ''])), completion: '' }),
        empty: !rows.length, offerModules: !rows.length && !hasConditions && activeTaskList,
        emptyTitle: hasConditions ? '조건에 맞는 작업이 없습니다' : archived ? '보관된 작업이 없습니다' : '등록된 작업이 없습니다',
        emptyHelp: hasConditions ? '검색어 또는 선택한 필터를 확인해 주세요.' : activeTaskList ? '작업은 모듈 상세에서 추가할 수 있습니다.' : '표시할 작업이 생기면 여기에서 확인할 수 있습니다.',
        showList: listView && rows.length > 0, showCalendar: !listView && rows.length > 0,
        scopeLinks, taskGroups, columns,
        totalLabel: rows.length + '건', searchResultMessage: '검색 결과 ' + rows.length + '건',
        sortLabel: sortColumns[sort].label + ' · ' + directions[direction], sizeLabel: size + '개씩',
        pageLabel: page + ' / ' + totalPages, previousPageUrl: page > 1 ? url({ page: page - 1 }) : '', nextPageUrl: page < totalPages ? url({ page: page + 1 }) : '',
        moduleOptions: options(ownModules.filter((m) => archived || !m.archived).map((m) => [m.id,m.name]), filter.moduleId, '전체'),
        ownerOptions: options(memberIds.map((id) => [id,memberName(id)]), filter.ownerId, '전체'),
        statusOptions: options(Object.entries(statuses), filter.status, '전체'), typeOptions: options(Object.entries(types), filter.type, '전체'),
        priorityOptions: options(Object.entries(priorities), filter.priority, '전체'),
        sortOptions: options(Object.entries(sortColumns).map(([key, column]) => [key,column.label]), sort),
        directionOptions: options(Object.entries(directions), direction), sizeOptions: options([[20,'20개'],[50,'50개']], size),
        ...(!listView ? taskCalendar(rows, month, url) : {}),
      });
    }

    function detail(status = 200, formError = '', collaborationErrors = {}) {
      const archived = isArchived(task);
      const workOpen = !archived && project.workOpen;
      const editable = workOpen && canEdit(task);
      const url = taskUrl(task.id);
      const selectedLabels = task.labelIds.map((id) => ({ name: labels.get(id) })).filter((label) => label.name);
      const next = editable ? nextStates[task.status] : [];
      const selfActions = [];
      if (workOpen && !task.ownerId) selfActions.push({ url: url + '/claim', label: '나를 책임자로 지정' });
      if (workOpen && task.ownerId !== currentUser) selfActions.push(task.participantIds.includes(currentUser)
        ? { url: url + '/participants/me/leave', label: '내 참여 해제' }
        : { url: url + '/participants/me/join', label: '나를 참여자로 추가' });
      return display('tasks/detail', {
        ...base, ...collaboration.model(collaborationContext, collaborationErrors),
        listUrl: archived ? archivedUrl : listAction, breadcrumb: '작업 상세', pageTitle: task.title,
        readOnly: archived, task: mapTask(task), canEdit: editable, editUrl: url + '/edit',
        states: Object.entries(statuses).map(([code, label]) => ({
          code, label, selected: code === task.status, available: next.includes(code), readOnly: !next.includes(code),
          action: label + (code === 'TODO' || code === 'DONE' ? '로 이동' : '으로 이동'),
        })),
        statusUrl: url + '/status', selfActions, hasSelfActions: selfActions.length > 0,
        labels: selectedLabels, noLabels: selectedLabels.length === 0, canArchive: workOpen && canAssign(task), archiveUrl: url + '/archive',
        formError,
      }, status);
    }

    const fieldsOf = (item) => ({
      title: item?.title || '', description: item?.description || '', moduleId: String(item?.moduleId || ''),
      type: item?.type || 'FEATURE', priority: item?.priority || 'NORMAL', startDate: item?.start || '', dueDate: item?.due || '',
      ownerId: String(item?.ownerId || ''), participantIds: (item?.participantIds || []).map(String), labelIds: (item?.labelIds || []).map(String),
    });
    const fieldLabels = {
      title: '제목', description: '설명', moduleId: '모듈', type: '종류', priority: '우선순위', startDate: '시작일', dueDate: '마감일',
      ownerId: '책임자', participantIds: '참여자', labelIds: '레이블',
    };
    function formatField(key, value) {
      if (key === 'moduleId') return moduleName(value);
      if (key === 'type') return types[value] || value || '미지정';
      if (key === 'priority') return priorities[value] || value || '미지정';
      if (key === 'ownerId') return memberName(value);
      if (key === 'participantIds') return value.map(memberName).join(', ') || '미지정';
      if (key === 'labelIds') return value.map((id) => labels.get(Number(id)) || '알 수 없는 레이블').join(', ') || '미지정';
      return value || '미지정';
    }
    const changedFields = (before, after) => Object.keys(fieldLabels).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
    function editor(status = 200, values = fieldsOf(task), errors = {}, creationRequestKey = randomUUID()) {
      const editing = Boolean(task);
      const canChooseModule = editing && project.manager;
      const canSetPeople = !editing || canAssign(task);
      const allowedMembers = canAssign(values) ? memberIds : [currentUser];
      const registrationModule = !editing && !errors.moduleIdError ? moduleFor(values.moduleId) : undefined;
      const cancelUrl = editing ? taskUrl(task.id) : registrationModule ? project.modulesUrl + '/' + registrationModule.id : project.modulesUrl;
      const formAction = editing ? taskUrl(task.id) + '/edit' : listAction;
      const editorTitle = editing ? '작업 편집' : '작업 등록';
      const original = fieldsOf(task);
      const hasConflict = status === 409;
      const comparison = hasConflict ? changedFields(original, values)
        .map((key) => ({ label: fieldLabels[key], latest: formatField(key, original[key]), mine: formatField(key, values[key]) })) : [];
      return display('tasks/editor', {
        ...base, ...errors, pageTitle: editorTitle, breadcrumb: editorTitle, editorTitle, values,
        modulesCurrent: !editing, tasksCurrent: editing,
        editing, creating: !editing, taskVersion: task?.version, creationRequestKey, formAction,
        cancelUrl, registrationModuleName: registrationModule?.name || (errors.moduleIdError ? '확인 필요' : '공통'),
        submitLabel: editing ? '변경 저장' : '작업 등록',
        status: task?.status || 'TODO', statusLabel: statuses[task?.status || 'TODO'], hasConflict,
        comparison: comparison.length ? comparison : [{ label: '제목', latest: original.title, mine: values.title }],
        canChooseModule, hasFixedModule: editing && !canChooseModule, fixedModuleName: moduleName(task?.moduleId),
        canSetPeople, fixedPeople: !canSetPeople, peopleSummary: task ? '책임자 ' + memberName(task.ownerId) + ' · 참여자 ' + mapTask(task).peopleLabel : '',
        moduleOptions: options(ownModules.filter((m) => !m.archived).map((m) => [m.id,m.name]), values.moduleId, '공통 · 미지정'),
        typeOptions: options(Object.entries(types), values.type), priorityOptions: options(Object.entries(priorities), values.priority),
        ownerOptions: options(allowedMembers.map((id) => [id,memberName(id)]), values.ownerId, '미지정'),
        hasParticipantOptions: allowedMembers.some((id) => String(id) !== values.ownerId),
        participantOptions: allowedMembers.map((id) => {
          const excluded = String(id) === values.ownerId;
          return { value: id, label: memberName(id), excluded, selected: !excluded && values.participantIds.includes(String(id)) };
        }),
        labelOptions: Array.from(labels, ([id,label]) => ({ value: id, label, selected: values.labelIds.includes(String(id)) })),
      }, status);
    }
    const creating = !taskId && !action;
    const editing = action === 'edit' && Boolean(task);
    if (['comments', 'attachments', 'reminder'].includes(action.split('/')[0])) {
      return task ? collaboration.route(request, query, action, collaborationContext, { detail, missing, forbidden, archivedConflict }) : missing();
    }
    if (request.method === 'GET') {
      if (creating) return list();
      if (taskId === 'new' && !action) {
        if (project.archived) return archivedConflict();
        const moduleId = query.get('moduleId');
        if (moduleId === null) return project.completed ? completedConflict() : { status: 302, location: project.modulesUrl };
        if (!/^\d+$/.test(moduleId)) return issue(400, '모듈 주소를 확인해 주세요', '모듈 목록에서 작업을 추가할 모듈을 선택해 주세요.');
        const module = moduleFor(moduleId);
        if (!module) return issue(404, '모듈을 찾을 수 없습니다', '프로젝트에서 접근 가능한 모듈을 다시 확인해 주세요.');
        if (module.archived) return issue(409, '보관된 모듈입니다', '활성 모듈의 상세 화면에서 작업을 추가해 주세요.');
        if (project.completed) return completedConflict();
        return editor(200, { ...fieldsOf(), moduleId: String(module.id) });
      }
      if (!task || (action && !editing)) return missing();
      if (!action) return detail();
      if (!canEdit(task)) return forbidden();
      if (isArchived(task)) return archivedConflict();
      if (project.completed) return completedConflict();
      if (query.get('sample') === 'conflict') {
        return editor(409, { ...fieldsOf(task), title: task.title + ' (내 수정)' }, { formError: '다른 변경이 먼저 저장됐습니다. 최신 내용과 비교한 뒤 저장해 주세요.' });
      }
      return editor();
    }
    const mutations = ['status', 'claim', 'participants/me/join', 'participants/me/leave', 'archive'];
    if (!creating && (!task || (!editing && !mutations.includes(action)))) return missing();
    if ((editing || action === 'status') && !canEdit(task)) return forbidden();
    if (action === 'archive' && !canAssign(task)) return forbidden();
    if (project.archived || (task && isArchived(task))) return archivedConflict();
    if (project.completed) return completedConflict();
    let body = '';
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 128000) return issue(422, '입력 내용을 확인해 주세요', '허용된 설명 길이를 초과했습니다.');
    }
    if (projectState.archived || (task && isArchived(task))) return archivedConflict();
    if (projectState.completed) return completedConflict();
    const form = new URLSearchParams(body);
    const version = form.get('version');
    if (!creating && !editing) {
      if (!/^\d+$/.test(version)) return detail(422, '작업 버전을 확인해 주세요. 화면을 새로 연 뒤 다시 시도해 주세요.');
      if (Number(version) !== task.version) return detail(409, '작업이 먼저 변경됐습니다. 현재 상태를 확인해 주세요.');
      const url = taskUrl(task.id);
      if (action === 'status') {
        const status = form.get('status');
        if (!Object.hasOwn(statuses, status)) return detail(422, '올바른 작업 상태를 선택해 주세요.');
        if (status === task.status) return { status: 303, location: url };
        if (!nextStates[task.status].includes(status)) return detail(409, '현재 상태에서 선택한 상태로 이동할 수 없습니다.');
        collaboration.record(task, '상태 변경 · ' + statuses[task.status] + ' → ' + statuses[status]);
        task.status = status;
      }
      if (action === 'claim') {
        if (task.ownerId) return detail(409, '이미 작업 책임자가 지정되어 있습니다.');
        task.ownerId = currentUser;
        task.participantIds = task.participantIds.filter((id) => id !== currentUser);
        collaboration.record(task, '책임자 지정 · ' + memberName(currentUser));
      }
      if (action === 'participants/me/join' || action === 'participants/me/leave') {
        if (task.ownerId === currentUser) return detail(409, '작업 책임자는 참여자 목록에 함께 등록할 수 없습니다.');
        const join = action.endsWith('/join');
        if (task.participantIds.includes(currentUser) === join) return { status: 303, location: url };
        task.participantIds = join ? [...task.participantIds, currentUser] : task.participantIds.filter((id) => id !== currentUser);
        collaboration.record(task, (join ? '참여자 추가 · ' : '참여자 해제 · ') + memberName(currentUser));
      }
      if (action === 'archive') {
        task.archived = true;
        collaboration.record(task, '작업 보관');
      }
      task.version += 1;
      task.updated = newTimestamp();
      return finish(url, action === 'archive' ? '작업을 보관했습니다.' : '작업을 변경했습니다.');
    }
    const original = fieldsOf(task);
    const values = Object.fromEntries(Object.keys(original).map((key) =>
      [key, Array.isArray(original[key]) ? form.getAll(key) : form.get(key) ?? '']));
    const canSetPeople = creating || canAssign(task);
    const canChooseModule = creating || project.manager;
    if (!canChooseModule) {
      if (form.has('moduleId') && values.moduleId !== original.moduleId) return forbidden();
      values.moduleId = original.moduleId;
    }
    if (!canSetPeople) {
      const ownerChanged = form.has('ownerId') && values.ownerId !== original.ownerId;
      const participantsChanged = form.has('participantIds') && JSON.stringify(values.participantIds) !== JSON.stringify(original.participantIds);
      if (ownerChanged || participantsChanged) return forbidden();
      values.ownerId = original.ownerId;
      values.participantIds = original.participantIds;
    }
    const creationRequestKey = form.get('creationRequestKey') || '';
    const creationKey = project.id + ':' + creationRequestKey;
    if (creating && creationKeys.has(creationKey)) return { status: 303, location: creationKeys.get(creationKey) };
    if (editing && /^\d+$/.test(version) && Number(version) !== task.version) {
      return editor(409, values, { formError: '다른 변경이 먼저 저장됐습니다. 최신 내용과 비교한 뒤 저장해 주세요.' });
    }
    const errors = {};
    if (!values.title.trim() || values.title.trim().length > 120) errors.titleError = '제목을 1자 이상 120자 이하로 입력해 주세요.';
    if (values.description.length > 10000) errors.descriptionError = '설명은 10,000자 이하로 입력해 주세요.';
    if (!Object.hasOwn(types,values.type)) errors.typeError = '작업 종류를 선택해 주세요.';
    if (!Object.hasOwn(priorities,values.priority)) errors.priorityError = '우선순위를 선택해 주세요.';
    if (values.moduleId && (!moduleFor(values.moduleId) || moduleFor(values.moduleId).archived)) errors.moduleIdError = '같은 프로젝트의 활성 모듈을 선택해 주세요.';
    for (const key of ['startDate','dueDate']) {
      if (values[key] && (!dateFormat.test(values[key]) || Number.isNaN(Date.parse(values[key])) ||
        new Date(values[key]).toISOString().slice(0,10) !== values[key])) errors[key + 'Error'] = '올바른 날짜를 입력해 주세요.';
    }
    if (!errors.dueDateError && !errors.startDateError && values.startDate && values.dueDate && values.dueDate < values.startDate)
      errors.dueDateError = '마감일은 시작일과 같거나 이후여야 합니다.';
    const allowedMembers = canAssign(values) ? memberIds : [currentUser];
    if (canSetPeople && values.ownerId && !allowedMembers.includes(Number(values.ownerId))) errors.ownerIdError = '지정할 수 있는 프로젝트 참여자를 선택해 주세요.';
    if (canSetPeople && values.participantIds.some((id) => !allowedMembers.includes(Number(id)))) errors.participantIdsError = '지정할 수 있는 참여자를 선택해 주세요.';
    if (values.participantIds.includes(values.ownerId)) errors.participantIdsError = '책임자를 참여자에 중복 지정할 수 없습니다.';
    if (values.labelIds.length > 10 || values.labelIds.some((id) => !labels.has(Number(id)))) errors.labelIdsError = '이 프로젝트의 레이블을 최대 10개까지 선택해 주세요.';
    if (Object.keys(errors).length || (editing && !/^\d+$/.test(version)) || (creating && !creationRequestKey)) {
      const formError = Object.keys(errors).length ? '입력값을 확인해 주세요.' : '화면을 새로 열고 제출 정보를 다시 확인해 주세요.';
      return editor(422, values, { ...errors, formError }, creationRequestKey || randomUUID());
    }
    const updates = {
      title: values.title.trim(), description: values.description, moduleId: Number(values.moduleId) || null,
      type: values.type, priority: values.priority, start: values.startDate, due: values.dueDate,
      ownerId: Number(values.ownerId) || null, participantIds: [...new Set(values.participantIds.map(Number))],
      labelIds: [...new Set(values.labelIds.map(Number))], updated: newTimestamp(),
    };
    if (editing) {
      const next = fieldsOf(updates);
      for (const key of changedFields(original, next)) {
        collaboration.record(task, fieldLabels[key] + ' 변경', { before: formatField(key, original[key]), after: formatField(key, next[key]) });
      }
      Object.assign(task, updates, { version: task.version + 1 });
      return finish(taskUrl(task.id), '작업 변경을 저장했습니다.');
    }
    const created = { ...updates, id: nextId++, projectId: project.id, status: 'TODO', version: 1 };
    tasks.push(created);
    collaboration.record(created, '작업 등록');
    const location = taskUrl(created.id);
    creationKeys.set(creationKey, location);
    return finish(location, '작업을 등록했습니다.');
  };
}
