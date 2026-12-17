package com.devflow.repository;

import com.devflow.domain.GlobalRoleHistory;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GlobalRoleHistoryRepository extends JpaRepository<GlobalRoleHistory, Long> {
    boolean existsByAction(GlobalRoleHistory.Action action);
    long countByAction(GlobalRoleHistory.Action action);
}
