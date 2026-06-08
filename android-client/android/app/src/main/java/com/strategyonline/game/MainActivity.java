package com.strategyonline.game;

import android.content.Intent;
import android.net.Uri;
import android.webkit.DownloadListener;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  // The in-app updater navigates the WebView to the new APK URL. A bare WebView ignores
  // downloads, so the "ОБНОВИТЬ" button would do nothing. Hand the APK URL to the system
  // (browser / package installer) instead, which downloads it and launches the installer.
  @Override
  public void onStart() {
    super.onStart();
    if (getBridge() != null && getBridge().getWebView() != null) {
      getBridge().getWebView().setDownloadListener(new DownloadListener() {
        @Override
        public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                    String mimetype, long contentLength) {
          try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
          } catch (Exception e) { /* no browser / installer available — ignore */ }
        }
      });
    }
  }
}
