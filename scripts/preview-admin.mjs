const stamp = () => new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
const redirect = location => ({status:303, location});

export function createAdmin({projects,modules,tasks,memberships,participation,display,feedback,notifyAdmins}) {
  const events=[];
  const managerOnlyMemberships=new Map();
  const boot=stamp();
  const active=id=>!participation.disabled.has(id);
  const policy=p=>p.joinPolicy==='INVITE_ONLY'?'초대 전용':'참여 신청과 초대';
  const phase=p=>p.archived?'보관됨':p.completed?'완료':'진행 중';
  const projectUrl=p=>'/admin/projects/'+p.id;
  const userUrl=u=>'/admin/users/'+u.id;
  const missing=()=>feedback(404,'항목을 찾을 수 없습니다','관리자 목록에서 다시 선택하세요.');
  const denied=()=>feedback(403,'관리자 권한이 필요합니다','활성 관리자 계정으로 로그인하세요.');
  return async function route(req,url,account,auth) {
    if (!account || !auth.isAdmin(account.email)) return denied();
    const post=req.method==='POST';
    if (!post && req.method!=='GET') return feedback(405,'지원하지 않는 요청','화면에서 다시 시도하세요.');
    let raw='';
    if(post){
      for await(const chunk of req){raw+=chunk;if(raw.length>16384)return feedback(413,'입력이 너무 깁니다','입력값을 줄여 주세요.');}
      if(!auth.sessionActive(req) || !auth.isAdmin(account.email))return denied();
    }
    const form=new URLSearchParams(raw);
    const users=auth.directory();
    const creator=users.find(u=>u.email==='admin@example.test');
    if(!events.length && creator)events.push({id:creator.id,actor:'로컬 초기화',change:'최초 관리자 생성',time:boot});
    const path=url.pathname;
    const usersTab=path.startsWith('/admin/users');
    const projectsTab=path.startsWith('/admin/projects');
    const render=(model,status=200)=>display('admin',{admin:true,showSubtitle:!model.directory,usersTab,projectsTab,...model},status);
    if(path==='/admin/operations' && !post)return render({ops:true,pageTitle:'운영 상태',subtitle:'로컬 미리보기 서버의 현재 상태',uptime:Math.floor(process.uptime()/60)+'분',observed:stamp()});
    if(path==='/admin/users' && !post)return render({pageTitle:'계정 관리',subtitle:'계정의 접근 상태와 전역 권한을 관리합니다.',directory:true,listClass:'directory-list account-directory-list',searchLabel:'이름 또는 이메일 검색',listTitle:'전체 계정',count:users.length+'명',rows:users.map(u=>({name:u.name,identifier:u.email,category:u.admin?'운영 관리자':'일반 사용자',roleTone:u.admin?'ADMIN':'USER',url:userUrl(u),state:active(u.id)?'활성':'비활성',tone:active(u.id)?'DONE':'ACCOUNT_INACTIVE'}))});
    if(path==='/admin/projects' && !post)return render({pageTitle:'프로젝트 관리',subtitle:'참여 방식과 프로젝트 매니저를 관리합니다.',directory:true,projectList:true,listClass:'directory-list project-directory-list',searchLabel:'이름 또는 코드 검색',listTitle:'전체 프로젝트',count:projects.length+'개',rows:projects.map(p=>({name:p.name,identifier:p.code,category:policy(p),managerNames:users.filter(u=>p.managerIds.includes(u.id)&&active(u.id)).map(u=>u.name).join(', ') || '미지정',memberCount:participation.members(p.id).length+'명',url:projectUrl(p),state:phase(p),tone:p.archived?'TODO':p.completed?'DONE':'IN_PROGRESS'}))});
    if((path==='/admin/projects/new' && !post)||(path==='/admin/projects' && post)){
      const name=(form.get('name')||'').trim(),description=(form.get('description')||'').trim(),joinPolicy=form.get('joinPolicy');
      const managerIds=[...new Set(form.getAll('managerIds').map(Number))];
      const valid=name.length>0 && name.length<=100 && ['INVITE_ONLY','APPLICATION_AND_INVITE'].includes(joinPolicy) && managerIds.length && managerIds.every(id=>active(id)&&users.some(u=>u.id===id));
      if(post && valid){
        const id=Math.max(0,...projects.map(p=>p.id))+1;
        projects.push({id,name,description,joinPolicy,managerIds,code:'DF-'+String(id).padStart(3,'0'),periodLabel:'상시'});
        memberships.set(id,[...managerIds]);
        managerOnlyMemberships.set(id,new Set(managerIds));
        return redirect('/admin/projects');
      }
      return render({pageTitle:'프로젝트 생성',subtitle:'프로젝트를 관리할 초기 매니저를 함께 지정하세요.',back:'/admin/projects',backLabel:'프로젝트 목록',newProject:true,name,description,openPolicy:joinPolicy==='APPLICATION_AND_INVITE',options:users.filter(u=>active(u.id)).map(u=>({...u,selected:managerIds.includes(u.id)})),error:post?'프로젝트명, 참여 방식과 활성 매니저를 확인하세요.':''},post?422:200);
    }
    const pm=/^\/admin\/projects\/(\d+)(?:\/managers\/(\d+)\/(assign|revoke|replace))?$/.exec(path);
    if(pm){
      const p=projects.find(p=>p.id===Number(pm[1]));
      if(!p || post!==Boolean(pm[3]))return missing();
      const base=projectUrl(p);
      const managerIds=new Set(p.managerIds);
      const managerOnly=managerOnlyMemberships.get(p.id) || new Set();
      const leads=p.managerIds.filter(active);
      const pageSize=8;
      const state=new URLSearchParams();
      const filterAccounts=(accounts,query)=>accounts.filter(({name,email})=>
        name.toLowerCase().includes(query) || email.toLowerCase().includes(query));
      function pageAccounts(accounts,key){
        const query=(url.searchParams.get(key+'Query') || '').trim().slice(0,120);
        const matches=filterAccounts(accounts,query.toLowerCase());
        const pages=Math.max(1,Math.ceil(matches.length/pageSize));
        const requested=Number(url.searchParams.get(key+'Page') || 1);
        const page=Number.isSafeInteger(requested) && requested>0 ? Math.min(requested,pages) : 1;
        if(query)state.set(key+'Query',query);
        if(page>1)state.set(key+'Page',String(page));
        return {query,page,pages,count:matches.length,rows:matches.slice((page-1)*pageSize,page*pageSize)};
      }
      const managerDirectory=pageAccounts(users.filter(u=>managerIds.has(u.id)),'manager');
      const candidateDirectory=pageAccounts(users.filter(u=>active(u.id)&&!managerIds.has(u.id)),'candidate');
      const querySuffix=state.size?'?'+state:'';
      function listModel(list,key,anchor){
        const link=page=>{
          const query=new URLSearchParams(state);
          if(page>1)query.set(key+'Page',String(page)); else query.delete(key+'Page');
          return base+(query.size?'?'+query:'')+'#'+anchor;
        };
        return {...list,total:list.count+'명',empty:!list.count,paged:list.pages>1,
          prev:list.page>1&&link(list.page-1),next:list.page<list.pages&&link(list.page+1),
          position:list.page+' / '+list.pages};
      }
      const current=listModel(managerDirectory,'manager','current-managers-title');
      const available=listModel(candidateDirectory,'candidate','manager-candidates-title');
      const managers=current.rows.map(u=>({
        ...u,action:base+'/managers/'+u.id+'/revoke'+querySuffix,label:u.name+' 매니저 제거',
        last:active(u.id)&&leads.length===1,canRevoke:!active(u.id)||leads.length>1,
      }));
      const candidates=available.rows.map(u=>({
        ...u,action:base+'/managers/'+u.id+'/assign'+querySuffix,addLabel:u.name+' 매니저 추가',
      }));
      const view=(error='',status=200)=>render({
        projectDetail:true,pageTitle:p.name,subtitle:[p.code,phase(p)].join(' · '),
        projectDescription:p.description,joinPolicyLabel:policy(p),
        activeMembers:participation.members(p.id).length+'명',activeManagers:leads.length+'명',
        managers,candidates,current,available,managerSearchAction:base,error,
      },status);
      if(!post)return view();

      const operation=pm[3];
      const targetId=Number(pm[2]);
      const target=users.find(u=>u.id===targetId);
      if(!target)return missing();
      const removing=operation==='revoke' || operation==='replace';
      const endMembership=removing && managerOnly.has(targetId);
      if(endMembership && (
        modules.some(m=>m.projectId===p.id && m.leadUserId===targetId) ||
        tasks.some(t=>t.projectId===p.id && t.ownerId===targetId && t.status!=='DONE')
      )){
        return view('이 매니저가 맡은 모듈과 미완료 작업을 먼저 인계하세요.',409);
      }
      function removeManagerMembership(){
        if(!endMembership)return;
        memberships.set(p.id,(memberships.get(p.id)||[]).filter(id=>id!==targetId));
        for(const task of tasks){
          if(task.projectId===p.id)task.participantIds=task.participantIds.filter(id=>id!==targetId);
        }
        managerOnly.delete(targetId);
      }
      if(operation==='revoke'){
        if(leads.length===1 && leads.includes(target.id))return view('활성 매니저가 한 명뿐입니다. 다른 매니저를 먼저 추가하세요.',409);
        p.managerIds=p.managerIds.filter(id=>id!==target.id);
        removeManagerMembership();
        return redirect(base+querySuffix);
      }

      const successorId=operation==='replace'?Number(form.get('successorId')):targetId;
      if(!users.some(u=>u.id===successorId))return view('새 매니저를 선택하세요.',422);
      if(!active(successorId) || (operation==='replace' && !p.managerIds.includes(targetId)) ||
        (operation==='replace' && p.managerIds.includes(successorId))){
        return view('매니저 또는 후보의 상태가 변경되었습니다. 목록을 확인하세요.',409);
      }
      p.managerIds=operation==='replace'
        ? p.managerIds.map(id=>id===targetId?successorId:id)
        : [...new Set([...p.managerIds,successorId])];
      removeManagerMembership();
      const members=memberships.get(p.id)||[];
      if(!members.includes(successorId)){
        memberships.set(p.id,[...members,successorId]);
        managerOnly.add(successorId);
        managerOnlyMemberships.set(p.id,managerOnly);
      }
      return redirect(base+querySuffix);
    }
    const match=/^\/admin\/users\/(\d+)(?:\/(role-history|role|status))?$/.exec(path);
    if(!match)return missing();
    const u=users.find(u=>u.id===Number(match[1]));if(!u)return missing();
    const base=userUrl(u),enabled=active(u.id),self=account.email===u.email;
    const records=events.filter(e=>e.id===u.id).reverse();
    const pages=Math.max(1,Math.ceil(records.length/10));
    const page=post?1:Number(url.searchParams.get('historyPage') || url.searchParams.get('page') || 1);
    if(!Number.isSafeInteger(page)||page<1||page>pages)return feedback(400,'페이지 번호를 확인하세요','이력 목록에서 다시 선택하세요.');
    const historyLink=n=>base+'?historyPage='+n+'#admin-role-history';
    const history={entries:records.slice(0,3),olderEntries:records.slice(page===1?3:(page-1)*10,page*10),
      hasOlder:records.length>3,historyOpen:url.searchParams.has('historyPage') || match[2]==='role-history',
      olderLabel:'이전 기록 '+Math.max(0,records.length-3)+'건',noEntries:!records.length,paged:pages>1,
      position:page+' / '+pages,prev:page>1&&historyLink(page-1),next:page<pages&&historyLink(page+1)};
    const joined=projects.filter(p=>memberships.get(p.id)?.includes(u.id));
    const editingRole=post && match[2]==='role' && enabled && !self;
    const view=(error='',status=200)=>render({userDetail:true,...history,pageTitle:u.name,subtitle:u.email,role:u.admin?'관리자':'일반 사용자',roleTone:u.admin?'ADMIN':'USER',state:enabled?'활성':'비활성',tone:enabled?'DONE':'TODO',joined:joined.map(p=>({name:p.name+' · '+p.code,url:projectUrl(p),role:p.managerIds.includes(u.id)?'매니저':'참여자',roleTone:p.managerIds.includes(u.id)?'PROJECT_MANAGER':'PARTICIPANT'})),noJoined:!joined.length,joinedCount:joined.length+'개',actorEmail:account.email,roleError:editingRole?error:'',statusAction:base+'/status',roleAction:base+'/role',nextStatus:enabled?'INACTIVE':'ACTIVE',statusLabel:enabled?'계정 비활성화':'계정 재활성화',statusHelp:enabled?'비활성화하면 현재 로그인 세션이 종료됩니다.':'재활성화 후 새로 로그인해야 합니다. 이미 인계한 책임은 복원되지 않습니다.',canRole:enabled&&!self,roleHelp:self?'본인의 관리자 권한은 회수할 수 없습니다.':!enabled?'활성 계정의 권한만 변경할 수 있습니다.':'',nextRole:u.admin?'USER':'ADMIN',roleLabel:u.admin?'관리자 권한 회수':'관리자 권한 부여',roleButtonLabel:u.admin?'권한 회수':'권한 부여',roleConfirmTone:u.admin?'REMOVE':'GRANT',roleEffect:u.admin?'이 계정을 일반 사용자로 전환합니다.':'이 계정에 서비스 관리 메뉴를 열어 줍니다.',error:editingRole?'':error},status);
    if(!post)return !match[2] || match[2]==='role-history'?view():missing();
    if(match[2]==='role'){
      const next=form.get('role');
      if(!['USER','ADMIN'].includes(next))return view('전역 역할을 확인하세요.',422);
      if(!auth.matches(account.email,form.get('password')||''))return view('현재 로그인한 관리자 계정의 비밀번호를 확인하세요.',403);
      if(self && next==='USER')return view('본인의 권한을 회수할 수 없습니다.',403);
      if(!enabled || (next==='USER'&&auth.lastAdmin(u.email)))return view('대상의 활성 상태와 남은 관리자 수를 확인하세요.',409);
      if(u.admin!==(next==='ADMIN')){
        auth.setRole(u.email,next==='ADMIN');
        events.push({id:u.id,actor:'변경자 '+account.name,time:stamp(),change:u.admin?'관리자 → 일반 사용자':'일반 사용자 → 관리자'});
      }
    }else if(match[2]==='status'){
      const next=form.get('status');
      if(!['ACTIVE','INACTIVE'].includes(next))return view('활성 상태를 확인하세요.',422);
      if(next==='INACTIVE' && enabled){
        if(auth.lastAdmin(u.email)){
          notifyAdmins(auth,{key:'last-admin-'+u.id,kind:'계정 보호',title:'마지막 관리자 비활성화가 차단되었습니다',subject:u.email+' · 비활성화하려면 다른 활성 관리자를 먼저 지정하세요.',url:base});
          return view('마지막 활성 관리자입니다. 다른 관리자를 먼저 지정하세요.',409);
        }
        const blocked=joined.flatMap(p=>{
          const reasons=[];
          if(p.managerIds.includes(u.id)&&p.managerIds.filter(active).length===1)reasons.push('후임 매니저 지정');
          if(modules.some(m=>m.projectId===p.id&&m.leadUserId===u.id)||tasks.some(t=>t.projectId===p.id&&t.status!=='DONE'&&t.ownerId===u.id))reasons.push('담당 업무 인계');
          return reasons.length?[p.code+' '+reasons.join(' 및 ')]:[];
        });
        if(blocked.length){
          notifyAdmins(auth,{key:'handoff-'+u.id,kind:'인계 필요',title:u.name+' 계정의 업무 인계가 필요합니다',subject:u.email+' · '+blocked.join(' · '),url:base});
          return view(blocked.join(' · ')+' 후 다시 시도하세요.',409);
        }
        participation.disabled.add(u.id);auth.invalidate(u.email);
      }else if(next==='ACTIVE')participation.disabled.delete(u.id);
    }else return missing();
    return redirect(base);
  };
}
