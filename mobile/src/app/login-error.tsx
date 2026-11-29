import { View } from 'react-native';
import { Link, router } from 'expo-router';
import { Alert, Btn, Screen, T } from '@/components/ui';
import { AuthFrame } from '@/components/parts';
import { useApp } from '@/lib/app-context';

// Same as the website's /login-error page. Deliberately generic:
// it never says whether the email or the password was wrong.
export default function LoginErrorScreen() {
  const { colors } = useApp();
  return (
    <Screen edge>
      <AuthFrame title="Login failed">
        <Alert kind="error">{"That email and password don't match an account. Check them and try again."}</Alert>
        <Btn label="Try again" onPress={() => router.replace('/login')} />
        <View style={{ flexDirection: 'row', marginTop: 20, flexWrap: 'wrap' }}>
          <T color={colors.muted}>No account yet? </T>
          <Link href="/register"><T weight="bold" color={colors.link}>Create one</T></Link>
        </View>
        <Link href="/forgot-password" style={{ marginTop: 12 }}>
          <T weight="bold" size={15} color={colors.link}>Forgot your password?</T>
        </Link>
      </AuthFrame>
    </Screen>
  );
}
