package com.securebank.entity;

import com.securebank.entity.enums.Role;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "users", uniqueConstraints = @UniqueConstraint(name = "uk_users_email", columnNames = "email"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String fullName;

    @Column(nullable = false, length = 160)
    private String email;

    @Column(nullable = false)
    private String password;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role role;

    @Column(nullable = false)
    private Instant createdAt;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;

    /** Last password change; feeds the RECENT_SECURITY_CHANGE fraud rule. */
    private Instant passwordChangedAt;

    /** IANA zone used by the ODD_HOURS rule. */
    @Builder.Default
    @Column(nullable = false, length = 40)
    private String timeZone = "Asia/Kolkata";

    /** Set when the customer pressed Panic Freeze; cleared when they unfreeze. */
    private Instant panicFrozenAt;
}
