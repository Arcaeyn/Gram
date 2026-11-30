# App Store submission

What's already handled in the code, what to enter in App Store Connect, and the risk that's left.

## Already handled in the app

- **No private APIs.** The session limit used to quit the app through a hidden `UIApplication.suspend` call, which is grounds for rejection (2.5.1) and against Apple's rule that apps never quit themselves. It now shows the "Time's up" lock screen instead.
- **Privacy manifest** (`PrivacyInfo.xcprivacy`): no tracking, no collected data, UserDefaults reason `CA92.1`.
- **Export compliance**: `ITSAppUsesNonExemptEncryption = NO` (only Apple's HTTPS).
- **Permission prompts** for camera, microphone and photos, each saying what it's for.
- **Account deletion (5.1.1(v))**: Settings → About → "Delete your Instagram account" opens Instagram's own deletion page.
- **Privacy policy and support links** in Settings → About.
- **"Not affiliated with Instagram or Meta"** disclaimer in Settings and on the welcome screen.
- **App icon**: 1024×1024, no alpha, original matte black artwork (no Instagram logo or colors).
- **Reporting and blocking content (1.2)**: Instagram's own report, block and mute tools all work inside the app.
- **External links** open in Safari View Controller. `instagram://` links are ignored so the app never bounces to Instagram.
- Release build for a device compiles with no warnings.

## App Store Connect

| Field | Value |
| --- | --- |
| Name | Unscroll (don't put "Instagram" in the name or subtitle). Full listing text is in `Marketing/listing.md` |
| Subtitle | Just your friends. Then stop. |
| Category | Social Networking (secondary: Productivity) |
| Privacy policy URL | https://github.com/Arcaeyn/Unscroll/blob/main/PRIVACY.md |
| Support URL | https://github.com/Arcaeyn/Unscroll/issues |
| App Privacy | "Data Not Collected" |
| Age rating | Answer **Yes** to "Unrestricted Web Access" (links open in Safari View Controller) and to user-generated content. Apple will set the rating from your answers. |
| Price | Free |

In the description you may say the app works with Instagram ("for people who use Instagram"). Don't use Instagram's logo or screenshots of Instagram's branding as the main image, and don't call it an official Instagram app.

### Review notes (paste into "Notes" and fill in the account)

> Unscroll is a screen-time and focus tool for people who use Instagram. It shows Instagram's mobile website in a WKWebView and hides the Reels tab, suggested posts and ads, with a daily or per-session time limit. The user signs in on Instagram's own login page; the app never sees the password and has no backend.
>
> Demo Instagram account: username ______ / password ______ (no two-factor authentication).
>
> To see the features: Home shows only accounts the demo account follows. The Reels tab is removed. Open Settings by tapping the timer at the top. Set Time limit to 5 min to see the lock screen.

Make a dedicated Instagram account for review: follow a few accounts, turn off two-factor, and log in once from the same region so Instagram doesn't challenge the reviewer's login.

## Remaining risk: be ready for this

No code change can remove these. They come from what the app is:

1. **5.2.2 (third-party services)**: Apple can ask for proof that you're allowed to show Instagram's content. Instagram's Terms of Use don't allow accessing or modifying the service through unauthorized means, and Meta doesn't give permission for this. This is the most likely reason for rejection. Apps that wrap Instagram's website do get through review sometimes, but often get pulled later after a complaint from Meta.
2. **4.2 (minimum functionality)**: a website in a wrapper can be rejected. The screen-time limit, filtering and lockout are what make Unscroll more than a wrapper; say so in the notes, as above.
3. **Instagram itself**: if Instagram changes its website or blocks the app's traffic, features break, and reviewers reject apps that don't work while they test.

If it's rejected under 5.2.2, the realistic options are: getting written permission from Meta, or shipping the same filtering and limits as a **Safari Web Extension** (content blockers and extensions that change what a website shows are a normal, accepted App Store category).
