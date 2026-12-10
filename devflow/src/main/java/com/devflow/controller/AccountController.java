package com.devflow.controller;

import com.devflow.dto.SignupForm;
import com.devflow.service.AccountService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.NonNull;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import org.springframework.web.servlet.view.RedirectView;

@Slf4j
@Controller
public class AccountController {

    private final AccountService accountService;

    public AccountController(AccountService accountService) {
        this.accountService = accountService;
    }

    @GetMapping("/login")
    public String login(HttpServletRequest request, Model model) {

        HttpSession session = request.getSession(false);

        if (session != null && request.getParameter("error") != null) {
            model.addAttribute("failedEmail", session.getAttribute("failedEmail"));
            session.removeAttribute("failedEmail");
        }

        return "account/login";
    }


    @GetMapping("/signup")
    public String signupForm(Model model) {
        model.addAttribute("signupForm", new SignupForm());
        return "account/signup";
    }

    @PostMapping("/signup")
    public ModelAndView signup(@Validated @ModelAttribute("signupForm") SignupForm signupForm, BindingResult bindingResult, RedirectAttributes redirectAttributes) {

        if (signupForm.getPassword() != null && signupForm.getPasswordConfirmation() != null) {
            if (!signupForm.getPassword().equals(signupForm.getPasswordConfirmation())) {
                bindingResult.rejectValue("passwordConfirmation", "error.passwordConfirmation", "비밀번호가 일치하지 않습니다.");
            }
        }

        if (bindingResult.hasErrors()) {
            return signupErrorView();
        }

        String email = signupForm.getEmail();
        String password = signupForm.getPassword();
        String displayName = signupForm.getDisplayName();
        String signupEmail = "";

        try {
            signupEmail = accountService.signUp(email, password, displayName);
        } catch (AccountService.DuplicateEmailException e) {
            bindingResult.rejectValue("email", "signup.email.unavailable", "입력한 이메일로 가입할 수 없습니다.");
        }

        if (bindingResult.hasErrors()) {
            return signupErrorView();
        }

        // 검증 성공
        redirectAttributes.addFlashAttribute("signupEmail", signupEmail);

        RedirectView redirect = new RedirectView("/login", true);
        redirect.setStatusCode(HttpStatus.SEE_OTHER);
        return new ModelAndView(redirect);
    }

    private ModelAndView signupErrorView() {
        ModelAndView view = new ModelAndView("account/signup");
        view.setStatus(HttpStatus.UNPROCESSABLE_CONTENT);
        return view;
    }

}
