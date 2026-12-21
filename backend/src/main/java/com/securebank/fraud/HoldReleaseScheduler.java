package com.securebank.fraud;

import com.securebank.entity.enums.HoldStatus;
import com.securebank.repository.HeldTransferRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.util.List;

/** Releases cooling-off holds whose window has ended, and expires unanswered medium-risk confirmations. */
@Slf4j
@Component
@RequiredArgsConstructor
public class HoldReleaseScheduler {

    private final HeldTransferRepository heldTransferRepository;
    private final HoldProcessor holdProcessor;
    private final Clock clock;

    @Scheduled(fixedDelayString = "${securebank.scam-shield.hold-release-interval-ms:30000}", initialDelay = 15000)
    public void run() {
        releaseExpiredHolds();
        int expired = holdProcessor.expirePendingConfirmations();
        if (expired > 0) {
            log.info("Expired {} unconfirmed medium-risk transfer(s)", expired);
        }
    }

    /** @return number of holds released to their receivers */
    public int releaseExpiredHolds() {
        List<Long> due = heldTransferRepository.findIdsByStatusAndHoldUntilBefore(HoldStatus.HELD, clock.instant());
        int released = 0;
        for (Long id : due) {
            try {
                if (holdProcessor.releaseIfDue(id)) {
                    released++;
                }
            } catch (RuntimeException ex) {
                log.warn("Could not release hold {}: {}. Will retry on the next run.", id, ex.getMessage());
            }
        }
        if (!due.isEmpty()) {
            log.info("Processed {} expired hold(s), released {}", due.size(), released);
        }
        return released;
    }
}
