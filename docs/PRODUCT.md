# Product direction (from the author, 2026-12-09)

MYBODY started as one doctor's longitudinal record (the legacy app, where
only the doctor logs in and keeps a list of patients). The author now wants
it to be **an app the patient uses, shared with their doctors**:

- **The patient** has an account, sees their own avatar and their own
  information, and shares daily data and vital signs with their doctors.
  Later: data comes in from a smartwatch.
- **The doctor** works "backstage": uploads the longitudinal information
  (exams, medications, consultations). **Only the doctor changes that
  information; the patient can only see it.**
- A patient can be followed by **one or more doctors**.
- Possibly served from the doctor's own domain (e.g. drglaubercarvalho.com.br)
  and passed on to other doctors.

## Accounts and consent (built: Phase 1b)

- Sign-up asks "Sou paciente" or "Sou médico", and the email must be
  confirmed (link by email) before the first login. Doctor sign-up is open
  to anyone: an **accepted risk** (decided 2026-12-10). A doctor account
  sees nothing until a patient links to it, so the harm is limited to
  someone posing as a doctor to a patient who trusts them.
- Each doctor has a short public **code** (6 characters, no 0/O/1/I/L).
- **A link (vinculo) is only ever created by a patient action**:
  - the patient types the doctor's code (or opens the doctor's shared link,
    which pre-fills the code; the patient still confirms);
  - the doctor **invites by email**: the invite goes to the patient's
    inbox, never to the doctor. The patient opens it and either creates an
    account (the email is proven by the link) or logs in, then accepts.
    A patient who already has an account also sees the invite inside the
    app and can accept or refuse there.
- The doctor gets the same answer ("convite enviado") whether or not the
  email has an account: the app never tells a doctor who uses it.
- Either side can remove the link at any time; the doctor then loses access.
- Password reset by email (link valid 1 hour).

## Who can do what (target)

| Data | Patient | Linked doctor |
|---|---|---|
| Profile (name, birth date, sex, skin) | edit | view |
| Daily data, symptoms, vital signs (manual or smartwatch) | add | view |
| Exams, medications, consultations, system assessments | view | add / edit |
| Clinical findings (longitudinal analysis) | view | view |
| Avatar | view (own body) | view (each patient) |

## What to drop from the legacy

The legacy carried things that made sense only for a hand-made single HTML
file: the "why can't I log in" diagnostics screen, the sign-up declaration
checkbox, long notice pages, Firebase setup hints. The new app uses normal
app conventions: plain login, a privacy-policy link, short error messages.
