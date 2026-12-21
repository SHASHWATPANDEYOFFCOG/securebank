package com.securebank.fraud;

import com.securebank.dto.admin.MuleDetectionResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Runs mule detection every 15 minutes (configurable). */
@Slf4j
@Component
@RequiredArgsConstructor
public class MuleDetectionScheduler {

    private final MuleDetectionService muleDetectionService;

    @Scheduled(fixedRateString = "${securebank.scam-shield.mule-detection-interval-ms:900000}", initialDelay = 60000)
    public void run() {
        MuleDetectionResult result = muleDetectionService.detect();
        log.debug("Mule detection checked {} candidate(s), {} new flag(s)", result.candidatesChecked(), result.newFlags());
    }
}
