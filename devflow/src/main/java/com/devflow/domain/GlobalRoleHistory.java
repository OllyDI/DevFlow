package com.devflow.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "global_role_histories")
public class GlobalRoleHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "actor_id")
    private User actor;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "target_user_id", nullable = false)
    private User targetUser;

    @Enumerated(EnumType.STRING)
    @Column(name = "previous_role", length = 16)
    private User.GlobalRole previousRole;

    @Enumerated(EnumType.STRING)
    @Column(name = "new_role", nullable = false, length = 16)
    private User.GlobalRole newRole;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private Action action;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    protected GlobalRoleHistory() {
    }

    private GlobalRoleHistory(User actor, User targetUser, User.GlobalRole previousRole, User.GlobalRole newRole, Action action) {
        this.actor = actor;
        this.targetUser = targetUser;
        this.previousRole = previousRole;
        this.newRole = newRole;
        this.action = action;

        this.createdAt = Instant.now();
    }

    public enum Action {
        BOOTSTRAP, GRANT, REVOKE
    }

    public static GlobalRoleHistory bootstrap(User targetUser) {
        return new GlobalRoleHistory(
                null,
                targetUser,
                null,
                User.GlobalRole.ADMIN,
                Action.BOOTSTRAP
        );
    }
}
