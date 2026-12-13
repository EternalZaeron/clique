// Release APKs are signed with Clique's own key, which lives outside the repo in ~/.android-keys.
// Without that file the build falls back to Expo's debug key, so a fresh clone still builds.
const { withAppBuildGradle } = require('expo/config-plugins')

const block = `
def cliqueKeys = new File(System.getProperty("user.home"), ".android-keys/clique-release.properties")
def cliqueSigning = new Properties()
if (cliqueKeys.exists()) { cliqueKeys.withInputStream { cliqueSigning.load(it) } }
`

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents
    if (g.includes('cliqueKeys')) return cfg
    g = g.replace(/\nandroid \{/, `${block}\nandroid {`)
    g = g.replace(/signingConfigs \{\n/, `signingConfigs {
        release {
            if (cliqueKeys.exists()) {
                storeFile file(cliqueSigning['storeFile'])
                storePassword cliqueSigning['storePassword']
                keyAlias cliqueSigning['keyAlias']
                keyPassword cliqueSigning['keyPassword']
            }
        }
`)
    // the release build type points at the debug key by default; switch it when our key is present
    const bt = g.indexOf('buildTypes {')
    const rel = g.indexOf('release {', bt)
    const at = g.indexOf('signingConfig signingConfigs.debug', rel)
    if (bt < 0 || rel < 0 || at < 0) throw new Error('withReleaseSigning: build.gradle layout changed')
    g = g.slice(0, at) + 'signingConfig cliqueKeys.exists() ? signingConfigs.release : signingConfigs.debug' + g.slice(at + 'signingConfig signingConfigs.debug'.length)
    cfg.modResults.contents = g
    return cfg
  })
}
