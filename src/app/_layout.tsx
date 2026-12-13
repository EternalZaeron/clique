import '../global.css'

import { Slot } from 'expo-router'
import { useFonts } from 'expo-font'
import { GeistMono_600SemiBold, GeistMono_700Bold } from '@expo-google-fonts/geist-mono'
import { Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold, Figtree_900Black } from '@expo-google-fonts/figtree'
import { View } from 'react-native'
import { API } from '../lib/api'
import { AppIdentity, createSolanaMainnet, MobileWalletProvider } from '@wallet-ui/react-native-kit'
import { palette } from '../lib/theme'

// mainnet: tips are real USDC and buys go through Jupiter. Signing in is only a message, it costs nothing
// Solana calls go through our server, which holds the RPC key
const cluster = createSolanaMainnet({ url: process.env.EXPO_PUBLIC_RPC ?? `${API}/v1/rpc` })
// wallets show this while asking to connect; the icon path is relative to uri and served by our worker
const identity: AppIdentity = { name: 'Clique', uri: 'https://huddle-api.dollartoday.workers.dev', icon: 'icon.png' }

export default function Layout() {
  const [loaded] = useFonts({ Figtree_500Medium, Figtree_600SemiBold, Figtree_700Bold, Figtree_800ExtraBold, Figtree_900Black, GeistMono_600SemiBold, GeistMono_700Bold })
  if (!loaded) return <View style={{ flex: 1, backgroundColor: palette.bg }} />
  return (
    <MobileWalletProvider cluster={cluster} identity={identity}>
      <Slot />
    </MobileWalletProvider>
  )
}
