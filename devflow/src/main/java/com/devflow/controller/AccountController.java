package com.devflow.controller;

import com.devflow.dto.LoginForm;
import com.devflow.dto.SignupForm;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Slf4j
@Controller
public class AccountController {

    @GetMapping("/login")
    public String login() {
        return "account/login";
    }


    @GetMapping("/signup")
    public String signupForm(Model model) {
        model.addAttribute("signupForm", new SignupForm());
        return "account/signup";
    }

    @PostMapping("signup")
    public String signup(@Validated @ModelAttribute("signupForm") SignupForm signupForm, BindingResult bindingResult, HttpServletResponse response, RedirectAttributes redirectAttributes) {

        if (signupForm.getPassword() != null && signupForm.getPasswordConfirmation() != null) {
            if (!signupForm.getPassword().equals(signupForm.getPasswordConfirmation())) {
                bindingResult.rejectValue("passwordConfirmation", "error.passwordConfirmation", "비밀번호가 일치하지 않습니다.");
            }
        }

        if (bindingResult.hasErrors()) {
            response.setStatus(HttpServletResponse.SC_UNPROCESSABLE_CONTENT);
            return "account/signup";
        }

        LoginForm user = new LoginForm();
        user.setEmail(signupForm.getEmail());
        redirectAttributes.addAttribute("user", user);

        return "redirect:/login";
    }
}
