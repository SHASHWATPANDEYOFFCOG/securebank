# SecureBank: 3-minute demo script

A walkthrough for an interview or hackathon pitch. Start from a freshly seeded database (`docker compose up`, or the backend's `dev` profile, which reseeds on every start). Account numbers are listed in the [README](README.md#demo-credentials).

**Opening line (15 s)**
> "Indian banks lose thousands of crores a year to digital-arrest, fake-job and KYC scams. Once the victim presses Send, the money is gone. SecureBank's Scam Shield stops the scam *before* the money leaves, and stays out of the way for normal payments."

---

## 1. A normal payment has no friction (30 s)

1. Sign in with the **Customer** demo button (`priya@securebank.dev` / `Customer@123`).
2. Show the dashboard: balance (toggle hide/show), cash-flow chart, and the Scam Shield panel.
3. Click **Send money**, choose **Rahul (flatmate)**, enter **₹500**, then **Send**.
4. The payment completes instantly and is marked *"Checked by Scam Shield · Low risk"*.

> "Rahul is a payee Priya has paid for months, and ₹500 is normal for her. The engine scored it in milliseconds, and the assessment is still saved for audit."

## 2. New payee and a big amount ask for confirmation (40 s)

1. Go to **Payees**, then **Add payee**, enter `502100003001` and choose **Verify account holder**. The bank-verified name appears masked: **K\*\*\*\*a I\*\*\*\*r**. Confirm and save as "Kavya".
2. Send **₹45,000** to Kavya.
3. The **"This payment looks unusual"** warning appears with a medium-risk score and the reasons:
   - *Unusual amount: "This is 9x more than you usually send."*
   - *New payee: "This is your first payment to this person."*
4. Point out the scam tips and that **Confirm and send** stays disabled until the box *"I know this person and this is not a request from a stranger"* is ticked. Tick it and confirm.

> "We don't block the customer. We explain, in plain language, what looks unusual, and ask for a deliberate confirmation."

(After midnight the *late-night transfer* signal also appears. It's still a medium-risk confirmation.)

## 3. A reported account triggers a cooling-off hold (50 s)

1. Add payee `502100009001`. Before saving, a red warning shows that **other customers have reported this account**. Save it as "Job agent".
2. Send **₹95,000** to it.
3. The full-screen hold appears: **"We've paused this payment to protect you."** A live 30-minute countdown runs, and the reasons include *Reported receiver (+40)*, *Unusual amount* and *New payee*. The money is reserved, not sent.
4. Click **Cancel this payment**, and the screen confirms **"Scam prevented"**: ₹95,000 is back in the account.

> "Scammers create urgency. A 30-minute pause breaks the spell: the victim can hang up, call family, or think. The account was flagged automatically because three different customers had reported it."

## 4. Panic Freeze (25 s)

1. Back on the dashboard, press the red **Panic Freeze** button. The confirmation explains the effect and needs an explicit tick.
2. **"YOUR ACCOUNTS ARE FROZEN."** The screen shows the time of activation, both accounts frozen, the **1930** helpline and **cybercrime.gov.in**.
3. Optional: **Lift Panic Freeze** requires the password again.

> "If a customer realises mid-call that they're being scammed, one tap locks everything down, including any payment still on hold."

## 5. The bank's view (20 s)

1. Sign out, then sign in with **Fraud admin** (`admin@securebank.dev` / `Admin@123`) and open **Fraud Monitoring**.
2. **Amount protected** has gone from the seeded ₹98,000 to **₹1,93,000**: Priya's cancelled ₹95,000 is counted. Show the risk distribution, top triggered rules, the 7-day hold trend and the review queues.
3. Open **Mule Detection**: `****9002` was flagged automatically (*received ₹57,000 from 5 senders and sent out 85% within 2 hours*). **Confirm** it. The account is frozen and any transfer to it is now blocked outright.

> "Community reports and the scheduled mule-detection job feed this queue. Confirming a flag protects every customer at once, and every decision is in the audit log."

---

**Closing line (10 s)**
> "Pluggable rules with the Strategy pattern, atomic transfers with optimistic locking, held funds that never leave the bank, and a full audit trail. Built the way a bank would need it built."
