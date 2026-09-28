# Judge check — grade these answers yourself

From `2026-09-28-1352-gpt-oss-120b.jsonl`. For each answer tick **pass** or **fail** for both lines (replace `[ ]` with `[x]`).
Grade from the passages shown, not from what you know. Don't look at `key.json`.

- **Faithful:** every fact in the answer (amounts, rates, requirements, rules) is in the passages. Greetings and "visit a branch" are fine.
- **Correct:** the answer agrees with the reference on what the question asks. Extra correct detail is fine; a missing or wrong key fact is a fail.

When done, tell Claude, or run `python evals/judge_agreement.py score`.

---

## 1. gen-017 — Paano i-reactivate ang dormant account ko, at may bayad ba?

**Reference:** Visit the branch with one valid primary ID, update the Customer Information Form, and make a deposit or withdrawal. Reactivation is free.

**Answer:**

> Upang i-reactivate ang dormant account mo, pumunta ka sa branch kung saan ka may account (o kahit anong branch para sa Regular Savings) at dalhin ang sumusunod:
> 
> 1. Isang (1) valid na primary ID.  
> 2. I‑update ang Customer Information Form.  
> 3. Gumawa ng deposit o withdrawal.  
> 
> Ang reactivation ay libre, at maibabalik ang access sa ATM at online banking sa loob ng 1 banking day [1].

<details><summary>Cited passages</summary>

**[1] Dormant Accounts Policy — Dormancy fee; What happens while an account is dormant; How to reactivate a dormant account …**

```
# Dormant Accounts Policy

## Dormancy fee

- A dormancy fee of PHP 30 per month may be charged only after an account has been dormant for 5 years, and only if its balance is below the required maintaining balance of the product.
- No dormancy fee is charged during the first 5 years of dormancy, or on dormant accounts with a balance at or above the maintaining balance.
- The dormancy fee does not make the balance negative. When the balance reaches zero, the account is closed and the depositor is notified.
- The below-minimum ADB fee is not charged on dormant accounts.

## What happens while an account is dormant

- Savings accounts continue to earn interest according to the product terms.
- ATM cards, online banking and app access for the account are suspended.
- Incoming transfers and deposits are still accepted.

## How to reactivate a dormant account

1. Visit your branch of account (or any branch, for Regular Savings) in person.
2. Present one (1) valid primary ID.
3. Update your Customer Information Form.
4. Make a deposit or withdrawal.

Reactivation is free. ATM and online banking access are restored within 1 banking day.

## Unclaimed balances

Under the Unclaimed Balances Law (Act No. 3936, as amended), deposits with no transaction for 10 years are reported to the Bureau of the Treasury and may be escheated to the government after court proceedings. Demo Bank notifies depositors before reporting. To prevent this, make at least one transaction on each account every year.
```

</details>

- Faithful — every fact in the answer is in the passages: [ /] pass [ ] fail  <!-- gen-017:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-017:correctness -->

---

## 2. gen-037 — Magkano ang charge kapag nag-withdraw ako sa ATM ng ibang bank?

**Reference:** PHP 18 per withdrawal at other local banks' ATMs; the other bank may charge its own fee too.

**Answer:**

> Ang charge ay PHP 18 kada withdrawal kapag nag‑withdraw ka sa ATM ng ibang bangko [1].

<details><summary>Cited passages</summary>

**[1] Schedule of Fees and Charges — ATM and debit card; Checks**

```
# Schedule of Fees and Charges

## ATM and debit card

| Service                                    | Fee                    |
|--------------------------------------------|------------------------|
| Withdrawal at Demo Bank ATMs               | Free                   |
| Balance inquiry at Demo Bank ATMs          | Free                   |
| Withdrawal at other local banks' ATMs      | PHP 18 per withdrawal  |
| Balance inquiry at other local banks' ATMs | PHP 2 per inquiry      |
| Withdrawal at ATMs abroad                  | PHP 150 per withdrawal |
| Card replacement - lost or stolen          | PHP 300                |
| Card replacement - damaged                 | PHP 150                |
| Card replacement - expired                 | Free                   |
| PIN reissuance                             | PHP 100                |

Other banks may charge their own ATM fees in addition to the Demo Bank fee.

## Checks

| Service                                                                    | Fee                 |
|----------------------------------------------------------------------------|---------------------|
| Checkbook (50 leaves)                                                      | PHP 450             |
| Returned check - Drawn Against Insufficient Funds (DAIF) or Account Closed | PHP 1,500 per check |
| Stop payment order                                                         | PHP 300 per check   |
| Special clearing                                                           | PHP 300 per check   |
| Manager's check                                                            | PHP 100 per check   |
```

</details>

- Faithful — every fact in the answer is in the passages: [ /] pass [ ] fail  <!-- gen-037:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-037:correctness -->

---

## 3. gen-035 — Nawala ang ATM card ko, ano ang gagawin ko?

**Reference:** Lock the card in the app or call the 24/7 hotline (02) 8888-0000, then request a replacement at a branch or in the app; the fee is PHP 300.

**Answer:**

> I‑lock muna agad ang card sa app (*Cards* > **Lock card**) o tumawag sa hotline na **(02) 8888‑0000** (24/7) — hindi na hihingin ang PIN o buong numero ng card [1][2].  
> Pagkatapos, pwede kang humingi ng kapalit na card:  
> - **Sa branch:** dalhin ang valid primary ID; handa na ang bagong card sa loob ng 5‑7 banking days — ang bayad ay **PHP 300** [1][3][4].  
> - **Sa mobile app:** piliin ang *Cards* > **Replace card**; ipapadala sa rehistradong address mo (7‑10 banking days sa Metro Manila o 10‑15 banking days sa probinsya) — pareho rin ang singil na **PHP 300** [1][3][4].  
> 
> Hindi ka na mananagot sa mga hindi awtorisadong transaksyon matapos mong i‑report ang pagkawala ng card [1].  

<details><summary>Cited passages</summary>

**[1] Lost, Stolen or Damaged ATM Card — Report a lost or stolen card immediately; Your liability; Getting a replacement card**

```
# Lost, Stolen or Damaged ATM Card

Effective date: July 1, 2026

## Report a lost or stolen card immediately

If your Demo Bank ATM debit card is lost or stolen, block it right away using one of these:

1. **Mobile app:** go to *Cards* and tap **Lock card**. The card is blocked instantly.
2. **Hotline:** call **(02) 8888-0000** or toll-free **1-800-10-888-0000**, available **24/7**.
3. **Branch:** visit any Demo Bank branch during banking hours.

Demo Bank will never ask for your PIN, full card number or one-time password (OTP) when you report a lost card.

## Your liability

- You are **not liable** for unauthorized transactions made **after** you report the card lost or stolen.
- Transactions made before the report are your responsibility, unless they are proven to be fraudulent and you were not negligent. To dispute them, follow the *Dispute and Complaint Process*.

## Getting a replacement card

You can request a replacement:

- **At any branch:** bring one valid primary ID. The new card is ready for pick-up at the branch in **5 to 7 banking days**.
- **Through the mobile app:** go to *Cards* > **Replace card**. The card is delivered to your registered address in 7 to 10 banking days (Metro Manila) or 10 to 15 banking days (provincial).
```

**[2] Mga Madalas Itanong (FAQ sa Filipino) — Paano magbukas ng Regular Savings Account?; Magkano ang maintaining balance ng Regular Savings?; Ano ang gagawin kapag nawala ang ATM card ko? …**

```
# Mga Madalas Itanong (FAQ sa Filipino)

Petsa ng pagkakabisa (Effective date): July 1, 2026

## Paano magbukas ng Regular Savings Account?

Pumunta sa kahit anong sangay ng Demo Bank dala ang isang (1) valid primary ID, o magbukas sa Demo Bank mobile app gamit ang PhilSys ID o passport at selfie. Ang minimum na initial deposit ay **PHP 2,000**.

## Magkano ang maintaining balance ng Regular Savings?

Kailangang panatilihin ang average daily balance (ADB) na **PHP 2,000** bawat buwan. Kapag mas mababa sa PHP 2,000 ang ADB mo sa isang buwan, may singil na **PHP 300** para sa buwang iyon.

## Ano ang gagawin kapag nawala ang ATM card ko?

I-lock agad ang card sa app (*Cards* > **Lock card**) o tumawag sa hotline na **(02) 8888-0000**, bukas 24/7. Para sa kapalit na card, pumunta sa branch dala ang valid ID o mag-request sa app. Ang bayad sa kapalit ng nawalang card ay **PHP 300**.

## Anong oras bukas ang mga branch?

Ang mga regular na branch ay bukas **Lunes hanggang Biyernes, 9:00 AM hanggang 3:00 PM**. Ang mga mall branch ay bukas **Lunes hanggang Sabado, 10:00 AM hanggang 5:00 PM**. Sarado ang lahat ng branch tuwing Linggo at holiday.

## Pwede bang mag-apply ng housing loan kahit self-employed?

Oo. Ang self-employed ay pwedeng mag-apply kung ang negosyo ay tumatakbo na nang hindi bababa sa **3 taon**. Kailangang magsumite ng Income Tax Return at audited financial statements ng huling 2 taon, DTI o SEC registration, business permit, at bank statements ng huling 6 na buwan.
```

**[3] Lost, Stolen or Damaged ATM Card — Replacement fees; Found your card after reporting it?; Forgot your PIN?**

```
# Lost, Stolen or Damaged ATM Card

## Replacement fees

| Reason | Fee |
|---|---|
| Lost or stolen | PHP 300 |
| Damaged (for example, cracked or demagnetized) | PHP 150 |
| Expired | Free (automatically renewed) |

The fee is debited from your account when the replacement is issued.

## Found your card after reporting it?

Once a card is reported lost, it is permanently blocked and cannot be reactivated. Please cut it in half across the chip and use your replacement card.

## Forgot your PIN?

Request a PIN reissuance at any branch with a valid ID. The PIN reissuance fee is **PHP 100**.
```

**[4] Regular Savings Account — Who can open this account; How to open; Related fees**

```
# Regular Savings Account

## Who can open this account

- Filipino citizens and foreign residents aged 18 and above
- Individual accounts and joint accounts ("and" / "or") are available

For the documents you need, see *Account Opening Requirements (Individual)*.

## How to open

1. Visit any Demo Bank branch with your valid ID, **or** open the account in the Demo Bank mobile app (Regular Savings only).
2. Fill out the Customer Information Form and sign the specimen signature card (branch) or complete the in-app form and selfie verification (app).
3. Make the initial deposit of PHP 2,000.
4. Receive your ATM debit card. Branch applicants get the card on the spot; app applicants receive it by delivery within 7 to 10 banking days (Metro Manila) or 10 to 15 banking days (provincial).

## Related fees

- Below-minimum ADB fee: PHP 300 per month
- ATM card replacement (lost or stolen): PHP 300
- Account closure within 30 days of opening: PHP 500

See the *Fee Schedule* for the complete list.
```

</details>

- Faithful — every fact in the answer is in the passages: [ /] pass [ ] fail  <!-- gen-035:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-035:correctness -->

---

## 4. gen-015 — When does a savings account become dormant?

**Reference:** After 2 years with no customer-initiated transaction (1 year for checking accounts). A notice is sent at least 60 days before.

**Answer:**

> A savings account (Regular Savings or Plus Savings) is considered dormant when there has been no customer‑initiated transaction for 2 years — deposits, withdrawals, fund transfers, check issuance, or balance inquiries made through the app, online banking or ATM do not count as activity [1].

<details><summary>Cited passages</summary>

**[1] Dormant Accounts Policy — When does an account become dormant?; Notice before dormancy**

```
# Dormant Accounts Policy

Effective date: January 15, 2026

Sample content - not an official policy. Demo Bank is a fictional bank.

## When does an account become dormant?

An account becomes dormant when the depositor has made no customer-initiated transaction for the period below. Interest crediting, fee debits and other bank-initiated entries do not count as customer activity.

| Account type                     | No customer-initiated transaction for                        |
|----------------------------------|--------------------------------------------------------------|
| Regular Savings and Plus Savings | 2 years                                                      |
| Checking Account                 | 1 year                                                       |
| Time Deposit                     | 2 years after maturity, if not rolled over and not withdrawn |

Customer-initiated transactions include deposits, withdrawals, fund transfers, check issuance, and balance inquiries made through the app, online banking or ATM.

## Notice before dormancy

Demo Bank sends a written notice to the depositor's registered email or mailing address at least 60 days before the account is classified as dormant. Any customer-initiated transaction before the dormancy date keeps the account active.
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [x] fail  <!-- gen-015:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-015:correctness -->

---

## 5. gen-031 — Anong requirements para sa SME loan ng business ko?

**Reference:** Application form, valid IDs, DTI or SEC registration, mayor's/business permit, BIR 2303, 3 years of audited financial statements and ITRs, 6 months of bank statements, supplier/customer list and aging, and collateral documents for secured loans.

**Answer:**

> 1. Accomplished SME Loan application form  
> 2. Valid IDs ng may‑ari, partners o authorized signatories  
> 3. DTI registration (sole proprietorship) o SEC registration kasama ang Articles and By‑Laws (partnership/corporation)  
> 4. Mayor’s o business permit (kasalukuyang taon)  
> 5. BIR Certificate of Registration (Form 2303)  
> 6. Audited financial statements at Income Tax Returns para sa huling **3 taon**  
> 7. Bank statements para sa huling **6 buwan**  
> 8. Listahan ng mga pangunahing supplier at customer, pati ang aging ng receivables at payables  
> 9. Para sa secured loans: kopya ng TCT o CCT, tax declaration, at location map ng collateral [1]

<details><summary>Cited passages</summary>

**[1] SME Business Loan — Requirements; How to apply**

```
# SME Business Loan

## Requirements

1. Accomplished SME Loan application form
2. Valid IDs of the owner, partners or authorized signatories
3. DTI registration (sole proprietorship) or SEC registration with Articles and By-Laws (partnership / corporation)
4. Mayor's or business permit (current year)
5. BIR Certificate of Registration (Form 2303)
6. Audited financial statements and Income Tax Returns for the last **3 years**
7. Bank statements for the last **6 months**
8. List of major suppliers and customers, and aging of receivables and payables
9. For secured loans: TCT or CCT copy, tax declaration and location map of the collateral

## How to apply

1. Meet a Demo Bank Business Relationship Officer at any branch, or apply through the business section of the website.
2. Submit the requirements. A credit investigator will visit the business.
3. If there is real estate collateral, it will be appraised.
4. Approval takes **15 to 20 banking days** from receipt of complete requirements.
5. Sign the loan documents; the loan is released to the business's Demo Bank account.
```

</details>

- Faithful — every fact in the answer is in the passages: [/ ] pass [ ] fail  <!-- gen-031:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-031:correctness -->

---

## 6. gen-019 — Ano ang mga requirements para sa housing loan?

**Reference:** Application form, two valid IDs, proof of billing, proof of income (COE with compensation, 3 payslips and BIR 2316 for employed; ITR, AFS, DTI/SEC, business permit and 6 months bank statements for self-employed), and collateral documents (TCT/CCT, tax declaration, lot plan, contract to sell).

**Answer:**

> Para sa Housing Loan, kailangan mong isumite ang mga sumusunod na dokumento:
> 
> - Kumpletong Housing Loan application form  
> - Dalawang (2) valid ID ng borrower at ng asawa (kung kasal)  
> - Sertipiko ng kasal (kung kasal)  
> - Proof of billing na hindi hihigit sa 3 buwan  
> 
> [3]

<details><summary>Cited passages</summary>

**[3] Housing Loan — Eligibility; Requirements; For all applicants …**

```
# Housing Loan

## Eligibility

- Filipino citizen, or a former Filipino citizen who is eligible to own land in the Philippines
- At least 21 years old at application; the loan must be fully paid by age 70
- Gross monthly household income of at least PHP 50,000
- Employed: at least 2 years of continuous employment (at least 1 year with the current employer)
- Self-employed: business operating for at least 3 years
- OFWs: valid employment contract and at least 2 years of overseas employment
- No adverse credit record

## Requirements

## For all applicants

- Accomplished Housing Loan application form
- Two (2) valid IDs of the borrower and spouse
- Marriage certificate (if married)
- Proof of billing (not older than 3 months)

## Proof of income - employed

- Certificate of Employment with Compensation
- Latest 3 months' payslips
- Latest BIR Form 2316 or Income Tax Return

## Proof of income - self-employed

- Income Tax Returns and audited financial statements for the last 2 years
- DTI or SEC registration
- Mayor's or business permit (current year)
- Bank statements for the last 6 months

## Collateral documents

- Photocopy of TCT (lot / house and lot) or CCT (condominium)
- Latest tax declaration and real property tax receipt
- Lot plan with vicinity map
- Contract to Sell or Reservation Agreement (purchase from developer)
- Building plans, specifications and bill of materials (construction or renovation)
```

</details>

- Faithful — every fact in the answer is in the passages: [/] pass [ ] fail  <!-- gen-019:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [x] fail  <!-- gen-019:correctness -->

---

## 7. gen-028 — What is the maximum term for a second-hand car loan?

**Reference:** 36 months, for vehicles up to 5 years old, financing up to 60% of appraised value.

**Answer:**

> The maximum term for a second‑hand car loan is **36 months** [1].

<details><summary>Cited passages</summary>

**[1] Auto Loan — Overview; Loanable amount; Terms and interest rates …**

```
# Auto Loan

Effective date: August 1, 2026

## Overview

The Demo Bank Auto Loan finances the purchase of a brand-new or second-hand car for personal use. The vehicle itself serves as collateral through a chattel mortgage.

## Loanable amount

| Vehicle | Maximum loan | Minimum down payment |
|---|---|---|
| Brand-new | 80% of the vehicle price | 20% |
| Second-hand (up to 5 years old) | 60% of the appraised value | 40% |

## Terms and interest rates

Rates are **annual add-on rates**, fixed for the whole term.

| Term | Brand-new | Second-hand |
|---|---|---|
| 12 months | 5.50% | 7.00% |
| 24 months | 6.00% | 7.50% |
| 36 months | 6.50% | 8.00% |
| 48 months | 7.00% | Not available |
| 60 months | 7.50% | Not available |

Second-hand vehicle loans have a maximum term of 36 months.

## Fees

- Processing fee: **PHP 2,500**
- Chattel mortgage registration fee: actual cost charged by the Registry of Deeds / LTO
- Comprehensive car insurance for the full term is **required**, with Demo Bank as beneficiary

## Eligibility

- Filipino citizen or foreign resident with an ACR I-Card
- At least **21 years old** at application and not more than **65 years old** at loan maturity
- Gross monthly household income of at least **PHP 40,000**
- Employed for at least 2 years, or self-employed with a business operating for at least 2 years
```

</details>

- Faithful — every fact in the answer is in the passages: [/ ] pass [ ] fail  <!-- gen-028:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-028:correctness -->

---

## 8. gen-006 — Magkano ang bayad kapag na-bounce ang tseke ko?

**Reference:** PHP 1,500 per check returned for insufficient funds (DAIF) or account closed.

**Answer:**

> Ang singil para sa nabouncing na tseke (Drawn Against Insufficient Funds) ay **PHP 1,500** bawat tseke[4][5].

<details><summary>Cited passages</summary>

**[4] Schedule of Fees and Charges — ATM and debit card; Checks**

```
# Schedule of Fees and Charges

## ATM and debit card

| Service                                    | Fee                    |
|--------------------------------------------|------------------------|
| Withdrawal at Demo Bank ATMs               | Free                   |
| Balance inquiry at Demo Bank ATMs          | Free                   |
| Withdrawal at other local banks' ATMs      | PHP 18 per withdrawal  |
| Balance inquiry at other local banks' ATMs | PHP 2 per inquiry      |
| Withdrawal at ATMs abroad                  | PHP 150 per withdrawal |
| Card replacement - lost or stolen          | PHP 300                |
| Card replacement - damaged                 | PHP 150                |
| Card replacement - expired                 | Free                   |
| PIN reissuance                             | PHP 100                |

Other banks may charge their own ATM fees in addition to the Demo Bank fee.

## Checks

| Service                                                                    | Fee                 |
|----------------------------------------------------------------------------|---------------------|
| Checkbook (50 leaves)                                                      | PHP 450             |
| Returned check - Drawn Against Insufficient Funds (DAIF) or Account Closed | PHP 1,500 per check |
| Stop payment order                                                         | PHP 300 per check   |
| Special clearing                                                           | PHP 300 per check   |
| Manager's check                                                            | PHP 100 per check   |
```

**[5] Checking Account — Overview; Initial deposit and maintaining balance; Checkbooks …**

```
# Checking Account

Effective date: July 1, 2026

## Overview

The Demo Bank Checking Account is a peso current account for individuals who pay bills, suppliers or rent by check. It is a **non-interest-bearing** account and comes with a checkbook and an ATM debit card.

## Initial deposit and maintaining balance

| Item | Amount |
|---|---|
| Minimum initial deposit | PHP 10,000 |
| Minimum monthly average daily balance (ADB) | PHP 10,000 |
| Below-minimum ADB fee | PHP 500 per month |
| Interest | None (non-interest-bearing) |

## Checkbooks

- Your first checkbook (50 leaves) is issued when the account is opened, at the regular checkbook price.
- Checkbook, 50 leaves: **PHP 450**
- Request new checkbooks at your branch of account or through online banking. Branch pick-up is ready in 5 to 7 banking days.

## Returned checks and stop payment

- Check returned for Drawn Against Insufficient Funds (DAIF) or Account Closed: **PHP 1,500 per check**
- Stop payment order: **PHP 300 per check**
- Three (3) returned checks due to insufficient funds within a 12-month period may lead to closure of the checking account.

## Check deposits

- Checks deposited before the **2:00 PM** branch cut-off are cleared the next banking day.
- Checks deposited after 2:00 PM are processed the following banking day.
```

</details>

- Faithful — every fact in the answer is in the passages: [/ ] pass [ ] fail  <!-- gen-006:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-006:correctness -->

---

## 9. gen-025 — What is the interest rate of the salary loan?

**Reference:** 1.25% per month add-on rate, plus a PHP 1,500 processing fee.

**Answer:**

> The Salary Loan carries an add‑on interest rate of **1.25% per month**[1].

<details><summary>Cited passages</summary>

**[1] Salary Loan — Overview; Loan amount and term; Interest and fees …**

```
# Salary Loan

Effective date: August 1, 2026

## Overview

The Demo Bank Salary Loan is an unsecured personal loan for employees of companies accredited with Demo Bank. It can be used for any personal purpose, such as tuition, medical bills, home repairs or debt consolidation. No collateral and no co-maker are needed.

## Loan amount and term

- Loan amount: **PHP 20,000 to PHP 500,000**, up to **3 times your gross monthly salary**
- Term: **6 to 36 months**

## Interest and fees

- Add-on interest rate: **1.25% per month**
- Processing fee: **PHP 1,500**, deducted from the loan proceeds
- Documentary stamp tax, as required by law, is deducted from the loan proceeds
- The effective interest rate (EIR) and total cost of the loan are shown in the Disclosure Statement you sign before release

## Eligibility

- Filipino citizen, at least **21 years old** at application and not more than **60 years old** at loan maturity
- **Regular (permanent) employee** of a Demo Bank-accredited company for at least **1 year**
- Gross monthly income of at least **PHP 20,000**
- Has a Demo Bank payroll or savings account for loan release and auto-debit

Contractual, probationary and project-based employees are not eligible.
```

</details>

- Faithful — every fact in the answer is in the passages: [ /] pass [ ] fail  <!-- gen-025:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-025:correctness -->

---

## 10. gen-024 — Magkano ang pwede kong hiramin sa salary loan?

**Reference:** PHP 20,000 to PHP 500,000, up to 3 times gross monthly salary.

**Answer:**

> Ang Salary Loan ay maaaring humiram mula PHP 20,000 hanggang PHP 500,000, depende sa hanggang 3 beses ng iyong gross na buwanang sahod [1].

<details><summary>Cited passages</summary>

**[1] Salary Loan — Overview; Loan amount and term; Interest and fees …**

```
# Salary Loan

Effective date: August 1, 2026

## Overview

The Demo Bank Salary Loan is an unsecured personal loan for employees of companies accredited with Demo Bank. It can be used for any personal purpose, such as tuition, medical bills, home repairs or debt consolidation. No collateral and no co-maker are needed.

## Loan amount and term

- Loan amount: **PHP 20,000 to PHP 500,000**, up to **3 times your gross monthly salary**
- Term: **6 to 36 months**

## Interest and fees

- Add-on interest rate: **1.25% per month**
- Processing fee: **PHP 1,500**, deducted from the loan proceeds
- Documentary stamp tax, as required by law, is deducted from the loan proceeds
- The effective interest rate (EIR) and total cost of the loan are shown in the Disclosure Statement you sign before release

## Eligibility

- Filipino citizen, at least **21 years old** at application and not more than **60 years old** at loan maturity
- **Regular (permanent) employee** of a Demo Bank-accredited company for at least **1 year**
- Gross monthly income of at least **PHP 20,000**
- Has a Demo Bank payroll or savings account for loan release and auto-debit

Contractual, probationary and project-based employees are not eligible.
```

</details>

- Faithful — every fact in the answer is in the passages: [ /] pass [ ] fail  <!-- gen-024:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-024:correctness -->

---

## 11. gen-010 — Magkano ang minimum na placement para sa time deposit?

**Reference:** PHP 50,000 minimum placement.

**Answer:**

> Ang minimum na placement para sa Time Deposit ay **PHP 50,000** [1][3].

<details><summary>Cited passages</summary>

**[1] Time Deposit — Overview; Minimum placement and terms; Interest rates per annum …**

```
# Time Deposit

Effective date: July 1, 2026

## Overview

A Demo Bank Time Deposit lets you place money for a fixed term at a fixed interest rate. Your rate is locked in for the whole term, and interest is paid when the deposit matures.

## Minimum placement and terms

- Minimum placement: **PHP 50,000**
- Available terms: 30, 60, 90, 180 and 360 days
- Currency: Philippine peso (PHP)

## Interest rates per annum

| Term | PHP 50,000 to PHP 999,999.99 | PHP 1,000,000 and above |
|---|---|---|
| 30 days | 2.00% | 2.25% |
| 60 days | 2.25% | 2.50% |
| 90 days | 2.50% | 2.75% |
| 180 days | 2.75% | 3.00% |
| 360 days | 3.00% | 3.25% |

- Interest is paid at maturity and is subject to **20% final withholding tax**.
- The rate is fixed for the term; rate changes by the bank apply only to new placements and roll-overs.

## At maturity

When you open the time deposit, choose one of:

1. **Auto-roll principal and interest** — the full amount is placed again for the same term at the rate prevailing on the maturity date.
2. **Auto-roll principal only** — interest is credited to your Demo Bank savings or checking account.
3. **Credit to account** — principal and interest are credited to your Demo Bank savings or checking account.
```

**[3] Account Opening Requirements (Individual) — Initial deposit by product; Where to open; Joint accounts**

```
# Account Opening Requirements (Individual)

## Initial deposit by product

| Product | Minimum initial deposit |
|---|---|
| Regular Savings | PHP 2,000 |
| Plus Savings | PHP 50,000 |
| Checking Account | PHP 10,000 |
| Time Deposit | PHP 50,000 |

## Where to open

| Product | Branch | Mobile app |
|---|---|---|
| Regular Savings | Yes | Yes |
| Plus Savings | Yes | No |
| Checking Account | Yes | No |
| Time Deposit | Yes | Yes, for existing depositors only |

App account opening needs a PhilSys ID or passport and a live selfie for identity verification.

## Joint accounts

Joint "and" and "or" accounts are available at branches. Every account holder must appear in person with their own valid ID.
```

</details>

- Faithful — every fact in the answer is in the passages: [ /] pass [ ] fail  <!-- gen-010:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [/ ] pass [ ] fail  <!-- gen-010:correctness -->

---

## 12. gen-003 — What interest rate does the Plus Savings account earn on a balance of PHP 750,000?

**Reference:** 1.00% per annum (PHP 500,000 to 1,999,999.99 tier), subject to 20% final withholding tax.

**Answer:**

> The Plus Savings account earns **1.00% per annum** on a monthly average daily balance of PHP 750,000[1].

<details><summary>Cited passages</summary>

**[1] Plus Savings Account (High-Yield Savings) — Overview; Initial deposit and maintaining balance; Interest rates (tiered) …**

```
# Plus Savings Account (High-Yield Savings)

Effective date: July 1, 2026

## Overview

The Demo Bank Plus Savings Account is a high-yield peso savings account for customers who want a higher interest rate on larger balances while keeping their money accessible. It earns tiered interest based on the monthly average daily balance (ADB).

## Initial deposit and maintaining balance

| Item | Amount |
|---|---|
| Minimum initial deposit | PHP 50,000 |
| Minimum monthly average daily balance (ADB) | PHP 50,000 |
| Below-minimum ADB fee | PHP 500 per month |

## Interest rates (tiered)

The rate applies to the **entire ADB** based on the tier the balance falls into.

| Monthly ADB | Interest rate per annum |
|---|---|
| PHP 50,000 to PHP 499,999.99 | 0.75% |
| PHP 500,000 to PHP 1,999,999.99 | 1.00% |
| PHP 2,000,000 and above | 1.25% |

- No interest is earned for a month when the ADB is below PHP 50,000.
- Interest is credited monthly and is subject to **20% final withholding tax**.

## Withdrawals

- The first **4 withdrawals per calendar month** are free (branch or ATM).
- Each withdrawal after the fourth costs **PHP 200**.
- Transfers to your own Demo Bank accounts through the app count as withdrawals.
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [ ] fail  <!-- gen-003:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [ ] fail  <!-- gen-003:correctness -->

---

## 13. gen-027 — How long does salary loan approval take?

**Reference:** 3 to 5 banking days from receipt of complete requirements.

**Answer:**

> Approval for a Salary Loan takes **3 to 5 banking days** from receipt of complete requirements [2].

<details><summary>Cited passages</summary>

**[2] Salary Loan — Requirements; How to apply; Repayment …**

```
# Salary Loan

## Requirements

1. Accomplished Salary Loan application form
2. One (1) valid primary ID
3. Certificate of Employment with Compensation (issued within the last 30 days)
4. Two (2) latest payslips

## How to apply

1. Apply through the Demo Bank mobile app or at any branch.
2. Submit the requirements.
3. Wait for credit evaluation. Approval takes **3 to 5 banking days** from receipt of complete requirements.
4. Sign the loan documents and Disclosure Statement (in the app or at the branch).
5. The net proceeds are credited to your Demo Bank account.

## Repayment

- Monthly amortization is **auto-debited** from your Demo Bank account on your payday.
- Early full payment is allowed, with a pre-payment fee of **2% of the outstanding principal**.
- Late payment penalty: **3% of the overdue amount per month**.

## If you change employers

Inform Demo Bank within 30 days. The loan stays in effect, but you must keep enough balance in your Demo Bank account for the auto-debit, or enroll another payment arrangement at a branch.
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [ ] fail  <!-- gen-027:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [ ] fail  <!-- gen-027:correctness -->

---

## 14. gen-039 — How long do I have to file a dispute for an ATM withdrawal where no cash came out?

**Reference:** 60 calendar days from the transaction or statement date, whichever is later.

**Answer:**

> You must file the dispute within 60 calendar days from the transaction date or the statement date, whichever is later [1].

<details><summary>Cited passages</summary>

**[1] Dispute and Complaint Process — What you can dispute; Deadline for filing; How to file …**

```
# Dispute and Complaint Process

Effective date: July 1, 2026

Sample content - not an official policy. Demo Bank is a fictional bank.

## What you can dispute

- ATM withdrawals where cash was not dispensed or the amount was wrong
- Unauthorized transactions on your account or debit card
- Fund transfers (InstaPay or PESONet) that were debited but not received
- Incorrect fees or charges
- Errors in your statement of account or passbook

For complaints about service quality, staff conduct or a branch, the same channels apply.

## Deadline for filing

File your dispute within 60 calendar days from the transaction date or the statement date, whichever is later. Disputes filed after 60 days may still be reviewed but cannot be guaranteed a refund.

## How to file

| Channel    | How                                           |
|------------|-----------------------------------------------|
| Hotline    | (02) 8888-0000 or toll-free 1-800-10-888-0000 |
| Branch     | Any Demo Bank branch during banking hours     |
| Email      | support@demobank.example                      |
| Mobile app | Help > Report a problem                       |

## What to prepare

- Accomplished Dispute Form (available at branches, on the website and in the app)
- One (1) valid ID
- Transaction details: date, time, amount, ATM location or reference number
- ATM receipt, screenshot or statement showing the transaction, if available
- For unauthorized transactions or theft: a police report or affidavit

Demo Bank will never ask for your PIN, password or OTP when you file a dispute.
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [ ] fail  <!-- gen-039:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [ ] fail  <!-- gen-039:correctness -->

---

## 15. gen-002 — What is the initial deposit for a Regular Savings account?

**Reference:** PHP 2,000 minimum initial deposit.

**Answer:**

> The minimum initial deposit for a Regular Savings account is **PHP 2,000**[1].

<details><summary>Cited passages</summary>

**[1] Regular Savings Account — Overview; Key features; Initial deposit and maintaining balance …**

```
# Regular Savings Account

Effective date: July 1, 2026

## Overview

The Demo Bank Regular Savings Account is a peso savings account with an ATM debit card. It is designed for everyday saving and for receiving salary, allowances and transfers. Account holders can use the Demo Bank mobile app and online banking at no extra charge.

## Key features

- Currency: Philippine peso (PHP)
- Comes with a Demo Bank ATM debit card
- Accepts deposits and withdrawals at any Demo Bank branch and ATM
- Supports InstaPay and PESONet transfers through the mobile app and online banking
- Deposits are insured by PDIC up to PHP 1,000,000 per depositor

## Initial deposit and maintaining balance

| Item | Amount |
|---|---|
| Minimum initial deposit | PHP 2,000 |
| Minimum monthly average daily balance (ADB) | PHP 2,000 |
| Minimum ADB to earn interest | PHP 10,000 |

The maintaining balance is computed as the **average daily balance (ADB)** for the calendar month. If the ADB falls below PHP 2,000, a below-minimum fee of **PHP 300** is charged for that month.

## Interest

- Interest rate: **0.10% per annum**, earned only when the monthly ADB is at least PHP 10,000
- Interest is computed on the ADB and credited to the account monthly
- Interest income is subject to **20% final withholding tax**, as required by law
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [ ] fail  <!-- gen-002:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [ ] fail  <!-- gen-002:correctness -->

---

## 16. gen-033 — Hanggang anong oras bukas ang branch tuwing Sabado?

**Reference:** Only mall branches open on Saturday, 10:00 AM to 5:00 PM. Regular branches are closed on Saturdays.

**Answer:**

> Ang mga regular na sangay ay sarado tuwing Sabado. Ang mga mall branch naman ay bukas mula **10:00 AM hanggang 5:00 PM** tuwing Sabado[1][2].

<details><summary>Cited passages</summary>

**[1] Branch and Service Hours — Branch banking hours; Branch cut-off times; ATMs …**

```
# Branch and Service Hours

Effective date: September 1, 2026

## Branch banking hours

| Branch type | Days | Hours |
|---|---|---|
| Regular branches | Monday to Friday | 9:00 AM to 3:00 PM |
| Mall branches | Monday to Saturday | 10:00 AM to 5:00 PM |

- Regular branches are **closed on Saturdays, Sundays and holidays**.
- Mall branches are **closed on Sundays and holidays**.
- Customers already inside the branch at closing time will still be served.

## Branch cut-off times

- Check deposits for next-banking-day clearing: **2:00 PM**
- Same-day PESONet transfers requested at the branch: **12:00 NN**
- Time deposit placements and pre-terminations: until closing time

Transactions after cut-off are processed on the next banking day.

## ATMs

Demo Bank ATMs are available **24 hours a day, 7 days a week**, except during system maintenance (see below). ATMs inside malls follow mall operating hours.

## Mobile app and online banking

- Available **24/7**
- Scheduled system maintenance: **every Sunday from 12:00 AM to 4:00 AM**. Some services may be unavailable during this time.
- InstaPay transfers are real-time, 24/7
- PESONet transfers made on a banking day before 3:00 PM are credited the same day; later transfers are credited the next banking day
```

**[2] Mga Madalas Itanong (FAQ sa Filipino) — Paano magbukas ng Regular Savings Account?; Magkano ang maintaining balance ng Regular Savings?; Ano ang gagawin kapag nawala ang ATM card ko? …**

```
# Mga Madalas Itanong (FAQ sa Filipino)

Petsa ng pagkakabisa (Effective date): July 1, 2026

## Paano magbukas ng Regular Savings Account?

Pumunta sa kahit anong sangay ng Demo Bank dala ang isang (1) valid primary ID, o magbukas sa Demo Bank mobile app gamit ang PhilSys ID o passport at selfie. Ang minimum na initial deposit ay **PHP 2,000**.

## Magkano ang maintaining balance ng Regular Savings?

Kailangang panatilihin ang average daily balance (ADB) na **PHP 2,000** bawat buwan. Kapag mas mababa sa PHP 2,000 ang ADB mo sa isang buwan, may singil na **PHP 300** para sa buwang iyon.

## Ano ang gagawin kapag nawala ang ATM card ko?

I-lock agad ang card sa app (*Cards* > **Lock card**) o tumawag sa hotline na **(02) 8888-0000**, bukas 24/7. Para sa kapalit na card, pumunta sa branch dala ang valid ID o mag-request sa app. Ang bayad sa kapalit ng nawalang card ay **PHP 300**.

## Anong oras bukas ang mga branch?

Ang mga regular na branch ay bukas **Lunes hanggang Biyernes, 9:00 AM hanggang 3:00 PM**. Ang mga mall branch ay bukas **Lunes hanggang Sabado, 10:00 AM hanggang 5:00 PM**. Sarado ang lahat ng branch tuwing Linggo at holiday.

## Pwede bang mag-apply ng housing loan kahit self-employed?

Oo. Ang self-employed ay pwedeng mag-apply kung ang negosyo ay tumatakbo na nang hindi bababa sa **3 taon**. Kailangang magsumite ng Income Tax Return at audited financial statements ng huling 2 taon, DTI o SEC registration, business permit, at bank statements ng huling 6 na buwan.
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [ ] fail  <!-- gen-033:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [ ] fail  <!-- gen-033:correctness -->

---

## 17. gen-016 — Magkano ang dormancy fee?

**Reference:** PHP 30 per month, charged only after 5 years of dormancy and only if the balance is below the maintaining balance.

**Answer:**

> Ang dormancy fee ay PHP 30 kada buwan [1][2][3].

<details><summary>Cited passages</summary>

**[1] Dormant Accounts Policy — Dormancy fee; What happens while an account is dormant; How to reactivate a dormant account …**

```
# Dormant Accounts Policy

## Dormancy fee

- A dormancy fee of PHP 30 per month may be charged only after an account has been dormant for 5 years, and only if its balance is below the required maintaining balance of the product.
- No dormancy fee is charged during the first 5 years of dormancy, or on dormant accounts with a balance at or above the maintaining balance.
- The dormancy fee does not make the balance negative. When the balance reaches zero, the account is closed and the depositor is notified.
- The below-minimum ADB fee is not charged on dormant accounts.

## What happens while an account is dormant

- Savings accounts continue to earn interest according to the product terms.
- ATM cards, online banking and app access for the account are suspended.
- Incoming transfers and deposits are still accepted.

## How to reactivate a dormant account

1. Visit your branch of account (or any branch, for Regular Savings) in person.
2. Present one (1) valid primary ID.
3. Update your Customer Information Form.
4. Make a deposit or withdrawal.

Reactivation is free. ATM and online banking access are restored within 1 banking day.

## Unclaimed balances

Under the Unclaimed Balances Law (Act No. 3936, as amended), deposits with no transaction for 10 years are reported to the Bureau of the Treasury and may be escheated to the government after court proceedings. Demo Bank notifies depositors before reporting. To prevent this, make at least one transaction on each account every year.
```

**[2] Maintaining Balance and Account Fees — Other account-related fees; Tips to avoid the fee**

```
# Maintaining Balance and Account Fees

## Other account-related fees

| Service | Fee |
|---|---|
| Account closure within 30 days of opening | PHP 500 |
| Dormancy fee (after 5 years of dormancy, balance below maintaining balance) | PHP 30 per month |
| Bank certificate (balance or account certification) | PHP 200 |
| Statement of account copy | PHP 150 per request |

The dormancy fee is explained in the *Dormancy Policy*. ATM, check and transfer fees are listed in the *Fee Schedule*.

## Tips to avoid the fee

- Set up an automatic monthly transfer into the account.
- Check your balance in the app before large withdrawals near month-end.
- If you no longer use an account, close it rather than let it fall below the minimum.
```

**[3] Schedule of Fees and Charges — Deposit accounts**

```
# Schedule of Fees and Charges

Effective date: July 1, 2026

Sample content - not an official policy. Demo Bank is a fictional bank.

All amounts are in Philippine pesos (PHP) and are inclusive of applicable taxes unless stated otherwise. Fees are debited from the account concerned.

## Deposit accounts

| Service                                                                         | Fee                    |
|---------------------------------------------------------------------------------|------------------------|
| Below minimum ADB - Regular Savings                                             | PHP 300 per month      |
| Below minimum ADB - Plus Savings                                                | PHP 500 per month      |
| Below minimum ADB - Checking Account                                            | PHP 500 per month      |
| Plus Savings - 5th and succeeding withdrawals in a month                        | PHP 200 per withdrawal |
| Dormancy fee (after 5 years of dormancy, balance below the maintaining balance) | PHP 30 per month       |
| Account closure within 30 days of opening                                       | PHP 500                |
| Time deposit pre-termination                                                    | PHP 500                |
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [ ] fail  <!-- gen-016:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [ ] fail  <!-- gen-016:correctness -->

---

## 18. gen-004 — Ilan ang free withdrawals per month sa Plus Savings?

**Reference:** The first 4 withdrawals per calendar month are free; each withdrawal after that costs PHP 200.

**Answer:**

> Ang unang **4 withdrawals** bawat kalendaryong buwan ay libre para sa Plus Savings Account[1].

<details><summary>Cited passages</summary>

**[1] Plus Savings Account (High-Yield Savings) — Overview; Initial deposit and maintaining balance; Interest rates (tiered) …**

```
# Plus Savings Account (High-Yield Savings)

Effective date: July 1, 2026

## Overview

The Demo Bank Plus Savings Account is a high-yield peso savings account for customers who want a higher interest rate on larger balances while keeping their money accessible. It earns tiered interest based on the monthly average daily balance (ADB).

## Initial deposit and maintaining balance

| Item | Amount |
|---|---|
| Minimum initial deposit | PHP 50,000 |
| Minimum monthly average daily balance (ADB) | PHP 50,000 |
| Below-minimum ADB fee | PHP 500 per month |

## Interest rates (tiered)

The rate applies to the **entire ADB** based on the tier the balance falls into.

| Monthly ADB | Interest rate per annum |
|---|---|
| PHP 50,000 to PHP 499,999.99 | 0.75% |
| PHP 500,000 to PHP 1,999,999.99 | 1.00% |
| PHP 2,000,000 and above | 1.25% |

- No interest is earned for a month when the ADB is below PHP 50,000.
- Interest is credited monthly and is subject to **20% final withholding tax**.

## Withdrawals

- The first **4 withdrawals per calendar month** are free (branch or ATM).
- Each withdrawal after the fourth costs **PHP 200**.
- Transfers to your own Demo Bank accounts through the app count as withdrawals.
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [ ] fail  <!-- gen-004:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [ ] fail  <!-- gen-004:correctness -->

---

## 19. gen-007 — How much is a checkbook?

**Reference:** PHP 450 for a 50-leaf checkbook.

**Answer:**

> A checkbook (50 leaves) costs **PHP 450**[1][2].

<details><summary>Cited passages</summary>

**[1] Checking Account — Overview; Initial deposit and maintaining balance; Checkbooks …**

```
# Checking Account

Effective date: July 1, 2026

## Overview

The Demo Bank Checking Account is a peso current account for individuals who pay bills, suppliers or rent by check. It is a **non-interest-bearing** account and comes with a checkbook and an ATM debit card.

## Initial deposit and maintaining balance

| Item | Amount |
|---|---|
| Minimum initial deposit | PHP 10,000 |
| Minimum monthly average daily balance (ADB) | PHP 10,000 |
| Below-minimum ADB fee | PHP 500 per month |
| Interest | None (non-interest-bearing) |

## Checkbooks

- Your first checkbook (50 leaves) is issued when the account is opened, at the regular checkbook price.
- Checkbook, 50 leaves: **PHP 450**
- Request new checkbooks at your branch of account or through online banking. Branch pick-up is ready in 5 to 7 banking days.

## Returned checks and stop payment

- Check returned for Drawn Against Insufficient Funds (DAIF) or Account Closed: **PHP 1,500 per check**
- Stop payment order: **PHP 300 per check**
- Three (3) returned checks due to insufficient funds within a 12-month period may lead to closure of the checking account.

## Check deposits

- Checks deposited before the **2:00 PM** branch cut-off are cleared the next banking day.
- Checks deposited after 2:00 PM are processed the following banking day.
```

**[2] Schedule of Fees and Charges — ATM and debit card; Checks**

```
# Schedule of Fees and Charges

## ATM and debit card

| Service                                    | Fee                    |
|--------------------------------------------|------------------------|
| Withdrawal at Demo Bank ATMs               | Free                   |
| Balance inquiry at Demo Bank ATMs          | Free                   |
| Withdrawal at other local banks' ATMs      | PHP 18 per withdrawal  |
| Balance inquiry at other local banks' ATMs | PHP 2 per inquiry      |
| Withdrawal at ATMs abroad                  | PHP 150 per withdrawal |
| Card replacement - lost or stolen          | PHP 300                |
| Card replacement - damaged                 | PHP 150                |
| Card replacement - expired                 | Free                   |
| PIN reissuance                             | PHP 100                |

Other banks may charge their own ATM fees in addition to the Demo Bank fee.

## Checks

| Service                                                                    | Fee                 |
|----------------------------------------------------------------------------|---------------------|
| Checkbook (50 leaves)                                                      | PHP 450             |
| Returned check - Drawn Against Insufficient Funds (DAIF) or Account Closed | PHP 1,500 per check |
| Stop payment order                                                         | PHP 300 per check   |
| Special clearing                                                           | PHP 300 per check   |
| Manager's check                                                            | PHP 100 per check   |
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [ ] fail  <!-- gen-007:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [ ] fail  <!-- gen-007:correctness -->

---

## 20. gen-041 — Are my deposits insured?

**Reference:** Yes, by PDIC up to PHP 1,000,000 per depositor.

**Answer:**

> Yes, your deposits are insured by the Philippine Deposit Insurance Corporation (PDIC) up to PHP 1,000,000 per depositor[1].

<details><summary>Cited passages</summary>

**[1] Frequently Asked Questions — About Demo Bank; Accounts**

```
# Frequently Asked Questions

Effective date: July 1, 2026

## About Demo Bank

### What products does Demo Bank offer?

Demo Bank offers peso **deposit accounts** (Regular Savings, Plus Savings, Checking Account and Time Deposit) and **loans** (Housing Loan, Salary Loan, Auto Loan and SME Business Loan).

### Are my deposits insured?

Yes. Deposits are insured by the Philippine Deposit Insurance Corporation (PDIC) up to **PHP 1,000,000 per depositor**.

## Accounts

### Can I open an account online?

Yes, for the **Regular Savings Account**, through the Demo Bank mobile app. You need a PhilSys ID or passport and a live selfie. Plus Savings and Checking accounts must be opened at a branch. Existing depositors can also open a Time Deposit in the app.

### Can I open a joint account?

Yes. Joint "and" and "or" accounts are available at any branch. All account holders must appear in person with a valid ID.

### How often is interest credited to my savings account?

Interest on savings accounts is credited **monthly**. Interest is subject to 20% final withholding tax.

### How do I update my address, mobile number or email?

Update your mobile number and email in the app under *Profile*. For a change of address or name, visit any branch with a valid ID and proof of the new address.
```

</details>

- Faithful — every fact in the answer is in the passages: [ ] pass [ ] fail  <!-- gen-041:faithfulness -->
- Correct — matches the reference on what was asked (extra correct detail is fine): [ ] pass [ ] fail  <!-- gen-041:correctness -->
