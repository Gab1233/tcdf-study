// Tela de entrada e criação de conta na v2 (usada antes do login, na aba Conta).
import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';

import { activeContest } from '@/contests';
import { useAuth } from '@/providers/auth-provider';
import { Button, Callout, Card, Field, Input, Screen, Segmented, T } from '@/ui/kit';
import { SchemeButton } from '@/ui/scheme-button';

type FormMode = 'SIGN_IN' | 'SIGN_UP';

export function ContaView() {
  const router = useRouter();
  const { configurationError, session, signIn, signUp, signOut } = useAuth();
  const [mode, setMode] = useState<FormMode>('SIGN_IN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setMessage(null);
    if (!email.trim() || !password) {
      setError('Preencha e-mail e senha.');
      return;
    }
    if (mode === 'SIGN_UP' && password.length < 6) {
      setError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    setBusy(true);
    const res = mode === 'SIGN_IN' ? await signIn(email, password) : await signUp(email, password);
    setBusy(false);
    setError(res.error);
    setMessage(res.message);
    if (!res.error) setPassword('');
  };

  const leave = async () => {
    setError(null);
    setMessage(null);
    setBusy(true);
    const res = await signOut();
    setBusy(false);
    setError(res.error);
    setMessage(res.message);
  };

  if (session) {
    return (
      <Screen>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <T v="h1">Conta</T>
          <SchemeButton />
        </View>
        <Card style={{ gap: 6 }}>
          <T v="label">CONECTADO COMO</T>
          <T v="strong">{session.user.email ?? 'E-mail não informado'}</T>
          <T v="small">
            Os ajustes, exportação e configurações do concurso agora ficam na aba Mais.
          </T>
        </Card>
        {error ? (
          <Callout tone="danger" icon="x">
            {error}
          </Callout>
        ) : null}
        {message ? <Callout tone="primary">{message}</Callout> : null}
        <Button title="Ir para Mais" onPress={() => router.navigate('/mais')} />
        <Button
          kind="quiet"
          title={busy ? 'Saindo…' : 'Sair da conta'}
          disabled={busy}
          onPress={() => void leave()}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
        }}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <T v="h1">Conta</T>
          <T v="small">
            Entre para sincronizar seus registros do {activeContest.nome.replace(' — ', ' · ')}. O
            edital continua visível sem login.
          </T>
        </View>
        <SchemeButton />
      </View>

      <Segmented
        label="Modo de acesso"
        options={[
          { id: 'SIGN_IN', label: 'Entrar' },
          { id: 'SIGN_UP', label: 'Criar conta' },
        ]}
        value={mode}
        onChange={(next) => {
          setMode(next);
          setError(null);
          setMessage(null);
        }}
      />

      <Card style={{ gap: 12 }}>
        <Field label="E-MAIL">
          <Input
            autoCapitalize="none"
            autoComplete="email"
            inputMode="email"
            editable={!busy && !configurationError}
            value={email}
            onChangeText={setEmail}
            placeholder="voce@exemplo.com"
            aria-label="E-mail"
          />
        </Field>
        <Field label="SENHA" hint={mode === 'SIGN_UP' ? 'Mínimo de 6 caracteres.' : undefined}>
          <Input
            autoCapitalize="none"
            autoComplete={mode === 'SIGN_IN' ? 'current-password' : 'new-password'}
            secureTextEntry
            editable={!busy && !configurationError}
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={() => void submit()}
            placeholder="Sua senha"
            aria-label="Senha"
          />
        </Field>

        {configurationError ? <Callout tone="orange">{configurationError}</Callout> : null}
        {error ? (
          <Callout tone="danger" icon="x">
            {error}
          </Callout>
        ) : null}
        {message ? <Callout tone="primary">{message}</Callout> : null}

        <Button
          title={
            busy
              ? mode === 'SIGN_IN'
                ? 'Entrando…'
                : 'Criando conta…'
              : mode === 'SIGN_IN'
                ? 'Entrar'
                : 'Criar conta'
          }
          disabled={busy || Boolean(configurationError)}
          onPress={() => void submit()}
        />
      </Card>
    </Screen>
  );
}
