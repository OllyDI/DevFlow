const fileTypes = new Map([
  ['pdf', 'application/pdf'], ['png', 'image/png'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'],
  ['txt', 'text/plain'], ['csv', 'text/csv'],
]);
const uploadLimit = 10 * 1024 * 1024;
const reminderTimes = [[1440, '24시간 전'], [60, '1시간 전']];
const commentSizes = [5, 10, 20];

function commentLocation(path, query, page, size, anchor = 'task-comments-title') {
  const params = new URLSearchParams();
  if (query.get('sample') === 'upload-failure') params.set('sample', 'upload-failure');
  if (page != null) params.set('commentPage', page);
  if (size !== commentSizes[0]) params.set('commentSize', size);
  return path + (params.size ? '?' + params : '') + '#' + anchor;
}

function commentPagination(query, total) {
  const requestedSize = Number(query.get('commentSize'));
  const size = commentSizes.includes(requestedSize) ? requestedSize : commentSizes[0];
  const pages = Math.max(1, Math.ceil(total / size));
  const requestedPage = query.get('commentPage');
  const page = /^\d+$/.test(requestedPage) ? Math.max(1, Math.min(pages, Number(requestedPage))) : pages;
  return { size, page, pages };
}

function commentContent(body) {
  const excerptLines = body.split(/\r?\n/, 6).slice(0, 5).join('\n');
  const characters = Array.from(excerptLines);
  const excerpt = characters.slice(0, 320).join('');
  const longBody = excerpt !== body.replace(/\r\n/g, '\n');
  return { longBody, shortBody: !longBody, excerpt: longBody ? excerpt.trimEnd() + '…' : '' };
}

function matchesPreviewFormat(file, type, bytes) {
  const declared = file.type;
  const acceptedText = type === 'text/csv' && ['text/plain', 'application/vnd.ms-excel'].includes(declared);
  if (declared && declared !== 'application/octet-stream' && declared !== type && !acceptedText) return false;
  if (type === 'application/pdf') return bytes.subarray(0, 5).toString() === '%PDF-';
  if (type === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === 'image/jpeg') return bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const encodings = bytes[0] === 0xff && bytes[1] === 0xfe ? ['utf-16le']
    : bytes[0] === 0xfe && bytes[1] === 0xff ? ['utf-16be'] : ['utf-8', 'euc-kr'];
  for (const encoding of encodings) {
    try {
      const text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
      return !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text)
        && !/^\s*(?:<!doctype\s+html\b|<\?xml\b|<(?:html|head|body|script|svg)\b)/i.test(text);
    } catch {
      // Try the next text encoding used by the local preview.
    }
  }
  return false;
}

export function createPreviewCollaboration({ people, getViewer, now, finish }) {
  const comments = new Map([
    [11, [
      { id: 1, author: 2, body: '키보드 탭 순서를 수정했어요. 오류 안내에서 입력란으로 돌아가는 흐름도 확인 부탁해요.', time: '2026-12-01 09:20' },
      { id: 2, author: 1, body: '오늘 오류가 있는 필드로 초점이 이동하는지 확인하고 결과를 남기겠습니다.', time: '2026-12-01 10:05' },
    ]],
    [13, [
      '작업 목록에서 상세로 넘어가는 링크를 먼저 확인할게요.',
      '제목을 눌렀을 때 작업 상세로 이동하는 것을 확인했어요.',
      '모듈 상세의 작업 링크도 확인 대상에 넣었습니다.',
      '검색 결과를 통해 들어간 작업에서도 같은 상세가 열려요.',
      '보관된 작업은 기존 기록을 볼 수 있는지 따로 확인하겠습니다.',
      '보관 목록에서 접근하는 링크도 정상적으로 열려요.',
      '모바일에서는 제목 두 줄까지 링크 영역이 잘 잡혀 있습니다.',
      '키보드로 열린 작업에서도 편집 버튼으로 이동할 수 있어요.',
      '이번 확인에서는 프로젝트 간 링크가 섞이지 않았습니다.',
      '필터가 적용된 목록에서도 작업 제목과 주소가 일치해요.',
      '확인 결과를 모았습니다. 마감일 없는 작업도 상세 접근이 됩니다.',
      '다음 점검은 참여 권한별로 같은 경로를 확인하면 됩니다.',
    ].map((body, index) => ({
      id: 4 + index, author: index % 2 ? 1 : 2, body,
      time: '2026-12-01 ' + String(9 + Math.floor(index / 4)).padStart(2, '0') + ':' + String((index % 4) * 15).padStart(2, '0'),
    }))],
    [501, [{ id: 3, author: 2, body: '운영팀에서 최종 점검표를 확인했습니다.', time: '2026-11-18 15:00' }]],
  ]);
  const attachments = new Map([[11, [{
    id: 1, author: 2, name: '로그인-접근성-점검표.txt', type: 'text/plain', time: '2026-12-01 09:25',
    bytes: Buffer.from('로그인 접근성 점검\n1. 키보드 탭 순서\n2. 오류 문구 대비\n3. 오류 필드로 초점 이동\n'),
  }]]]);
  const history = new Map([
    [11, [
      { title: '상태 변경 · 할 일 → 진행 중', actor: 1, time: '2026-12-01 09:30' },
      { title: '참여자 추가 · 박준호', actor: 1, time: '2026-12-01 09:10' },
      { title: '작업 등록', actor: 1, time: '2026-11-28 15:05' },
    ]],
    [501, [{ title: '상태 변경 · 검토 중 → 완료', actor: 1, time: '2026-11-18 15:00' }]],
  ]);
  const reminders = new Map();
  let nextCommentId = Math.max(...Array.from(comments.values()).flat().map((item) => item.id)) + 1;
  let nextAttachmentId = 2;
  const name = (id) => people.get(id) || '사용자';
  const canDelete = (project, item) => !project.archived && (item.author === getViewer() || project.manager);
  const canRemind = ({ task, project, isArchived }) => !isArchived() && !project.completed && task.status !== 'DONE' && Boolean(task.due)
    && (task.ownerId === getViewer() || task.participantIds.includes(getViewer()));
  const list = (collection, id) => collection.get(id) || [];
  function store(collection, id, entry) {
    collection.set(id, [...list(collection, id), entry]);
  }
  function record(task, title, change) {
    history.set(task.id, [{ title, actor: getViewer(), time: now(), hasValues: Boolean(change), ...change }, ...list(history, task.id)]);
  }

  function model(context, errors) {
    const { task, project, isArchived, url, query } = context;
    const archived = isArchived();
    const commentUrl = url + '/comments';
    const uploadUrl = url + '/attachments';
    const activeComments = list(comments, task.id).filter((item) => !item.deleted);
    const { size, page, pages } = commentPagination(query, activeComments.length);
    const start = (page - 1) * size;
    const visibleComments = activeComments.slice(start, start + size).map((item) => ({
      ...item, authorName: name(item.author), initial: name(item.author).slice(0, 1),
      ...commentContent(item.body), anchor: 'comment-' + item.id,
      canManage: (!archived && item.author === getViewer()) || canDelete(project, item),
      manageLabel: name(item.author) + ' 댓글 관리',
      canEdit: !archived && item.author === getViewer(), canDelete: canDelete(project, item),
      requiresReason: item.author !== getViewer(),
      editUrl: commentLocation(commentUrl + '/' + item.id + '/edit', query, page, size),
      deleteUrl: commentLocation(commentUrl + '/' + item.id + '/delete', query, page, size),
      editBody: errors.editCommentId === item.id ? errors.commentValue : item.body,
      editOpen: errors.editCommentId === item.id,
    }));
    const files = list(attachments, task.id).filter((item) => !item.deleted).map((item) => ({
      name: item.name, size: item.bytes.length < 1024 ? item.bytes.length + ' B' : Math.ceil(item.bytes.length / 1024) + ' KB',
      canDelete: canDelete(project, item), requiresReason: item.author !== getViewer(),
      downloadUrl: uploadUrl + '/' + item.id + '/download', deleteUrl: uploadUrl + '/' + item.id + '/delete',
    }));
    const events = list(history, task.id).map((item) => ({
      ...item, actorName: name(item.actor),
      values: item.hasValues ? [['변경 전', item.before], ['변경 후', item.after]].map(([label, value]) => {
        const excerpt = Array.from(value.split(/\r?\n/).slice(0, 2).join('\n')).slice(0, 80).join('');
        const long = excerpt !== value.replaceAll('\r\n', '\n');
        return { label, value, long, short: !long, excerpt: excerpt.trimEnd() + '…' };
      }) : [],
    }));
    const preference = reminders.get(task.id + '/' + getViewer()) || { enabled: true, minutes: 1440 };
    return {
      ...errors, commentUrl: commentLocation(commentUrl, query, page, size),
      uploadAction: uploadUrl + (context.uploadFailure ? '?sample=upload-failure' : ''),
      reminderUrl: url + '/reminder', canCollaborate: !archived, canRemind: canRemind(context),
      comments: visibleComments, noComments: !activeComments.length, commentCount: activeComments.length + '건',
      commentSizes: commentSizes.map((option) => ({
        label: option + '개', selected: option === size, url: commentLocation(url, query, null, option),
      })),
      olderCommentsUrl: page > 1 ? commentLocation(url, query, page - 1, size) : '',
      newerCommentsUrl: page < pages ? commentLocation(url, query, page + 1, size) : '',
      commentPageLabel: page + ' / ' + pages, hasCommentPages: pages > 1,
      attachments: files, noAttachments: !files.length, attachmentCount: files.length + '개',
      history: events, historyCount: events.length + '건', noHistory: !events.length,
      reminderEnabled: preference.enabled,
      reminderLabel: preference.enabled ? reminderTimes.find(([value]) => preference.minutes === value)[1] : '꺼짐',
      reminderOptions: reminderTimes.map(([value, label]) => ({ value, label, selected: preference.minutes === value })),
    };
  }

  async function route(request, query, action, context, { detail, missing, forbidden, archivedConflict }) {
    const { task, project, isArchived, url } = context;
    const [section, id, operation, extra] = action.split('/');
    if (extra || (id && !/^\d+$/.test(id))) return missing();
    const isComment = section === 'comments';
    const collection = isComment ? comments : attachments;
    const item = id && list(collection, task.id).find((entry) => String(entry.id) === id && !entry.deleted);
    if (id && !item) return missing();
    if (request.method === 'GET') {
      if (section !== 'attachments' || operation !== 'download' || !item) return missing();
      return { status: 200, bytes: item.bytes, headers: {
        'Content-Type': item.type, 'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(item.name).replace(/'/g, '%27'),
        'X-Content-Type-Options': 'nosniff',
      } };
    }
    function writeError() {
      if (id && (!item || item.deleted)) return missing();
      if (section === 'reminder') {
        if (id || operation) return missing();
        if (isArchived()) return archivedConflict();
        if (!canRemind(context)) return forbidden();
      } else if (operation === 'delete') {
        if (!item) return missing();
        if (project.archived) return archivedConflict();
        if (!canDelete(project, item)) return forbidden();
      } else {
        if (operation && (!isComment || operation !== 'edit' || !item)) return missing();
        if (item && (!isComment || operation !== 'edit')) return missing();
        if (isArchived()) return archivedConflict();
        if (item && item.author !== getViewer()) return forbidden();
      }
    }
    const initialError = writeError();
    if (initialError) return initialError;
    const uploading = section === 'attachments' && !operation;
    const limit = uploading ? uploadLimit + 65536 : 128000;
    const chunks = [];
    let length = 0;
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      length += chunk.length;
      if (length > limit) {
        request.resume();
        return uploading ? detail(413, '', { uploadError: '파일은 최대 10MB까지 첨부할 수 있습니다. 더 작은 파일을 선택해 주세요.' })
          : detail(422, '입력 내용이 너무 깁니다.');
      }
      chunks.push(chunk);
    }
    const body = Buffer.concat(chunks);
    if (uploading) {
      let file;
      try {
        const multipart = new Response(body, { headers: { 'Content-Type': request.headers['content-type'] || '' } });
        file = (await multipart.formData()).get('file');
      } catch {
        return detail(422, '', { uploadError: '첨부할 파일을 다시 선택해 주세요.' });
      }
      if (file?.size > uploadLimit) return detail(413, '', { uploadError: '파일은 최대 10MB까지 첨부할 수 있습니다. 더 작은 파일을 선택해 주세요.' });
      const type = fileTypes.get(file?.name?.split('.').pop().toLowerCase());
      if (!file?.size || !type) return detail(422, '', { uploadError: 'PDF, PNG, JPEG, TXT 또는 CSV 파일을 선택해 주세요.' });
      const bytes = Buffer.from(await file.arrayBuffer());
      const uploadError = writeError();
      if (uploadError) return uploadError;
      if (!matchesPreviewFormat(file, type, bytes)) return detail(422, '', { uploadError: '파일 내용과 형식을 확인한 뒤 다시 선택해 주세요.' });
      if (query.get('sample') === 'upload-failure') return detail(500, '', { uploadError: '파일을 저장하지 못했습니다. 파일을 다시 선택해 주세요. 추적 ID PREVIEW-UPLOAD' });
      store(attachments, task.id, { id: nextAttachmentId++, author: getViewer(), name: file.name, type, time: now(), bytes });
      return finish(url, '파일을 첨부했습니다.');
    }
    const finalError = writeError();
    if (finalError) return finalError;
    const form = new URLSearchParams(body.toString());
    if (operation === 'delete') {
      const reason = (form.get('reason') || '').trim();
      if (item.author !== getViewer() && !reason) return detail(422, '', { [isComment ? 'commentError' : 'uploadError']: '다른 사용자의 항목을 삭제하려면 사유를 입력해 주세요.' });
      Object.assign(item, { deleted: true, reason });
      if (isComment) {
        const { size, page } = commentPagination(query, list(comments, task.id).filter((row) => !row.deleted).length);
        return finish(commentLocation(url, query, page, size), '댓글을 삭제했습니다.', 'comments');
      }
      return finish(url, '첨부 파일을 삭제했습니다.');
    }
    if (section === 'reminder') {
      const enabled = form.get('enabled') === 'true';
      const minutes = Number(form.get('leadTimeMinutes'));
      if (!reminderTimes.some(([value]) => value === minutes)) return detail(422, '', { reminderError: '알림 시점을 선택해 주세요.' });
      reminders.set(task.id + '/' + getViewer(), { enabled, minutes });
      return finish(url, '마감 알림 설정을 저장했습니다.');
    }
    const commentValue = form.get('body') || '';
    const content = commentValue.trim();
    if (!content) return detail(422, '', {
      commentError: '댓글 내용을 입력해 주세요.', commentValue, editCommentId: item?.id,
      newCommentValue: item ? '' : commentValue,
    });
    const activeComments = list(comments, task.id).filter((row) => !row.deleted);
    const { size } = commentPagination(query, activeComments.length);
    if (item) {
      item.body = content;
      const page = Math.floor(activeComments.indexOf(item) / size) + 1;
      return finish(commentLocation(url, query, page, size, 'comment-' + item.id), '댓글을 수정했습니다.', 'comments');
    }
    const entry = { id: nextCommentId++, author: getViewer(), body: content, time: now() };
    store(comments, task.id, entry);
    return finish(commentLocation(url, query, null, size, 'comment-' + entry.id), '댓글을 남겼습니다.', 'comments');
  }
  return { model, route, record };
}
