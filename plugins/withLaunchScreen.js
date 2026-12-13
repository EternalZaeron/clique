// The launch screen Android shows while the app starts: the welcome screen's purple with the mascots and the name,
// drawn as the window background so nothing crops it. The app theme then switches to Clique's dark background.
const fs = require('fs')
const path = require('path')
const { withAndroidStyles, withDangerousMod, AndroidConfig } = require('expo/config-plugins')

const PURPLE = '#5643B6'
const DARK = '#0A080D'

function withFiles(config) {
  return withDangerousMod(config, ['android', (cfg) => {
    const res = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res')
    fs.mkdirSync(path.join(res, 'drawable-xxhdpi'), { recursive: true })
    fs.mkdirSync(path.join(res, 'drawable'), { recursive: true })
    fs.copyFileSync(path.join(cfg.modRequest.projectRoot, 'assets/splash.png'), path.join(res, 'drawable-xxhdpi/launch_art.png'))
    fs.writeFileSync(path.join(res, 'drawable/launch_screen.xml'),
      `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item><color android:color="${PURPLE}"/></item>
  <item><bitmap android:gravity="center" android:src="@drawable/launch_art"/></item>
</layer-list>
`)
    return cfg
  }])
}

module.exports = function withLaunchScreen(config) {
  config = withFiles(config)
  return withAndroidStyles(config, (cfg) => {
    const S = AndroidConfig.Styles
    const app = S.getAppThemeGroup(cfg.modResults)
    cfg.modResults = S.assignStylesValue(cfg.modResults, { add: true, parent: app, name: 'android:windowBackground', value: DARK })
    const splash = { name: 'Theme.App.SplashScreen', parent: 'AppTheme' }
    cfg.modResults = S.assignStylesValue(cfg.modResults, { add: true, parent: splash, name: 'android:windowBackground', value: '@drawable/launch_screen' })
    cfg.modResults = S.assignStylesValue(cfg.modResults, { add: true, parent: splash, name: 'android:windowSplashScreenBackground', value: PURPLE, targetApi: '31' })
    return cfg
  })
}
