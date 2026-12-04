# Member app resilience on phones

Already in place: offline notice, safe-area padding on the member top bar, dock and content.

## What changes for members and coaches
1. **No login flash when reopening the home-screen app** — a short branded loading screen shows while the saved sign-in is restored; members land on their dashboard instead of briefly seeing the sign-in page.
2. **No endless spinners on weak studio Wi-Fi** — booking, cancelling, joining the waitlist, check-in and checkout stop waiting after 10 seconds and show "Connection interrupted — tap to retry". Retrying never books twice (the server already blocks duplicates).
3. **Actions blocked while offline** — Book, Cancel and Check-in buttons are disabled with a clear "You're offline" hint instead of failing.
4. **Smoother scrolling feel** — stop the page bounce and pull-to-refresh glitches inside the member, coach and admin app shells; public pages unchanged.
5. **Edge-to-edge check** — sheets, dialogs and the coach phone remote also respect the phone's home-bar area.

## Technical details
- `ProtectedRoute`/member guards: wait for `LazyAuthContext` session hydration (loading state) before redirecting; render a `AppSplash` skeleton.
- New `src/lib/withTimeout.ts` wrapping Supabase RPC/function calls (AbortSignal-based, 10 s), used by booking, cancel, waitlist, check-in and checkout mutations; toast with retry action.
- `useOnlineStatus` gates mutation buttons.
- CSS: `overscroll-behavior-y: contain` on member/staff shells; safe-area bottom padding on Vaul drawer content and display remote.
- Unit tests: timeout helper (resolves, times out, passes errors through).
- Verify in browser at phone size: reload signed-in member, simulated offline, simulated slow network.
