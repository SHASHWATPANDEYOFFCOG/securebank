package com.securebank.service;

import com.securebank.dto.account.AccountDto;
import com.securebank.dto.account.AccountSummaryDto;
import com.securebank.dto.account.OpenAccountRequest;
import com.securebank.entity.Account;

import java.util.List;

public interface AccountService {

    AccountDto openAccount(OpenAccountRequest request, String email);

    List<AccountDto> getMyAccounts(String email);

    AccountDto getMyAccount(Long accountId, String email);

    AccountSummaryDto getSummary(String email);

    /** Loads an account and verifies the caller owns it. Ownership is enforced here, not in the UI. */
    Account requireOwnedAccount(Long accountId, String email);
}
