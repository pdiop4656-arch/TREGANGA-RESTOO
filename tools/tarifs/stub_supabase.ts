// Faux client Supabase pour les tests locaux de clever-subscription-reminders (aucun réseau).
export const etat: any = { restaurants: [], rendre: { modele_actif: false }, inserts: [], rpc: [] };
export function createClient(_u: string, _k: string) {
  return {
    rpc: async (nom: string, args: any) => {
      etat.rpc.push({ nom, args });
      if (nom === "verify_internal_cron_secret") return { data: args.p_secret === "secret-test", error: null };
      if (nom === "tr_rendre_modele") return { data: typeof etat.rendre === "function" ? etat.rendre(args) : etat.rendre, error: null };
      return { data: null, error: { message: "rpc inconnue" } };
    },
    from: (table: string) => {
      const q: any = { _f: {} as Record<string, unknown>, _table: table };
      q.select = () => q; q.or = () => Promise.resolve({ data: etat.restaurants, error: null });
      q.eq = (c: string, v: unknown) => { q._f[c] = v; return q; };
      q.single = () => Promise.resolve({ data: { owner_id: "u-" + q._f.id, order_notification_email: null, order_notification_email_verified: false }, error: null });
      q.maybeSingle = () => Promise.resolve({ data: null, error: null });
      q.insert = (row: unknown) => { etat.inserts.push({ table, row }); return Promise.resolve({ error: null }); };
      return q;
    },
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: { email: `${id}@exemple.invalid` } } }) } },
  };
}
