package com.devflow.controller;

import com.devflow.domain.Project;
import com.devflow.domain.ProjectMembership;
import com.devflow.domain.User;
import com.devflow.repository.ProjectMembershipRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.UserRepository;
import com.devflow.service.AccountService;
import jakarta.transaction.Transactional;
import org.assertj.core.api.Assertions;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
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

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void noMembershipTest() throws Exception {

        String email = accountService.signUp("test@test.test", "test", "testUser");

        mockMvc.perform(get("/my/tasks").with(user(email)))
                .andExpect(status().isOk())
                .andExpect(model().attribute("hasProjects", false))
                .andExpect(content().string(containsString("class=\"panel empty\"")))
                .andExpect(content().string(not(containsString("class=\"panel work-panel\""))))
                .andExpect(content().string(containsString("아직 참여 중인 프로젝트가 없습니다.")));
    }

    @Test
    void activeMembershipTest() throws Exception {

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

        membershipRepository.save(new ProjectMembership(
                project,
                user,
                ProjectMembership.ProjectRole.PROJECT_MANAGER
        ));

        mockMvc.perform(get("/my/tasks").with(user(email)))
                .andExpect(status().isOk())
                .andExpect(model().attribute("hasProjects", true))
                .andExpect(content().string(containsString("class=\"panel work-panel\"")))
                .andExpect(content().string(not(containsString("아직 참여 중인 프로젝트가 없습니다."))));
    }

    @Test
    void inactiveMembershipTest() throws Exception {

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

        membershipRepository.save(new ProjectMembership(
                project,
                user,
                ProjectMembership.ProjectRole.PROJECT_MANAGER
        ));

        // 멤버십 status=INACTIVE로 변경
        int updatedRows = jdbcTemplate.update("""
                update project_memberships
                set status = 'INACTIVE', ended_at = CURRENT_TIMESTAMP
                where user_id = ? and  project_id = ?
                """, user.getId(), project.getId());
        Assertions.assertThat(updatedRows).isEqualTo(1);

        mockMvc.perform(get("/my/tasks").with(user(email)))
                .andExpect(status().isOk())
                .andExpect(model().attribute("hasProjects", false))
                .andExpect(content().string(containsString("class=\"panel empty\"")))
                .andExpect(content().string(not(containsString("class=\"panel work-panel\""))))
                .andExpect(content().string(containsString("아직 참여 중인 프로젝트가 없습니다.")));

    }
}
