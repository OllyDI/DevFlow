// Sample inbox events reference the live preview tasks so permission changes apply immediately.
export function createPersonal({ projects, modules, tasks, people, memberships, participation, display, feedback, statusLabels }) {
  const events = [
    { id: 4, user: 1, task: 13, kind: '댓글', time: '12. 01. 11:20' },
    { id: 3, user: 1, task: 11, kind: '마감', time: '12. 01. 10:30' },
    { id: 2, user: 1, task: 11, kind: '첨부 삭제', reason: '삭제 사유 · 이전 버전의 점검표', time: '11. 30. 16:15', read: true },
    { id: 1, user: 1, task: 999, kind: '작업 배정', time: '11. 28. 09:20', read: true },
    { id: 5, user: 3, task: 12, kind: '작업 배정', time: '12. 01. 10:00' },
  ];
  const profileNotices = new Map();
  const messages = new Map();
  const inChannel = (event,channel) => (event.channel || 'work') === channel;
  const count = (user,channel='work') => events.filter(e => e.user === user && inChannel(e,channel) && !e.read).length;
  let nextEventId = 6;
  function notifyAdmins(auth, notice) {
    const time = new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
    for(const member of auth.directory().filter(u=>u.admin && !participation.disabled.has(u.id))){
      if(events.some(e=>e.user===member.id && e.key===notice.key && !e.read))continue;
      events.unshift({...notice,id:nextEventId++,user:member.id,channel:'management',time:notice.time || time});
    }
  }
  const redirect = location => ({ status: 303, location });
  function context(t,user) {
    const p = projects.find(p => p.id === t?.projectId);
    const m = modules.find(m => m.id === t?.moduleId);
    if (!p || !m || p.archived || m.archived || t.archived || !participation.belongs(p,user)) return null;
    return { project:p.name, code:p.code, module:m.name, url:'/projects/'+p.id+'/tasks/'+t.id, title:t.title, status:t.status, state:statusLabels[t.status] };
  }
  function inbox(user,channel='work') {
      return events.filter(e=>e.user===user && inChannel(e,channel)).map(e=>{
        const info=context(tasks.find(t=>t.id===e.task),user);
        const title=e.title || info?.title || '현재 확인할 수 없는 작업입니다.';
        const state=e.read?'읽음':'읽지 않음';
        const subject = e.subject || ({'댓글':'새 댓글이 등록되었습니다','마감':'작업 마감이 다가옵니다','첨부 삭제':'첨부 파일이 삭제되었습니다','작업 배정':'작업 책임자로 지정되었습니다'})[e.kind];
        return { ...e, project:info?.project, title, reason:info && e.reason, state, unread:!e.read, subject, label:title+' · '+subject+' · '+state,action:'/notifications/'+e.id+'/read' };
      });
  }
  async function route(request,url,account,auth) {
    const path=url.pathname, user=participation.person(account), get=request.method==='GET';
    const shared={personal:true};
    if (path==='/search/tasks' && get) {
      const q=(url.searchParams.get('q') || '').trim();
      const found=q ? tasks.filter(t=>t.title.toLowerCase().includes(q.toLowerCase())).map(t=>context(t,user)).filter(Boolean).sort((a,b)=>a.title.localeCompare(b.title,'ko') || a.url.localeCompare(b.url)) : [];
      const pages=Math.max(1, Math.ceil(found.length/10));
      const requested=Number(url.searchParams.get('page') || 1);
      if (!Number.isSafeInteger(requested) || requested<1) return feedback(400,'페이지 번호를 확인해 주세요','1 이상의 정수를 입력해 주세요.');
      const page=Math.min(pages,requested), link=n=>'/search/tasks?'+new URLSearchParams({q,page:n});
      return display('search',{...shared,q, heading:q?'검색 결과 '+found.length+'건':'작업 찾기',items:found.slice((page-1)*10,page*10), hint:!q?'참여 중인 프로젝트에서 찾을 작업 제목을 입력하세요.':!found.length?'일치하는 작업이 없습니다. 검색어를 줄여 다시 찾아보세요.':'', paged:pages>1,position:page+' / '+pages,prev:page>1 && link(page-1),next:page<pages && link(page+1)});
    }
    const admin=auth.isAdmin(account?.email);
    const requestedChannel=url.searchParams.get('channel');
    const management=requestedChannel==='management' || (admin && get && path==='/notifications' && !requestedChannel);
    const channel=management?'management':'work';
    const listUrl='/notifications?channel='+channel;
    if(path.startsWith('/notifications') && management && !admin)return feedback(403,'관리자 권한이 필요합니다','관리 알림은 활성 관리자만 확인할 수 있습니다.');
    if (path==='/notifications' && get) {
      const onlyUnread=url.searchParams.get('unread')==='true';
      const items=inbox(user,channel).filter(e=>!onlyUnread || e.unread);
      const notice=messages.get(user);messages.delete(user);
      return display('notifications',{...shared,notifications:true,admin,management,work:!management,listUrl,unreadUrl:listUrl+'&unread=true',readAllUrl:'/notifications/read-all'+(management?'?channel=management':''),notice,all:!onlyUnread,onlyUnread,count:count(user,channel),heading:onlyUnread?'읽지 않은 알림':management?'관리 알림':'업무 알림',items,empty:!items.length,hint:onlyUnread?'읽지 않은 알림이 없습니다.':'아직 받은 알림이 없습니다.'});
    }
    const read=/^\/notifications\/(\d+)\/read$/.exec(path);
    if (request.method==='POST' && (read || path==='/notifications/read-all')) {
      request.resume();
      if (!read) { for (const e of events) if(e.user===user && inChannel(e,channel))e.read=true; return redirect(listUrl); }
      const e=events.find(e=>e.id===Number(read[1]) && e.user===user);
      if(!e || (e.channel==='management' && !admin))return feedback(404,'알림을 찾을 수 없습니다','내 알림 목록을 확인하세요.');
      e.read=true;
      if(e.channel==='management')return redirect(e.url);
      const info=context(tasks.find(t=>t.id===e.task),user);
      if (!info) messages.set(user,'현재 접근할 수 없는 작업입니다.');
      return redirect(info?.url || '/notifications?channel=work');
    }
    const profileEdit = /^\/account\/settings\/(name|password)$/.exec(path);
    if ((path==='/account/settings' && get) || (profileEdit && request.method==='POST')) {
      const model={ editable:Boolean(account), guest:!account, name:people.get(user), draftName:people.get(user) };
      let status=200;
      if(profileEdit){
        if(!account){request.resume();return redirect('/login');}
        let raw='';
        for await(const chunk of request){raw+=chunk;if(raw.length>16384)return feedback(413,'입력이 너무 깁니다','입력값을 줄여 주세요.');}
        if(!auth.sessionActive(request))return redirect('/login');
        const fields=new URLSearchParams(raw);
        if(profileEdit[1]==='name'){
          model.draftName=(fields.get('name')||'').trim();
          if(!model.draftName || model.draftName.length>100)model.nameError='이름을 1~100자로 입력하세요.';
          else {
            auth.rename(account.email,model.draftName);
            people.set(user,model.draftName);
          }
        }else{
          const next=fields.get('newPassword');
          if(!auth.matches(account.email,fields.get('currentPassword')||''))model.currentError='현재 비밀번호를 확인하세요.';
          else if(!next || next!==fields.get('confirmation'))model.confirmationError='새 비밀번호와 확인 값을 동일하게 입력하세요.';
          else auth.changePassword(account.email,next,request);
          model.passwordError=model.currentError || model.confirmationError;
        }
        if(!model.nameError && !model.passwordError){
          profileNotices.set(user,profileEdit[1]==='name'?'이름을 변경했습니다.':'비밀번호를 변경했습니다.');
          return redirect('/account/settings');
        }
        status=model.currentError?403:422;
      }else{model.notice=profileNotices.get(user);profileNotices.delete(user);}

      const joined=projects.filter(p=>!p.archived && participation.belongs(p,user)).map(p=>({
        name:p.name, code:p.code, url:'/projects/'+p.id, role:participation.manages(p,user)?'프로젝트 매니저':'참여자',
        state:p.completed?'완료':'진행 중', assigned:tasks.filter(t=>t.projectId===p.id && t.ownerId===user && t.status!=='DONE' && context(t,user)).length+'건',
      }));
      return display('account/settings',{...shared,...model,email:account?.email || 'demo@example.test',joined,empty:!joined.length,heading:'참여 프로젝트 '+joined.length+'개'},status);
    }
    if (path!=='/account/deletion' || (!get && request.method!=='POST')) return null;
    let password='';
    if (!get) {
      if(!account){request.resume();return redirect('/login');}
      let body='';
      for await(const chunk of request){body+=chunk;if(body.length>8192)return feedback(413,'입력이 너무 깁니다','비밀번호를 다시 입력해 주세요.');}
      password=new URLSearchParams(body).get('password') || '';
    }
    const blockers=projects.filter(p=>participation.belongs(p,user)).flatMap(p=>{
      const reasons=[];
      if(p.managerIds.filter(id=>!participation.disabled.has(id)).length===1 && p.managerIds.includes(user)) reasons.push('관리자에게 후임 매니저 지정을 요청하세요.');
      if(tasks.some(t=>t.projectId===p.id && t.ownerId===user && t.status!=='DONE') || modules.some(m=>m.projectId===p.id && m.leadUserId===user)) reasons.push('담당 작업·모듈의 책임을 인계하세요.');
      return reasons.length?[{name:p.name+' · '+p.code,reason:reasons.join(' '),url:'/projects/'+p.id}]:[];
    });
    if (auth.lastAdmin(account?.email)) blockers.unshift({name:'마지막 활성 관리자',reason:'다른 활성 계정에 관리자 권한을 부여한 뒤 다시 확인하세요.'});
    const review=(status=200,passwordError='')=>display('account/deletion',{...shared,blockers,allowed:!blockers.length,heading:blockers.length?'삭제 전에 필요한 조치':'본인 확인',passwordError},status);
    if(get)return review();
    if(!auth.matches(account.email,password))return review(403,'비밀번호를 확인해 주세요.');
    if(blockers.length)return review(409);
    for(const p of projects){memberships.set(p.id,(memberships.get(p.id)||[]).filter(id=>id!==user));p.managerIds=p.managerIds.filter(id=>id!==user);}
    for(const t of tasks)t.participantIds=t.participantIds.filter(id=>id!==user);
    participation.retire(account.email,user);
    people.set(user,'탈퇴한 사용자');
    auth.remove(account.email);
    return {...redirect('/account/deletion/complete'), headers:{'Set-Cookie':'devflow_preview=signed-out; Path=/; HttpOnly; SameSite=Lax'}};
  }
  return { route,count,inbox,notifyAdmins };
}
