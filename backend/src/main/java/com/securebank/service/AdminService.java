package com.securebank.service;

import com.securebank.dto.admin.AdminAccountDto;
import com.securebank.dto.admin.AdminOverviewDto;
import com.securebank.dto.admin.AdminTransactionDto;
import com.securebank.dto.admin.AdminUserDto;
import com.securebank.dto.admin.AuditLogDto;
import com.securebank.dto.common.PageResponse;
import com.securebank.entity.enums.AccountStatus;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;

public interface AdminService {

    AdminOverviewDto getOverview();

    PageResponse<AdminUserDto> getUsers(String search, Pageable pageable);

    PageResponse<AdminAccountDto> getAccounts(String search, AccountStatus status, Pageable pageable);

    AdminAccountDto freezeAccount(Long accountId, String adminEmail);

    AdminAccountDto unfreezeAccount(Long accountId, String adminEmail);

    PageResponse<AdminTransactionDto> getTransactions(String search, TransactionType type, TransactionStatus status,
                                                      Pageable pageable);

    PageResponse<AuditLogDto> getAuditLogs(String userEmail, String action, LocalDate from, LocalDate to,
                                           Pageable pageable);
}
