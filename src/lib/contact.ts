interface ContactDetails {
  name: string;
  email: string;
  telephone: string;
  message: string;
  captcha: string;
}

export async function sendContact(details: ContactDetails, fetcher: typeof fetch = fetch): Promise<'success' | 'captcha' | 'validation'> {
  const { telephone, ...params } = details;
  const response = await fetcher('/system/json/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      module: 'contact',
      action: 'sendemail',
      params: { ...params, ...(telephone ? { fields: { telephone } } : {}) },
    }),
  });
  const result: unknown = await response.json();
  if (response.status === 422) {
    if (typeof result === 'object' && result !== null && 'fields' in result && Array.isArray(result.fields)) {
      return result.fields.includes('captcha') ? 'captcha' : 'validation';
    }
    throw new Error('Contact endpoint returned an unexpected validation error.');
  }
  if (!response.ok || typeof result !== 'object' || result === null || !('success' in result) || result.success !== true) {
    throw new Error(`Contact endpoint returned an unexpected response (HTTP ${response.status}).`);
  }
  return 'success';
}
