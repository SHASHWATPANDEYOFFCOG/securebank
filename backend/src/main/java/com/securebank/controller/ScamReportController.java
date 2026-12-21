package com.securebank.controller;

import com.securebank.dto.scam.ScamReportDto;
import com.securebank.dto.scam.ScamReportRequest;
import com.securebank.dto.scam.ScamReportResult;
import com.securebank.security.SecurityUtils;
import com.securebank.service.ScamReportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/scam-reports")
@RequiredArgsConstructor
@Tag(name = "Scam reports")
public class ScamReportController {

    private final ScamReportService scamReportService;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Report an account as a scam. Three reports from different customers flag the account.")
    public ScamReportResult report(@Valid @RequestBody ScamReportRequest request) {
        return scamReportService.report(request, SecurityUtils.currentUserEmail());
    }

    @GetMapping("/mine")
    @Operation(summary = "Reports I have submitted")
    public List<ScamReportDto> mine() {
        return scamReportService.getMyReports(SecurityUtils.currentUserEmail());
    }
}
