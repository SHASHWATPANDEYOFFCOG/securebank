package com.securebank.controller;

import com.securebank.dto.admin.AdminAccountDto;
import com.securebank.dto.admin.AdminOverviewDto;
import com.securebank.dto.admin.AdminTransactionDto;
import com.securebank.dto.admin.AdminUserDto;
import com.securebank.dto.admin.AuditLogDto;
import com.securebank.dto.common.PageResponse;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;
import com.securebank.security.SecurityUtils;
import com.securebank.service.AdminService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin")
public class AdminController {

    private final AdminService adminService;

    @GetMapping("/overview")
    @Operation(summary = "Bank-wide totals")
    public AdminOverviewDto overview() {
        return adminService.getOverview();
    }

    @GetMapping("/users")
    @Operation(summary = "Users, paginated and searchable by name or email")
    public PageResponse<AdminUserDto> users(@RequestParam(required = false) String search,
                                            @PageableDefault(size = 10) Pageable pageable) {
        return adminService.getUsers(search, pageable);
    }

    @GetMapping("/accounts")
    @Operation(summary = "Accounts, paginated and searchable by number, owner name or email")
    public PageResponse<AdminAccountDto> accounts(@RequestParam(required = false) String search,
                                                  @RequestParam(required = false) AccountStatus status,
                                                  @PageableDefault(size = 10) Pageable pageable) {
        return adminService.getAccounts(search, status, pageable);
    }

    @PatchMapping("/accounts/{id}/freeze")
    @Operation(summary = "Freeze an account")
    public AdminAccountDto freeze(@PathVariable Long id) {
        return adminService.freezeAccount(id, SecurityUtils.currentUserEmail());
    }

    @PatchMapping("/accounts/{id}/unfreeze")
    @Operation(summary = "Unfreeze an account")
    public AdminAccountDto unfreeze(@PathVariable Long id) {
        return adminService.unfreezeAccount(id, SecurityUtils.currentUserEmail());
    }

    @GetMapping("/transactions")
    @Operation(summary = "All transactions with risk scores")
    public PageResponse<AdminTransactionDto> transactions(@RequestParam(required = false) String search,
                                                          @RequestParam(required = false) TransactionType type,
                                                          @RequestParam(required = false) TransactionStatus status,
                                                          @PageableDefault(size = 10) Pageable pageable) {
        return adminService.getTransactions(search, type, status, pageable);
    }

    @GetMapping("/audit-logs")
    @Operation(summary = "Audit logs filtered by user, action and date range")
    public PageResponse<AuditLogDto> auditLogs(
            @RequestParam(required = false) String userEmail,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @PageableDefault(size = 20) Pageable pageable) {
        return adminService.getAuditLogs(userEmail, action, from, to, pageable);
    }
}
