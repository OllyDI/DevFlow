package com.devflow.controller;

import com.devflow.domain.ProjectMembership;
import com.devflow.domain.User;
import com.devflow.repository.ProjectMembershipRepository;
import com.devflow.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.server.ResponseStatusException;

import java.security.Principal;

@Controller
public class MyTaskController {

    private final UserRepository userRepository;
    private final ProjectMembershipRepository membershipRepository;


    public MyTaskController(UserRepository userRepository, ProjectMembershipRepository projectMembershipRepository) {
        this.userRepository = userRepository;
        this.membershipRepository = projectMembershipRepository;
    }

    @GetMapping("/my/tasks")
    public String myTasks(Principal principal, Model model) {

        Long userId = userRepository.findByEmail(principal.getName())
                .map(User::getId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.FORBIDDEN, "로그인 계정을 찾을 수 없습니다."));

        boolean hasProjects = membershipRepository.existsByUser_IdAndStatus(userId, ProjectMembership.MembershipStatus.ACTIVE);

        model.addAttribute("hasProjects", hasProjects);

        return "tasks/my-tasks";
    }
}
