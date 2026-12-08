
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function DiscoverScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.logo}>
          kindred<Text style={styles.dot}>.</Text>
        </Text>
        <Text style={styles.subtitle}>Your kind of connection.</Text>
      </View>

      <View style={styles.empty}>
        <Text style={styles.heart}>♡</Text>
        <Text style={styles.title}>Your next connection</Text>
        <Text style={styles.description}>
          A little space for meaningful connections.
          Your discovery experience is coming soon.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF5EF',
    paddingHorizontal: 24,
  },
  header: {
    paddingTop: 20,
  },
  logo: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -2,
    color: '#30252A',
  },
  dot: {
    color: '#E65B70',
  },
  subtitle: {
    fontSize: 13,
    color: '#8D7D78',
    marginTop: 2,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  heart: {
    fontSize: 75,
    color: '#E65B70',
    marginBottom: 18,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#30252A',
    textAlign: 'center',
  },
  description: {
    fontSize: 14,
    color: '#8D7D78',
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 12,
  },
});
