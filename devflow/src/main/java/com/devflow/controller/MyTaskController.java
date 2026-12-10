package com.devflow.controller;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class MyTaskController {

    @GetMapping("/my/tasks")
    public String myTasks(Model model) {

        model.addAttribute("tempProjects", false);

        return "tasks/my-tasks";
    }
}
