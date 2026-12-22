package com.devflow.service;

import com.devflow.domain.Project;
import com.devflow.domain.User;
import com.devflow.dto.CreateProjectForm;
import com.devflow.repository.ProjectMembershipHistoryRepository;
import com.devflow.repository.ProjectMembershipRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test-postgres")
public class ProjectServiceConcurrencyTest {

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
    private JdbcTemplate jdbcTemplate;

    // 트랜잭션 템플릿을 통해 특정 지점에 트랜잭션 지정
    @Autowired
    private TransactionTemplate transactionTemplate;


    private User admin;
    private User manager;

    private Long createdProjectId;

    private final List<Long> createdIds = new ArrayList<>();


    @BeforeEach
    void setUp() {

        String suffix = UUID.randomUUID().toString();

        admin = userRepository.save(
                User.createAdmin("admin-" + suffix + "@test.com", "test", "admin")
        );
        createdIds.add(admin.getId());

        manager = userRepository.save(
                new User("manager-" + suffix + "@test.com", "test", "manager")
        );
        createdIds.add(manager.getId());
    }

    @AfterEach
    void tearDown() {

        transactionTemplate.executeWithoutResult(status -> {
            if (createdProjectId != null) {
                jdbcTemplate.update("""
                    DELETE FROM project_membership_histories
                    WHERE membership_id IN (
                        SELECT id
                        FROM project_memberships
                        WHERE project_id = ?
                    )
                    """, createdProjectId);

                jdbcTemplate.update("DELETE FROM project_memberships WHERE project_id = ?", createdProjectId);

                jdbcTemplate.update("DELETE FROM projects WHERE id = ?", createdProjectId);
            }

            userRepository.deleteAllById(createdIds);
        });

    }

    private CreateProjectForm createForm() {

        CreateProjectForm form = new CreateProjectForm();

        form.setName("test");
        form.setJoinPolicy(Project.JoinPolicy.INVITE_ONLY);
        form.setManagerIds(List.of(manager.getId()));

        return form;
    }

    // 잠금 대기 확인 메서드
    private void awaitLockWait(int blockingPid, int awaitingPid) {

        // 경과 시간 측정
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);

        while (System.nanoTime() < deadline) {

            // 어떤 db 연결에 의해 차단됐는지 확인
            Boolean blocked = jdbcTemplate.queryForObject("select ? = any(pg_blocking_pids(?))"
                    , Boolean.class, blockingPid, awaitingPid);

            if (Boolean.TRUE.equals(blocked)) {
                return;
            }

            try {
                Thread.sleep(30);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new IllegalStateException(e);
            }
        }

        throw new AssertionError("5초 이내에 PostgreSQL 잠금 대기가 확인되지 않았습니다.");
    }


    @Test
    void createProjectWaitsForAccountDeactivation()
            throws Exception {

        // given
        CreateProjectForm form = createForm();

        Long adminId = admin.getId();
        Long managerId = manager.getId();

        long projectCount = projectRepository.count();
        long membershipCount = membershipRepository.count();
        long historyCount = historyRepository.count();

        ExecutorService executor = Executors.newSingleThreadExecutor();

        CompletableFuture<Integer> workerPid = new CompletableFuture<>();

        try {
            Future<Long> result = transactionTemplate.execute(status -> {

                // 1. 트랜잭션 A의 PID 조회
                Integer blockingPid = jdbcTemplate.queryForObject("SELECT pg_backend_pid()", Integer.class);

                // 2. 매니저 비활성화 및 행 잠금 획득
                int updatedRows = jdbcTemplate.update("""
                    update users
                    set account_status = 'INACTIVE'
                    where id = ?
                    """, managerId);

                assertThat(updatedRows).isEqualTo(1);

                // 3. 별도 스레드에서 프로젝트 생성 요청
                Future<Long> future = executor.submit(() -> transactionTemplate.execute(workerStatus -> {

                        jdbcTemplate.execute("SET LOCAL lock_timeout = '10s'");

                        Integer pid = jdbcTemplate.queryForObject( "SELECT pg_backend_pid()",Integer.class);

                        workerPid.complete(pid);

                        return projectService.createProject(adminId, form);
                    })
                );

                assertWorkerIsBlocked(blockingPid, workerPid, future);

                return future;
            }); // 트랜잭션 A 커밋 및 잠금 해제


            // 6. 트랜잭션 B의 처리 결과 검증 - 잠금 후 매니저를 비활성화 했기 때문
            assertThatThrownBy(() -> result.get(15, TimeUnit.SECONDS))
                    .isInstanceOf(ExecutionException.class)
                    .hasCauseInstanceOf(ProjectService.ManagerUnavailableException.class)
                    .hasRootCauseMessage("선택한 매니저 중 지정할 수 없는 계정이 있습니다.");

            // 7. 계정 비활성화 결과 검증
            User updateManager = userRepository.findById(managerId).orElseThrow();
            assertThat(updateManager.getAccountStatus()).isEqualTo(User.AccountStatus.INACTIVE);

            // 8. 저장 데이터 검증
            assertThat(projectRepository.count()).isEqualTo(projectCount);
            assertThat(membershipRepository.count()).isEqualTo(membershipCount);
            assertThat(historyRepository.count()).isEqualTo(historyCount);
        } finally {

            executor.shutdownNow();
            assertThat(executor.awaitTermination(15, TimeUnit.SECONDS)).isTrue();
        }
    }

    @Test
    void accountDeactivationWaitsForProjectCreation() throws Exception {

        CreateProjectForm form = createForm();

        Long adminId = admin.getId();
        Long managerId = manager.getId();

        long projectCount = projectRepository.count();
        long membershipCount = membershipRepository.count();
        long historyCount = historyRepository.count();

        ExecutorService executor = Executors.newSingleThreadExecutor();

        CompletableFuture<Integer> workerPid = new CompletableFuture<>();

        try {

            Future<Integer> result = transactionTemplate.execute(status -> {

                        // 1. 트랜잭션 A의 PID 조회
                        Integer blockingPid = jdbcTemplate.queryForObject("SELECT pg_backend_pid()", Integer.class);

                        // 2. 프로젝트 생성 및 계정 잠금 획득
                        createdProjectId = projectService.createProject(adminId, form);

                        assertThat(createdProjectId).isNotNull();

                        // 3. 별도 스레드에서 계정 비활성화 시도
                        Future<Integer> future = executor.submit(() -> transactionTemplate.execute(workerStatus -> {

                                    jdbcTemplate.execute("SET LOCAL lock_timeout = '10s'");

                                    Integer pid = jdbcTemplate.queryForObject("SELECT pg_backend_pid()", Integer.class);

                                    workerPid.complete(pid);

                                    int updatedRows = jdbcTemplate.update("""
                                        UPDATE users
                                        SET account_status = 'INACTIVE'
                                        WHERE id = ?
                                        """, managerId);

                                    // 테스트용 계정 변경 롤백
                                    workerStatus.setRollbackOnly();

                                    return updatedRows;
                                })
                        );

                        // 4. 계정 비활성화 요청의 잠금 대기 검증
                        assertWorkerIsBlocked(blockingPid, workerPid, future);

                        return future;

                    }); // 프로젝트 생성 커밋 및 잠금 해제

            // 5. 계정 UPDATE 실행 결과 확인
            Integer updatedRows = result.get(15, TimeUnit.SECONDS);
            assertThat(updatedRows).isEqualTo(1);

            // 6. 프로젝트 생성 결과 확인
            assertThat(projectRepository.findById(createdProjectId)).isPresent();
            assertThat(projectRepository.count()).isEqualTo(projectCount + 1);
            assertThat(membershipRepository.count()).isEqualTo(membershipCount + 1);
            assertThat(historyRepository.count()).isEqualTo(historyCount + 1);

            // 7. 비활성화 트랜잭션 롤백 확인
            User updatedManager = userRepository.findById(managerId).orElseThrow();
            assertThat(updatedManager.getAccountStatus()).isEqualTo(User.AccountStatus.ACTIVE);

        } finally {

            executor.shutdownNow();
            assertThat(executor.awaitTermination(15, TimeUnit.SECONDS)).isTrue();
        }
    }

    @Test
    void createProjectSucceedsWhenAccountDeactivationRollsBack() throws Exception {

        CreateProjectForm form = createForm();

        Long adminId = admin.getId();
        Long managerId = manager.getId();

        long projectCount = projectRepository.count();
        long membershipCount = membershipRepository.count();
        long historyCount = historyRepository.count();

        ExecutorService executor = Executors.newSingleThreadExecutor();

        CompletableFuture<Integer> workerPid = new CompletableFuture<>();

        try {

            Future<Long> result = transactionTemplate.execute(status -> {

                        // 1. 트랜잭션 A의 PID 조회
                        Integer blockingPid = jdbcTemplate.queryForObject("SELECT pg_backend_pid()", Integer.class);

                        // 2. 계정 비활성화 및 행 잠금 획득
                        int updatedRows = jdbcTemplate.update("""
                            UPDATE users
                            SET account_status = 'INACTIVE'
                            WHERE id = ?
                            """, managerId);

                        assertThat(updatedRows).isEqualTo(1);

                        // 3. 별도 스레드에서 프로젝트 생성 요청
                        Future<Long> future = executor.submit(() ->
                                transactionTemplate.execute(workerStatus -> {

                                    jdbcTemplate.execute("SET LOCAL lock_timeout = '10s'");

                                    Integer pid = jdbcTemplate.queryForObject("SELECT pg_backend_pid()", Integer.class);

                                    workerPid.complete(pid);

                                    return projectService.createProject(adminId, form);
                                })
                        );

                        // 4. 실제 프로젝트 생성 잠금 대기 확인
                        assertWorkerIsBlocked(blockingPid, workerPid, future);

                        // 5. 계정 비활성화 롤백 지정
                        status.setRollbackOnly();

                        return future;

                    }); // 트랜잭션 A 롤백 및 잠금 해제

            // 6. 프로젝트 생성 성공 확인
            createdProjectId = result.get(15, TimeUnit.SECONDS);

            assertThat(createdProjectId).isNotNull();

            // 7. 계정 상태 확인
            User updatedManager = userRepository.findById(managerId).orElseThrow();
            assertThat(updatedManager.getAccountStatus()).isEqualTo(User.AccountStatus.ACTIVE);

            // 8. 프로젝트 저장 확인
            assertThat(projectRepository.findById(createdProjectId)).isPresent();
            assertThat(projectRepository.count()).isEqualTo(projectCount + 1);
            assertThat(membershipRepository.count()).isEqualTo(membershipCount + 1);
            assertThat(historyRepository.count()).isEqualTo(historyCount + 1);

        } finally {

            executor.shutdownNow();
            assertThat(executor.awaitTermination(15, TimeUnit.SECONDS)).isTrue();
        }
    }

    private void assertWorkerIsBlocked(Integer blockingPid, CompletableFuture<Integer> workerPid, Future<?> future) {
        try {
            // workerPid가 complete 될 때까지 5초간 대기
            Integer awaitingPid = workerPid.get(5, TimeUnit.SECONDS);

            // 작업 스레드 - 메인 스레드 db 연결에 의해 차단되었는지 확인
            awaitLockWait(blockingPid, awaitingPid);

            // 프로젝트 생성은 아직 잠금 대기중이기 때문에 false
            assertThat(future.isDone()).isFalse();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        } catch (ExecutionException | TimeoutException e) {
            throw new IllegalStateException(e);
        }
    }
}
