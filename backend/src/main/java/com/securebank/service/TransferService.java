package com.securebank.service;

import com.securebank.dto.transfer.HeldTransferDto;
import com.securebank.dto.transfer.TransferLimitsDto;
import com.securebank.dto.transfer.TransferRequest;
import com.securebank.dto.transfer.TransferResponse;

import java.util.List;

public interface TransferService {

    /** Validates, scores with Scam Shield and then completes, pends, holds or blocks the transfer. */
    TransferResponse transfer(TransferRequest request, String email);

    /** Step-up confirmation for a medium-risk transfer. */
    TransferResponse confirm(String referenceId, String email);

    /** Cancels a pending (medium-risk) or held (high-risk) transfer. */
    TransferResponse cancel(String referenceId, String email);

    TransferResponse get(String referenceId, String email);

    List<HeldTransferDto> getMyActiveHolds(String email);

    TransferLimitsDto getLimits(String email);
}
