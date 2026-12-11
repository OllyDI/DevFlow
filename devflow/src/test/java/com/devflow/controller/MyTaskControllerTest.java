package com.devflow.controller;

import com.devflow.domain.Project;
import com.devflow.domain.ProjectMembership;
import com.devflow.domain.User;
import com.devflow.repository.ProjectMembershipRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.UserRepository;
import com.devflow.service.AccountService;
import jakarta.transaction.Transactional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.model;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
public class MyTaskControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AccountService accountService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private ProjectMembershipRepository membershipRepository;

    @Test
    void NoMembershipTest() throws Exception {

        String email = accountService.signUp("test@test.test", "test", "testUser");

        mockMvc.perform(get("/my/tasks").with(user(email)))
                .andExpect(status().isOk())
                .andExpect(model().attribute("hasProjects", false));
    }

    @Test
    void MembershipTest() throws Exception {

        String email = accountService.signUp("test@test.test", "test", "testUser");
        User user = userRepository.findByEmail(email).orElseThrow();

        Project project = projectRepository.save(new Project(
                "test name",
                null,
                null,
                null,
                Project.JoinPolicy.INVITE_ONLY,
                user
        ));

        ProjectMembership membership = membershipRepository.save(new ProjectMembership(
                project,
                user,
                ProjectMembership.ProjectRole.PROJECT_MANAGER
        ));

        mockMvc.perform(get("/my/tasks").with(user(email)))
                .andExpect(status().isOk())
                .andExpect(model().attribute("hasProjects", true));
    }
}
