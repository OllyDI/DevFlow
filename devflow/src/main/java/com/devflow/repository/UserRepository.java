package com.devflow.repository;

import com.devflow.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    boolean existsByEmail(String email);
    Optional<User> findByEmail(String email);
    boolean existsByGlobalRole(User.GlobalRole globalRole);
    long countByGlobalRole(User.GlobalRole globalRole);
}
