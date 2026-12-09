package com.devflow.account;

import com.devflow.domain.User;
import com.devflow.repository.UserRepository;
import jakarta.transaction.Transactional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
public class SignupTest {

    @Autowired
    MockMvc mockMvc;

    @Autowired
    UserRepository userRepository;

    @Autowired
    PasswordEncoder passwordEncoder;

    @Test
    void signupTest() throws Exception {

        String email = "test@test.com";
        String expectedEmail = "test@test.com";
        String password = "test";

        mockMvc.perform(post("/signup")
                        .with(csrf())
                        .param("email", email)
                        .param("displayName", "test")
                        .param("password", password)
                        .param("passwordConfirmation", password))
                .andExpect(status().isSeeOther())
                .andExpect(redirectedUrl("/login"))
                .andExpect(flash().attribute("signupEmail", expectedEmail));

        User savedUser = userRepository.findByEmail(expectedEmail).orElseThrow();

        // 닉네임 일치 테스트.  저장된 비밀번호가 제대로 암호화되서 저장됐는지, 일치하는지 테스트
        assertThat(savedUser.getDisplayName()).isEqualTo("test");
        assertThat(savedUser.getPasswordHash()).isNotEqualTo(password);
        assertThat(passwordEncoder.matches(password, savedUser.getPasswordHash())).isTrue();
    }

    @Test
    void duplicateEmailTest() throws Exception {
        String email = "test@test.com";
        String expectedEmail = "test@test.com";
        String password = "test";

        mockMvc.perform(post("/signup")
                        .with(csrf())
                        .param("email", email)
                        .param("displayName", "test1")
                        .param("password", password)
                        .param("passwordConfirmation", password))
                .andExpect(status().isSeeOther())
                .andExpect(redirectedUrl("/login"))
                .andExpect(flash().attribute("signupEmail", expectedEmail));

        long userCount = userRepository.count();

        mockMvc.perform(post("/signup")
                        .with(csrf())
                        .param("email", email)
                        .param("displayName", "test2")
                        .param("password", password)
                        .param("passwordConfirmation", password))
                .andExpect(status().isUnprocessableContent())
                .andExpect(view().name("account/signup"))
                .andExpect(model().attributeHasFieldErrorCode(
                        "signupForm", "email", "signup.email.unavailable"));

        assertThat(userCount).isEqualTo(userRepository.count());
    }

    @Test
    void mismatchPasswordsTest() throws Exception {

        String email = "test@test.com";
        String password = "test";
        String passwordConfirmation = "mismatch";

        mockMvc.perform(post("/signup")
                        .with(csrf())
                        .param("email", email)
                        .param("displayName", "test")
                        .param("password", password)
                        .param("passwordConfirmation", passwordConfirmation))
                .andExpect(status().isUnprocessableContent())
                .andExpect(view().name("account/signup"))
                .andExpect(model().attributeHasFieldErrorCode(
                        "signupForm", "passwordConfirmation", "error.passwordConfirmation"));

        assertThat(userRepository.findByEmail(email)).isEmpty();
    }

    @Test
    void missingCsrfTokenTest() throws Exception {

        String email = "test@Test.com";
        String password = "test";

        mockMvc.perform(post("/signup")
                        .param("email", email)
                        .param("displayName", "test")
                        .param("password", password))
                .andExpect(status().isForbidden());

        assertThat(userRepository.findByEmail(email)).isEmpty();
    }
}
