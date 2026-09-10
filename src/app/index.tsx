import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.eyebrow}>SISTEMA DE PREPARAÇÃO</Text>
          <Text style={styles.title}>TCDF Study</Text>
          <Text style={styles.subtitle}>Sistema de preparação</Text>

          <View style={styles.statusContainer}>
            <View style={styles.statusIndicator} />
            <Text style={styles.statusText}>Ambiente funcionando</Text>
          </View>

          <Text style={styles.version}>V0.1</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F3F5F7',
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 560,
    paddingHorizontal: 32,
    paddingVertical: 40,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE2E8',
    boxShadow: '0 8px 20px rgba(23, 33, 43, 0.08)',
    elevation: 3,
  },
  eyebrow: {
    marginBottom: 12,
    color: '#4D6275',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    color: '#102A43',
    fontSize: 36,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  subtitle: {
    marginTop: 8,
    color: '#526777',
    fontSize: 18,
    lineHeight: 26,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 36,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#E8F5EE',
  },
  statusIndicator: {
    width: 8,
    height: 8,
    marginRight: 8,
    borderRadius: 4,
    backgroundColor: '#238A57',
  },
  statusText: {
    color: '#17613D',
    fontSize: 14,
    fontWeight: '600',
  },
  version: {
    marginTop: 40,
    color: '#7B8C9B',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
});