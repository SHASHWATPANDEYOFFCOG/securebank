package com.securebank.service;

import com.securebank.dto.common.PageResponse;
import com.securebank.dto.transaction.TransactionDto;
import com.securebank.dto.transaction.TransactionFilter;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;

public interface TransactionService {

    PageResponse<TransactionDto> getHistory(Long accountId, TransactionFilter filter, Pageable pageable, String email);

    byte[] generateStatement(Long accountId, LocalDate from, LocalDate to, String email);
}
