package com.devflow.repository;

import com.devflow.domain.ProjectMembershipHistory;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectMembershipHistoryRepository extends JpaRepository<ProjectMembershipHistory, Long> {

    long countByMembership_IdAndAction(Long membershipId, ProjectMembershipHistory.Action action);
}
