# DevFlow 진행 현황

> 로컬 개발과 웹(GitHub) 기반 질의·복습을 같은 기준으로 이어가기 위한 진행 현황 문서입니다.  
> 작업 완료 또는 하루 학습 마무리 시 이 문서를 갱신하고 커밋·푸시합니다.

## 기준 문서

- [프로젝트 계획](PLAN.md) · [상세 설계](DESIGN.md) · [엔드포인트 명세](ENDPOINTS.md)
- [화면 명세](SCREEN-SPEC.md) · [개발 하네스](DEVELOPMENT-HARNESS.md) · [개발 확인 규칙](AGENTS.md)
- 애플리케이션 소스 루트: `devflow/` (Java 21, Spring Boot 4.2.0, Gradle 9.x, PostgreSQL, Flyway)

---

## 1. 현재 단계 요약

- **완료된 큰 단계**: 기획·설계 확정 → 화면 퍼블리싱 및 로컬 미리보기 검증 → 계정/인증·최초 ADMIN 부트스트랩·관리자 프로젝트 생성 백엔드 구현
- **현재 진행 중**: **관리자 프로젝트 목록 조회 (`GET /admin/projects`, `EP-ADMIN-02`)**
  - 조회 DTO(`AdminProjectListDto`, `AdminProjectSummaryDto`, `ProjectManagerNameDto`, `ProjectMemberCountDto`), Repository 쿼리(`ProjectRepository.findAdminProjectSummaries`, `ProjectMembershipRepository` 배치 조회), `ProjectService` 페이지 조회·조립 메서드 구현 완료
- **바로 이어할 작업**:
  1. `AdminProjectController`에 `GET /admin/projects` 추가 (검색어 `keyword`, 페이지네이션, 생성 완료 플래시 안내)
  2. 관리자 프로젝트 목록 Thymeleaf 템플릿 연결 (`templates/admin/projects/...`)
  3. 컨트롤러 테스트 작성 및 검증

---

## 2. 영역별 구현 현황

| 영역 | 상태 | 구현 내용 / 범위 | 관련 검증 ID | 테스트 현황 |
|---|---|---|---|---|
| **DB 마이그레이션 (Flyway)** | 진행 중 (`V1`~`V4`) | `users`, `projects`, `project_memberships`(`role_before_manager` 포함), `global_role_histories`, `project_membership_histories` | - | `test-postgres` (`ddl-auto=validate`) |
| **회원가입·로그인·로그아웃** | 완료 (초기) | `GET/POST /signup`(422/303), `GET/POST /login`(실패 이메일 보존), `POST /logout`(303), `/admin/**` `ROLE_ADMIN` 제어 | `EP-ACCOUNT-01`, `EP-COMMON-01` | `SignupTest`, `LoginTest` (`test`) |
| **내 작업 (`/my/tasks`)** | 초기 연동 | 로그인 사용자의 활성 프로젝트 멤버십 유무(`hasProjects`) 판정 및 빈 상태 분기 | `EP-WORK-01` (일부) | `MyTaskControllerTest` (`test`) |
| **최초 ADMIN 부트스트랩** | 완료 | `admin-bootstrap` 비웹 콘솔 프로파일, `pg_advisory_xact_lock(1001)`, `GlobalRoleHistory` 감사 기록 | `EP-ADMIN-01`, `EP-ADMIN-04` | `AdminBootstrapServiceTest`, `ConcurrencyTest`, `RollbackTest` (`test-postgres`) |
| **관리자 프로젝트 생성** | 완료 | `GET /admin/projects/new`, `POST /admin/projects`, 계정 행 `id ASC` `PESSIMISTIC_WRITE` 잠금, 프로젝트·초기 매니저·이력 단일 트랜잭션, `303`/`422`/`409` | `EP-ADMIN-02` | `ProjectServiceTest`, `AdminProjectControllerTest` (`test`), `ConcurrencyTest`, `RollbackTest` (`test-postgres`) |
| **관리자 프로젝트 목록** | **진행 중** | Repository 쿼리·DTO·Service 조회/조립 구현 완료 → Controller/Template/Controller 테스트 남음 | `EP-ADMIN-02` | `ProjectServiceTest` (`test`, 목록 조회 5건) |
| **관리자 프로젝트 상세·매니저 관리** | 예정 | `GET /admin/projects/{projectId}`, 매니저 지정(`/assign`)·회수(`/revoke`)·교체(`/replace`) | `EP-ADMIN-02` | 미작성 |
| **관리자 계정 관리·운영 상태** | 예정 | 계정 목록/상세, 활성/비활성, 전역 역할 변경(재인증·이력), 운영 상태 화면 | `EP-ADMIN-01~04`, `EP-OPS-01` | 미작성 |
| **프로젝트 참여 신청·초대·멤버 관리** | 예정 | 공개 신청/취소, 초대 발급/수락/취소, 승인/거절, 참여자 비활성화·업무 인계 | `EP-ACCOUNT-02`, `EP-JOIN-01~03`, `EP-PROJ-02~03` | 미작성 |
| **프로젝트·모듈 관리** | 예정 | 참여 프로젝트 목록/대시보드, 설정, 완료/재개, 모듈 CRUD·책임자 지정 | `EP-PROJ-01`, `EP-PROJ-04~05` | 미작성 |
| **작업(Task) 관리** | 예정 | 내 작업/프로젝트 작업 목록·캘린더, 등록(제출 키), 편집(`@Version` 409), 상태 전이, 배정 | `EP-TASK-01~05`, `EP-WORK-01~03` | 미작성 |
| **협업·알림·보관·전역 검색** | 예정 | 댓글·파일 첨부(업로드 예약/삭제 재시도), 변경 이력, 알림·마감 알림, 보관, 전역 검색 | `EP-FILE-01~03`, `EP-COLLAB-01~02`, `EP-NOTIFY-01`, `EP-ARCHIVE-01~04`, `EP-SEARCH-01` | 미작성 |
| **내 계정 설정·영구 삭제** | 예정 | 표시 이름·비밀번호 변경, 재인증 기반 계정 비식별 삭제 | `EP-ACCOUNT-03` | 미작성 |
| **요청 추적·운영 관측** | 예정 | `TraceId` 필터/AOP + ThreadLocal, Actuator·Micrometer·Prometheus·Grafana | `EP-COMMON-02`, `EP-OPS-01` | 미작성 |

---

## 3. 후속 정리·보완 메모 (Backlog)

- **DB 제약 보강(추후 마이그레이션)**: `projects.name` `TEXT` → `VARCHAR(100)`, `projects` 테이블 `start_date <= due_date` CHECK 제약 추가
- **시각 주입 통일**: `Instant.now()` 직접 호출 → 공통 `Clock` + Spring Data JPA Auditing으로 통일
- **미사용 코드 정리**: `LoginForm` 사용 여부 결정
- **공통 레이아웃 동적화**: `templates/fragments/layout.html` 사이드바·툴바 예시 데이터를 로그인 사용자·미읽음 알림·ADMIN 메뉴 모델로 교체
- **보안·동시성 보강**: `users.session_version` 기반 세션 무효화, 동시 회원가입 시 `uq_users_email` 제약 위반(`DataIntegrityViolationException`) 처리

---

## 4. 일일 작업 로그

### 2026-12-31
- **완료**:
  - `ProjectServiceTest`에 관리자 프로젝트 목록 조회(`getAdminProjects`) 테스트 5건 작성 (정렬/DTO, 활성 매니저·멤버 집계, 이름·코드 검색, 완료/보관 상태 라벨, 20건 페이지네이션 경계)
  - `ProjectService` 목록 조회 코드 소폭 정리 (`Map` 인터페이스 타입)
- **다음 작업**:
  - `AdminProjectController` `GET /admin/projects` 연결, 목록 템플릿 연동 및 컨트롤러 테스트 작성

### 2026-12-30
- **완료**:
  - `ProjectService`에 관리자 프로젝트 목록 페이지 조회 및 활성 매니저 이름·활성 멤버 수 배치 조립 메서드 구현
  - `PROGRESS.md` 도입 및 하네스·문서 검증 스크립트(`scripts/check-docs.mjs`) `EP-*`/`UI-*` 참조 검사 확장
- **다음 작업**:
  - `AdminProjectController` `GET /admin/projects` 연결, 목록 템플릿 연동 및 테스트 작성

### 2026-12-29
- **완료**:
  - `devflow` 전체 코드·테스트·문서 점검 및 설계 문서 현행화 ([DESIGN.md](DESIGN.md), [ENDPOINTS.md](ENDPOINTS.md), [SCREEN-SPEC.md](SCREEN-SPEC.md))
  - `roleBeforeManager`, `projects.status`(`ACTIVE`/`COMPLETED` + `archived_at` 분리), `project_membership_histories` 6종 액션·제약, 프로젝트 생성 시작일/마감일 및 `422`/`409` 응답·잠금 경계 반영
  - `node scripts/check-docs.mjs` 검증 통과, 진행 현황 문서(`PROGRESS.md`) 초안 생성 및 하네스 점검
- **학습 메모**:
  - `org.springframework.transaction.annotation.Transactional`은 `readOnly = true`, `isolation`, `timeout` 등 스프링 전용 옵션을 지원하므로 `jakarta.transaction.Transactional` 대신 스프링 어노테이션으로 통일
- **다음 작업**:
  - `GET /admin/projects` 서비스·컨트롤러·템플릿·테스트 구현 마무리

---

## 5. 웹(GitHub)에서 질문할 때 활용 팁

- 외부/웹 AI에서 프로젝트에 대해 질문할 때는 **이 문서(`PROGRESS.md`)**와 관련 명세([DESIGN.md](DESIGN.md), [ENDPOINTS.md](ENDPOINTS.md))를 기준으로 물어보면 현재 구현 범위와 규칙을 정확히 유지한 답변을 받을 수 있습니다.
- 하루 작업이 끝나면 **문서 검사(`node scripts/check-docs.mjs`) → 테스트 실행 → `PROGRESS.md` 로그 3~5줄 갱신 → `git push`** 순서로 마무리합니다.
