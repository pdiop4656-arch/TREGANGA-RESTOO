# Fichiers (Supabase Storage)
Les images des restaurants (compartiment `restaurant-media`, ~3,3 Mo, et `restaurant-media-originaux`, ~64 Mo) ne sont pas dans le fichier de la base.
Pour les copier : Supabase › Storage › chaque compartiment › tout sélectionner › Télécharger, ou `supabase storage cp -r ss:///restaurant-media ./restaurant-media --experimental` avec la CLI Supabase connectée à votre compte.
Rangez la copie avec la sauvegarde chiffrée (stockage privé).
