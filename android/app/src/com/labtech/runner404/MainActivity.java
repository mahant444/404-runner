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
  static final String WEB_CLIENT_ID = "1051872638952-h427oe4np57lhjgvhi08m4trf1ut8qau.apps.googleusercontent.com";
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
