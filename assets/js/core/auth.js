import { supabase } from './supabase.js';

let signingOut = false;
const origin = () => window.location.origin;

export async function signUp({ email, password, fullName }) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, accepted_terms: 'true' },
      emailRedirectTo: `${origin()}/login.html?confirmado=1`,
    },
  });
  if (error) throw error;
  // Com confirmação ativa, o Supabase não acusa e-mail repetido: devolve usuário sem identidades.
  if (data.user && data.user.identities?.length === 0) throw new Error('User already registered');
  return data;
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signInWithGoogle(nextPath = '/app/painel.html') {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin()}${nextPath}` },
  });
  if (error) throw error;
}

export async function signOut() {
  signingOut = true;
  await supabase.auth.signOut();
  window.location.replace('/');
}

export function isSigningOut() {
  return signingOut;
}

export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin()}/nova-senha.html` });
  if (error) throw error;
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

// Espera a sessão vinda de um link de e-mail (recuperação de senha, confirmação).
export function waitForSession(ms = 4000) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (session) => {
      if (done) return;
      done = true;
      subscription.unsubscribe();
      resolve(session);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) finish(session);
    });
    getSession().then((session) => { if (session) finish(session); });
    setTimeout(() => finish(null), ms);
  });
}

export function onAuthChange(callback) {
  return supabase.auth.onAuthStateChange((event, session) => callback(event, session));
}
