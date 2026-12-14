package com.devflow.domain;

import jakarta.persistence.*;
import lombok.Getter;

import java.time.Instant;

@Entity
@Table(name = "users")
public class User {

    @Getter
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Getter
    @Column(length = 254, unique = true)
    private String email;

    @Getter
    @Column(name = "password_hash", length = 255)
    private String passwordHash;

    @Getter
    @Column(name = "display_name", nullable = false, length = 80)
    private String displayName;

    @Getter
    @Enumerated(EnumType.STRING)
    @Column(name = "global_role", nullable = false, length = 16)
    private GlobalRole globalRole;

    @Getter
    @Enumerated(EnumType.STRING)
    @Column(name = "account_status", nullable = false, length = 16)
    private AccountStatus accountStatus;

    @Column(name = "session_version", nullable = false)
    private long sessionVersion;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "deleted_by")
    private User deletedBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected User() {
    }

    public User(String email, String passwordHash, String displayName) {
        this.email = email;
        this.passwordHash = passwordHash;
        this.displayName = displayName;
        this.globalRole = GlobalRole.USER;
        this.accountStatus = AccountStatus.ACTIVE;
        this.sessionVersion = 0;

        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    public enum GlobalRole {
        USER, ADMIN
    }

    public enum AccountStatus {
        ACTIVE, INACTIVE, DELETED
    }

    public static User createAdmin(String email, String passwordHash, String displayName) {
        User admin = new User(email, passwordHash, displayName);
        admin.globalRole = GlobalRole.ADMIN;
        return admin;
    }

}
