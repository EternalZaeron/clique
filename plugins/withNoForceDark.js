// MIUI and some other Android skins repaint apps in their own "dark mode", which washes out our colours.
// Clique is already dark, so tell Android not to touch it.
const { withAndroidStyles, AndroidConfig } = require('expo/config-plugins')

module.exports = function withNoForceDark(config) {
  return withAndroidStyles(config, (cfg) => {
    const theme = AndroidConfig.Styles.getAppThemeGroup(cfg.modResults)
    cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, { add: true, parent: theme, name: 'android:forceDarkAllowed', value: 'false' })
    return cfg
  })
}
