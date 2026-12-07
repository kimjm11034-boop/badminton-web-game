package com.shuttlepark.app;

import android.content.Context;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Small native helper for the local page (www/offline.html): which app this is, which server it opens, and - in the
 * test app only - switching that server. Called as Capacitor.nativePromise('ShuttleApp', ...).
 */
@CapacitorPlugin(name = "ShuttleApp")
public class ShuttleAppPlugin extends Plugin {

    @PluginMethod
    public void info(PluginCall call) {
        MainActivity activity = (MainActivity) getActivity();
        JSObject out = new JSObject();
        out.put("testApp", BuildConfig.TEST_APP);
        out.put("server", MainActivity.serverUrl(getContext()));
        out.put("defaultServer", BuildConfig.SERVER_URL);
        out.put("version", BuildConfig.VERSION_NAME);
        out.put("menu", activity != null && activity.serverMenu);
        // the menu flag is for this one page view; a later offline notice is a plain notice again
        if (activity != null) activity.serverMenu = false;
        call.resolve(out);
    }

    /** Test app: {url: "http://192.168.0.10:5173"} saves a server, {url: ""} returns to the default. Restarts the page. */
    @PluginMethod
    public void setServer(PluginCall call) {
        if (!BuildConfig.TEST_APP) {
            call.reject("정식 앱에서는 서버를 바꿀 수 없습니다.");
            return;
        }
        String url = call.getString("url", "").trim();
        if (!url.isEmpty() && !url.matches("^https?://[^\\s/]+(:\\d+)?/?$")) {
            call.reject("주소 형식을 확인해 주세요. 예: http://192.168.0.10:5173");
            return;
        }
        url = url.replaceAll("/$", "");
        getContext().getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE).edit().putString(MainActivity.KEY_SERVER, url).apply();
        call.resolve();
        getActivity().runOnUiThread(() -> getActivity().recreate());
    }

    /** Leave the menu and open the current server again. */
    @PluginMethod
    public void reload(PluginCall call) {
        call.resolve();
        getActivity().runOnUiThread(() -> getActivity().recreate());
    }
}
