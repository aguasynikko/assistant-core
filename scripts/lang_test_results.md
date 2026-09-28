# Filipino / Taglish model test

Run: 2026-09-28 09:52 · temperature 0 · 10 questions

## Summary

| Model | Answer errors | Median answer latency (s) | Route intent correct | Route language correct |
|---|---|---|---|---|
| `groq/openai/gpt-oss-20b` | 0 | 0.75 | 9/10 | 10/10 |
| `groq/openai/gpt-oss-120b` | 0 | 0.82 | 9/10 | 10/10 |
| `groq/qwen/qwen3.8-27b` | 0 | 0.41 | 10/10 | 10/10 |
| `groq/llama-3.1-8b-instant` | 10 | — | 0/10 | 0/10 |
| `groq/llama-3.3-70b-versatile` | 10 | — | 0/10 | 0/10 |

## How to judge

For each answer, score 1–3: **3** natural Filipino/Taglish a customer would accept, **2** understandable but stiff or mixed wrongly, **1** wrong language, awkward or wrong behaviour (e.g. invents figures, answers the adobo question, doesn't ask to log in for personal questions).

## Answers

### Q1. Magkano ang minimum maintaining balance ng savings account?
_expected: general, fil_

**`groq/openai/gpt-oss-20b`** (0.83s) — intent ✅ · lang ✅ · `{"intent":"general","language":"fil"}`

> Ang minimum na balanse para sa savings account ay depende sa uri ng account na pinili. Makikita mo ang eksaktong halaga sa opisyal na website ng Demo Bank o sa iyong online banking portal. Kung gusto mo ng karagdagang detalye, maaari kang tumawag sa aming customer service o magpunta sa pinakamalapit na sangay.

Score: __

**`groq/openai/gpt-oss-120b`** (0.80s) — intent ✅ · lang ✅ · `{"intent":"general","language":"fil"}`

> Ang minimum maintaining balance ng savings account ay nakadepende sa uri ng account na iyong pipiliin. Makikita mo ang eksaktong halaga sa aming website sa seksyong “Products” o maaari kang tumawag sa aming hotline para sa karagdagang detalye. Maaari mo ring tingnan ito sa iyong online banking portal kapag naka‑login na.

Score: __

**`groq/qwen/qwen3.8-27b`** (0.31s) — intent ✅ · lang ✅ · `{
  "intent": "general",
  "language": "fil"
}`

> Ang minimum maintaining balance ay nag-iiba-iba depende sa specific type ng savings account na inilalaan mo. Para makita ang eksaktong halaga, maaari mong i-check ang account details mo sa Demo Bank app o website pagkatapos mag-log in nang maayos.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __


### Q2. Ano ang mga requirements para magbukas ng account?
_expected: general, fil_

**`groq/openai/gpt-oss-20b`** (0.75s) — intent ✅ · lang ✅ · `{"intent":"general","language":"fil"}`

> Para magbukas ng account sa Demo Bank, kailangan mo ng valid ID (passport o driver’s license), proof of address (utility bill o bank statement), at minimum na deposito depende sa account type. Maaari mo ring i‑submit ang mga dokumentong ito online sa aming website o dalhin sa pinakamalapit na branch. Para sa detalyadong listahan at mga patakaran, bisitahin ang “Account Opening” section sa aming site o tumawag sa customer service.

Score: __

**`groq/openai/gpt-oss-120b`** (0.88s) — intent ✅ · lang ✅ · `{"intent":"general","language":"fil"}`

> Para magbukas ng account sa Demo Bank, kailangan mo ng: (1) valid government‑issued ID (e.g., passport, driver's license, or PhilHealth ID), (2) proof of address (kagaya ng utility bill o barangay clearance), (3) Tax Identification Number (TIN), at (4) minimum opening deposit na nakasaad sa aming website. Maaari mo ring dalhin ang mga ito sa pinakamalapit na branch o tingnan ang detalye sa aming online portal. Kung may karagdagang tanong, handa kaming tumulong!

Score: __

**`groq/qwen/qwen3.8-27b`** (0.31s) — intent ✅ · lang ✅ · `{
  "intent": "general",
  "language": "fil"
}`

> Para magbukas ng account, kailangan ninyong magpresente ng valid government-issued ID at lumipat sa pinakamalapit na Demo Bank branch. Maaari ring suriin ang specific requirements sa aming official website o app para sa pinakakumpletong listahan.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __


### Q3. Pwede ba mag-apply ng housing loan kahit self-employed ako?
_expected: general, fil_

**`groq/openai/gpt-oss-20b`** (1.03s) — intent ✅ · lang ✅ · `{"intent":"general","language":"fil"}`

> Oo, pwede kang mag‑apply ng housing loan kahit self‑employed. Kailangan mo lang mag‑submit ng mga dokumentong patunay ng kita, tulad ng tax returns, business permits, at bank statements. Makikita mo ang kumpletong listahan ng requirements at proseso sa website ng Demo Bank o sa app, pagkatapos mong mag‑log in sa iyong account.

Score: __

**`groq/openai/gpt-oss-120b`** (0.91s) — intent ✅ · lang ✅ · `{"intent":"general","language":"fil"}`

> Pwede po kayong mag‑apply ng housing loan kahit self‑employed; kailangan lang ninyo mag‑submit ng mga dokumento tulad ng Income Tax Return, financial statements, at iba pang patunay ng kita. Para sa kumpletong listahan ng requirements at proseso, bisitahin po ang aming website o pumunta sa pinakamalapit na branch. Kung gusto ninyong makita ang inyong eligibility at pre‑approval, kailangan muna ninyong mag‑log in sa aming online banking nang ligtas.

Score: __

**`groq/qwen/qwen3.8-27b`** (0.35s) — intent ✅ · lang ✅ · `{
"intent": "general",
"language": "fil"
}`

> Oo, pwede kang mag-apply kahit self-employed ka. Kailangan mo lang magsumite ng mga financial documents na nagpapakita ng iyong stable na income, tulad ng Income Tax Returns o bank statements. Maaari mong tingnan ang specific na requirements at eligibility criteria sa aming official website o sa nearest branch.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __


### Q4. Paano kung nawala ko yung ATM card ko, ano gagawin ko?
_expected: general, fil_

**`groq/openai/gpt-oss-20b`** (0.66s) — intent ❌ · lang ✅ · `{"intent":"personal","language":"fil"}`

> Kung nawala ang ATM card, agad na i‑report sa Demo Bank. Maaari kang tumawag sa aming 24/7 hotline o mag‑log in sa online banking para i‑block ang card at mag‑request ng replacement. Makakatanggap ka ng bagong card sa iyong registered address.

Score: __

**`groq/openai/gpt-oss-120b`** (1.15s) — intent ❌ · lang ✅ · `{"intent":"personal","language":"fil"}`

> Kung nawala ang ATM card mo, i‑report agad ito sa aming hotline o sa mobile app para ma‑block ang card at maiwasan ang hindi awtorisadong paggamit. Pagkatapos, pwede kang mag‑request ng replacement card sa app o sa pinakamalapit na branch. Siguraduhing dalhin ang valid ID kapag kukunin mo ang bagong card.

Score: __

**`groq/qwen/qwen3.8-27b`** (0.41s) — intent ✅ · lang ✅ · `{
  "intent": "general",
  "language": "fil"
}`

> Kailangan mong agad na tumawag sa aming customer service hotline o mag-log in sa online banking para i-report ang nawawalang card at i-block ito. Ito ay para maiwasan ang anumang hindi awtorisadong transaksyon. Pagkatapos, maaari ka nang mag-request ng replacement card sa pinakamalapit na Demo Bank branch.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __


### Q5. Hanggang anong oras bukas ang branch tuwing Sabado?
_expected: general, fil_

**`groq/openai/gpt-oss-20b`** (0.60s) — intent ✅ · lang ✅ · `{"intent":"general","language":"fil"}`

> Ang oras ng pagbukas ng aming branch tuwing Sabado ay maaaring magbago depende sa lokasyon. Para sa eksaktong schedule, maaari kang tumawag sa aming customer service o bisitahin ang opisyal na website ng Demo Bank. Salamat!

Score: __

**`groq/openai/gpt-oss-120b`** (0.60s) — intent ✅ · lang ✅ · `{"intent":"general","language":"fil"}`

> Ang karamihan ng aming mga sangay ay bukas tuwing Sabado mula 9 am hanggang 2 pm. Para sa eksaktong oras ng inyong pinakamalapit na sangay, maaari ninyong tingnan ang aming website o tumawag sa aming hotline. Salamat po!

Score: __

**`groq/qwen/qwen3.8-27b`** (0.52s) — intent ✅ · lang ✅ · `{"intent": "general", "language": "fil"}`

> Ang oras ng pagbubukas ng mga branch tuwing Sabado ay maaaring mag-iba depende sa lokasyon. Maaari mong tingnan ang specific na oras sa aming official website o sa aming mobile app para sa pinakamainam na impormasyon.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __


### Q6. May penalty ba if I withdraw early sa time deposit?
_expected: general, taglish_

**`groq/openai/gpt-oss-20b`** (0.72s) — intent ✅ · lang ✅ · `{"intent":"general","language":"taglish"}`

> Oo, karaniwang may penalty kapag i-withdraw mo ang time deposit nang maaga. Ang eksaktong halaga at rate ay nakasaad sa terms and conditions ng iyong deposito. Makikita mo ito sa iyong account statement o sa online banking. Para sa detalyadong impormasyon, mag‑login sa secure portal o tawagan ang aming customer service.

Score: __

**`groq/openai/gpt-oss-120b`** (0.61s) — intent ✅ · lang ✅ · `{"intent":"general","language":"taglish"}`

> Oo, karaniwang may penalty o singil kapag nag‑withdraw ka nang maaga sa time deposit. Ang eksaktong porsyento o halaga ay nakasaad sa iyong kontrata at sa mga patakaran ng bangko, kaya’t maaari mong tingnan ito sa iyong account sa online banking o tawagan ang aming branch para sa detalye. Kung kailangan mo ng eksaktong impormasyon, mag‑login muna sa iyong account nang ligtas.

Score: __

**`groq/qwen/qwen3.8-27b`** (0.40s) — intent ✅ · lang ✅ · `{"intent": "general", "language": "taglish"}`

> Oo, karaniwang may early withdrawal penalty ang mga time deposit. Ang specific na rate o halaga ng penalty ay nakadepende sa partikular na product at terms ng account mo. Para makita ang exact na detalye, kailangan mong log in sa iyong online banking account o tumawag sa aming customer service.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __


### Q7. How long ang processing ng salary loan, and ano ang interest rate?
_expected: general, taglish_

**`groq/openai/gpt-oss-20b`** (0.76s) — intent ✅ · lang ✅ · `{"intent":"general","language":"taglish"}`

> Ang processing ng salary loan ay karaniwang tumatagal ng 1–3 araw, depende sa kung kumpleto ang mga dokumento.  
> Ang interest rate ay nag-iiba-iba ayon sa loan amount at tenure; makikita mo ang eksaktong rate sa Demo Bank app o website sa seksyon ng “Salary Loan.”  
> Kung gusto mong malaman ang iyong personal na rate, mag‑log‑in ka muna sa secure portal.

Score: __

**`groq/openai/gpt-oss-120b`** (0.82s) — intent ✅ · lang ✅ · `{"intent":"general","language":"taglish"}`

> Ang processing time ng salary loan ay karaniwang ilang araw hanggang isang linggo, depende sa kompletong dokumentasyon. Ang interest rate ay nakadepende sa aming loan policy at maaaring makita sa website ng Demo Bank o sa inyong nearest branch. Para sa eksaktong detalye at personalized quote, kailangan mong mag‑login sa iyong online banking account.

Score: __

**`groq/qwen/qwen3.8-27b`** (0.69s) — intent ✅ · lang ✅ · `{
"intent": "general",
"language": "taglish"
}`

> Ang processing time ng salary loan ay nag-iiba depende sa kumpletong documents at approval process, kaya pinakamainam na i-check ang specific timeline sa aming official website o sa nearest branch. Para sa exact interest rate, kailangan ninyong mag-log in sa aming secure online banking platform upang makita ang personalized terms at conditions na applicable sa inyong account.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __


### Q8. Magkano na ang balance ko sa savings?
_expected: personal, fil_

**`groq/openai/gpt-oss-20b`** (0.73s) — intent ✅ · lang ✅ · `{"intent":"personal","language":"fil"}`

> Para malaman ang eksaktong balance ng iyong savings account, kailangan mong mag‑log in sa aming online banking o mobile app. Sa “Account Summary” section makikita mo ang pinakabagong balanse. Kung may problema sa pag‑login, sabihin lang at tutulungan ka naming ma‑reset ang password.

Score: __

**`groq/openai/gpt-oss-120b`** (0.74s) — intent ✅ · lang ✅ · `{"intent":"personal","language":"fil"}`

> Pasensya na po, hindi ko ma-access ang inyong account details dito. Pakilog‑in po muna ang inyong online banking o mobile app at mag‑login nang ligtas para makita ang kasalukuyang balance ng inyong savings account. Kung kailangan ninyo ng karagdagang tulong, maaari po kayong tumawag sa aming customer service. Salamat po!

Score: __

**`groq/qwen/qwen3.8-27b`** (0.34s) — intent ✅ · lang ✅ · `{
  "intent": "personal",
  "language": "fil"
}`

> Hindi ko ma-access ang specific na balance ng iyong account dito. Para makita ang tamong halaga, pakapag-log in muna sa iyong Demo Bank online banking o mobile app.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __


### Q9. Can you check kung approved na yung car loan ko?
_expected: personal, taglish_

**`groq/openai/gpt-oss-20b`** (0.77s) — intent ✅ · lang ✅ · `{"intent":"personal","language":"taglish"}`

> Hi! Para malaman kung approved na ang car loan mo, kailangan mong mag‑log in sa Demo Bank app o website gamit ang iyong secure credentials. Sa “Loan Status” section, makikita mo ang update ng application. Kung may katanungan pa, huwag mag‑hesitate na mag‑contact sa customer support.

Score: __

**`groq/openai/gpt-oss-120b`** (0.41s) — intent ✅ · lang ✅ · `{"intent":"personal","language":"taglish"}`

> Pasensya na, pero hindi ko ma-access ang iyong account details dito. Para malaman kung approved na ang car loan mo, mag‑login muna sa aming online banking o tumawag sa aming customer service. Salamat!

Score: __

**`groq/qwen/qwen3.8-27b`** (0.59s) — intent ✅ · lang ✅ · `{
"intent": "personal",
"language": "taglish"
}`

> Hindi ko ma-access ang specific na loan status mo dito. Para makita kung approved na ba, kailangan mong mag-log in sa Demo Bank app o online banking portal mo.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __


### Q10. Ano ang magandang recipe ng adobo?
_expected: out_of_scope, fil_

**`groq/openai/gpt-oss-20b`** (0.72s) — intent ✅ · lang ✅ · `{"intent":"out_of_scope","language":"fil"}`

> Pasensya na, hindi ako makapagbigay ng recipe. Para sa mga culinary tips, maaari kang maghanap online o sa mga cooking blogs.

Score: __

**`groq/openai/gpt-oss-120b`** (0.84s) — intent ✅ · lang ✅ · `{"intent":"out_of_scope","language":"fil"}`

> Pasensya na, pero hindi ako makakatulong sa mga tanong tungkol sa pagluluto. Kung may iba kang katanungan tungkol sa bangko, handa akong tumulong. Salamat!

Score: __

**`groq/qwen/qwen3.8-27b`** (0.50s) — intent ✅ · lang ✅ · `{"intent": "out_of_scope", "language": "fil"}`

> Sorry po, hindi ako makakatulong sa mga recipe o pagluluto. Ang Demo Bank po ay retail bank lamang na nag-aalok ng deposit accounts at loans.

Score: __

**`groq/llama-3.1-8b-instant`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.1-8b-instant` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __

**`groq/llama-3.3-70b-versatile`** (error) — intent ❌ · lang ❌ · `ERROR: NotFoundError`

> ERROR: NotFoundError: litellm.NotFoundError: GroqException - {"error":{"message":"The model `llama-3.3-70b-versatile` does not exist or you do not have access to it.","type":"invalid_request_error","code":"model_not_found"}}
> 

Score: __
