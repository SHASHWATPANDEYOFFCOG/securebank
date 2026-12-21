package com.securebank.controller;

import com.securebank.dto.transfer.ConfirmTransferRequest;
import com.securebank.dto.transfer.HeldTransferDto;
import com.securebank.dto.transfer.TransferLimitsDto;
import com.securebank.dto.transfer.TransferOutcome;
import com.securebank.dto.transfer.TransferRequest;
import com.securebank.dto.transfer.TransferResponse;
import com.securebank.security.SecurityUtils;
import com.securebank.service.TransferService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/transfers")
@RequiredArgsConstructor
@Tag(name = "Transfers & Scam Shield")
public class TransferController {

    private final TransferService transferService;

    /**
     * 200 completed; 202 confirmation required or held in cooling-off; 403 blocked (confirmed mule).
     * The body is always a {@link TransferResponse} with the Scam Shield assessment.
     */
    @PostMapping
    @Operation(summary = "Send money. Scam Shield scores the transfer before any money moves.")
    public ResponseEntity<TransferResponse> transfer(@Valid @RequestBody TransferRequest request) {
        TransferResponse response = transferService.transfer(request, SecurityUtils.currentUserEmail());
        return ResponseEntity.status(statusFor(response.outcome())).body(response);
    }

    @GetMapping("/{referenceId}")
    @Operation(summary = "A transfer and its risk assessment (owner only)")
    public TransferResponse get(@PathVariable String referenceId) {
        return transferService.get(referenceId, SecurityUtils.currentUserEmail());
    }

    @PostMapping("/{referenceId}/confirm")
    @Operation(summary = "Step-up confirmation for a medium-risk transfer")
    public TransferResponse confirm(@PathVariable String referenceId, @Valid @RequestBody ConfirmTransferRequest request) {
        return transferService.confirm(referenceId, SecurityUtils.currentUserEmail());
    }

    @PostMapping("/{referenceId}/cancel")
    @Operation(summary = "Cancel a pending or held transfer; held funds are returned immediately")
    public TransferResponse cancel(@PathVariable String referenceId) {
        return transferService.cancel(referenceId, SecurityUtils.currentUserEmail());
    }

    @GetMapping("/held")
    @Operation(summary = "My transfers currently in a cooling-off hold")
    public List<HeldTransferDto> held() {
        return transferService.getMyActiveHolds(SecurityUtils.currentUserEmail());
    }

    @GetMapping("/limits")
    @Operation(summary = "My daily transfer limit and how much of it I have used today")
    public TransferLimitsDto limits() {
        return transferService.getLimits(SecurityUtils.currentUserEmail());
    }

    static HttpStatus statusFor(TransferOutcome outcome) {
        return switch (outcome) {
            case CONFIRMATION_REQUIRED, HELD -> HttpStatus.ACCEPTED;
            case BLOCKED -> HttpStatus.FORBIDDEN;
            default -> HttpStatus.OK;
        };
    }
}
