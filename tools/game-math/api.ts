export async function request<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(
    '/api/' + path,
    data === undefined
      ? { signal }
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        },
  );
  if (response.status === 401) location.replace('/login');
  const json = await response.json();
  if (!response.ok) throw new Error(json.error);
  return json;
}

export function message(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : 'เชื่อมต่อหลังบ้านไม่ได้ โปรดตรวจสอบเซิร์ฟเวอร์แล้วลองอีกครั้ง';
}
