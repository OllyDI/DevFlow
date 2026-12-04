import { randomBytes, randomUUID, scryptSync } from 'node:crypto';

const demoEmail = 'demo@example.test';
const loginTargets = { invite: '/invitations/demo', task: '/projects/1/tasks/11' };
const genericSignupError = '입력한 내용을 확인해 주세요.';

export function createAccountPreview({ login, signup, invitationTemplate, deletedTemplate, shell, escapeHtml, participation }) {
  const salt = randomBytes(16);
  const passwordDigest = (password) => scryptSync(password, salt, 32).toString('hex');
  const accounts = new Map([[demoEmail, passwordDigest('DevFlow-demo1!')]]);
  accounts.set('quality@example.test', passwordDigest('DevFlow-demo1!'));
  accounts.set('admin@example.test', passwordDigest('DevFlow-demo1!'));
  for (const email of ['junho@example.test','jimin@example.test']) accounts.set(email,passwordDigest('DevFlow-demo1!'));
  const admins = new Set(['admin@example.test']);
  const sessions = new Map();
  const displayNames = new Map([[demoEmail, '최승호'], ['quality@example.test','김서현']]);
  displayNames.set('admin@example.test', '운영 관리자');
  displayNames.set('junho@example.test','박준호');
  displayNames.set('jimin@example.test','윤지민');
  const contexts = new Map();
  function accountFor(request) {
    const session = request.headers.cookie?.match(/(?:^|;\s*)devflow_preview=([0-9a-f-]+)/)?.[1];
    const email = sessions.get(session);
    return email ? { email, name: displayNames.get(email) } : null;
  }
  let demoInvitationUsed = false;

  function accountHtml(template, query, values = {}, errors = {}) {
    const isSignup = template === signup;
    const flow = Object.hasOwn(loginTargets, query.get('flow')) ? query.get('flow') : '';
    const sample = query.get('sample');
    if (sample === 'error' && !Object.keys(errors).length && isSignup) {
      values = { email: demoEmail };
      errors = { displayName: '표시 이름 입력을 확인해 주세요.' };
    }
    const showError = sample === 'error' || Object.keys(errors).length > 0;
    const fieldErrors = Object.entries(errors).filter(([name]) => name !== 'form');
    const suffix = flow ? '?flow=' + flow : '';
    let html = shell(template)
      .replace(/<p class="notice" data-sample="success"[^>]*>.*?<\/p>/, (line) => sample === 'success' && !isSignup ? line : '')
      .replace(/<div class="notice error"[\s\S]*?<\/div>/, (line) => showError ? line.replace(/<ul>[\s\S]*?<\/ul>/,
        fieldErrors.length ? '<ul>' + fieldErrors.map(([field, message]) => '<li><a href="#' + field + '">' + escapeHtml(message) + '</a></li>').join('') + '</ul>' : '') : '')
      .replace(/<p class="field-error" data-sample="field" id="([\w]+)-error"[^>]*>.*?<\/p>/g,
        (_, field) => errors[field] ? '<p class="field-error" id="' + field + '-error">' + escapeHtml(errors[field]) + '</p>' : '')
      .replace(/<input id="(email|displayName|password|passwordConfirmation)"[^>]*>/g, (input, field) => {
        const value = ['email', 'displayName'].includes(field) && values[field] ? ' value="' + escapeHtml(values[field]) + '"' : '';
        const invalid = errors[field] ? ' aria-invalid="true" aria-describedby="' + field + '-error"' : '';
        return input.replace(/>$/, value + invalid + '>');
      });
    if (flow) {
      html = html.replace(/(<form class="account-form"[^>]*>)/, '$1<input type="hidden" name="flow" value="' + flow + '">')
        .replace(/(<p class="account-switch">[^<]*<a href=")(\/(?:login|signup))"/, (_, link, path) => link + path + suffix + '"');
    }
    if (!isSignup) {
      html = html.replace('</noscript>', '</noscript><a class="invite-demo" href="/invitations/demo">예시 초대 열기</a>');
    }
    return html;
  }

  const redirect = (location, headers) => ({ status: 303, location, headers });
  const formView = (status, template, query, values, errors) => ({ status, html: accountHtml(template, query, values, errors) });
  const invitationEntryActions = '<div class="entity-actions"><a class="entity-button primary" href="/login?flow=invite">로그인 후 참여</a><a class="entity-button" href="/signup?flow=invite">회원가입</a></div>';
  function invitationView(status, message, actions, caption = '플랫폼 · DF-001 프로젝트의 예시 초대입니다.') {
    const html = shell(invitationTemplate)
      .replace('data-invite-caption></p>', () => 'data-invite-caption>' + escapeHtml(caption) + '</p>')
      .replace('<div data-invite-feedback></div>', () => message ? '<p class="notice' + (status >= 400 ? ' error" role="alert' : '" role="status') + '">' + escapeHtml(message) + '</p>' : '')
      .replace('data-invite-actions></div>', () => 'data-invite-actions>' + actions + '</div>');
    return { status, html };
  }

  async function accountRoute(request, url) {
    const { pathname, searchParams: query } = url;
    const session = request.headers.cookie?.match(/(?:^|;\s*)devflow_preview=([0-9a-f-]+)/)?.[1];
    const email = sessions.get(session);
    const contextId = request.headers.cookie?.match(/(?:^|;\s*)devflow_invite=([0-9a-f-]+)/)?.[1];
    const savedToken = contexts.get(contextId);
    if (request.method === 'GET') {
      if (pathname === '/account/deletion/complete') return { status: 200, html: shell(deletedTemplate) };
      if (pathname.startsWith('/invitations/') && pathname !== '/invitations/demo') {
        const token = pathname === '/invitations/current' ? savedToken : pathname.slice('/invitations/'.length);
        const invitation = participation.invitation(token, email);
        if (!invitation) return invitationView(404, '초대를 찾을 수 없습니다.', '<a href="/projects">프로젝트 목록</a>', '받은 초대 링크를 다시 확인해 주세요.');
        const valid = invitation.state === '발급';
        let message = '';
        let actions;
        if (!valid) {
          const reasons = {
            만료: '초대 기간이 지났습니다. 매니저에게 새 링크를 요청해 주세요.',
            취소: '매니저가 이 초대를 취소했습니다. 참여하려면 새 링크를 요청해 주세요.',
            수락: '이미 수락한 초대입니다. 내 프로젝트에서 참여 중인 프로젝트를 확인하세요.',
            '프로젝트 보관': '보관된 프로젝트입니다. 이 초대로는 참여할 수 없습니다.',
          };
          message = reasons[invitation.state];
          actions = '<a class="entity-button" href="/projects">내 프로젝트 보기</a>';
        } else if (email && !invitation.matchesAccount) {
          message = '현재 계정은 초대 대상이 아닙니다. 초대받은 이메일로 로그인해 주세요.';
          actions = '<a class="entity-button primary" href="/login?flow=invite">다른 계정으로 로그인</a>';
        } else if (email) {
          message = email + ' 계정으로 참여합니다.';
          actions = '<form method="post" action="/invitations/accept"><input type="hidden" name="invitationId" value="' + invitation.id + '"><button class="primary">프로젝트 참여 수락</button></form>';
        } else {
          actions = invitationEntryActions;
        }
        const page = invitationView(200, message, actions, invitation.name + ' · ' + invitation.code + ' · ' + invitation.expires + ' 만료');
        const key = contextId || randomUUID();
        contexts.set(key, token);
        page.headers = { 'Set-Cookie': 'devflow_invite=' + key + '; Path=/; HttpOnly; SameSite=Lax' };
        return page;
      }
      if (pathname === '/invitations/demo') contexts.delete(contextId);
      if (pathname === '/' || pathname === '/login') return formView(200, login, query);
      if (pathname === '/signup') return formView(200, signup, query);
      if (pathname === '/projects/1/tasks/11' && query.get('sample') === 'login-required' && !email) return redirect('/login?flow=task');
      if (pathname !== '/invitations/demo') return null;
      if (demoInvitationUsed) return invitationView(200, '이 예시 초대는 이미 수락했습니다.', '<a href="/projects/1">프로젝트 대시보드</a>');
      if (email) return invitationView(200, '', '<form method="post" action="/invitations/accept"><input type="hidden" name="invitationId" value="demo"><button type="submit" class="primary">예시 초대 수락</button></form>');
      return invitationView(200, '', invitationEntryActions);
    }
    if (request.method !== 'POST') return null;
    if (pathname === '/logout') {
      request.resume();
      sessions.delete(session);
      return redirect('/login', { 'Set-Cookie': 'devflow_preview=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax' });
    }
    if (pathname === '/invitations/accept') {
      let body = '';
      for await (const chunk of request.iterator({ destroyOnReturn: false })) {
        body += chunk;
        if (body.length > 4096) {
          request.resume();
          return invitationView(413, '요청이 너무 큽니다.', '<a href="/projects">내 프로젝트 보기</a>', '받은 초대 링크를 다시 열어 주세요.');
        }
      }
      const viewed = new URLSearchParams(body).get('invitationId');
      const activeId = savedToken ? String(participation.invitation(savedToken, email)?.id) : 'demo';
      if (viewed && viewed !== activeId) return invitationView(409, '다른 초대 링크가 열렸습니다.', '<a href="/projects">내 프로젝트 보기</a>', '참여하려는 프로젝트의 초대 링크를 다시 열어 확인해 주세요.');
      if (!email) return redirect('/login?flow=invite');
      if (savedToken) return participation.accept(savedToken, accountFor(request));
      if (email !== demoEmail) return invitationView(403, '초대받은 예시 계정으로 로그인해 주세요.', '<a href="/login?flow=invite">로그인 화면</a>');
      if (demoInvitationUsed) return invitationView(409, '이 예시 초대는 이미 수락했습니다.', '<a href="/projects/1">프로젝트 대시보드</a>');
      demoInvitationUsed = true;
      return redirect('/projects/1');
    }
    if (pathname !== '/login' && pathname !== '/signup') return null;
    let body = '';
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      body += chunk;
      if (body.length > 16000) {
        request.resume();
        return formView(422, pathname === '/signup' ? signup : login, query, {}, { form: genericSignupError });
      }
    }
    const form = new URLSearchParams(body);
    const formEmail = (form.get('email') || '').trim().toLowerCase();
    const password = form.get('password') || '';
    const displayName = (form.get('displayName') || '').trim();
    const flow = Object.hasOwn(loginTargets, form.get('flow')) ? form.get('flow') : '';
    const context = new URLSearchParams(flow ? { flow } : {});
    if (pathname === '/signup') {
      const errors = {};
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formEmail) || accounts.has(formEmail)) errors.email = '이메일 입력을 확인해 주세요.';
      if (!displayName) errors.displayName = '표시 이름을 입력해 주세요.';
      if (!password) errors.password = '비밀번호를 입력해 주세요.';
      if (password !== form.get('passwordConfirmation')) errors.passwordConfirmation = '비밀번호 확인이 일치하지 않습니다.';
      if (Object.keys(errors).length) return formView(422, signup, context, { email: formEmail, displayName }, errors);
      accounts.set(formEmail, passwordDigest(password));
      displayNames.set(formEmail, displayName);
      context.set('sample', 'success');
      return redirect('/login?' + context);
    }
    if (!password || participation.disabled.has(participation.idFor(formEmail)) || !accounts.has(formEmail) || accounts.get(formEmail) !== passwordDigest(password)) {
      return formView(401, login, context, { email: formEmail }, { form: '이메일 또는 비밀번호를 확인해 주세요.' });
    }
    sessions.delete(session);
    const nextSession = randomUUID();
    sessions.set(nextSession, formEmail);
    return redirect(flow === 'invite' && savedToken ? '/invitations/current' : loginTargets[flow] || (admins.has(formEmail)?'/admin/users':'/my/tasks'), { 'Set-Cookie': 'devflow_preview=' + nextSession + '; Path=/; HttpOnly; SameSite=Lax' });
  }
  const auth = {
    sessionActive: req => Boolean(accountFor(req)),
    directory: () => [...displayNames].map(([email,name]) => ({id:participation.person({email,name}), email,name, admin:admins.has(email)})),
    rename(email,name) { displayNames.set(email,name); },
    changePassword(email,password,request) {
      accounts.set(email,passwordDigest(password));
      const current=request.headers.cookie?.match(/(?:^|;\s*)devflow_preview=([0-9a-f-]+)/)?.[1];
      for(const [token,owner] of sessions) if(owner===email && token!==current)sessions.delete(token);
    },
    isAdmin: email => admins.has(email),
    setRole(email,admin) { if (admin) admins.add(email); else admins.delete(email); },
    invalidate(email) { for(const [id,owner] of sessions) if(owner===email)sessions.delete(id); },
    lastAdmin: email => admins.has(email) && [...admins].filter(e=>!participation.disabled.has(participation.idFor(e))).length === 1,
    matches: (email,password) => accounts.get(email) === passwordDigest(password),
    remove(email) {
      accounts.delete(email);
      admins.delete(email);
      displayNames.delete(email);
      for (const [id, owner] of sessions) if (owner === email) sessions.delete(id);
    },
  };
  return { accountRoute, accountFor, auth };
}
