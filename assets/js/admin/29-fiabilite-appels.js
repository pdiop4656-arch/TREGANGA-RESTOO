/* TerangaResto — ADMINISTRATION : FIABILITÉ DES APPELS (panneau de la rubrique « Santé du système »).
   Affiche, à partir des fonctions de la base réservées aux administrateurs :
   - le taux de réussite des appels aux fonctions serveur (compteurs transmis par les navigateurs) ;
   - les causes d'échec regroupées (fonction, code, catégorie, utilisateurs touchés, échecs résolus
     automatiquement par renouvellement de session) ;
   - les appareils dont l'horloge est décalée ;
   - les alertes d'erreurs répétitives, avec résolution manuelle ;
   - les derniers échecs, avec leur référence de corrélation (aucune donnée sensible n'est stockée). */
'use strict';

const trFiabAdmin = {heures: 24};
const TR_FIAB_CATEGORIES = {authentification: 'Session', permission: 'Permission', validation: 'Validation', temporaire: 'Temporaire', reseau: 'Réseau',
  configuration: 'Configuration', service_externe: 'Service externe', base: 'Base de données', interne: 'Interne'};

async function trFiabPanneau() {
  const hote = document.getElementById('trAdminContent'); if (!hote) return;
  let z = document.getElementById('trFiabPanneau');
  if (!z) { z = document.createElement('section'); z.id = 'trFiabPanneau'; z.className = 'tr-admin-panel'; z.style.marginTop = '16px'; hote.appendChild(z); }
  z.innerHTML = '<div class="tr-admin-loading"><span class="tr-admin-spinner"></span><p>Lecture du journal des appels…</p></div>';
  let d;
  try {
    const {data, error} = await supabaseClient.rpc('tr_admin_erreurs_tableau', {p_heures: trFiabAdmin.heures});
    if (error) throw error; d = data;
  } catch (e) {
    z.innerHTML = `<h2 style="margin:0 0 6px;font-size:17px">Fiabilité des appels</h2><div class="tr-admin-empty">${trAdminEscape(/does not exist|42883|PGRST202/.test(String(e.message || e.code || '')) ? 'Journal non installé sur le serveur (migration non appliquée).' : (e.message || 'Lecture impossible.'))}</div>`;
    return;
  }
  const E = v => trAdminEscape(v == null ? '' : String(v));
  const pct = v => v == null ? '—' : String(v).replace('.', ',') + ' %';
  const ton = v => v == null ? '' : v >= 99 ? 'good' : v >= 95 ? 'warn' : 'bad';
  const fonctions = d.par_fonction || [], causes = d.par_cause || [], dernieres = d.dernieres || [], alertes = d.alertes || [];
  const ouvertes = alertes.filter(a => !a.resolue_le);
  // Les refus attendus (saisie invalide, droit manquant…) sont des réponses correctes du service : ils ne baissent pas le taux.
  const totalOk = fonctions.reduce((s, x) => s + Number(x.succes || 0), 0), totalKo = fonctions.reduce((s, x) => s + Number(x.echecs || 0), 0), totalRefus = fonctions.reduce((s, x) => s + Number(x.refus || 0), 0);
  const global = totalOk + totalRefus + totalKo ? Math.round(1000 * (totalOk + totalRefus) / (totalOk + totalRefus + totalKo)) / 10 : null;
  z.innerHTML = `<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
      <div><h2 style="margin:0;font-size:17px">Fiabilité des appels aux fonctions serveur</h2>
        <p class="tr-admin-muted" style="margin:3px 0 0;font-size:12px">Mesuré dans les navigateurs des utilisateurs ; les détails techniques sont assainis (aucun jeton, mot de passe ni e-mail).</p></div>
      <div style="display:flex;gap:6px">${[[24, '24 h'], [168, '7 jours'], [720, '30 jours']].map(([h, l]) => `<button type="button" class="tr-admin-btn ${trFiabAdmin.heures === h ? 'tr-admin-btn-dark' : 'tr-admin-btn-light'}" onclick="trFiabAdmin.heures=${h};trFiabPanneau()">${l}</button>`).join('')}</div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0">
      ${[[pct(global), 'Taux de réussite global', `${totalOk + totalRefus + totalKo} appel(s), dont ${totalRefus} refus attendu(s)`, ton(global)],
         [ouvertes.length, 'Alertes ouvertes', ouvertes.filter(a => a.niveau === 'critique').length + ' critique(s)', ouvertes.length ? 'bad' : 'good'],
         [causes.filter(c => !c.refus_attendu).reduce((s, c) => s + Number(c.n || 0), 0), 'Échecs de service journalisés', causes.reduce((s, c) => s + Number(c.resolus_automatiquement || 0), 0) + ' résolu(s) automatiquement · ' + causes.filter(c => c.refus_attendu).reduce((s, c) => s + Number(c.n || 0), 0) + ' refus attendu(s)', ''],
         [d.horloges_decalees || 0, 'Appareils à l’horloge décalée', 'Compensé automatiquement', d.horloges_decalees ? 'warn' : 'good']]
        .map(([v, t, s, c]) => `<div style="border:1px solid #ececec;border-radius:12px;padding:12px;background:#fff"><strong style="font-size:22px;display:block">${E(v)}</strong><span style="font-size:12.5px;font-weight:700">${E(t)}</span> ${c ? trLabChipFiab(c) : ''}<small style="display:block;color:#6b7280;font-size:11.5px;margin-top:2px">${E(s)}</small></div>`).join('')}</div>
    ${ouvertes.length ? `<h3 style="font-size:14px;margin:6px 0">Alertes d’erreurs répétitives</h3>${ouvertes.map(a => `<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;border:1px solid ${a.niveau === 'critique' ? '#fecaca' : '#fde68a'};background:${a.niveau === 'critique' ? '#fef2f2' : '#fffbeb'};border-radius:10px;padding:9px 12px;margin-bottom:6px;font-size:12.5px">
        <span><strong>${a.niveau === 'critique' ? 'Critique' : 'Attention'}</strong> — ${E(a.message)} <span class="tr-admin-muted">(depuis ${E(trAdminDate(a.premiere))}, dernière ${E(trAdminDate(a.derniere))})</span></span>
        <button type="button" class="tr-admin-btn tr-admin-btn-light" onclick="trFiabResoudre(${Number(a.id)})">Marquer résolue</button></div>`).join('')}` : ''}
    <h3 style="font-size:14px;margin:12px 0 6px">Par fonction</h3>
    ${fonctions.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Fonction</th><th>Réussis</th><th>Refus attendus</th><th>Échecs de service</th><th>Taux de réussite</th></tr></thead><tbody>
      ${fonctions.map(f => `<tr><td data-l="Fonction"><code style="font-size:11.5px">${E(f.fonction)}</code></td><td data-l="Réussis">${E(f.succes)}</td><td data-l="Refus attendus">${E(f.refus || 0)}</td><td data-l="Échecs">${E(f.echecs)}</td><td data-l="Taux">${trLabChipFiab(ton(f.taux_reussite), pct(f.taux_reussite))}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="tr-admin-empty">Aucun appel mesuré sur la période (les compteurs sont transmis toutes les 2 minutes par les navigateurs).</div>'}
    <h3 style="font-size:14px;margin:12px 0 6px">Causes d’échec et refus</h3>
    ${causes.length ? `<div class="tr-admin-table-wrap"><table class="trlab-table"><thead><tr><th>Fonction</th><th>Catégorie</th><th>Statut</th><th>Code</th><th>Occurrences</th><th>Utilisateurs</th><th>Résolus auto.</th><th>Dernière</th></tr></thead><tbody>
      ${causes.map(c => `<tr><td data-l="Fonction"><code style="font-size:11.5px">${E(c.fonction)}</code></td><td data-l="Catégorie">${E(TR_FIAB_CATEGORIES[c.categorie] || c.categorie)}${c.refus_attendu ? ' ' + trLabChipFiab('', 'refus attendu') : ''}</td><td data-l="Statut">${E(c.statut || '—')}</td><td data-l="Code"><code style="font-size:11px">${E(c.code || '—')}</code></td>
        <td data-l="Occurrences">${E(c.n)}</td><td data-l="Utilisateurs">${E(c.utilisateurs)}</td><td data-l="Résolus">${E(c.resolus_automatiquement)}</td><td data-l="Dernière">${E(trAdminDate(c.derniere))}</td></tr>`).join('')}</tbody></table></div>`
      : '<div class="tr-admin-empty">Aucun échec journalisé sur la période.</div>'}
    ${dernieres.length ? `<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700;font-size:13px">Derniers échecs (${dernieres.length})</summary><div class="tr-admin-table-wrap" style="margin-top:8px"><table class="trlab-table"><thead><tr><th>Date</th><th>Fonction</th><th>Opération</th><th>Statut</th><th>Code</th><th>Référence</th><th>Horloge</th><th>Détail technique</th></tr></thead><tbody>
      ${dernieres.map(x => `<tr><td data-l="Date">${E(trAdminDate(x.cree_le))}</td><td data-l="Fonction"><code style="font-size:11px">${E(x.fonction)}</code></td><td data-l="Opération">${E(x.operation || '—')}</td><td data-l="Statut">${E(x.statut || '—')}</td><td data-l="Code">${E(x.code || '—')}${x.resolu_par_tentative ? ' ' + trLabChipFiab('good', 'résolu') : ''}</td>
        <td data-l="Référence"><code style="font-size:11px">${E(x.reference)}</code></td><td data-l="Horloge">${Math.abs(x.decalage_horloge_s || 0) > 300 ? trLabChipFiab('warn', Math.round(x.decalage_horloge_s / 60) + ' min') : '—'}</td><td data-l="Détail" style="max-width:340px;word-break:break-word;font-size:11.5px">${E(x.message)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}`;
}
function trLabChipFiab(tonalite, texte) { return `<span class="tr-admin-chip ${tonalite || ''}">${trAdminEscape(texte || ({good: 'Bon', warn: 'À surveiller', bad: 'À traiter'}[tonalite] || ''))}</span>`; }
async function trFiabResoudre(id) {
  try { const {error} = await supabaseClient.rpc('tr_admin_erreur_alerte_resoudre', {p_id: id}); if (error) throw error; trAdminSetNotice('Alerte marquée comme résolue.', false); trFiabPanneau(); }
  catch (e) { trAdminSetNotice(e.message || 'Action impossible.', true); }
}
// Greffe sur le rendu existant de la rubrique « Santé du système », sans modifier son code.
(function () {
  if (typeof window.trAdminHealthRender !== 'function') return;
  const origine = window.trAdminHealthRender;
  window.trAdminHealthRender = function () {
    const r = origine.apply(this, arguments);
    Promise.resolve(r).then(() => setTimeout(trFiabPanneau, 0)).catch(() => {});
    return r;
  };
})();
