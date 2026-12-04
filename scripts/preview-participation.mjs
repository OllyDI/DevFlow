import { newTimestamp } from './preview-tasks.mjs';
import { randomUUID } from 'node:crypto';

const statusTone = { '승인 대기': 'IN_REVIEW', '승인': 'DONE', '거절': 'OVERDUE', '발급': 'IN_PROGRESS', '수락': 'DONE' };
const date = time => new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' }).format(time);
const redirect = location => ({ status: 303, location });

export function createParticipation({ collaboration, projects, modules, tasks, memberships, people, display, feedback, projectModel }) {
  const directory = projects;
  const requests = [
    { id: 1, projectId: 1, user: 3, state: '승인 대기', time: Date.now() },
    { id: 2, projectId: 3, user: 1, state: '승인', time: Date.now() - 9 * 86400000 },
    { id: 3, projectId: 6, user: 1, state: '취소', time: Date.now() - 2 * 86400000 },
  ];
  const invitations = [{
    id: 1, projectId: 1, email: 'reviewer@example.test', token: 'expired-preview',
    state: '발급', expires: Date.now() - 86400000,
  }];
  const addresses = new Map([['demo@example.test', 1], ['quality@example.test', 3], ['junho@example.test',2], ['jimin@example.test',4]]);
  const notices = new Map();
  const issuedLinks = new Map();
  function person(account) {
    if (!account) return 1;
    if (!addresses.has(account.email)) {
      const id = Math.max(...people.keys()) + 1;
      addresses.set(account.email, id);
      people.set(id, account.name || account.email);
    }
    return addresses.get(account.email);
  }
  const manages = (p, user) => p.managerIds.includes(user);
  const disabled = new Set();
  const members = id => (memberships.get(id) || []).filter(user=>!disabled.has(user));
  const pending = (pid, user) => requests.find(r => r.projectId === pid && r.user === user && r.state === '승인 대기');
  const eligible = (p, user) => !p.archived && p.joinPolicy === 'APPLICATION_AND_INVITE' && !members(p.id).includes(user) && !pending(p.id, user);
  const inviteState = i => i.state === '발급' && Date.now() >= i.expires ? '만료' : i.state;
  const manageUrl = p => '/projects/' + p.id + '/members';
  const denied = () => feedback(403, '관리 권한이 필요합니다', '이 프로젝트의 매니저만 처리할 수 있습니다.');
  const missing = () => feedback(404, '항목을 찾을 수 없습니다', '프로젝트와 항목을 다시 확인해 주세요.');
  const conflict = message => feedback(409, '현재 상태를 확인해 주세요', message);
  function flash(path, user, message) {
    notices.set(user + ':' + path, message);
    return redirect(path);
  }
  function join(p, user) {
    if (!members(p.id).includes(user)) memberships.set(p.id, [...new Set([...(memberships.get(p.id) || []), user])]);
  }
  function accept(token, account) {
    const i = invitations.find(row => row.token === token);
    if (!i) return missing();
    const p = directory.find(row => row.id === i.projectId);
    if (p.archived || inviteState(i) !== '발급') return conflict('사용할 수 없는 초대입니다. 새 초대를 요청해 주세요.');
    if (account.email !== i.email) return feedback(403, '초대 이메일이 다릅니다', '초대받은 이메일 계정으로 로그인해 주세요.');
    const user = person(account);
    join(p, user);
    i.state = '수락';
    const r = pending(p.id, user);
    if (r) r.state = '취소';
    return redirect('/projects/' + p.id);
  }
  function invitation(token, email) {
    const i = invitations.find(row => row.token === token);
    if (!i) return null;
    const p = directory.find(row => row.id === i.projectId);
    return { id: i.id, name: p.name, code: p.code, matchesAccount: email === i.email, state: p.archived ? '프로젝트 보관' : inviteState(i), expires: date(i.expires) };
  }

  async function route(request, url, account) {
    const path = url.pathname;
    const match = /^\/projects\/(\d+)\/(members|join-requests|invitations)(?:\/(\d+)\/(deactivate|approve|reject|revoke|cancel))?$/.exec(path);
    if (!match && !['/project-join-requests', '/project-join-requests/new'].includes(path)) return null;
    const user = person(account);
    const get = request.method === 'GET';
    if (!get && request.method !== 'POST') return feedback(405, '지원하지 않는 요청입니다', '화면을 다시 열어 주세요.');
    let body = '';
    if (!get) {
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        body += chunk;
        if (body.length > 16000) { request.resume(); return feedback(413, '입력이 너무 깁니다', '입력값을 줄여 주세요.'); }
      }
    }
    const form = new URLSearchParams(body);
    const key = user + ':' + path;
    const successMessage = get ? notices.get(key) : '';
    if (get) notices.delete(key);
    if (!match) {
      if (!get) return missing();
      const newView = path.endsWith('/new');
      const projectFacts = p => ({
        managers: p.managerIds.map(id => people.get(id)).join(' · '),
        memberCount: members(p.id).length + '명',
      });
      const available = directory.filter(p => eligible(p, user)).map(p => ({
        ...p, ...projectFacts(p), applyLabel: p.name + ' ' + p.code + ' 참여 신청', action: '/projects/' + p.id + '/join-requests',
      }));
      const shown = new Set();
      const records = requests.filter(r => r.user === user).toReversed().map(r => {
        const project = directory.find(p => p.id === r.projectId);
        const canRetry = !shown.has(project.id) && ['취소', '거절'].includes(r.state) && eligible(project, user);
        shown.add(project.id);
        return {
          ...project, ...projectFacts(project), dashboard: '/projects/' + project.id, canOpen: r.state === '승인' && members(project.id).includes(user),
          canRetry, action: '/projects/' + project.id + '/join-requests', retryLabel: project.name + ' 참여 다시 신청',
          canCancel: r.state === '승인 대기', cancel: '/projects/' + project.id + '/join-requests/' + r.id + '/cancel',
          cancelLabel: project.name + ' ' + project.code + ' 신청 취소',
          state: r.state, tone: statusTone[r.state] || 'TODO', date: date(r.time),
        };
      });
      return display('join', { pageTitle: '프로젝트 참여 신청', intro: '참여할 프로젝트를 신청하고 승인 상태를 확인하세요.', newView, historyView: !newView, available, hasAvailable: newView && available.length > 0, records, noAvailable: newView && !available.length, noRecords: !records.length, successMessage });
    }
    const [, projectId, section, item, op] = match;
    const p = directory.find(p => p.id === Number(projectId));
    if (!p) return missing();
    if (section === 'join-requests' && op === 'cancel' && !get) {
      const own = requests.find(r => r.id === Number(item) && r.projectId === p.id && r.user === user);
      if (!own) return missing();
      if (own.state !== '승인 대기') return conflict('이미 처리된 신청입니다. 내 신청 내역에서 결과를 확인해 주세요.');
      own.state = '취소';
      return flash('/project-join-requests', user, p.name + ' 참여 신청을 취소했습니다.');
    }
    if (section === 'join-requests' && !op && !get) {
      if (!eligible(p, user)) return conflict('이미 신청했거나 참여 중인 프로젝트 또는 신청이 종료된 프로젝트입니다.');
      requests.push({ id: requests.length + 1, projectId: p.id, user, state: '승인 대기', time: Date.now() });
      return flash('/project-join-requests', user, p.name + ' 참여 신청을 접수했습니다.');
    }
    if (!members(p.id).includes(user)) return missing();
    if (!manages(p, user)) return denied();
    const project = projectModel(p);
    const home = manageUrl(p);
    const active = members(p.id);
    function management(error = '', email = '', status = 200) {
      const list = active.map(id => ({ name: people.get(id), initial: Array.from(people.get(id))[0], isManager: manages(p,id),
        leads: modules.filter(m => m.projectId === p.id && m.leadUserId === id).map(m => m.name).join(' · '),
        endLabel: people.get(id) + ' 업무 인계 및 참여 해제 검토', canEnd: !manages(p,id), end: home + '/' + id + '/deactivate' }));
      const queue = requests.filter(r => r.projectId === p.id && r.state === '승인 대기').map(r => ({
        approveLabel: people.get(r.user) + ' 참여 신청 승인', rejectLabel: people.get(r.user) + ' 참여 신청 거절',
        canReview: !p.archived, name: people.get(r.user), date: date(r.time) + ' 신청', approve: project.url + '/join-requests/' + r.id + '/approve', reject: project.url + '/join-requests/' + r.id + '/reject',
      }));
      const invites = invitations.filter(i => i.projectId === p.id).toReversed().map(i => ({ revokeLabel: i.email + ' 초대 취소', email: i.email, state: inviteState(i), tone: statusTone[inviteState(i)] || 'TODO', expiry: date(i.expires) + ' 만료', canRevoke: inviteState(i) === '발급' && !p.archived, revoke: project.url + '/invitations/' + i.id + '/revoke' }));
      const receipt = request.headers.cookie?.match(/(?:^|;\s*)devflow_issued=([0-9a-f-]+)/)?.[1];
      const delivery = issuedLinks.get(receipt);
      const issued = get && delivery?.user === user && delivery.home === home && delivery.url;
      if (issued) issuedLinks.delete(receipt);
      const inviteDialogOpen = !p.archived && (error || issued || url.searchParams.get('invite') === 'new');
      return display('members', { project, pageTitle: '참여자 관리', members: list, memberCount: list.length + '명', pending: queue, pendingCount: queue.length + '건', noPending: !queue.length, invites, noInvites: !invites.length, canInvite: !p.archived, showInviteForm: !issued, inviteDialogOpen, inviteFormUrl: home + '?invite=new', inviteAction: project.url + '/invitations', inviteEmailError: error, inviteCount: invites.length + '건', expandInvites: invites.length <= 3 && invites.some(i => i.state === '발급'), email, issued, successMessage }, status);
    }
    if (section === 'members' && !op && get) return management();
    if (section === 'members' && op === 'deactivate') {
      const target = Number(item);
      if (!active.includes(target)) return get ? missing() : conflict('이미 참여가 종료되었습니다.');
      if (manages(p,target)) return denied();
      const assigned = tasks.filter(t => t.projectId === p.id && t.status !== 'DONE' && t.ownerId === target);
      const led = modules.filter(m => m.projectId === p.id && m.leadUserId === target);
      const participating = tasks.filter(t => t.projectId === p.id && t.participantIds.includes(target));
      const scope = JSON.stringify([assigned.map(t=>t.id), led.map(m=>m.id), participating.map(t=>t.id), active]);
      const candidates = active.filter(id => id !== target);
      function group(field, title, unit, names, label, emptyLabel) {
        const submitted = form.get(field) || '';
        const invalid = Boolean(submitted) && !candidates.some(id => String(id) === submitted);
        const items = names.map(name => ({ name }));
        return {
          field, title, count: names.length + unit, label, emptyLabel, submitted, invalid,
          errorId: invalid ? field + '-error' : '', empty: !items.length, hasItems: items.length > 0,
          first: items.slice(0, 3), rest: items.slice(3),
          moreLabel: items.length > 3 ? '나머지 ' + (items.length - 3) + unit + ' 보기' : '',
          options: candidates.map(id => ({ id, name: people.get(id), selected: String(id) === submitted })),
        };
      }
      const groups = [
        group('replacement', '미완료 작업', '건', assigned.map(t => t.title), '새 작업 책임자', '인계할 작업이 없습니다.'),
        group('moduleReplacement', '담당 모듈', '개', led.map(m => m.name), '새 모듈 책임자', '인계할 모듈이 없습니다.'),
      ];
      const review = (error = '', status = 200) => display('handoff', {
        project, pageTitle: '업무 인계 및 참여 해제', personTitle: people.get(target) + '의 담당 업무',
        groups, scope, action: path, error,
        submitLabel: assigned.length || led.length ? '인계 확정 및 참여 해제' : '참여 해제',
      }, status);
      if (get) return review();
      const replacement = Number(form.get('replacement')) || null;
      const moduleReplacement = Number(form.get('moduleReplacement')) || null;
      if (form.get('scope') !== scope) return review('담당 업무 또는 인계 후보가 변경되었습니다. 최신 내용을 확인해 주세요.',409);
      if (groups.some(g => g.hasItems && g.invalid)) return review('인계받을 참여자를 확인해 주세요.', 422);
      for (const t of new Set([...assigned,...participating])) {
        if (assigned.includes(t)) {
          collaboration.record(t, '책임자 변경', { before: people.get(target), after: people.get(replacement) || '미지정' });
          t.ownerId = replacement;
        }
        if (participating.includes(t)) collaboration.record(t, '참여 해제 · ' + people.get(target));
        t.participantIds = t.participantIds.filter(id => id !== target && id !== t.ownerId);
        t.version++;
        t.updated = newTimestamp();
      }
      for (const m of led) m.leadUserId = moduleReplacement;
      memberships.set(p.id,memberships.get(p.id).filter(id=>id!==target));
      return flash(home,user,people.get(target) + '님의 프로젝트 참여를 해제했습니다.');
    }
    if (get) return missing();
    if (p.archived) return conflict('보관된 프로젝트의 신청과 초대는 변경할 수 없습니다.');
    if (section === 'join-requests' && ['approve','reject'].includes(op)) {
      const r = requests.find(r=>r.id===Number(item) && r.projectId===p.id);
      if (!r) return missing();
      if (r.state !== '승인 대기') return conflict('이미 처리된 신청입니다.');
      if (disabled.has(r.user)) return conflict('비활성 계정의 신청입니다.');
      if (op === 'approve' && active.includes(r.user)) return conflict('이미 참여 중인 계정입니다.');
      r.state = op === 'approve' ? '승인' : '거절';
      if (op === 'approve') {
        join(p,r.user);
        for (const i of invitations) if (addresses.get(i.email)===r.user && i.projectId===p.id && inviteState(i)==='발급') i.state='취소';
      }
      return flash(home,user,people.get(r.user)+'님의 신청을 '+r.state+'했습니다.');
    }
    if (section !== 'invitations') return missing();
    if (!op) {
      const email = (form.get('email') || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return management('유효한 이메일을 입력해 주세요.',email,422);
      if (active.includes(addresses.get(email))) return management('이미 참여 중인 계정입니다.',email,409);
      const token = randomUUID();
      invitations.push({ id: invitations.length+1, projectId:p.id, email, token, expires:Date.now()+7*86400000,state:'발급' });
      const receipt = randomUUID();
      issuedLinks.set(receipt, { user, home, url: url.origin + '/invitations/' + token });
      return { ...redirect(home), headers: { 'Set-Cookie': 'devflow_issued=' + receipt + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=600' } };
    }
    if (op !== 'revoke') return missing();
    const i = invitations.find(i=>i.id===Number(item)&&i.projectId===p.id);
    if (!i) return missing();
    if (inviteState(i)!=='발급') return conflict('이미 처리된 초대입니다.');
    i.state='취소';
    return flash(home,user,'초대 링크를 취소했습니다.');
  }
  function retire(email, user) {
    for (const r of requests) if (r.user === user && r.state === '승인 대기') r.state = '취소';
    for (const i of invitations) if (i.email === email && i.state === '발급') i.state = '취소';
    addresses.delete(email);
  }
  return { route, invitation, accept, person, manages, retire, disabled, members, idFor: email=>addresses.get(email), belongs: (p, user) => members(p.id).includes(user) };
}
