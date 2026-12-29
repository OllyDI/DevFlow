package com.devflow.service;

import com.devflow.domain.GlobalRoleHistory;
import com.devflow.domain.User;
import com.devflow.repository.GlobalRoleHistoryRepository;
import com.devflow.repository.UserRepository;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;

import java.util.Locale;

@Service
@Validated
public class AdminBootstrapService {

    private final UserRepository userRepository;
    private final GlobalRoleHistoryRepository globalRoleHistoryRepository;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;    // 동시성 제어를 위해 사용

    public AdminBootstrapService(UserRepository userRepository, GlobalRoleHistoryRepository globalRoleHistoryRepository, PasswordEncoder passwordEncoder, JdbcTemplate jdbcTemplate) {
        this.userRepository = userRepository;
        this.globalRoleHistoryRepository = globalRoleHistoryRepository;
        this.passwordEncoder = passwordEncoder;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public void bootstrap(
            @NotBlank @Email @Size(max = 254) String email,
            @NotBlank String password,
            @NotBlank @Size(max = 30) String displayName
    ) {

        String normalizedEmail = email.strip().toLowerCase(Locale.ROOT);

        // PostgreSQL 전역 잠금: pg_advisory_xact_lock 내장 잠금 함수
        jdbcTemplate.execute("SELECT pg_advisory_xact_lock(1001)");

        // 기존 admin 계정 여부, bootstrap 이력 확인
        if(userRepository.existsByGlobalRole(User.GlobalRole.ADMIN) ||
            globalRoleHistoryRepository.existsByAction(GlobalRoleHistory.Action.BOOTSTRAP)) {
            throw new AdminAlreadyInitializedException();
        }

        // 이메일 중복 확인
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new AccountService.DuplicateEmailException();
        }

        String passwordHash = passwordEncoder.encode(password);
        User admin = User.createAdmin(normalizedEmail, passwordHash, displayName.strip());
        userRepository.save(admin);

        // 관리자 생성 기록
        GlobalRoleHistory history = GlobalRoleHistory.bootstrap(admin);
        globalRoleHistoryRepository.save(history);
    }

    public static class AdminAlreadyInitializedException extends RuntimeException {}
}
