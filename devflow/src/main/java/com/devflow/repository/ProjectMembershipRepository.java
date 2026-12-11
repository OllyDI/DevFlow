package com.devflow.repository;

import com.devflow.domain.ProjectMembership;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectMembershipRepository extends JpaRepository<ProjectMembership, Long> {

    boolean existsByUser_IdAndStatus(Long userId, ProjectMembership.MembershipStatus status);
}
