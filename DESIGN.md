# DevFlow 상세 설계

> 상태: 초기 버전 전체 설계 확정 · 구현 후 검증 예정
> 범위: 화면 상세, 사용자·권한, 업무 규칙, 데이터, 검증 기준, 애플리케이션 구조, 운영·관측  
> 설계를 검토하고 확정한 뒤 개발 하네스를 정비하고 화면 퍼블리싱을 진행한다.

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
| 회원가입·프로젝트 참여 신청 | 계정 생성, 로그인 후 참여 신청 또는 초대 수락, 신청 상태 | 회원가입 → 로그인 → 신청 승인 또는 초대 수락 후 프로젝트 접근 |
| 로그인 | 이메일, 비밀번호, 오류 안내 | 보호 화면에서 진입 → 인증 성공 후 원래 화면 또는 내 작업 |
| 내 작업 | 내가 작업 책임자이거나 참여자인 미완료 작업, 마감 임박, 최근 변경, 상태·프로젝트 필터 | 로그인 기본 화면 → 작업 상세 |
| 프로젝트 목록/전환 | 내가 참여하는 프로젝트, 프로젝트별 내 역할, 상태, 기간, 참여 인원 | 사이드바 → 선택 프로젝트 대시보드 |
| 프로젝트 대시보드 | 전체·상태별·모듈별 집계, 지연·임박, 작업 책임자별 진행, 최근 변경 | 프로젝트 선택 → 작업 목록/상세 |
| 프로젝트 모듈 목록 | 모듈 이름, 모듈 책임자, 작업 수와 진행 요약 | 프로젝트 대시보드 → 모듈 작업 목록 |
| 프로젝트 작업 목록 | 모듈, 제목, 종류, 상태, 우선순위, 작업 책임자, 작업 참여자, 마감일, 정렬·검색·필터·페이지 | 대시보드/내 작업 → 상세 또는 등록 |
| 작업 등록·수정 | 모듈, 제목, 설명, 종류, 우선순위, 작업 책임자, 작업 참여자, 시작일, 마감일, 레이블 | 모듈 상세에서 등록, 작업 상세에서 편집 → 저장 후 작업 상세 |
| 작업 상세 | 속성, 댓글, 첨부, 변경 이력, 허용된 상태 전이 | 목록/검색/알림 → 편집 또는 상태 변경 |
| 팀 화면 | 팀원 및 프로젝트 접근 현황 | 사이드바 → 구성원 또는 프로젝트 |
| 알림 | 최근 작업 배정·댓글·마감 안내, 읽음 상태 | 상단 종 → 대상 작업 상세 |
| 계정·권한 관리 | 사용자 목록, 활성 상태, 전역 역할 | 관리자 메뉴 → 사용자 상세/권한 변경 |
| 운영 상태 | 애플리케이션 상태와 관측 링크·설명 | 관리자 메뉴 → Actuator/Prometheus/Grafana 운영 도구 |

### 2.3 주요 화면 흐름

**프로젝트 참여자 작업 흐름:** 로그인 → 내 작업 → 작업 상세 → 본인을 작업 책임자/참여자로 지정하거나 프로젝트 매니저·모듈 책임자에게 배정을 요청 → 상태 변경 또는 댓글·파일 추가 → 변경 이력 확인. 프로젝트 메뉴에서는 자신이 참여한 프로젝트만 선택할 수 있다.

**프로젝트 관리 흐름:** 프로젝트 대시보드 → 모듈 상세에서 작업 등록 또는 작업 목록의 상태·책임자·마감 필터를 사용해 기존 배정 조정 → 대시보드에서 집계 확인. 프로젝트 관리 권한은 해당 프로젝트 관리자에게만 부여한다.

**관리자 흐름:** 계정·권한에서 사용자를 활성/비활성화하고 전역 역할을 관리한다. 운영 상태 화면에서는 계측 정보를 요약하거나 외부 운영 도구로 연결한다. Actuator 상세 엔드포인트 자체는 애플리케이션 사용자에게 공개하지 않는다.

### 2.4 화면 상호작용 규칙

- 목록 필터는 GET 쿼리 파라미터로 표현하여 URL 공유와 새로고침 후 상태 유지를 지원한다.
- 서버는 허용한 정렬 필드만 적용한다. 기본 정렬은 마감일 오름차순(미지정은 뒤), 수정 시각 내림차순, 작업 ID 내림차순이다. 다른 목록 정렬에도 마지막 비교 기준으로 작업 ID를 사용한다.
- 페이지 크기는 기본 20, 허용 크기 20/50으로 제한한다. 필터 변경 시 첫 페이지로 이동한다.
- 상태 변경은 상세 화면의 명시적 동작으로 수행하고, 변경 성공 후 상세와 목록에 갱신된 값을 보여준다.
- 목록은 초기 버전에서 테이블 형식을 사용한다. 칸반 드래그 앤 드롭은 범위에서 제외한다.
- 파일 다운로드는 권한 확인을 거치는 애플리케이션 경유 방식으로 한다.
- 내 작업과 프로젝트 작업은 기본 목록 보기와 월간 캘린더 보기를 전환할 수 있다. 두 보기는 같은 검색·필터 조건을 적용한다. 목록은 페이지 단위고 캘린더는 페이지와 독립적으로 선택 월의 마감 작업을 표시한다. 날짜 미지정 작업은 캘린더 옆 목록으로 제공한다. 모바일에서는 표를 작업 카드로, 월간 그리드를 날짜별 일정 목록으로 표시한다. 캘린더에서 드래그로 마감일을 변경하는 기능은 초기 범위에서 제외한다.

## 3. 사용자와 권한 모델

### 3.1 권한 단위

- `ADMIN`: 전역 계정 활성/비활성, 전역 역할 관리, 프로젝트 생성, 프로젝트 매니저 지정·회수, 프로젝트 메타데이터 조회, 운영 상태 요약을 담당한다. 일반 가입 신청과 초대는 프로젝트 매니저가 처리한다. 마지막 활성 ADMIN의 강등·비활성화·계정 삭제는 차단한다. ADMIN은 자기 전역 권한을 낮출 수 없다.
- `USER`: 일반 계정. 프로젝트별 접근은 활성 프로젝트 참여 관계가 있어야 가능하다.
- 프로젝트별 `ProjectMembership.projectRole`은 `PARTICIPANT` 또는 `PROJECT_MANAGER`다. 한 프로젝트에 프로젝트 매니저를 여러 명 지정할 수 있고, 활성 프로젝트 매니저가 항상 한 명 이상 있어야 한다. 마지막 활성 매니저를 회수하거나 멤버십 비활성화하려면 먼저 다른 매니저를 지정한다. 기존 참여자에서 매니저로 승격된 경우 `roleBeforeManager`에 `PARTICIPANT`를 기록해 매니저 권한 회수 후 참여 자격을 유지한다. 매니저 지정으로 처음 가입한 계정은 `roleBeforeManager`가 비어 있으며 권한 회수 시 참여도 종료하고, 업무 인계가 남아 있으면 회수를 차단한다. 프로젝트 매니저는 프로젝트 설정·참여자·모듈·모듈 책임자·작업 배정 등을 관리하며 다른 프로젝트나 전역 계정 권한은 관리하지 못한다.
- 모듈 책임자는 프로젝트 안의 특정 모듈을 관리한다. 작업 책임자는 개별 작업의 진행과 완료를 책임지는 한 사람이고, 작업 참여자는 그 작업에 함께 기여하는 여러 사람이다. 작업 책임자는 참여자 목록에 중복 등록하지 않는다. 모듈 책임자는 작업 책임자나 작업 참여자를 겸할 수 있다.

**확정된 ADMIN 프로젝트 데이터 범위:** ADMIN은 모든 프로젝트의 기본 정보와 운영 요약을 조회하고, 전역 계정·권한 관리, 프로젝트 생성과 매니저 지정을 담당한다. 작업·댓글·첨부·상세 이력은 해당 프로젝트의 활성 참여 권한이 있을 때만 이용한다. 초기 버전에는 예외 열람 기능을 두지 않는다. 프로젝트 전체 콘텐츠를 상시 공개하지 않아 프로젝트 매니저의 책임 범위와 협업 기록의 접근 범위를 분명히 한다.

최초 전역 ADMIN은 DB 초기화 후 로컬 초기화 명령으로 한 번 생성한다. 기존 이메일의 계정을 이 명령으로 승격하지 않는다. 이후에는 기존 ADMIN이 활성 일반 계정에 권한을 부여해 전역 ADMIN을 추가할 수 있다. 전역 역할 부여·회수에는 요청자 재인증을 요구하며, 변경자·대상·변경 시각·이전 및 새 역할을 같은 트랜잭션의 감사 기록에 남긴다. 최초 생성과 후속 권한 관리 검증은 [엔드포인트 상세 명세 §10](ENDPOINTS.md#10-admin운영)을 따른다.

### 3.2 권한 행렬

ADMIN 열은 확정된 범위다. 프로젝트 콘텐츠 접근은 해당 프로젝트의 활성 참여 권한을 기준으로 한다.

| 동작 | 비로그인 | 프로젝트 참여자 | 프로젝트 매니저 | ADMIN |
|---|---:|---:|---:|---:|
| 로그인·로그아웃 | 허용 | 허용 | 허용 | 허용 |
| 프로젝트 목록·기본 정보 조회 | 거부 | 참여 프로젝트 | 관리 프로젝트 | 전체 프로젝트 메타데이터 |
| 작업·댓글·파일·상세 이력 조회 | 거부 | 참여 프로젝트 | 관리 프로젝트 | 활성 프로젝트 참여 권한이 있을 때만 |
| 작업 등록·수정·상태 변경 | 거부 | 참여 프로젝트 내 규칙 적용 | 관리 프로젝트 | 활성 프로젝트 역할 범위만 |
| 기존 작업의 모듈 이동·미지정 전환 | 거부 | 거부 | 관리 프로젝트에서 가능 | 활성 프로젝트 매니저 권한이 있을 때만 |
| 모듈 관리·책임자 지정 | 거부 | 거부 | 관리 프로젝트에서 가능 | 활성 프로젝트 매니저 권한이 있을 때만 |
| 작업 책임자·참여자 지정 | 거부 | 본인 지정만 | 관리 프로젝트의 활성 참여자 | 활성 프로젝트 매니저 권한이 있을 때만 |
| 프로젝트 참여 신청 승인·초대 | 거부 | 거부 | 관리 프로젝트에 한해 허용 | 활성 프로젝트 매니저 권한이 있을 때만 |
| 프로젝트 생성·프로젝트 매니저 지정 | 거부 | 거부 | 거부 | 허용 |
| 프로젝트 참여자 비활성화·업무 인계 | 거부 | 거부 | 관리 프로젝트 | 활성 프로젝트 매니저 권한이 있을 때만 |
| 계정·전역 권한 관리 | 거부 | 거부 | 거부 | 허용 |
| 본인 계정 영구 삭제 | 거부 | 재인증·인계 조건 충족 시 허용 | 동일 조건 적용 | 본인만 가능, 마지막 활성 ADMIN은 차단 |
| 타인 댓글·첨부 삭제 | 거부 | 거부 | 관리 프로젝트에서 사유 입력 후 허용 | 활성 프로젝트 매니저 권한이 있을 때만 |
| 운영 상태 | 거부 | 거부 | 거부 | 요약 화면 허용 |

프로젝트 참여자는 본인을 작업 책임자로 설정하거나 작업 참여자로 추가할 수 있다. 프로젝트 매니저는 관리 프로젝트의 모든 모듈에서, 모듈 책임자는 자신이 맡은 모듈에서 다른 프로젝트 참여자를 작업 책임자나 작업 참여자로 지정할 수 있다. 작업 책임자는 작업 내용과 진행 상태를 관리하고, 모듈 책임자는 자신이 맡은 모듈 안의 작업을 관리한다. 작업 배정은 권한 검사 후 즉시 적용되며 별도 승인 절차는 두지 않는다.

기존 작업의 모듈 지정·이동·해제는 해당 프로젝트의 활성 매니저만 할 수 있다. 같은 프로젝트의 보관되지 않은 모듈만 새로 지정할 수 있다. 편집 요청에서 모듈이 실제로 변경되는지 확인한다. 모듈 책임자와 작업 책임자는 각자의 편집 범위에서 현재 모듈을 유지한 채 다른 필드를 수정할 수 있다. 모듈 이동과 작업 버전 갱신, 이전·새 모듈 이력은 한 트랜잭션에서 저장한다.

### 3.3 보안 규칙

- 로그인된 사용자 ID와 프로젝트 멤버십을 서버에서 매 요청마다 검증한다. 화면에서 버튼을 숨기는 것만으로 권한을 구현하지 않는다.
- 다른 프로젝트의 ID를 직접 입력해 조회·변경·파일 다운로드를 시도해도 데이터 존재 여부를 과도하게 노출하지 않는다.
- 로그인 세션에 현재 계정의 세션 버전을 기록하고, 보호된 요청마다 전역 계정 상태와 세션 버전을 다시 확인한다. 전역 비활성화는 상태 변경과 계정 세션 버전 증가를 같은 트랜잭션으로 처리한다. 커밋 후 기존 세션은 접근이 차단되며, 재활성화 뒤에도 이전 버전 세션을 사용할 수 없다.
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

프로젝트·모듈·작업은 삭제 대신 보관(아카이브)을 기본으로 한다. 계정 영구 삭제 기능은 제공하되, 업무 이력의 참조를 보존하기 위해 사용자 행 자체는 물리 삭제하지 않는다. 계정은 비식별 상태로 전환하고 이메일·비밀번호 해시를 제거하며 표시 이름을 `탈퇴한 사용자`로 바꾼다. 로그인한 본인이 계정 설정에서 재인증 후 최종 확인한다. 타인의 계정을 영구 삭제할 권한은 초기 버전에서 제공하지 않는다. 마지막 활성 ADMIN이거나 인계가 남아 있으면 삭제를 차단하고 필요한 조치와 관련 프로젝트를 안내한다. 최종 저장 직전에 계정과 프로젝트 역할 조건을 다시 확인한다.

계정 삭제 시에는 로그인 세션, 해당 사용자의 대기 참여 신청, 해당 이메일을 대상으로 한 미사용 초대 링크를 무효화한다. 사용자의 모든 프로젝트 멤버십을 비활성화하고 작업 참여자 연결을 제거한다. 미완료 작업 책임자는 각 프로젝트 매니저가 활성 참여자에게 재배정하거나 미지정으로 두며, 모듈 책임자도 다른 활성 참여자에게 넘기거나 비운다. 삭제 대상이 마지막 활성 프로젝트 매니저인 프로젝트는 후임 매니저를 지정할 때까지 계정 삭제를 완료하지 않는다. 프로젝트 생성자·과거 작업 책임자·댓글 작성자·첨부 업로더·이력 행위자 참조는 비식별 계정 행을 통해 보존한다. 완료 작업과 댓글·첨부 파일은 계정 삭제만으로 제거하지 않는다.

### 4.2 상태 전이

| 현재 | 허용되는 다음 상태 |
|---|---|
| 할 일 | 진행 중 |
| 진행 중 | 검토 중, 할 일 |
| 검토 중 | 완료, 진행 중 |
| 완료 | 진행 중 |

같은 상태로의 변경은 저장하지 않고 이력도 추가하지 않는다. 완료 후 재개는 진행 중으로만 가능하다. 전이 결과와 상태 이력은 하나의 트랜잭션으로 저장한다.

### 4.3 변경 이력

다음 변경을 이력 대상으로 한다: 제목·설명, 종류, 상태, 우선순위, 모듈, 작업 책임자, 작업 참여자, 시작일·마감일, 프로젝트 레이블, 아카이브. 이력에는 대상 작업, 변경자, 시각(UTC 저장, 사용자 로컬 표시), 필드, 이전 값, 새 값, 요청 추적 ID를 기록한다. 댓글 본문과 파일 내용은 변경 이력에 복제하지 않는다.

### 4.4 댓글·파일·알림

- 작업 상세 댓글은 기본 진입 시 최신 댓글이 있는 마지막 페이지를 연다. 기본 페이지 크기는 5개이며 5·10·20개를 선택할 수 있다. 페이지 경계는 생성 시각과 ID 오름차순으로 정하고, 페이지 안에서는 오래된 댓글부터 표시한다. 삭제된 댓글은 조회와 건수에서 제외한다.
- 활성 프로젝트 참여자는 본인 댓글을 수정하고 본인 댓글·첨부를 삭제할 수 있다. 프로젝트 매니저는 관리 프로젝트의 타인 댓글·첨부를 사유를 입력해 삭제할 수 있다. ADMIN에게도 동일한 프로젝트 역할 기준을 적용한다. 댓글은 숨김 처리하고 첨부는 다운로드를 차단한 뒤 저장소에서 삭제한다. 모든 삭제에 감사 기록을 남긴다. 본인 삭제에는 시스템 사유 코드를 기록한다.
- 첨부 파일은 기본 최대 10MB, 허용 목록은 PDF, PNG, JPEG, TXT, CSV로 시작한다. 실행 파일과 HTML/SVG는 차단한다.
- 원래 파일명은 화면 표시용으로만 저장하고 서버 저장명은 무작위 식별자로 만든다. 파일은 프로젝트 권한 확인 뒤 내려준다.
- 초기에는 앱 내부 알림을 제공한다. 마감일의 `Asia/Seoul` 23:59를 기준으로 기본 24시간 전 또는 작업별 설정 시각에 알린다. 알림 대상은 활성 계정이면서 해당 프로젝트의 활성 멤버십을 가진 작업 책임자와 작업 참여자다. 작업별 알림을 끄거나, 마감일이 없거나, 작업이 완료·보관되면 발송 대상에서 제외한다. 마감일이 바뀌면 예전 날짜의 미발송 건을 무효화하고 새 날짜로 다시 계산한다. 발송은 기준 시각이 지났더라도 마감 시각 전이면 가능하며, 수신자·작업·마감일 조합당 한 번만 기록한다. 작업 배정과 댓글도 앱 내 알림 이벤트를 만든다. 추후 카카오 알림톡 등 외부 채널을 추가할 수 있도록 알림 이벤트와 전달 채널을 분리한다. 외부 채널 연동은 초기 범위 밖이며, 추후 채널별 수신 동의·전화번호 검증·발송 실패/재시도·템플릿 승인 정책을 별도 설계한다.

### 4.5 보관과 전역 검색

- 초기 버전에 프로젝트·모듈·작업 보관과 전역 작업 검색을 포함한다. 보관된 항목과 이력은 보존한다. 초기 화면에서 보관 해제는 제공하지 않는다.
- 프로젝트 매니저는 프로젝트를 완료하거나 다시 열 수 있다. 완료 상태는 프로젝트 목록과 대시보드에서 조회할 수 있고, 개별 작업 상태는 보존한다. 완료 동안 모듈·작업 추가와 편집·상태 변경·배정을 차단한다. 기존 업무 조회와 댓글·첨부 협업은 제공하고, 완료 프로젝트의 작업은 내 미완료 작업과 마감 알림에서 제외한다. 다시 열면 일반 업무 권한이 적용된다. 완료와 보관은 프로젝트 잠금 안에서 검사한다.
- 모듈 상세와 목록은 미보관 작업이 한 건 이상 있고 모두 완료됐을 때 ‘작업 완료’를 표시한다. 표시는 작업 집계와 함께 갱신한다.
- 프로젝트·모듈 보관은 해당 프로젝트 매니저가 담당한다. 작업 보관은 프로젝트 매니저와 해당 작업의 모듈 책임자에게 허용한다. 보관 변경은 프로젝트 잠금 안에서 권한·상태·선행 조건을 재확인하고, 작업 보관은 작업 버전과 변경 이력도 함께 갱신한다.
- 프로젝트를 보관하면 하위 모듈·작업 상태를 일괄 변경하지 않고 프로젝트 업무를 읽기 전용으로 전환한다. 신규 참여 신청·초대와 진행 중인 신청 승인·초대 수락을 차단한다. 관리자 후임 지정·회수, 참여자 해제, 계정 상태 변경과 이에 필요한 업무 인계에는 기존 보호 규칙을 적용한다. 기존 작업·이력은 보존한다.
- 모듈은 보관되지 않은 작업이 남아 있으면 해당 작업을 다른 모듈로 이동하거나 작업 자체를 보관한 뒤 보관한다. 새 작업 또는 모듈 이동의 대상으로 보관된 모듈을 지정할 수 없다. 보관된 작업에서는 편집·상태 변경·배정과 새 댓글·첨부를 차단한다. 활성 프로젝트 안의 보관된 작업에서 댓글·첨부를 삭제할 때는 기존 권한과 감사 규칙을 적용한다. 프로젝트가 보관된 상태에서는 댓글·첨부 삭제도 읽기 전용 정책을 적용한다. 기존 데이터 조회 권한은 유지한다.
- 기본 프로젝트·모듈·작업 목록, 대시보드 집계, 캘린더, 마감 알림과 전역 검색에는 보관된 업무를 포함하지 않는다. 서버는 프로젝트·모듈·작업의 보관 상태를 함께 적용한다. 기존 조회 권한이 있는 사용자는 보관 목록이나 상세 링크로 과거 기록을 볼 수 있다.
- 상단 전역 검색은 활성 계정의 활성 프로젝트 멤버십 범위에서 작업 제목을 검색한다. 결과에 제목·프로젝트 이름과 코드·모듈·상태를 표시하고 작업 상세로 연결한다. 댓글·첨부·이력 본문 검색은 초기 범위에서 보류한다. 전역 ADMIN의 결과에도 같은 멤버십 조건을 적용한다.

### 4.6 대시보드 계산 기준

- 대시보드 조회 권한은 해당 프로젝트 멤버십을 기준으로 한다.
- 지연 작업: 마감일이 오늘보다 이전이고 상태가 완료가 아닌 작업.
- 마감 임박: 마감일이 오늘부터 7일 이내이고 완료가 아닌 작업. 오늘 마감은 포함한다.
- 상태별 건수는 보관되지 않은 작업만 포함한다.
- 최근 변경은 변경 시각 내림차순 최대 10건으로 한다.
- 통계는 화면 조회 시점의 현재 데이터 기준이며 초기에는 별도 집계 테이블을 두지 않는다.

## 5. 데이터 모델 설계 초안

### 5.1 모델링 범위와 역할 분리

초기 버전은 하나의 팀만 운영하므로 별도의 `Team` 엔터티는 두지 않는다. 사용자 전역 권한과 프로젝트별 권한은 범위가 다르므로 하나의 역할 필드에 합치지 않는다.

- 프로젝트 이름은 중복을 허용한다. 사용자에게 표시하는 프로젝트 코드는 프로젝트 ID에서 `DF-`와 최소 세 자리 숫자로 계산한다. 예를 들어 ID 42는 `DF-042`다. 이름이 바뀌어도 코드는 유지되며 접근 권한은 프로젝트 역할로 검증한다.
- `User.globalRole`: 일반 계정 `USER` 또는 서비스 최고 관리자 `ADMIN`.
- `ProjectMembership.projectRole`: 프로젝트 참여자 `PARTICIPANT` 또는 프로젝트 매니저 `PROJECT_MANAGER`. 한 프로젝트에 매니저를 여러 명 둘 수 있으며, 프로젝트 매니저 역할도 이 연결에서 관리한다.
- 모듈 책임자는 모듈당 0~1명이며, 지정 대상은 같은 프로젝트의 활성 프로젝트 참여자여야 한다.
- 작업 책임자는 작업당 0~1명이고, 작업 참여자는 0명 이상이다. 작업 책임자는 작업 참여자 목록에 중복 등록하지 않는다.

### 5.2 후보 엔터티

| 엔터티 | 주요 속성(초안) | 책임과 관계 |
|---|---|---|
| `User` | id, email, passwordHash, displayName, globalRole, accountStatus, sessionVersion, deletedAt, deletedBy, createdAt, updatedAt | 로그인 계정과 전역 역할. 삭제 시 개인 식별 정보를 지우고 ID만 이력 참조용으로 보존 |
| `GlobalRoleHistory` | id, actorId, targetUserId, previousRole, newRole, action, createdAt | 전역 역할 변경 감사 기록. 초기화는 행위자와 이전 역할이 NULL이며 이후 변경은 두 값을 기록 |
| `Project` | id, name, description, status, joinPolicy, startDate, dueDate, createdBy, createdAt, updatedAt, archivedAt | 프로젝트 경계. `joinPolicy`는 `INVITE_ONLY` 또는 `APPLICATION_AND_INVITE` |
| `ProjectMembership` | id, projectId, userId, projectRole, roleBeforeManager, status, joinedAt, endedAt | 현재 프로젝트 참여 관계. `id`는 단일 대리 기본키, `(projectId,userId)`는 중복 참여 방지 유니크 제약. 프로젝트 역할은 PARTICIPANT/PROJECT_MANAGER. 기존 참여자 승격 시 `roleBeforeManager`에 `PARTICIPANT`를 기록해 매니저 회수 시 복귀·종료를 구분. 제거 시 비활성화 |
| `ProjectJoinRequest` | id, projectId, userId, status, requestedAt, reviewedBy, reviewedAt, closedReason | 프로젝트 참여 신청 시도와 검토 이력. 거절 후 재신청은 새 행으로 보존 |
| `ProjectMembershipHistory` | id, membershipId, actorId, action, oldRole, newRole, details, createdAt | 멤버십 승인·초대 수락·역할 변경·비활성화·재활성화 감사 기록. 지속 보존되는 멤버십을 참조하며 추가 전용 |
| `ProjectInvitation` | id, projectId, invitedEmail, tokenHash, invitedBy, expiresAt, acceptedBy, acceptedAt, revokedAt | 프로젝트 매니저가 발급하는 초대. 토큰 원문은 저장하지 않음 |
| `Module` | id, projectId, name, normalizedName, description, leadUserId, createdAt, updatedAt, archivedAt | 프로젝트 소속 업무 영역. 이름은 프로젝트 내에서 대소문자를 구분하지 않고 유일 |
| `Task` | id, projectId, moduleId, title, description, type, status, priority, taskOwnerId, createdBy, startDate, dueDate, archivedAt, createdAt, updatedAt, creationRequestKey, version | 프로젝트 소속 작업, 모듈은 선택. 책임자는 0~1명. `version`은 동시 수정 감지용 |
| `TaskParticipant` | id, taskId, userId, addedBy, joinedAt | 작업 참여자 연결. `id` 기본키와 `(taskId,userId)` 유니크. 작업 책임자와 중복 불가 |
| `Label` | id, projectId, name, color | 프로젝트 안에서 관리하는 레이블 |
| `TaskLabel` | id, taskId, labelId | 작업과 레이블의 다대다 연결. `id` 기본키와 `(taskId,labelId)` 유니크 |
| `Comment` | id, taskId, authorId, body, createdAt, updatedAt, deletedAt, deletedBy, deletionReason | 작업 댓글. 삭제 댓글은 화면에서 숨기고 감사 정보 보존 |
| `Attachment` | id, taskId, uploaderId, originalName, storageKey, mediaType, sizeBytes, checksum, createdAt, deletedAt, deletedBy, deletionReason, storageDeletedAt, storageDeleteFailureCount, storageDeleteNextAttemptAt | 파일 메타데이터와 저장소 삭제 재시도 상태. 삭제된 파일은 내려받을 수 없으며 감사 정보 보존 |
| `AttachmentUploadIntent` | id, storageKey, createdAt, cleanupAfter | 업로드가 정상 첨부로 확정되기 전 파일 키와 정리 가능 시각을 보존 |
| `ContentModerationHistory` | id, actorId, commentId, attachmentId, reason, traceId, createdAt | 댓글·첨부 삭제 감사 기록. 추가 전용 |
| `TaskHistory` | id, taskId, actorId, fieldName, oldValue, newValue, traceId, createdAt | 작업 변경을 추가 전용으로 기록. 일반 프로젝트 매니저도 삭제할 수 없음 |
| `Notification` | id, recipientId, taskId, type, message, readAt, createdAt, reminderDueDate | 앱 내 수신함 항목. 작업이 없는 시스템 알림 허용 여부는 후속 결정 |
| `TaskReminderPreference` | id, taskId, userId, enabled, leadTimeMinutes, createdAt, updatedAt | 사용자별 작업 마감 알림 설정. `id` 기본키와 `(taskId,userId)` 유니크 |

### 5.3 관계와 카디널리티

#### 논리 ERD

```mermaid
erDiagram
    USER {
        identifier id PK
        string email UK
        string globalRole
        string accountStatus
        integer sessionVersion
        datetime deletedAt
        identifier deletedBy FK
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
        identifier id PK
        identifier projectId FK
        identifier userId FK
        string projectRole
        string roleBeforeManager
        string status
        datetime joinedAt
        datetime endedAt
    }
    PROJECT_MEMBERSHIP_HISTORY {
        identifier id PK
        identifier membershipId FK
        identifier actorId FK
        string action
        string oldRole
        string newRole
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
        identifier creationRequestKey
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
        identifier id PK
        identifier taskId FK
        identifier userId FK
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
        identifier id PK
        identifier taskId FK
        identifier labelId FK
    }
    COMMENT {
        identifier id PK
        identifier taskId FK
        identifier authorId FK
        identifier deletedBy FK
        string body
        datetime deletedAt
    }
    ATTACHMENT {
        identifier id PK
        identifier taskId FK
        identifier uploaderId FK
        identifier deletedBy FK
        string storageKey
        string mediaType
        integer sizeBytes
        datetime deletedAt
    }
    CONTENT_MODERATION_HISTORY {
        identifier id PK
        identifier actorId FK
        identifier commentId FK
        identifier attachmentId FK
        string reason
        string traceId
        datetime createdAt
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
        identifier id PK
        identifier taskId FK
        identifier userId FK
        boolean enabled
        integer leadTimeMinutes
    }

    GLOBAL_ROLE_HISTORY {
        identifier id PK
        identifier actorId FK
        identifier targetUserId FK
        string previousRole
        string newRole
        string action
        datetime createdAt
    }
    ATTACHMENT_UPLOAD_INTENT {
        identifier id PK
        string storageKey UK
        datetime createdAt
        datetime cleanupAfter
    }

    USER o|--o{ GLOBAL_ROLE_HISTORY : changes
    USER ||--o{ GLOBAL_ROLE_HISTORY : subject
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
    USER o|--o{ COMMENT : moderates
    TASK ||--o{ ATTACHMENT : has
    USER ||--o{ ATTACHMENT : uploads
    USER o|--o{ ATTACHMENT : moderates
    USER ||--o{ CONTENT_MODERATION_HISTORY : acts
    COMMENT o|--o{ CONTENT_MODERATION_HISTORY : records
    ATTACHMENT o|--o{ CONTENT_MODERATION_HISTORY : records
    TASK ||--o{ TASK_HISTORY : records
    USER ||--o{ TASK_HISTORY : changes
    USER ||--o{ NOTIFICATION : receives
    TASK o|--o{ NOTIFICATION : concerns
    TASK ||--o{ TASK_REMINDER_PREFERENCE : configures
    USER ||--o{ TASK_REMINDER_PREFERENCE : sets
```

- 프로젝트 매니저도 `ProjectMembership`의 한 역할이므로 한 프로젝트에 여러 명 지정할 수 있다. 프로젝트마다 활성 매니저가 한 명 이상 있어야 한다.
- 한 프로젝트의 `joinPolicy`는 생성 시 초대만 허용(`INVITE_ONLY`)하거나 참여 신청과 초대를 모두 허용(`APPLICATION_AND_INVITE`)하는 방식 중 선택한다. 이후 프로젝트 매니저가 변경할 수 있고, 신청을 닫아도 이미 접수된 대기 신청은 유지해 처리한다.
- 참여 신청은 승인 전 멤버십을 만들지 않는다. 승인 전 신청 상태는 `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`로 관리한다. 신청자는 자신의 대기 신청을 취소할 수 있다. 취소는 승인과 같은 잠금 순서로 상태를 다시 확인한다. 거절·취소 이력을 보존하고 재신청하면 새 신청 행을 만든다. 동일 사용자·프로젝트의 `PENDING` 신청은 하나만 허용한다.
- 프로젝트에서 신청과 초대가 모두 허용되더라도 동일 사용자의 프로젝트 멤버십은 한 번만 만든다. 초대 수락으로 멤버십이 먼저 생성되면 대기 신청은 `CANCELLED` 처리하고, 신청 승인으로 멤버십이 먼저 생성되면 미사용 초대는 폐기한다.
- 초대 수락은 토큰 해시, 초대 이메일, 만료·취소·사용 여부를 검증한 뒤 멤버십을 만든다. 초대 토큰은 한 번만 사용할 수 있다. 초대 복귀 문맥을 서버 세션에 저장하며 접근 로그와 오류 응답은 경로 템플릿을 사용해 토큰 원문을 노출하지 않는다.
- 모듈과 작업은 각각 프로젝트를 참조한다. 작업의 모듈이 지정되면 그 모듈은 반드시 같은 프로젝트 소속이어야 한다.
- 책임자·참여자·모듈 책임자는 지정 시점에 해당 프로젝트의 활성 참여 관계를 가져야 한다. 작업 책임자와 작업 참여자 관계는 서로 겹치지 않는다. 기존 참여자를 작업 책임자로 바꾸면 작업 참여자 연결을 함께 제거한다.
- 프로젝트 참여자 비활성화는 `ProjectMembership.status=INACTIVE`와 `endedAt`으로 기록하며 실제 데이터는 삭제하지 않는다. 매니저는 비활성화 전에 해당 사용자가 책임자인 미완료 작업을 확인하고, 활성 참여자 한 명에게 일괄 재배정하거나 책임자를 미지정으로 두는 방법을 선택한다. 완료 작업의 담당 정보는 보존한다. 비활성 사용자는 `TaskParticipant`에서 제거하고, 각 작업 변경은 `TaskHistory`에 남긴다. 해당 사용자가 모듈 책임자라면 비활성화 전에 다른 활성 참여자를 지정하거나 모듈 책임자를 미지정으로 변경한다. 작업·모듈 인계와 멤버십 상태 변경은 `ProjectMembershipHistory`에 기록한다. 사용자는 재승인 전까지 접근하거나 신규 배정 대상이 될 수 없다.

### 5.4 PostgreSQL 관계형 스키마

#### 공통 매핑 원칙

- 엔터티 식별자는 `BIGINT GENERATED BY DEFAULT AS IDENTITY`로 생성하고 Java에서는 `Long`을 사용한다. 외부에 노출하는 식별자는 API 설계 시 별도 공개 ID 도입 여부를 검토한다.
- 시각은 PostgreSQL `TIMESTAMPTZ`로 저장하고 애플리케이션과 DB 세션을 UTC로 운용한다. 날짜만 의미하는 일정은 `DATE`로 저장한다.
- enum은 ordinal이 아닌 `VARCHAR` 코드로 저장하고 허용값은 `CHECK` 제약으로 제한한다. JPA는 `EnumType.STRING`을 사용한다.
- 문자열은 이메일 254자, 이름 100자, 제목 200자, 상태 코드 30자 등 길이를 명시한다. 설명·댓글·이력 상세처럼 길이가 정해지지 않은 본문은 `TEXT`를 사용한다.
- 기본 외래 키 삭제 동작은 `RESTRICT`로 두어 업무 기록의 연쇄 삭제를 막는다. 물리 삭제 대신 비활성화·보관·소프트 삭제를 사용한다. 순수 연결 테이블만 부모 삭제가 허용되는 경우 `ON DELETE CASCADE`를 검토한다.

#### 테이블과 컬럼

아래에서 `PK`, `FK`, `UQ`, `NN`은 각각 기본키, 외래키, 유니크, NOT NULL을 뜻한다. `id`는 공통 원칙에 따라 IDENTITY로 생성한다.

| 테이블 | 컬럼 설계 | 주요 제약 |
|---|---|---|
| `users` | `id BIGINT PK`; `email VARCHAR(254)`; `password_hash VARCHAR(255)`; `display_name VARCHAR(80) NN`; `global_role VARCHAR(16) NN`; `account_status VARCHAR(16) NN DEFAULT 'ACTIVE'`; `session_version BIGINT NN DEFAULT 0`; `deleted_at TIMESTAMPTZ`; `deleted_by BIGINT FK`; `created_at`, `updated_at TIMESTAMPTZ NN` | `global_role IN ('USER','ADMIN')`; `account_status IN ('ACTIVE','INACTIVE','DELETED')`; ACTIVE/INACTIVE는 이메일·비밀번호 해시 필수 및 `deleted_at IS NULL`; DELETED는 둘 다 NULL·`deleted_at` 필수·화면 이름은 `탈퇴한 사용자`; NULL이 아닌 정규화 이메일 유니크 |
| `global_role_histories` | `id`; `actor_id BIGINT FK`; `target_user_id BIGINT FK NN`; `previous_role VARCHAR(16)`; `new_role VARCHAR(16) NN`; `action VARCHAR(16) NN`; `created_at TIMESTAMPTZ NN` | 계정 참조는 보존, 이력은 추가 전용. `BOOTSTRAP`은 행위자·기존 역할 없이 ADMIN 생성, `GRANT`는 USER→ADMIN, `REVOKE`는 ADMIN→USER. 후속 변경은 행위자와 기존 역할 필수 |
| `projects` | `id`; `name VARCHAR(100) NN`; `description TEXT`; `status VARCHAR(16) NN`; `join_policy VARCHAR(32) NN`; `start_date DATE`; `due_date DATE`; `created_by BIGINT FK NN`; `created_at`, `updated_at TIMESTAMPTZ NN`; `archived_at TIMESTAMPTZ` | `status IN ('ACTIVE','COMPLETED')`, 보관 여부는 `archived_at`으로 분리 관리; `join_policy IN ('INVITE_ONLY','APPLICATION_AND_INVITE')`; 시작일≤마감일 |
| `project_memberships` | `id`; `project_id BIGINT FK NN`; `user_id BIGINT FK NN`; `project_role VARCHAR(24) NN`; `role_before_manager VARCHAR(24)`; `status VARCHAR(16) NN`; `joined_at TIMESTAMPTZ NN`; `ended_at TIMESTAMPTZ` | `UNIQUE(project_id,user_id)`; 역할 `PARTICIPANT/PROJECT_MANAGER`; `role_before_manager`는 NULL 또는 활성 `PROJECT_MANAGER`의 `PARTICIPANT`만 허용; 상태 `ACTIVE/INACTIVE`; 활성은 `ended_at IS NULL`, 비활성은 값 존재 |
| `project_join_requests` | `id`; `project_id`, `user_id BIGINT FK NN`; `status VARCHAR(16) NN`; `requested_at TIMESTAMPTZ NN`; `reviewed_by BIGINT FK`; `reviewed_at TIMESTAMPTZ`; `closed_reason TEXT` | 상태 `PENDING/APPROVED/REJECTED/CANCELLED`; 대기 중에는 검토자·검토 시각이 NULL, 승인·거절에는 둘 다 필수. 자동 취소는 검토자 NULL과 종료 시각을 허용; 프로젝트·사용자별 대기 행 부분 유니크 |
| `project_membership_histories` | `id`; `membership_id BIGINT FK NN`; `actor_id BIGINT FK`; `action VARCHAR(32) NN`; `old_role`, `new_role VARCHAR(24)`; `details JSONB`; `created_at TIMESTAMPTZ NN` | 액션 코드 `MANAGER_ASSIGNED/MANAGER_REVOKED/JOIN_APPROVED/INVITATION_ACCEPTED/DEACTIVATED/REACTIVATED`; `old_role/new_role`은 NULL 또는 `PARTICIPANT/PROJECT_MANAGER`; 추가 전용. `MANAGER_ASSIGNED/MANAGER_REVOKED`는 `actor_id` 필수, 그 외 시스템 처리 이벤트는 NULL 허용 |
| `project_invitations` | `id`; `project_id`, `invited_by BIGINT FK NN`; `invited_email VARCHAR(254) NN`; `token_hash VARCHAR(255) NN`; `expires_at TIMESTAMPTZ NN`; `accepted_by BIGINT FK`; `accepted_at`, `revoked_at TIMESTAMPTZ`; `created_at TIMESTAMPTZ NN` | 토큰 해시 유니크; 수락/취소 상태가 동시에 성립하지 않도록 검증 |
| `modules` | `id`; `project_id BIGINT FK NN`; `name VARCHAR(100) NN`; `normalized_name VARCHAR(100) NN`; `description TEXT`; `lead_user_id BIGINT FK`; `created_at`, `updated_at TIMESTAMPTZ NN`; `archived_at TIMESTAMPTZ` | `UNIQUE(project_id,normalized_name)`; 프로젝트 내 ID 복합 참조용 `UNIQUE(id,project_id)` |
| `tasks` | `id`; `project_id BIGINT FK NN`; `module_id BIGINT`; `title VARCHAR(200) NN`; `description TEXT`; `type VARCHAR(24) NN`; `status VARCHAR(24) NN`; `priority VARCHAR(16) NN`; `task_owner_id BIGINT FK`; `created_by BIGINT FK NN`; `start_date`, `due_date DATE`; `archived_at TIMESTAMPTZ`; `created_at`, `updated_at TIMESTAMPTZ NN`; `creation_request_key UUID NN`; `version BIGINT NN DEFAULT 0` | `UNIQUE(project_id,created_by,creation_request_key)`; 모듈이 지정되면 `(module_id,project_id)` → `modules(id,project_id)` 복합 FK; 종류 `FEATURE/BUG/IMPROVEMENT/OPERATIONS`; 상태 `TODO/IN_PROGRESS/IN_REVIEW/DONE`; 우선순위 `LOW/NORMAL/HIGH/URGENT`; 시작일≤마감일 |
| `task_participants` | `id BIGINT PK`; `task_id`, `user_id BIGINT FK NN`; `added_by BIGINT FK NN`; `joined_at TIMESTAMPTZ NN` | `UNIQUE(task_id,user_id)`; 작업 책임자와 동일한 사용자 금지는 서비스 트랜잭션에서 보장 |
| `labels` | `id`; `project_id BIGINT FK NN`; `name VARCHAR(50) NN`; `color VARCHAR(7) NN` | 프로젝트별 정규화 이름 유니크; 색상은 `#RRGGBB` 형식 |
| `task_labels` | `id BIGINT PK`; `task_id`, `label_id BIGINT FK NN` | `UNIQUE(task_id,label_id)`; 프로젝트 불일치는 서비스 검증 |
| `comments` | `id`; `task_id`, `author_id BIGINT FK NN`; `body TEXT NN`; `created_at`, `updated_at TIMESTAMPTZ NN`; `deleted_at TIMESTAMPTZ`; `deleted_by BIGINT FK`; `deletion_reason TEXT` | 빈 본문 금지는 요청 검증; 삭제는 소프트 삭제. 삭제 시각·행위자·사유를 함께 기록 |
| `attachments` | `id`; `task_id`, `uploader_id BIGINT FK NN`; `original_name VARCHAR(255) NN`; `storage_key VARCHAR(512) NN`; `media_type VARCHAR(150) NN`; `size_bytes BIGINT NN`; `checksum VARCHAR(128)`; `created_at TIMESTAMPTZ NN`; `deleted_at TIMESTAMPTZ`; `deleted_by BIGINT FK`; `deletion_reason TEXT`; `storage_deleted_at TIMESTAMPTZ`; `storage_delete_failure_count INTEGER NN DEFAULT 0`; `storage_delete_next_attempt_at TIMESTAMPTZ` | 실패 횟수는 0 이상. 삭제 대기 건에는 다음 시도 시각이 있고 저장소 삭제 완료 시 NULL로 정리. `size_bytes > 0`; 저장소 키 유니크; 실제 파일은 DB에 저장하지 않음; 삭제 표시된 파일은 다운로드 차단, 바이너리 삭제 완료 시각 기록 |
| `attachment_upload_intents` | `id`; `storage_key VARCHAR(512) NN`; `created_at TIMESTAMPTZ NN`; `cleanup_after TIMESTAMPTZ NN` | 저장소 키 유일. 정상 첨부 확정 시 삭제. 미확정 건은 삭제 성공 또는 파일 미존재 확인 후 정리 |
| `content_moderation_histories` | `id`; `actor_id BIGINT FK NN`; `comment_id BIGINT FK`; `attachment_id BIGINT FK`; `reason TEXT NN`; `trace_id VARCHAR(64)`; `created_at TIMESTAMPTZ NN` | 댓글 또는 첨부 중 정확히 하나만 지정; 추가 전용 삭제 감사 기록 |
| `task_histories` | `id`; `task_id BIGINT FK NN`; `actor_id BIGINT FK`; `field_name VARCHAR(40) NN`; `old_value`, `new_value TEXT`; `trace_id VARCHAR(64)`; `created_at TIMESTAMPTZ NN` | 추가 전용; 생성자 NULL은 시스템 이벤트 허용 |
| `notifications` | `id`; `recipient_id BIGINT FK NN`; `task_id BIGINT FK`; `type VARCHAR(32) NN`; `message TEXT NN`; `read_at TIMESTAMPTZ`; `created_at TIMESTAMPTZ NN`; `reminder_due_date DATE` | 마감 알림에 기준 마감일·작업 참조 필수, 그 외 기준 마감일은 NULL. 앱 내 알림으로 한정. 외부 채널 전달 상태는 후속 `NotificationDelivery` 설계에서 분리 |
| `task_reminder_preferences` | `id BIGINT PK`; `task_id`, `user_id BIGINT FK NN`; `enabled BOOLEAN NN`; `lead_time_minutes INTEGER`; `created_at`, `updated_at TIMESTAMPTZ NN` | `UNIQUE(task_id,user_id)`; enabled일 때 `lead_time_minutes > 0`; 행이 없으면 24시간 기본값 |

#### 인덱스와 JPA 매핑

- **확정한 원칙:** 자주 쓰는 검색·정렬·조인 경로에 초기 인덱스를 두고, 실제 쿼리와 `EXPLAIN ANALYZE` 결과에 따라 조정한다. 유니크 제약 자체가 인덱스를 생성하므로 같은 컬럼 순서의 중복 인덱스는 추가하지 않는다.
- 초기 후보는 `project_memberships(user_id,status,project_id)`, `project_join_requests(project_id,requested_at DESC)`, `project_invitations(project_id,expires_at)`, `modules(project_id,archived_at)`, `tasks(project_id,status,due_date,id)`, `tasks(project_id,task_owner_id,status)`, `tasks(module_id,status,due_date)`, `tasks(updated_at DESC,id)`, `task_participants(user_id,task_id)`, `task_labels(label_id,task_id)`, `task_reminder_preferences(user_id,task_id)`, `comments(task_id,created_at,id)`, `attachments(task_id,created_at)`, `task_histories(task_id,created_at,id)`, `content_moderation_histories(created_at,actor_id)`, `notifications(recipient_id,read_at,created_at DESC)`다. 이는 초기 후보이지 조회 분석 전의 최종 목록은 아니다.
- 첨부 파일 삭제 재시도 조회에 부분 인덱스 `attachments(storage_delete_next_attempt_at, id) WHERE deleted_at IS NOT NULL AND storage_deleted_at IS NULL`를 둔다.
- 대기 신청은 `CREATE UNIQUE INDEX ... ON project_join_requests(project_id,user_id) WHERE status='PENDING'` 형태의 부분 유니크 인덱스로 제한한다. 모듈명·레이블명은 저장 전 trim 및 소문자 정규화한 컬럼에 유니크 제약을 둔다.
- 엔터티는 기본적으로 단방향 `@ManyToOne(fetch = LAZY)`를 사용한다. 반대 방향 컬렉션은 실제 탐색 필요가 명확할 때만 추가하고 기본값인 EAGER 로딩은 피한다. 목록 조회는 용도별 DTO projection을 우선한다.
- `ProjectMembership`, `TaskParticipant`, `TaskLabel`, `TaskReminderPreference`는 모두 단일 `Long id` 기본키와 업무상 중복을 막는 유니크 제약을 둔다. 연결 엔터티도 복합키 대신 단일 키를 사용해 JPA 매핑·테스트·향후 참조를 단순화한다. 세 연결 엔터티의 pair 유니크 제약은 DB에서 유지한다.
- `Task`는 `@Version`으로 낙관적 잠금을 적용한다. 책임자와 참여자 연결을 바꾸는 요청도 같은 작업 aggregate의 동시 수정으로 취급해 부모 `Task`의 버전을 함께 확인·증가시킨다. 레이블 연결만 바꾸는 요청도 같은 버전 규칙을 따른다. 댓글·이력·알림·멤버십 이력은 목록 진입 시 자동 로딩하지 않고 별도 조회한다.
- `@Version` 불일치로 저장이 거부되면 요청한 변경 전체를 롤백한다. 화면은 최신 저장값과 사용자가 제출한 입력값을 함께 보여 주고, 최신값을 확인해 다시 편집·저장하게 한다. 자동 덮어쓰기나 자동 병합은 하지 않으며 상태 전이는 최신 상태를 기준으로 다시 검증한다.
- 활성 프로젝트 참여자 여부, 작업 책임자와 참여자의 중복, 모듈 책임자와 작업 배정 대상의 프로젝트 일치 등 상태를 가로지르는 규칙은 FK/CHECK만으로 보장할 수 없으므로 서비스 계층에서 트랜잭션 안에 검증한다. 프로젝트와 모듈의 소속 일치는 복합 FK로 DB에서도 방어한다.

#### JPA 연관관계 설계

| 엔터티 | JPA 연관관계와 매핑 방식 |
|---|---|
| `User` | `deletedBy → User`(nullable) 자기 참조 단방향 `@ManyToOne`; 보유한 프로젝트·작업 컬렉션은 선언하지 않음 |
| `GlobalRoleHistory` | `actor → User`(최초 생성 시 NULL), `targetUser → User` 단방향 `ManyToOne LAZY`. 추가 전용 |
| `Project` | `createdBy → User` 단방향 `@ManyToOne` |
| `ProjectMembership` | `project → Project`, `user → User` 단방향 `@ManyToOne`; 기본키는 `Long id`, 프로젝트·사용자 조합은 DB 유니크 제약 |
| `ProjectMembershipHistory` | `membership → ProjectMembership`, `actor → User`(nullable) 단방향 `@ManyToOne`; 이력 컬렉션을 멤버십에 자동 로딩하지 않음 |
| `ProjectJoinRequest` | `project → Project`, `user → User`, `reviewedBy → User`(nullable) 단방향 `@ManyToOne` |
| `ProjectInvitation` | `project → Project`, `invitedBy → User`, `acceptedBy → User`(nullable) 단방향 `@ManyToOne` |
| `Module` | `project → Project`, `leadUser → User`(nullable) 단방향 `@ManyToOne` |
| `Task` | `project → Project`, `module → Module`(nullable), `taskOwner → User`(nullable), `createdBy → User` 단방향 `@ManyToOne`; `@Version`으로 동시 수정 감지 |
| `TaskParticipant` | `Long id`와 `task → Task`, `user → User`, `addedBy → User` 단방향 `@ManyToOne`; `(task,user)` 유니크 |
| `Label` | `project → Project` 단방향 `@ManyToOne` |
| `TaskLabel` | `Long id`와 `task → Task`, `label → Label` 단방향 `@ManyToOne`; `(task,label)` 유니크인 명시적 연결 엔터티 |
| `Comment` | `task → Task`, `author → User`, `deletedBy → User`(nullable) 단방향 `@ManyToOne` |
| `Attachment` | `task → Task`, `uploader → User`, `deletedBy → User`(nullable) 단방향 `@ManyToOne` |
| `TaskHistory` | `task → Task`, `actor → User`(nullable) 단방향 `@ManyToOne`; 생성 후 수정·삭제 금지 |
| `ContentModerationHistory` | `actor → User`, `comment → Comment` 또는 `attachment → Attachment` 중 하나만 연결. 서비스 생성 시 정확히 하나인지 검증하고 DB CHECK로도 보장 |
| `Notification` | `recipient → User`, `task → Task`(nullable) 단방향 `@ManyToOne` |
| `TaskReminderPreference` | `Long id`와 `task → Task`, `user → User` 단방향 `@ManyToOne`; `(task,user)` 유니크 |

- 모든 다대일 연관은 기본 `fetch = LAZY`로 둔다. 기본적으로 역방향 `@OneToMany` 컬렉션을 선언하지 않는다. 예를 들어 `Project.tasks`를 두면 `project.getTasks()`로 편리하게 탐색할 수 있지만 컬렉션 로딩 시점과 크기를 호출자가 통제하기 어려워지고, 직렬화 순환 참조·N+1 조회·예상치 못한 대량 로딩 위험이 생긴다. 필요한 프로젝트→작업 목록은 전용 Repository 쿼리로 조회한다.
- 목록 조회는 용도별 DTO projection을 기본으로 한다. 작업 목록은 프로젝트·모듈·작업 책임자 같은 단일 연관 데이터를 projection하고, 댓글·첨부·참여자 컬렉션은 목록 쿼리에 조인하지 않는다. 작업 상세는 핵심 정보와 컬렉션별 조회를 분리하고, 대시보드 통계는 엔터티 대신 DB 집계 projection으로 가져온다. `@EntityGraph`/fetch join은 컬렉션이 없는 단건·비페이지 조회에 한정한다.
- 연결 엔터티는 단일 `Long id`와 pair 유니크 제약을 사용하므로 JPA 복합키 `equals()`/`hashCode()`나 `@MapsId` 매핑을 두지 않는다. `TaskLabel`은 중복 연결을 DB가 차단하고 프로젝트 일치 규칙은 서비스가 검사하는 명시적 엔터티로 둔다.
- 연관된 데이터를 자동 삭제하는 `CascadeType.REMOVE`와 `orphanRemoval=true`는 기본적으로 사용하지 않는다. `TaskParticipant` 제거는 멤버 비활성화·계정 삭제 흐름에서 서비스가 명시적으로 처리하고, 같은 트랜잭션에서 `TaskHistory`를 기록한다. `TaskLabel` 연결 변경도 서비스가 명시적으로 반영한다. 작업·프로젝트는 물리 삭제가 아닌 보관이 기본이고, 이력은 추가 전용이므로 이 프로젝트에서는 연쇄 삭제의 이점보다 이력 유실 위험이 크다. 소유 엔터티와 수명이 완전히 일치하는 값 객체가 추가되면 그 관계에 한해 생성 cascade를 별도 검토한다.
- 계정 삭제 처리는 하나의 긴 무차별 연쇄 삭제가 아니라, 선행 검증(본인 재인증·마지막 활성 ADMIN/프로젝트 매니저 여부·업무 인계) 후 트랜잭션 안에서 계정 상태 전환, 멤버십 비활성화, 참여 관계 및 개인 알림/설정 정리를 처리한다. 저장소 파일은 업무 기록으로 유지하고, 계정 삭제와 함께 지우지 않는다.
- 댓글·첨부 조정은 권한 확인, 대상의 `deletedAt/deletedBy/deletionReason` 설정, `ContentModerationHistory` 추가, 대상 작성자/업로더의 앱 내 알림 생성을 같은 DB 트랜잭션으로 처리한다. 삭제 알림에는 대상 유형과 사유를 표시하고, 작업 링크와 제목은 조회 시점에 프로젝트 접근 권한을 확인한 뒤 표시한다. 본인이 직접 삭제했거나 알림 수신 계정이 DELETED면 알림을 만들지 않는다. 첨부 바이너리 삭제는 DB 커밋 후 실행하고 `storage_deleted_at IS NULL`인 삭제 건을 멱등 처리하는 정리 작업이 재시도해 파일과 DB 상태를 맞춘다.
- 엔티티 필드는 화면에 직접 노출하지 않고 화면/폼 DTO로 변환한다. 컬렉션 fetch join과 페이지네이션을 함께 사용하지 않는다.

#### 스키마 변경 관리 — 확정

- PostgreSQL 스키마는 Flyway의 버전별 SQL(`src/main/resources/db/migration/V{n}__*.sql`)로 기능 구현 단위에 맞춰 점진적으로 관리한다. 테이블·제약·인덱스의 후속 변경은 새 버전 파일로 추가하고 이미 적용한 파일은 그대로 유지한다.
- Flyway로 마이그레이션을 적용한 뒤 Hibernate의 `spring.jpa.hibernate.ddl-auto=validate`로 JPA 매핑과 스키마의 일치 여부를 확인한다. 부분 유니크 인덱스 등 업무 제약은 마이그레이션 SQL에 정의하고 기능 검증에서 확인한다.

#### JSONB와 시각 매핑 — 확정

- `ProjectMembershipHistory.details`는 PostgreSQL `JSONB`와 Java `JsonNode`로 매핑한다. 업무 인계 건수처럼 이력 유형에 따라 달라지는 부가 정보는 JSON에 담고, 이력 유형·행위자·기존 역할·새 역할·기록 시각은 일반 컬럼을 사용한다.
- `createdAt`과 `updatedAt`은 공통 `Clock`을 사용하는 Spring Data JPA Auditing으로 채운다. 기록 시각은 Java `Instant`와 PostgreSQL `TIMESTAMPTZ`로 저장한다. 마감일과 시작일은 `LocalDate`와 `DATE`로 매핑한다. 마감 알림은 마감일의 `Asia/Seoul` 23:59를 기준으로 계산한다.

#### 화면별 조회와 작업 버전 — 확정

- 작업 등록 폼은 제출 키를 발급한다. 작업의 프로젝트·작성자·제출 키 조합을 유일하게 유지해 같은 제출의 재시도에서 기존 작업을 반환한다. 등록과 생성 이력 저장은 같은 트랜잭션에서 처리한다.

- 작업 목록은 작업 단위로 페이지를 나누고 화면에 필요한 필드만 DTO로 조회한다. 참여자 수가 필요하면 현재 페이지의 작업 ID를 모아 한 번에 집계한다. 작업 상세의 댓글·첨부·이력은 각각 조회한다. 대시보드에는 DB에서 집계한 값을 전달한다.
- 목록과 캘린더는 검색·필터·프로젝트 접근 조건을 공유한다. 캘린더는 목록 페이지와 독립적으로 선택 월의 마감일 범위를 적용한다. 마감일 미지정 작업은 같은 검색·권한 조건으로 별도 조회한다.
- 편집 시 화면이 제출한 버전을 현재 `Task` 버전과 비교하고, 저장 시 `@Version`으로 동시 변경을 확인한다. 참여자·레이블 연결만 변경될 때도 같은 트랜잭션에서 작업 버전을 증가시킨다. 충돌 시 요청의 변경과 이력을 함께 롤백하고 최신값과 제출값을 표시한다. 사용자 확인 후 최신 버전을 기준으로 다시 편집할 수 있다.

#### 전역 역할 감사 기록과 업로드 실패 처리

- 전역 역할 이력의 계정별 최신순 조회에는 `global_role_histories(target_user_id, created_at DESC, id DESC)` 인덱스를 사용한다. 최초 생성 이력에는 `action = 'BOOTSTRAP'` 부분 유니크 제약을 적용한다.

- 전역 ADMIN 최초 생성 및 이후 부여·회수는 변경과 같은 DB 트랜잭션에서 `GlobalRoleHistory`에 기록한다. 최초 생성 행에는 `BOOTSTRAP`을 남긴다. 실패·거부·동일 역할 요청은 역할 변경 이력을 추가하지 않는다. 감사 기록은 전역 ADMIN만 조회할 수 있고, 계정 상세에서 대상 계정의 변경자·이전 및 새 역할·변경 시각을 역순으로 본다. 계정이 탈퇴하면 보존한 사용자 ID를 통해 “탈퇴한 사용자”로 표시한다. 이력은 추가 전용이며 이메일·자격 증명을 복제하지 않는다.
- 업로드는 입력·권한을 검증한 뒤 새 저장소 키를 `AttachmentUploadIntent`에 먼저 기록한다. 파일 쓰기는 DB 트랜잭션 밖에서 수행한다. 쓰기가 끝나면 최종 DB 트랜잭션에서 프로젝트 행을 잠가 프로젝트·작업 상태와 권한을 재확인하고 첨부 메타데이터를 저장하면서 업로드 예약을 제거한다. 다운로드는 커밋된 정상 첨부의 저장소 키만 사용한다.
- 파일 쓰기나 메타데이터 확정에 실패하면 정상 첨부 행을 만들지 않는다. 예약과 파일을 정리하고, 저장소 장애나 앱 종료로 즉시 정리하지 못하면 예약을 남긴다. 커밋 여부가 불명확하면 결론이 확인될 때까지 파일을 지우지 않는다.
- 로컬 단일 앱에서 기존 1분 주기의 정리 작업이 정리 가능 시각을 지난 예약을 별도 한도 20건으로 조회한다. 저장소 쓰기부터 DB 확정·실패 처리까지 업로드와 정리 작업은 같은 파일 키의 실행 잠금을 공유한다. 정리 작업은 처리 중인 키를 건너뛰고, 예약이 남아 있으며 정상 첨부가 해당 키를 참조하지 않는지 확인한 뒤 파일을 삭제한다. 성공 또는 파일 미존재 확인 후 예약을 없애고, 실패하면 예약을 유지하며 로그와 지표에 남긴다. 정리 조회에 `(cleanup_after, id)` 인덱스를 둔다.

#### 첨부 파일 삭제 재시도 — 확정

- 첨부 삭제를 저장하는 트랜잭션에서 다음 시도 시각을 현재 시각으로 설정한다. 커밋부터 다운로드를 차단하고 저장소 파일은 커밋 이후 삭제한다.
- 정리 작업은 1분마다 다음 시도 시각이 지난 미완료 건을 시각·ID 순서로 최대 20건 조회한다. 실패 횟수에 따라 다음 시도를 1분, 5분, 15분, 1시간 뒤로 미루고 이후에는 1시간 간격을 유지한다. 반복 실패는 운영 로그와 지표에 남긴다.
- 삭제에 성공했거나 파일이 이미 없으면 `storageDeletedAt`을 기록하고 다음 시도 시각을 비운다. 저장소에서 삭제한 뒤 DB에 완료 시각을 기록하기 전에 종료되어도 다음 실행에서 완료 처리할 수 있다.

#### 서비스 트랜잭션 경계 — 확정

| 사용자 동작 | 같은 DB 트랜잭션에서 처리 |
|---|---|
| 관리자 프로젝트 생성 | 요청자(ADMIN)·초기 매니저 계정 행을 ID 오름차순으로 일괄 잠금, 활성 권한·상태 확인, 프로젝트·초기 매니저 멤버십·멤버십 이력 저장 |
| 작업 편집·상태 변경 | 권한·버전 확인, 작업·참여자·레이블 변경, 작업 이력 저장 |
| 댓글·첨부 삭제 | 권한 확인, 삭제 상태와 감사 기록 저장, 수신 대상에게 앱 내 알림 저장. 첨부는 다음 파일 삭제 시각도 기록 |
| 프로젝트 참여자 비활성화 | 미완료 작업·모듈 인계, 참여자 연결 제거, 멤버십 비활성화, 관련 이력 저장 |
| 본인 계정 영구 삭제 | 본인 재인증 확인, 인계·마지막 활성 관리자 조건 재검증, 계정 정보 제거, 남은 멤버십과 참여 관계 종료, 대기 신청·초대 및 개인 설정 정리 |

- 같은 트랜잭션에 속한 변경 중 하나가 실패하면 모두 롤백한다. 저장소 파일 삭제는 DB 커밋 후 처리한다. 삭제된 계정의 보호 기능 접근은 계정 상태로 차단하고 기존 세션도 무효화한다.
- 마지막 활성 ADMIN이나 프로젝트 매니저를 줄일 수 있는 강등·회수·비활성화·삭제는 같은 관리 범위에서 순차 처리한다. 같은 범위의 변경 경로는 공통 잠금 기준을 사용하고, 잠금을 얻은 뒤 남은 활성 관리자 수와 변경 조건을 다시 확인해 반영한다.

#### 전역 계정 비활성화와 업무 인계

- 전역 비활성화는 되돌릴 수 있는 계정 정지다. 미완료 작업과 모듈의 책임은 각 프로젝트 매니저가 먼저 활성 참여자에게 인계하거나 미지정으로 바꾼다. 인계가 남아 있거나 마지막 활성 ADMIN 또는 프로젝트 매니저를 잃게 되면 계정 상태 변경을 거부한다. 계정 관리 화면에는 조치가 필요한 프로젝트 코드와 사유를 표시한다. 작업 제목·본문 등 업무 정보는 프로젝트 권한을 확인한 화면에서 제공한다.
- 전역 비활성화 상태에서는 기존 멤버십·역할과 작업 참여 연결을 보존한다. 프로젝트 접근·새 배정·알림 자격에는 전역 계정과 프로젝트 멤버십이 모두 ACTIVE여야 한다. 재활성화 후 새로 로그인하면 활성 멤버십과 보존된 역할·참여 연결을 다시 적용한다. 이미 인계한 작업·모듈 책임과 별도로 종료한 프로젝트 멤버십은 복원하지 않는다.
- 프로젝트 단위 비활성화에서는 해당 멤버십을 종료하고 작업 참여 연결을 정리한다. 완료 작업의 과거 책임자는 보존한다. 완료 작업을 다시 진행 중으로 바꾸기 전에 기존 책임자가 비활성 상태라면 권한 있는 사용자가 활성 참여자로 재배정하거나 미지정으로 바꾼다.

#### 인계 중 동시 배정

- 같은 프로젝트의 작업 등록·모듈 이동·작업 재개, 작업 책임자·참여자·모듈 책임자 변경과 본인 지정, 업무 인계·멤버십 비활성화는 같은 프로젝트 행 잠금으로 순차 처리한다. 프로젝트·모듈·작업 보관과 보관 상태에 영향을 받는 업무 변경도 같은 잠금 뒤에 상태를 확인한다. 잠금을 얻은 뒤 현재 계정·멤버십 상태와 인계 대상 및 대체 담당자를 다시 확인한다. 화면에 제시한 인계 대상이 달라졌으면 409와 최신 범위를 제공한다. 비활성화가 먼저 끝났다면 후속 새 배정을 거부한다.
- 전역 계정 비활성화·재활성화·삭제와 멤버십 생성·재활성화는 대상 계정 행을 공통으로 잠근다. 관리자 프로젝트 생성처럼 여러 계정을 함께 잠그는 경로는 데드락을 피하기 위해 요청자(ADMIN)와 대상 계정 행을 ID 오름차순으로 한 번에 잠근다. 계정 상태 변경은 대상 계정 잠금 뒤 관련 프로젝트 행을 ID 오름차순으로 잠그고 활성 관리자 수와 인계 상태를 재확인한다. 전역 관리자 수를 바꾸는 요청은 전역 관리자 보호 잠금을 먼저 획득한다. 계정 행과 프로젝트 행을 함께 잠그는 경로는 계정 행을 먼저 잠근다. 관련 업무 변경과 이력은 이 잠금 범위에서 저장한다.

### 5.5 추가 무결성·운영 규칙

- 외래 키와 필수 여부는 데이터베이스 제약으로 보장한다. 이메일은 정규화한 값에 유일 제약을 둔다.
- 프로젝트 멤버십과 작업 참여자·레이블·알림 설정 연결은 단일 대리 기본키와 업무 키 조합 유니크 제약을 함께 사용한다.
- 모듈 이름은 앞뒤 공백 제거와 대소문자 정규화 후 프로젝트별 유일 제약을 둔다.
- 프로젝트 내 레이블 이름도 중복되지 않도록 하는 방안을 제안한다.
- 동일 프로젝트·사용자의 대기 신청을 한 건으로 제한하되, 거절·취소 이력을 보존할 수 있도록 부분 유일 인덱스를 검토한다.
- 프로젝트와 모듈, 프로젝트와 작업의 관계가 다른 프로젝트를 가리키지 않도록 서비스 검증을 기본으로 하고 가능한 관계는 복합 외래 키로 보강한다.
- 실제 조회 패턴과 실행 계획에 따라 상세 절의 초기 인덱스 후보를 조정한다.
- 작업별 알림 설정이 없으면 기본값 24시간 전을 적용한다. 발송 중복을 막기 위해 마감 알림에 기준 마감일을 보존하고 `(recipient_id, task_id, reminder_due_date)`를 마감 알림에 한해 유일하게 유지한다. 발송 직전에 최신 마감일·상태·수신 자격을 확인한다. 읽음 처리와 별개로 중복 판정에 필요한 기록을 보존한다.
- `ProjectMembershipHistory`와 `TaskHistory`는 변경 이력 보존용이며 일반 프로젝트 매니저가 삭제할 수 없다.
- `TaskHistory`, `ProjectMembershipHistory`, `ContentModerationHistory`는 생성 후 수정·삭제하지 않는다. 프로젝트 매니저의 참여자 제거 권한은 멤버십 접근 중단을 뜻하며 과거 기록 삭제 권한을 포함하지 않는다.
- 프로젝트 매니저는 자신이 관리하는 프로젝트의 댓글·첨부를 삭제할 수 있다. 삭제는 댓글 소프트 삭제, 첨부 다운로드 차단 및 저장소 파일 삭제로 처리하고 삭제자·시각·사유를 감사 기록으로 남긴다. 작성자/업로더에게는 삭제 내용 자체를 다시 노출하지 않고 사유를 포함한 앱 내 알림을 보낸다. 본인이 직접 삭제한 경우 알림은 보내지 않는다. ADMIN의 일반 콘텐츠 열람·삭제 권한은 주지 않는다. 신고 기반 ADMIN 중재와 SNS 알림은 초기 범위에서 보류한다.
- 계정 삭제는 물리 삭제가 아닌 비식별화다. 계정 상태를 `DELETED`로 전환하고 이메일·비밀번호 해시를 제거하며 사용자 ID와 프로젝트 업무 참조는 보존한다. 삭제된 계정은 재활성화할 수 없고 같은 이메일로 새 가입하면 새 사용자 ID를 발급한다. 매니저 승계와 미완료 작업·모듈 책임자 인계를 완료하기 전에는 삭제를 확정하지 않는다.
- `oldValue/newValue`는 일반 변경 이력에서 문자열로 저장하고, 멤버십 이력의 구조화된 부가 정보는 JSONB로 저장한다.

### 5.6 확정된 정책 반영

- ADMIN은 모든 프로젝트의 기본 정보·운영 요약과 전역 관리 기능을 이용한다. 프로젝트 업무 콘텐츠는 해당 프로젝트의 활성 참여 권한이 있어야 조회할 수 있다.
- 프로젝트 매니저는 생성 후에도 참여 방식을 초대 전용과 신청·초대 허용 사이에서 변경할 수 있다. 신청을 닫기 전에 접수된 대기 신청은 이력을 보존하고 계속 검토할 수 있다.
- 프로젝트 참여자를 비활성화할 때 관리자는 미완료 작업의 책임자를 활성 참여자 한 명에게 일괄 재배정하거나 미지정으로 두는 방법을 선택한다. 완료된 작업의 담당 정보와 과거 작업·댓글·첨부 메타데이터·이력은 보존한다.
- 참여 신청 거절 후 재신청, 한 프로젝트의 복수 매니저, 작업 책임자와 참여자의 중복 금지, 프로젝트 내 모듈 이름 유일 규칙을 적용한다.

개념 데이터 모델, 논리 ERD, PostgreSQL 스키마와 JPA 매핑을 확정했다. [엔드포인트 상세 명세](ENDPOINTS.md)의 화면별 요청·예외 응답·권한 규칙을 [화면 검증 기준](SCREEN-SPEC.md#53-변경-화면의-검증-연결)과 대조했다. [개발 하네스](DEVELOPMENT-HARNESS.md)도 확정했으며 다음 단계는 화면 퍼블리싱이다.
## 6. 요구사항 검증 기준

| ID | 요구사항 | 검증 가능한 완료 조건 |
|---|---|---|
| AUTH-01 | 로그인 | 유효 자격 증명은 세션을 만들고, 잘못된 자격 증명은 일반화된 오류를 보여주며 비밀 정보를 노출하지 않는다. |
| AUTH-02 | 접근 제어 | 비로그인은 보호 화면에서 로그인으로 유도되고, 로그인 후 원래 경로를 복원한다. |
| AUTH-03 | 역할 | 일반 계정(USER)이 관리자 URL을 직접 요청해도 403 또는 안전한 접근 거부가 발생하고 데이터가 변경되지 않는다. ADMIN도 활성 프로젝트 역할이 없으면 작업·댓글·첨부·상세 이력을 조회할 수 없고, 프로젝트 기본 정보와 운영 요약만 볼 수 있다. |
| AUTH-04 | 프로젝트 가입 승인 | 초대 전용 프로젝트는 공개 신청을 받지 않고, 신청·초대 허용 프로젝트는 두 경로를 제공한다. 참여 방식 변경 후에도 기존 대기 신청을 승인·거절할 수 있다. 공개 신청 대상이 없어도 계정을 만들 수 있고, 유효한 초대는 로그인 후 이메일 일치를 확인해 수락한다. 거절 후 재신청이 가능하고, 승인 전에는 프로젝트 데이터에 접근할 수 없으며, 초대 만료·재사용은 거부된다. |
| AUTH-05 | 계정 영구 삭제 | 삭제 완료 시 이메일·비밀번호·세션이 제거되고 동일 이메일 재가입은 새 사용자 ID를 받는다. 재인증한 본인만 삭제할 수 있다. 마지막 활성 ADMIN·프로젝트 매니저 또는 업무 인계가 남은 계정의 삭제는 변경 없이 거부한다. 과거 기록은 비식별 계정으로 남고 FK 참조는 유지된다. |
| AUTH-06 | 전역 계정 비활성화·재활성화 | 인계 미완료나 마지막 활성 관리자 조건은 상태 변경 없이 거부한다. 비활성화 후 기존 세션은 차단된다. 재활성화 후에는 새 로그인과 활성 멤버십이 필요하며 이미 인계한 책임은 되돌아오지 않는다. |
| AUTH-07 | 전역 역할 감사 | 최초 ADMIN 생성과 역할 부여·회수가 같은 트랜잭션에 한 건씩 기록되고, 실패한 변경은 남지 않는다. 전역 ADMIN만 계정별 이력을 조회한다. |
| PROJ-01 | 프로젝트 범위 | 비활성 멤버십 사용자가 프로젝트·작업·첨부 ID를 직접 요청해도 조회/변경이 차단되고, 기존 작업·댓글·첨부 메타데이터·이력은 보존된다. |
| PROJ-02 | 참여자 비활성화 | 인계·멤버십 비활성화·이력이 함께 저장된다. 배정이 먼저 반영되면 갱신된 인계 범위를 확인하고, 비활성화가 먼저 반영되면 새 배정을 거부한다. 완료 작업 기록은 유지된다. |
| TASK-01 | 작업 입력 | 제목 길이, 필수값, 날짜 순서 위반은 저장되지 않고 필드 오류가 표시된다. 같은 등록 제출 키로 재요청해도 작업과 생성 이력은 한 건이다. |
| TASK-02 | 검색 | 키워드와 상태·종류·우선순위·작업 책임자·모듈 조건을 조합하면 모든 조건을 만족하는 작업만 반환된다. |
| TASK-03 | 페이지네이션 | 페이지 이동 후 필터와 정렬이 유지되고, 동일 데이터에서 마지막 정렬 기준인 작업 ID까지 적용하여 결과가 중복·누락 없이 페이지 단위로 분할된다. |
| TASK-05 | 동시 수정 | 다른 사용자가 먼저 저장한 작업은 오래된 버전으로 덮어쓸 수 없다. 저장은 롤백되고 최신 값과 제출 값을 확인한 뒤 다시 저장할 수 있다. |
| MOD-01 | 모듈 관리 | 프로젝트 매니저가 중복되지 않는 프로젝트 내 모듈을 생성하고 활성 프로젝트 참여자 한 명을 모듈 책임자로 지정할 수 있다. 다른 프로젝트 사용자는 지정할 수 없다. 모듈 책임자는 자신이 맡은 모듈의 작업만 관리한다. |
| TASK-04 | 책임자·참여자 | 새 책임자·참여자는 활성 계정과 활성 프로젝트 멤버십을 가져야 한다. 책임자 0~1명과 참여자 여럿을 둘 수 있고 책임자가 참여자로 중복되지 않는다. 일반 참여자는 본인만 지정할 수 있으며 프로젝트 매니저와 모듈 책임자는 권한 범위 안에서 지정할 수 있다. |
| TASK-06 | 작업 모듈 이동 | 프로젝트 매니저만 같은 프로젝트의 보관되지 않은 모듈로 옮기거나 미지정으로 전환할 수 있다. 모듈 책임자·작업 책임자의 직접 이동 요청은 거부하고 성공한 이동은 작업 버전과 이전·새 모듈 이력을 갱신한다. |
| TASK-07 | 전역 작업 검색 | 제목 검색 결과와 페이지 총건수가 활성 멤버십이 있는 프로젝트의 미보관 업무만 반영한다. 전역 ADMIN도 멤버십 범위 밖 결과를 볼 수 없다. |
| FLOW-01 | 상태 전이 | 표에 없는 전이는 거부하고 현재 값과 이력을 유지한다. 같은 상태 제출은 버전이 일치하면 변경 없이 성공한다. 허용 전이는 작업과 이력을 함께 저장한다. |
| HIST-01 | 변경 이력 | 변경 필드마다 행위자, UTC 시각, 이전/새 값, traceId를 확인할 수 있다. |
| FILE-01 | 파일 정책 | 허용 유형·크기 파일은 권한자에게만 내려받기 가능하고, 차단 형식·초과 크기는 저장되지 않는다. |
| FILE-02 | 업로드 실패 복구 | 저장소 쓰기 실패·DB 실패·중간 종료에서도 정상 첨부만 내려받을 수 있다. 정리 작업은 정상 첨부의 파일을 유지하며 미완료 예약의 파일만 정리한다. |
| MOD-02 | 댓글·첨부 조정 | 활성 프로젝트 참여자의 본인 삭제와 관리 프로젝트 매니저의 타인 삭제만 허용한다. 삭제자·시각·사유를 감사 기록에 남기고, 타인 삭제 시 탈퇴하지 않은 당사자에게만 알린다. 권한이 사라진 수신자에게는 작업 제목과 링크가 표시되지 않는다. 삭제된 첨부는 내려받을 수 없고 저장소 파일도 제거된다. 프로젝트 참여 권한이 없는 ADMIN은 콘텐츠를 보거나 삭제할 수 없다. |
| MOD-03 | 보관 | 관리 범위 밖의 보관을 거부한다. 모듈에 보관되지 않은 작업이 있으면 409다. 보관 업무는 기본 조회와 알림에서 제외되며 변경 요청을 막고 권한 있는 과거 조회를 유지한다. |
| DASH-01 | 집계 | 테스트 데이터의 상태별·지연·임박 건수와 대시보드 결과가 정의된 날짜 규칙으로 일치한다. |
| NOTIFY-01 | 마감 알림 | 한국 시간 기준 마감 24시간 전이 기본이며 작업별 변경·끄기가 적용된다. 날짜 변경 시 이전 날짜 알림이 발송되지 않고, 완료·보관 작업이나 마감이 지난 작업은 발송되지 않는다. 같은 수신자·작업·마감일에는 동시 실행과 재시도에도 한 건만 생성된다. |
| NOTIFY-02 | 알림 채널 확장 | 알림 이벤트 생성과 채널 전송이 분리되어 앱 내 알림 전달이 외부 채널 장애로 실패하지 않는다. |
| TRACE-01 | 요청 추적 | 한 요청의 컨트롤러·서비스 로그가 같은 traceId를 사용하고 요청 종료 후 ThreadLocal이 제거된다. |
| TRACE-02 | 예외 추적 | 예외 경로에도 종료 로그와 예외가 남고 다음 요청에 이전 traceId가 섞이지 않는다. |
| OBS-01 | 메트릭 | `/actuator/prometheus`에 HTTP 및 JVM 메트릭이 노출되고 Prometheus target이 UP이다. |
| OBS-02 | 엔드포인트 보안 | 운영 엔드포인트는 허용된 네트워크/인증 범위에서만 조회된다. |

모든 기능 요구사항은 정상 흐름뿐 아니라 입력 오류, 권한 거부, 대상 없음, 동시 수정, 외부 저장 실패 등 관련 실패 경로도 완료 기준에 포함한다.

## 7. 애플리케이션 구조 설계

### 구성 요소와 의존 관계

실선은 호출·조회·저장에 필요한 의존 관계를, 점선은 요청 추적과 계측이 적용되는 범위를 나타낸다. 각 업무 기능의 서비스와 저장소는 단일 Spring Boot 애플리케이션에 포함된다.

```mermaid
flowchart LR
    Browser["브라우저"] --> Web

    subgraph App["DevFlow · 단일 Spring Boot 애플리케이션"]
        Web["Spring MVC · Thymeleaf"]
        Account["계정 · 인증"]
        Project["프로젝트 · 멤버십 · 모듈"]
        Task["작업 · 댓글 · 첨부 · 이력"]
        Dashboard["대시보드 조회"]
        Admin["ADMIN 관리"]
        Notice["앱 내 알림"]
        Data["JPA 저장소 · 조회 쿼리"]
        Storage["첨부 파일 저장 인터페이스"]
        Ops["요청 추적 · Actuator · Micrometer"]

        Web --> Account & Project & Task & Dashboard & Admin & Notice
        Admin --> Account & Project
        Task -->|프로젝트 권한 확인| Project
        Dashboard -->|프로젝트 권한 확인| Project
        Task -->|배정·댓글·관리 삭제 알림| Notice
        Account & Project & Task & Dashboard & Notice --> Data
        Task --> Storage
        Ops -.-> Web
        Ops -.-> Task
    end

    Data --> PostgreSQL["PostgreSQL"]
    Storage --> Files["파일 저장소"]
```

- ADMIN 화면에서 요청한 프로젝트 생성과 초기 매니저 지정은 프로젝트 서비스가 처리한다. 서비스에서 전역 ADMIN 권한을 확인한다.
- 작업 서비스는 프로젝트의 참여 권한을 확인하고 작업 변경과 이력을 같은 DB 트랜잭션에 저장한다. 관리 삭제 시 앱 내 알림 저장도 해당 DB 트랜잭션에 포함한다.
- 첨부 메타데이터는 PostgreSQL에 저장한다. 첨부 파일 본문은 저장 인터페이스를 통해 파일 저장소에 보관한다.

### 7.1 계층과 책임

- **Web/UI (Controller, Thymeleaf):** 라우팅, 폼 바인딩, Bean Validation, 화면 모델, PRG(Post/Redirect/Get). 업무 규칙을 직접 구현하지 않는다.
- **Application (Service):** 유스케이스 경계, 트랜잭션, 권한 확인, 도메인 호출, 변경 이력 생성.
- **Domain:** User, Project, Task 및 상태 전이/필드 정책. 프레임워크 의존 최소화.
- **Persistence (Spring Data JPA):** 저장소 인터페이스 구현, 조회 쿼리와 페이징.
- **Infrastructure:** 파일 저장, 요청 추적, 시계, 보안 설정, 외부 관측 연동.

기능 중심 패키지(예: `auth`, `project`, `task`, `comment`, `notification`, `admin`, `observability`) 안에서 web/application/domain/infrastructure 책임을 나눈다. 초기에는 모듈형 모놀리스 한 개로 배포한다.

### 7.2 요청 처리 흐름

브라우저 → 요청 추적 필터 → Spring Security 필터(인증·CSRF) → DispatcherServlet → Controller → Application Service → Repository → PostgreSQL 순서로 요청을 처리한다. 컨트롤러는 결과에 따라 Thymeleaf 화면 또는 리다이렉트를 반환한다. 추적 필터는 인증·CSRF 거부에도 같은 추적 ID로 결과를 기록하고, 종료 시 `finally`에서 `ThreadLocal`을 제거한다. AOP는 서비스 호출의 진입·종료·실행 시간을 기록한다.

#### 작업 편집

```mermaid
sequenceDiagram
    actor User as 사용자
    participant Trace as 요청 추적 필터
    participant Security as Spring Security
    participant Web as 작업 컨트롤러
    participant Service as 작업 서비스
    participant DB as PostgreSQL

    User->>Trace: 작업 ID, 편집 버전, 입력값 제출
    Trace->>Trace: 추적 ID를 ThreadLocal에 설정
    Trace->>Security: 요청 전달
    alt 인증 또는 CSRF 검사 실패
        Security-->>User: 로그인 이동 또는 403 안내
    else 보안 검사 통과
        Security->>Web: 편집 요청 전달
        Web->>Service: 편집 대상 소속, 조회·편집 권한 확인
        Service->>DB: 작업과 프로젝트 멤버십 조회
        Note over Web,Service: 편집 권한이 있으면 필수값, 형식, 날짜 검증
        alt 대상 없음, 소속 불일치 또는 조회 범위 밖
            Web-->>User: 공통 404
        else 조회 가능하나 편집 권한 없음
            Web-->>User: 403
        else 편집 가능한 대상의 입력 오류
            Web-->>User: 422와 제출값·필드 오류 표시
        else 입력 검증 통과
            Web->>Service: 작업 편집 요청
            Service->>DB: 작업과 프로젝트 멤버십 조회
            alt 편집 권한 없음 또는 대상에 접근할 수 없음
                Service-->>Web: 접근 거부
                Web-->>User: 권한 또는 대상 없음 안내
            else 편집 가능
                Service->>Service: 제출 버전과 배정 규칙 확인
                alt 버전 일치 및 저장 성공
                    Service->>DB: 작업·연결 변경과 이력 저장 후 커밋
                    Service-->>Web: 저장 완료
                    Web-->>User: 작업 상세로 리다이렉트
                else 제출 버전 불일치 또는 저장 중 충돌
                    Service->>DB: 편집 트랜잭션 롤백
                    Service-->>Web: 동시 수정 충돌
                    Web->>Service: 편집 트랜잭션 종료 후 최신값 조회
                    Service->>DB: 접근 권한과 최신 저장값 재조회
                    alt 접근 가능
                        Service-->>Web: 최신 저장값
                        Web-->>User: 최신값과 제출값 표시
                    else 접근 권한 상실
                        Service-->>Web: 접근 거부
                        Web-->>User: 접근 거부 안내
                    end
                else 예상하지 못한 저장 실패
                    Service->>DB: 편집 트랜잭션 롤백
                    Service-->>Web: 저장 실패
                    Web-->>User: 공통 500 화면과 추적 ID
                end
            end
        end
    end
    Note over Trace: 종료 시 결과 기록 및 finally에서 ThreadLocal 제거
```

프로젝트 역할과 배정 범위를 서비스에서 확인한다. 참여자나 레이블만 변경해도 작업 버전을 갱신한다. 저장 중 버전 충돌은 `@Version`으로 감지하며 작업·연결·이력 변경을 함께 롤백한다.

#### 프로젝트 참여 승인

```mermaid
sequenceDiagram
    actor Manager as 프로젝트 매니저
    participant Web as 참여자 관리 컨트롤러
    participant Service as 프로젝트 참여 서비스
    participant DB as PostgreSQL

    Note over Manager,Web: 요청 추적, 인증, CSRF 검사 후 컨트롤러 도달
    Manager->>Web: 프로젝트 ID와 신청 ID로 승인 요청
    Web->>Service: 승인 요청 전달
    Service->>DB: 트랜잭션 시작 및 신청자 계정 행 → 프로젝트 행 잠금
    Service->>DB: 프로젝트 업무 조회 권한과 매니저 역할 확인
    alt 프로젝트 업무 조회 범위 밖
        Service->>DB: 변경 없이 트랜잭션 종료
        Service-->>Web: 404
        Web-->>Manager: 대상 없음 안내
    else 업무 조회 가능하나 활성 매니저 권한 없음
        Service->>DB: 변경 없이 트랜잭션 종료
        Service-->>Web: 접근 거부
        Web-->>Manager: 접근 거부 안내
    else 매니저 권한 있음
        Service->>DB: 신청의 프로젝트 소속, 상태, 신청자 계정 조회
        alt 신청 없음 또는 프로젝트 소속 불일치
            Service->>DB: 변경 없이 트랜잭션 종료
            Service-->>Web: 404
            Web-->>Manager: 대상 없음 안내
        else 신청 처리 완료, 기존 활성 멤버십 또는 신청자 비활성·탈퇴
            Service->>DB: 변경 없이 트랜잭션 종료
            Service-->>Web: 승인할 수 없는 상태
            Web-->>Manager: 409와 처리 불가 안내
        else 승인 가능한 대기 신청
            alt 첫 참여
                Service->>DB: 참여자 멤버십 생성
            else 비활성 멤버십으로 재참여
                Service->>DB: 기존 멤버십을 일반 참여자로 재활성화
            end
            Service->>DB: 신청 승인, 대상 미사용 초대 취소, 승인 이력 저장
            alt 저장 성공
                Service->>DB: 커밋
                Service-->>Web: 승인 완료
                Web-->>Manager: 303으로 참여자 관리 화면 이동
            else 저장 실패
                Service->>DB: 롤백
                Service-->>Web: 승인 실패
                Web-->>Manager: 공통 500 화면과 추적 ID
            end
        end
    end
```

초대 전용으로 바뀐 뒤에도 기존 대기 신청은 승인할 수 있다. 신청 승인과 초대 수락은 대상 계정 행, 프로젝트 행 순으로 잠근 뒤 계정 및 신청·초대 상태를 다시 확인한다. 신청 승인이 먼저 커밋되면 미사용 초대를 취소하고, 초대 수락이 먼저 커밋되면 대기 신청을 취소한다. `UNIQUE(project_id, user_id)`로 멤버십 중복을 막는다.

#### 첨부 파일 삭제

```mermaid
sequenceDiagram
    actor User as 삭제 요청자
    participant Web as 작업 상세 컨트롤러
    participant Service as 첨부 서비스
    participant DB as PostgreSQL
    participant Worker as 파일 정리 작업
    participant Store as 파일 저장소

    Note over User,Web: 요청 추적, 인증, CSRF 검사 후 컨트롤러 도달
    User->>Web: 첨부 삭제 요청
    Web->>Service: 첨부 ID와 삭제 사유 전달
    Service->>DB: 첨부 상태와 프로젝트 권한 확인
    alt 삭제 권한 없음 또는 타인 삭제 사유 누락
        Service-->>Web: 접근 거부 또는 입력 오류
        Web-->>User: 오류 안내
    else 이미 삭제된 첨부
        Service-->>Web: 이미 처리된 상태 반환
        Web-->>User: 작업 상세로 리다이렉트
    else 삭제 가능
        Service->>DB: 삭제 상태, 감사 기록, 다음 시도 시각 저장
        opt 매니저가 타인 첨부를 삭제했고 업로더가 탈퇴하지 않음
            Service->>DB: 업로더의 앱 내 알림 저장
        end
        alt DB 저장 성공
            Service->>DB: 커밋
            Note over Web,DB: 커밋 이후 다운로드 차단
            Service-->>Web: 삭제 상태 저장 완료
            Web-->>User: 작업 상세로 리다이렉트
        else DB 저장 실패
            Service->>DB: 롤백
            Service-->>Web: 저장 실패 반환
            Web-->>User: 실패 안내
        end
    end

    loop 1분마다 최대 20건 조회
        Worker->>DB: 다음 시도 시각에 도달한 미완료 건 조회
        loop 조회한 삭제 건별 처리
            Worker->>Store: 파일 삭제
            alt 삭제 성공 또는 파일이 이미 없음
                Worker->>DB: 완료 시각 기록 및 다음 시도 시각 초기화
            else 저장소 삭제 실패
                Worker->>DB: 실패 횟수와 다음 시도 시각 갱신
                Note over Worker: 1분, 5분, 15분, 이후 1시간 간격
            end
        end
    end
```

같은 첨부에 삭제 요청이 겹치면 DB에서 최초 삭제 상태 변경에 성공한 트랜잭션만 감사 기록과 알림을 남긴다. 반복 요청도 소속과 현재 권한을 확인한 뒤 삭제 완료 상태를 반환한다. DB에 삭제가 기록되면 저장소 장애 중에도 다운로드 차단을 유지한다. 반복 실패는 운영 로그와 지표에 남긴다.

### 7.3 웹 인터페이스 원칙

- 기본은 서버 렌더링 Thymeleaf와 HTML 폼을 사용한다. 전체 SPA/API 분리는 초기 범위에 없다.
- 목록 검색과 화면 조회는 GET, 변경 폼은 POST로 처리한다. 성공한 변경은 303으로 결과 GET에 이동한다.
- 요청 URL, 오류 상태와 화면 동작, 작업 편집·참여 승인·첨부 삭제의 검증 항목은 [엔드포인트 상세 명세](ENDPOINTS.md)를 따른다.
- Controller는 화면 전용 요청/응답 객체를 사용하고 JPA 엔티티를 템플릿에 직접 노출하지 않는다.

### 7.4 로컬 실행·배포 구성

팀원 PC 한 대를 기준으로 DevFlow는 IDE 또는 Gradle에서 실행한다. PostgreSQL, Prometheus, Grafana는 같은 Docker Compose 구성으로 실행한다.

```mermaid
flowchart LR
    subgraph PC["팀원 PC"]
        User["사용자 브라우저"]
        Operator["운영자 브라우저"]

        subgraph Host["로컬 호스트"]
            App["DevFlow · Spring Boot<br/>IDE 또는 Gradle"]
            Files[("DevFlow 전용 첨부 디렉터리")]
        end

        subgraph Compose["Docker Compose"]
            DB[("PostgreSQL")]
            Volume[("PostgreSQL 데이터 볼륨")]
            Prom["Prometheus"]
            Graf["Grafana"]
        end

        User -->|로컬 웹 화면| App
        Operator -->|로컬 운영 대시보드| Graf
        App -->|로컬에 게시한 DB 포트| DB
        DB -->|데이터 보존| Volume
        App -->|첨부 본문 읽기·쓰기·삭제| Files
        Prom -->|컨테이너에서 호스트로 Actuator 메트릭 수집| App
        Graf -->|Compose 내부 네트워크에서 지표 조회| Prom
    end
```

- **실행 순서**. Compose로 PostgreSQL·Prometheus·Grafana를 시작한다. PostgreSQL이 연결을 받을 준비가 되면 IDE 또는 Gradle에서 DevFlow를 실행한다. Spring Boot가 시작할 때 Flyway가 DB 스키마를 적용하고 Hibernate가 매핑을 확인한다.
- **데이터 보관**. PostgreSQL은 Docker 볼륨을 재사용하고, 첨부 본문은 호스트의 DevFlow 전용 디렉터리에 둔다. 첨부 메타데이터는 PostgreSQL에 보관한다. 앱이나 DB 컨테이너를 재시작해도 같은 볼륨과 디렉터리를 쓰면 업무 데이터를 다시 확인할 수 있다.
- **접근 경로**. 브라우저는 로컬 DevFlow와 Grafana 화면에 접근한다. DevFlow는 로컬에 게시된 DB 포트를 사용한다. Prometheus는 컨테이너에서 도달할 수 있는 호스트 주소로 DevFlow의 Actuator 메트릭을 수집하고, Grafana는 Compose 내부 서비스 주소로 Prometheus에 질의한다. Actuator 메트릭 경로는 로컬 수집 경로로 제한하고, Prometheus는 Compose 내부에서 접근하도록 구성한다.

작업 수정과 변경 이력은 PostgreSQL에 커밋된다. 같은 HTTP 요청의 응답 상태와 처리 시간은 Micrometer에 반영되고, Prometheus의 다음 수집과 Grafana 조회를 거쳐 요청량·응답 시간·오류율에 나타난다. 개별 작업 변경은 DevFlow의 변경 이력에서, 특정 요청의 처리 과정은 추적 ID로 앱 로그에서 확인한다.

구현 후에는 로컬 앱에서 작업을 수정할 수 있는지, 재시작 뒤 같은 작업과 첨부를 조회할 수 있는지, Prometheus가 DevFlow를 정상 수집하고 Grafana에 HTTP 지표가 표시되는지 확인한다.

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

현재 작업 순서는 [프로젝트 진행 계획](PLAN.md#9-진행-계획)을 따른다. 통합 와이어프레임을 수정하고 화면 검증 기준으로 재검토한 뒤 JPA 세부 사항을 확정한다. 아키텍처와 웹 인터페이스 설계 후 전체 설계를 검토하고 확정한다. 확정한 계획과 설계에 맞춰 개발 하네스를 설정한 뒤 화면 퍼블리싱과 기능 구현을 진행한다.
