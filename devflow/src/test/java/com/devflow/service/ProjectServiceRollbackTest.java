package com.devflow.service;

import com.devflow.domain.Project;
import com.devflow.domain.ProjectMembershipHistory;
import com.devflow.domain.User;
import com.devflow.dto.CreateProjectForm;
import com.devflow.repository.ProjectMembershipHistoryRepository;
import com.devflow.repository.ProjectMembershipRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;

@SpringBootTest
@ActiveProfiles("test-postgres")
public class ProjectServiceRollbackTest {

    @Autowired
    private ProjectService projectService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private ProjectMembershipRepository membershipRepository;

    @MockitoSpyBean
    private ProjectMembershipHistoryRepository historyRepository;

    @Autowired
    private EntityManager em;

    private final List<Long> createdUserIds = new ArrayList<>();

    @AfterEach
    void tearDown() {
        userRepository.deleteAllById(createdUserIds);
    }

    @Test
    void createProjectRollsBackWhenSecondHistorySaveFails() {

        String suffix = UUID.randomUUID().toString();

        // 테스트 후 데이터 정리
        User admin = userRepository.save(
                User.createAdmin("admin-" + suffix + "@test.com", "test", "admin" )
        );
        createdUserIds.add(admin.getId());
        User manager1 = userRepository.save(
                new User("manager1-" + suffix + "@test.com", "test", "manager1")
        );
        createdUserIds.add(manager1.getId());
        User manager2 = userRepository.save(
                new User("manager2-" + suffix + "@test.com", "test", "manager2")
        );
        createdUserIds.add(manager2.getId());



        CreateProjectForm form = new CreateProjectForm();

        form.setName("rollback-test");
        form.setJoinPolicy(Project.JoinPolicy.INVITE_ONLY);
        form.setManagerIds(List.of(manager1.getId(), manager2.getId()));

        // db가 반드시 비어있는 환경이 아님
        long projectCount = projectRepository.count();
        long membershipCount = membershipRepository.count();
        long historyCount = historyRepository.count();


        // 두 번째 이력 저장시 실패 유도
        AtomicInteger saveCount = new AtomicInteger();

        doAnswer(invocation -> {
            if (saveCount.incrementAndGet() == 2) {
                throw new RuntimeException("매니저 지정 이력 저장 실패");
            }

            ProjectMembershipHistory history = invocation.getArgument(0);

            em.persist(history);
            em.flush();

            return history;
        }).when(historyRepository).save(any(ProjectMembershipHistory.class));


        assertThatThrownBy(() ->projectService.createProject(admin.getId(), form))
                .isInstanceOf(RuntimeException.class)
                .hasMessage("매니저 지정 이력 저장 실패");

        assertThat(saveCount.get()).isEqualTo(2);
        assertThat(projectRepository.count()).isEqualTo(projectCount);
        assertThat(membershipRepository.count()).isEqualTo(membershipCount);
        assertThat(historyRepository.count()).isEqualTo(historyCount);
    }
}
