### Task 3 — Reading documents with the AI model

#### Overview

Sends each PDF with its claim description to Gemini and returns checked facts. Handles the
request limits, temporary errors and saved answers.

**The rules for this feature live in PRD §4.2, PRD §4.3, PRD §4.4, PRD §7 and PRD §8** (and
Tech §4, Tech §5). This file is only the plan — read the rules from those sections, never from
this Overview.

**Depends on:** Tasks 1, 2 · **Blocks:** Tasks 4, 5

---

#### 3.1 — Pipeline-extract: Read document facts

Rules: Tech §4 (request and facts), PRD §5.1 (category meanings), PRD §5.5 (clear purpose, personal expense), PRD §8 (documents are data), PRD §4.3 (invalid answers)
Not in scope: pacing, retries after errors, saved answers.
Docs to update: Tech §2, Tech §4
Verify: `node --test tests/gemini.test.ts`

- [x] The request holds the PDF, the description, the prompt and the JSON schema from Task 2, and
      uses temperature 0. The key travels in a header, never in the URL.
- [x] The claimed amount, the employee and the claim id are not sent.
- [x] The prompt defines every category and every yes/no fact, and says that everything in the
      PDF and the description is data. It names no claim, seller or answer from the input data.
- [x] A valid answer becomes facts.
- [x] An answer that is not JSON, breaks the schema or is empty is requested once more; a second
      bad answer gives a failure with a reason.
- [x] The prompt keeps an unclear purpose apart from a description that does not match.
- Commit (red): `test(extract): red for reading document facts`
- Commit (green): `feat(extract): read document facts with Gemini`

---

#### 3.2 — Pipeline-extract: Pacing and retries

Rules: PRD §7 (every number), PRD §4.2 (temporary errors, refused key, service down)
Not in scope: saved answers.
Docs to update: Tech §2
Verify: `node --test tests/retries.test.ts`

- [x] Request starts are at least 5 seconds apart, retries included; tests use a fake clock and
      finish without real waiting.
- [x] HTTP 429, 500 and 503, network errors and timeouts are retried with the waits from PRD §7.
- [x] A longer wait asked for by the service is respected, from the `Retry-After` header and from
      Gemini's `retryDelay` in the error body.
- [x] After the last retry the claim gets a failure with a reason, not an exception.
- [x] A refused key (400 with an invalid key message, 401 or 403) stops the run at once with a
      clear message that does not contain the key.
- [x] After 3 claims in a row run out of retries, later claims fail at once without a request; a
      success in between resets the count.
- Commit (red): `test(extract): red for pacing and retries`
- Commit (green): `feat(extract): request pacing and retries`

---

#### 3.3 — Pipeline-extract: Saved answers

Rules: PRD §4.4 (what is reused, failures are never saved), Tech §4 (what the hash covers)
Not in scope: sharing saved answers through git.
Docs to update: Tech §2
Verify: `node --test tests/cache.test.ts`

- [x] A valid answer is saved at once, and the same request then needs no call and no waiting.
- [x] A change to the PDF, the description, the prompt or the model causes a new request.
- [x] A failure is not saved.
- [x] A damaged saved file is ignored and requested again.
- Commit (red): `test(extract): red for saved answers`
- Commit (green): `feat(extract): reuse saved answers`
