package com.securebank.controller;

import com.securebank.dto.account.AccountDto;
import com.securebank.dto.account.AccountSummaryDto;
import com.securebank.dto.account.OpenAccountRequest;
import com.securebank.dto.common.PageResponse;
import com.securebank.dto.transaction.TransactionDto;
import com.securebank.dto.transaction.TransactionFilter;
import com.securebank.entity.enums.TransactionStatus;
import com.securebank.entity.enums.TransactionType;
import com.securebank.security.SecurityUtils;
import com.securebank.service.AccountService;
import com.securebank.service.TransactionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/accounts")
@RequiredArgsConstructor
@Tag(name = "Accounts")
public class AccountController {

    private final AccountService accountService;
    private final TransactionService transactionService;

    @GetMapping
    @Operation(summary = "List my accounts")
    public List<AccountDto> myAccounts() {
        return accountService.getMyAccounts(SecurityUtils.currentUserEmail());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Open a savings or current account, optionally with an opening deposit")
    public AccountDto open(@Valid @RequestBody OpenAccountRequest request) {
        return accountService.openAccount(request, SecurityUtils.currentUserEmail());
    }

    @GetMapping("/summary")
    @Operation(summary = "Dashboard summary: balances, 30-day flows, 6-month cash flow and recent activity")
    public AccountSummaryDto summary() {
        return accountService.getSummary(SecurityUtils.currentUserEmail());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Account details (owner only)")
    public AccountDto get(@PathVariable Long id) {
        return accountService.getMyAccount(id, SecurityUtils.currentUserEmail());
    }

    @GetMapping("/{id}/transactions")
    @Operation(summary = "Paginated, sortable, filterable transaction history")
    public PageResponse<TransactionDto> transactions(
            @PathVariable Long id,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) TransactionType type,
            @RequestParam(required = false) TransactionStatus status,
            @RequestParam(required = false) BigDecimal minAmount,
            @RequestParam(required = false) BigDecimal maxAmount,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 10, sort = "timestamp", direction = Sort.Direction.DESC) Pageable pageable) {
        TransactionFilter filter = new TransactionFilter(from, to, type, status, minAmount, maxAmount, search);
        return transactionService.getHistory(id, filter, pageable, SecurityUtils.currentUserEmail());
    }

    @GetMapping(value = "/{id}/statement", produces = MediaType.APPLICATION_PDF_VALUE)
    @Operation(summary = "Download a PDF statement for a date range")
    public ResponseEntity<byte[]> statement(
            @PathVariable Long id,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        byte[] pdf = transactionService.generateStatement(id, from, to, SecurityUtils.currentUserEmail());
        String filename = "securebank-statement-" + from + "-to-" + to + ".pdf";
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(filename).build().toString())
                .body(pdf);
    }
}
