package com.devflow.bootstrap;

import com.devflow.service.AccountService;
import com.devflow.service.AdminBootstrapService;
import jakarta.validation.ConstraintViolationException;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.io.Console;
import java.util.Arrays;

@Component
@Profile("admin-bootstrap")
public class AdminBootstrapRunner implements ApplicationRunner {

    private final AdminBootstrapService adminBootstrapService;

    public AdminBootstrapRunner(AdminBootstrapService adminBootstrapService) {
        this.adminBootstrapService = adminBootstrapService;
    }

    @Override
    public void run(ApplicationArguments args) {

        Console console = System.console();

        if (console == null) {
            throw new IllegalStateException("터미널에서 실행해 주세요");
        }

        String email = console.readLine("관리자 이메일: ");
        if (email == null) {
            throw new IllegalStateException("입력이 중단되었습니다.");
        }

        String displayName = console.readLine("관리자 이름: ");
        if (displayName == null) {
            throw new IllegalStateException("입력이 중단되었습니다.");
        }

        char[] password = console.readPassword("관리자 비밀번호: ");
        if (password == null) {
            throw new IllegalStateException("입력이 중단되었습니다.");
        }

        try {
            adminBootstrapService.bootstrap(email.strip(), new String(password), displayName.strip());
            console.printf("최초 관리자 계정 생성이 완료되었습니다. %n");
        } catch (AdminBootstrapService.AdminAlreadyInitializedException e) {
            console.printf("이미 최초 관리자 생성이 완료되었습니다.");
        } catch (AccountService.DuplicateEmailException e) {
            console.printf("이미 사용 중인 이메일입니다.");
        } catch (ConstraintViolationException e) {
            console.printf("입력 값이 올바르지 않습니다.");
        } finally {
            Arrays.fill(password, '\0');
        }
    }
}
