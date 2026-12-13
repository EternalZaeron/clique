import { Image, Text, View } from 'react-native'
import { font, palette as c } from '../lib/theme'

/** the clique mascot: three friends (cookie, flower, clover) in one of five poses */
export type Pose = 'calm' | 'happy' | 'worried' | 'ping' | 'sleep'

const POSES: Record<Pose, number> = {
  calm: require('../../assets/mascot/mascot-calm.png'),
  happy: require('../../assets/mascot/mascot-happy.png'),
  worried: require('../../assets/mascot/mascot-worried.png'),
  ping: require('../../assets/mascot/mascot-ping.png'),
  sleep: require('../../assets/mascot/mascot-sleep.png'),
}

export type Mood = 'great' | 'good' | 'meh' | 'rough'
export const moodOf = (p: number): Mood => (p >= 15 ? 'great' : p >= 3 ? 'good' : p > -3 ? 'meh' : 'rough')
export const MOOD_LABEL: Record<Mood, string> = { great: 'Great week', good: 'Good week', meh: 'Quiet week', rough: 'Rough week' }
const MOOD_POSE: Record<Mood, Pose> = { great: 'happy', good: 'calm', meh: 'sleep', rough: 'worried' }

export function Mascot({ size = 160, pose, mood }: { size?: number; pose?: Pose; mood?: Mood }) {
  const p = pose ?? MOOD_POSE[mood ?? 'good']
  return <Image source={POSES[p]} style={{ width: size, height: size }} resizeMode="contain" accessibilityIgnoresInvertColors />
}

/** an empty list: the clique asleep (or worried) with one line saying what will show up here */
export function Empty({ pose = 'sleep', title, note }: { pose?: Pose; title: string; note: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 24 }}>
      <Mascot pose={pose} size={150} />
      <Text style={{ fontFamily: font.heavy, fontSize: 18, color: c.ink, marginTop: 6, textAlign: 'center' }}>{title}</Text>
      <Text style={{ fontFamily: font.bodyMedium, fontSize: 14, color: c.muted, marginTop: 4, textAlign: 'center', lineHeight: 19 }}>{note}</Text>
    </View>
  )
}
