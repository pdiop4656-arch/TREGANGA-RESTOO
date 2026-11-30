# Phase BOOSTER — préparation opérationnelle (à activer après le GO)

## Accueil d'un nouveau restaurant (15 minutes, à répéter)
1. Le restaurant crée son compte sur www.terangaresto.com, puis son restaurant. L'essai gratuit de 10 jours démarre automatiquement.
2. Il ajoute ses catégories et ses produits, avec des photos converties automatiquement en WebP.
3. Paramètres › Général : il **active l'e-mail** pour recevoir ses commandes. Vous vérifiez dans Paramètres avancés › Canaux.
4. Il publie sa vitrine et passe une commande de test depuis son téléphone. L'e-mail doit arriver.
5. Avant la fin de l'essai, il paie son abonnement par PayTech. Vous vérifiez l'activation dans la fiche du restaurant.
6. En cas de blocage : Paramètres avancés › Assistance › demande d'accès. Le restaurant doit accepter avant que vous puissiez intervenir.

## Routine quotidienne (5 minutes)
- **Centre de pilotage :** lire les « Interventions requises ». Un niveau « Important » se traite le jour même.
- **Journal centralisé :** filtrer sur « Paiements » et « E-mails de commande » pour les dernières 24 heures.
- **Supabase › Usage :** surveiller le trafic sortant. Au-delà de 70 % du quota, freinez la publicité tant que l'offre n'a pas été augmentée.

## Montée progressive conseillée
- **Semaines 1 et 2 :** 5 restaurants accompagnés, sans publicité payante.
- **Semaines 3 et 4 :** jusqu'à 20 restaurants, prospection directe. La publicité ne démarre qu'une fois Supabase passé en Pro et la sauvegarde restaurée.
- **Au-delà :** publicité, en surveillant le quota et les alertes chaque jour.

## En cas d'incident
- **Alerte 402 dans le Centre de pilotage :** la plateforme est bloquée par Supabase. Il faut augmenter l'offre (seul vous pouvez le faire) et prévenir les restaurants par un message.
- **Paiement sans confirmation :** vérifiez dans le tableau de bord PayTech avant toute action, puis réconciliez.
- **Retour arrière du site :** Vercel › Deployments › version précédente › Promote. Pour la base, chaque migration a son fichier `…_retour.sql`.
