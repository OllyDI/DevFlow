package com.devflow.service;

import com.devflow.domain.Project;
import com.devflow.domain.ProjectMembership;
import com.devflow.domain.ProjectMembershipHistory;
import com.devflow.domain.User;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDate;
import java.util.List;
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
}
