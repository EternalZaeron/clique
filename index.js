// index.js
import './polyfill'
import 'expo-router/entry'
import { Platform } from 'react-native'

// home-screen widgets exist only on Android
if (Platform.OS === 'android') {
  const { registerWidgetTaskHandler } = require('react-native-android-widget')
  registerWidgetTaskHandler(require('./src/widgets/task').widgetTaskHandler)
}
