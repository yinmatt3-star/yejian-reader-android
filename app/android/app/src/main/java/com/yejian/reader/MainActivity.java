package com.yejian.reader;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.view.ActionMode;
import android.view.Gravity;
import android.view.Menu;
import android.view.MenuInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.PopupMenu;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Field;
import java.net.HttpURLConnection;
import java.net.ProtocolException;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends BridgeActivity {
    private static final String CLOUD_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36";

    private WebView webView;
    private int safeTop = 0;
    private int safeBottom = 0;
    private int safeLeft = 0;
    private int safeRight = 0;
    private boolean darkIcons = true;
    // 正文里有选区时置 true：原生层给系统一个「空 ActionMode」，
    // 屏蔽复制 / 全选 / 翻译浮条，但保留选区与拖动手柄。
    private volatile boolean selectionMenuSuppressed = false;

    private final ExecutorService cloudExecutor = Executors.newCachedThreadPool();
    private FrameLayout cloudOverlay;
    private WebView cloudWebView;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 全屏铺满：WebView 一直绘制到状态栏 / 导航栏下面，
        // 可点击区域由前端 CSS 安全区变量（--safe-top 等）留出，避免顶部再露出系统灰条。
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        // 老系统不支持深色系统栏图标：给它一个深色底，避免白色图标看不见
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            getWindow().setStatusBarColor(Color.parseColor("#33000000"));
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            getWindow().setNavigationBarColor(Color.parseColor("#1A1A1A"));
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // 关掉系统自动加的遮罩，否则浅色纸张上会压出一条半透明灰条
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            // 刘海屏 / 挖孔屏横屏时也铺满，不裁出黑边
            WindowManager.LayoutParams attributes = getWindow().getAttributes();
            attributes.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(attributes);
        }
        applyBarIcons(true);

        webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            // WebView 首帧也铺品牌米色，避免页面 CSS/JS 加载前出现白屏闪烁
            webView.setBackgroundColor(Color.rgb(0xE8, 0xE3, 0xD9));
            webView.addJavascriptInterface(new SystemBarsBridge(), "AndroidSystemBars");
            // 2.0 网盘导入：WebDAV / 原生下载 / 应用内网盘页面
            webView.addJavascriptInterface(new CloudBridge(), "AndroidCloud");
        }

        // 系统栏 / 刘海高度换算成 dp 后写进 CSS 变量；旋转、手势条切换时自动重算
        ViewCompat.setOnApplyWindowInsetsListener(
                getWindow().getDecorView(),
                (view, windowInsets) -> {
                    Insets bars = windowInsets.getInsets(
                            WindowInsetsCompat.Type.systemBars()
                                    | WindowInsetsCompat.Type.displayCutout());
                    float density = getResources().getDisplayMetrics().density;
                    updateInsets(
                            Math.round(bars.top / density),
                            Math.round(bars.bottom / density),
                            Math.round(bars.left / density),
                            Math.round(bars.right / density));
                    return windowInsets;
                });
        ViewCompat.requestApplyInsets(getWindow().getDecorView());
    }

    @Override
    public void onResume() {
        super.onResume();
        // 个别机型从后台回来会重置系统栏样式，恢复一次
        applyBarIcons(darkIcons);
    }

    @Override
    public void onPause() {
        // 网盘登录态保存在 WebView CookieManager，及时落盘，避免进程被杀后要重新登录
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
        }
        super.onPause();
    }

    @Override
    public void onDestroy() {
        hideCloudWeb();
        cloudExecutor.shutdownNow();
        super.onDestroy();
    }

    /**
     * 屏蔽 Android 系统文字选中菜单（复制 / 全选 / 翻译 / 网页搜索）。
     * 返回 null 会让 Chromium 认为「选区 UI 不可用」从而清掉选区，所以必须返回
     * 一个什么都不画、但遵循 ActionMode 生命周期的空模式。
     */
    @Override
    public ActionMode onWindowStartingActionMode(ActionMode.Callback callback, int type) {
        if (selectionMenuSuppressed
                && callback != null
                && type == ActionMode.TYPE_FLOATING) {
            return new NoOpActionMode(getWindow().getDecorView(), callback);
        }
        return super.onWindowStartingActionMode(callback, type);
    }

    @Override
    public ActionMode onWindowStartingActionMode(ActionMode.Callback callback) {
        if (selectionMenuSuppressed && callback != null) {
            return new NoOpActionMode(getWindow().getDecorView(), callback);
        }
        return super.onWindowStartingActionMode(callback);
    }

    private static class NoOpActionMode extends ActionMode {
        private final View host;
        private final ActionMode.Callback callback;
        private final Menu menu;
        private boolean finished = false;

        NoOpActionMode(View host, ActionMode.Callback callback) {
            this.host = host;
            this.callback = callback;
            this.menu = new PopupMenu(host.getContext(), host).getMenu();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                setType(ActionMode.TYPE_FLOATING);
            }
        }

        @Override
        public void setTitle(CharSequence title) {
        }

        @Override
        public void setTitle(int resId) {
        }

        @Override
        public void setSubtitle(CharSequence subtitle) {
        }

        @Override
        public void setSubtitle(int resId) {
        }

        @Override
        public void setCustomView(View view) {
        }

        @Override
        public void invalidate() {
        }

        @Override
        public void finish() {
            if (finished) {
                return;
            }
            finished = true;
            callback.onDestroyActionMode(this);
        }

        @Override
        public Menu getMenu() {
            return menu;
        }

        @Override
        public CharSequence getTitle() {
            return null;
        }

        @Override
        public CharSequence getSubtitle() {
            return null;
        }

        @Override
        public View getCustomView() {
            return null;
        }

        @Override
        public MenuInflater getMenuInflater() {
            return new MenuInflater(host.getContext());
        }
    }

    @Override
    public void onBackPressed() {
        if (cloudOverlay != null) {
            hideCloudWeb();
            return;
        }
        if (webView == null) {
            exitApp();
            return;
        }
        // 先让前端处理：关笔记弹窗 / 关面板 / 退出阅读器 / 回到书库
        webView.evaluateJavascript(
                "(window.__handleAndroidBack && window.__handleAndroidBack()) ? '1' : '0'",
                value -> {
                    if (!"\"1\"".equals(value)) {
                        exitApp();
                    }
                });
    }

    private void exitApp() {
        super.onBackPressed();
    }

    /** 状态栏 / 导航栏图标深浅：浅色背景用深色图标，深夜主题用浅色图标。 */
    private void applyBarIcons(boolean dark) {
        darkIcons = dark;
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller == null) {
            return;
        }
        controller.setAppearanceLightStatusBars(dark);
        controller.setAppearanceLightNavigationBars(dark);
    }

    private void updateInsets(int top, int bottom, int left, int right) {
        if (top == safeTop && bottom == safeBottom && left == safeLeft && right == safeRight) {
            return;
        }
        safeTop = top;
        safeBottom = bottom;
        safeLeft = left;
        safeRight = right;
        injectInsets();
    }

    private String insetsJson() {
        return "{\"top\":" + safeTop + ",\"bottom\":" + safeBottom
                + ",\"left\":" + safeLeft + ",\"right\":" + safeRight + "}";
    }

    private void injectInsets() {
        if (webView == null) {
            return;
        }
        String script =
                "window.__applySafeInsets && window.__applySafeInsets(" + insetsJson() + ");";
        webView.post(() -> webView.evaluateJavascript(script, null));
    }

    /** 暴露给前端的最小桥：读取安全区 + 切换系统栏图标深浅（仅本地页面可访问）。 */
    private class SystemBarsBridge {
        @JavascriptInterface
        public String getSafeInsets() {
            return insetsJson();
        }

        @JavascriptInterface
        public void setDarkIcons(boolean dark) {
            runOnUiThread(() -> applyBarIcons(dark));
        }

        @JavascriptInterface
        public void setSelectionMenuSuppressed(boolean suppressed) {
            selectionMenuSuppressed = suppressed;
        }
    }

    // =====================================================================
    // 2.0 网盘导入桥
    // =====================================================================

    private class CloudBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        /** 在应用内打开网盘网页（共享 WebView 的登录 Cookie）。 */
        @JavascriptInterface
        public void openWeb(String url, String hint) {
            runOnUiThread(() -> showCloudWeb(url, hint));
        }

        /** 查询本机是否安装了指定网盘 App。 */
        @JavascriptInterface
        public boolean hasApp(String packageName) {
            if (packageName == null || packageName.isEmpty()) {
                return false;
            }
            try {
                getPackageManager().getPackageInfo(packageName, 0);
                return true;
            } catch (Exception error) {
                return false;
            }
        }

        /** 用本机网盘 App 打开分享链接，避免网页版扫码登录。 */
        @JavascriptInterface
        public void openExternal(String url, String packageName) {
            if (url == null || url.isEmpty() || packageName == null || packageName.isEmpty()) {
                return;
            }
            runOnUiThread(() -> {
                try {
                    android.content.Intent intent = new android.content.Intent(
                            android.content.Intent.ACTION_VIEW, Uri.parse(url));
                    intent.setPackage(packageName);
                    intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception error) {
                    Toast.makeText(MainActivity.this, "跳转应用失败：" + error.getMessage(), Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void closeWeb() {
            runOnUiThread(MainActivity.this::hideCloudWeb);
        }

        @JavascriptInterface
        public String getCookie(String url) {
            try {
                String cookie = CookieManager.getInstance().getCookie(url);
                return cookie == null ? "" : cookie;
            } catch (Exception error) {
                return "";
            }
        }

        /** 原生 HTTP 请求，支持 WebDAV 的 PROPFIND 等自定义方法。 */
        @JavascriptInterface
        public void request(String id, String method, String url, String headersJson, String body) {
            cloudExecutor.execute(() -> doRequest(id, method, url, headersJson, body));
        }

        /** 原生流式下载，完成后把缓存文件路径交给页面。 */
        @JavascriptInterface
        public void download(String id, String url, String headersJson, String suggestedName) {
            cloudExecutor.execute(() -> doDownload(id, url, headersJson, suggestedName));
        }
    }

    private void doRequest(String id, String method, String url, String headersJson, String body) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            setHttpMethod(connection, method == null ? "GET" : method);
            connection.setConnectTimeout(20000);
            connection.setReadTimeout(90000);
            connection.setRequestProperty("User-Agent", CLOUD_UA);
            applyHeaders(connection, headersJson);

            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null && !cookie.isEmpty() && connection.getRequestProperty("Cookie") == null) {
                connection.setRequestProperty("Cookie", cookie);
            }

            boolean hasBody = body != null && !body.isEmpty();
            if (hasBody) {
                connection.setDoOutput(true);
                connection.setRequestProperty(
                        "Content-Type",
                        connection.getRequestProperty("Content-Type") == null
                                ? "application/xml; charset=utf-8"
                                : connection.getRequestProperty("Content-Type"));
                try (OutputStream output = connection.getOutputStream()) {
                    output.write(body.getBytes(StandardCharsets.UTF_8));
                }
            }

            int status = connection.getResponseCode();
            InputStream input = status >= 400 ? connection.getErrorStream() : connection.getInputStream();
            String text = readText(input);

            JSONObject payload = new JSONObject();
            payload.put("status", status);
            payload.put("body", text == null ? "" : text);
            payload.put("url", connection.getURL().toString());
            payload.put("headers", headersToJson(connection));
            emit("response", id, payload);
        } catch (Exception error) {
            emitError(id, error);
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }

    private void doDownload(String id, String url, String headersJson, String suggestedName) {
        HttpURLConnection connection = null;
        File target = null;
        try {
            File dir = new File(getCacheDir(), "cloud-import");
            if (!dir.exists() && !dir.mkdirs()) {
                throw new IOException("无法创建下载目录");
            }
            String displayName = safeFileName(suggestedName);
            String extension = extensionOf(displayName);
            target = new File(dir, "cloud-" + System.currentTimeMillis()
                    + (extension.isEmpty() ? "" : "." + extension));

            String currentUrl = url;
            String referer = originOf(url);
            InputStream input = null;

            for (int hop = 0; hop < 6; hop += 1) {
                connection = (HttpURLConnection) new URL(currentUrl).openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(20000);
                connection.setReadTimeout(120000);
                connection.setRequestProperty("User-Agent", CLOUD_UA);
                connection.setRequestProperty("Referer", referer);
                connection.setRequestProperty("Accept", "*/*");
                applyHeaders(connection, headersJson);

                if (connection.getRequestProperty("Cookie") == null) {
                    String cookie = CookieManager.getInstance().getCookie(currentUrl);
                    if (cookie != null && !cookie.isEmpty()) {
                        connection.setRequestProperty("Cookie", cookie);
                    }
                }

                int status = connection.getResponseCode();
                if (status >= 300 && status < 400) {
                    String location = connection.getHeaderField("Location");
                    connection.disconnect();
                    if (location == null || location.isEmpty()) {
                        throw new IOException("下载跳转地址为空（HTTP " + status + "）");
                    }
                    currentUrl = new URL(new URL(currentUrl), location).toString();
                    continue;
                }
                if (status >= 400) {
                    throw new IOException("下载失败，服务器返回 HTTP " + status);
                }
                input = connection.getInputStream();
                break;
            }

            if (input == null) {
                throw new IOException("下载失败：跳转次数过多");
            }

            // getContentLengthLong 需要 API 24，minSdk 22 时退回 int 版本
            long total = connection.getContentLength();
            long written = 0;
            long lastReport = 0;
            try (InputStream source = input; FileOutputStream output = new FileOutputStream(target)) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = source.read(buffer)) != -1) {
                    output.write(buffer, 0, read);
                    written += read;
                    long now = System.currentTimeMillis();
                    if (now - lastReport > 320) {
                        lastReport = now;
                        JSONObject progress = new JSONObject();
                        progress.put("bytes", written);
                        progress.put("total", total);
                        emit("progress", id, progress);
                    }
                }
            }

            if (written <= 0) {
                throw new IOException("下载到的文件是空的");
            }

            JSONObject payload = new JSONObject();
            payload.put("path", target.getAbsolutePath());
            payload.put("size", written);
            payload.put("name", displayName);
            payload.put("url", currentUrl);
            emit("file", id, payload);
        } catch (Exception error) {
            if (target != null) {
                //noinspection ResultOfMethodCallIgnored
                target.delete();
            }
            emitError(id, error);
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }

    private void showCloudWeb(String url, String hintText) {
        if (url == null || url.isEmpty()) {
            return;
        }
        if (cloudOverlay != null) {
            cloudWebView.loadUrl(url);
            return;
        }
        try {
            CookieManager.getInstance().setAcceptCookie(true);

            FrameLayout root = new FrameLayout(this);
            root.setBackgroundColor(Color.WHITE);

            LinearLayout column = new LinearLayout(this);
            column.setOrientation(LinearLayout.VERTICAL);

            LinearLayout bar = new LinearLayout(this);
            bar.setOrientation(LinearLayout.HORIZONTAL);
            bar.setGravity(Gravity.CENTER_VERTICAL);
            bar.setBackgroundColor(Color.parseColor("#F6F2E9"));
            bar.setPadding(dp(14), dp(6) + dp(safeTop), dp(10), dp(6));

            TextView title = new TextView(this);
            title.setText("网盘页面 · 点文件旁的「下载」");
            title.setTextColor(Color.parseColor("#3A342B"));
            title.setTextSize(13);
            title.setTypeface(Typeface.DEFAULT_BOLD);
            title.setSingleLine(true);
            bar.addView(title, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            TextView hintView = new TextView(this);
            hintView.setText(hintText == null || hintText.isEmpty() ? "登录后点下载" : hintText);
            hintView.setTextColor(Color.parseColor("#9A8E7B"));
            hintView.setTextSize(10);
            bar.addView(hintView, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            Button close = new Button(this);
            close.setText("关闭");
            close.setAllCaps(false);
            close.setTextSize(12);
            close.setTextColor(Color.parseColor("#8A6A46"));
            close.setBackgroundColor(Color.TRANSPARENT);
            close.setPadding(dp(10), 0, dp(6), 0);
            close.setOnClickListener(v -> hideCloudWeb());
            bar.addView(close, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            column.addView(bar, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

            @SuppressLint("SetJavaScriptEnabled")
            WebView view = new WebView(this);
            WebSettings settings = view.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setUserAgentString(CLOUD_UA);
            settings.setSupportZoom(true);
            settings.setBuiltInZoomControls(true);
            settings.setDisplayZoomControls(false);
            settings.setLoadWithOverviewMode(true);
            settings.setUseWideViewPort(true);
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
            settings.setMediaPlaybackRequiresUserGesture(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                CookieManager.getInstance().setAcceptThirdPartyCookies(view, true);
            }

            view.setWebViewClient(new WebViewClient() {
                @Override
                public boolean shouldOverrideUrlLoading(WebView webview, String target) {
                    return handleSpecialScheme(target);
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView webview, WebResourceRequest request) {
                    return handleSpecialScheme(request.getUrl().toString());
                }
            });

            view.setWebChromeClient(new WebChromeClient() {
                @Override
                public boolean onCreateWindow(WebView host, boolean isDialog,
                                              boolean isUserGesture, Message resultMsg) {
                    // 网盘页面大量使用 target=_blank / window.open 打开下载页。
                    // 把这些新窗口一律接回当前 WebView，下载监听才不会漏掉。
                    WebView opener = new WebView(host.getContext());
                    opener.setWebViewClient(new WebViewClient() {
                        @Override
                        public boolean shouldOverrideUrlLoading(WebView window, String target) {
                            if (!handleSpecialScheme(target)) {
                                host.loadUrl(target);
                            }
                            return true;
                        }

                        @Override
                        public boolean shouldOverrideUrlLoading(WebView window, WebResourceRequest request) {
                            String target = request.getUrl().toString();
                            if (!handleSpecialScheme(target)) {
                                host.loadUrl(target);
                            }
                            return true;
                        }
                    });
                    if (resultMsg != null && resultMsg.obj instanceof WebView.WebViewTransport) {
                        ((WebView.WebViewTransport) resultMsg.obj).setWebView(opener);
                        resultMsg.sendToTarget();
                        return true;
                    }
                    return false;
                }
            });

            view.setDownloadListener(new DownloadListener() {
                @Override
                public void onDownloadStart(String downloadUrl, String userAgent,
                                            String contentDisposition, String mimeType,
                                            long contentLength) {
                    if (downloadUrl == null || downloadUrl.isEmpty()) {
                        return;
                    }
                    if (downloadUrl.startsWith("blob:") || downloadUrl.startsWith("data:")) {
                        JSONObject payload = new JSONObject();
                        try {
                            payload.put("error", "这个下载链接由网页临时生成，无法直接接收。请长按下载按钮复制链接，用「直链」导入。");
                        } catch (JSONException ignored) {
                        }
                        emit("captured", "", payload);
                        hideCloudWeb();
                        return;
                    }
                    String name = fileNameFromDisposition(contentDisposition);
                    if (name == null || name.isEmpty()) {
                        name = fileNameFromUrl(downloadUrl);
                    }
                    JSONObject payload = new JSONObject();
                    try {
                        payload.put("url", downloadUrl);
                        payload.put("userAgent", userAgent == null ? CLOUD_UA : userAgent);
                        payload.put("name", name == null ? "" : name);
                        payload.put("pageTitle", hostPageTitle());
                        payload.put("mime", mimeType == null ? "" : mimeType);
                        payload.put("size", contentLength);
                    } catch (JSONException ignored) {
                    }
                    emit("captured", "", payload);
                    hideCloudWeb();
                }
            });

            column.addView(view, new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

            FrameLayout.LayoutParams columnParams = new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
            root.addView(column, columnParams);
            if (safeBottom > 0) {
                root.setPadding(0, 0, 0, dp(safeBottom));
            }

            ViewGroup content = findViewById(android.R.id.content);
            content.addView(root, new ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

            cloudOverlay = root;
            cloudWebView = view;
            view.loadUrl(url);
        } catch (Exception error) {
            Toast.makeText(this, "打开网盘页面失败：" + error.getMessage(), Toast.LENGTH_LONG).show();
            hideCloudWeb();
        }
    }

    private String hostPageTitle() {
        try {
            String title = cloudWebView == null ? null : cloudWebView.getTitle();
            return title == null ? "" : title;
        } catch (Exception error) {
            return "";
        }
    }

    private void hideCloudWeb() {
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
        }
        WebView view = cloudWebView;
        FrameLayout overlay = cloudOverlay;
        cloudWebView = null;
        cloudOverlay = null;
        if (overlay != null) {
            ViewGroup parent = (ViewGroup) overlay.getParent();
            if (parent != null) {
                parent.removeView(overlay);
            }
        }
        if (view != null) {
            view.stopLoading();
            view.loadUrl("about:blank");
            view.destroy();
        }
    }

    private boolean handleSpecialScheme(String target) {
        if (target == null) {
            return false;
        }
        String lower = target.toLowerCase(Locale.ROOT);
        if (lower.startsWith("http://") || lower.startsWith("https://")
                || lower.startsWith("about:") || lower.startsWith("blob:")
                || lower.startsWith("data:") || lower.startsWith("javascript:")) {
            return false;
        }
        try {
            android.content.Intent intent = android.content.Intent.parseUri(
                    target, android.content.Intent.URI_INTENT_SCHEME);
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception ignored) {
            try {
                android.content.Intent fallback = new android.content.Intent(
                        android.content.Intent.ACTION_VIEW, Uri.parse(target));
                fallback.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(fallback);
            } catch (Exception ignoredAgain) {
                // 页面里出现了我们打不开的 scheme，忽略即可
            }
        }
        return true;
    }

    private void emit(String type, String id, JSONObject data) {
        WebView target = webView;
        if (target == null) {
            return;
        }
        try {
            JSONObject wrapper = new JSONObject();
            wrapper.put("type", type);
            if (id != null) {
                wrapper.put("id", id);
            }
            wrapper.put("data", data == null ? new JSONObject() : data);
            String script = "window.__yejianCloudEvent&&window.__yejianCloudEvent("
                    + JSONObject.quote(wrapper.toString()) + ");";
            target.post(() -> target.evaluateJavascript(script, null));
        } catch (Exception ignored) {
        }
    }

    private void emitError(String id, Exception error) {
        JSONObject payload = new JSONObject();
        try {
            String message = error.getMessage();
            payload.put("message", message == null || message.isEmpty() ? "网盘请求失败" : message);
        } catch (JSONException ignored) {
        }
        emit("error", id, payload);
    }

    private void setHttpMethod(HttpURLConnection connection, String method) throws Exception {
        try {
            connection.setRequestMethod(method);
        } catch (ProtocolException error) {
            // HttpURLConnection 只放行标准方法；WebDAV 的 PROPFIND 用反射写进 method 字段。
            Field field = HttpURLConnection.class.getDeclaredField("method");
            field.setAccessible(true);
            field.set(connection, method);
        }
    }

    private void applyHeaders(HttpURLConnection connection, String headersJson) throws JSONException {
        if (headersJson == null || headersJson.isEmpty() || "{}".equals(headersJson)) {
            return;
        }
        JSONObject headers = new JSONObject(headersJson);
        Iterator<String> keys = headers.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            String value = headers.optString(key, "");
            if (value == null || value.isEmpty()) {
                continue;
            }
            connection.setRequestProperty(key, value);
        }
    }

    private JSONObject headersToJson(HttpURLConnection connection) {
        JSONObject headers = new JSONObject();
        try {
            for (Map.Entry<String, java.util.List<String>> entry : connection.getHeaderFields().entrySet()) {
                if (entry.getKey() == null) {
                    continue;
                }
                StringBuilder builder = new StringBuilder();
                for (String value : entry.getValue()) {
                    if (builder.length() > 0) {
                        builder.append(", ");
                    }
                    builder.append(value);
                }
                headers.put(entry.getKey(), builder.toString());
            }
        } catch (Exception ignored) {
        }
        return headers;
    }

    private String readText(InputStream input) throws IOException {
        if (input == null) {
            return "";
        }
        try (InputStream source = input; ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
            byte[] chunk = new byte[16 * 1024];
            int read;
            while ((read = source.read(chunk)) != -1) {
                buffer.write(chunk, 0, read);
            }
            return buffer.toString(StandardCharsets.UTF_8.name());
        }
    }

    private static String safeFileName(String name) {
        if (name == null || name.trim().isEmpty()) {
            return "cloud-book";
        }
        String cleaned = name.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]", " ").trim();
        if (cleaned.length() > 100) {
            String extension = extensionOf(cleaned);
            String base = extension.isEmpty()
                    ? cleaned.substring(0, 100)
                    : cleaned.substring(0, Math.max(0, 100 - extension.length() - 1));
            cleaned = base + (extension.isEmpty() ? "" : "." + extension);
        }
        return cleaned.isEmpty() ? "cloud-book" : cleaned;
    }

    private static String extensionOf(String name) {
        if (name == null) {
            return "";
        }
        int dot = name.lastIndexOf('.');
        if (dot < 0 || dot == name.length() - 1) {
            return "";
        }
        String extension = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        if (!extension.matches("[a-z0-9]{1,8}")) {
            return "";
        }
        return extension;
    }

    private static String fileNameFromDisposition(String contentDisposition) {
        if (contentDisposition == null || contentDisposition.isEmpty()) {
            return null;
        }
        Pattern encoded = Pattern.compile("filename\\*\\s*=\\s*UTF-8''([^;]+)", Pattern.CASE_INSENSITIVE);
        Matcher encodedMatcher = encoded.matcher(contentDisposition);
        if (encodedMatcher.find()) {
            return decode(encodedMatcher.group(1).trim());
        }
        Pattern plain = Pattern.compile("filename\\s*=\\s*\"?([^\";]+)\"?", Pattern.CASE_INSENSITIVE);
        Matcher plainMatcher = plain.matcher(contentDisposition);
        if (plainMatcher.find()) {
            return decode(plainMatcher.group(1).trim());
        }
        return null;
    }

    private static String fileNameFromUrl(String url) {
        try {
            String path = new URL(url).getPath();
            String last = path.substring(path.lastIndexOf('/') + 1);
            return decode(last);
        } catch (Exception error) {
            return "";
        }
    }

    private static String decode(String value) {
        try {
            return URLDecoder.decode(value, "UTF-8");
        } catch (Exception error) {
            return value;
        }
    }

    private static String originOf(String url) {
        try {
            URL parsed = new URL(url);
            return parsed.getProtocol() + "://" + parsed.getHost() + "/";
        } catch (Exception error) {
            return "https://pan.baidu.com/";
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
