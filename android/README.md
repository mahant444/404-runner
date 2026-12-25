# 404 Runner APK
- Built: 404-Runner.apk (927K, debug-signed, v2/v3 verified)
- Package: com.labtech.runner404, minSdk 24, target 34, sensorLandscape fullscreen WebView
- Game assets: copy of client/dist at build time (includes boot splash repair)
- Rebuild: bash ~/workspace/404-runner-apk/build-apk.sh (re-copies latest dist)
- Tooling in tools/: Temurin JDK 17, Android SDK platform 34 + build-tools 34 (direct dl.google.com zips; sdkmanager blocked by proxy auth)
- Caveats: leaderboard/server actions need network/backend - offline APK gameplay local; debug keystore, not Play Store release signing; no app icon yet

## Icon / legal / manifest (2026-12-26)
- AAA icon: sunset Vice gradient, bold 404 with golden vada-ring zero, RUNNER pill, skyline. Master `icon/ic_launcher_master_1024.png`, Play `icon/play_store_512.png`, generator `make-icon.py`. Legacy mipmaps mdpi-xxxhdpi + round + adaptive icon (mipmap-anydpi-v26, fg/bg layers) — Play Protect/installer now shows real icon, not default Android.
- Manifest: versionCode 2, versionName 1.1.0, icon/roundIcon set, hardwareAccelerated, cleartext off. Permissions only INTERNET, ACCESS_NETWORK_STATE, VIBRATE.
- Legal: `legal/privacy-policy.md/.html`, `legal/terms-and-conditions.md/.html`, bundled into APK at `assets/legal/` (file:///android_asset/legal/index.html) by build script. Contact muse-302b@muse.ai, Firebase/Firestore asia-south1 disclosed.
- Pipeline verified: test build badging shows icon='res/mipmap-anydpi-v26/ic_launcher.xml', version 2/1.1.0, 3 permissions, apksigner v2+v3. Rebuild after game build finishes for final APK; do not ship test build.

## Native Google Sign-In bridge (2026-12-26)
Manual AAR pipeline (Gradle plugin resolution blocked by egress proxy for Java):
`fetch-deps.py` downloads Credential Manager deps, `prepare-deps.py` merges
library manifests/resources, MainActivity exposes `window.AndroidAuth.signInWithGoogle()`
and calls back `__404AuthToken` / `__404AuthError`.
Build with the real web client ID (OAuth client_type 3 from google-services.json):
`WEB_CLIENT_ID=xxx.apps.googleusercontent.com bash build-apk.sh`
Debug SHA-1 to register in Firebase Console: 4C:40:FB:C9:90:41:DA:A8:AA:BF:7D:A1:D7:3F:86:CB:7C:3F:73:D0
