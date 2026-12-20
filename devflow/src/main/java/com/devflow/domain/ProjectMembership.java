package com.devflow.domain;

import jakarta.persistence.*;
import lombok.Getter;

import java.time.Instant;

@Entity
@Getter
@Table(name = "project_memberships")
public class ProjectMembership {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;


    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id", nullable = false)
    private Project project;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;


    @Enumerated(EnumType.STRING)
    @Column(name = "project_role", nullable = false, length = 24)
    private ProjectRole projectRole;

    @Enumerated(EnumType.STRING)
    @Column(name = "role_before_manager", length = 24)
    private ProjectRole roleBeforeManager;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 16)
    private MembershipStatus status;


    @Column(name = "joined_at", nullable = false)
    private Instant joinedAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    protected ProjectMembership() {
    }

    private ProjectMembership(Project project, User user, ProjectRole projectRole) {
        this.project = project;
        this.user = user;
        this.projectRole = projectRole;

        this.status = MembershipStatus.ACTIVE;

        this.joinedAt = Instant.now();
    }

    public static ProjectMembership createParticipant(Project project, User user) {
        return new ProjectMembership(project, user, ProjectRole.PARTICIPANT);
    }

    public static ProjectMembership createManager(Project project, User user) {
        return new ProjectMembership(project, user, ProjectRole.PROJECT_MANAGER);
    }

    public enum ProjectRole {
        PARTICIPANT, PROJECT_MANAGER
    }

    public enum MembershipStatus {
        ACTIVE, INACTIVE
    }
}
