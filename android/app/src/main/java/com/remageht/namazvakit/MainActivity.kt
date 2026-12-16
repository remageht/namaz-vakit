package com.remageht.namazvakit

import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.FilterInputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import kotlin.concurrent.thread

/** JS bridge for Arabic TTS via framework TextToSpeech. */
class TtsBridge(activity: Activity) {
    private var tts: TextToSpeech? = null
    private var pendingLang: String? = null

    init {
        tts = TextToSpeech(activity) { status ->
            if (status == TextToSpeech.SUCCESS) {
                val lang = pendingLang
                if (lang != null) {
                    try {
                        tts?.language = parseLocale(lang)
                    } catch (_: Exception) {
                    }
                }
            }
        }
    }

    @JavascriptInterface
    fun speak(text: String, lang: String) {
        try {
            val t = tts ?: return
            val locale = parseLocale(lang)
            try {
                t.language = locale
            } catch (_: Exception) {
                pendingLang = lang
            }
            t.speak(text, TextToSpeech.QUEUE_FLUSH, null, "namaz-tts")
        } catch (_: Exception) {
        }
    }

    fun shutdown() {
        try {
            tts?.stop()
            tts?.shutdown()
        } catch (_: Exception) {
        }
        tts = null
    }

    companion object {
        private fun parseLocale(lang: String): Locale {
            val clean = lang.trim().replace('_', '-')
            val parts = clean.split('-')
            return when {
                parts.size >= 3 -> Locale(parts[0], parts[1], parts[2])
                parts.size == 2 -> Locale(parts[0], parts[1])
                parts.size == 1 && parts[0].isNotEmpty() -> Locale(parts[0])
                else -> Locale("ar", "SA")
            }
        }
    }
}

/** JS bridge: keeps native widgets in sync and manages offline Quran storage on Android. */
class HostBridge(
    private val activity: Activity,
    private val evalJs: (String) -> Unit
) {
    private val activeDownloads = ConcurrentHashMap<String, Boolean>()

    private fun safeKey(raw: String): String =
        raw.replace(Regex("[^a-zA-Z0-9._-]"), "_").replace("..", "_").take(120)

    private fun textDir(): File = File(activity.filesDir, "quran/text").apply { mkdirs() }
    private fun audioDir(): File = File(activity.filesDir, "quran/audio").apply { mkdirs() }

    private fun isAllowedQuranAudioUrl(url: String): Boolean {
        return try {
            val uri = Uri.parse(url)
            val host = (uri.host ?: "").lowercase(Locale.US)
            uri.scheme == "https" && (
                host == "download.quranicaudio.com" ||
                host == "mirrors.quranicaudio.com" ||
                host == "everyayah.com" ||
                host.endsWith(".everyayah.com") ||
                host == "verses.quran.com" ||
                host == "audio.qurancdn.com" ||
                host == "cdn.islamic.network" ||
                host == "cdn.mp3quran.net" ||
                host.endsWith(".mp3quran.net")
            )
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun setTheme(theme: String) {
        // Статус/навигация Android следуют за темой приложения (системный splash — статичен по XML)
        val colors = mapOf(
            "gold" to android.graphics.Color.parseColor("#06281F"),
            "green" to android.graphics.Color.parseColor("#03231A"),
            "mono" to android.graphics.Color.parseColor("#121214"),
            "midnight" to android.graphics.Color.parseColor("#0A0E23"),
            "desert" to android.graphics.Color.parseColor("#F3EAD8"),
            "glass" to android.graphics.Color.parseColor("#241547")
        )
        val c = colors[theme] ?: return
        activity.runOnUiThread {
            try {
                activity.window.statusBarColor = c
                activity.window.navigationBarColor = c
                @Suppress("DEPRECATION")
                val lightFlag = android.view.WindowManager.LayoutParams.FLAG_LIGHT_STATUS_BAR
                activity.window.decorView.systemUiVisibility =
                    if (theme == "desert") activity.window.decorView.systemUiVisibility or lightFlag
                    else activity.window.decorView.systemUiVisibility and lightFlag.inv()
            } catch (_: Exception) {}
        }
    }

    @JavascriptInterface
    fun hasNativeQuranCache(): Boolean = true

    @JavascriptInterface
    fun saveQuranText(surah: Int, json: String): Boolean {
        if (surah !in 1..114 || json.isBlank()) return false
        return try {
            val target = File(textDir(), "surah_$surah.json")
            target.writeText(json, Charsets.UTF_8)
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun getQuranText(surah: Int): String {
        if (surah !in 1..114) return ""
        return try {
            val target = File(textDir(), "surah_$surah.json")
            if (target.exists()) target.readText(Charsets.UTF_8) else ""
        } catch (_: Exception) {
            ""
        }
    }

    @JavascriptInterface
    fun deleteQuranSurah(surah: Int): Boolean {
        if (surah !in 1..114) return false
        return try {
            var deleted = false
            val txt = File(textDir(), "surah_$surah.json")
            if (txt.exists()) deleted = txt.delete() || deleted
            val prefix1 = "_s${surah}_"
            val surahPad = surah.toString().padStart(3, '0')
            audioDir().listFiles()?.forEach { f ->
                if (f.name.contains(prefix1) || f.name.endsWith("_$surahPad.mp3") || f.name.contains("_s${surahPad}_")) {
                    if (f.delete()) deleted = true
                }
            }
            deleted
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun hasOfflineAudio(key: String): Boolean {
        val k = safeKey(key)
        if (k.isBlank()) return false
        val f = File(audioDir(), "$k.mp3")
        return f.exists() && f.length() > 256
    }

    @JavascriptInterface
    fun getOfflineAudioUrl(key: String): String {
        val k = safeKey(key)
        if (k.isBlank()) return ""
        val f = File(audioDir(), "$k.mp3")
        return if (f.exists() && f.length() > 256) {
            "https://local.namaz.cache/audio/$k.mp3"
        } else {
            ""
        }
    }

    @JavascriptInterface
    fun deleteOfflineAudio(key: String): Boolean {
        val k = safeKey(key)
        if (k.isBlank()) return false
        return try {
            activeDownloads.remove(k)
            val f = File(audioDir(), "$k.mp3")
            val tmp = File(audioDir(), "$k.tmp")
            var ok = false
            if (tmp.exists()) tmp.delete()
            if (f.exists()) ok = f.delete()
            ok
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun downloadQuranAudio(key: String, urlsSpec: String) {
        val k = safeKey(key)
        val urls = urlsSpec.split("|").map { it.trim() }.filter { it.isNotEmpty() && isAllowedQuranAudioUrl(it) }
        if (k.isBlank() || urls.isEmpty()) {
            evalJs("window.__onNativeAudioDone&&window.__onNativeAudioDone(${JSONObject.quote(key)},false,'invalid_url')")
            return
        }
        val dest = File(audioDir(), "$k.mp3")
        if (dest.exists() && dest.length() > 256) {
            evalJs("window.__onNativeAudioDone&&window.__onNativeAudioDone(${JSONObject.quote(key)},true,'cached')")
            return
        }
        if (activeDownloads.putIfAbsent(k, true) != null) return

        thread(isDaemon = true, name = "quran-dl-$k") {
            val tmp = File(audioDir(), "$k.tmp")
            var lastError = "error"
            try {
                for (mirrorUrl in urls) {
                    if (activeDownloads[k] != true) {
                        tmp.delete()
                        evalJs("window.__onNativeAudioDone&&window.__onNativeAudioDone(${JSONObject.quote(key)},false,'cancelled')")
                        return@thread
                    }
                    var conn: HttpURLConnection? = null
                    try {
                        tmp.delete()
                        conn = (URL(mirrorUrl).openConnection() as HttpURLConnection).apply {
                            connectTimeout = 10000
                            readTimeout = 25000
                            instanceFollowRedirects = true
                            setRequestProperty("User-Agent", "NamazApp/1.12 Android")
                        }
                        val code = conn.responseCode
                        if (code !in 200..299) {
                            throw Exception("HTTP $code")
                        }
                        val total = conn.contentLengthLong.coerceAtLeast(0L)
                        var downloaded = 0L
                        var lastPct = -1
                        conn.inputStream.use { input ->
                            FileOutputStream(tmp).use { out ->
                                val buf = ByteArray(16384)
                                while (activeDownloads[k] == true) {
                                    val read = input.read(buf)
                                    if (read <= 0) break
                                    out.write(buf, 0, read)
                                    downloaded += read
                                    if (total > 0) {
                                        val pct = ((downloaded * 100) / total).toInt().coerceIn(0, 100)
                                        if (pct != lastPct && (pct % 5 == 0 || pct == 100)) {
                                            lastPct = pct
                                            evalJs("window.__onNativeAudioProgress&&window.__onNativeAudioProgress(${JSONObject.quote(key)},$pct,$downloaded)")
                                        }
                                    }
                                }
                            }
                        }
                        if (activeDownloads[k] != true) {
                            tmp.delete()
                            evalJs("window.__onNativeAudioDone&&window.__onNativeAudioDone(${JSONObject.quote(key)},false,'cancelled')")
                            return@thread
                        }
                        if (tmp.length() < 256) {
                            tmp.delete()
                            throw Exception("empty_file")
                        }
                        if (dest.exists()) dest.delete()
                        if (!tmp.renameTo(dest)) {
                            tmp.copyTo(dest, overwrite = true)
                            tmp.delete()
                        }
                        evalJs("window.__onNativeAudioDone&&window.__onNativeAudioDone(${JSONObject.quote(key)},true,'ok')")
                        return@thread
                    } catch (e: Exception) {
                        lastError = e.message ?: "error"
                        try { tmp.delete() } catch (_: Exception) {}
                    } finally {
                        try { conn?.disconnect() } catch (_: Exception) {}
                    }
                }
                evalJs("window.__onNativeAudioDone&&window.__onNativeAudioDone(${JSONObject.quote(key)},false,${JSONObject.quote(lastError)})")
            } finally {
                activeDownloads.remove(k)
            }
        }
    }

    @JavascriptInterface
    fun cancelAudioDownload(key: String) {
        activeDownloads.remove(safeKey(key))
    }

    @JavascriptInterface
    fun getOfflineStatsJson(): String {
        return try {
            val textArr = JSONArray()
            var totalBytes = 0L
            textDir().listFiles()?.forEach { f ->
                if (f.name.startsWith("surah_") && f.name.endsWith(".json")) {
                    val num = f.name.removePrefix("surah_").removeSuffix(".json").toIntOrNull()
                    if (num != null) textArr.put(num)
                    totalBytes += f.length()
                }
            }
            val audioArr = JSONArray()
            audioDir().listFiles()?.forEach { f ->
                if (f.name.endsWith(".mp3") && f.length() > 256) {
                    val obj = JSONObject()
                    obj.put("key", f.name.removeSuffix(".mp3"))
                    obj.put("bytes", f.length())
                    audioArr.put(obj)
                    totalBytes += f.length()
                }
            }
            JSONObject().apply {
                put("textSurahs", textArr)
                put("audioFiles", audioArr)
                put("totalBytes", totalBytes)
            }.toString()
        } catch (_: Exception) {
            "{\"textSurahs\":[],\"audioFiles\":[],\"totalBytes\":0}"
        }
    }

    @JavascriptInterface
    fun clearQuranOfflineCache(): Boolean {
        return try {
            activeDownloads.clear()
            textDir().listFiles()?.forEach { it.delete() }
            audioDir().listFiles()?.forEach { it.delete() }
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun syncSettings(lat: Double, lon: Double, method: Int, school: Int, lang: String) {
        syncSettings(lat, lon, method, school, lang, "adhan", 80, true)
    }

    @JavascriptInterface
    fun syncSettings(
        lat: Double,
        lon: Double,
        method: Int,
        school: Int,
        lang: String,
        soundMode: String,
        soundVolume: Int,
        respectDnd: Boolean
    ) {
        try {
            if (lat.isNaN() || lon.isNaN()) return
            if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return
            val safeLang = if (lang in listOf("ru", "tt", "en")) lang else "ru"
            val safeSound = if (soundMode in listOf("adhan", "beep", "off")) soundMode else "adhan"
            activity.getSharedPreferences("loc", Context.MODE_PRIVATE).edit()
                .putFloat("lat", lat.toFloat())
                .putFloat("lon", lon.toFloat())
                .putInt("method", method)
                .putInt("school", school)
                .putString("lang", safeLang)
                .putString("sound_mode", safeSound)
                .putInt("sound_volume", soundVolume.coerceIn(0, 100))
                .putBoolean("respect_dnd", respectDnd)
                .apply()
            WidgetCommon.schedule(activity)
            WidgetCommon.updateAll(activity)
            PanelService.refresh(activity)
        } catch (_: Exception) {
        }
    }

    @JavascriptInterface
    fun syncSound(soundMode: String, soundVolume: Int, respectDnd: Boolean) {
        try {
            val safeSound = if (soundMode in listOf("adhan", "beep", "off")) soundMode else "adhan"
            activity.getSharedPreferences("loc", Context.MODE_PRIVATE).edit()
                .putString("sound_mode", safeSound)
                .putInt("sound_volume", soundVolume.coerceIn(0, 100))
                .putBoolean("respect_dnd", respectDnd)
                .apply()
        } catch (_: Exception) {
        }
    }

    @JavascriptInterface
    fun canPlaySound(): Boolean {
        try {
            val prefs = activity.getSharedPreferences("loc", Context.MODE_PRIVATE)
            val mode = prefs.getString("sound_mode", "adhan") ?: "adhan"
            if (mode == "off") return false
            val volume = prefs.getInt("sound_volume", 80)
            if (volume <= 0) return false

            val respectDnd = prefs.getBoolean("respect_dnd", true)
            if (respectDnd) {
                val am = activity.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
                if (am != null && (am.ringerMode == AudioManager.RINGER_MODE_SILENT || am.ringerMode == AudioManager.RINGER_MODE_VIBRATE)) {
                    return false
                }
                val nm = activity.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && nm != null) {
                    val filter = nm.currentInterruptionFilter
                    if (filter != NotificationManager.INTERRUPTION_FILTER_ALL && filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN) {
                        return false
                    }
                }
            }
            return true
        } catch (_: Exception) {
            return true
        }
    }

    @JavascriptInterface
    fun setLocation(lat: Double, lon: Double) {
        syncSettings(lat, lon, 3, 1, "ru")
    }

    /** Включение/выключение плашки из настроек PWA. */
    @JavascriptInterface
    fun setPanel(on: Boolean) {
        try {
            if (on) PanelService.enable(activity) else PanelService.hide(activity)
        } catch (_: Exception) {
        }
    }

    /** Текущее состояние плашки для переключателя в PWA. */
    @JavascriptInterface
    fun getPanel(): Boolean = try {
        PanelService.isOn(activity)
    } catch (_: Exception) {
        false
    }
}

/** Fullscreen WebView entry: online PWA with offline asset fallback. */
class MainActivity : Activity() {
    private var webView: WebView? = null
    private var ttsBridge: TtsBridge? = null

    companion object {
        private const val ONLINE_URL = "https://remageht.github.io/namaz-vakit/"
        private const val OFFLINE_URL = "file:///android_asset/namaz/index.html"
        private const val ALLOWED_ORIGIN = "https://remageht.github.io"
        private const val REQ_CODE_NOTIF = 7
        private const val REQ_CODE_LOCATION = 8
        private const val REQ_CODE_CAMERA = 9
    }

    private var pendingGeoOrigin: String? = null
    private var pendingGeoCallback: GeolocationPermissions.Callback? = null
    private var pendingCameraRequest: PermissionRequest? = null

    private fun showLocationSettingsDialog() {
        val lang = Locale.getDefault().language
        val title = when (lang) {
            "tt" -> "Урнашуны билгеләү"
            "en" -> "Location Permission"
            else -> "Разрешение на геолокацию"
        }
        val msg = when (lang) {
            "tt" -> "Намаз вакытларын һәм Кыбла юнәлешен төгәл билгеләү өчен геолокация кирәк. Зинһар, көйләүләрдә рөхсәт итегез."
            "en" -> "Location access is needed to calculate accurate prayer times and Qibla direction. Please enable it in App Settings."
            else -> "Для точного расчёта времени намаза и направления Киблы приложению требуется доступ к геолокации. Пожалуйста, включите разрешение в настройках приложения."
        }
        val btnSettings = when (lang) {
            "tt" -> "Көйләүләр"
            "en" -> "Settings"
            else -> "Настройки"
        }
        val btnCancel = when (lang) {
            "tt" -> "Баш тарту"
            "en" -> "Cancel"
            else -> "Отмена"
        }

        AlertDialog.Builder(this)
            .setTitle(title)
            .setMessage(msg)
            .setPositiveButton(btnSettings) { _, _ ->
                try {
                    val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.fromParts("package", packageName, null)
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                }
                pendingGeoCallback?.invoke(pendingGeoOrigin, false, false)
                pendingGeoCallback = null
                pendingGeoOrigin = null
            }
            .setNegativeButton(btnCancel) { _, _ ->
                pendingGeoCallback?.invoke(pendingGeoOrigin, false, false)
                pendingGeoCallback = null
                pendingGeoOrigin = null
            }
            .setOnCancelListener {
                pendingGeoCallback?.invoke(pendingGeoOrigin, false, false)
                pendingGeoCallback = null
                pendingGeoOrigin = null
            }
            .show()
    }

    override fun onCreate(s: Bundle?) {
        super.onCreate(s)

        ttsBridge = TtsBridge(this)

        val wv = WebView(this)
        webView = wv
        // Фон совпадает с системным splash: до первой отрисовки страницы нет белого кадра
        wv.setBackgroundColor(android.graphics.Color.parseColor("#06281F"))

        val st = wv.settings
        st.javaScriptEnabled = true
        st.domStorageEnabled = true
        st.mediaPlaybackRequiresUserGesture = false
        st.setGeolocationEnabled(true)
        st.allowFileAccess = true
        st.allowContentAccess = true
        // Pinch-zoom двумя пальцами (без экранных кнопок +/-)
        st.setSupportZoom(true)
        st.builtInZoomControls = true
        st.displayZoomControls = false
        try {
            st.allowUniversalAccessFromFileURLs = true
            st.allowFileAccessFromFileURLs = true
        } catch (_: Exception) {
        }
        // Suffix user agent so the PWA can detect the native shell.
        try {
            st.userAgentString = st.userAgentString + " NamazApp"
        } catch (_: Exception) {
        }

        val bridge = ttsBridge
        if (bridge != null) {
            wv.addJavascriptInterface(bridge, "NamazTts")
        }
        wv.addJavascriptInterface(HostBridge(this) { script ->
            wv.post {
                try {
                    wv.evaluateJavascript(script, null)
                } catch (_: Exception) {
                }
            }
        }, "NamazHost")

        wv.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                // App runs from bundled assets: allow file origin + our site.
                if (origin == null || (!origin.startsWith(ALLOWED_ORIGIN) && !origin.startsWith("file://"))) {
                    callback?.invoke(origin, false, false)
                    return
                }

                val hasFine = checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                val hasCoarse = checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                if (hasFine || hasCoarse) {
                    callback?.invoke(origin, true, false)
                    return
                }

                pendingGeoOrigin = origin
                pendingGeoCallback = callback

                val prefs = getSharedPreferences("app_perms", Context.MODE_PRIVATE)
                val requestedBefore = prefs.getBoolean("geo_requested", false)
                val canShowRationale = shouldShowRequestPermissionRationale(android.Manifest.permission.ACCESS_FINE_LOCATION) ||
                        shouldShowRequestPermissionRationale(android.Manifest.permission.ACCESS_COARSE_LOCATION)

                if (requestedBefore && !canShowRationale) {
                    showLocationSettingsDialog()
                } else {
                    prefs.edit().putBoolean("geo_requested", true).apply()
                    requestPermissions(
                        arrayOf(
                            android.Manifest.permission.ACCESS_FINE_LOCATION,
                            android.Manifest.permission.ACCESS_COARSE_LOCATION
                        ),
                        REQ_CODE_LOCATION
                    )
                }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val resources = request.resources ?: return
                if (resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    if (checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                    } else {
                        pendingCameraRequest = request
                        requestPermissions(arrayOf(android.Manifest.permission.CAMERA), REQ_CODE_CAMERA)
                    }
                } else {
                    request.deny()
                }
            }
        }

        wv.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val url = request?.url ?: return super.shouldInterceptRequest(view, request)
                if (url.host == "local.namaz.cache" && (url.path ?: "").startsWith("/audio/")) {
                    if (request.method.equals("OPTIONS", ignoreCase = true)) {
                        val cors = hashMapOf(
                            "Access-Control-Allow-Origin" to "*",
                            "Access-Control-Allow-Methods" to "GET, HEAD, OPTIONS",
                            "Access-Control-Allow-Headers" to "Range"
                        )
                        return WebResourceResponse("text/plain", "utf-8", 204, "No Content", cors, ByteArrayInputStream(ByteArray(0)))
                    }
                    val rawName = (url.path ?: "").removePrefix("/audio/")
                    val safeName = rawName.replace(Regex("[^a-zA-Z0-9._-]"), "_").replace("..", "_")
                    val file = File(File(filesDir, "quran/audio"), safeName)
                    if (!file.exists() || file.length() <= 256L) {
                        return WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
                    }
                    return try {
                        val totalLen = file.length()
                        val rangeHeader = request.requestHeaders?.entries
                            ?.firstOrNull { it.key.equals("Range", ignoreCase = true) }?.value
                        var start = 0L
                        var end = totalLen - 1L
                        var isPartial = false
                        if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
                            val spec = rangeHeader.removePrefix("bytes=").split(",")[0].trim()
                            val parts = spec.split("-")
                            val sPart = parts.getOrNull(0)?.trim().orEmpty()
                            val ePart = parts.getOrNull(1)?.trim().orEmpty()
                            if (sPart.isNotEmpty()) {
                                start = sPart.toLongOrNull() ?: 0L
                                end = if (ePart.isNotEmpty()) (ePart.toLongOrNull() ?: (totalLen - 1L)) else (totalLen - 1L)
                            } else if (ePart.isNotEmpty()) {
                                val suffix = ePart.toLongOrNull() ?: 0L
                                start = (totalLen - suffix).coerceAtLeast(0L)
                            }
                            start = start.coerceIn(0L, totalLen - 1L)
                            end = end.coerceIn(start, totalLen - 1L)
                            isPartial = true
                        }
                        val len = (end - start) + 1L
                        val fis = FileInputStream(file)
                        if (start > 0L) fis.skip(start)
                        val bounded: InputStream = object : FilterInputStream(fis) {
                            private var rem = len
                            override fun read(): Int {
                                if (rem <= 0L) return -1
                                val b = super.read()
                                if (b >= 0) rem--
                                return b
                            }
                            override fun read(b: ByteArray, off: Int, count: Int): Int {
                                if (rem <= 0L) return -1
                                val maxRead = minOf(count.toLong(), rem).toInt()
                                val n = super.read(b, off, maxRead)
                                if (n > 0) rem -= n.toLong()
                                return n
                            }
                        }
                        val headers = hashMapOf(
                            "Access-Control-Allow-Origin" to "*",
                            "Accept-Ranges" to "bytes",
                            "Content-Length" to len.toString()
                        )
                        if (isPartial) {
                            headers["Content-Range"] = "bytes $start-$end/$totalLen"
                            WebResourceResponse("audio/mpeg", null, 206, "Partial Content", headers, bounded)
                        } else {
                            WebResourceResponse("audio/mpeg", null, 200, "OK", headers, bounded)
                        }
                    } catch (_: Exception) {
                        WebResourceResponse("text/plain", "utf-8", 500, "Error", emptyMap(), ByteArrayInputStream(ByteArray(0)))
                    }
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url ?: return false
                val urlStr = url.toString()
                if (urlStr.startsWith("file:///android_asset") || urlStr.startsWith(ONLINE_URL)) {
                    return false
                }
                try {
                    val intent = Intent(Intent.ACTION_VIEW, url)
                    startActivity(intent)
                    return true
                } catch (_: Exception) {
                    return false
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                if (request == null || request.isForMainFrame) {
                    val failing = request?.url?.toString() ?: ONLINE_URL
                    if (!failing.startsWith("file:///android_asset")) {
                        view?.loadUrl(OFFLINE_URL)
                    }
                }
            }

            @Suppress("DEPRECATION")
            override fun onReceivedError(
                view: WebView?,
                errorCode: Int,
                description: String?,
                failingUrl: String?
            ) {
                val url = failingUrl ?: ONLINE_URL
                if (!url.startsWith("file:///android_asset")) {
                    view?.loadUrl(OFFLINE_URL)
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                try {
                    view?.evaluateJavascript(
                        "if(navigator.userAgent.indexOf('NamazApp')!==-1){window.speakArabic=(t)=>NamazTts.speak(t,'ar-SA');}",
                        null
                    )
                } catch (_: Exception) {
                }
            }
        }

        setContentView(wv)
        // Стартовый preview показывает splash_background; рабочее окно — просто изумруд,
        // чтобы иконка из windowBackground не оставалась за WebView (pre-API31).
        try {
            window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(android.graphics.Color.parseColor("#06281F")))
        } catch (_: Exception) {
        }
        // Standalone app: bundled copy is primary, never redirect to web.
        wv.loadUrl(OFFLINE_URL)

        // Плашка намаза в шторке уведомлений: включена по умолчанию.
        if (PanelService.isOn(this) && Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) !=
            android.content.pm.PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), REQ_CODE_NOTIF)
        }
        PanelService.refresh(this)
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        when (requestCode) {
            REQ_CODE_NOTIF -> {
                PanelService.refresh(this)
            }
            REQ_CODE_LOCATION -> {
                val granted = grantResults.isNotEmpty() && grantResults.any { it == PackageManager.PERMISSION_GRANTED }
                if (granted) {
                    pendingGeoCallback?.invoke(pendingGeoOrigin, true, false)
                } else {
                    pendingGeoCallback?.invoke(pendingGeoOrigin, false, false)
                }
                pendingGeoCallback = null
                pendingGeoOrigin = null
            }
            REQ_CODE_CAMERA -> {
                val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
                if (granted) {
                    pendingCameraRequest?.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                } else {
                    pendingCameraRequest?.deny()
                }
                pendingCameraRequest = null
            }
        }
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        val wv = webView
        if (wv != null && wv.canGoBack()) {
            wv.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        try {
            webView?.destroy()
        } catch (_: Exception) {
        }
        webView = null
        try {
            ttsBridge?.shutdown()
        } catch (_: Exception) {
        }
        ttsBridge = null
        super.onDestroy()
    }
}
