# SecureBank: 3-minute demo script

A walkthrough for an interview or hackathon pitch. It uses the seeded demo data (see [README](README.md#demo-credentials)).

**Opening line (15 s):**
> "Indian banks lose thousands of crores a year to digital-arrest, fake-job and KYC scams. Once the victim presses Send, the money is gone. SecureBank's Scam Shield stops the scam *before* the money leaves, and stays out of the way for normal payments."

---

## 1. A normal payment has no friction (30 s)

1. Log in as **priya@securebank.dev / Customer@123**.
2. Go to **Transfers**, choose a payee Priya has paid many times, and send **₹500**.
3. The transfer completes instantly.

> "Safe customers never notice Scam Shield. The engine scored this as LOW risk in milliseconds, and the assessment is still saved for audit."

## 2. A new payee and a large amount give a warning (40 s)

1. Go to **Payees** and add a new account number. Show the masked verified name (`R****h K****r`).
2. Send **₹45,000** to the new payee.
3. A **medium-risk warning** appears, listing the reasons:
   - "This is your first payment to this person."
   - "This is several times more than you usually send."
4. Point out the checkbox: *"I know this person and this is not a request from a stranger."*

> "We don't block the customer. We explain, in plain language, why this looks unusual, and ask them to confirm."

## 3. High risk is put on hold, and the customer cancels (50 s)

1. Send **₹95,000** to the **reported account** (it has 3 community scam reports). Run this between 12 AM and 5 AM, or point out how the `ODD_HOURS` rule would add to the score.
2. The **cooling-off screen** appears: *"We've paused this payment for 30 minutes to protect you."* A live countdown runs.
3. Click **Cancel transfer**. The reserved funds return to the balance immediately.

> "Scammers create urgency. A 30-minute pause breaks the spell. The victim has time to hang up, call family, or think."

## 4. Panic Freeze (25 s)

1. On the dashboard, press the red **Panic Freeze** button and confirm.
2. Every account is frozen, pending holds are cancelled, and the screen shows the **1930** helpline and **cybercrime.gov.in**.

> "If a customer realises mid-call that they're being scammed, one tap locks everything down."

## 5. The bank's view (20 s)

1. Log in as **admin@securebank.dev / Admin@123** and open **Fraud Monitoring**.
2. Show **"₹95,000 protected"**, scams prevented, the top triggered rules chart, and the flagged-accounts queue with Confirm and Dismiss actions.

> "Confirming a flag freezes the mule account for every customer. Community reports and the mule-detection job feed this queue automatically."

---

**Closing line (10 s):**
> "Pluggable rules with the Strategy pattern, atomic transfers, optimistic locking, and a full audit trail. Built the way a bank would need it built."
