package ca.belwoodhills.flock

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.content.FileProvider
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

/**
 * Hosts the Belwood Hills Flock app (assets/index.html) in a WebView.
 * The page is served from https://appassets.androidplatform.net so it can
 * talk to the Google Apps Script web app and keep its offline copy in localStorage.
 *
 * The page can also ask this shell (window.BHApp) to download a newer version
 * of the app from the GitHub releases and hand it to Android's installer.
 */
class MainActivity : Activity() {

    private lateinit var web: WebView

    /** Update waiting for the user to allow "Install unknown apps" for this app. */
    @Volatile private var pendingUpdateUrl: String? = null
    @Volatile private var downloading = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web = WebView(this)
        setContentView(web)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
        }

        web.addJavascriptInterface(Bridge(), "BHApp")

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == APP_HOST) return false
                // Links such as "Open the Google Sheet" open in the phone's browser or Sheets app
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                } catch (e: ActivityNotFoundException) {
                    // no app can open this link
                }
                return true
            }
        }

        if (savedInstanceState == null || web.restoreState(savedInstanceState) == null) {
            web.loadUrl("https://$APP_HOST/assets/index.html")
        }
    }

    override fun onResume() {
        super.onResume()
        // Back from the "Install unknown apps" screen: carry on with the update if it was allowed
        val url = pendingUpdateUrl ?: return
        if (canInstall()) {
            pendingUpdateUrl = null
            downloadAndInstall(url)
        } else {
            pendingUpdateUrl = null
            report("blocked", "")
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        // Let the page close an open panel or return to Stats first
        web.evaluateJavascript("(window.bhBack && window.bhBack()) || false") { handled ->
            if (handled != "true") {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
        }
    }

    /* ---------- app updates ---------- */

    private fun canInstall(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()

    /** Tells the page how the update is going: window.bhUpdateStatus(state, detail). */
    private fun report(state: String, detail: String) {
        val js = "window.bhUpdateStatus && window.bhUpdateStatus(${JSONObject.quote(state)}, ${JSONObject.quote(detail)})"
        runOnUiThread { web.evaluateJavascript(js, null) }
    }

    private fun startUpdate(url: String) {
        if (!url.startsWith(UPDATE_URL_PREFIX)) { report("error", "Not an update address"); return }
        if (downloading) return
        if (!canInstall()) {
            // Android asks once whether this app may install updates
            pendingUpdateUrl = url
            report("permission", "")
            runOnUiThread {
                try {
                    startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
                } catch (e: ActivityNotFoundException) {
                    pendingUpdateUrl = null
                    report("error", "Couldn’t open the install permission screen")
                }
            }
            return
        }
        downloadAndInstall(url)
    }

    private fun downloadAndInstall(url: String) {
        if (downloading) return
        downloading = true
        Thread {
            try {
                val dir = File(cacheDir, "updates").apply { mkdirs() }
                val apk = File(dir, "belwood-flock.apk")
                apk.delete()
                var conn = URL(url).openConnection() as HttpURLConnection
                // GitHub sends the file from another address; follow up to a few redirects
                var hops = 0
                while (conn.responseCode in 300..399 && hops < 5) {
                    val next = conn.getHeaderField("Location") ?: break
                    conn.disconnect()
                    conn = URL(URL(url), next).openConnection() as HttpURLConnection
                    hops++
                }
                if (conn.responseCode != 200) throw Exception("Download failed (${conn.responseCode})")
                val total = conn.contentLengthLong
                var done = 0L
                var lastPct = -1
                conn.inputStream.use { input ->
                    apk.outputStream().use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val n = input.read(buf)
                            if (n < 0) break
                            out.write(buf, 0, n)
                            done += n
                            if (total > 0) {
                                val pct = (done * 100 / total).toInt()
                                if (pct != lastPct && pct % 5 == 0) { lastPct = pct; report("progress", pct.toString()) }
                            }
                        }
                    }
                }
                conn.disconnect()
                report("installing", "")
                val uri = FileProvider.getUriForFile(this, "$packageName.updates", apk)
                val install = Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                runOnUiThread { startActivity(install) }
            } catch (e: Exception) {
                report("error", e.message ?: "Download failed")
            } finally {
                downloading = false
            }
        }.start()
    }

    /** Methods the page can call as window.BHApp.*  */
    inner class Bridge {
        @JavascriptInterface fun versionCode(): Int =
            @Suppress("DEPRECATION") packageManager.getPackageInfo(packageName, 0).versionCode

        @JavascriptInterface fun versionName(): String =
            packageManager.getPackageInfo(packageName, 0).versionName ?: ""

        @JavascriptInterface fun installUpdate(url: String) = startUpdate(url)

        /** Match the status and navigation bars to the page's colours (light, or dark if chosen). */
        @JavascriptInterface fun setBars(color: String, dark: Boolean) {
            val c = try { Color.parseColor(color) } catch (e: IllegalArgumentException) { return }
            runOnUiThread {
                @Suppress("DEPRECATION") window.statusBarColor = c
                @Suppress("DEPRECATION") window.navigationBarColor = c
                WindowInsetsControllerCompat(window, window.decorView).apply {
                    isAppearanceLightStatusBars = !dark
                    isAppearanceLightNavigationBars = !dark
                }
            }
        }
    }

    companion object {
        private const val APP_HOST = "appassets.androidplatform.net"
        private const val UPDATE_URL_PREFIX = "https://github.com/rzvanveen/belwood-flock/releases/download/"
    }
}
