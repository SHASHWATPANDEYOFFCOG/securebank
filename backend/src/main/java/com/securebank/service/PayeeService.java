package com.securebank.service;

import com.securebank.dto.payee.AddPayeeRequest;
import com.securebank.dto.payee.PayeeDto;
import com.securebank.dto.payee.PayeeLookupResponse;

import java.util.List;

public interface PayeeService {

    List<PayeeDto> getMyPayees(String email);

    PayeeLookupResponse lookup(String accountNumber, String email);

    PayeeDto addPayee(AddPayeeRequest request, String email);

    void removePayee(Long payeeId, String email);
}
