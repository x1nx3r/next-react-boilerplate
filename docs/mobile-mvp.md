# Mobile MVP — Me and Work

The mobile redesign targets the employee daily loop on phone-sized viewports
(`< md`). Desktop layouts and server actions remain intact.

## Shell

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
- `/me/attendance`: focused mobile today screen. The top area shows a live
  clock, localized date, and a deterministic daily motivational quote selected
  from `success-motivational-quotes` by date. On mobile the attendance card is pushed
  to the bottom of the viewport, above the bottom navigation. It has no
  status badge; the four metrics (`Check-in`, `Check-out`, `Worked`, `Late`)
  are one horizontal row with compact plain columns, work mode is a compact
  control without a label, and the punch CTA is a 56px endpoint. On
  non-working days (configured public holiday, weekly day off, or approved
  leave) the punch card is replaced by a read-only state explaining the kind
  of non-working day; check-in/check-out is not offered. Stacked quick-action buttons
  and leave-quota cards are hidden below `md` (leave lives on the Leave tab,
  history on its own page, and history/correction access is in compact icon
  actions in the card header). The card shows a localized date, status badge,
  four metric tiles, a work-mode segmented control, and one primary
  check-in/check-out action. The camera never starts while idle. Pressing the
  primary action reveals the verification stage: desktop expands inline with
  a left camera box and right controls; mobile opens a bottom sheet with a
  full-width camera and sticky action. The camera starts from that user
  action, offers a face guide, and one combined action captures the photo and
  submits the punch (auto-submit). If the camera is denied or unavailable, the
  stage offers upload fallback and retry. Check-out follows the same
  photo-required flow. Location failures keep the captured photo and expose
  manual coordinates inline. Leave balances are mobile-friendly rows/cards on
  the Leave tab; attendance history lives on its own page.
- `/me/attendance/history`: month calendar with status-colored days, month
  navigation, legend, selected-day detail panel and monthly summary. Date-only
  grid math avoids timezone drift; desktop uses a two-column calendar/detail
  layout, mobile stacks them.
- `/me/leave`: compact leave balance cards, request cards, full-width New
  request CTA; leave cancellation uses a bottom sheet on mobile and retains
  the desktop alert dialog. New leave request keeps a mobile-friendly form.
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
