package com.devflow.service;

import com.devflow.domain.Project;
import com.devflow.domain.ProjectMembership;
import com.devflow.domain.ProjectMembershipHistory;
import com.devflow.domain.User;
import com.devflow.dto.AdminProjectListDto;
import com.devflow.dto.CreateProjectForm;
import com.devflow.repository.ProjectMembershipHistoryRepository;
import com.devflow.repository.ProjectMembershipRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.validation.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
public class ProjectServiceTest {

    @Autowired
    private ProjectService projectService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private ProjectMembershipRepository membershipRepository;

    @Autowired
    private ProjectMembershipHistoryRepository historyRepository;

    @Autowired
    private EntityManager em;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private User admin;
    private User manager1;
    private User manager2;

    @BeforeEach
    void setUp() {
        admin = userRepository.save(User.createAdmin("admin@admin.com", "test", "admin"));
        manager1 = userRepository.save(new User("m1@manager.com", "test", "manager1"));
        manager2 = userRepository.save(new User("m2@manager.com", "test", "manager2"));

        em.flush();
        em.clear();
    }

    // 프로젝트 생성 공통 메서드
    private CreateProjectForm createForm() {

        CreateProjectForm form = new CreateProjectForm();

        form.setName("test");
        form.setDescription("desc");
        form.setStartDate(LocalDate.of(2026, 12, 21));
        form.setDueDate(LocalDate.of(2026, 12, 21));
        form.setJoinPolicy(Project.JoinPolicy.INVITE_ONLY);

        form.setManagerIds(List.of(manager1.getId(), manager2.getId()));

        return form;
    }

    // 비활성 계정 공통 메서드
    private void deactivateUser(Long userId) {

        em.flush();

        int updateRows = jdbcTemplate.update("""
                update users
                set account_status = 'INACTIVE'
                where id = ?
                """, userId);
        assertThat(updateRows).isEqualTo(1);

        em.clear();
    }

    // 정상 날짜 테스트 메서드
    static Stream<Arguments> validProjectDates() {

        LocalDate date = LocalDate.of(2026, 12, 21);

        return Stream.of(
                Arguments.of(null, null),
                Arguments.of(date, null),
                Arguments.of(null, date),
                Arguments.of(date, date),
                Arguments.of(date, date.plusDays(1))
        );
    }

    // 프로젝트 이름 변경 메서드
    private Long createProject(String name) {
        CreateProjectForm form = createForm();
        form.setName(name);
        return projectService.createProject(admin.getId(), form);
    }

    // 프로젝트 생성 성공
    @Test
    void createProjectSuccess() {

        CreateProjectForm form = createForm();

        Long projectId = projectService.createProject(admin.getId(), form);

        em.flush();
        em.clear();

        assertThat(projectId).isNotNull();
        assertThat(projectRepository.findById(projectId)).isPresent();

        List<ProjectMembership> memberships = membershipRepository.findAll();
        assertThat(memberships).hasSize(2);

        // 저장된 매니저와 지정한 매니저 일치 여부
        assertThat(memberships).extracting(m -> m.getUser().getId())
                .containsExactlyInAnyOrder(manager1.getId(), manager2.getId());


        assertThat(memberships).allSatisfy(membership -> {

            assertThat(membership.getProject().getId()).isEqualTo(projectId);

            assertThat(membership.getProjectRole()).isEqualTo(ProjectMembership.ProjectRole.PROJECT_MANAGER);

            assertThat(membership.getRoleBeforeManager()).isNull();

            assertThat(membership.getStatus()).isEqualTo(ProjectMembership.MembershipStatus.ACTIVE);

            assertThat(membership.getJoinedAt()).isNotNull();
            assertThat(membership.getEndedAt()).isNull();

            assertThat(historyRepository.countByMembership_IdAndAction(
                    membership.getId(),
                    ProjectMembershipHistory.Action.MANAGER_ASSIGNED)).isEqualTo(1);
        });


        assertThat(historyRepository.count()).isEqualTo(2);
    }

    // 일반 사용자는 프로젝트 생성 불가
    @Test
    void userCannotCreateProject() {

        CreateProjectForm form = createForm();

        assertThatThrownBy(() -> projectService.createProject(manager1.getId(), form))
                .isInstanceOf(AccessDeniedException.class);

        assertNoProjectDataSaved();
    }

    // 중복 매니저 제거
    @Test
    void duplicateManagerIdsAreIgnored() {

        CreateProjectForm form = createForm();

        form.setManagerIds(List.of(manager1.getId(), manager2.getId(),  manager2.getId()));

        projectService.createProject(admin.getId(), form);

        em.flush();
        em.clear();

        assertThat(membershipRepository.count()).isEqualTo(2);
        assertThat(historyRepository.count()).isEqualTo(2);
    }

    // admin 본인을 초기 매니저로 지정
    @Test
    void adminCanBeSelectedAsManager() {

        CreateProjectForm form = createForm();

        form.setManagerIds(List.of(admin.getId(), manager2.getId()));

        Long projectId = projectService.createProject(admin.getId(), form);

        em.flush();
        em.clear();

        assertThat(projectRepository.findById(projectId)).isPresent();

        List<ProjectMembership> memberships = membershipRepository.findAll();

        assertThat(memberships).extracting(m -> m.getUser().getId())
                .containsExactlyInAnyOrder(admin.getId(), manager2.getId());
        assertThat(historyRepository.count()).isEqualTo(2);
    }

    // 초기 매니저가 없는 경우
    @Test
    void cannotCreateProjectWithoutManager() {

        CreateProjectForm form = createForm();

        form.setManagerIds(List.of());

        assertThatThrownBy(() -> projectService.createProject(admin.getId(), form))
                .isInstanceOf(ConstraintViolationException.class);

        assertNoProjectDataSaved();
    }

    // 존재하지 않는 매니저 지정
    @Test
    void cannotCreateProjectWithNonexistentManager() {

        CreateProjectForm form = createForm();

        form.setManagerIds(List.of(manager1.getId(), Long.MAX_VALUE));

        assertThatThrownBy(() -> projectService.createProject(admin.getId(), form))
                .isInstanceOf(ProjectService.InvalidManagerException.class)
                .hasMessage("선택한 매니저 정보를 확인해 주세요.");

        assertNoProjectDataSaved();
    }

    // 비활성 매니저 지정 거부
    @Test
    void cannotCreateProjectWithInactiveManager() {

        CreateProjectForm form = createForm();

        deactivateUser(manager2.getId());

        assertThatThrownBy(() -> projectService.createProject(admin.getId(), form))
                .isInstanceOf(ProjectService.ManagerUnavailableException.class)
                .hasMessage("선택한 매니저 중 지정할 수 없는 계정이 있습니다.");

        assertNoProjectDataSaved();
    }

    // 비황성 admin 프로젝트 생성 거부
    @Test
    void inactiveAdminCannotCreateProject() {

        CreateProjectForm form = createForm();

        deactivateUser(admin.getId());

        assertThatThrownBy(() -> projectService.createProject(admin.getId(), form))
                .isInstanceOf(AccessDeniedException.class);

        assertNoProjectDataSaved();
    }

    private void assertNoProjectDataSaved() {
        assertThat(projectRepository.count()).isZero();
        assertThat(historyRepository.count()).isZero();
        assertThat(membershipRepository.count()).isZero();
    }


    // @ParameterizedTest 사용시 @BeforeEach 실행 -> value 값 각 한개씩 테스트 후 롤백
    // 프로젝트 이름 공백
    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "  ", "\t", "\n"})
    void cannotCreateProjectWithBlankName(String name) {

        CreateProjectForm form = createForm();
        form.setName(name);

        assertThatThrownBy(() -> projectService.createProject(admin.getId(), form))
                .isInstanceOf(ConstraintViolationException.class);

        assertNoProjectDataSaved();
    }

    // 프로젝트 명 길이 정상
    @ParameterizedTest
    @ValueSource(ints = {1, 99, 100})
    void canCreateProjectWithValidNameLength(int length) {

        CreateProjectForm form = createForm();
        form.setName("a".repeat(length));

        Long projectId = projectService.createProject(admin.getId(), form);

        em.flush();
        em.clear();

        assertThat(projectRepository.findById(projectId)).isPresent();
    }

    // 프로젝트 명 길이 비정상
    @ParameterizedTest
    @ValueSource(ints = {101, 150, 200})
    void cannotCreateProjectWithTooLongName(int length) {

        CreateProjectForm form = createForm();
        form.setName("a".repeat(length));

        // getConstraintViolations - Bean Validation 오류를 집합 후 반환
        assertThatThrownBy(() ->projectService.createProject(admin.getId(), form))
                .isInstanceOfSatisfying(ConstraintViolationException.class, exception -> {
                    assertThat(exception.getConstraintViolations())
                            .extracting(v -> v.getPropertyPath().toString())
                            .anyMatch(path -> path.endsWith(".name"));
                });

        assertNoProjectDataSaved();
    }

    // 참여 방식 누락
    @Test
    void cannotCreateProjectWithoutJoinPolicy() {

        CreateProjectForm form = createForm();
        form.setJoinPolicy(null);

        assertThatThrownBy(() ->projectService.createProject(admin.getId(), form))
                .isInstanceOf(ConstraintViolationException.class);

        assertNoProjectDataSaved();
    }

    // startDate, dueDate 두개의 매개변수 + LocalDate 객체를 직접 전달해야 됨 -> @MethodSource 사용
    // 프로젝트 정상 날짜 조합
    @ParameterizedTest
    @MethodSource("validProjectDates")
    void canCreateProjectWithValidDates(LocalDate startDate, LocalDate dueDate) {

        CreateProjectForm form = createForm();
        form.setStartDate(startDate);
        form.setDueDate(dueDate);

        Long projectId = projectService.createProject(admin.getId(), form);

        em.flush();
        em.clear();

        assertThat(projectRepository.findById(projectId)).isPresent();
    }

    // 프로젝트 잘못된 날짜 조합 - 마감일이 더 빠름
    @Test
    void cannotCreateProjectWhenDueDateIsBeforeStartDate() {

        CreateProjectForm form = createForm();

        form.setStartDate(LocalDate.of(2026, 12, 22));
        form.setDueDate(LocalDate.of(2026, 12, 21));

        assertThatThrownBy(() -> projectService.createProject(admin.getId(), form))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("마감일은 시작일보다 빠를 수 없습니다.");

        assertNoProjectDataSaved();
    }

    // 동일한 프로젝트 명 허용 -> id로 구분되기 때문
    @Test
    void canCreateProjectsWithSameName() {

        CreateProjectForm form1 = createForm();
        CreateProjectForm form2 = createForm();

        Long projectId1 = projectService.createProject(admin.getId(), form1);

        Long projectId2 = projectService.createProject(admin.getId(), form2);

        em.flush();
        em.clear();

        assertThat(projectId1).isNotEqualTo(projectId2);

        assertThat(projectRepository.count()).isEqualTo(2);
        assertThat(membershipRepository.count()).isEqualTo(4);
        assertThat(historyRepository.count()).isEqualTo(4);
    }

    // 매니저 지정 감사 이력 상세
    @Test
    void createProjectRecordsInitialManagerHistory() {

        CreateProjectForm form = createForm();

        Long projectId = projectService.createProject(admin.getId(), form);

        em.flush();
        em.clear();

        List<ProjectMembershipHistory> histories = historyRepository.findAll();

        assertThat(histories).hasSize(2);

        assertThat(histories).extracting(history -> history.getMembership().getUser().getId())
                .containsExactlyInAnyOrder(manager1.getId(), manager2.getId());


        assertThat(histories).allSatisfy(history -> {

            assertThat(history.getMembership().getProject().getId()).isEqualTo(projectId);

            assertThat(history.getActor().getId()).isEqualTo(admin.getId());    // 코드 변경을 수행한 관리자 id 조회

            assertThat(history.getAction()).isEqualTo(ProjectMembershipHistory.Action.MANAGER_ASSIGNED);

            assertThat(history.getOldRole()).isNull();

            assertThat(history.getNewRole()).isEqualTo(ProjectMembership.ProjectRole.PROJECT_MANAGER);

            assertThat(history.getDetails()).isNull();

            assertThat(history.getCreatedAt()).isNotNull();
        });
    }

    // 기본 조회 - id desc 정렬, DTO 확인
    @Test
    void getAdminProjectsReturnsProjectsOrderedByIdDesc() {

        Long firstId = createProject("test1");
        Long secondId = createProject("test2");

        em.flush();
        em.clear();

        Page<AdminProjectListDto> result = projectService.getAdminProjects(null, 1);

        assertThat(result.getTotalElements()).isEqualTo(2);
        assertThat(result.getContent())
                .extracting(AdminProjectListDto::id)
                .containsExactly(secondId, firstId);

        AdminProjectListDto latest = result.getContent().get(0);
        assertThat(latest.name()).isEqualTo("test2");
        assertThat(latest.projectCode()).isEqualTo(String.format(Locale.ROOT, "DF-%03d", secondId));
        assertThat(latest.joinPolicyName()).isEqualTo("초대 전용");
        assertThat(latest.statusLabel()).isEqualTo("진행 중");
        assertThat(latest.managerNames()).isEqualTo("manager1, manager2");
        assertThat(latest.memberCount()).isEqualTo(2L);
    }

    // 활성 매니저 이름, 활성 참여 인원만 집계 확인
    @Test
    void getAdminProjectsCountsOnlyActiveMembersAndManagers() {

        User participant = userRepository.save(new User("test1@test.com", "test", "test1"));
        User inactiveMember = userRepository.save(new User("test2@test.com", "test", "test2"));

        Long projectId = createProject("test project");
        Project project = projectRepository.findById(projectId).orElseThrow();

        // 일반 활성 참여자 1명 추가
        membershipRepository.save(ProjectMembership.createParticipant(project, participant));

        // 비활성 멤버십 1명 추가 후 DB에서 INACTIVE 처리
        ProjectMembership ended = membershipRepository.save(ProjectMembership.createParticipant(project, inactiveMember));
        em.flush();
        jdbcTemplate.update("""
            update project_memberships
            set status = 'INACTIVE', ended_at = CURRENT_TIMESTAMP
            where id = ?
            """, ended.getId());

        // 기존 매니저 1명 manager2는 계정 자체를 비활성화
        deactivateUser(manager2.getId());

        Page<AdminProjectListDto> result = projectService.getAdminProjects("", 1);

        AdminProjectListDto row = result.getContent().get(0);
        // 활성 매니저는 manager1뿐 (manager2는 비활성 계정, participant는 일반 참여자)
        assertThat(row.managerNames()).isEqualTo("manager1");
        // 활성 참여 인원은 manager1 + participant = 2명 (비활성 계정·비활성 멤버십 제외)
        assertThat(row.memberCount()).isEqualTo(2L);
    }

    // 이름, 프로젝트 코드 검색, 검색 결과 없음
    @Test
    void getAdminProjectsFiltersByNameAndCode() {

        Long alphaId = createProject("project1 alpha");
        Long betaId = createProject("project2");

        em.flush();
        em.clear();

        // 1) 이름 부분 검색 (대소문자 무시 + 앞뒤 공백 무시)
        Page<AdminProjectListDto> byName = projectService.getAdminProjects("  alpha  ", 1);
        assertThat(byName.getContent()).extracting(AdminProjectListDto::id).containsExactly(alphaId);

        // 2) 프로젝트 코드 검색 (소문자 입력도 매칭)
        String betaCode = String.format(Locale.ROOT, "df-%03d", betaId);
        Page<AdminProjectListDto> byCode = projectService.getAdminProjects(betaCode, 1);
        assertThat(byCode.getContent()).extracting(AdminProjectListDto::id).containsExactly(betaId);

        // 3) 공백만 입력 -> 전체 조회
        Page<AdminProjectListDto> blank = projectService.getAdminProjects("   ", 1);
        assertThat(blank.getTotalElements()).isEqualTo(2);

        // 4) 일치하는 결과 없음 -> 예외 없이 빈 페이지 반환
        Page<AdminProjectListDto> empty = projectService.getAdminProjects("test", 1);
        assertThat(empty.getContent()).isEmpty();
        assertThat(empty.getTotalElements()).isZero();
    }

    // 완료, 보관된 프로젝트 우선순위 확인
    @Test
    void getAdminProjectsReflectsCompletedAndArchivedStatus() {

        Long completedId = createProject("완료 프로젝트");
        Long archivedId = createProject("보관 프로젝트");

        em.flush();
        jdbcTemplate.update("update projects set status = 'COMPLETED' where id = ?", completedId);
        jdbcTemplate.update("""
            update projects
            set status = 'COMPLETED', archived_at = CURRENT_TIMESTAMP
            where id = ?
            """, archivedId);
        em.clear();

        Page<AdminProjectListDto> result = projectService.getAdminProjects(null, 1);

        // id desc 순서이므로 archivedId가 0번, completedId가 1번
        assertThat(result.getContent().get(0).statusLabel()).isEqualTo("보관됨");
        assertThat(result.getContent().get(1).statusLabel()).isEqualTo("완료");
    }

    // 페이지 경계 테스트 - 20건 경계
    @Test
    void getAdminProjectsPaginatesBy20AndHandlesEdgePages() {

        // 프로젝트 21개 생성
        for (int i = 1; i <= 21; i++) {
            createProject("프로젝트" + i);
        }

        em.flush();
        em.clear();

        // 1페이지 - 20건
        Page<AdminProjectListDto> page1 = projectService.getAdminProjects(null, 1);
        assertThat(page1.getContent()).hasSize(20);
        assertThat(page1.getTotalElements()).isEqualTo(21);
        assertThat(page1.getTotalPages()).isEqualTo(2);

        // 2페이지 - 나머지 1건
        Page<AdminProjectListDto> page2 = projectService.getAdminProjects(null, 2);
        assertThat(page2.getContent()).hasSize(1);
        assertThat(page2.getTotalElements()).isEqualTo(21);

        // 0 이하 페이지 - 1페이지로 보정
        Page<AdminProjectListDto> pageZero = projectService.getAdminProjects(null, 0);
        assertThat(pageZero.getNumber()).isZero();
        assertThat(pageZero.getContent()).hasSize(20);

        // 범위 초과 페이지 - content는 비지만 totalElements/totalPages 유지
        Page<AdminProjectListDto> outOfRange = projectService.getAdminProjects(null, 3);
        assertThat(outOfRange.getContent()).isEmpty();
        assertThat(outOfRange.getTotalElements()).isEqualTo(21);
        assertThat(outOfRange.getTotalPages()).isEqualTo(2);
    }
}
