
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function MessagesScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Your conversations.</Text>
      <Text style={styles.description}>
        Meaningful conversations start here.
      </Text>

      <View style={styles.empty}>
        <Text style={styles.icon}>✉</Text>
        <Text style={styles.emptyTitle}>A little quiet here.</Text>
        <Text style={styles.description}>
          Your conversations will appear here when you
          start connecting with people.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF5EF',
    padding: 25,
  },
  title: {
    color: '#30252A',
    fontSize: 28,
    fontWeight: '900',
    marginTop: 20,
  },
  description: {
    color: '#8D7D78',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 10,
  },
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 15,
  },
  icon: {
    color: '#E65B70',
    fontSize: 65,
    marginBottom: 15,
  },
  emptyTitle: {
    color: '#30252A',
    fontSize: 21,
    fontWeight: '800',
    marginBottom: 5,
  },
});
