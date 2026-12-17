package com.devflow.service;

import com.devflow.domain.GlobalRoleHistory;
import com.devflow.domain.User;
import com.devflow.repository.GlobalRoleHistoryRepository;
import com.devflow.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.doThrow;
import static org.mockito.ArgumentMatchers.any;

@SpringBootTest
@ActiveProfiles("test-postgres")
public class AdminBootstrapRollbackTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AdminBootstrapService adminBootstrapService;

    // 실제 bean을 감싸고 지정한 동작만 변경
    @MockitoSpyBean
    private GlobalRoleHistoryRepository globalRoleHistoryRepository;

    @Test
    public void bootstrapRollbackTest() {

        String email = "test@admin.com";

        // 관리자 계정은 성공, 히스토리 저장 실패시 트랜잭션 테스트
        doThrow(new RuntimeException("감사 이력 저장 실패"))
                .when(globalRoleHistoryRepository)
                .save(any(GlobalRoleHistory.class));

        assertThatThrownBy(() -> adminBootstrapService.bootstrap(email, "test", "admin"))
                .isInstanceOf(RuntimeException.class)
                .hasMessage("감사 이력 저장 실패");

        assertThat(userRepository.findByEmail(email)).isEmpty();
        assertThat(userRepository.countByGlobalRole(User.GlobalRole.ADMIN)).isZero();
        assertThat(globalRoleHistoryRepository.countByAction(GlobalRoleHistory.Action.BOOTSTRAP)).isZero();
    }
}
