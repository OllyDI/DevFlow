package com.devflow.repository;

import com.devflow.domain.ProjectMembership;
import com.devflow.domain.User;
import com.devflow.dto.ProjectManagerNameDto;
import com.devflow.dto.ProjectMemberCountDto;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface ProjectMembershipRepository extends JpaRepository<ProjectMembership, Long> {

    boolean existsByUser_IdAndStatus(Long userId, ProjectMembership.MembershipStatus status);


    // 프로젝트 별 활성 매니저 조회
    @Query("""
        select new com.devflow.dto.ProjectManagerNameDto(pm.project.id, u.displayName)
        from ProjectMembership pm
        join pm.user u
        where pm.project.id in :projectIds
          and pm.status = :membershipStatus
          and pm.projectRole = :projectRole
          and u.accountStatus = :accountStatus
        order by pm.project.id asc, u.displayName asc, u.id asc
        """)
    List<ProjectManagerNameDto> findActiveManagerNames(
            @Param("projectIds") Collection<Long> projectIds,
            @Param("membershipStatus") ProjectMembership.MembershipStatus membershipStatus,
            @Param("projectRole") ProjectMembership.ProjectRole projectRole,
            @Param("accountStatus") User.AccountStatus accountStatus
    );

    // 프로젝트 별 활성 참여 인원 합 조회
    @Query("""
        select new com.devflow.dto.ProjectMemberCountDto(pm.project.id, count(pm))
        from ProjectMembership pm
        join pm.user u
        where pm.project.id in :projectIds
          and pm.status = :membershipStatus
          and u.accountStatus = :accountStatus
        group by pm.project.id
        """)
    List<ProjectMemberCountDto> countActiveMembersByProjectIds(
            @Param("projectIds") Collection<Long> projectIds,
            @Param("membershipStatus") ProjectMembership.MembershipStatus membershipStatus,
            @Param("accountStatus") User.AccountStatus accountStatus
    );
}
