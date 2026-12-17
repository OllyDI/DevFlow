package com.devflow.service;

import com.devflow.domain.GlobalRoleHistory;
import com.devflow.domain.User;
import com.devflow.repository.GlobalRoleHistoryRepository;
import com.devflow.repository.UserRepository;
import jakarta.transaction.Transactional;
import jakarta.validation.ConstraintViolationException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("test-postgres")
@Transactional
public class AdminBootstrapServiceTest {

    @Autowired
    private AdminBootstrapService adminBootstrapService;

    @Autowired
    private GlobalRoleHistoryRepository globalRoleHistoryRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void createAdminTest() {

        String email = "test@admin.test";
        String password = "admin";
        String displayName = "admin";

        adminBootstrapService.bootstrap(email, password, displayName);

        User admin = userRepository.findByEmail(email).orElseThrow();

        assertThat(globalRoleHistoryRepository.existsByAction(GlobalRoleHistory.Action.BOOTSTRAP)).isTrue();
        assertThat(admin.getDisplayName()).isEqualTo(displayName);
        assertThat(admin.getGlobalRole()).isEqualTo(User.GlobalRole.ADMIN);
        assertThat(admin.getAccountStatus()).isEqualTo(User.AccountStatus.ACTIVE);
        assertThat(admin.getPasswordHash()).isNotEqualTo(password);
        assertThat(passwordEncoder.matches(password, admin.getPasswordHash())).isTrue();
    }

    @Test
    void existsAdminTest() {

        String email = "test@admin.test";
        String password = "admin";
        String displayName = "admin";

        adminBootstrapService.bootstrap(email, password, displayName);

        assertThat(globalRoleHistoryRepository.existsByAction(GlobalRoleHistory.Action.BOOTSTRAP)).isTrue();

        assertThatThrownBy(() -> adminBootstrapService.bootstrap(email, password, displayName))
                .isInstanceOf(AdminBootstrapService.AdminAlreadyInitializedException.class);

        assertThat(userRepository.findAll().stream()
                .filter(user -> user.getGlobalRole() == User.GlobalRole.ADMIN).toList().size()).isEqualTo(1);

        assertThat(userRepository.countByGlobalRole(User.GlobalRole.ADMIN)).isEqualTo(1);
        assertThat(globalRoleHistoryRepository.countByAction(GlobalRoleHistory.Action.BOOTSTRAP)).isEqualTo(1);
    }

    @Test
    void existsBootstrapHistoryTest() {

        User user = new User("test@user.com", passwordEncoder.encode("test"), "user");
        userRepository.save(user);

        // 관리자가 아닌 유저를 히스토리에 저장
        GlobalRoleHistory history = GlobalRoleHistory.bootstrap(user);
        globalRoleHistoryRepository.save(history);

        assertThat(userRepository.countByGlobalRole(User.GlobalRole.ADMIN)).isZero();
        assertThat(globalRoleHistoryRepository.countByAction(GlobalRoleHistory.Action.BOOTSTRAP)).isEqualTo(1);


        // 관리자 계정 생성 불가 및 실제로 생성이 되지 않았는지
        String adminEmail = "test@admin.com";
        assertThatThrownBy(() -> adminBootstrapService.bootstrap(adminEmail, "test", "admin"))
                .isInstanceOf(AdminBootstrapService.AdminAlreadyInitializedException.class);

        assertThat(userRepository.countByGlobalRole(User.GlobalRole.ADMIN)).isZero();
        assertThat(globalRoleHistoryRepository.countByAction(GlobalRoleHistory.Action.BOOTSTRAP)).isEqualTo(1);
        assertThat(userRepository.findByEmail(adminEmail)).isEmpty();

    }

    @Test
    void duplicateEmailTest() {
        String duplicateEmail = "test@duplicate.com";

        User user = new User(duplicateEmail, passwordEncoder.encode("test"), "user");
        userRepository.save(user);

        assertThatThrownBy(() -> adminBootstrapService.bootstrap(duplicateEmail, "test", "admin"))
                .isInstanceOf(AccountService.DuplicateEmailException.class);

        assertThat(userRepository.countByGlobalRole(User.GlobalRole.ADMIN)).isZero();
        assertThat(globalRoleHistoryRepository.countByAction(GlobalRoleHistory.Action.BOOTSTRAP)).isZero();

        User existingUser = userRepository.findByEmail(duplicateEmail).orElseThrow();
        assertThat(existingUser.getGlobalRole()).isEqualTo(User.GlobalRole.USER);
    }

    @ParameterizedTest
    @CsvSource({
            "test, test, admin",
            "'', test, admin",
            "test@admin.com, '', admin",
            "test@admin.com, test, ''",
            "test@admin.com, test, 1234567890123456789012345678901",
    })
    void invalidInputTest(String email, String password, String displayName) {

        assertThatThrownBy(() -> adminBootstrapService.bootstrap(email, password, displayName))
                .isInstanceOf(ConstraintViolationException.class);

        assertThat(userRepository.countByGlobalRole(User.GlobalRole.ADMIN)).isZero();
        assertThat(globalRoleHistoryRepository.countByAction(GlobalRoleHistory.Action.BOOTSTRAP)).isZero();
    }
}
