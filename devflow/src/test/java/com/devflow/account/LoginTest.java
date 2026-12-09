package com.devflow.account;

import com.devflow.service.AccountService;
import jakarta.transaction.Transactional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.net.URI;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.unauthenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
public class LoginTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountService accountService;

    @Test
    void loginTest() throws Exception {
        String email = "test@test.com";
        String password = "test";

        accountService.signUp(email, password, "test");

        mockMvc.perform(post("/login")
                    .with(csrf())
                    .param("email", email)
                    .param("password", password))
                .andExpect(status().isFound())
                .andExpect(redirectedUrl("/my/tasks"))
                .andExpect(authenticated().withUsername(email));
    }

    @Test
    void loginIncorrectPasswordTest() throws Exception {

        String email = "test@test.com";
        String password = "test";
        String incorrectPassword = "test22";

        accountService.signUp(email, password, "test");

        mockMvc.perform(post("/login")
                        .with(csrf())
                        .param("email", email)
                        .param("password", incorrectPassword))
                .andExpect(status().isFound())
                .andExpect(redirectedUrl("/login?error"))
                .andExpect(unauthenticated());
    }

    @Test
    void loginReturnsProtectedPage()  throws Exception {

        String email = "test@test.com";
        String password = "test";
        accountService.signUp(email, password, "test");

        MvcResult protectedRequest = mockMvc.perform(get("/my/tasks?view=calendar"))
                .andExpect(status().isFound())
                .andExpect(redirectedUrl("/login"))
                .andReturn();

        // 현재 페이지 이동 세션이 그대로 남아있는지 확인
        MockHttpSession session = (MockHttpSession) protectedRequest.getRequest().getSession(false);
        assertThat(session).isNotNull();

        MvcResult loginResult = mockMvc.perform(post("/login")
                        .session(session)
                        .with(csrf())
                        .param("email", email)
                        .param("password", password))
                .andExpect(status().isFound())
                .andExpect(authenticated().withUsername(email))
                .andReturn();

        URI uri = URI.create(loginResult.getResponse().getRedirectedUrl());
        assertThat(uri.getPath()).isEqualTo("/my/tasks");
        assertThat(uri.getQuery().split("&")[0]).isEqualTo("view=calendar");
    }
}
