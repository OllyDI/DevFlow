package com.devflow.controller;

import com.devflow.domain.Project;
import com.devflow.dto.CreateProjectForm;
import com.devflow.repository.UserRepository;
import com.devflow.service.ProjectService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.servlet.view.RedirectView;

import java.security.Principal;

@Controller
@RequestMapping("/admin/projects")
public class AdminProjectController {

    private final ProjectService projectService;
    private final UserRepository userRepository;

    public AdminProjectController(ProjectService projectService, UserRepository userRepository) {
        this.projectService = projectService;
        this.userRepository = userRepository;
    }

    @GetMapping("/new")
    public String createProjectForm(Model model) {

        CreateProjectForm form = new CreateProjectForm();
        form.setJoinPolicy(Project.JoinPolicy.INVITE_ONLY);

        model.addAttribute("createProjectForm", form);
        model.addAttribute("managerCandidates", projectService.getManagerCandidates());

        return "admin/projects/new";
    }

    @PostMapping
    public ModelAndView createProject(@Validated @ModelAttribute("createProjectForm") CreateProjectForm form,
                                      BindingResult bindingResult, Principal principal, RedirectAttributes redirectAttributes) {

        if (form.getStartDate() != null && form.getDueDate() != null
            && form.getDueDate().isBefore(form.getStartDate())) {

            bindingResult.rejectValue("dueDate", "project.dueDate.invalid",
                    "마감일은 시작일보다 빠를 수 없습니다.");
        }

        if (bindingResult.hasErrors()) {
            return createProjectErrorView(HttpStatus.UNPROCESSABLE_CONTENT);
        }

        Long adminId = userRepository.findIdByEmail(principal.getName()).orElseThrow(() ->
                new AccessDeniedException("로그인 계정을 찾을 수 없습니다."));

        try {
            projectService.createProject(adminId, form);

        } catch (ProjectService.InvalidManagerException e) {
            bindingResult.rejectValue("managerIds", "project.manager.invalid", e.getMessage());

            return createProjectErrorView(HttpStatus.UNPROCESSABLE_CONTENT);

        } catch (ProjectService.ManagerUnavailableException e) {
            bindingResult.rejectValue("managerIds", "project.manager.unavailable", e.getMessage());

            return createProjectErrorView( HttpStatus.CONFLICT);
        }

        redirectAttributes.addFlashAttribute("successMessage", "프로젝트가 생성되었습니다.");
        RedirectView redirect = new RedirectView("/admin/projects", true);
        redirect.setStatusCode(HttpStatus.SEE_OTHER);

        return new ModelAndView(redirect);
    }


    private ModelAndView createProjectErrorView(HttpStatus status) {

        ModelAndView view = new ModelAndView("admin/projects/new");
        view.setStatus(status);
        view.addObject("managerCandidates", projectService.getManagerCandidates());

        return view;
    }
}
