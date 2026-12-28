# Mobile MVP — Me and Work

The mobile redesign targets the employee daily loop on phone-sized viewports
(`< md`). Desktop layouts and server actions remain intact.

## Shell

- After login (password, Google OIDC, or two-factor) mobile viewports land on
  `/me/attendance` instead of `/dashboard` when no explicit safe `next` path is
  present; desktop keeps `/dashboard`.
- Fixed bottom navigation (`src/components/app-shell/mobile-bottom-nav.tsx`):
  - Attendance → `/me/attendance` (when the user has attendance/self access)
  - Leave → `/me/leave` (with `hris.leave.read`)
  - Work → `/approvals` for approvers, `/notifications` otherwise; unread
    notification badge on the tab
  - Me → `/me` hub
- Mobile header (`src/components/app-shell/app-header.tsx`): sidebar menu
  trigger, compact page title, notification bell, avatar account menu.
  Locale/theme controls remain available on desktop; mobile users reach them
  from Me → Settings.
- Sidebar remains available as a mobile sheet from the menu trigger. On
  desktop it defaults collapsed to an icon rail; the `sidebar_state` cookie
  remembers expansion.
- App content includes bottom padding for the fixed bar and safe-area inset.
- Page headers use responsive title sizing and wrapping actions while keeping
  one `h1`. On mobile root tabs (`/me`, attendance, leave, payslips, approvals,
  notifications) the duplicated page title/description block is visually
  hidden below `md` because the app header already carries the page label; the
  `h1` remains screen-reader accessible.

## Me section

- `/me` hub: identity card with photo, quick links (Profile, Attendance,
  Leave, Payslips), account settings links, sign out.
- `/me/attendance`: focused mobile today screen. The top area is borderless on
  the page canvas and centered: localized weekday/month-day/year on top, a
  full-width Geist live clock scaled to the viewport width over a soft primary-tinted
  radial gradient anchored at the bottom-right corner that bleeds from below
  the header to the bottom nav, then a deterministic
  daily motivational quote (in the display serif) with author, selected from
  `success-motivational-quotes` with a per-user sequence seeded by the user ID
  and advanced by date, so each user sees their own stable quote for the day. The hero and action area are centered
  between the app header and bottom navigation for balanced top/bottom
  margins. The clock uses an animated aurora-like text gradient: layered radial
  blobs from the theme accents (`--info`/`--success`, `--primary`/`--chart-3`,
  `--warning`/`--chart-2`, and `--chart-2`) drift independently over a
  primary-to-magenta base; reduced motion keeps the gradient static. After a bounded vertical margin the borderless attendance action
  area follows naturally: one plain four-column metric row (`Check-in`,
  `Check-out`, `Worked`, `Late`) sits above a large responsive `Start my day` /
  `End my day` CTA, followed by a two-up row of `History` and `Corrections`
  outline buttons on mobile, with type sizes scaling responsively by viewport
  width. The resting screen has no status
  badge and no work-mode toggle; work mode is chosen inside the punch bottom
  sheet, which already hosts it. Desktop quick-action buttons and leave-quota
  cards remain below the card on `md+`; mobile keeps only the History and
  Corrections actions under the CTA (leave lives on the Leave tab).
  The camera never starts while idle. Pressing the primary action reveals the
  verification stage: desktop expands inline with a left camera box and right
  controls; mobile opens a bottom sheet with a full-width camera and sticky
  action. The camera starts from that user action, offers a face guide, and one
  combined action captures the photo and submits the punch (auto-submit). If
  the camera is denied or unavailable, the stage offers upload fallback and
  retry. Check-out follows the same photo-required flow. Location failures keep
  the captured photo and expose manual coordinates inline. Leave balances are
  mobile-friendly rows/cards on the Leave tab; attendance history lives on its
  own page.
- `/me/attendance/history`: month calendar with status-colored days, month
  navigation, legend, selected-day detail panel and monthly summary. The
  selected day shows the check-in and check-out photos captured with the
  punches (or a No photo placeholder), each expandable in a dialog and fetched
  through an attendance-scoped photo route. Date-only grid math avoids timezone
  drift; desktop uses a two-column calendar/detail layout, mobile stacks them.
- `/me/leave`: leave requests are the primary content. Leave balances live on
  their own `/me/leave/balances` page reachable from the requests heading. On
  mobile the Request leave CTA is fixed above the bottom navigation in the
  thumb zone; desktop keeps it beside the balances link. Leave cancellation
  uses a bottom sheet on mobile and retains the desktop alert dialog. New
  leave request keeps a mobile-friendly form.
- `/me/payslips`: mobile card list with period, net pay, status and
  View/Print actions; desktop keeps the table.
- `/me/attendance/corrections`: mobile-friendly correction form and history
  cards.
- `/me/profile`: merged account/employee profile with compact photo card and
  touch-friendly forms.

## Work section

- `/approvals`: full-width Pending/Completed segmented filter, condensed
  cards, full-width Review action; detail page wraps safely on narrow screens.
- Approval decision: desktop stays inline card; mobile opens a bottom sheet
  with comment, Approve, Reject and Return in a sticky footer.
- `/notifications`: full-width All/Unread filter, full-width Mark all read,
  mobile feed rows with a dedicated mark-read row and 44px targets.

## Not in this MVP

- Mobile-specific layouts for People, Payroll, Hiring, Performance, Reports
  or Admin; they remain reachable via the sidebar menu.
- Offline data caching, push notifications, or native shells.
