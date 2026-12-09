package com.devflow.service;

import com.devflow.domain.User;
import com.devflow.repository.UserRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.Locale;

/**
 * 스프링에서 제공하는 UserDetailsService 인터페이스를 상속 받아서 사용
 * 로그인을 시도하면 SecurityConfig에서 POST /login form을 처리 -> 현재 클래스를 호출
 */
@Service
public class UserLoginService implements UserDetailsService {

    private final UserRepository userRepository;

    public UserLoginService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String email) {

        String normalizedEmail = email.strip().toLowerCase(Locale.ROOT);

        User account = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new UsernameNotFoundException("계정을 찾을 수 없습니다."));

        return org.springframework.security.core.userdetails.User
                .withUsername(account.getEmail())
                .password(account.getPasswordHash())
                .roles(account.getGlobalRole().name())
                .disabled(account.getAccountStatus() != User.AccountStatus.ACTIVE)
                .build();
    }
}
