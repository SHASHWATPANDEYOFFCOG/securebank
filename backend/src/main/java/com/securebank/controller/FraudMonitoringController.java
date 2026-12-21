package com.securebank.controller;

import com.securebank.dto.admin.FraudStatsDto;
import com.securebank.dto.admin.MuleDetectionResult;
import com.securebank.dto.common.PageResponse;
import com.securebank.dto.scam.AccountFlagDto;
import com.securebank.dto.scam.FlagReviewRequest;
import com.securebank.dto.scam.RejectHoldRequest;
import com.securebank.dto.scam.ScamReportDto;
import com.securebank.dto.transfer.HeldTransferDto;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import com.securebank.entity.enums.HoldStatus;
import com.securebank.security.SecurityUtils;
import com.securebank.service.FraudMonitoringService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/fraud")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin: fraud monitoring")
public class FraudMonitoringController {

    private final FraudMonitoringService fraudMonitoringService;

    @GetMapping("/stats")
    @Operation(summary = "Fraud dashboard metrics")
    public FraudStatsDto stats() {
        return fraudMonitoringService.getStats();
    }

    @GetMapping("/flags")
    @Operation(summary = "Flagged accounts")
    public PageResponse<AccountFlagDto> flags(@RequestParam(required = false) FlagStatus status,
                                              @RequestParam(required = false) FlagType type,
                                              @PageableDefault(size = 10) Pageable pageable) {
        return fraudMonitoringService.getFlags(status, type, pageable);
    }

    @PatchMapping("/flags/{id}")
    @Operation(summary = "Confirm (freezes the account) or dismiss a flag")
    public AccountFlagDto review(@PathVariable Long id, @Valid @RequestBody FlagReviewRequest request) {
        return fraudMonitoringService.reviewFlag(id, request, SecurityUtils.currentUserEmail());
    }

    @GetMapping("/held-transfers")
    @Operation(summary = "Held transfers queue")
    public PageResponse<HeldTransferDto> held(@RequestParam(required = false) HoldStatus status,
                                              @PageableDefault(size = 10) Pageable pageable) {
        return fraudMonitoringService.getHeldTransfers(status, pageable);
    }

    @PatchMapping("/held-transfers/{id}/reject")
    @Operation(summary = "Reject a held transfer and return the funds to the sender")
    public HeldTransferDto reject(@PathVariable Long id, @Valid @RequestBody(required = false) RejectHoldRequest request) {
        return fraudMonitoringService.rejectHeldTransfer(id, request == null ? null : request.note(),
                SecurityUtils.currentUserEmail());
    }

    @GetMapping("/reports")
    @Operation(summary = "Community scam reports")
    public PageResponse<ScamReportDto> reports(@RequestParam(required = false) String search,
                                               @PageableDefault(size = 10) Pageable pageable) {
        return fraudMonitoringService.getReports(search, pageable);
    }

    @PostMapping("/mule-detection/run")
    @Operation(summary = "Run mule detection now (it also runs every 15 minutes)")
    public MuleDetectionResult runMuleDetection() {
        return fraudMonitoringService.runMuleDetection(SecurityUtils.currentUserEmail());
    }
}
