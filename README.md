# DevFlow

**LLM을 활용해 기능을 구상하고 구현하는 개인 Spring 프로젝트입니다.**

## 프로젝트 소개

팀의 개발 작업 흐름과 애플리케이션 운영 상태를 관리하는 웹 애플리케이션입니다. 프로젝트와 모듈별 작업을 계획하고, 작업 책임자·참여자·상태·변경 이력을 추적합니다. 요청 로그는 추적 ID로 연결하고, 운영 지표는 Prometheus와 Grafana로 확인합니다.
LLM을 아이디어 정리, 코드 작성 보조, 오류 원인 분석에 활용했으며, 생성된 내용은 프로젝트 요구사항에 맞게 검토하고 수정했습니다.

## 문서

- [진행 현황](PROGRESS.md): 영역별 구현 상태, 바로 이어할 작업, 후속 정리 메모와 일일 작업 로그
- [프로젝트 계획](PLAN.md): 목표, 범위, 요구사항, 검증 기준, 기술 기준, 단계별 진행 계획
- [상세 설계](DESIGN.md): 권한, 업무 규칙, 데이터 모델, 애플리케이션 및 관측 구조
- [엔드포인트 상세 명세](ENDPOINTS.md): 화면별 요청·응답과 권한, 최초 ADMIN 생성, 개발 검증 기준
- [화면 상세 설계](SCREEN-SPEC.md): 화면별 정보·동작·권한·상태·검증 기준
- [개발 하네스](DEVELOPMENT-HARNESS.md): 단계별 확인 절차, 문서 검사, 재현 시나리오와 보고 양식
- [화면 와이어프레임 미리보기](https://ollydi.github.io/DevFlow/SCREEN-WIREFRAMES.html): GitHub Pages에서 보기
- [와이어프레임 소스](SCREEN-WIREFRAMES.html): 데스크톱·모바일 화면과 목록/캘린더 보기

## 기술 기준

Java 21, Spring Boot 4.2.0, Gradle 9.x, Spring MVC, Thymeleaf, Spring Data JPA, PostgreSQL, Actuator, Micrometer Prometheus Registry, Prometheus, Grafana를 사용합니다. 상세 호환성 기준은 [PLAN.md](PLAN.md)를 참고하세요.

## 핵심 역할

- **ADMIN:** 서비스 전체 관리자. 프로젝트 매니저를 지정하고 전역 계정과 권한을 관리합니다. 프로젝트 기본 정보·운영 요약은 전체 조회할 수 있지만 프로젝트 업무 콘텐츠는 해당 프로젝트 참여 권한이 있어야 볼 수 있습니다.
- **프로젝트 매니저:** 관리 프로젝트의 참여 신청·초대, 모듈과 모듈 책임자를 관리합니다.
- **모듈 책임자:** 맡은 모듈과 그 모듈의 작업 배정을 관리합니다.
- **작업 책임자 / 작업 참여자:** 개별 작업을 책임지고 수행하거나 함께 기여합니다.

한 사용자는 여러 프로젝트에 참여할 수 있으며, 프로젝트마다 역할이 다를 수 있습니다.

## 현재 상태

화면 퍼블리싱과 로컬 통합 점검을 완료했고, 현재 `devflow/`에서 Spring MVC·Thymeleaf·JPA·PostgreSQL 백엔드 연동을 단계적으로 진행 중입니다.

회원가입·로그인·로그아웃, 내 작업 초기 연동, 최초 ADMIN 부트스트랩, 관리자 프로젝트 생성까지 구현·테스트를 마쳤으며, 관리자 프로젝트 목록 조회를 이어서 진행하고 있습니다. 세부 진행 현황과 다음 작업은 [진행 현황](PROGRESS.md)에서 확인할 수 있습니다.

구현 순서와 검증 기준은 [진행 계획](PLAN.md), [엔드포인트 명세](ENDPOINTS.md), [개발 하네스](DEVELOPMENT-HARNESS.md)를 참고하세요.

## 로컬 화면 미리보기

Node.js로 `node scripts/preview-ui.mjs`를 실행하고 브라우저에서 `http://127.0.0.1:4173/login`을 엽니다. 폼에는 예시 값으로 입력하고, 내 작업에서 필터와 목록·캘린더 전환을 확인할 수 있습니다.

예시 계정은 `demo@example.test`, 미리보기 전용 비밀번호는 `DevFlow-demo1!`입니다. 일반 로그인, 예시 초대 복귀·수락, 작업 상세 복귀를 확인할 수 있습니다. 가입한 예시 계정과 로그인 상태는 미리보기 서버를 재시작하면 초기화됩니다.

| 경로 | 확인할 화면 |
|---|---|
| `/login?sample=error`, `/signup?sample=error` | 인증 오류, 가입 필드 오류와 이메일 보존 |
| `/login`의 초대 링크에서 시작 | 링크 입력과 예시 초대 화면 |
| `/projects/1/tasks/11?sample=login-required` | 로그아웃 상태에서 예시 로그인 후 작업 상세로 복귀 |
| `/my/tasks`, `/my/tasks?view=calendar` | 목록, 캘린더와 마감일 미지정 작업 |
| `/my/tasks?sample=unread` | 헤더의 미읽음 알림 표시 |
| `/my/tasks?sample=empty`, `/my/tasks?priority=URGENT` | 최초 빈 목록, 필터 결과 없음 |
| `/my/tasks?sample=loading`, `/my/tasks?sample=forbidden`, `/my/tasks?sample=error` | 로딩, 접근 거부, 다시 시도 안내 |
| `/projects`, `/projects?sample=empty`, `/projects?archived=true` | 참여 프로젝트, 최초 빈 목록, 보관 목록 |
| `/projects/1`, `/projects/2`, `/projects/3` | 매니저 대시보드, 참여자 대시보드, 모듈·작업이 없는 프로젝트 |
| `/projects/5`, `/projects/5/settings`, `/projects/5/modules/51` | 완료 프로젝트 대시보드, 다시 열기, 작업 기록을 볼 수 있는 모듈 |
| `/projects/1/modules`, `/projects/1/modules/11`, `/projects/1/modules/13` | 모듈 목록, 미보관 작업이 있는 모듈, 보관할 수 있는 모듈 |
| `/projects/1/modules/new`, `/projects/1/modules/11/edit`, `/projects/1/settings` | 모듈 추가·편집과 프로젝트 설정 |
| `/projects/1/tasks`, `/projects/1/tasks?view=calendar`, `/projects/1/tasks?moduleId=11` | 프로젝트 작업 목록과 캘린더, 모듈 필터 |
| `/projects/1/tasks/11`, `/projects/1/tasks/new?moduleId=11`, `/projects/1/tasks/11/edit` | 작업 상세, 계정 모듈 상세에서 진입하는 등록 폼, 작업 편집 |
| `/projects/1/tasks/13#task-comments-title` | 댓글 12건으로 기본 5개 보기의 마지막 페이지와 댓글 페이지 이동·표시 개수 확인 |
| `/projects/1/tasks/11/edit?sample=conflict` | 동시 수정 시 최신 저장값과 제출값 비교 |
| `/projects/1/tasks/11?sample=upload-failure` | 파일 첨부 제출 후 재선택 안내를 표시하는 실패 예시 |

미리보기는 예시 데이터로 렌더링합니다. 프로젝트 설정, 모듈 변경, 작업 등록·편집·상태 변경·보관은 서버를 재시작할 때 초기화됩니다. 실제 인증, 권한 검증, 저장은 Spring MVC 연동에서 구현합니다.

퍼블리싱 원본은 일반 HTML, CSS, JavaScript입니다. HTML의 미리보기 표식은 Node.js가 예시 데이터를 삽입하는 데 사용합니다. 아래 모델 속성은 향후 Spring MVC와 Thymeleaf를 연동할 때 참고하는 예시입니다. 로그인 이메일 필드명은 `email`을 사용합니다.

내 작업은 `filters`, `view`, `state`, `projectOptions`, `roleLinks`와 보기·페이지·월 전환 URL을 모델에서 받습니다. 서버에서 필터를 유지한 URL을 생성합니다. 목록은 `tasks`, 캘린더는 일요일부터 필요한 주까지 채운 `calendarDays`와 `undatedTasks`를 사용합니다. 각 날짜의 `date`는 ISO 날짜 문자열 또는 `LocalDate`, `label`은 스크린 리더가 읽을 전체 날짜입니다. 템플릿에 연결된 세부 모델 속성은 [내 작업 템플릿](src/main/resources/templates/tasks/my-tasks.html)에서 확인할 수 있습니다.

공통 헤더에는 로그인한 사용자의 미읽음 알림 수를 `unreadNotificationCount`로 전달합니다. 미읽음 수가 0보다 크면 상태등이 켜지고 스크린 리더에서 건수를 확인할 수 있습니다.

프로젝트와 작업 역할은 각각 헤더와 역할 탭에서 선택합니다. `roleLinks`의 표시 이름은 모두·책임자·참여 중을 사용합니다. 접이식 필터의 적용 조건은 `activeFilterLabels`로 표시합니다. 목록 하단에는 `totalCount`, `sortLabel`, `pageSize`를 표시합니다.

표 머리글과 모바일 필터는 `sort=title|status|priority|role|due|updated`, `direction=asc|desc`, `size=20|50`을 사용합니다. 서버는 허용된 `sort`와 `direction`을 모델에 전달하고, 정렬 후 페이지를 나눕니다. 기본 정렬은 마감일 오름차순이며 미지정 마감일은 마감일 정렬의 양쪽 방향에서 끝에 둡니다. 열을 바꾸면 첫 페이지부터 조회합니다.

요약 카드의 `taskSummary`는 접근 가능한 미완료 작업을 프로젝트 선택 범위에서 집계합니다. 전체·책임자·참여자·7일 내 마감 수를 `total`, `owner`, `participant`, `dueSoon`으로 제공합니다. 목록·캘린더 전환, 역할 탭과 세부 필터에는 영향받지 않습니다.

프로젝트 묶음은 `projects/index`, `projects/dashboard`, `projects/modules/index`, `projects/modules/detail`, `projects/editor` 뷰를 사용합니다. 공통 사이드바에는 `activeNav=projects`, 프로젝트 범위 화면에는 `activeProjectId`, `currentProjectCode`, `projectNavSection`, `projectArchived`를 전달합니다. 화면의 관리 동작은 `canManage`, `canManageModule` 등 서버 모델에서 판정한 값을 사용합니다. 프로젝트·모듈 편집 화면은 `formAction`, 보존할 입력값과 필드 오류를 받습니다. 역할·소속·보관 조건 검증은 각 엔드포인트에서 수행합니다.

대시보드 집계와 상태 행에는 색상에 사용할 `code`를 전달합니다. 전체 작업과 진행 중 요약의 `progressValue`는 각각 완료 수와 진행 중 수이며, 막대의 `progressMax`는 전체 작업 수와 1 중 큰 값입니다. 모듈 목록의 완료율은 `completedCount`를 전체 작업 수로 나눠 표시합니다. 작업이 없는 모듈은 빈 막대와 빈 상태 문구를 표시합니다. 모듈 상세는 상태별 건수와 미완료 작업을 표시합니다.

프로젝트 작업 화면은 `tasks/project-list`, `tasks/detail`, `tasks/editor`에 있습니다. 조회는 프로젝트별 GET 쿼리를 사용하고, 업무 변경 폼은 명세의 POST 경로와 제출 키 또는 버전 필드를 사용합니다. 미리보기에서는 프로젝트 완료·재개, 댓글·첨부·이력·개인 마감 알림을 예시 데이터로 확인할 수 있습니다. 변경값과 첨부 파일은 메모리에 저장되며, 실제 알림 발송과 서버 트랜잭션은 Spring 연동 범위입니다.

프로젝트 작업 제목 검색은 입력이 멈추면 기존 GET 경로를 요청해 결과 영역만 갱신합니다. Spring MVC 연동 시 검색·권한·페이지 처리는 서버에서 수행하고, 응답 HTML에는 검색 결과 영역과 보기 전환 링크를 유지합니다. 검색 버튼과 Enter는 일반 GET으로 동작합니다.

### 프로젝트 참여 미리보기

- 기본 미리보기 사용자는 최승호입니다. 프로젝트 목록에서 **참여 신청**을 열면 DF-006 서비스 품질 개선에 신청할 수 있습니다. 신청 결과는 `/project-join-requests`에서 확인합니다.
- 다른 브라우저 창(별도 프로필 또는 InPrivate)에서 `quality@example.test` / `DevFlow-demo1!`로 로그인하면 김서현으로 DF-006의 `/projects/6/members`에서 승인·거절할 수 있습니다. 원래 창에서 신청 내역을 새로 열어 결과를 확인합니다.
- `/projects/1/members`에는 대기 신청과 모듈 책임자를 포함한 참여자 예시가 있습니다. 업무 인계 및 참여 해제 화면에서 미완료 작업과 모듈의 새 책임자를 각각 지정합니다.
- 초대 링크는 발급 직후 한 번 표시됩니다. 별도 브라우저에서 링크를 열고 해당 이메일로 가입·로그인하여 수락합니다. 미리보기의 유효 기간은 7일이며, `/invitations/expired-preview`는 만료 예시입니다. 메일 발송 없이 링크를 직접 전달합니다.
- 위 데이터는 현재 로컬 미리보기 프로세스에서만 유지됩니다. 실제 로그인·CSRF·권한·트랜잭션·감사 기록은 Spring 통합 단계에서 검증합니다.

### 관리자·운영 미리보기

`admin@example.test` / `DevFlow-demo1!`로 로그인하면 계정 관리에서 시작합니다. 관리자 메뉴에서 계정 상태·역할 이력, 프로젝트 생성·매니저 지정, 운영 상태를 확인할 수 있습니다. 운영 상태의 가동 시간은 로컬 미리보기 프로세스 기준입니다.
