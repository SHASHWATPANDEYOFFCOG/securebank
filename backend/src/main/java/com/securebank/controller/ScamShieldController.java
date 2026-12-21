package com.securebank.controller;

import com.securebank.dto.scamshield.RiskPolicyDto;
import com.securebank.dto.scamshield.ScamShieldSummaryDto;
import com.securebank.security.SecurityUtils;
import com.securebank.service.ScamShieldService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/scam-shield")
@RequiredArgsConstructor
@Tag(name = "Scam Shield")
public class ScamShieldController {

    private final ScamShieldService scamShieldService;

    @GetMapping("/summary")
    @Operation(summary = "My Scam Shield activity: assessments by level, holds, scams prevented, recent assessments")
    public ScamShieldSummaryDto summary() {
        return scamShieldService.getSummary(SecurityUtils.currentUserEmail());
    }

    @GetMapping("/policy")
    @Operation(summary = "Active fraud rules, their weights and the risk-level thresholds")
    public RiskPolicyDto policy() {
        return scamShieldService.getPolicy();
    }
}
