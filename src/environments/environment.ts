// La clave publicable es segura en el cliente: el acceso real lo controla RLS en Supabase.
export const environment = {
  supabaseUrl: 'https://xbcdxikbvhsnyaaijqmr.supabase.co',
  supabaseKey: 'sb_publishable_2nU65vGY4sCpiSc2otZrMw_bkFBKX36',
  // WhatsApp del administrador para activar/renovar planes (pago manual). Con código de país (1 = RD).
  whatsappVentas: '18293813667',
  whatsappVentasTxt: '(829) 381-3667',
  // Correo público de contacto (Cloudflare Email Routing lo reenvía al dueño)
  correoContacto: 'hola@coachfenix.com',
  // Llave PÚBLICA VAPID de los avisos en el teléfono (Web Push). Vacía = la opción no aparece.
  // La privada va solo como secreto VAPID_PRIVATE_KEY de la función `recordatorios`.
  vapidPublico: '',
};
