package com.devflow.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class myTaskController {

    @GetMapping("/my/tasks")
    public String index() {
        return "tasks/my-tasks";
    }
}
