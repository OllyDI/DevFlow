package com.devflow.service;

import com.devflow.domain.User;
import com.devflow.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Service
public class AccountService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AccountService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public String signUp(String email, String password, String displayName) {

        String normalizedEmail = email.strip().toLowerCase(Locale.ROOT);

        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new DuplicateEmailException();
        }

        String passwordHash = passwordEncoder.encode(password);
        User user = new User(normalizedEmail, passwordHash, displayName.strip());

        return userRepository.save(user).getEmail();
    }

    public static class DuplicateEmailException extends RuntimeException {}
}
