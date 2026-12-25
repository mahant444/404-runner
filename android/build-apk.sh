set -e
export JAVA_HOME=~/workspace/404-runner-apk/tools/jdk17
export PATH=$JAVA_HOME/bin:$PATH
SDK=~/workspace/404-runner-apk/tools/android-sdk
BT=$SDK/build-tools/34.0.0
P=~/workspace/404-runner-apk/app
rm -rf $P/build $P/assets && mkdir -p $P/build/classes $P/src/com/labtech/runner404 $P/res/values
cp -r ~/workspace/ts-spaces/404-runner/client/dist $P/assets
# Legal pages bundled in-app: file:///android_asset/legal/index.html
mkdir -p $P/assets/legal
cp ~/workspace/404-runner-apk/legal/*.html $P/assets/legal/
# Regenerate AAA launcher icon assets if missing (master in icon/)
if [ ! -f $P/res/mipmap-xxxhdpi/ic_launcher.png ]; then python3 ~/workspace/404-runner-apk/make-icon.py; fi
# QA fix: ES-module scripts are CORS-blocked from file:// in Android WebView
# (stuck loading poster). Bundle has no import/export/import.meta, so load
# it as a classic deferred script instead.
sed -i 's/<script type="module" crossorigin src=/<script defer src=/' $P/assets/index.html
grep -q '<script defer src="./assets/' $P/assets/index.html
cat > $P/AndroidManifest.xml <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.labtech.runner404"
    android:versionCode="2"
    android:versionName="1.1.0">
    <!-- Only permissions the game actually needs (see legal/privacy-policy.md) -->
    <uses-permission android:name="android.permission.INTERNET"/>
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>
    <uses-permission android:name="android.permission.VIBRATE"/>
    <uses-feature android:name="android.hardware.touchscreen" android:required="false"/>
    <application
        android:label="404 Runner"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:theme="@android:style/Theme.NoTitleBar.Fullscreen"
        android:hardwareAccelerated="true"
        android:allowBackup="true"
        android:supportsRtl="true"
        android:usesCleartextTraffic="false">
        <activity android:name=".MainActivity" android:exported="true" android:screenOrientation="sensorLandscape" android:configChanges="orientation|screenSize|keyboardHidden|screenLayout|smallestScreenSize|density">
            <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
        </activity>
    </application>
</manifest>
XML
# Native Google Sign-In bridge (Credential Manager, manual AAR pipeline;
# Gradle plugin resolution is blocked by the egress proxy for Java).
# WEB_CLIENT_ID = OAuth client_type 3 from google-services.json; pass via env:
#   WEB_CLIENT_ID=xxx.apps.googleusercontent.com bash build-apk.sh
# Placeholder build shows a clear in-game error instead of invalid-action page.
python3 ~/workspace/404-runner-apk/fetch-deps.py
mkdir -p $P/build/classes $P/build/gen $P/build/dex
python3 ~/workspace/404-runner-apk/prepare-deps.py
cat > $P/src/com/labtech/runner404/MainActivity.java <<'JAVA'
package com.labtech.runner404;
import android.app.Activity; import android.os.Bundle; import android.os.CancellationSignal;
import android.view.*; import android.webkit.*;
import androidx.credentials.*;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.google.android.libraries.identity.googleid.*;
import org.json.JSONObject;
import java.util.concurrent.Executors;
public class MainActivity extends Activity {
  static final String WEB_CLIENT_ID = "__WEB_CLIENT_ID__";
  private WebView wv;
  protected void onCreate(Bundle b){ super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    wv=new WebView(this); setContentView(wv);
    WebSettings s=wv.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false); s.setAllowFileAccess(true); s.setAllowContentAccess(true);
    s.setAllowFileAccessFromFileURLs(true); s.setAllowUniversalAccessFromFileURLs(true);
    s.setLoadWithOverviewMode(true); s.setUseWideViewPort(true);
    wv.setWebViewClient(new WebViewClient()); wv.setWebChromeClient(new WebChromeClient());
    wv.addJavascriptInterface(new AuthBridge(), "AndroidAuth");
    wv.loadUrl("file:///android_asset/index.html");
  }
  public void onBackPressed(){ if(wv!=null && wv.canGoBack()) wv.goBack(); else super.onBackPressed(); }
  void callJs(String fn, String arg){
    final String js = "window."+fn+" && window."+fn+"("+JSONObject.quote(arg)+")";
    runOnUiThread(() -> wv.evaluateJavascript(js, null));
  }
  class AuthBridge {
    @JavascriptInterface public void signInWithGoogle(){
      if (WEB_CLIENT_ID.startsWith("PASTE_")) {
        callJs("__404AuthError", "Google sign-in not configured: WEB_CLIENT_ID missing in APK build");
        return;
      }
      runOnUiThread(() -> {
        try {
          GetGoogleIdOption option = new GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(false)
            .setServerClientId(WEB_CLIENT_ID)
            .setAutoSelectEnabled(false).build();
          GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(option).build();
          CredentialManager.create(MainActivity.this).getCredentialAsync(
            MainActivity.this, request, new CancellationSignal(),
            Executors.newSingleThreadExecutor(),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
              public void onResult(GetCredentialResponse result){
                Credential cred = result.getCredential();
                if (cred instanceof CustomCredential &&
                    GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(cred.getType())) {
                  callJs("__404AuthToken",
                    GoogleIdTokenCredential.createFrom(cred.getData()).getIdToken());
                } else callJs("__404AuthError", "Unexpected credential type");
              }
              public void onError(GetCredentialException e){
                if (e instanceof GetCredentialCancellationException) callJs("__404AuthError", "");
                else callJs("__404AuthError", e.getMessage() != null ? e.getMessage() : "Google sign-in failed");
              }
            });
        } catch (Exception e) {
          callJs("__404AuthError", e.getMessage() != null ? e.getMessage() : "Google sign-in failed");
        }
      });
    }
  }
}
JAVA
sed -i "s|__WEB_CLIENT_ID__|${WEB_CLIENT_ID:-PASTE_WEB_CLIENT_ID.apps.googleusercontent.com}|" $P/src/com/labtech/runner404/MainActivity.java
CP=$SDK/platforms/android-34/android.jar:$(paste -sd: $P/build/jars.txt)
javac -cp "$CP" -d $P/build/classes $P/src/com/labtech/runner404/MainActivity.java
# Compile app + library resources, link with merged manifest + R classes
$BT/aapt2 compile --dir $P/res -o $P/build/res-app.zip
RESZIPS="$P/build/res-app.zip"; i=0
while IFS= read -r d; do i=$((i+1)); $BT/aapt2 compile --dir "$d" -o $P/build/res-$i.zip; RESZIPS="$RESZIPS $P/build/res-$i.zip"; done < $P/build/resdirs.txt
$BT/aapt2 link -o $P/build/unsigned.apk -I $SDK/platforms/android-34/android.jar \
  --manifest $P/build/merged-manifest.xml -A $P/assets \
  --min-sdk-version 24 --target-sdk-version 34 \
  --java $P/build/gen --extra-packages "$(cat $P/build/packages.txt)" $RESZIPS
find $P/build/gen -name "*.java" > $P/build/r-sources.txt
if [ -s $P/build/r-sources.txt ]; then javac -cp "$CP" -d $P/build/classes @$P/build/r-sources.txt; fi
$BT/d8 --min-api 24 --lib $SDK/platforms/android-34/android.jar --output $P/build/dex \
  $(find $P/build/classes -name "*.class") $(cat $P/build/jars.txt)
cd $P/build/dex && zip -q ../unsigned.apk classes*.dex && cd - >/dev/null
$BT/zipalign -f 4 $P/build/unsigned.apk $P/build/aligned.apk
if [ ! -f $P/debug.keystore ]; then keytool -genkeypair -keystore $P/debug.keystore -alias debug -keyalg RSA -keysize 2048 -validity 10000 -storepass android -keypass android -dname "CN=404 Lab Tech, O=404 Lab Tech, C=IN" >/dev/null 2>&1; fi
$BT/apksigner sign --ks $P/debug.keystore --ks-pass pass:android --key-pass pass:android --out ~/workspace/404-runner-apk/404-Runner.apk $P/build/aligned.apk
$BT/apksigner verify --verbose ~/workspace/404-runner-apk/404-Runner.apk | head -5
$BT/aapt2 dump badging ~/workspace/404-runner-apk/404-Runner.apk | grep -E "^(package|sdkVersion|targetSdkVersion|uses-permission|application:|launchable-activity)"
ls -lh ~/workspace/404-runner-apk/404-Runner.apk; sha256sum ~/workspace/404-runner-apk/404-Runner.apk
