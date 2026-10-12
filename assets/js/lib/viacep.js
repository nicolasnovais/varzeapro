// Consulta de endereço pelo CEP (ViaCEP). Falha nunca trava o cadastro: devolve null e o dono digita.
import { normalizeCep } from './venue.js';

export function parseViaCep(json) {
  if (!json || json.erro) return null;
  return { street: json.logradouro ?? '', neighborhood: json.bairro ?? '', city: json.localidade ?? '', state: json.uf ?? '' };
}

export async function lookupCep(raw, fetchFn = fetch) {
  const cep = normalizeCep(raw);
  if (!cep) return null;
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
  try {
    const response = await fetchFn(`https://viacep.com.br/ws/${cep}/json/`, controller ? { signal: controller.signal } : undefined);
    if (!response.ok) return null;
    return parseViaCep(await response.json());
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
