package app.potluck;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Message;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * PotLuck for Android: one screen that shows the business's own PotLuck web
 * app (the link the owner made in Google). The app only remembers that link.
 * All the data stays in the owner's Google Sheet.
 *
 * - The welcome screen (assets from apps/shared) is served at https://potluck.example/
 *   (a made-up address that never reaches the internet).
 * - The pages ask the app to do things by opening https://potluck.invalid/<command>,
 *   which the app catches: connect, disconnect, reload.
 * - Receipts and downloads are saved to Downloads, with Open and Share.
 * - Links outside PotLuck open in the phone's normal browser or app.
 */
public class MainActivity extends Activity {

    static final String WELCOME_HOST = "potluck.example";
    static final String COMMAND_HOST = "potluck.invalid";
    static final String WELCOME_URL = "https://" + WELCOME_HOST + "/welcome.html";
    static final String OFFLINE_URL = WELCOME_URL + "?view=offline";
    static final Pattern LINK = Pattern.compile(
            "^https://script\\.google\\.com/(a/macros/[A-Za-z0-9.-]+/|macros/)s/[A-Za-z0-9_-]{20,}/exec$");
    static final List<String> SAVE_TYPES = Arrays.asList(
            "application/pdf", "application/json", "text/csv", "text/html", "text/plain", "image/png", "image/jpeg",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    static final int PICK_FILE = 1;
    static final int ASK_STORAGE = 2;
    static final int PAPER = Color.rgb(0xF5, 0xF6, 0xF8);

    WebView web;
    SharedPreferences prefs;
    ValueCallback<Uri[]> filePick;
    boolean clearHistoryWhenLoaded;
    String[] waitingSave; // name, mime, base64: waiting for storage permission (Android 9 and older)

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        prefs = getSharedPreferences("potluck", MODE_PRIVATE);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(PAPER);
        web = new WebView(this);
        web.setBackgroundColor(PAPER);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        fitBars(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setSupportMultipleWindows(true);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " PotLuckApp/" + BuildConfig.VERSION_NAME + " (android)");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new Bridge(), "PotLuckAndroid");
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener((url, ua, disposition, mime, length) -> {
            if (url != null && url.startsWith("http")) openOutside(Uri.parse(url));
        });

        if (!openFromIntent(getIntent())) openSaved();
    }

    /** Android 15 draws apps under the status and navigation bars: keep PotLuck clear of them and of the keyboard. */
    private void fitBars(View root) {
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets b = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(b.left, b.top, b.right, b.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                c.setSystemBarsAppearance(light, light);
            }
        }
    }

    // ------------------------------------------------------------ the business link
    private String savedLink() { return prefs.getString("link", null); }

    private void openSaved() {
        String link = savedLink();
        load(link != null ? link : WELCOME_URL, true);
    }

    private void load(String url, boolean freshHistory) {
        clearHistoryWhenLoaded = freshHistory;
        web.loadUrl(url);
    }

    private void connect(String link, String hash) {
        if (link == null || !LINK.matcher(link).matches()) {
            Toast.makeText(this, "This link doesn't look like a PotLuck link.", Toast.LENGTH_LONG).show();
            return;
        }
        prefs.edit().putString("link", link).apply();
        load(link + (hash != null && !hash.isEmpty() ? "#" + hash : ""), true);
    }

    private void disconnect() {
        prefs.edit().remove("link").apply();
        WebStorage.getInstance().deleteAllData();
        CookieManager.getInstance().removeAllCookies(null);
        web.clearCache(true);
        load(WELCOME_URL, true);
    }

    /** "Open in the PotLuck app" from a join page in the browser: potluck://join?u=<link>&c=<code> */
    private boolean openFromIntent(Intent intent) {
        Uri d = intent == null ? null : intent.getData();
        if (d == null || !"potluck".equals(d.getScheme()) || !"join".equals(d.getHost())) return false;
        final String link = d.getQueryParameter("u");
        String code = d.getQueryParameter("c");
        final String hash = "join=" + (code == null ? "" : code.replaceAll("[^A-Za-z0-9]", ""));
        if (link == null || !LINK.matcher(link).matches()) return false;
        String current = savedLink();
        if (current != null && !current.equals(link)) {
            new AlertDialog.Builder(this)
                    .setTitle("Join another business?")
                    .setMessage("This phone is connected to a business already. Joining this one means leaving it on this phone. Your login there is kept in its business.")
                    .setPositiveButton("Join", (dlg, w) -> connect(link, hash))
                    .setNegativeButton("Cancel", (dlg, w) -> { if (web.getUrl() == null) openSaved(); })
                    .show();
            if (web.getUrl() == null) openSaved();
            return true;
        }
        connect(link, hash);
        return true;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openFromIntent(intent);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    // ------------------------------------------------------------- page handling
    static boolean isPotLuckHost(String host) {
        if (host == null) return false;
        return host.equals(WELCOME_HOST) || host.equals("script.google.com") || host.endsWith(".googleusercontent.com");
    }

    private void command(Uri u) {
        String path = u.getPath() == null ? "" : u.getPath();
        switch (path) {
            case "/connect": connect(u.getQueryParameter("u"), u.getQueryParameter("h")); break;
            case "/disconnect": disconnect(); break;
            case "/reload": openSaved(); break;
            case "/welcome": load(WELCOME_URL, false); break;
            default: break;
        }
    }

    private void openOutside(Uri u) {
        try {
            Intent i;
            if ("intent".equals(u.getScheme())) {
                i = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME);
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null);
                i.setSelector(null);
            } else {
                i = new Intent(Intent.ACTION_VIEW, u);
            }
            startActivity(i);
        } catch (ActivityNotFoundException | java.net.URISyntaxException e) {
            Toast.makeText(this, "No app on this phone can open that link.", Toast.LENGTH_LONG).show();
        }
    }

    class Pages extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            String scheme = u.getScheme() == null ? "" : u.getScheme();
            if (COMMAND_HOST.equals(u.getHost())) { command(u); return true; }
            if (!req.isForMainFrame()) return false;
            if (scheme.equals("https") && isPotLuckHost(u.getHost())) return false;
            if (scheme.equals("blob") || scheme.equals("data") || scheme.equals("about")) return false;
            openOutside(u);
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!WELCOME_HOST.equals(u.getHost())) return null;
            String name = u.getPath() == null ? "" : u.getPath().replaceFirst("^/", "");
            if (name.isEmpty()) name = "welcome.html";
            if (!name.matches("[A-Za-z0-9_-]+\\.(html|css|js|svg|png)")) return notFound();
            try {
                InputStream in = getAssets().open(name);
                WebResourceResponse r = new WebResourceResponse(mimeOf(name), "utf-8", in);
                Map<String, String> h = new HashMap<>();
                h.put("Cache-Control", "no-store");
                r.setResponseHeaders(h);
                return r;
            } catch (IOException e) {
                return notFound();
            }
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (clearHistoryWhenLoaded) { view.clearHistory(); clearHistoryWhenLoaded = false; }
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (req.isForMainFrame() && !WELCOME_HOST.equals(req.getUrl().getHost())) load(OFFLINE_URL, true);
        }
    }

    static WebResourceResponse notFound() {
        WebResourceResponse r = new WebResourceResponse("text/plain", "utf-8", null);
        r.setStatusCodeAndReasonPhrase(404, "Not found");
        return r;
    }

    static String mimeOf(String name) {
        if (name.endsWith(".html")) return "text/html";
        if (name.endsWith(".css")) return "text/css";
        if (name.endsWith(".js")) return "application/javascript";
        if (name.endsWith(".svg")) return "image/svg+xml";
        if (name.endsWith(".png")) return "image/png";
        return "application/octet-stream";
    }

    class Chrome extends WebChromeClient {
        /** Choosing a logo or photo from the gallery. */
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (filePick != null) filePick.onReceiveValue(null);
            filePick = callback;
            try {
                startActivityForResult(params.createIntent(), PICK_FILE);
            } catch (ActivityNotFoundException e) {
                filePick = null;
                callback.onReceiveValue(null);
                return false;
            }
            return true;
        }

        /** A link that wants a new window (WhatsApp, help pages) opens outside the app. */
        @Override
        public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture, Message result) {
            WebView probe = new WebView(MainActivity.this);
            probe.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                    Uri u = r.getUrl();
                    if (COMMAND_HOST.equals(u.getHost())) command(u);
                    else if (!"blob".equals(u.getScheme())) openOutside(u);
                    v.destroy();
                    return true;
                }
            });
            WebView.WebViewTransport t = (WebView.WebViewTransport) result.obj;
            t.setWebView(probe);
            result.sendToTarget();
            return true;
        }
    }

    @Override
    protected void onActivityResult(int request, int code, Intent data) {
        super.onActivityResult(request, code, data);
        if (request == PICK_FILE && filePick != null) {
            filePick.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(code, data));
            filePick = null;
        }
    }

    // ------------------------------------------------------------ saving files
    /** Called from the PotLuck page: window.PotLuckAndroid.saveFile(name, mime, base64). */
    class Bridge {
        @JavascriptInterface
        public String version() { return BuildConfig.VERSION_NAME; }

        @JavascriptInterface
        public void saveFile(String name, String mime, String base64) {
            runOnUiThread(() -> save(name, mime, base64));
        }
    }

    private void save(String name, String mime, String base64) {
        if (name == null || mime == null || base64 == null || !SAVE_TYPES.contains(mime) || base64.length() > 40_000_000) {
            Toast.makeText(this, "This file can't be saved.", Toast.LENGTH_LONG).show();
            return;
        }
        String safe = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (safe.isEmpty()) safe = "PotLuck file";
        if (safe.length() > 120) safe = safe.substring(0, 120);
        byte[] bytes;
        try { bytes = Base64.decode(base64, Base64.DEFAULT); } catch (IllegalArgumentException e) { bytes = null; }
        if (bytes == null) { Toast.makeText(this, "This file can't be saved.", Toast.LENGTH_LONG).show(); return; }

        if (Build.VERSION.SDK_INT >= 29) {
            try {
                ContentValues v = new ContentValues();
                v.put(MediaStore.Downloads.DISPLAY_NAME, safe);
                v.put(MediaStore.Downloads.MIME_TYPE, mime);
                v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (uri == null) throw new IOException("no uri");
                try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out == null) throw new IOException("no stream");
                    out.write(bytes);
                }
                saved(safe, mime, uri);
            } catch (IOException e) {
                Toast.makeText(this, "Couldn't save " + safe + ". Is the phone full?", Toast.LENGTH_LONG).show();
            }
            return;
        }
        // Android 9 and older
        if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            waitingSave = new String[] { safe, mime, base64 };
            requestPermissions(new String[] { Manifest.permission.WRITE_EXTERNAL_STORAGE }, ASK_STORAGE);
            return;
        }
        try {
            File dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            if (!dir.exists() && !dir.mkdirs()) throw new IOException("no folder");
            File f = new File(dir, safe);
            String stem = safe.contains(".") ? safe.substring(0, safe.lastIndexOf('.')) : safe;
            String ext = safe.contains(".") ? safe.substring(safe.lastIndexOf('.')) : "";
            for (int n = 1; f.exists() && n < 1000; n++) f = new File(dir, stem + " (" + n + ")" + ext);
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(bytes); }
            final String shown = f.getName();
            MediaScannerConnection.scanFile(this, new String[] { f.getAbsolutePath() }, new String[] { mime },
                    (path, uri) -> runOnUiThread(() -> saved(shown, mime, uri)));
        } catch (IOException e) {
            Toast.makeText(this, "Couldn't save " + safe + ". Is the phone full?", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] perms, int[] results) {
        super.onRequestPermissionsResult(request, perms, results);
        if (request != ASK_STORAGE || waitingSave == null) return;
        String[] w = waitingSave;
        waitingSave = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) save(w[0], w[1], w[2]);
        else Toast.makeText(this, "PotLuck needs storage permission to save files to Downloads.", Toast.LENGTH_LONG).show();
    }

    /** "Saved to Downloads" with Open and Share (for example to WhatsApp). */
    private void saved(String name, String mime, Uri uri) {
        if (isFinishing()) return;
        AlertDialog.Builder b = new AlertDialog.Builder(this)
                .setTitle("Saved to Downloads")
                .setMessage(name)
                .setNeutralButton("Close", null);
        if (uri != null) {
            b.setPositiveButton("Open", (d, w) -> {
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, mime);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivity(Intent.createChooser(i, "Open with")); }
                catch (ActivityNotFoundException e) { Toast.makeText(this, "No app on this phone can open this file.", Toast.LENGTH_LONG).show(); }
            });
            b.setNegativeButton("Share", (d, w) -> {
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, uri);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivity(Intent.createChooser(i, "Share with")); }
                catch (ActivityNotFoundException e) { Toast.makeText(this, "No app on this phone can share this file.", Toast.LENGTH_LONG).show(); }
            });
        }
        b.show();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
