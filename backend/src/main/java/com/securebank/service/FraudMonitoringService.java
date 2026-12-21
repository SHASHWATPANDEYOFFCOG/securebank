package com.securebank.service;

import com.securebank.dto.admin.FraudStatsDto;
import com.securebank.dto.admin.MuleDetectionResult;
import com.securebank.dto.common.PageResponse;
import com.securebank.dto.scam.AccountFlagDto;
import com.securebank.dto.scam.FlagReviewRequest;
import com.securebank.dto.scam.ScamReportDto;
import com.securebank.dto.transfer.HeldTransferDto;
import com.securebank.entity.enums.FlagStatus;
import com.securebank.entity.enums.FlagType;
import com.securebank.entity.enums.HoldStatus;
import org.springframework.data.domain.Pageable;

public interface FraudMonitoringService {

    FraudStatsDto getStats();

    PageResponse<AccountFlagDto> getFlags(FlagStatus status, FlagType type, Pageable pageable);

    /** Confirming a flag freezes the account and rejects transfers still on hold to it. */
    AccountFlagDto reviewFlag(Long flagId, FlagReviewRequest request, String adminEmail);

    PageResponse<HeldTransferDto> getHeldTransfers(HoldStatus status, Pageable pageable);

    HeldTransferDto rejectHeldTransfer(Long holdId, String note, String adminEmail);

    PageResponse<ScamReportDto> getReports(String search, Pageable pageable);

    MuleDetectionResult runMuleDetection(String adminEmail);
}
