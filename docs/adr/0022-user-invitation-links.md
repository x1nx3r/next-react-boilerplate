# 0022 — User invitation links for password setup

- Status: accepted
- Date: 2026-12-29

## Context

Employee provisioning and manual user creation can create a Better Auth user
without a `credential` account. Without SMTP configured, the Forgot password
flow cannot deliver a reset link, so a newly created account has no way to set
its first password. Admins need a link they can share directly, and a way to
issue a replacement link later.

## Decision

- Add a `UserInvitation` table storing only the SHA-256 hash of a 256-bit
  random token, with tenant/user foreign keys, `expiresAt`, `usedAt` and
  `revokedAt`. The raw token is returned once to the authorized admin and is
  never stored or written to audit logs.
- Links expire after 7 days and are single-use. The public
  `/accept-invitation?token=...` page lets the account owner set a password.
  Accepting an invitation creates a `credential` account when missing,
  replaces the password when present, revokes sessions, marks the invitation
  used and revokes any other active invitations for that user.
- Issuing and regenerating a link requires `hris.identity.user.manage`,
  tenant scope, the platform-admin protection rule and forbids self-service.
  Only `ACTIVE` and `PENDING_ACTIVATION` accounts are eligible. Regenerating
  revokes the previous active invitation and writes a sensitive
  `IDENTITY_INVITATION_ISSUED` audit event.
- Acceptance does not bypass the activation gate: a `PENDING_ACTIVATION`
  account still has its password set but cannot sign in until activated.
  Accepting audits `IDENTITY_INVITATION_ACCEPTED` and is rate limited.
- Active invitations are revoked when a user is suspended/revoked, loses
  access through provisioning, changes email or password, or signs in
  successfully. `/admin/users` gets an Invitation link action per eligible
  user; manual Create user returns the first link immediately when no initial
  password is supplied.

## Consequences

- Admins can hand a new employee a working password-setup link immediately,
  and regenerate it at any time when it expires, is lost or needs rotation.
- The link remains a bearer secret until used or revoked. Admins must copy it
  when shown; the database stores only its hash.
- No new environment variable or mail dependency is introduced.
