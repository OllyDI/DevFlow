package com.devflow.service;

import com.devflow.domain.GlobalRoleHistory;
import com.devflow.domain.User;
import com.devflow.repository.GlobalRoleHistoryRepository;
import com.devflow.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test-postgres")
public class AdminBootstrapConcurrencyTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AdminBootstrapService adminBootstrapService;

    @Autowired
    private GlobalRoleHistoryRepository globalRoleHistoryRepository;


    @AfterEach
    void tearDown() {
        globalRoleHistoryRepository.deleteAll();
        userRepository.deleteAll();
    }


    @Test
    void concurrentBootstrapTest() throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(2);

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        String email1 = "test1@admin.com";
        String email2 = "test2@admin.com";

        try {
            Future<Boolean> result1 = executor.submit(() -> tryBootstrap(email1, ready, start));
            Future<Boolean> result2 = executor.submit(() -> tryBootstrap(email2, ready, start));

            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();

            start.countDown();

            Boolean first = result1.get(10, TimeUnit.SECONDS);
            Boolean second = result2.get(10, TimeUnit.SECONDS);

            assertThat(first).isNotEqualTo(second);
            assertThat(userRepository.countByGlobalRole(User.GlobalRole.ADMIN)).isEqualTo(1);
            assertThat(globalRoleHistoryRepository.countByAction(GlobalRoleHistory.Action.BOOTSTRAP)).isEqualTo(1);
        } finally {
            start.countDown();
            executor.shutdownNow();
            assertThat(executor.awaitTermination(10, TimeUnit.SECONDS)).isTrue();
        }

    }

    private boolean tryBootstrap(String email, CountDownLatch ready, CountDownLatch start) throws InterruptedException {

        ready.countDown();

        if (!start.await(5, TimeUnit.SECONDS)) {
            throw new IllegalStateException("시작 대기 시간 초과");
        }

        try {
            adminBootstrapService.bootstrap(email, "test", "admin");
            return true;
        } catch (AdminBootstrapService.AdminAlreadyInitializedException e) {
            return false;
        }
    }
}
