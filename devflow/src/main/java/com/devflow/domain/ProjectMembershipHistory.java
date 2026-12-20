package com.devflow.domain;

import jakarta.persistence.*;
import lombok.Getter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import tools.jackson.databind.JsonNode;

import java.time.Instant;

@Entity
@Getter
@Table(name = "project_membership_histories")
public class ProjectMembershipHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "membership_id", nullable = false)
    private ProjectMembership membership;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "actor_id")
    private User actor;

    @Enumerated(EnumType.STRING)
    @Column(name = "action", nullable = false, length = 32)
    private Action action;

    @Enumerated(EnumType.STRING)
    @Column(name = "old_role", length = 24)
    private ProjectMembership.ProjectRole oldRole;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_role", length = 24)
    private ProjectMembership.ProjectRole newRole;

    // 해당 필드 JSON 타입 처리 어노테이션
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "details")
    private JsonNode details;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ProjectMembershipHistory() {
    }

    private ProjectMembershipHistory(
            ProjectMembership membership,
            User actor,
            Action action,
            ProjectMembership.ProjectRole oldRole,
            ProjectMembership.ProjectRole newRole,
            JsonNode details
    ) {
        this.membership = membership;
        this.actor = actor;
        this.action = action;
        this.oldRole = oldRole;
        this.newRole = newRole;
        this.details = details;

        this.createdAt = Instant.now();
    }

    public enum Action {
        MANAGER_ASSIGNED,
        MANAGER_REVOKED,
        JOIN_APPROVED,
        INVITATION_ACCEPTED,
        DEACTIVATED,
        REACTIVATED
    }

    // 모순 데이터 저장 방지를 위한 초기 매니저 지정 전용 메서드
    public static ProjectMembershipHistory initialManagerAssigned(ProjectMembership membership, User actor) {

        if (membership == null) {
            throw new IllegalArgumentException("멤버십이 필요합니다.");
        }

        if (membership.getProjectRole()
                != ProjectMembership.ProjectRole.PROJECT_MANAGER
                || membership.getStatus()
                != ProjectMembership.MembershipStatus.ACTIVE
                || membership.getRoleBeforeManager() != null
        ) {
            throw new IllegalArgumentException("초기 매니저 멤버십이 아닙니다.");
        }

        if (actor == null) {
            throw new IllegalArgumentException("매니저 지정 행위자가 필요합니다.");
        }

        return new ProjectMembershipHistory(
                membership,
                actor,
                Action.MANAGER_ASSIGNED,
                null,
                ProjectMembership.ProjectRole.PROJECT_MANAGER,
                null
        );
    }
}
