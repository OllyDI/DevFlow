# DevFlow 상세 설계

> 상태: 화면 설계 확정 · 논리 ERD 작성 완료 · 관계형 스키마 상세화 진행 전
> 범위: 화면 상세, 사용자·권한, 업무 규칙, 데이터, 검증 기준, 애플리케이션 구조, 운영·관측  
> 구현/퍼블리싱은 이 설계의 검토가 끝난 뒤 시작한다.

## 1. 설계 목표와 전제

DevFlow는 한 팀이 여러 프로젝트의 개발 작업을 관리하고, 애플리케이션 요청 흐름과 운영 지표를 확인하는 서버 렌더링 웹 애플리케이션이다. 사용자는 공개 가입 후 프로젝트 참여를 신청하거나 프로젝트 매니저의 초대로 참여한다. 프로젝트 참여 승인과 초대는 해당 프로젝트 매니저가 처리하고, ADMIN은 프로젝트 매니저를 지정한다. 한 사용자는 여러 프로젝트에 참여하며 프로젝트별 권한을 가진다.

기술 기준은 Java 21, Spring Boot 4.2.0, Gradle 9.x, Spring MVC와 Thymeleaf, Spring Data JPA와 PostgreSQL, Actuator·Micrometer·Prometheus·Grafana이다. 요청 추적은 동기 Servlet 요청 흐름을 대상으로 한다. 파일은 개발 환경에서 로컬 디렉터리에, 운영 환경에서 S3 호환 객체 저장소에 저장한다. 파일 저장은 도메인에서 저장소 인터페이스 뒤에 두어 구현체 전환이 가능하게 한다.

## 2. 화면 구조와 상세 동작

화면별 입력 필드, 액션, 권한, 각 화면 상태와 완료 기준은 [SCREEN-SPEC.md](SCREEN-SPEC.md)에 정리하고, 검토용 시각안은 [SCREEN-WIREFRAMES.html](SCREEN-WIREFRAMES.html)에서 확인한다. 이 문서는 시스템 수준의 정보 구조와 공통 상호작용 원칙을 정의한다.

### 2.1 공통 레이아웃

- 비로그인 영역: 브랜드, 로그인 화면. 보호된 URL 진입 시 로그인 후 원래 경로로 돌아온다.
- 로그인 영역: 왼쪽 사이드바(내 작업, 프로젝트, 팀, 알림), 상단(현재 위치, 전역 검색, 알림, 사용자 메뉴), 본문.
- 관리자 메뉴: 계정·권한, 운영 상태를 관리자에게만 표시한다.
- 모든 목록은 검색 조건, 결과 건수, 빈 결과 안내, 페이지 이동을 같은 패턴으로 제공한다.
- 저장 실패는 입력값을 보존하고 필드 가까이에 오류를 표시한다. 권한·존재하지 않는 대상 오류는 공통 안내 화면을 사용한다.

### 2.2 화면 목록

| 화면 | 핵심 정보/동작 | 주요 진입·이탈 |
|---|---|---|
| 회원가입·프로젝트 참여 신청 | 계정 정보, 참여 희망 프로젝트 선택, 신청 상태 | 비로그인 화면 → 프로젝트 매니저 승인 후 프로젝트 접근 |
| 로그인 | 이메일, 비밀번호, 오류 안내 | 보호 화면에서 진입 → 인증 성공 후 원래 화면 또는 내 작업 |
| 내 작업 | 내가 작업 책임자이거나 참여자인 미완료 작업, 마감 임박, 최근 변경, 상태·프로젝트 필터 | 로그인 기본 화면 → 작업 상세 |
| 프로젝트 목록/전환 | 내가 참여하는 프로젝트, 프로젝트별 내 역할, 상태, 기간, 참여 인원 | 사이드바 → 선택 프로젝트 대시보드 |
| 프로젝트 대시보드 | 전체·상태별·모듈별 집계, 지연·임박, 작업 책임자별 진행, 최근 변경 | 프로젝트 선택 → 작업 목록/상세 |
| 프로젝트 모듈 목록 | 모듈 이름, 모듈 책임자, 작업 수와 진행 요약 | 프로젝트 대시보드 → 모듈 작업 목록 |
| 프로젝트 작업 목록 | 모듈, 제목, 종류, 상태, 우선순위, 작업 책임자, 작업 참여자, 마감일, 정렬·검색·필터·페이지 | 대시보드/내 작업 → 상세 또는 등록 |
| 작업 등록·수정 | 제목, 설명, 종류, 우선순위, 작업 책임자, 작업 참여자, 시작일, 마감일, 레이블 | 목록 → 저장 후 상세 |
| 작업 상세 | 속성, 댓글, 첨부, 변경 이력, 허용된 상태 전이 | 목록/검색/알림 → 편집 또는 상태 변경 |
| 팀 화면 | 팀원 및 프로젝트 접근 현황 | 사이드바 → 구성원 또는 프로젝트 |
| 알림 | 최근 작업 배정·댓글·마감 안내, 읽음 상태 | 상단 종 → 대상 작업 상세 |
| 계정·권한 관리 | 사용자 목록, 활성 상태, 전역 역할 | 관리자 메뉴 → 사용자 상세/권한 변경 |
| 운영 상태 | 애플리케이션 상태와 관측 링크·설명 | 관리자 메뉴 → Actuator/Prometheus/Grafana 운영 도구 |

### 2.3 주요 화면 흐름

**프로젝트 참여자 작업 흐름:** 로그인 → 내 작업 → 작업 상세 → 본인을 작업 책임자/참여자로 지정하거나 프로젝트 매니저·모듈 책임자에게 배정을 요청 → 상태 변경 또는 댓글·파일 추가 → 변경 이력 확인. 프로젝트 메뉴에서는 자신이 참여한 프로젝트만 선택할 수 있다.

**프로젝트 관리 흐름:** 프로젝트 대시보드 → 상태·작업 책임자·마감 필터 → 작업 등록 또는 작업 책임자·참여자 조정 → 대시보드에서 집계 확인. 프로젝트 관리 권한은 해당 프로젝트 관리자에게만 부여한다.

**관리자 흐름:** 계정·권한에서 사용자를 활성/비활성화하고 전역 역할을 관리한다. 운영 상태 화면에서는 계측 정보를 요약하거나 외부 운영 도구로 연결한다. Actuator 상세 엔드포인트 자체는 애플리케이션 사용자에게 공개하지 않는다.

### 2.4 화면 상호작용 규칙

- 목록 필터는 GET 쿼리 파라미터로 표현하여 URL 공유와 새로고침 후 상태 유지를 지원한다.
- 정렬은 허용된 필드만 서버에서 적용한다. 기본 정렬은 마감일 오름차순, 미지정 마감은 뒤로, 동률은 수정 시각 내림차순이다.
- 페이지 크기는 기본 20, 허용 크기 20/50으로 제한한다. 필터 변경 시 첫 페이지로 이동한다.
- 상태 변경은 상세 화면의 명시적 동작으로 수행하고, 변경 성공 후 상세와 목록에 갱신된 값을 보여준다.
- 목록은 초기 버전에서 테이블 형식을 사용한다. 칸반 드래그 앤 드롭은 범위에서 제외한다.
- 파일 다운로드는 권한 확인을 거치는 애플리케이션 경유 방식으로 한다.
- 내 작업과 프로젝트 작업은 기본 목록 보기와 월간 캘린더 보기를 전환할 수 있다. 두 보기의 검색·필터 결과는 같아야 한다. 날짜 미지정 작업은 캘린더 옆 목록으로 제공한다. 모바일에서는 표를 작업 카드로, 월간 그리드를 날짜별 일정 목록으로 표시한다. 캘린더에서 드래그로 마감일을 변경하는 기능은 초기 범위에서 제외한다.

## 3. 사용자와 권한 모델

### 3.1 권한 단위

- `ADMIN`: 전역 계정 활성/비활성, 전역 역할 관리, 프로젝트 생성, 프로젝트 매니저 지정·회수, 프로젝트 메타데이터 조회, 운영 상태 요약을 담당한다. 일반 가입 신청과 초대는 프로젝트 매니저가 처리한다. 마지막 활성 ADMIN을 강등/비활성화할 수 없고 자기 권한을 낮출 수 없다.
- `USER`: 일반 계정. 프로젝트별 접근은 활성 프로젝트 참여 관계가 있어야 가능하다.
- 프로젝트별 `ProjectMembership.projectRole`은 `PARTICIPANT` 또는 `PROJECT_MANAGER`다. 한 프로젝트에 프로젝트 매니저를 여러 명 지정할 수 있고, 활성 프로젝트 매니저가 항상 한 명 이상 있어야 한다. 마지막 활성 매니저를 회수하거나 멤버십 비활성화하려면 먼저 다른 매니저를 지정한다. 프로젝트 매니저는 프로젝트 설정·참여자·모듈·모듈 책임자·작업 배정 등을 관리하며 다른 프로젝트나 전역 계정 권한은 관리하지 못한다.
- 모듈 책임자는 프로젝트 안의 특정 모듈을 관리한다. 작업 책임자는 개별 작업의 진행과 완료를 책임지는 한 사람이고, 작업 참여자는 그 작업에 함께 기여하는 여러 사람이다. 작업 책임자는 참여자 목록에 중복 등록하지 않는다. 모듈 책임자는 작업 책임자나 작업 참여자를 겸할 수 있다.

**확정된 ADMIN 프로젝트 데이터 범위:** ADMIN은 모든 프로젝트의 기본 정보와 운영 요약을 조회하고, 전역 계정·권한 관리, 프로젝트 생성과 매니저 지정을 담당한다. 작업·댓글·첨부·상세 이력은 해당 프로젝트의 활성 참여 권한이 있을 때만 이용한다. 초기 버전에는 예외 열람 기능을 두지 않는다. 프로젝트 전체 콘텐츠를 상시 공개하지 않아 프로젝트 매니저의 책임 범위와 협업 기록의 접근 범위를 분명히 한다.

### 3.2 권한 행렬

ADMIN 열은 확정된 범위다. 프로젝트 콘텐츠 접근은 해당 프로젝트의 활성 참여 권한을 기준으로 한다.

| 동작 | 비로그인 | 프로젝트 참여자 | 프로젝트 매니저 | ADMIN |
|---|---:|---:|---:|---:|
| 로그인·로그아웃 | 허용 | 허용 | 허용 | 허용 |
| 프로젝트 목록·기본 정보 조회 | 거부 | 참여 프로젝트 | 관리 프로젝트 | 전체 프로젝트 메타데이터 |
| 작업·댓글·파일·상세 이력 조회 | 거부 | 참여 프로젝트 | 관리 프로젝트 | 활성 프로젝트 참여 권한이 있을 때만 |
| 작업 등록·수정·상태 변경 | 거부 | 참여 프로젝트 내 규칙 적용 | 관리 프로젝트 | 활성 프로젝트 역할 범위만 |
| 모듈 관리·책임자 지정 | 거부 | 거부 | 관리 프로젝트에서 가능 | 활성 프로젝트 매니저 권한이 있을 때만 |
| 작업 책임자·참여자 지정 | 거부 | 본인 지정만 | 관리 프로젝트의 활성 참여자 | 활성 프로젝트 매니저 권한이 있을 때만 |
| 프로젝트 참여 신청 승인·초대 | 거부 | 거부 | 관리 프로젝트에 한해 허용 | 직접 처리하지 않음 |
| 프로젝트 생성·프로젝트 매니저 지정 | 거부 | 거부 | 거부 | 허용 |
| 프로젝트 참여자 비활성화·업무 인계 | 거부 | 거부 | 관리 프로젝트 | 직접 처리하지 않음 |
| 계정·전역 권한 관리 | 거부 | 거부 | 거부 | 허용 |
| 운영 상태 | 거부 | 거부 | 거부 | 요약 화면 허용 |

프로젝트 참여자는 본인을 작업 책임자로 설정하거나 작업 참여자로 추가할 수 있다. 프로젝트 매니저는 관리 프로젝트의 모든 모듈에서, 모듈 책임자는 자신이 맡은 모듈에서 다른 프로젝트 참여자를 작업 책임자나 작업 참여자로 지정할 수 있다. 작업 책임자는 작업 내용과 진행 상태를 관리하고, 모듈 책임자는 자신이 맡은 모듈 안의 작업을 관리한다. 작업 배정은 권한 검사 후 즉시 적용되며 별도 승인 절차는 두지 않는다.

### 3.3 보안 규칙

- 로그인된 사용자 ID와 프로젝트 멤버십을 서버에서 매 요청마다 검증한다. 화면에서 버튼을 숨기는 것만으로 권한을 구현하지 않는다.
- 다른 프로젝트의 ID를 직접 입력해 조회·변경·파일 다운로드를 시도해도 데이터 존재 여부를 과도하게 노출하지 않는다.
- 비활성 계정은 새 로그인과 보호된 기능 접근을 할 수 없다.
- 비밀번호는 단방향 해시로만 저장한다. 로그·오류 응답에 비밀번호, 세션 ID, 파일 내부 내용을 남기지 않는다.
- CSRF 방어를 활성화하고, 변경 요청은 POST 계열 요청으로 처리한다.

## 4. 업무 규칙

### 4.1 작업 필드와 입력 규칙

| 필드 | 규칙 |
|---|---|
| 제목 | 필수, 앞뒤 공백 제거 후 1~120자 |
| 설명 | 선택, 최대 10,000자, 일반 텍스트/안전한 제한 마크업 정책 적용 |
| 종류 | 기능, 버그, 개선, 운영 요청 중 하나 |
| 상태 | 할 일, 진행 중, 검토 중, 완료 중 하나. 최초 등록은 할 일 |
| 우선순위 | 낮음, 보통, 높음, 긴급. 기본값 보통 |
| 작업 책임자 | 선택. 작업당 한 명이며 프로젝트 활성 참여자만 가능. 작업 참여자 목록과 중복 불가 |
| 작업 참여자 | 선택. 여러 명 가능하며 모두 프로젝트 활성 참여자여야 함 |
| 모듈 | 선택. 프로젝트 내 모듈 중 하나; 공통 작업은 미지정 가능 |
| 시작일 | 선택 |
| 마감일 | 선택. 시작일이 있으면 시작일보다 빠를 수 없음 |
| 레이블 | 프로젝트 안에서 관리되는 선택 레이블, 작업당 최대 10개 |

삭제 대신 보관(아카이브)을 기본으로 하여 변경 이력과 참조를 보존한다. 영구 삭제는 초기 화면 기능에서 제외하고 관리자 데이터 정리 정책으로 둔다.

### 4.2 상태 전이

| 현재 | 허용되는 다음 상태 |
|---|---|
| 할 일 | 진행 중 |
| 진행 중 | 검토 중, 할 일 |
| 검토 중 | 완료, 진행 중 |
| 완료 | 진행 중 |

같은 상태로의 변경은 저장하지 않고 이력도 추가하지 않는다. 완료 후 재개는 진행 중으로만 가능하다. 전이 결과와 상태 이력은 하나의 트랜잭션으로 저장한다.

### 4.3 변경 이력

다음 변경을 이력 대상으로 한다: 제목·설명, 종류, 상태, 우선순위, 작업 책임자, 작업 참여자, 시작일·마감일, 프로젝트 레이블, 아카이브. 이력에는 대상 작업, 변경자, 시각(UTC 저장, 사용자 로컬 표시), 필드, 이전 값, 새 값, 요청 추적 ID를 기록한다. 댓글 본문과 파일 내용은 변경 이력에 복제하지 않는다.

### 4.4 댓글·파일·알림

- 댓글은 작업별 최신순 또는 오래된순으로 조회하고 기본은 오래된순으로 대화 흐름을 보여준다.
- 댓글 수정은 작성자 본인, 삭제는 작성자 또는 관리자만 가능하다. 삭제는 작성자/시각 보존이 필요한 경우 소프트 삭제로 처리한다.
- 첨부 파일은 기본 최대 10MB, 허용 목록은 PDF, PNG, JPEG, TXT, CSV로 시작한다. 실행 파일과 HTML/SVG는 차단한다.
- 원래 파일명은 화면 표시용으로만 저장하고 서버 저장명은 무작위 식별자로 만든다. 파일은 프로젝트 권한 확인 뒤 내려준다.
- 초기에는 앱 내부 알림을 제공한다. 기본 마감 알림은 마감 24시간 전이며, 사용자는 작업별로 알림 시점을 변경하거나 끌 수 있다. 작업 배정과 댓글도 앱 내 알림 이벤트를 만든다. 추후 카카오 알림톡 등 외부 채널을 추가할 수 있도록 알림 이벤트와 전달 채널을 분리한다. 외부 채널 연동은 초기 범위 밖이며, 추후 채널별 수신 동의·전화번호 검증·발송 실패/재시도·템플릿 승인 정책을 별도 설계한다.

### 4.5 대시보드 계산 기준

- 대시보드 조회 권한은 해당 프로젝트 멤버십을 기준으로 한다.
- 지연 작업: 마감일이 오늘보다 이전이고 상태가 완료가 아닌 작업.
- 마감 임박: 마감일이 오늘부터 7일 이내이고 완료가 아닌 작업. 오늘 마감은 포함한다.
- 상태별 건수는 보관되지 않은 작업만 포함한다.
- 최근 변경은 변경 시각 내림차순 최대 10건으로 한다.
- 통계는 화면 조회 시점의 현재 데이터 기준이며 초기에는 별도 집계 테이블을 두지 않는다.

## 5. 데이터 모델 설계 초안

### 5.1 모델링 범위와 역할 분리

초기 버전은 하나의 팀만 운영하므로 별도의 `Team` 엔터티는 두지 않는다. 사용자 전역 권한과 프로젝트별 권한은 범위가 다르므로 하나의 역할 필드에 합치지 않는다.

- `User.globalRole`: 일반 계정 `USER` 또는 서비스 최고 관리자 `ADMIN`.
- `ProjectMembership.projectRole`: 프로젝트 참여자 `PARTICIPANT` 또는 프로젝트 매니저 `PROJECT_MANAGER`. 한 프로젝트에 매니저를 여러 명 둘 수 있으며, 프로젝트 매니저 역할도 이 연결에서 관리한다.
- 모듈 책임자는 모듈당 0~1명이며, 지정 대상은 같은 프로젝트의 활성 프로젝트 참여자여야 한다.
- 작업 책임자는 작업당 0~1명이고, 작업 참여자는 0명 이상이다. 작업 책임자는 작업 참여자 목록에 중복 등록하지 않는다.

### 5.2 후보 엔터티

| 엔터티 | 주요 속성(초안) | 책임과 관계 |
|---|---|---|
| `User` | id, email, passwordHash, displayName, globalRole, active, createdAt, updatedAt | 로그인 계정과 전역 역할. 이메일은 정규화해 유일하게 관리 |
| `Project` | id, name, description, status, joinPolicy, startDate, dueDate, createdBy, createdAt, updatedAt, archivedAt | 프로젝트 경계. `joinPolicy`는 `INVITE_ONLY` 또는 `APPLICATION_AND_INVITE` |
| `ProjectMembership` | projectId, userId, projectRole, status, joinedAt, endedAt | 현재 프로젝트 참여 관계. 프로젝트 역할은 PARTICIPANT/PROJECT_MANAGER. `(projectId,userId)` 유일. 제거 시 비활성화 |
| `ProjectJoinRequest` | id, projectId, userId, status, requestedAt, reviewedBy, reviewedAt, closedReason | 프로젝트 참여 신청 시도와 검토 이력. 거절 후 재신청은 새 행으로 보존 |
| `ProjectMembershipHistory` | id, projectId, userId, actorId, action, oldRole, newRole, details, createdAt | 승인·초대 수락·역할 변경·비활성화·재활성화 감사 기록. 추가 전용 |
| `ProjectInvitation` | id, projectId, invitedEmail, tokenHash, invitedBy, expiresAt, acceptedBy, acceptedAt, revokedAt | 프로젝트 매니저가 발급하는 초대. 토큰 원문은 저장하지 않음 |
| `Module` | id, projectId, name, normalizedName, description, leadUserId, createdAt, updatedAt, archivedAt | 프로젝트 소속 업무 영역. 이름은 프로젝트 내에서 대소문자를 구분하지 않고 유일 |
| `Task` | id, projectId, moduleId, title, description, type, status, priority, taskOwnerId, createdBy, startDate, dueDate, archivedAt, createdAt, updatedAt, version | 프로젝트 소속 작업, 모듈은 선택. 책임자는 0~1명. `version`은 동시 수정 감지용 |
| `TaskParticipant` | taskId, userId, addedBy, joinedAt | 작업 참여자 연결. `(taskId,userId)` 유일하고 작업 책임자와 중복 불가 |
| `Label` | id, projectId, name, color | 프로젝트 안에서 관리하는 레이블 |
| `TaskLabel` | taskId, labelId | 작업과 레이블의 다대다 연결 |
| `Comment` | id, taskId, authorId, body, createdAt, updatedAt, deletedAt | 작업 댓글과 선택적 소프트 삭제 정보 |
| `Attachment` | id, taskId, uploaderId, originalName, storageKey, mediaType, sizeBytes, checksum, createdAt | 파일 메타데이터. 실제 바이너리는 외부 저장소에 보관 |
| `TaskHistory` | id, taskId, actorId, fieldName, oldValue, newValue, traceId, createdAt | 작업 변경을 추가 전용으로 기록. 일반 프로젝트 매니저도 삭제할 수 없음 |
| `Notification` | id, recipientId, taskId, type, message, readAt, createdAt | 앱 내 수신함 항목. 작업이 없는 시스템 알림 허용 여부는 후속 결정 |
| `TaskReminderPreference` | taskId, userId, enabled, leadTimeMinutes, createdAt, updatedAt | 사용자별 작업 마감 알림 설정. `(taskId,userId)` 유일 |

### 5.3 관계와 카디널리티

#### 논리 ERD

```mermaid
erDiagram
    USER {
        identifier id PK
        string email UK
        string globalRole
        boolean active
    }
    PROJECT {
        identifier id PK
        identifier createdBy FK
        string name
        string joinPolicy
        string status
        datetime archivedAt
    }
    PROJECT_MEMBERSHIP {
        identifier projectId PK, FK
        identifier userId PK, FK
        string projectRole
        string status
        datetime joinedAt
        datetime endedAt
    }
    PROJECT_MEMBERSHIP_HISTORY {
        identifier id PK
        identifier projectId FK
        identifier userId FK
        identifier actorId FK
        string action
        string details
        datetime createdAt
    }
    PROJECT_JOIN_REQUEST {
        identifier id PK
        identifier projectId FK
        identifier userId FK
        identifier reviewedBy FK
        string status
        datetime requestedAt
        datetime reviewedAt
    }
    PROJECT_INVITATION {
        identifier id PK
        identifier projectId FK
        identifier invitedBy FK
        identifier acceptedBy FK
        string invitedEmail
        string tokenHash UK
        datetime expiresAt
        datetime acceptedAt
        datetime revokedAt
    }
    MODULE {
        identifier id PK
        identifier projectId FK
        identifier leadUserId FK
        string name
        string normalizedName
        datetime archivedAt
    }
    TASK {
        identifier id PK
        identifier projectId FK
        identifier moduleId FK
        identifier taskOwnerId FK
        identifier createdBy FK
        string title
        string type
        string status
        string priority
        date dueDate
        datetime archivedAt
        integer version
    }
    TASK_PARTICIPANT {
        identifier taskId PK, FK
        identifier userId PK, FK
        identifier addedBy FK
        datetime joinedAt
    }
    LABEL {
        identifier id PK
        identifier projectId FK
        string name
        string color
    }
    TASK_LABEL {
        identifier taskId PK, FK
        identifier labelId PK, FK
    }
    COMMENT {
        identifier id PK
        identifier taskId FK
        identifier authorId FK
        string body
        datetime deletedAt
    }
    ATTACHMENT {
        identifier id PK
        identifier taskId FK
        identifier uploaderId FK
        string storageKey
        string mediaType
        integer sizeBytes
    }
    TASK_HISTORY {
        identifier id PK
        identifier taskId FK
        identifier actorId FK
        string fieldName
        string oldValue
        string newValue
        string traceId
        datetime createdAt
    }
    NOTIFICATION {
        identifier id PK
        identifier recipientId FK
        identifier taskId FK
        string type
        datetime readAt
        datetime createdAt
    }
    TASK_REMINDER_PREFERENCE {
        identifier taskId PK, FK
        identifier userId PK, FK
        boolean enabled
        integer leadTimeMinutes
    }

    USER ||--o{ PROJECT : creates
    USER ||--o{ PROJECT_MEMBERSHIP : participates
    PROJECT ||--o{ PROJECT_MEMBERSHIP : has
    PROJECT_MEMBERSHIP ||--o{ PROJECT_MEMBERSHIP_HISTORY : records
    USER ||--o{ PROJECT_MEMBERSHIP_HISTORY : changes
    USER ||--o{ PROJECT_JOIN_REQUEST : submits
    PROJECT ||--o{ PROJECT_JOIN_REQUEST : receives
    USER o|--o{ PROJECT_JOIN_REQUEST : reviews
    PROJECT ||--o{ PROJECT_INVITATION : owns
    USER ||--o{ PROJECT_INVITATION : issues
    USER o|--o{ PROJECT_INVITATION : accepts
    PROJECT ||--o{ MODULE : contains
    USER o|--o{ MODULE : leads
    PROJECT ||--o{ TASK : contains
    MODULE o|--o{ TASK : groups
    USER o|--o{ TASK : owns
    USER ||--o{ TASK : creates
    TASK ||--o{ TASK_PARTICIPANT : includes
    USER ||--o{ TASK_PARTICIPANT : participates
    PROJECT ||--o{ LABEL : defines
    TASK ||--o{ TASK_LABEL : uses
    LABEL ||--o{ TASK_LABEL : appliedTo
    TASK ||--o{ COMMENT : has
    USER ||--o{ COMMENT : writes
    TASK ||--o{ ATTACHMENT : has
    USER ||--o{ ATTACHMENT : uploads
    TASK ||--o{ TASK_HISTORY : records
    USER ||--o{ TASK_HISTORY : changes
    USER ||--o{ NOTIFICATION : receives
    TASK o|--o{ NOTIFICATION : concerns
    TASK ||--o{ TASK_REMINDER_PREFERENCE : configures
    USER ||--o{ TASK_REMINDER_PREFERENCE : sets
```

- 프로젝트 매니저도 `ProjectMembership`의 한 역할이므로 한 프로젝트에 여러 명 지정할 수 있다. 프로젝트마다 활성 매니저가 한 명 이상 있어야 한다.
- 한 프로젝트의 `joinPolicy`는 생성 시 초대만 허용(`INVITE_ONLY`)하거나 참여 신청과 초대를 모두 허용(`APPLICATION_AND_INVITE`)하는 방식 중 선택한다. 이후 프로젝트 매니저가 변경할 수 있고, 신청을 닫아도 이미 접수된 대기 신청은 유지해 처리한다.
- 참여 신청은 승인 전 멤버십을 만들지 않는다. 승인 전 신청 상태는 `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`로 관리한다. 거절 이력을 보존하고 재신청하면 새 신청 행을 만든다. 동일 사용자·프로젝트의 `PENDING` 신청은 하나만 허용한다.
- 프로젝트에서 신청과 초대가 모두 허용되더라도 동일 사용자의 프로젝트 멤버십은 한 번만 만든다. 초대 수락으로 멤버십이 먼저 생성되면 대기 신청은 `CANCELLED` 처리하고, 신청 승인으로 멤버십이 먼저 생성되면 미사용 초대는 폐기한다.
- 초대 수락은 토큰 해시, 초대 이메일, 만료·취소·사용 여부를 검증한 뒤 멤버십을 만든다. 초대 토큰은 한 번만 사용할 수 있다.
- 모듈과 작업은 각각 프로젝트를 참조한다. 작업의 모듈이 지정되면 그 모듈은 반드시 같은 프로젝트 소속이어야 한다.
- 책임자·참여자·모듈 책임자는 지정 시점에 해당 프로젝트의 활성 참여 관계를 가져야 한다. 작업 책임자와 작업 참여자 관계는 서로 겹치지 않는다. 기존 참여자를 작업 책임자로 바꾸면 작업 참여자 연결을 함께 제거한다.
- 프로젝트 참여자 비활성화는 `ProjectMembership.status=INACTIVE`와 `endedAt`으로 기록하며 실제 데이터는 삭제하지 않는다. 매니저는 비활성화 전에 해당 사용자가 책임자인 미완료 작업을 확인하고, 활성 참여자 한 명에게 일괄 재배정하거나 책임자를 미지정으로 두는 방법을 선택한다. 완료 작업의 담당 정보는 보존한다. 비활성 사용자는 `TaskParticipant`에서 제거하고, 각 작업 변경은 `TaskHistory`에 남긴다. 해당 사용자가 모듈 책임자라면 비활성화 전에 다른 활성 참여자를 지정하거나 모듈 책임자를 미지정으로 변경한다. 작업·모듈 인계와 멤버십 상태 변경은 `ProjectMembershipHistory`에 기록한다. 사용자는 재승인 전까지 접근하거나 신규 배정 대상이 될 수 없다.

### 5.4 무결성·인덱스 후보

- 외래 키와 필수 여부는 데이터베이스 제약으로 보장한다. 이메일은 정규화한 값에 유일 제약을 둔다.
- `ProjectMembership(project_id,user_id)`, `TaskParticipant(task_id,user_id)`, `TaskLabel(task_id,label_id)`, `TaskReminderPreference(task_id,user_id)`는 각각 중복 연결을 막는다.
- 모듈 이름은 앞뒤 공백 제거와 대소문자 정규화 후 프로젝트별 유일 제약을 둔다. PostgreSQL에서는 정규화 컬럼 또는 `lower(name)` 기반 유일 인덱스를 검토한다.
- 프로젝트 내 레이블 이름도 중복되지 않도록 하는 방안을 제안한다.
- 동일 프로젝트·사용자의 대기 신청을 한 건으로 제한하되, 거절·취소 이력을 보존할 수 있도록 부분 유일 인덱스를 검토한다.
- 프로젝트와 모듈, 프로젝트와 작업의 관계가 다른 프로젝트를 가리키지 않도록 서비스 검증을 기본으로 하고 가능한 관계는 복합 외래 키로 보강한다.
- 주요 조회 인덱스 후보는 `ProjectMembership(user_id,status)`, `Task(project_id,status,due_date)`, `Task(project_id,task_owner_id)`, `Task(module_id,status)`, `Task(updated_at)`, `Notification(recipient_id,read_at,created_at)`이다. 실제 쿼리와 실행 계획을 바탕으로 조정한다.
- 작업별 알림 설정이 없으면 기본값 24시간 전을 적용한다. 사용자가 작업별로 변경하거나 끈 값만 저장한다.
- `ProjectMembershipHistory`와 `TaskHistory`는 변경 이력 보존용이며 일반 프로젝트 매니저가 삭제할 수 없다.
- `TaskHistory`는 생성 후 수정·삭제하지 않는다. 프로젝트 매니저의 참여자 제거 권한은 멤버십 접근 중단을 뜻하며 과거 기록 삭제 권한을 포함하지 않는다. 댓글·첨부의 숨김/삭제 권한은 이력 보존과 별도 정책으로 다룬다.
- ID 자료형, 생성 시각 표준(UTC), enum 저장 방식, `oldValue/newValue`의 DB 형식은 PostgreSQL/JPA 매핑 설계에서 정한다.

### 5.5 확정된 정책 반영

- ADMIN은 모든 프로젝트의 기본 정보·운영 요약과 전역 관리 기능을 이용한다. 프로젝트 업무 콘텐츠는 해당 프로젝트의 활성 참여 권한이 있어야 조회할 수 있다.
- 프로젝트 매니저는 생성 후에도 참여 방식을 초대 전용과 신청·초대 허용 사이에서 변경할 수 있다. 신청을 닫기 전에 접수된 대기 신청은 이력을 보존하고 계속 검토할 수 있다.
- 프로젝트 참여자를 비활성화할 때 관리자는 미완료 작업의 책임자를 활성 참여자 한 명에게 일괄 재배정하거나 미지정으로 두는 방법을 선택한다. 완료된 작업의 담당 정보와 과거 작업·댓글·첨부 메타데이터·이력은 보존한다.
- 참여 신청 거절 후 재신청, 한 프로젝트의 복수 매니저, 작업 책임자와 참여자의 중복 금지, 프로젝트 내 모듈 이름 유일 규칙을 적용한다.

개념 데이터 모델과 위 업무 정책은 확정했다. 다음은 관계를 ERD로 정리하고 컬럼 자료형·복합 제약·JPA 연관관계를 구체화하는 단계다.
## 6. 요구사항 검증 기준

| ID | 요구사항 | 검증 가능한 완료 조건 |
|---|---|---|
| AUTH-01 | 로그인 | 유효 자격 증명은 세션을 만들고, 잘못된 자격 증명은 일반화된 오류를 보여주며 비밀 정보를 노출하지 않는다. |
| AUTH-02 | 접근 제어 | 비로그인은 보호 화면에서 로그인으로 유도되고, 로그인 후 원래 경로를 복원한다. |
| AUTH-03 | 역할 | 일반 계정(USER)이 관리자 URL을 직접 요청해도 403 또는 안전한 접근 거부가 발생하고 데이터가 변경되지 않는다. ADMIN도 활성 프로젝트 역할이 없으면 작업·댓글·첨부·상세 이력을 조회할 수 없고, 프로젝트 기본 정보와 운영 요약만 볼 수 있다. |
| AUTH-04 | 프로젝트 가입 승인 | 초대 전용 프로젝트는 공개 신청을 받지 않고, 신청·초대 허용 프로젝트는 두 경로를 제공한다. 참여 방식 변경 후에도 기존 대기 신청은 유지된다. 거절 후 재신청이 가능하고, 승인 전에는 프로젝트 데이터에 접근할 수 없으며, 초대 만료·재사용은 거부된다. |
| PROJ-01 | 프로젝트 범위 | 비활성 멤버십 사용자가 프로젝트·작업·첨부 ID를 직접 요청해도 조회/변경이 차단되고, 기존 작업·댓글·첨부 메타데이터·이력은 보존된다. |
| PROJ-02 | 참여자 비활성화 | 비활성화 처리에서 미완료 작업 책임자를 선택한 활성 참여자에게 일괄 재배정하거나 미지정할 수 있다. 해당 사용자의 참여자 연결은 제거되고 각 변경 이력이 남으며 완료 작업 기록은 유지된다. |
| TASK-01 | 작업 입력 | 제목 길이, 필수값, 날짜 순서 위반은 저장되지 않고 필드 오류가 표시된다. |
| TASK-02 | 검색 | 키워드와 상태·종류·우선순위·작업 책임자·모듈 조건을 조합하면 모든 조건을 만족하는 작업만 반환된다. |
| TASK-03 | 페이지네이션 | 페이지 이동 후 필터와 정렬이 유지되고, 결과가 중복·누락 없이 페이지 단위로 분할된다. |
| MOD-01 | 모듈 관리 | 프로젝트 매니저가 중복되지 않는 프로젝트 내 모듈을 생성하고 활성 프로젝트 참여자 한 명을 모듈 책임자로 지정할 수 있다. 다른 프로젝트 사용자는 지정할 수 없다. 모듈 책임자는 자신이 맡은 모듈의 작업만 관리한다. |
| TASK-04 | 책임자·참여자 | 작업은 책임자 0~1명, 참여자 0명 이상을 가지며 모두 해당 프로젝트의 활성 참여자여야 한다. 책임자는 참여자 목록에 중복될 수 없다. 일반 참여자는 본인만 지정 가능하고 프로젝트 매니저/해당 모듈 책임자는 권한 범위의 참여자를 지정할 수 있다. |
| FLOW-01 | 상태 전이 | 표에 없는 전이는 거부되고 현재 값·이력은 유지되며, 허용 전이는 작업과 이력을 함께 저장한다. |
| HIST-01 | 변경 이력 | 변경 필드마다 행위자, UTC 시각, 이전/새 값, traceId를 확인할 수 있다. |
| FILE-01 | 파일 정책 | 허용 유형·크기 파일은 권한자에게만 내려받기 가능하고, 차단 형식·초과 크기는 저장되지 않는다. |
| DASH-01 | 집계 | 테스트 데이터의 상태별·지연·임박 건수와 대시보드 결과가 정의된 날짜 규칙으로 일치한다. |
| NOTIFY-01 | 마감 알림 | 사용자별 기본값은 24시간 전이며, 작업별 변경 또는 끄기가 저장되고 중복 알림이 생성되지 않는다. |
| NOTIFY-02 | 알림 채널 확장 | 알림 이벤트 생성과 채널 전송이 분리되어 앱 내 알림 전달이 외부 채널 장애로 실패하지 않는다. |
| TRACE-01 | 요청 추적 | 한 요청의 컨트롤러·서비스 로그가 같은 traceId를 사용하고 요청 종료 후 ThreadLocal이 제거된다. |
| TRACE-02 | 예외 추적 | 예외 경로에도 종료 로그와 예외가 남고 다음 요청에 이전 traceId가 섞이지 않는다. |
| OBS-01 | 메트릭 | `/actuator/prometheus`에 HTTP 및 JVM 메트릭이 노출되고 Prometheus target이 UP이다. |
| OBS-02 | 엔드포인트 보안 | 운영 엔드포인트는 허용된 네트워크/인증 범위에서만 조회된다. |

모든 기능 요구사항은 정상 흐름뿐 아니라 입력 오류, 권한 거부, 대상 없음, 동시 수정, 외부 저장 실패 등 관련 실패 경로도 완료 기준에 포함한다.

## 7. 애플리케이션 구조 설계

### 7.1 계층과 책임

- **Web/UI (Controller, Thymeleaf):** 라우팅, 폼 바인딩, Bean Validation, 화면 모델, PRG(Post/Redirect/Get). 업무 규칙을 직접 구현하지 않는다.
- **Application (Service):** 유스케이스 경계, 트랜잭션, 권한 확인, 도메인 호출, 변경 이력 생성.
- **Domain:** User, Project, Task 및 상태 전이/필드 정책. 프레임워크 의존 최소화.
- **Persistence (Spring Data JPA):** 저장소 인터페이스 구현, 조회 쿼리와 페이징.
- **Infrastructure:** 파일 저장, 요청 추적, 시계, 보안 설정, 외부 관측 연동.

기능 중심 패키지(예: `auth`, `project`, `task`, `comment`, `notification`, `admin`, `observability`) 안에서 web/application/domain/infrastructure 책임을 나눈다. 초기에는 모듈형 모놀리스 한 개로 배포한다.

### 7.2 요청 처리 흐름

브라우저 → Spring Security 필터(인증·CSRF) → 요청 추적 필터(TraceId 설정/정리) → DispatcherServlet → Controller → Application Service(권한·트랜잭션) → Domain/Repository → PostgreSQL → Thymeleaf 응답. AOP는 서비스 경계의 진입·종료·실행시간을 기록한다. 추적 필터는 요청 시작 시 컨텍스트를 만들고 finally에서 반드시 정리한다.

### 7.3 웹 인터페이스 원칙

- 기본은 서버 렌더링 Thymeleaf와 HTML 폼을 사용한다. 전체 SPA/API 분리는 초기 범위에 없다.
- 목록 검색은 GET, 상태 변경·저장·삭제 요청은 POST로 처리한다. 안전한 재시도와 브라우저 새로고침을 위해 PRG를 적용한다.
- 오류 응답은 검증 실패(폼 재표시), 권한 거부(403), 대상 없음(404), 예상치 못한 오류(공통 500)로 구분한다.
- Controller는 화면 전용 요청/응답 객체를 사용하고 JPA 엔티티를 템플릿에 직접 노출하지 않는다.

## 8. 요청 추적 및 운영 관측 설계

### 8.1 TraceId 처리

1. Servlet Filter가 외부 `X-Request-Id`를 허용 형식·길이로 검증하거나 새 UUID를 생성한다.
2. TraceContext를 ThreadLocal에 설정하고 응답 헤더에 traceId를 돌려준다.
3. AOP가 서비스 호출의 진입/종료, 깊이, 경과 시간을 구조화 로그에 남긴다.
4. 예외는 같은 traceId와 함께 기록한 뒤 정상 오류 처리 체계로 전파한다.
5. Filter의 `finally`에서 컨텍스트를 제거한다. 재사용 스레드 오염 여부를 검증한다.

로그에는 traceId, 사용자 내부 식별자(필요할 때), HTTP 경로 템플릿, 메서드, 결과, 소요시간을 남긴다. 쿼리 파라미터 원문, 요청 본문, 쿠키, 인증 정보는 기본 기록하지 않는다. 비동기 처리는 초기 범위 밖이며 추후 도입 시 컨텍스트 전파 방식을 별도 설계한다.

### 8.2 메트릭 및 대시보드

- Actuator는 `health`, `prometheus` 등 필요한 endpoint만 노출한다. 상세 health 정보와 운영 endpoint는 인증/네트워크 정책을 적용한다.
- Micrometer 기본 HTTP 서버 메트릭, JVM 메모리·스레드·GC, 프로세스 가동 시간을 수집한다.
- 커스텀 태그는 낮은 카디널리티만 사용한다(HTTP method, status, route template). 사용자 ID, 작업 ID, traceId는 메트릭 라벨로 넣지 않는다.
- Prometheus scrape 설정은 애플리케이션 내부/운영 네트워크 주소를 사용한다.
- Grafana 초기 패널: 요청량, p95 응답 시간, 5xx 비율, JVM 메모리, live threads, uptime, scrape 상태.
- 요청별 상세 분석은 로그의 traceId로 수행하고, 시계열 지표는 집계 경향 파악에 사용한다.

## 9. 품질 속성 및 설계상 선택

- **보안:** 서버 권한 검증, CSRF, 안전한 파일 제공, 민감정보 비기록.
- **일관성:** 상태 변경과 이력은 단일 트랜잭션, 동시 수정은 낙관적 잠금.
- **관측성:** 로그는 요청별 상관관계, 메트릭은 집계 시계열, health는 가용성으로 역할 분리.
- **단순한 운영:** 단일 Spring 애플리케이션과 PostgreSQL 중심의 모듈형 모놀리스.
- **확장 경계:** 다중 팀, 외부 메신저 알림, 실시간 협업은 초기 범위에 넣지 않되 저장소 추상화와 명시적 멤버십으로 이후 확장을 막지 않는다.

## 10. 설계에서 구현으로 넘어가는 순서

1. 확정된 정책을 바탕으로 화면별 상세 설계를 진행한다.
2. 화면별 와이어프레임과 폼 필드를 확정한다.
3. ERD와 주요 시퀀스/컴포넌트 다이어그램을 이 데이터·계층 설계에서 도출한다.
4. 엔드포인트, 예외 응답, 권한 규칙과 검증 항목을 상세화한다.
5. 그 다음 퍼블리싱을 시작하고 화면 흐름을 확인한다.
6. 화면 승인 후 백엔드 및 운영 기능을 단계별로 구현한다.
