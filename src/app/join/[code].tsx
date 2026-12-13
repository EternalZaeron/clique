// huddle://join/CODE lands here: keep the code for the main screen, then go there.
import { Redirect, useLocalSearchParams } from 'expo-router'
import { setPendingInvite } from '../../lib/invite'

export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>()
  if (code) setPendingInvite(String(code))
  return <Redirect href="/" />
}
