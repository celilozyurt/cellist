// Supabase bağlantı bilgileri.
// İkisi de herkese açık değerlerdir (tarayıcıda zaten görünür); veriyi koruyan şey veritabanındaki
// güvenlik kurallarıdır (supabase/schema.sql). Supabase → Project Settings → API Keys sayfasından alınır.
// Boş bırakılırsa site örnek listeyle (src/data/sample.ts) açılır.
export const SUPABASE_URL: string = import.meta.env.PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY: string = import.meta.env.PUBLIC_SUPABASE_KEY ?? '';
export const hasDb = () => Boolean(SUPABASE_URL && SUPABASE_KEY);
