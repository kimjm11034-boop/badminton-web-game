package com.shuttlepark.app;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.CapConfig;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * Shuttle Park app shell (12-08). The app opens the live web game, so the app and the web share one server, one set of
 * accounts and the same rooms; a web deploy updates the app without a store release.
 *
 * - Full screen (system bars hidden, a swipe shows them for a moment), screen kept on, the page's text size fixed at
 *   100% so a large system font cannot break the court layout. Portrait and landscape both follow the phone
 *   (android:screenOrientation="fullUser" in the manifest; the web already lays out both).
 * - Server address: BuildConfig.SERVER_URL per flavour (prod = live site, staging = staging site). The test app can
 *   override it (a PC dev server on the home Wi-Fi) through {@link ShuttleAppPlugin}; the override is kept in
 *   SharedPreferences and written into a copy of capacitor.config.json before the bridge starts.
 * - Test app: the icon's long-press shortcut "서버 바꾸기" opens the server menu (www/offline.html in menu mode).
 */
public class MainActivity extends BridgeActivity {

    static final String PREFS = "shuttle-app";
    static final String KEY_SERVER = "server";
    static final String ACTION_SERVER_MENU = "com.shuttlepark.app.SERVER_MENU";

    /** True while the local page shows the test app's server menu rather than an offline notice. */
    boolean serverMenu;

    static String serverUrl(Context context) {
        if (BuildConfig.TEST_APP) {
            String saved = context.getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_SERVER, "");
            if (saved != null && !saved.isEmpty()) return saved;
        }
        return BuildConfig.SERVER_URL;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ShuttleAppPlugin.class);
        CapConfig flavoured = flavouredConfig();
        if (flavoured != null) config = flavoured;
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (bridge != null) {
            WebView web = bridge.getWebView();
            web.getSettings().setTextZoom(100);
        }
        hideSystemBars();
        if (ACTION_SERVER_MENU.equals(getIntent().getAction())) {
            openServerMenu();
            // recreate() after a server change keeps the intent - do not reopen the menu then
            setIntent(new Intent(Intent.ACTION_MAIN));
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null && ACTION_SERVER_MENU.equals(intent.getAction())) openServerMenu();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    /** Test app only: show the local server menu (the same page as the offline notice). */
    void openServerMenu() {
        if (!BuildConfig.TEST_APP || bridge == null) return;
        serverMenu = true;
        String page = bridge.getErrorUrl();
        if (page != null) bridge.getWebView().loadUrl(page);
    }

    /**
     * capacitor.config.json from the assets with this flavour's server and user agent, saved in the app's files and
     * loaded from there. Returns null (Capacitor then reads the assets as usual) if anything goes wrong.
     */
    private CapConfig flavouredConfig() {
        try (InputStream in = getAssets().open("capacitor.config.json")) {
            JSONObject json = new JSONObject(new String(in.readAllBytes(), StandardCharsets.UTF_8));
            String url = serverUrl(this);
            JSONObject server = json.optJSONObject("server");
            if (server == null) server = new JSONObject();
            server.put("url", url);
            server.put("cleartext", url.startsWith("http://"));
            json.put("server", server);
            String agent = json.optString("appendUserAgent", "ShuttleParkApp/1");
            json.put("appendUserAgent", BuildConfig.TEST_APP ? agent + " ShuttleParkTest" : agent);

            File dir = new File(getFilesDir(), "capacitor");
            if (!dir.isDirectory() && !dir.mkdirs()) return null;
            try (FileOutputStream out = new FileOutputStream(new File(dir, "capacitor.config.json"))) {
                out.write(json.toString().getBytes(StandardCharsets.UTF_8));
            }
            return CapConfig.loadFromFile(this, dir.getAbsolutePath());
        } catch (Exception e) {
            return null;
        }
    }
}
