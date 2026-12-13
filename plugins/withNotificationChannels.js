// Clique's notification channels are made natively, when the app process starts, rather than from JS.
// Two reasons: the sound is referenced by resource id (Xiaomi/MIUI stays silent for sounds referenced by name,
// while still vibrating), and the audio attributes are set explicitly. Android freezes a channel's sound once it
// exists, so the ids carry a version: bump it whenever a sound changes.
const { withMainApplication } = require('expo/config-plugins')

const CODE = `
    // ---- Clique notification channels (plugins/withNotificationChannels.js) ----
    if (android.os.Build.VERSION.SDK_INT >= 26) {
      val nm = getSystemService(android.app.NotificationManager::class.java)
      listOf("pings", "chat", "moments", "clique_pings_v2", "clique_chat_v2", "clique_moments_v2").forEach { nm.deleteNotificationChannel(it) } // older builds
      val attrs = android.media.AudioAttributes.Builder()
        .setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION)
        .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      fun sound(name: String): android.net.Uri {
        val id = resources.getIdentifier(name, "raw", packageName)
        return android.net.Uri.parse("android.resource://" + packageName + "/" + id)
      }
      fun channel(id: String, name: String, desc: String, importance: Int, raw: String, buzz: LongArray, light: Int?) {
        val c = android.app.NotificationChannel(id, name, importance)
        c.description = desc
        c.setSound(sound(raw), attrs)
        c.enableVibration(true)
        c.vibrationPattern = buzz
        c.lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
        if (light != null) { c.enableLights(true); c.lightColor = light }
        nm.createNotificationChannel(c)
      }
      channel("clique_pings_v3", "Loud pings", "When a friend types /ping. Rings for about 8 seconds.", android.app.NotificationManager.IMPORTANCE_HIGH, "clique_ping", longArrayOf(0, 700, 250, 700, 250, 700, 250, 1000), 0xFFFF5B3A.toInt())
      channel("clique_chat_v3", "Chat messages", "New messages in your clique.", android.app.NotificationManager.IMPORTANCE_HIGH, "clique_message", longArrayOf(0, 120), null)
      channel("clique_moments_v3", "Friends' trades", "A friend shared a trade.", android.app.NotificationManager.IMPORTANCE_HIGH, "clique_message", longArrayOf(0, 120), null)
    }
`

module.exports = function withNotificationChannels(config) {
  return withMainApplication(config, (cfg) => {
    let s = cfg.modResults.contents
    if (!s.includes('clique_pings_v3')) s = s.replace(/super\.onCreate\(\)\n/, (m) => m + CODE)
    if (!s.includes('clique_pings_v3')) throw new Error('withNotificationChannels: MainApplication.onCreate not found')
    cfg.modResults.contents = s
    return cfg
  })
}
