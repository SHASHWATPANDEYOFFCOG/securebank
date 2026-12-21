package com.securebank.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "audit_logs", indexes = {
        @Index(name = "idx_audit_user", columnList = "userEmail"),
        @Index(name = "idx_audit_time", columnList = "timestamp")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 160)
    private String userEmail;

    @Column(nullable = false, length = 60)
    private String action;

    @Column(length = 60)
    private String entityType;

    @Column(length = 60)
    private String entityId;

    @Column(length = 1000)
    private String details;

    @Column(length = 64)
    private String ipAddress;

    @Column(nullable = false)
    private Instant timestamp;
}
