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

- Sign-up asks "Sou paciente" or "Sou médico".
- Each doctor has a short public **code** (6 characters, no 0/O/1/I/L).
- A patient links to a doctor by typing the code (that is the patient's
  consent; the link is active at once).
- A doctor adds a patient by email:
  - new email: the patient account is created without a password and is
    linked at once; the doctor gets an **activation link** to send (WhatsApp,
    since there is no email provider yet). The patient sets a password
    through it, and that validates the account;
  - existing patient: a **pending request**; the doctor sees nothing until
    the patient accepts.
- Either side can remove the link at any time; the doctor then loses access.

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
