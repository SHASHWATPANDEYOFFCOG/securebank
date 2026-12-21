package com.securebank.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** One fraud rule that fired for a transfer, with the plain-language reason shown to the customer. */
@Embeddable
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class TriggeredRule {

    @Column(name = "rule_code", nullable = false, length = 40)
    private String code;

    @Column(name = "rule_score", nullable = false)
    private int score;

    @Column(name = "rule_reason", nullable = false, length = 255)
    private String reason;
}
