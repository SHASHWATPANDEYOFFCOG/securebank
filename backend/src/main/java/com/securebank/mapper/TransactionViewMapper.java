package com.securebank.mapper;

import com.securebank.dto.admin.AdminTransactionDto;
import com.securebank.dto.transaction.TransactionDto;
import com.securebank.entity.Account;
import com.securebank.entity.RiskAssessment;
import com.securebank.entity.Transaction;
import com.securebank.util.MaskingUtils;
import org.springframework.stereotype.Component;

import java.util.Set;

/**
 * Maps a transaction to a customer's point of view. This depends on which accounts the viewer owns,
 * so it is written by hand rather than generated.
 */
@Component
public class TransactionViewMapper {

    public TransactionDto toCustomerView(Transaction tx, Set<Long> viewerAccountIds, RiskAssessment risk) {
        Account from = tx.getFromAccount();
        Account to = tx.getToAccount();
        boolean fromMine = from != null && viewerAccountIds.contains(from.getId());
        boolean toMine = to != null && viewerAccountIds.contains(to.getId());

        String direction;
        Account counterparty;
        if (fromMine && toMine) {
            direction = "INTERNAL";
            counterparty = to;
        } else if (fromMine) {
            direction = "DEBIT";
            counterparty = to;
        } else {
            direction = "CREDIT";
            counterparty = from;
        }

        String counterpartyName = counterparty == null ? describeSystem(tx) : counterparty.getOwner().getFullName();
        String counterpartyAccount = counterparty == null ? null : MaskingUtils.maskAccountNumber(counterparty.getAccountNumber());

        return new TransactionDto(
                tx.getId(),
                tx.getReferenceId(),
                tx.getType(),
                tx.getStatus(),
                direction,
                tx.getAmount(),
                tx.getDescription(),
                counterpartyName,
                counterpartyAccount,
                from == null ? null : MaskingUtils.maskAccountNumber(from.getAccountNumber()),
                to == null ? null : MaskingUtils.maskAccountNumber(to.getAccountNumber()),
                tx.getTimestamp(),
                risk == null ? null : risk.getRiskLevel(),
                risk == null ? null : risk.getRiskScore(),
                tx.getFailureReason());
    }

    public AdminTransactionDto toAdminView(Transaction tx, RiskAssessment risk) {
        Account from = tx.getFromAccount();
        Account to = tx.getToAccount();
        return new AdminTransactionDto(
                tx.getId(),
                tx.getReferenceId(),
                tx.getType(),
                tx.getStatus(),
                tx.getAmount(),
                from == null ? null : from.getAccountNumber(),
                from == null ? null : from.getOwner().getFullName(),
                to == null ? null : to.getAccountNumber(),
                to == null ? null : to.getOwner().getFullName(),
                tx.getDescription(),
                tx.getTimestamp(),
                risk == null ? null : risk.getRiskLevel(),
                risk == null ? null : risk.getRiskScore());
    }

    private String describeSystem(Transaction tx) {
        return switch (tx.getType()) {
            case DEPOSIT -> "Cash deposit";
            case WITHDRAWAL -> "Cash withdrawal";
            case TRANSFER -> "SecureBank";
        };
    }
}
