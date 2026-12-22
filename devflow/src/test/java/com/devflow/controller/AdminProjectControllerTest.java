package com.devflow.controller;

import com.devflow.domain.Project;
import com.devflow.domain.User;
import com.devflow.dto.CreateProjectForm;
import com.devflow.dto.ManagerCandidateDto;
import com.devflow.repository.ProjectMembershipHistoryRepository;
import com.devflow.repository.ProjectMembershipRepository;
import com.devflow.repository.ProjectRepository;
import com.devflow.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
public class AdminProjectControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private ProjectMembershipRepository membershipRepository;

    @Autowired
    private ProjectMembershipHistoryRepository historyRepository;

    @Autowired
    private EntityManager em;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private User admin;
    private User manager1;
    private User manager2;

    @BeforeEach
    void setUp() {
        admin = userRepository.save(User.createAdmin("admin@admin.com", "test", "admin"));
        manager1 = userRepository.save(new User("m1@m.com", "test", "manager1"));
        manager2 = userRepository.save(new User("m2@m.com", "test", "manager2"));

        em.flush();
        em.clear();
    }

    // 사용자 비활성
    private void deactivateUser(Long userId) {

        em.flush();

        int updateRows = jdbcTemplate.update("""
            update users
            set account_status = 'INACTIVE'
            where id = ?
            """, userId);

        assertThat(updateRows).isEqualTo(1);

        em.clear();
    }

    // 정상 프로젝트 생성 요청 메서드
    private MultiValueMap<String, String> createProjectParams() {

        MultiValueMap<String, String> params = new LinkedMultiValueMap<>();

        params.add("name", "test");
        params.add("description", "test");
        params.add("startDate", "2026-12-20");
        params.add("dueDate", "2026-12-21");
        params.add("joinPolicy", "INVITE_ONLY");
        params.add("managerIds", manager1.getId().toString());
        params.add("managerIds", manager2.getId().toString());

        return params;
    }

    // admin 프로젝트 생성 요청 메서드
    private MockHttpServletRequestBuilder createProjectRequest(MultiValueMap<String, String> params) {
        return post("/admin/projects").with(user(admin.getEmail()).roles("ADMIN")).params(params);
    }

    // 프로젝트 관련 데이터 미저장 검증 메서드
    private void assertNoProjectDataSaved() {
        assertThat(projectRepository.count()).isZero();
        assertThat(membershipRepository.count()).isZero();
        assertThat(historyRepository.count()).isZero();
    }

    @Test
    void unauthenticatedUserCannotAccessCreateProjectPage() throws Exception {
        mockMvc.perform(get("/admin/projects/new"))
                .andExpect(status().is3xxRedirection())
                .andExpect(redirectedUrl("/login"));
    }

    @Test
    void userCannotAccessCreateProjectPage() throws Exception {
        mockMvc.perform(get("/admin/projects/new")
                    .with(user("test@test.com").roles("USER")))
                .andExpect(status().isForbidden());
    }

    @Test
    void userCannotCreateProject() throws Exception {
        mockMvc.perform(post("/admin/projects")
                    .with(user("test@test.com").roles("USER"))
                    .with(csrf()))
                .andExpect(status().isForbidden());
    }

    // 프로젝트 생성 성공
    @Test
    void adminCanCreateProject() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();

        mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().isSeeOther())
                .andExpect(redirectedUrl("/admin/projects"))
                .andExpect(flash().attribute("successMessage", "프로젝트가 생성되었습니다."));

        em.flush();
        em.clear();

        assertThat(projectRepository.count()).isEqualTo(1);
        assertThat(historyRepository.count()).isEqualTo(2);
        assertThat(membershipRepository.count()).isEqualTo(2);
    }

    @Test
    void adminCannotCreateProjectWithoutCsrf() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();

        mockMvc.perform(createProjectRequest(params))
                .andExpect(status().isForbidden());

        assertNoProjectDataSaved();
    }

    // admin 프로젝트 생성 조회
    @Test
    void adminCanAccessCreateProjectPage() throws Exception {

        MvcResult result = mockMvc.perform(get("/admin/projects/new")
                        .with(user(admin.getEmail()).roles("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeExists("createProjectForm"))
                .andExpect(model().attributeExists("managerCandidates"))
                .andExpect(model().hasNoErrors())
                .andReturn();

        CreateProjectForm form = (CreateProjectForm) result.getModelAndView().getModel().get("createProjectForm");

        assertThat(form.getJoinPolicy()).isEqualTo(Project.JoinPolicy.INVITE_ONLY);
        assertThat(form.getManagerIds()).isEmpty();
    }

    // 활성 매니저 후보 조회
    @Test
    void createProjectPageDisplaysOnlyActiveManagerCandidates() throws Exception {

        deactivateUser(manager2.getId());

        MvcResult result = mockMvc.perform(get("/admin/projects/new")
                        .with(user(admin.getEmail()).roles("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(model().attributeExists("managerCandidates"))
                .andReturn();

        // 형변환에서 발생하는 unchecked 경고 억제 어노테이션
        @SuppressWarnings("unchecked")
        List<ManagerCandidateDto> candidates =
                (List<ManagerCandidateDto>) result.getModelAndView().getModel().get("managerCandidates");

        assertThat(candidates).extracting(ManagerCandidateDto::id)
                .containsExactlyInAnyOrder(admin.getId(), manager1.getId());
    }

    @Test
    void createProjectPageRendersFormCorrectly() throws Exception {

        MvcResult result = mockMvc.perform(get("/admin/projects/new")
                        .with(user(admin.getEmail()).roles("ADMIN")))
                .andExpect(status().isOk())
                .andReturn();

        String html = result.getResponse().getContentAsString(StandardCharsets.UTF_8);

        assertThat(html)
                .contains("action=\"/admin/projects\"")
                .contains("name=\"_csrf\"")
                .contains("name=\"managerIds\"")
                .contains("<strong>" + manager1.getDisplayName() + "</strong>")
                .contains("<small>" + manager1.getEmail() + "</small>")
                .contains("<small>" + manager2.getEmail() + "</small>")
                .doesNotContain("class=\"field-error\"")
                .doesNotContain("입력 내용을 확인해 주세요.");
    }


    // 프로젝트 이름 누락
    @Test
    void cannotCreateProjectWithBlankName() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();
        params.set("name", "   ");

        mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().is(422))
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeExists("createProjectForm"))
                .andExpect(model().attributeExists("managerCandidates"))
                .andExpect(model().attributeHasFieldErrorCode("createProjectForm", "name", "NotBlank"));

        assertNoProjectDataSaved();
    }

    // 프로젝트 이름 100자 초과
    @Test
    void cannotCreateProjectWithNameLongerThan100Characters() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();
        params.set("name", "a".repeat(101));

        mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().is(422))
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeExists("managerCandidates"))
                .andExpect(model().attributeHasFieldErrorCode("createProjectForm", "name", "Size"));

        assertNoProjectDataSaved();
    }

    // 프로젝트 참여 방식 미선택
    @Test
    void cannotCreateProjectWithoutJoinPolicy() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();
        params.remove("joinPolicy");

        mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().is(422))
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeExists("managerCandidates"))
                .andExpect(model().attributeHasFieldErrorCode("createProjectForm", "joinPolicy", "NotNull"));

        assertNoProjectDataSaved();
    }

    // 프로젝트 매니저 미선택
    @Test
    void cannotCreateProjectWithoutManagers() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();
        params.remove("managerIds");

        mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().is(422))
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeExists("managerCandidates"))
                .andExpect(model().attributeHasFieldErrorCode("createProjectForm", "managerIds", "NotEmpty"));

        assertNoProjectDataSaved();
    }

    // 프로젝트 마감일이 시작일보다 빠름
    @Test
    void cannotCreateProjectWhenDueDateIsBeforeStartDate() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();
        params.set("dueDate", "2026-12-19");

        mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().is(422))
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeExists("managerCandidates"))
                .andExpect(model().attributeHasFieldErrorCode(
                        "createProjectForm",
                        "dueDate",
                        "project.dueDate.invalid"
                ));

        assertNoProjectDataSaved();
    }

    // 존재하지 않는 매니저 지정
    @Test
    void cannotCreateProjectWithNonexistentManager() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();
        params.add("managerIds", Long.toString(Long.MAX_VALUE));

        mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().is(422))
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeExists("createProjectForm"))
                .andExpect(model().attributeExists("managerCandidates"))
                .andExpect(model().attributeHasFieldErrorCode(
                        "createProjectForm",
                        "managerIds",
                        "project.manager.invalid"
                ));

        assertNoProjectDataSaved();
    }

    // 비활성 매니저 지정
    @Test
    void cannotCreateProjectWithInactiveManager() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();
        deactivateUser(manager2.getId());

        mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeExists("createProjectForm"))
                .andExpect(model().attributeExists("managerCandidates"))
                .andExpect(model().attributeHasFieldErrorCode(
                        "createProjectForm",
                        "managerIds",
                        "project.manager.unavailable"
                ));

        assertNoProjectDataSaved();
    }

    // 422 오류 시 기존 폼 데이터 유지
    @Test
    void preservesSubmittedValuesWhenProjectValidationFails() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();
        params.set("name", "DevFlow 프로젝트");
        params.set("description", "프로젝트 생성 테스트");
        params.set("dueDate", "2026-12-19");
        params.set("joinPolicy", "APPLICATION_AND_INVITE");

        MvcResult result = mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().is(422))
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeHasFieldErrorCode(
                        "createProjectForm",
                        "dueDate",
                        "project.dueDate.invalid"
                ))
                .andReturn();

        CreateProjectForm form = (CreateProjectForm) result.getModelAndView().getModel().get("createProjectForm");

        assertThat(form.getName()).isEqualTo("DevFlow 프로젝트");
        assertThat(form.getDescription()).isEqualTo("프로젝트 생성 테스트");
        assertThat(form.getStartDate()).isEqualTo(LocalDate.of(2026, 12, 20));
        assertThat(form.getDueDate()).isEqualTo(LocalDate.of(2026, 12, 19));
        assertThat(form.getJoinPolicy()).isEqualTo(Project.JoinPolicy.APPLICATION_AND_INVITE);
        assertThat(form.getManagerIds()).containsExactlyInAnyOrder(manager1.getId(), manager2.getId());

        assertNoProjectDataSaved();
    }

    // 409 상태 충돌 시 기존 데이터, 최신 값 유지
    @Test
    void preservesFormAndRefreshesCandidatesOnManagerConflict() throws Exception {

        MultiValueMap<String, String> params = createProjectParams();
        params.set("name", "DevFlow 프로젝트");
        params.set("description", "프로젝트 생성 테스트");
        params.set("joinPolicy", "APPLICATION_AND_INVITE");

        deactivateUser(manager2.getId());

        MvcResult result = mockMvc.perform(createProjectRequest(params).with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(view().name("admin/projects/new"))
                .andExpect(model().attributeHasFieldErrorCode(
                        "createProjectForm",
                        "managerIds",
                        "project.manager.unavailable"
                ))
                .andReturn();

        // 제출값 유지
        CreateProjectForm form = (CreateProjectForm) result.getModelAndView().getModel().get("createProjectForm");

        assertThat(form.getName()).isEqualTo("DevFlow 프로젝트");
        assertThat(form.getDescription()).isEqualTo("프로젝트 생성 테스트");
        assertThat(form.getJoinPolicy()).isEqualTo(Project.JoinPolicy.APPLICATION_AND_INVITE);
        // 비활성화 했어도 managerIds에는 그대로 남아있음
        assertThat(form.getManagerIds()).containsExactlyInAnyOrder(manager1.getId(), manager2.getId());

        // 최신 매니저 후보 조회
        @SuppressWarnings("unchecked")
        List<ManagerCandidateDto> candidates =
                (List<ManagerCandidateDto>) result.getModelAndView().getModel().get("managerCandidates");

        assertThat(candidates).extracting(ManagerCandidateDto::id)
                .containsExactlyInAnyOrder(admin.getId(), manager1.getId());

        // 실제 화면 출력
        String html = result.getResponse().getContentAsString(StandardCharsets.UTF_8);

        assertThat(html)
                .contains("선택한 매니저 중 지정할 수 없는 계정이 있습니다.")
                .contains("<small>" + manager1.getEmail() + "</small>")
                .doesNotContain("<small>" + manager2.getEmail() + "</small>");

        assertNoProjectDataSaved();
    }
}
